"""Private PCs. Only the pairing and grants survive a restart."""

import asyncio
import secrets
from copy import deepcopy
from dataclasses import dataclass
from datetime import UTC, datetime
from hashlib import sha256
from time import monotonic
from typing import NamedTuple

COMMANDS = ("play_pause", "lock")
COARSE = ("activity", "power", "display")
RULES = tuple(f"rule_{i}" for i in range(1, 5))
PLAYBACK_FIELDS = ("media_playing", "media_type", "media_counts_as_activity")
SESSION_FIELDS = ("media_state", "media_player", "media_session_count")
MEDIA_STATES = ("playing", "paused", "stopped", "unknown")
MEDIA_TYPES = ("music", "video", "unknown")
CLOSE_REASONS = ("manual", "logoff", "shutdown", "restart", "unknown")
POWER_RIGHTS = ("power", "disconnect_reason", "name")
POWER_EVENTS = ("awake", "suspend", "shutdown", "restart", "unknown")
RIGHTS = (*COARSE, "disconnect_reason", "name", "ip", "window", "media", *PLAYBACK_FIELDS, *SESSION_FIELDS, *RULES, *COMMANDS)
LIFETIME = 8
ACTIVITY = ("active", "playing", "held", "grace", "idle", "locked", "unknown")
POWER = ("awake", "suspending", "resuming", "shutting_down")
DISPLAY = ("on", "off", "dimmed", "unknown")
OFFLINE = ("offline", "unknown", "unknown")


class CommandPending(PermissionError):
    """An authorized request has not yet been collected."""


class MediaUnavailable(PermissionError):
    """The PC has no current media target."""


def automation_rights(pc):
    """Preserve the original opt-in without expanding it."""
    if pc.get("physical"):
        return [key for key in pc.get("automation", ()) if key in POWER_RIGHTS]
    return pc.get("automation", list(COARSE) if pc.get("shared") else [])


def sensor_id(device):
    return f"pc_activity_{sha256(device.encode()).hexdigest()}"


def sensor_values(values):
    """Only explicitly published fields are passed to the entity."""
    if isinstance(values, dict):
        attrs = dict(values)
        activity = attrs.pop("activity", None)
        power = attrs.pop("power", None)
        if power is not None:
            attrs["power_state"] = power
        if "display" in attrs:
            attrs["monitor_power_state"] = attrs.pop("display")
        if activity is not None:
            attrs["in_use"] = None if activity in ("unknown", "offline") else activity not in ("idle", "locked")
        state = power if power not in (None, "unknown", "awake") else activity or power or "online"
        return state, attrs
    if values is None:
        return None, {}
    activity, power, display = values
    state = activity if power in ("awake", "unknown") else power
    in_use = None
    if power == "awake" and activity != "unknown":
        in_use = activity not in ("idle", "locked")
    return state, {"in_use": in_use, "power_state": power, "monitor_power_state": display}


class Pairing(NamedTuple):
    owner: str
    expires: float
    physical: bool
    # A separate, non-authorizing reference lets the card check for consumption
    # without sending the one-time code on dashboard refreshes.
    reference: str


@dataclass
class MachineTimeline:
    """One live state and the last request followed by a disconnect. Never persisted."""

    event: str = ""
    changed_at: str = ""
    uptime: int | None = None
    last_request: str | None = None
    requested_at: str | None = None

    def update(self, event, uptime=None):
        if event != self.event:
            self.event = event
            self.changed_at = datetime.now(UTC).isoformat(timespec="milliseconds")
        self.uptime = uptime

    def offline(self, reason):
        if self.event == reason and reason in ("shutdown", "restart", "suspend"):
            self.last_request, self.requested_at = reason, self.changed_at
        self.update("offline")


