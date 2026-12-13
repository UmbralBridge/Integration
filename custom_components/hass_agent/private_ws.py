"""Private mode uses direct WebSocket replies. Never put a title on the event bus."""

import asyncio

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.helpers.storage import Store

from .private_access import COMMANDS, RIGHTS, PrivateAccess, handle_private

KEY = "hass_agent.private"
IDENTIFIER = vol.All(str, vol.Match(r"^[a-f0-9]{32}\Z"))
TITLE = vol.All(str, vol.Length(max=512))


async def async_register(hass):
    """Keep the private registry outside config entries and the entity registry."""
    store = Store(hass, 1, KEY, private=True)
    access = PrivateAccess(await store.async_load() or {})
    hass.data[KEY] = (access, store, asyncio.Lock())
    websocket_api.async_register_command(hass, ws_private)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "hass_agent/private",
        vol.Required("op"): vol.In(("start", "pair", "list", "grant", "read", "request", "report", "forget")),
        vol.Optional("device"): IDENTIFIER,
        vol.Optional("code"): IDENTIFIER,
        vol.Optional("recipient"): IDENTIFIER,
        vol.Optional("rights"): [vol.In(RIGHTS)],
        vol.Optional("action"): vol.In(COMMANDS),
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
    except (KeyError, PermissionError):
        connection.send_error(msg["id"], "unauthorized", "Private access unavailable")
