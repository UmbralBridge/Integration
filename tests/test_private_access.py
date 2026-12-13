"""Exercise the same handler used by the WebSocket command without a running server."""

import importlib.util
import unittest
from copy import deepcopy
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

PATH = Path(__file__).resolve().parents[1] / "custom_components/hass_agent/private_access.py"
SPEC = importlib.util.spec_from_file_location("private_access", PATH)
private = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(private)


class PrivateAccessTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.users = {
            name: SimpleNamespace(is_admin=name == "admin", is_active=True, system_generated=False)
            for name in ("owner", "admin", "guest", "agent")
        }
        self.hass = SimpleNamespace(auth=SimpleNamespace(async_get_user=AsyncMock(side_effect=self.users.get)))
        self.store = SimpleNamespace(async_save=AsyncMock())
        self.access = private.PrivateAccess({})
        self.code = (await self.call("owner", "start"))["code"]
        await self.call("agent", "pair", code=self.code)
        await self.report()

    async def call(self, user, op, device="desktop", **values):
        return await private.handle_private(
            self.hass, self.access, self.store, user, dict(op=op, device=device, **values)
        )

    async def report(self, unlocked=True):
        return await self.call("agent", "report", unlocked=unlocked, window="Document", media="Film")

    async def share(self, *rights):
        await self.call("owner", "grant", recipient="guest", rights=list(rights))
        await self.report()

    async def test_no_admin_override(self):
        self.assertEqual((await self.call("owner", "read"))["window"], "Document")
        for user in ("agent", "guest", "admin"):
            self.assertEqual(await self.call(user, "list"), [])
            for op in ("read", "forget", "grant", "request"):
                with self.assertRaises(PermissionError):
                    await self.call(user, op, recipient="guest", rights=["media"], action="lock")

    async def test_grant_is_scoped(self):
        await self.share("media", "play_pause")
        view = await self.call("guest", "read")
        self.assertEqual(view["media"], "Film")
        self.assertNotIn("window", view)
        self.assertNotIn("grants", view)
        with self.assertRaises(PermissionError):
            await self.call("guest", "request", action="lock")
        await self.call("guest", "request", action="play_pause")
        self.assertEqual((await self.report())["action"], "play_pause")
        self.assertIsNone((await self.report())["action"])

    async def test_revoke_drops_pending_command(self):
        await self.share("lock", "window")
        await self.call("guest", "request", action="lock")
        await self.call("owner", "grant", recipient="guest", rights=[])
        self.assertIsNone((await self.report())["action"])
        with self.assertRaises(PermissionError):
            await self.call("guest", "read")

    async def test_disabled_recipient(self):
        await self.share("lock")
        await self.call("guest", "request", action="lock")
        self.users["guest"].is_active = False
        self.assertIsNone((await self.report())["action"])

    async def test_lock_and_timeout(self):
        await self.call("owner", "request", action="lock")
        self.assertIsNone((await self.report(False))["action"])
        self.assertNotIn("window", await self.call("owner", "read"))
        await self.report()
        with patch.object(private, "monotonic", return_value=float("inf")):
            self.assertFalse((await self.call("owner", "read"))["available"])

    async def test_no_replay_or_admin_transport(self):
        with self.assertRaises(PermissionError):
            await self.call("agent", "pair", device="second", code=self.code)
        with self.assertRaises(PermissionError):
            await self.call("admin", "report", unlocked=True)
        with self.assertRaises(PermissionError):
            await self.call("owner", "report", unlocked=True)

    async def test_restart(self):
        await self.share("media")
        saved = deepcopy(self.store.async_save.await_args.args[0])
        self.assertNotIn("Film", repr(saved))
        self.access = private.PrivateAccess(saved)
        self.assertFalse((await self.call("guest", "read"))["available"])
        await self.report()
        self.assertEqual((await self.call("guest", "read"))["media"], "Film")

    async def test_storage_failure(self):
        self.store.async_save.side_effect = OSError
        with self.assertRaises(OSError):
            await self.share("media")
        self.assertEqual(await self.call("guest", "list"), [])

    async def test_forget_requires_pairing_again(self):
        await self.call("owner", "forget")
        with self.assertRaises(PermissionError):
            await self.report()

    async def test_expired_code(self):
        code = (await self.call("owner", "start"))["code"]
        with patch.object(private, "monotonic", return_value=float("inf")):
            with self.assertRaises(PermissionError):
                await self.call("agent", "pair", device="other", code=code)


if __name__ == "__main__":
    unittest.main()