class PrivateAccess:
    """Scope grants to one PC. The calling account always comes from Home Assistant."""

    def __init__(self, devices):
        self.devices = devices
        self.codes = {}
        self.live = {}
        self.pending = {}
        self.activity = {}
        self.disconnected = {}
        self.timelines = {}
        self.on_activity = None
        self.enabled = True

    def set_enabled(self, enabled):
        """Forget live data and commands on unload while preserving grants."""
        self.enabled = enabled
        if not enabled:
            self.codes.clear()
            self.pending.clear()
            self.live.clear()
            for _, timer, _ in self.activity.values():
                timer.cancel()
            self.activity.clear()
            self.disconnected.clear()
            self.timelines.clear()
        for device in self.devices:
            self.notify(device)

    def update_activity(self, device, values, ip, *, reason=None):
        previous = self.activity.get(device)
        if previous:
            previous[1].cancel()
        self.disconnected.pop(device, None)
        reason = reason or {"suspending": "suspend", "shutting_down": "unknown"}.get(values[1], "connection_lost")
        timer = asyncio.get_running_loop().call_later(LIFETIME, self.drop_activity, device, reason)
        self.activity[device] = (values, timer, ip)
        self.notify(device)

    def drop_activity(self, device, reason=None):
        if device not in self.devices or not reason:
            self.timelines.pop(device, None)
        elif device in self.timelines:
            self.timelines[device].offline(reason)
        previous = self.activity.pop(device, None)
        self.disconnected.pop(device, None)
        if previous:
            previous[1].cancel()
            self.clear(device)
            if reason and device in self.devices:
                self.disconnected[device] = reason
            self.notify(device)

    def close_report(self, device, last_report, reason):
        # A late close from an older socket must not invalidate a newer connection.
        if reason in CLOSE_REASONS and last_report is not None and self.activity.get(device) is last_report:
            self.drop_activity(device, reason)

    def notify(self, device):
        pc = self.devices.get(device, {})
        selected = set(automation_rights(pc)).difference(COMMANDS)
        if not self.on_activity or not selected:
            return
        if not self.enabled:
            self.on_activity(device, None)
        elif device not in self.activity:
            if "disconnect_reason" in selected or "name" in selected:
                self.on_activity(device, {"activity": "offline", **self.fields(device, selected)})
            else:
                self.on_activity(device, OFFLINE if selected == set(COARSE) else {"activity": "offline"})
        elif selected == set(COARSE):
            self.on_activity(device, self.activity[device][0])
        else:
            self.on_activity(device, self.fields(device, selected))

    def fields(self, device, selected):
        states, _, ip = self.activity.get(device, (OFFLINE, None, None))
        data = dict(zip(COARSE, states))
        if device not in self.activity:
            data["disconnect_reason"] = self.disconnected.get(device, "unknown")
        if ip:
            data["ip"] = ip
        data["name"] = self.devices[device].get("name", "")
        data.update(self.snapshot(device))
        return {key: value for key, value in data.items() if key in selected}

    def start(self, user, *, physical=False):
        now = monotonic()
        self.codes = {k: v for k, v in self.codes.items()
                      if v.expires > now and (v.owner != user or v.physical != physical)}
        code = secrets.token_hex(16)
        self.codes[code] = Pairing(user, now + 120, physical, secrets.token_hex(16))
        return code

    def pair(self, agent, device, code, *, physical=False):
        pending = self.codes.get(code)
        if (not pending or not pending.owner or pending.physical != physical or pending.owner == agent
                or pending.expires <= monotonic() or device in self.devices):
            raise PermissionError
        del self.codes[code]
        self.devices[device] = {"owner": pending.owner, "agent": agent, "grants": {}}
        if physical:
            self.devices[device]["physical"] = True

    def rights(self, user, device):
        pc = self.devices.get(device)
        if not pc or not user or user == pc["agent"]:
            return ()
        if pc.get("physical"):
            # One read-only permission for the whole machine. Never inherit
            # session permissions, even when loading an older storage record.
            if user == pc["owner"] or set(pc["grants"].get(user, ())) == set(POWER_RIGHTS):
                return POWER_RIGHTS
            return ()
        if user == pc["owner"]:
            return RIGHTS
        return tuple(pc["grants"].get(user, ()))

    def grant(self, user, device, recipient, rights):
        pc = self.devices.get(device)
        if not pc or user != pc["owner"] or not recipient or recipient in (user, pc["agent"]):
            raise PermissionError
        if pc.get("physical") and rights and set(rights) != set(POWER_RIGHTS):
            raise PermissionError
        if not set(rights).issubset(RIGHTS):
            raise PermissionError
        if rights:
            pc["grants"][recipient] = sorted(set(rights))
        else:
            pc["grants"].pop(recipient, None)
        self.pending.pop(device, None)

    def snapshot(self, device):
        expiry, values = self.live.get(device, (0, {}))
        if expiry <= monotonic():
            self.clear(device)
            return {}
        return values

    def clear(self, device):
        self.live.pop(device, None)
        self.pending.pop(device, None)

    def read(self, user, device):
        rights = self.rights(user, device)
        if not rights:
            raise PermissionError
        result = self.fields(device, rights)
        names = self.snapshot(device).get("rule_names", {})
        allowed = {key: name for key, name in names.items() if key in rights}
        if allowed:
            result["rule_names"] = allowed
        result.update(available=bool(self.snapshot(device)), rights=list(rights))
        if "play_pause" in rights:
            if "can_toggle" in self.snapshot(device):
                result["can_toggle"] = self.snapshot(device)["can_toggle"]
            if device in self.pending and self.pending[device][2] > monotonic():
                result["command_pending"] = True
        pc = self.devices[device]
        if pc.get("physical"):
            result.update(physical=True, available=device in self.activity)
            if timeline := self.timelines.get(device):
                if timeline.event in ("shutdown", "restart"):
                    result["power_request"] = timeline.event
                if user == pc["owner"]:
                    result["changed_at"] = timeline.changed_at
                    if timeline.uptime is not None:
                        result["uptime_seconds"] = timeline.uptime
                    if timeline.last_request:
                        result.update(last_request=timeline.last_request, requested_at=timeline.requested_at)
        if user == pc["owner"]:
            # The full list may contain titles from background applications.
            snapshot = self.snapshot(device)
            if "media_sessions" in snapshot:
                result["media_sessions"] = snapshot["media_sessions"]
                result["media_selected"] = snapshot.get("media_selected")
            result["automation"] = list(automation_rights(pc))
            result["shared"] = set(COARSE).issubset(result["automation"])
            result["grants"] = {key: list(value) for key, value in pc["grants"].items()}
        return result

    def can_command(self, user, device, action):
        if user is None:
            return action in automation_rights(self.devices.get(device, {}))
        return action in self.rights(user, device)

    @staticmethod
    def group_targets(snapshot, ids, expected):
        eligible = {p["id"] for p in snapshot.get("media_sessions", ())
                    if p.get("group") and p["toggle"] and p["state"] == expected
                    and (expected == "playing" or p.get("resumable"))}
        return tuple(uid for uid in ids if uid in eligible)

    def request(self, user, device, action, session_id=None, expected=None, session_ids=None):
        if action not in COMMANDS or not self.can_command(user, device, action) or not self.snapshot(device):
            raise PermissionError
        snapshot = self.snapshot(device)
        if session_ids is not None:
            if (user != self.devices[device]["owner"] or action != "play_pause" or session_id is not None
                    or expected not in ("playing", "paused") or not 1 <= len(session_ids) <= 16
                    or len(set(session_ids)) != len(session_ids)):
                raise PermissionError
            if len(self.group_targets(snapshot, session_ids, expected)) != len(session_ids):
                raise MediaUnavailable
        elif session_id is not None:
            if action != "play_pause" or user != self.devices[device]["owner"]:
                raise PermissionError
        elif action == "play_pause":
            if snapshot.get("can_toggle") is False:
                raise MediaUnavailable
            session_id = snapshot.get("media_selected")
        if session_id is not None:
            player = next((p for p in snapshot.get("media_sessions", ()) if p["id"] == session_id), None)
            if not player or not player["toggle"] or (expected and expected != player["state"]):
                raise MediaUnavailable
            expected = player["state"]
        if device in self.pending and self.pending[device][2] > monotonic():
            raise CommandPending
        self.pending[device] = (user, action, monotonic() + 5, tuple(session_ids) if session_ids else session_id, expected)

    def report(self, agent, device, unlocked, window, media, rules, names=None, can_toggle=None, playback=None):
        if device not in self.devices or self.devices[device]["agent"] != agent:
            raise PermissionError
        if not unlocked:
            self.clear(device)
            return None
        self.snapshot(device)
        values = {"window": window, "media": media, **rules}
        if playback:
            values.update(playback)
        if can_toggle is not None:
            values["can_toggle"] = can_toggle
        if names:
            values["rule_names"] = names
        self.live[device] = (monotonic() + LIFETIME, values)
        pending = self.pending.pop(device, None)
        if pending:
            user, action, expiry, target, expected = pending
            if isinstance(target, tuple):
                if user != self.devices[device]["owner"] or expiry <= monotonic() or not self.can_command(user, device, action):
                    return None
                valid = self.group_targets(values, target, expected)
                return (action, valid, expected) if valid else None
            if target is not None:
                if not any(p["id"] == target and p["toggle"] and p["state"] == expected
                           for p in values.get("media_sessions", ())):
                    return None
            elif action == "play_pause" and can_toggle is False:
                return None
            if expiry > monotonic() and self.can_command(user, device, action):
                return (action, target) if target is not None else action
        return None


