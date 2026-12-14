"""Private mode uses direct WebSocket replies. Never put a title on the event bus."""

import asyncio
from pathlib import Path

import voluptuous as vol
from homeassistant.components import frontend, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.helpers.discovery import async_load_platform
from homeassistant.helpers.storage import Store

from .const import DOMAIN
from .private_access import ACTIVITY, DISPLAY, POWER, COMMANDS, RIGHTS, PrivateAccess, handle_private

KEY = "hass_agent.private"
CARD_URL = "/hass_agent/private-pc-card.js"
IDENTIFIER = vol.All(str, vol.Match(r"^[a-f0-9]{32}\Z"))
TITLE = vol.All(str, vol.Length(max=512))


async def async_register(hass, config):
    """Keep the private registry outside config entries and the entity registry."""
    # Serve only the bundled module. Private data stays on the authenticated socket.
    card = Path(__file__).with_name("private-pc-card.js")
    await hass.http.async_register_static_paths(
        [StaticPathConfig(CARD_URL, str(card), cache_headers=False)]
    )
    frontend.add_extra_js_url(hass, CARD_URL)
    store = Store(hass, 1, KEY, private=True)
    access = PrivateAccess(await store.async_load() or {})
    access.set_enabled(DOMAIN in config)
    hass.data[KEY] = (access, store, asyncio.Lock())
    hass.async_create_task(async_load_platform(hass, "sensor", DOMAIN, {"private_activity": True}, config))
    websocket_api.async_register_command(hass, ws_private)


async def async_set_enabled(hass, enabled):
    """Serialize lifecycle changes with authenticated reports."""
    access, _, lock = hass.data[KEY]
    async with lock:
        access.set_enabled(enabled)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "hass_agent/private",
        vol.Required("op"): vol.In(("start", "pair", "list", "grant", "read", "request", "report", "forget", "sharing")),
        vol.Optional("device"): IDENTIFIER,
        vol.Optional("code"): IDENTIFIER,
        vol.Optional("recipient"): IDENTIFIER,
        vol.Optional("rights"): [vol.In(RIGHTS)],
        vol.Optional("action"): vol.In(COMMANDS),
        vol.Optional("shared"): bool,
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
    except (KeyError, PermissionError):
        connection.send_error(msg["id"], "unauthorized", "Private access unavailable")
