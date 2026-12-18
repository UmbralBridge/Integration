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

COMPONENT = Path(__file__).resolve().parents[1] / "custom_components/umbral_bridge"


def load(name):
    spec = importlib.util.spec_from_file_location("test_device." + name, COMPONENT / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


with patch.dict(sys.modules, {
    "test_device.const": SimpleNamespace(DOMAIN="umbral_bridge"),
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
        self.assertTrue(ok["supports_rule_names"])
        self.device = ok["device"]
        self.secret = ok["credential"]
        self.report = dict(type="umbral_bridge/private", id=1, op="report", device=self.device,
                           unlocked=True, activity="playing", power="awake", display="on",
                           window="Document", media="Film")
        return ws

    async def owner_call(self, op, **values):
        return await private.handle_private(self.hass, self.access, self.store, "owner",
                                            dict(op=op, device=self.device, **values))

    async def test_physical_pairing_scope_expiry_and_revocation(self):
        self.device = "unused"
        code = (await self.owner_call("start_power"))["code"]
        _, denied = await self.connect(type="pair", code=code)
        self.assertEqual(denied["type"], "device_denied")
        _, ok = await self.connect(type="pair_power", code=code)
        self.device = ok["device"]
        secret = ok["credential"]
        self.assertNotIn(secret, str(self.store.async_save.call_args))
        for hello in (dict(type="pair_power", code=code), dict(type="resume", credential=secret)):
            _, denied = await self.connect(**hello)
            self.assertEqual(denied["type"], "device_denied")
        ws, ok = await self.connect(type="resume_power", credential=secret)
        self.assertEqual(ok["type"], "device_ok")
        await ws.send_json({"type": "power", "event": "awake"})
        self.assertEqual(await ws.receive_json(), {"type": "power_ok"})
        result = await self.owner_call("read")
        self.assertTrue(result["physical"] and result["available"])
        self.assertEqual(result["power"], "awake")
        self.assertFalse(result["automation"])
        self.assertEqual(self.access.rights("guest", self.device), ())
        for key in ("ip", "activity", "media", "window", "display"):
            self.assertNotIn(key, result)
        for op, params in (("request", dict(action="lock")), ("automation", dict(rights=["window"])),
                           ("grant", dict(recipient="guest", rights=["power"])), ("sharing", dict(shared=True))):
            with self.assertRaises(PermissionError):
                await self.owner_call(op, **params)
        await self.owner_call("automation", rights=["power", "disconnect_reason"])
        with patch.object(private, "LIFETIME", 0.05):
            await ws.send_json({"type": "power", "event": "restart"})
            self.assertEqual(await ws.receive_json(), {"type": "power_ok"})
            await asyncio.sleep(0.1)
            self.assertEqual((await self.owner_call("read"))["disconnect_reason"], "restart")
        await ws.send_json({"type": "power", "event": "awake"})
        await ws.receive_json()
        self.assertNotIn("disconnect_reason", await self.owner_call("read"))
        await ws.send_json({"type": "power", "event": "awake", "window": "private"})
        self.assertEqual((await ws.receive_json())["type"], "device_denied")
        ws, _ = await self.connect(type="resume_power", credential=secret)
        await self.owner_call("forget")
        await ws.send_json({"type": "power", "event": "awake"})
        self.assertEqual((await ws.receive_json())["type"], "device_denied")

    async def test_personal_codes_and_credentials_do_not_pair_the_machine(self):
        _, denied = await self.connect(type="pair_power", code=self.code)
        self.assertEqual(denied["type"], "device_denied")
        await self.pair()
        _, denied = await self.connect(type="resume_power", credential=self.secret)
        self.assertEqual(denied["type"], "device_denied")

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
        self.assertEqual(reply, {"type": "device_ok", "device": self.device, "supports_rule_names": True,
                                 "supports_media_status": True, "supports_playback": True, "supports_sessions": True,
                                 "supports_groups": True})

        await ws.send_json(dict(self.report, can_toggle=False))
        self.assertTrue((await ws.receive_json())["success"])
        with self.assertRaises(private.MediaUnavailable):
            await self.owner_call("request", action="play_pause")
        await self.owner_call("forget")
        await ws.send_json(self.report)
        self.assertEqual((await ws.receive_json())["type"], "device_denied")
        _, denied = await self.connect(type="resume", credential=self.secret)
        self.assertEqual(denied["type"], "device_denied")

    async def test_normal_close_notice_and_reconnect(self):
        ws = await self.pair()
        for reason in ("manual", "logoff", "shutdown", "restart", "unknown"):
            await ws.send_json(self.report)
            self.assertTrue((await ws.receive_json())["success"])
            self.assertNotIn("disconnect_reason", await self.owner_call("read"))
            await ws.close(code=1000, message=reason.encode())
            for _ in range(30):
                if self.device not in self.access.activity:
                    break
                await asyncio.sleep(.01)
            data = await self.owner_call("read")
            self.assertEqual(data["activity"], "offline")
            self.assertEqual(data["disconnect_reason"], reason)
            self.assertNotIn("window", data)
            ws, _ = await self.connect(type="resume", credential=self.secret)
        await ws.close()

    async def test_physical_uptime_is_optional_and_strict(self):
        code = self.access.start("owner", physical=True)
        _, setup = await self.connect(type="pair_power", code=code)
        self.device = setup["device"]
        for bad in (-1, True, 2**32, 4.5, "12", None):
            ws, hello = await self.connect(type="resume_power", credential=setup["credential"])
            self.assertTrue(hello["supports_uptime"])
            await ws.send_json(dict(type="power", event="awake", uptime_seconds=bad))
            self.assertEqual((await ws.receive_json())["type"], "device_denied")
        ws, _ = await self.connect(type="resume_power", credential=setup["credential"])
        await ws.send_json(dict(type="power", event="awake", uptime_seconds=123456))
        self.assertEqual((await ws.receive_json())["type"], "power_ok")
        self.assertEqual((await self.owner_call("read"))["uptime_seconds"], 123456)
        await ws.close()

    async def test_only_admin_can_remove_restored_unlinked_sensor_after_recheck(self):
        await self.pair()
        entries = {
            key: SimpleNamespace(entity_id=key, unique_id=private.sensor_id(device), platform="umbral_bridge")
            for key, device in (("sensor.old", "unlinked"), ("sensor.paired", self.device),
                                ("sensor.online", "online"), ("sensor.other", "other"))
        }
        entries["sensor.other"].platform = "other"
        registry = SimpleNamespace(entities=entries, async_remove=MagicMock())
        self.hass.states = SimpleNamespace(get=lambda key: SimpleNamespace(
            state="awake" if key == "sensor.online" else "unavailable", attributes={"restored": True}))
        with patch.dict(sys.modules, {
            "homeassistant.helpers": SimpleNamespace(entity_registry=SimpleNamespace(async_get=lambda _: registry)),
            "test_device.const": SimpleNamespace(DOMAIN="umbral_bridge"),
        }):
            self.owner.is_admin = False
            with self.assertRaises(PermissionError):
                await self.owner_call("orphan_sensors")
            with self.assertRaises(PermissionError):
                await self.owner_call("remove_orphan", entity_id="sensor.old")
            self.owner.is_admin = True
            self.assertEqual(await self.owner_call("orphan_sensors"), ["sensor.old"])
            self.access.devices["unlinked"] = {}
            with self.assertRaises(PermissionError):
                await self.owner_call("remove_orphan", entity_id="sensor.old")
            registry.async_remove.assert_not_called()
            del self.access.devices["unlinked"]
            await self.owner_call("remove_orphan", entity_id="sensor.old")
            registry.async_remove.assert_called_once_with("sensor.old")

    async def test_group_filters_changed_players_and_never_resumes_an_unrelated_pause(self):
        ws = await self.pair()
        a = dict(id="a"*32, player="VLC", kind="video", state="playing", group=True,
                 title="", toggle=True, use_window=False)
        b = dict(a, id="b"*32, kind="music", player="foobar2000")
        frame = dict(self.report, media_sessions=[a, b], media_selected=a["id"],
                     media_state="playing", media_session_count=2)
        await ws.send_json(frame)
        self.assertTrue((await ws.receive_json())["success"])
        ids = [a["id"], b["id"]]
        self.access.grant("owner", self.device, "guest", ["play_pause"])
        with self.assertRaises(PermissionError):
            self.access.request("guest", self.device, "play_pause", expected="playing", session_ids=ids)
        with self.assertRaises(PermissionError):
            await self.owner_call("request", action="play_pause", session_ids=ids*2, expected_state="playing")
        await self.owner_call("request", action="play_pause", session_ids=ids, expected_state="playing")
        b["state"] = "paused"
        await ws.send_json(dict(frame, id=2))
        self.assertEqual((await ws.receive_json())["result"],
                         dict(action="play_pause", session_ids=ids[:1], expected_state="playing"))
        a.update(state="paused", resumable=True)
        await ws.send_json(dict(frame, id=3))
        await ws.receive_json()
        with self.assertRaises(private.MediaUnavailable):
            await self.owner_call("request", action="play_pause", session_ids=ids, expected_state="paused")
        await self.owner_call("request", action="play_pause", session_ids=ids[:1], expected_state="paused")
        await ws.send_json(dict(frame, id=4))
        self.assertEqual((await ws.receive_json())["result"],
                         dict(action="play_pause", session_ids=ids[:1], expected_state="paused"))
        await ws.close()

    async def test_targeted_player_is_ephemeral_and_never_redirected(self):
        ws = await self.pair()
        first = dict(id="a"*32, player="player", kind="music", state="paused",
                     title="Song", toggle=True, use_window=False)
        second = dict(first, id="b"*32, title="Another song")
        frame = dict(self.report, media_sessions=[first, second], media_selected=first["id"],
                     media_state="paused", media_player="player", media_session_count=2)
        await ws.send_json(frame)
        self.assertTrue((await ws.receive_json())["success"])
        self.assertEqual((await self.owner_call("read"))["media_sessions"], [first, second])
        await self.owner_call("request", action="play_pause", session_id=second["id"])
        await ws.send_json(dict(frame, id=2, media_sessions=[second, first]))
        self.assertEqual((await ws.receive_json())["result"], {"action": "play_pause", "session_id": second["id"]})
        await self.owner_call("request", action="play_pause", session_id=second["id"])
        await ws.send_json(dict(frame, id=3, media_sessions=[first], media_session_count=1))
        self.assertIsNone((await ws.receive_json())["result"]["action"])
        with self.assertRaises(private.MediaUnavailable):
            await self.owner_call("request", action="play_pause", session_id=second["id"])
        with self.assertRaises(private.MediaUnavailable):
            await self.owner_call("request", action="play_pause", session_id=first["id"], expected_state="playing")
        await self.owner_call("request", action="play_pause", session_id=first["id"], expected_state="paused")
        await ws.send_json(dict(frame, id=5, media_sessions=[dict(first, state="playing"), second]))
        self.assertIsNone((await ws.receive_json())["result"]["action"])
        self.assertNotIn("Song", str(self.access.devices))
        await ws.send_json(dict(frame, id=4, unlocked=False))
        self.assertNotIn("media_sessions", (await ws.receive_json())["result"])
        self.assertNotIn("media_sessions", await self.owner_call("read"))
        await ws.close()

    async def test_playback_without_counting_as_use(self):
        ws = await self.pair()
        fields = dict(media_playing=True, media_type="music", media_counts_as_activity=False)
        await ws.send_json(dict(self.report, activity="idle", media="", **fields))
        self.assertTrue((await ws.receive_json())["success"])
        data = await self.owner_call("read")
        self.assertEqual({key: data[key] for key in fields}, fields)
        await ws.send_json(dict(self.report, id=2))
        self.assertTrue((await ws.receive_json())["success"])
        self.assertTrue(fields.keys().isdisjoint(await self.owner_call("read")))
        await ws.close()

    async def test_rule_name_is_live_only(self):
        ws = await self.pair()
        await ws.send_json(dict(self.report, rules={"rule_1": False}, rule_names={"rule_1": "Película"}))
        self.assertTrue((await ws.receive_json())["success"])
        self.assertEqual((await self.owner_call("read"))["rule_names"], {"rule_1": "Película"})
        self.assertNotIn("Película", str(self.access.devices))
        await ws.send_json(dict(self.report, id=2, unlocked=False))
        self.assertTrue((await ws.receive_json())["success"])
        self.assertNotIn("rule_names", await self.owner_call("read"))
        await ws.close()

    async def test_two_pcs_same_account_and_ip(self):
        first = await self.pair()
        second, other = await self.connect(type="pair", code=self.access.start("owner"))
        other_id = other["device"]
        self.assertNotEqual(self.device, other_id)
        self.assertCountEqual(await self.owner_call("list"), [self.device, other_id])
        other_report = self.report | dict(device=other_id, activity="idle", window="Notes", media="")
        await self.owner_call("grant", recipient="guest", rights=["window"])
        await self.owner_call("sharing", shared=True)

        async def exchange(ws, msg):
            await ws.send_json(msg)
            return (await ws.receive_json())["result"]["action"]

        async def both():
            return await asyncio.gather(exchange(first, self.report), exchange(second, other_report))

        self.assertEqual(await both(), [None, None])
        await self.owner_call("request", action="play_pause")
        await private.handle_private(self.hass, self.access, self.store, "owner",
                                     dict(op="request", device=other_id, action="lock"))
        await self.owner_call("rename", name="  Salón  ")
        pc = await self.owner_call("read")
        other_pc = self.access.read("owner", other_id)
        self.assertEqual((pc["name"], pc["activity"], pc["window"]), ("Salón", "playing", "Document"))
        self.assertEqual((other_pc["name"], other_pc["activity"], other_pc["window"]), ("", "idle", "Notes"))
        self.assertEqual(pc["ip"], other_pc["ip"])
        self.assertNotIn(pc["ip"], str(self.store.async_save.call_args))
        self.assertTrue(pc["shared"])
        self.assertFalse(other_pc["shared"])
        self.assertEqual(await both(), ["play_pause", "lock"])
        guest = self.access.read("guest", self.device)
        self.assertEqual(guest["window"], "Document")
        self.assertNotIn("name", guest)
        self.assertNotIn("ip", guest)
        with self.assertRaises(PermissionError):
            self.access.read("guest", other_id)
        with self.assertRaises(PermissionError):
            await private.handle_private(self.hass, self.access, self.store, "guest",
                                         dict(op="rename", device=self.device, name="Guest"))
        restored = private.PrivateAccess(self.store.async_save.call_args.args[0])
        self.assertEqual(restored.read("owner", self.device)["name"], "Salón")
        self.assertNotIn("ip", restored.read("owner", self.device))
        self.access.drop_activity(self.device)
        self.assertNotIn("ip", await self.owner_call("read"))
        self.assertIn("ip", self.access.read("owner", other_id))
        await self.owner_call("forget")
        self.assertIsNone(await exchange(second, other_report))
        self.assertEqual(await self.owner_call("list"), [other_id])

    async def test_name_reset_validation_and_storage_failure(self):
        await self.pair()
        await self.owner_call("rename", name="PC 1")
        for invalid in ["x" * 65, "PC\n2", None, "PC\u202e2"]:
            with self.assertRaises(PermissionError):
                await self.owner_call("rename", name=invalid)
        self.store.async_save.side_effect = OSError
        with self.assertRaises(OSError):
            await self.owner_call("rename", name="PC 2")
        self.assertEqual((await self.owner_call("read"))["name"], "PC 1")
        self.store.async_save.side_effect = None
        await self.owner_call("rename", name="")
        self.assertEqual((await self.owner_call("read"))["name"], "")

    async def test_independent_fields_and_automation_commands(self):
        ws = await self.pair()
        updates = []
        self.access.on_activity = lambda _, data: updates.append(private.sensor_values(data))
        await self.owner_call("grant", recipient="guest", rights=["display", "ip", "rule_1"])
        await self.owner_call("automation", rights=["rule_2", "power", "play_pause"])
        await ws.send_json(self.report | {"rules": {"rule_1": True, "rule_2": False}})
        self.assertTrue((await ws.receive_json())["success"])
        guest = self.access.read("guest", self.device)
        self.assertEqual(set(guest), {"display", "ip", "rule_1", "rights", "available"})
        self.assertTrue(guest["rule_1"])
        self.assertEqual(updates[-1], ("awake", {"power_state": "awake", "rule_2": False}))
        with self.assertRaises(PermissionError):
            await private.handle_private(self.hass, self.access, self.store, "guest",
                                         dict(op="automation", device=self.device, rights=["window"]))
        with self.assertRaises(PermissionError):
            await private.automation_command(self.hass, self.access, "guest", self.device, "play_pause")
        with self.assertRaises(PermissionError):
            await private.automation_command(self.hass, self.access, None, self.device, "lock")
        await private.automation_command(self.hass, self.access, None, self.device, "play_pause")
        await ws.send_json(self.report)
        self.assertEqual((await ws.receive_json())["result"]["action"], "play_pause")
        await private.automation_command(self.hass, self.access, None, self.device, "play_pause")
        await self.owner_call("automation", rights=["media"])
        self.assertEqual(updates[-1], ("online", {"media": "Film"}))
        await ws.send_json(self.report | {"unlocked": False, "activity": "locked"})
        self.assertIsNone((await ws.receive_json())["result"]["action"])
        self.assertEqual(updates[-1], ("online", {}))
        await self.owner_call("automation", rights=[])
        self.assertEqual(updates[-1], (None, {}))
        await ws.send_json(self.report | {"rules": {"rule_1": "secret"}})
        self.assertEqual((await ws.receive_json())["type"], "device_denied")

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