async def active_user(hass, uid):
    account = await hass.auth.async_get_user(uid)
    return account if account and account.is_active and not account.system_generated else None


async def open_device(hass, access, store, hello):
    """Exchange a single-use code or resume with a device-only bearer secret."""
    if not access.enabled:
        raise PermissionError
    physical = hello["type"] in ("pair_power", "resume_power")
    prefix = "power:" if physical else ""
    if hello["type"] in ("pair", "pair_power"):
        credential = secrets.token_hex(32)
        digest = sha256((prefix + credential).encode()).hexdigest()
        device = digest[:32]
        staged = PrivateAccess(deepcopy(access.devices))
        staged.codes = access.codes
        staged.pair(None, device, hello["code"], physical=physical)
        pc = staged.devices[device]
        owner = await active_user(hass, pc["owner"])
        if not owner or (physical and not owner.is_admin):
            raise PermissionError
        pc["credential_hash"] = digest
        await store.async_save(staged.devices)
        access.devices = staged.devices
        return (device, digest), {"type": "device_ok", "device": device, "credential": credential}

    digest = sha256((prefix + hello["credential"]).encode()).hexdigest()
    session = (digest[:32], digest)
    await check_session(hass, access, session, physical=physical)
    return session, {"type": "device_ok", "device": session[0]}


