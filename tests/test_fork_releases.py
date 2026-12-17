"""Check both release sources without Home Assistant or a live GitHub server."""

import importlib.util
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, call

PATH = Path(__file__).resolve().parents[1] / "custom_components/umbral_bridge/releases.py"
SPEC = importlib.util.spec_from_file_location("releases", PATH)
releases = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(releases)

API = "https://api.github.com/repos/UmbralBridge/Integration/releases"
PAGE = "https://github.com/UmbralBridge/Integration/releases"


def reply(status, data):
    response = MagicMock(status=status, json=AsyncMock(return_value=data))
    response.__aenter__.return_value = response
    return response


class ForkReleaseTests(unittest.IsolatedAsyncioTestCase):
    async def test_only_newer_stable_versions(self):
        for tag, expected in (("v10.9.9", "10.14.1"), ("10.14.1", "10.14.1"), ("v10.15.0", "10.15.0")):
            session = MagicMock()
            session.get.return_value = reply(200, {"tag_name": tag, "html_url": "https://example.org/"})
            version, url = await releases.latest_integration(session, "10.14.1")
            session.get.assert_called_once_with(API + "/latest", allow_redirects=False)
            self.assertEqual(version, expected)
            self.assertEqual(url, PAGE + "/tag/" + tag if expected == "10.15.0" else PAGE)

    async def test_empty_fork(self):
        session = MagicMock()
        session.get.side_effect = [reply(404, {}), reply(200, [])]
        self.assertEqual(await releases.latest_integration(session, "10.14.1"), ("10.14.1", PAGE))
        self.assertEqual(session.get.call_args_list, [
            call(API + "/latest", allow_redirects=False),
            call(API + "?per_page=1", allow_redirects=False),
        ])

    async def test_unavailable_and_invalid_replies(self):
        for responses in (
            [reply(404, {}), reply(404, {})], [reply(403, {})], [reply(302, {})],
            [reply(200, {"tag_name": "v11.0.0", "draft": True})],
            [reply(200, {"tag_name": "v11.0.0-beta.2"})],
            [reply(200, {"tag_name": "../latest"})],
        ):
            session = MagicMock()
            session.get.side_effect = responses
            with self.assertRaises(ValueError):
                await releases.latest_integration(session, "10.14.1")

    def test_windows_links(self):
        link = "https://github.com/UmbralBridge/Companion/releases/tag/v10.15.0-beta.1"
        self.assertEqual(releases.client_release_url(link), link)
        for value in (None, link.replace("UmbralBridge/Companion", "genio720/HASS.Agent.NET10"), link + "/../other", PAGE):
            self.assertIsNone(releases.client_release_url(value))
