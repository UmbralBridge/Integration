"""Exercise the same handler used by the WebSocket command without a running server."""

import asyncio
import importlib.util
import unittest
from copy import deepcopy
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

PATH = Path(__file__).resolve().parents[1] / "custom_components/umbral_bridge/private_access.py"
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

    async def test_playback_fields_have_independent_grants(self):
        fields = dict(media_playing=True, media_type="music", media_counts_as_activity=False)
        published = []
        self.access.on_activity = lambda _, values: published.append(private.sensor_values(values))
        await self.call("owner", "sharing", shared=True)
        await self.call("agent", "report", unlocked=True, activity="idle", **fields)
        self.assertTrue(fields.keys().isdisjoint(published[-1][1]))
        for key, value in fields.items():
            await self.share(key)
            await self.call("owner", "automation", rights=["activity", key])
            await self.call("agent", "report", unlocked=True, activity="idle", media="Private", **fields)
            self.assertEqual(published[-1], ("idle", {"in_use": False, key: value}))
            guest = await self.call("guest", "read")
            self.assertEqual(fields.keys() & guest.keys(), {key})
            self.assertEqual(guest[key], value)
            self.assertNotIn("media", guest)
        await self.call("agent", "report", unlocked=False, activity="locked", **fields)
        self.assertEqual(published[-1], ("locked", {"in_use": False}))
        self.assertTrue(fields.keys().isdisjoint(await self.call("owner", "read")))

    async def test_session_list_is_private_and_automation_rights_are_independent(self):
        fields = dict(media_state="paused", media_player="example", media_session_count=1)
        item = dict(id="a"*32, toggle=True, title="Secret", state="paused")
        published = []
        self.access.on_activity = lambda _, values: published.append(private.sensor_values(values))
        for key, value in fields.items():
            await self.share(key, "play_pause")
            await self.call("owner", "automation", rights=[key])
            await self.call("agent", "report", unlocked=True, media_sessions=[item],
                            media_selected=item["id"], **fields)
            self.assertEqual(published[-1], ("online", {key: value}))
            guest = await self.call("guest", "read")
            self.assertEqual(guest[key], value)
            self.assertNotIn("media_sessions", guest)
            self.assertNotIn("media_selected", guest)
            with self.assertRaises(PermissionError):
                await self.call("guest", "request", action="play_pause", session_id=item["id"])
        await self.call("guest", "request", action="play_pause")
        await self.call("owner", "grant", recipient="guest", rights=[])
        self.assertIsNone((await self.report())["action"])

    async def test_invalid_playback_fields(self):
        for bad in (dict(media_type="Private"), dict(media_playing=1), dict(media_counts_as_activity="false")):
            with self.assertRaises(PermissionError):
                await self.call("agent", "report", unlocked=True, **bad)

    async def test_only_admin_can_start_and_finish_new_machine_pairing(self):
        with self.assertRaises(PermissionError):
            await self.call("guest", "start_power")
        code = (await self.call("admin", "start_power"))["code"]
        self.users["admin"].is_admin = False
        with self.assertRaises(PermissionError):
            await private.open_device(self.hass, self.access, self.store, dict(type="pair_power", code=code))
        self.assertEqual(await self.call("admin", "list"), [])
        self.assertIn("code", await self.call("guest", "start"))

    async def test_machine_visibility_is_automatic_scoped_and_revocable(self):
        code = (await self.call("admin", "start_power"))["code"]
        session, _ = await private.open_device(self.hass, self.access, self.store, dict(type="pair_power", code=code))
        machine = session[0]
        await private.power_report(self.hass, self.access, session, "awake")
        await self.call("admin", "rename", machine, name="Studio")
        self.assertEqual(await self.call("admin", "list"), [machine])
        self.assertEqual(await self.call("owner", "list"), ["desktop"])
        self.assertEqual(await self.call("guest", "list"), [])
        with self.assertRaises(PermissionError):
            await self.call("guest", "read", machine)
        rights = list(private.POWER_RIGHTS)
        for extra in set(private.RIGHTS) - set(rights):
            with self.assertRaises(PermissionError):
                await self.call("admin", "grant", machine, recipient="owner", rights=rights + [extra])
        await self.call("admin", "grant", machine, recipient="owner", rights=rights)
        self.assertEqual(await self.call("owner", "list"), ["desktop", machine])
        self.assertIn({"device": machine, "name": "Studio", "physical": True}, await self.call("owner", "choices"))
        self.assertEqual(await self.call("owner", "read", machine), dict(
            physical=True, available=True, power="awake", name="Studio", rights=rights))
        self.assertEqual((await self.call("admin", "read", machine))["automation"], [])
        with self.assertRaises(PermissionError):
            await self.call("admin", "read", "desktop")
        for op in ("grant", "forget", "rename", "automation", "request", "report"):
            with self.assertRaises(PermissionError):
                await self.call("owner", op, machine, recipient="guest", rights=rights, name="X", action="lock")
        self.access.drop_activity(machine, "shutdown")
        view = await self.call("owner", "read", machine)
        self.assertEqual(view["disconnect_reason"], "shutdown")
        self.assertFalse(view["available"])
        self.assertEqual(view["power"], "unknown")
        self.users["admin"].is_active = False
        self.assertEqual(await self.call("owner", "list"), ["desktop"])
        self.users["admin"].is_active = True
        await self.call("admin", "grant", machine, recipient="owner", rights=[])
        self.assertEqual(await self.call("owner", "list"), ["desktop"])
        with self.assertRaises(PermissionError):
            await self.call("owner", "read", machine)
        self.assertEqual((await self.call("owner", "read"))["window"], "Document")

    async def test_existing_machine_resumes_without_personal_session_and_preserves_only_its_grants(self):
        code = (await self.call("admin", "start_power"))["code"]
        session, reply = await private.open_device(self.hass, self.access, self.store, dict(type="pair_power", code=code))
        machine = session[0]
        await self.call("admin", "grant", machine, recipient="guest", rights=list(private.POWER_RIGHTS))
        await self.call("owner", "forget")
        self.access.set_enabled(False)
        self.access = private.PrivateAccess(deepcopy(self.store.async_save.await_args.args[0]))
        self.addCleanup(self.access.set_enabled, False)
        self.users["admin"].is_admin = False
        resumed, _ = await private.open_device(self.hass, self.access, self.store,
                                               dict(type="resume_power", credential=reply["credential"]))
        await private.power_report(self.hass, self.access, resumed, "awake")
        self.assertEqual(await self.call("guest", "list"), [machine])
        self.assertTrue((await self.call("guest", "read", machine))["available"])
        self.assertEqual(await self.call("owner", "list"), [])
        await self.call("admin", "grant", machine, recipient="guest", rights=[])
        self.assertEqual(await self.call("guest", "list"), [])

    async def test_machine_install_preserves_existing_personal_credential_and_grants_after_reload(self):
        from hashlib import sha256

        secret = "a" * 64
        digest = sha256(secret.encode()).hexdigest()
        device = digest[:32]
        legacy = dict(owner="admin", agent=None, credential_hash=digest, name="Desktop",
                      grants={"guest": ["display"]}, automation=["power"])
        self.access.devices[device] = deepcopy(legacy)
        code = (await self.call("admin", "start_power"))["code"]
        machine, _ = await private.open_device(self.hass, self.access, self.store, dict(type="pair_power", code=code))
        saved = deepcopy(self.store.async_save.await_args.args[0])
        self.assertEqual(saved[device], legacy)
        self.access.set_enabled(False)
        self.access = private.PrivateAccess(saved)
        self.addCleanup(self.access.set_enabled, False)
        session, _ = await private.open_device(self.hass, self.access, self.store, dict(type="resume", credential=secret))
        self.assertEqual(session, (device, digest))
        self.assertEqual(await self.call("admin", "list"), [device, machine[0]])
        self.assertEqual(self.access.rights("guest", device), ("display",))
        with self.assertRaises(PermissionError):
            await private.open_device(self.hass, self.access, self.store, dict(type="resume_power", credential=secret))

    async def test_machine_timing_ignores_renewals_and_cancelled_shutdown(self):
        code = (await self.call("admin", "start_power"))["code"]
        session, _ = await private.open_device(self.hass, self.access, self.store, dict(type="pair_power", code=code))
        device = session[0]
        await self.call("admin", "grant", device, recipient="guest", rights=list(private.POWER_RIGHTS))
        await self.call("admin", "automation", device, rights=list(private.POWER_RIGHTS))
        published = []
        self.access.on_activity = lambda _, report: published.append(report)

        async def send(event, seconds):
            await private.power_report(self.hass, self.access, session, event, seconds)
            return await self.call("admin", "read", device)

        first = await send("awake", 15)
        await asyncio.sleep(.01)
        again = await send("awake", 18)
        self.assertEqual(first["changed_at"], again["changed_at"])
        self.assertEqual(again["uptime_seconds"], 18)
        self.assertEqual((await send("shutdown", 20))["power_request"], "shutdown")
        cancelled = await send("awake", 36)
        self.assertNotIn("last_request", cancelled)
        self.assertNotIn("power_request", cancelled)
        reboot = await send("restart", 38)
        self.assertEqual(reboot["power_request"], "restart")
        self.access.drop_activity(device, "restart")
        offline = await self.call("admin", "read", device)
        self.assertNotIn("uptime_seconds", offline)
        self.assertEqual(offline["requested_at"], reboot["changed_at"])
        online = await send("awake", 5)
        self.assertEqual(online["last_request"], "restart")
        self.assertEqual(online["uptime_seconds"], 5)
        sensitive = {"uptime_seconds", "changed_at", "requested_at", "last_request"}
        self.assertTrue(sensitive.isdisjoint(await self.call("guest", "read", device)))
        self.assertTrue(all(sensitive.isdisjoint(report) for report in published))
        self.assertTrue(sensitive.isdisjoint(self.access.devices[device]))
        await self.call("admin", "forget", device)
        self.assertNotIn(device, self.access.timelines)

    async def test_only_the_matching_pairing_closes_on_refresh(self):
        self.users["owner"].is_admin = True
        personal = await self.call("owner", "start")
        power = await self.call("owner", "start_power")

        async def pending(pairing, user="owner"):
            result = await self.call(user, "list", pairing_id=pairing["pairing_id"])
            self.assertNotIn(pairing["code"], str(result))
            return result["pairing_pending"]

        self.assertTrue(await pending(personal))
        self.assertTrue(await pending(power))
        self.assertFalse(await pending(power, "guest"))
        with self.assertRaises(PermissionError):
            await self.call("agent", "pair", device="second", code=personal["pairing_id"])
        await private.open_device(self.hass, self.access, self.store, dict(type="pair_power", code=power["code"]))
        self.assertFalse(await pending(power))
        self.assertTrue(await pending(personal))
        await private.open_device(self.hass, self.access, self.store, dict(type="pair", code=personal["code"]))
        self.assertFalse(await pending(personal))
        self.assertEqual(len(await self.call("owner", "list")), 3)

    async def test_cancel_only_revokes_the_current_users_matching_code(self):
        old = (await self.call("owner", "start"))["code"]
        code = (await self.call("owner", "start"))["code"]
        await self.call("owner", "cancel_pairing", code=old)
        await self.call("guest", "cancel_pairing", code=code)
        self.assertIn(code, self.access.codes)
        await self.call("owner", "cancel_pairing", code=code)
        with self.assertRaises(PermissionError):
            await self.call("agent", "pair", device="second", code=code)
        self.assertTrue((await self.call("owner", "read"))["available"])

    async def test_rule_names_follow_private_grants_only(self):
        await self.share("rule_2")
        rules = {"rule_1": True, "rule_2": False}
        names = {"rule_1": "Movie", "rule_2": "Work"}
        await self.call("agent", "report", unlocked=True, rules=rules, rule_names=names)
        self.assertEqual((await self.call("owner", "read"))["rule_names"], names)
        self.assertEqual((await self.call("guest", "read"))["rule_names"], {"rule_2": "Work"})
        self.assertEqual(self.access.fields("desktop", list(rules)), rules)
        for invalid in ({"rule_3": "Missing"}, {"rule_1": "x" * 65}, {"rule_1": "a\nb"}):
            with self.assertRaises(PermissionError):
                await self.call("agent", "report", unlocked=True, rules=rules, rule_names=invalid)
        await self.call("agent", "report", unlocked=True, rules=rules)
        self.assertNotIn("rule_names", await self.call("owner", "read"))

    def test_sensor_never_infers_shutdown_or_idle_from_missing_data(self):
        for activity in ("active", "playing", "held", "grace", "idle", "locked", "unknown"):
            state, attrs = private.sensor_values((activity, "awake", "off"))
            self.assertEqual(state, activity)
            expected = None if activity == "unknown" else activity not in ("idle", "locked")
            self.assertIs(attrs["in_use"], expected)
        state, attrs = private.sensor_values(private.OFFLINE)
        self.assertEqual(state, "offline")
        self.assertIsNone(attrs["in_use"])
        self.assertEqual(attrs["power_state"], "unknown")
        self.assertEqual(private.sensor_values(None), (None, {}))
        for power in ("suspending", "resuming", "shutting_down"):
            state, attrs = private.sensor_values(("unknown", power, "off"))
            self.assertEqual(state, power)
            self.assertIsNone(attrs["in_use"])

    async def test_activity_is_opt_in_and_expires(self):
        published = []
        self.access.on_activity = lambda device, values: published.append(values)
        await self.share("window")
        await self.call("agent", "report", unlocked=True, activity="playing", media="Film", display="off")
        self.assertEqual(published, [])
        self.assertNotIn("activity", await self.call("guest", "read"))
        for user in ("guest", "admin", "agent"):
            with self.assertRaises(PermissionError):
                await self.call(user, "sharing", shared=True)
        await self.call("owner", "sharing", shared=True)
        self.assertEqual(published, [("playing", "awake", "off")])
        await self.call("agent", "report", unlocked=False, activity="locked")
        self.assertEqual(published[-1], ("locked", "awake", "unknown"))
        self.assertFalse((await self.call("owner", "read"))["available"])
        self.access.drop_activity("desktop")
        self.assertEqual(published[-1], private.OFFLINE)
        await self.call("owner", "sharing", shared=False)
        await self.report()
        self.assertIsNone(published[-1])

    async def test_disconnect_reason_is_ephemeral_and_permission_scoped(self):
        published = []
        self.access.on_activity = lambda _, values: published.append(private.sensor_values(values))
        await self.share("activity")
        await self.call("owner", "automation", rights=["activity", "disconnect_reason"])
        stale = self.access.activity["desktop"]
        await self.report()
        self.access.close_report("desktop", stale, "manual")
        self.assertTrue((await self.call("owner", "read"))["available"])
        for power, reason in (("suspending", "suspend"), ("awake", "connection_lost"),
                              ("shutting_down", "unknown")):
            with patch.object(private, "LIFETIME", 0.01):
                await self.call("agent", "report", unlocked=False, power=power)
                self.assertNotIn("disconnect_reason", published[-1][1])
                await asyncio.sleep(0.04)
            self.assertEqual(published[-1], ("offline", {"in_use": None, "disconnect_reason": reason}))
            self.assertNotIn("disconnect_reason", await self.call("guest", "read"))
            self.assertEqual((await self.call("owner", "read"))["disconnect_reason"], reason)
        await self.call("owner", "automation", rights=["activity"])
        self.assertNotIn("disconnect_reason", published[-1][1])
        await self.report()
        self.assertNotIn("disconnect_reason", await self.call("owner", "read"))

    async def test_transition_clears_titles_and_commands(self):
        await self.call("owner", "request", action="lock")
        reply = await self.call("agent", "report", unlocked=True, window="Document", power="suspending")
        self.assertIsNone(reply["action"])
        result = await self.call("owner", "read")
        self.assertNotIn("window", result)
        self.assertEqual(result["power"], "suspending")
        with self.assertRaises(PermissionError):
            await self.call("agent", "report", unlocked=True, activity="Film")

    async def test_disable_clears_live_access_and_commands(self):
        await self.call("owner", "sharing", shared=True)
        await self.report()
        await self.call("owner", "request", action="lock")
        await self.call("owner", "start")
        published = []
        self.access.on_activity = lambda _, values: published.append(values)
        self.access.set_enabled(False)
        self.assertEqual(published, [None])
        for cache in (self.access.activity, self.access.codes, self.access.live, self.access.pending):
            self.assertFalse(cache)
        with self.assertRaises(PermissionError):
            await self.report()
        with self.assertRaises(PermissionError):
            await self.call("owner", "read")
        self.access.set_enabled(True)
        self.assertFalse((await self.call("owner", "read"))["available"])
        self.assertIsNone((await self.report())["action"])

    async def test_sensor_alias_clears_on_revocation_even_offline(self):
        published = []
        self.access.on_activity = lambda _, values: published.append(private.sensor_values(values))
        await self.call("owner", "rename", name="Study")
        await self.call("owner", "automation", rights=["power"])
        self.assertNotIn("name", published[-1][1])
        await self.call("owner", "automation", rights=["power", "name"])
        self.assertEqual(published[-1][1]["name"], "Study")
        self.access.drop_activity("desktop", "logoff")
        self.assertEqual(published[-1][1]["name"], "Study")
        self.assertNotIn("disconnect_reason", published[-1][1])
        await self.call("owner", "automation", rights=["power"])
        self.assertNotIn("name", published[-1][1])
        self.assertNotIn("name", (await self.call("owner", "read"))["automation"])

    async def test_picker_only_returns_authorized_labels(self):
        await self.call("owner", "rename", name="Study")
        self.assertEqual(await self.call("admin", "choices"), [])
        await self.share("media")
        self.assertEqual(await self.call("guest", "choices"), [{"device": "desktop", "name": ""}])
        await self.share("name")
        self.assertEqual(await self.call("guest", "choices"), [{"device": "desktop", "name": "Study"}])
        self.users["owner"].is_active = False
        self.assertEqual(await self.call("guest", "choices"), [])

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

    async def test_media_status_is_private_and_rechecked_before_delivery(self):
        await self.share("activity")
        await self.call("agent", "report", unlocked=True, can_toggle=True)
        self.assertNotIn("can_toggle", await self.call("guest", "read"))
        self.assertTrue((await self.call("owner", "read"))["can_toggle"])
        await self.call("owner", "request", action="play_pause")
        self.assertTrue((await self.call("owner", "read"))["command_pending"])
        with self.assertRaises(private.CommandPending):
            await self.call("owner", "request", action="play_pause")
        reply = await self.call("agent", "report", unlocked=True, can_toggle=False)
        self.assertIsNone(reply["action"])
        with self.assertRaises(private.MediaUnavailable):
            await self.call("owner", "request", action="play_pause")
        await self.call("owner", "request", action="lock")
        self.assertEqual((await self.report())["action"], "lock")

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