async def check_session(hass, access, session, *, physical=False):
    device, digest = session
    pc = access.devices.get(device)
    if (not access.enabled or not pc or bool(pc.get("physical")) != physical
            or pc["agent"] is not None or not secrets.compare_digest(pc.get("credential_hash", ""), digest)):
        raise PermissionError
    if not await active_user(hass, pc["owner"]):
        access.clear(device)
        access.drop_activity(device)
        raise PermissionError


async def power_report(hass, access, session, event, uptime_seconds=None):
    """Machine-only connection. No user information, command queue or peer address."""
    await check_session(hass, access, session, physical=True)
    if event not in POWER_EVENTS:
        raise PermissionError
    if uptime_seconds is not None and (type(uptime_seconds) is not int or not 0 <= uptime_seconds <= 2**32 - 1):
        raise PermissionError
    access.timelines.setdefault(session[0], MachineTimeline()).update(event, uptime_seconds)
    power = {"awake": "awake", "suspend": "suspending"}.get(event, "shutting_down")
    access.update_activity(session[0], ("unknown", power, "unknown"), None,
                           reason=None if event == "awake" else event)


async def device_report(hass, access, session, msg, ip=None):
    """Recheck revocation on every frame. Never dispatch account operations here."""
    if msg["op"] != "report" or msg["device"] != session[0]:
        raise PermissionError
    await check_session(hass, access, session)
    return await report_status(hass, access, None, session[0], msg, ip)


