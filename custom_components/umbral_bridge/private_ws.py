"""Private mode uses direct WebSocket replies. Publication requires explicit owner consent."""

import asyncio
from hashlib import sha256
from pathlib import Path

import voluptuous as vol
from aiohttp import WSMsgType, web
from homeassistant.components import frontend, websocket_api
from homeassistant.components.http import HomeAssistantView, StaticPathConfig
from homeassistant.helpers.discovery import async_load_platform
from homeassistant.helpers.storage import Store

from .const import DOMAIN
from .private_access import (
    ACTIVITY,
    COMMANDS,
    DISPLAY,
    MEDIA_STATES,
    MEDIA_TYPES,
    POWER,
    POWER_EVENTS,
    RIGHTS,
    RULES,
    CommandPending,
    MediaUnavailable,
    PrivateAccess,
    automation_command,
    device_report,
    handle_private,
    open_device,
    power_report,
)

KEY = "umbral_bridge.private"
CARD_URL = "/umbral_bridge/umbral-bridge-card.js"
IDENTIFIER = vol.All(str, vol.Match(r"^[a-f0-9]{32}\Z"))
TITLE = vol.All(str, vol.Length(max=512))


HELLO = vol.Any(
    {vol.Required("type"): "pair_power", vol.Required("code"): IDENTIFIER},
    {vol.Required("type"): "resume_power", vol.Required("credential"): vol.All(str, vol.Match(r"^[a-f0-9]{64}\Z"))},
    {vol.Required("type"): "pair", vol.Required("code"): IDENTIFIER},
    {vol.Required("type"): "resume", vol.Required("credential"): vol.All(str, vol.Match(r"^[a-f0-9]{64}\Z"))},
)
POWER_REPORT = vol.Schema({
    vol.Required("type"): "power",
    vol.Required("event"): vol.In(POWER_EVENTS),
    vol.Optional("uptime_seconds"): vol.All(int, vol.Range(min=0, max=2**32 - 1)),
})
REPORT = vol.Schema({
    "type": "umbral_bridge/private",
    "op": "report",
    "device": IDENTIFIER,
    "id": vol.All(int, vol.Range(min=1)),
    "activity": vol.In(ACTIVITY),
    "power": vol.In(POWER),
    "display": vol.In(DISPLAY),
    "unlocked": bool,
    "window": TITLE,
    "media": TITLE,
    vol.Optional("rules"): {vol.Optional(key): bool for key in RULES},
    vol.Optional("media_sessions"): vol.All([{
        vol.Required("id"): IDENTIFIER,
        vol.Required("player"): vol.All(str, vol.Length(max=64)),
        vol.Required("kind"): vol.In(MEDIA_TYPES),
        vol.Required("state"): vol.In(("playing", "paused")),
        vol.Required("toggle"): bool,
        vol.Optional("group"): bool,
        vol.Optional("resumable"): bool,
        vol.Required("title"): vol.All(str, vol.Length(max=160)),
        vol.Required("use_window"): bool,
    }], vol.Length(max=16)),
    vol.Optional("media_selected"): IDENTIFIER,
    vol.Optional("media_state"): vol.In(MEDIA_STATES),
    vol.Optional("media_player"): vol.All(str, vol.Length(max=64)),
    vol.Optional("media_session_count"): vol.All(int, vol.Range(min=0)),
    vol.Optional("media_playing"): bool,
    vol.Optional("media_type"): vol.In(MEDIA_TYPES),
    vol.Optional("media_counts_as_activity"): bool,
    vol.Optional("can_toggle"): bool,
    vol.Optional("rule_names"): {vol.Optional(key): vol.All(str, vol.Length(min=1, max=64)) for key in RULES},
}, required=True)


class DeviceView(HomeAssistantView):
    """Dedicated native client socket. Authenticate the first frame instead of an HA user."""

    url = "/api/umbral_bridge/device"
    name = "api:umbral_bridge:device"
    requires_auth = False

    def __init__(self, hass):
        self.hass = hass
        self.pending = 0

    async def get(self, request):
        if "Origin" in request.headers or request.query_string:
            raise web.HTTPForbidden
        access, store, lock = self.hass.data[KEY]
        if not access.enabled or self.pending >= 16:
            raise web.HTTPServiceUnavailable
        ws = web.WebSocketResponse(max_msg_size=65536, compress=False, timeout=2)
        self.pending += 1
        try:
            try:
                await ws.prepare(request)
                async with asyncio.timeout(10):
                    await ws.send_json({"type": "device_auth_required"})
                    frame = await ws.receive()
                    if frame.type != WSMsgType.TEXT:
                        raise PermissionError
                    hello = HELLO(frame.json())
                    del frame
                async with lock:
                    session, reply = await open_device(self.hass, access, store, hello)
                physical = hello["type"] in ("pair_power", "resume_power")
                if physical:
                    await ws.send_json({**reply, "supports_uptime": True})
                    if hello["type"] == "pair_power":
                        return ws
                else:
                    await ws.send_json({**reply, "supports_rule_names": True, "supports_media_status": True,
                                        "supports_playback": True, "supports_sessions": True,
                                        "supports_groups": True})
                del hello, reply
            finally:
                self.pending -= 1
            last_report = None
            while True:
                frame = await ws.receive(timeout=30)
                if physical:
                    if frame.type != WSMsgType.TEXT:
                        break
                    report = POWER_REPORT(frame.json())
                    async with lock:
                        await power_report(self.hass, access, session, report["event"], report.get("uptime_seconds"))
                    await ws.send_json({"type": "power_ok"})
                    continue
                if frame.type == WSMsgType.CLOSE and frame.data == 1000:
                    async with lock:
                        access.close_report(session[0], last_report, frame.extra)
                    break
                if frame.type != WSMsgType.TEXT:
                    break
                msg = REPORT(frame.json())
                async with lock:
                    result = await device_report(self.hass, access, session, msg, request.remote)
                    last_report = access.activity.get(session[0])
                await ws.send_json({"type": "result", "id": msg["id"], "success": True, "result": result})
                del msg, frame
        except (PermissionError, ValueError, TypeError, vol.Invalid, TimeoutError, RecursionError):
            if ws.prepared and not ws.closed:
                await ws.send_json({"type": "device_denied"})
        finally:
            if ws.prepared:
                await ws.close()
        return ws


