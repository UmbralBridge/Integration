"""Exercise the actual aiohttp route with an in-memory Home Assistant registry."""

import asyncio
import importlib.util
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

from aiohttp import WSServerHandshakeError, web
from aiohttp.test_utils import TestClient, TestServer

COMPONENT = Path(__file__).resolve().parents[1] / "custom_components/hass_agent"


def load(name):
    spec = importlib.util.spec_from_file_location("test_device." + name, COMPONENT / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


with patch.dict(sys.modules, {
    "test_device.const": SimpleNamespace(DOMAIN="hass_agent"),
    "homeassistant.components": MagicMock(),
    "homeassistant.components.http": SimpleNamespace(HomeAssistantView=object, StaticPathConfig=object),
    "homeassistant.helpers.discovery": MagicMock(),
    "homeassistant.helpers.storage": MagicMock(),
}):
    private = load("private_access")
    api = load("private_ws")


class DeviceSocketTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.owner = SimpleNamespace(is_active=True, system_generated=False, is_admin=True)
        self.access = private.PrivateAccess({})
        self.store = SimpleNamespace(async_save=AsyncMock())
        self.hass = SimpleNamespace(
            data={api.KEY: (self.access, self.store, asyncio.Lock())},
            auth=SimpleNamespace(async_get_user=AsyncMock(return_value=self.owner)),
        )
        app = web.Application()
        app.router.add_get(api.DeviceView.url, api.DeviceView(self.hass).get)
        self.client = TestClient(TestServer(app))
        await self.client.start_server()
        self.addAsyncCleanup(self.client.close)
        self.addCleanup(self.access.set_enabled, False)
        self.code = self.access.start("owner")

    async def connect(self, **hello):
        ws = await self.client.ws_connect(api.DeviceView.url)
        self.assertEqual(await ws.receive_json(), {"type": "device_auth_required"})
        await ws.send_json(hello)
        return ws, await ws.receive_json()

    async def pair(self):
        ws, ok = await self.connect(type="pair", code=self.code)
        self.assertEqual(ok["type"], "device_ok")
        self.device = ok["device"]
        self.secret = ok["credential"]
        self.report = dict(type="hass_agent/private", id=1, op="report", device=self.device,
                           unlocked=True, activity="playing", power="awake", display="on",
                           window="Document", media="Film")
        return ws

    async def owner_call(self, op, **values):
        return await private.handle_private(self.hass, self.access, self.store, "owner",
                                            dict(op=op, device=self.device, **values))

    async def test_owner_control_automation_resume_and_revocation(self):
        ws = await self.pair()
        self.assertNotIn(self.secret, str(self.store.async_save.call_args))
        self.assertNotIn(self.code, str(self.access.devices))
        self.assertEqual(await self.owner_call("list"), [self.device])
        updates = []
        self.access.on_activity = lambda device, values: updates.append(private.sensor_values(values))
        await ws.send_json(self.report)
        self.assertTrue((await ws.receive_json())["success"])
        self.assertEqual(updates, [])
        self.assertEqual((await self.owner_call("read"))["media"], "Film")
        await self.owner_call("sharing", shared=True)
        self.assertTrue(updates[-1][1]["in_use"])
        self.assertNotIn("Film", str(updates))
        await self.owner_call("request", action="play_pause")
        await ws.send_json(self.report)
        self.assertEqual((await ws.receive_json())["result"]["action"], "play_pause")
        await ws.close()
        self.access.devices = self.store.async_save.call_args.args[0]
        ws, reply = await self.connect(type="resume", credential=self.secret)
        self.assertEqual(reply, {"type": "device_ok", "device": self.device})
        await self.owner_call("forget")
        await ws.send_json(self.report)
        self.assertEqual((await ws.receive_json())["type"], "device_denied")
        _, denied = await self.connect(type="resume", credential=self.secret)
        self.assertEqual(denied["type"], "device_denied")

    async def test_replay_scope_and_disabled_owner(self):
        ws = await self.pair()
        for hello in [dict(type="pair", code=self.code), dict(type="resume", credential="0" * 64),
                      dict(type="auth", access_token="unused")]:
            _, denied = await self.connect(**hello)
            self.assertEqual(denied["type"], "device_denied")
        for change in [dict(op="read"), dict(device="0" * 32), dict(window="x" * 513)]:
            await ws.send_json(self.report | change)
            self.assertEqual((await ws.receive_json())["type"], "device_denied")
            ws, _ = await self.connect(type="resume", credential=self.secret)
        self.owner.is_active = False
        await ws.send_json(self.report)
        self.assertEqual((await ws.receive_json())["type"], "device_denied")
        self.assertFalse(self.access.live)

    async def test_reject_browser_and_query_credentials(self):
        for options in [dict(origin="https://example.org"), dict(params={"code": "unused"})]:
            with self.assertRaises(WSServerHandshakeError) as error:
                await self.client.ws_connect(api.DeviceView.url, **options)
            self.assertEqual(error.exception.status, 403)
