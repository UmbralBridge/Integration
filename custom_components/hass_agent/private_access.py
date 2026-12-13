"""Private PCs. Only the pairing and grants survive a restart."""

import asyncio
import secrets
from copy import deepcopy
from time import monotonic

RIGHTS = ("window", "media", "play_pause", "lock")
COMMANDS = ("play_pause", "lock")
LIFETIME = 8


class PrivateAccess:
    """Scope grants to one PC. The calling account always comes from Home Assistant."""

    def __init__(self, devices):
        self.devices = devices
        self.codes = {}
        self.live = {}
        self.pending = {}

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
            result["grants"] = {key: list(value) for key, value in pc["grants"].items()}
        return result

    def request(self, user, device, action):
        if action not in COMMANDS or action not in self.rights(user, device) or not self.snapshot(device):
            raise PermissionError
        if device in self.pending:
            raise PermissionError
        self.pending[device] = (user, action, monotonic() + 5)

    def report(self, agent, device, unlocked, window, media):
        if self.devices.get(device, {}).get("agent") != agent:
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


async def handle_private(hass, access, store, user, msg):
    async def active(uid):
        account = await hass.auth.async_get_user(uid)
        return account if account and account.is_active and not account.system_generated else None

    account = await active(user)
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
    if op in ("pair", "grant", "forget"):
        # Publish the new policy only after the write succeeds.
        staged = PrivateAccess(deepcopy(access.devices))
        if op == "pair":
            if account.is_admin:
                raise PermissionError
            staged.codes = access.codes
            staged.pair(user, device, msg["code"])
            if not await active(staged.devices[device]["owner"]):
                raise PermissionError
        elif op == "grant":
            if access.devices[device]["owner"] != user:
                raise PermissionError
            if msg["rights"] and not await active(msg["recipient"]):
                raise PermissionError
            staged.grant(user, device, msg["recipient"], msg["rights"])
        else:
            if access.devices[device]["owner"] != user:
                raise PermissionError
            del staged.devices[device]
        await store.async_save(staged.devices)
        access.devices = staged.devices
        access.clear(device)
        return {}

    pc = access.devices[device]
    if not await active(pc["owner"]):
        access.clear(device)
        raise PermissionError
    if op == "report":
        if user != pc["agent"] or account.is_admin:
            raise PermissionError
        pending = access.pending.get(device)
        if pending and not await active(pending[0]):
            access.pending.pop(device, None)
        action = access.report(user, device, msg["unlocked"], msg.get("window", ""), msg.get("media", ""))
        if msg["unlocked"]:
            def expire():
                if access.live.get(device, (0,))[0] <= monotonic():
                    access.clear(device)

            asyncio.get_running_loop().call_later(LIFETIME + 0.1, expire)
        return {"action": action}
    if op == "request":
        access.request(user, device, msg["action"])
        return {}
    if op == "read":
        return access.read(user, device)
    raise PermissionError
