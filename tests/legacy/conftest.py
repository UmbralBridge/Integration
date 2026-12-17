"""Exercise retained historical code without registering these hooks in production."""

import pytest
from homeassistant import config_entries

from custom_components import umbral_bridge as component
from custom_components.umbral_bridge.config_flow import _UpstreamFlow


@pytest.fixture(autouse=True)
def legacy_platform(monkeypatch):
    for hook in ("setup", "setup_entry", "unload_entry", "remove_entry"):
        monkeypatch.setattr(component, f"async_{hook}", getattr(component, f"_upstream_{hook}"), raising=False)

    class LegacyFlow(_UpstreamFlow, config_entries.ConfigFlow):
        """Test-only discovery flow for historical transport tests."""

    monkeypatch.setitem(config_entries.HANDLERS, component.DOMAIN, LegacyFlow)
