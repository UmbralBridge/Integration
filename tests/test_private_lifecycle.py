"""Load the actual private platform with Home Assistant's setup machinery."""

from homeassistant.config_entries import ConfigEntryState
from pytest_homeassistant.common import MockConfigEntry

from custom_components.umbral_bridge.const import DOMAIN
from custom_components.umbral_bridge.private_ws import KEY


async def test_private_entry_lifecycle(hass):
    entry = MockConfigEntry(domain=DOMAIN, unique_id="private_only", data={"private_only": True})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.LOADED
    assert hass.data[KEY][0].enabled
    assert hass.services.has_service(DOMAIN, "private_command")
    assert await hass.config_entries.async_unload(entry.entry_id)
    assert not hass.data[KEY][0].enabled
    assert await hass.config_entries.async_setup(entry.entry_id)
    assert hass.data[KEY][0].enabled


async def test_reject_legacy_entry(hass):
    entry = MockConfigEntry(domain=DOMAIN, data={"ha_api": True})
    entry.add_to_hass(hass)
    assert not await hass.config_entries.async_setup(entry.entry_id)
    assert entry.state is ConfigEntryState.SETUP_ERROR
    assert not hass.data[KEY][0].enabled