async def async_register(hass, config):
    """Keep the private registry outside config entries and the entity registry."""
    # Serve only the bundled module. Private data stays on the authenticated socket.
    card = Path(__file__).with_name("umbral-bridge-card.js")
    await hass.http.async_register_static_paths(
        [StaticPathConfig(CARD_URL, str(card), cache_headers=False)]
    )
    # Invalidate cached dashboard modules even when upgrading from an older release.
    content = await hass.async_add_executor_job(card.read_bytes)
    frontend.add_extra_js_url(hass, f"{CARD_URL}?v={sha256(content).hexdigest()[:16]}")
    store = Store(hass, 1, KEY, private=True, atomic_writes=True)
    devices = await store.async_load()
    if devices is not None and not isinstance(devices, dict):
        raise ValueError("Invalid private PC registry")
    access = PrivateAccess(devices if devices is not None else {})
    access.set_enabled(DOMAIN in config)
    hass.data[KEY] = (access, store, asyncio.Lock())
    hass.http.register_view(DeviceView(hass))
    hass.async_create_task(async_load_platform(hass, "sensor", DOMAIN, {"private_activity": True}, config))
    websocket_api.async_register_command(hass, ws_private)

    async def command(call):
        from homeassistant.exceptions import ServiceValidationError

        async with hass.data[KEY][2]:
            try:
                await automation_command(hass, access, call.context.user_id, call.data["device"], call.data["action"])
            except PermissionError as err:
                raise ServiceValidationError("PC unavailable or command not authorized") from err

    hass.services.async_register(
        DOMAIN, "private_command", command,
        schema=vol.Schema({vol.Required("device"): IDENTIFIER, vol.Required("action"): vol.In(COMMANDS)}),
    )


async def async_set_enabled(hass, enabled):
    """Serialize lifecycle changes with authenticated reports."""
    access, _, lock = hass.data[KEY]
    async with lock:
        access.set_enabled(enabled)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "umbral_bridge/private",
        vol.Required("op"): vol.In(("start", "start_power", "cancel_pairing", "pair", "list", "choices", "grant", "read", "request", "report", "forget", "sharing", "rename", "automation", "orphan_sensors", "remove_orphan")),
        vol.Optional("entity_id"): vol.All(str, vol.Length(max=255)),
        vol.Optional("device"): IDENTIFIER,
        vol.Optional("code"): IDENTIFIER,
        vol.Optional("pairing_id"): IDENTIFIER,
        vol.Optional("recipient"): IDENTIFIER,
        vol.Optional("rights"): [vol.In(RIGHTS)],
        vol.Optional("action"): vol.In(COMMANDS),
        vol.Optional("session_id"): IDENTIFIER,
        vol.Optional("session_ids"): vol.All([IDENTIFIER], vol.Length(min=1, max=16)),
        vol.Optional("expected_state"): vol.In(("playing", "paused")),
        vol.Optional("shared"): bool,
        vol.Optional("name"): vol.All(str, vol.Length(max=64)),
        vol.Optional("activity"): vol.In(ACTIVITY),
        vol.Optional("power"): vol.In(POWER),
        vol.Optional("display"): vol.In(DISPLAY),
        vol.Optional("unlocked"): bool,
        vol.Optional("window"): TITLE,
        vol.Optional("media"): TITLE,
    }
)
@websocket_api.async_response
async def ws_private(hass, connection, msg):
    """Check the authenticated account again for each request, including queued actions."""
    access, store, lock = hass.data[KEY]
    try:
        async with lock:
            result = await handle_private(hass, access, store, connection.user.id, msg)
        connection.send_result(msg["id"], result)
    except CommandPending:
        connection.send_error(msg["id"], "command_pending", "Command pending")
    except MediaUnavailable:
        connection.send_error(msg["id"], "media_unavailable", "No media target")
    except (KeyError, PermissionError):
        connection.send_error(msg["id"], "unauthorized", "Private access unavailable")
