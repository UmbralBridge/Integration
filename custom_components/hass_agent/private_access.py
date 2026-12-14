"""Private PCs. Only the pairing and grants survive a restart."""

import asyncio
import secrets
from copy import deepcopy
from hashlib import sha256
from time import monotonic

RIGHTS = ("window", "media", "play_pause", "lock")
COMMANDS = ("play_pause", "lock")
LIFETIME = 8
ACTIVITY = ("active", "playing", "held", "grace", "idle", "locked", "unknown")
POWER = ("awake", "suspending", "resuming", "shutting_down")
DISPLAY = ("on", "off", "dimmed", "unknown")
OFFLINE = ("offline", "unknown", "unknown")


def sensor_values(values):
    """Expose only the validated coarse states to automations and Recorder."""
    if values is None:
        return None, {}
    activity, power, display = values
    state = activity if power in ("awake", "unknown") else power
    in_use = None
    if power == "awake" and activity != "unknown":
        in_use = activity not in ("idle", "locked")
    return state, {"in_use": in_use, "power_state": power, "monitor_power_state": display}


class PrivateAccess:
    """Scope grants to one PC. The calling account always comes from Home Assistant."""

    def __init__(self, devices):
        self.devices = devices
        self.codes = {}
        self.live = {}
        self.pending = {}
        self.activity = {}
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
        for device in self.devices:
            self.notify(device)

    def update_activity(self, device, values, ip):
        previous = self.activity.get(device)
        if previous:
            previous[1].cancel()
        timer = asyncio.get_running_loop().call_later(LIFETIME, self.drop_activity, device)
        self.activity[device] = (values, timer, ip)
        if not previous or previous[0] != values:
            self.notify(device)

    def drop_activity(self, device):
        previous = self.activity.pop(device, None)
        if previous:
            previous[1].cancel()
            self.notify(device)

    def notify(self, device):
        if self.on_activity and self.devices.get(device, {}).get("shared"):
            self.on_activity(device, self.activity.get(device, (OFFLINE,))[0] if self.enabled else None)

    def start(self, user):
        now = monotonic()
        self.codes = {k: v for k, v in self.codes.items() if v[1] > now and v[0] != user}
        code = secrets.token_hex(16)
        self.codes[code] = (user, now + 120)
        return code

    def pair(self, agent, device, code):
        owner, expiry = self.codes.pop(code, (None, 0))
        if not owner or owner == agent or expiry <= monotonic() or device in self.devices:
            raise PermissionError
        self.devices[device] = {"owner": owner, "agent": agent, "grants": {}}

    def rights(self, user, device):
        pc = self.devices.get(device)
        if not pc or not user or user == pc["agent"]:
            return ()
        if user == pc["owner"]:
            return RIGHTS
        return tuple(pc["grants"].get(user, ()))

    def grant(self, user, device, recipient, rights):
        pc = self.devices.get(device)
        if not pc or user != pc["owner"] or not recipient or recipient in (user, pc["agent"]):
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
        values = self.snapshot(device)
        result = {key: values[key] for key in ("window", "media") if key in rights and key in values}
        result.update(available=bool(values), rights=list(rights))
        pc = self.devices[device]
        if user == pc["owner"]:
            result["shared"] = pc.get("shared", False)
            result["name"] = pc.get("name", "")
            values, _, ip = self.activity.get(device, (OFFLINE, None, None))
            result["activity"], result["power"], result["display"] = values
            if ip:
                result["ip"] = ip
            result["grants"] = {key: list(value) for key, value in pc["grants"].items()}
        return result

    def request(self, user, device, action):
        if action not in COMMANDS or action not in self.rights(user, device) or not self.snapshot(device):
            raise PermissionError
        if device in self.pending:
            raise PermissionError
        self.pending[device] = (user, action, monotonic() + 5)

    def report(self, agent, device, unlocked, window, media):
        if device not in self.devices or self.devices[device]["agent"] != agent:
            raise PermissionError
        if not unlocked:
            self.clear(device)
            return None
        self.snapshot(device)
        self.live[device] = (monotonic() + LIFETIME, {"window": window, "media": media})
        pending = self.pending.pop(device, None)
        if pending:
            user, action, expiry = pending
            if expiry > monotonic() and action in self.rights(user, device):
                return action
        return None