async def report_status(hass, access, user, device, msg, ip=None):
    pending = access.pending.get(device)
    if pending and pending[0] is not None and not await active_user(hass, pending[0]):
        access.pending.pop(device, None)
    activity = msg.get("activity", "unknown")
    power = msg.get("power", "awake")
    display = msg.get("display", "unknown")
    if activity not in ACTIVITY or power not in POWER or display not in DISPLAY:
        raise PermissionError
    if power != "awake" or activity == "locked":
        unlocked = False
    else:
        unlocked = msg["unlocked"]
    if not unlocked and activity != "locked":
        activity = "unknown"
    rules = msg.get("rules", {})
    if not isinstance(rules, dict) or any(k not in RULES or type(v) is not bool for k, v in rules.items()):
        raise PermissionError
    names = msg.get("rule_names", {})
    if not isinstance(names, dict) or any(
        key not in rules or not isinstance(name, str) or not name.strip() or len(name) > 64
        or any(ord(c) < 32 or 127 <= ord(c) <= 159 or 0xD800 <= ord(c) <= 0xDFFF for c in name)
        for key, name in names.items()
    ):
        raise PermissionError
    playback = {key: msg[key] for key in PLAYBACK_FIELDS if key in msg}
    for key, value in playback.items():
        valid = value in MEDIA_TYPES if key == "media_type" else type(value) is bool
        if not valid:
            raise PermissionError
    if "media_sessions" in msg:
        sessions = msg["media_sessions"]
        ids = {item["id"] for item in sessions}
        count = msg.get("media_session_count")
        if (len(ids) != len(sessions) or type(count) is not int or len(ids) != min(count, 16)
                or msg.get("media_state") not in MEDIA_STATES
                or ("media_selected" in msg and msg["media_selected"] not in ids)):
            raise PermissionError
        playback.update({key: msg[key] for key in (*SESSION_FIELDS, "media_sessions", "media_selected")
                         if key in msg})
    action = access.report(user, device, unlocked, msg.get("window", ""), msg.get("media", ""),
                           rules, names, msg.get("can_toggle"), playback)
    access.update_activity(device, (activity, power, display), ip)
    if unlocked:
        def expire():
            if access.live.get(device, (0,))[0] <= monotonic():
                access.clear(device)

        asyncio.get_running_loop().call_later(LIFETIME + 0.1, expire)
    if isinstance(action, tuple):
        if len(action) == 3:
            return {"action": action[0], "session_ids": list(action[1]), "expected_state": action[2]}
        return {"action": action[0], "session_id": action[1]}
    return {"action": action}


async def automation_command(hass, access, user, device, action):
    """Require both automation opt-in and a grant for calls with a user context."""
    pc = access.devices.get(device)
    if not access.enabled or not pc or action not in automation_rights(pc):
        raise PermissionError
    if not await active_user(hass, pc["owner"]):
        raise PermissionError
    if user is not None and (not await active_user(hass, user) or action not in access.rights(user, device)):
        raise PermissionError
    access.request(user, device, action)


