"""Guard the translations against placeholder drift.

HA validates the placeholders of a localized string against the English source at
startup. A mismatch does not crash the integration, but it logs

    Validation of translation placeholders for localized (zh-Hans) string ... failed

on every boot and leaves the user with a broken message inside the repair dialog,
which is exactly where they are told how to migrate.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

TRANSLATIONS = Path(__file__).parents[1] / "custom_components" / "umbral_bridge" / "translations"
PLACEHOLDER = re.compile(r"\{(\w+)\}")


def _flatten(node, prefix=""):
    if isinstance(node, dict):
        for key, value in node.items():
            yield from _flatten(value, f"{prefix}.{key}" if prefix else key)
    elif isinstance(node, str):
        yield prefix, node


def _load(language):
    return dict(_flatten(json.loads((TRANSLATIONS / f"{language}.json").read_text(encoding="utf-8"))))


def _cases():
    """One case per (language, key) pair that exists in both the translation and English."""
    english = _load("en")
    languages = sorted(path.stem for path in TRANSLATIONS.glob("*.json") if path.stem != "en")
    return [
        pytest.param(language, key, id=f"{language}:{key}")
        for language in languages
        for key in sorted(set(english) & set(_load(language)))
    ]


def test_spanish_covers_all_english_keys() -> None:
    """Keep commands, state values and form fields identical across both catalogs."""
    assert _load("es").keys() == _load("en").keys()


@pytest.mark.parametrize("language,key", _cases())
def test_placeholders_match_english(language: str, key: str) -> None:
    """Every translated string must use the same placeholders as the English one."""
    expected = set(PLACEHOLDER.findall(_load("en")[key]))
    actual = set(PLACEHOLDER.findall(_load(language)[key]))

    assert actual == expected, f"{language}.json {key}: expected {sorted(expected)}, got {sorted(actual)}"