async def active_user(hass, uid):
    account = await hass.auth.async_get_user(uid)
    return account if account and account.is_active and not account.system_generated else None


async def open_device(hass, access, store, hello):
    """Exchange a single-use code or resume with a device-only bearer secret."""
    if not access.enabled:
        raise PermissionError
    if hello["type"] == "pair":
        credential = secrets.token_hex(32)
        digest = sha256(credential.encode()).hexdigest()
        device = digest[:32]
        staged = PrivateAccess(deepcopy(access.devices))
        staged.codes = access.codes
        staged.pair(None, device, hello["code"])
        pc = staged.devices[device]
        if not await active_user(hass, pc["owner"]):
            raise PermissionError
        pc["credential_hash"] = digest
        await store.async_save(staged.devices)
        access.devices = staged.devices
        return (device, digest), {"type": "device_ok", "device": device, "credential": credential}

    digest = sha256(hello["credential"].encode()).hexdigest()
    session = (digest[:32], digest)
    await check_session(hass, access, session)
    return session, {"type": "device_ok", "device": session[0]}


async def check_session(hass, access, session):
    device, digest = session
    pc = access.devices.get(device)
    if not access.enabled or not pc or pc["agent"] is not None or not secrets.compare_digest(
        pc.get("credential_hash", ""), digest
    ):
        raise PermissionError
    if not await active_user(hass, pc["owner"]):
        access.clear(device)
        access.drop_activity(device)
        raise PermissionError


async def device_report(hass, access, session, msg, ip=None):
    """Recheck revocation on every frame. Never dispatch account operations here."""
    if msg["op"] != "report" or msg["device"] != session[0]:
        raise PermissionError
    await check_session(hass, access, session)
    return await report_status(hass, access, None, session[0], msg, ip)


async def report_status(hass, access, user, device, msg, ip=None):
    pending = access.pending.get(device)
    if pending and not await active_user(hass, pending[0]):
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
    access.update_activity(device, (activity, power, display), ip)
    action = access.report(user, device, unlocked, msg.get("window", ""), msg.get("media", ""))
    if unlocked:
        def expire():
            if access.live.get(device, (0,))[0] <= monotonic():
                access.clear(device)

        asyncio.get_running_loop().call_later(LIFETIME + 0.1, expire)
    return {"action": action}


async def handle_private(hass, access, store, user, msg):
    if not access.enabled:
        raise PermissionError
    account = await active_user(hass, user)
    if not account:
        raise PermissionError
    op = msg["op"]
    if op == "start":
        return {"code": access.start(user)}
    if op == "list":
        return [key for key in access.devices if access.rights(user, key)]

    device = msg["device"]
    if op != "pair" and device not in access.devices:
        raise PermissionError
    if op in ("pair", "grant", "forget", "sharing", "rename"):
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
        elif op == "sharing":
            if access.devices[device]["owner"] != user or type(msg["shared"]) is not bool:
                raise PermissionError
            staged.devices[device]["shared"] = msg["shared"]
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
        was_shared = access.devices.get(device, {}).get("shared")
        access.devices = staged.devices
        if op == "forget":
            access.drop_activity(device)
        if op == "sharing" and msg["shared"]:
            access.notify(device)
        elif op in ("sharing", "forget") and was_shared and access.on_activity:
            access.on_activity(device, None)
        if op not in ("sharing", "rename"):
            access.clear(device)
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
        access.request(user, device, msg["action"])
        return {}
    if op == "read":
        return access.read(user, device)
    raise PermissionError