async def handle_private(hass, access, store, user, msg):
    if not access.enabled:
        raise PermissionError
    account = await active_user(hass, user)
    if not account:
        raise PermissionError
    op = msg["op"]
    if op in ("orphan_sensors", "remove_orphan"):
        if not account.is_admin:
            raise PermissionError
        from homeassistant.helpers import entity_registry as er

        from .const import DOMAIN

        registry = er.async_get(hass)
        linked = {sensor_id(key) for key in access.devices}
        candidates = []
        for entry in registry.entities.values():
            uid = entry.unique_id
            if (entry.platform != DOMAIN or not entry.entity_id.startswith("sensor.")
                    or not isinstance(uid, str) or not uid.startswith("pc_activity_") or uid in linked):
                continue
            digest = uid.removeprefix("pc_activity_")
            if len(digest) != 64 or not all(c in "0123456789abcdef" for c in digest):
                continue
            state = hass.states.get(entry.entity_id)
            if state and state.state == "unavailable" and state.attributes.get("restored") is True:
                candidates.append(entry.entity_id)
        if op == "orphan_sensors":
            return sorted(candidates)
        if msg["entity_id"] not in candidates:
            raise PermissionError
        registry.async_remove(msg["entity_id"])
        return {}
    if op in ("start", "start_power"):
        if op == "start_power" and not account.is_admin:
            raise PermissionError
        code = access.start(user, physical=op == "start_power")
        return {"code": code, "pairing_id": access.codes[code].reference}
    if op == "cancel_pairing":
        code = msg["code"]
        if code in access.codes and access.codes[code].owner == user:
            access.codes.pop(code)
        return {}
    if op in ("choices", "list"):
        # Omit inactive owners before the card starts fetching individual rows.
        devices = []
        active = {user: True}
        for key, pc in access.devices.items():
            rights = access.rights(user, key)
            if not rights:
                continue
            owner = pc["owner"]
            if owner not in active:
                active[owner] = bool(await active_user(hass, owner))
            if not active[owner]:
                continue
            if op == "choices":
                devices.append({"device": key, "name": pc.get("name", "") if "name" in rights else "",
                                **({"own_session": True} if owner == user and not pc.get("physical") else {}),
                                **({"physical": True} if pc.get("physical") else {})})
            else:
                devices.append(key)
        if op == "choices" or "pairing_id" not in msg:
            return devices
        pending = any(item.owner == user and item.reference == msg["pairing_id"] and item.expires > monotonic()
                      for item in access.codes.values())
        return {"devices": devices, "pairing_pending": pending}

    device = msg["device"]
    if op != "pair" and device not in access.devices:
        raise PermissionError
    if access.devices.get(device, {}).get("physical"):
        if op not in ("rename", "read", "automation", "grant", "forget"):
            raise PermissionError
        if op == "automation" and not set(msg["rights"]).issubset(POWER_RIGHTS):
            raise PermissionError
    if op in ("pair", "grant", "forget", "sharing", "rename", "automation"):
        # Publish the new policy only after the write succeeds.
        staged = PrivateAccess(deepcopy(access.devices))
        if op == "pair":
            if account.is_admin:
                raise PermissionError
            staged.codes = access.codes
            staged.pair(user, device, msg["code"])
            if not await active_user(hass, staged.devices[device]["owner"]):
                raise PermissionError
        elif op == "rename":
            name = msg["name"]
            if user != staged.devices[device]["owner"] or not isinstance(name, str):
                raise PermissionError
            if len(name) > 64 or not name.isprintable():
                raise PermissionError
            if name.strip():
                staged.devices[device]["name"] = name.strip()
            else:
                staged.devices[device].pop("name", None)
        elif op == "automation":
            if user != staged.devices[device]["owner"] or not set(msg["rights"]).issubset(RIGHTS):
                raise PermissionError
            staged.devices[device]["automation"] = sorted(set(msg["rights"]))
            staged.devices[device].pop("shared", None)
        elif op == "sharing":
            if access.devices[device]["owner"] != user or type(msg["shared"]) is not bool:
                raise PermissionError
            staged.devices[device]["automation"] = list(COARSE) if msg["shared"] else []
            staged.devices[device].pop("shared", None)
        elif op == "grant":
            if access.devices[device]["owner"] != user:
                raise PermissionError
            if msg["rights"] and not await active_user(hass, msg["recipient"]):
                raise PermissionError
            staged.grant(user, device, msg["recipient"], msg["rights"])
        else:
            if access.devices[device]["owner"] != user:
                raise PermissionError
            del staged.devices[device]
        await store.async_save(staged.devices)
        was_shared = set(automation_rights(access.devices.get(device, {}))).difference(COMMANDS)
        access.devices = staged.devices
        if op == "forget":
            access.drop_activity(device)
        if op in ("sharing", "automation"):
            access.pending.pop(device, None)
        if op in ("forget", "pair"):
            access.clear(device)
        if op == "grant":
            access.pending.pop(device, None)
        if op in ("sharing", "automation", "rename", "forget"):
            if set(automation_rights(access.devices.get(device, {}))).difference(COMMANDS):
                access.notify(device)
            elif was_shared and access.on_activity:
                access.on_activity(device, None)
        return {}

    pc = access.devices[device]
    if not await active_user(hass, pc["owner"]):
        access.clear(device)
        access.drop_activity(device)
        raise PermissionError
    if op == "report":
        if user != pc["agent"] or account.is_admin:
            raise PermissionError
        return await report_status(hass, access, user, device, msg)
    if op == "request":
        access.request(user, device, msg["action"], msg.get("session_id"), msg.get("expected_state"),
                       msg.get("session_ids"))
        return {}
    if op == "read":
        return access.read(user, device)
    raise PermissionError
