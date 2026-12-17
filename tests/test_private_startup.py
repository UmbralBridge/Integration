"""Guard the exposed entry points without starting Home Assistant."""

import ast
import json
from pathlib import Path

COMPONENT = Path(__file__).resolve().parents[1] / "custom_components" / "umbral_bridge"


def test_marketplace_install_contains_the_card():
    manifest = json.loads((COMPONENT / "manifest.json").read_text(encoding="utf-8"))
    assert "frontend" in manifest["dependencies"]
    assert (COMPONENT / "umbral-bridge-card.js").is_file()
    module = ast.parse((COMPONENT / "private_ws.py").read_text(encoding="utf-8"))
    calls = {ast.unparse(node.func) for node in ast.walk(module) if isinstance(node, ast.Call)}
    assert "hass.http.async_register_static_paths" in calls
    assert "frontend.add_extra_js_url" in calls


def test_only_private_setup_is_registered():
    manifest = json.loads((COMPONENT / "manifest.json").read_text(encoding="utf-8"))
    assert "mqtt" not in manifest
    assert "mqtt" not in manifest["dependencies"]
    module = ast.parse((COMPONENT / "__init__.py").read_text(encoding="utf-8"))
    hooks = [node for node in module.body if isinstance(node, ast.AsyncFunctionDef)
             and node.name in ("async_setup", "async_setup_entry", "async_unload_entry")]
    assert len(hooks) == 3
    calls = {ast.unparse(node.func) for hook in hooks for node in ast.walk(hook) if isinstance(node, ast.Call)}
    assert "private_ws.async_register" in calls
    assert "private_ws.async_set_enabled" in calls
    assert not any("mqtt" in call or "ws_commands" in call or "services." in call
                   or "forward_entry" in call or "upstream" in call for call in calls)


def test_only_private_pairing_is_offered():
    module = ast.parse((COMPONENT / "config_flow.py").read_text(encoding="utf-8"))
    flows = [node for node in module.body if isinstance(node, ast.ClassDef)
             and any(keyword.arg == "domain" for keyword in node.keywords)]
    assert len(flows) == 1
    steps = {method.name for method in flows[0].body if isinstance(method, ast.AsyncFunctionDef)}
    assert steps == {"async_step_user"}
    assert "private_only" in ast.unparse(flows[0])
