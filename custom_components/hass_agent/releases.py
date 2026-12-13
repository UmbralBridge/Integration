"""Release sources for the two independent forks."""

import asyncio
import re

from packaging.version import Version

CLIENT_REPO = "genio720/HASS.Agent.NET10"
INTEGRATION_REPO = "genio720/HASS.Agent.NET10-Integration"
CLIENT_PAGE = f"https://github.com/{CLIENT_REPO}/releases"
INTEGRATION_PAGE = f"https://github.com/{INTEGRATION_REPO}/releases"
RELEASES_API = f"https://api.github.com/repos/{INTEGRATION_REPO}/releases"
TAG = re.compile(r"v?[0-9]+\.[0-9]+\.[0-9]+(?:-(?:alpha|beta|rc)\.[0-9]+)?")


def client_release_url(value):
    """Only show release links from the Windows fork."""
    if not isinstance(value, str):
        return None
    if value in (CLIENT_PAGE, CLIENT_PAGE + "/latest"):
        return value
    prefix = CLIENT_PAGE + "/tag/"
    return value if value.startswith(prefix) and TAG.fullmatch(value[len(prefix):]) else None


async def latest_integration(session, installed):
    """Check the latest stable release without following repository redirects."""
    async with asyncio.timeout(15):
        async with session.get(RELEASES_API + "/latest", allow_redirects=False) as response:
            if response.status == 404:
                # GitHub also returns 404 for a missing or inaccessible repository.
                async with session.get(RELEASES_API + "?per_page=1", allow_redirects=False) as listing:
                    if listing.status != 200 or not isinstance(await listing.json(), list):
                        raise ValueError("Cannot read fork releases")
                    return installed, INTEGRATION_PAGE
            if response.status != 200:
                raise ValueError("Cannot read latest release")
            release = await response.json()

    if not isinstance(release, dict) or release.get("draft") or release.get("prerelease"):
        raise ValueError("Expected a stable release")
    tag = release.get("tag_name")
    if not isinstance(tag, str) or not TAG.fullmatch(tag) or Version(tag).is_prerelease:
        raise ValueError("Invalid release version")
    if Version(tag) <= Version(installed):
        return installed, INTEGRATION_PAGE
    return tag.removeprefix("v"), f"{INTEGRATION_PAGE}/tag/{tag}"
