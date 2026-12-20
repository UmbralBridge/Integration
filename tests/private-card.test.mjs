import assert from "node:assert/strict";
import test from "node:test";

class Element {
  style = {};
  children = [];
  isConnected = true;
  append(child) { child.parentElement = this; this.children.push(child); }
  attachShadow() { this.shadowRoot = new Element(); return this.shadowRoot; }
  setAttribute(name, value) { this[name] = value; }
  focus() { this.focused = true; }
  select() { this.selected = true; }
  all() { return [this, ...this.children.flatMap(child => child.all())]; }
  replaceChildren() { this.children = []; }
  text() { if (this.shadowRoot) return this.shadowRoot.text(); return [this.textContent, ...this.children.map(child => child.text())].join(" "); }
}

const elements = new Map();
globalThis.HTMLElement = Element;
globalThis.customElements = { define: (key, type) => elements.set(key, type), get: key => elements.get(key) };
globalThis.document = { hidden: false, createElement: key => new (elements.get(key) || Element)() };
await import("../custom_components/umbral_bridge/umbral-bridge-card.js");

const Card = elements.get("umbral-bridge-card");

test("the bundled card registers once in the dashboard picker", async () => {
  const original = Card;
  await import("../custom_components/umbral_bridge/umbral-bridge-card.js?reload");
  assert.equal(Card, original);
  assert.deepEqual(globalThis.customCards.map(card => card.type), ["umbral-bridge-card"]);
});

const flush = () => new Promise(resolve => setImmediate(resolve));

test("card and editor wait for identity and clear private data during reconnect", async () => {
  for (const Type of [Card, elements.get("umbral-bridge-editor")]) {
    const view = new Type();
    let calls = 0;
    const ha = { connection: {}, language: "es", callWS: async () => { calls++; return []; } };
    try {
      view.setConfig({ mode: "full" });
      view.hass = { ...ha, user: null };
      await flush();
      assert.equal(calls, 0);
      view.hass = { ...ha, user: { id: "owner" } };
      await flush();
      assert.ok(view.shadowRoot.children.length);
      const before = calls;
      view.hass = ha;
      await flush();
      assert.equal(view.shadowRoot.children.length, 0);
      assert.equal(calls, before);
      view.hass = { ...ha, user: { id: "other" } };
      await flush();
      assert.ok(view.shadowRoot.children.length);
      if (Type === Card) {
        assert.ok(calls > before);
        assert.ok(!view.text().includes("owner"));
      }
    } finally {
      if (Type === Card) view.reset();
      else view.disconnectedCallback();
    }
  }
});

test("changing the dashboard theme keeps the card and pending pairing alive", async () => {
  const card = new Card();
  const ha = { connection: {}, user: { id: "owner" }, language: "es", callWS: async () => [] };
  try {
    card.hass = ha;
    await flush();
    const heading = card.brandHeading;
    assert.equal(heading["data-theme"], "system");
    const pending = card.pairing = { code: "pending" };
    for (const darkMode of [true, false, true]) {
      card.hass = { ...ha, themes: { darkMode } };
      assert.equal(card["data-theme"], darkMode ? "dark" : "light");
      assert.equal(heading["data-theme"], darkMode ? "dark" : "light");
      assert.equal(card.brandHeading, heading);
      assert.equal(card.pairing, pending);
    }
    card.hass = ha;
    assert.equal(heading["data-theme"], "system");
  } finally { card.reset(); }
});

test("disconnection reason is localized and disappears after reconnection", async () => {
  const card = new Card();
  const pc = { rights: ["activity", "disconnect_reason"], activity: "offline",
    available: false, disconnect_reason: "manual" };
  try {
    card.hass = { connection: {}, user: {id:"owner"}, language:"es",
      callWS: async msg => msg.op === "list" ? ["pc"] : pc };
    await flush();
    const reason = card.fields.get("pc").metrics.get("disconnect_reason");
    assert.equal(reason.textContent, "Desconexión manual");
    delete pc.disconnect_reason;
    pc.available = true;
    pc.activity = "active";
    await card.refresh();
    assert.ok(reason.parentElement.hidden);
  } finally { card.reset(); }
});

test("local player selection survives reordering and clears on lock", async () => {
  const card = new Card();
  const requests = [];
  const a = { id: "a", state: "playing", kind: "video", player: "VLC", toggle: true, use_window: true };
  const b = { id: "b", state: "paused", kind: "music", player: "Player", title: "Song", toggle: true };
  const pc = { rights: ["play_pause","media","window","media_state","media_session_count"],
    media_sessions: [a,b], media_selected: "a", media_state: "playing", media_session_count: 2,
    window: "Clip", available: true };
  try {
    card.hass = { connection: {}, user: {id:"owner"}, language: "es",
      callWS: async msg => msg.op === "list" ? ["pc"] : msg.op === "read" ? pc : requests.push(msg) };
    await flush();
    const item = card.fields.get("pc");
    assert.equal(item.metrics.get("media").textContent, "Clip");
    a.title = "Episode " + "A".repeat(60);
    a.use_window = false;
    a.toggle = false;
    pc.window = "Unrelated browser";
    await card.refresh();
    assert.equal(item.metrics.get("media").textContent, a.title);
    assert.ok(item.playerSelect.text().includes("Episode"));
    assert.ok(!item.playerSelect.text().includes(a.title));
    assert.ok(!item.playerSelect.text().includes(pc.window));
    assert.ok(item.toggle.disabled);
    a.toggle = true;
    await card.refresh();
    assert.equal(item.toggle.textContent, "Pausar");
    item.playerSelect.value = "b";
    item.playerSelect.onchange();
    pc.media_sessions.reverse();
    await card.refresh();
    assert.equal(item.toggle.textContent, "Reanudar");
    await item.toggle.onclick();
    assert.equal(requests[0].session_id, "b");
    assert.equal(requests[0].expected_state, "paused");
    pc.available = false;
    delete pc.media_sessions;
    delete pc.window;
    await card.refresh();
    assert.ok(item.playerSelect.parentElement.hidden);
    assert.ok(!item.playerSelect.text().includes("Song"));
    assert.ok(item.controls.hidden);
  } finally { card.reset(); }
});

test("media controls stay in their slots and inactive actions send no requests", async () => {
  const card = new Card(), sent = [];
  const a = { id:"a", player:"VLC", kind:"video", state:"playing", toggle:true, group:true };
  const b = { ...a, id:"b", kind:"music" };
  const pc = { available:true, rights:["play_pause","lock","window","media"],
    media_selected:"a", media_sessions:[a,b] };
  try {
    card.hass = { user:{id:"owner"}, connection:{}, language:"es",
      callWS:async m => m.op==="list" ? ["pc"] : m.op==="read" ? pc : sent.push(m) };
    await flush();
    const item = card.fields.get("pc");
    const buttons = [...item.groupButtons.values()];
    assert.deepEqual([...item.groupButtons.keys()], ["all","resume","video","music"]);
    const [all,resume,video,music] = buttons;
    assert.ok(resume.disabled);
    await resume.onclick();
    a.state = "paused";
    a.resumable = true;
    pc.media_selected = "b";
    pc.window = "Title".repeat(40);
    await card.refresh();
    assert.ok(video.disabled && !music.disabled && !resume.disabled);
    await video.onclick();
    b.state = "paused";
    await card.refresh();
    assert.ok(all.disabled && music.disabled && !resume.disabled);
    assert.ok(!item.groups.hidden);
    assert.ok(buttons.every((btn,i) => !btn.hidden && btn.parentElement.children[i] === btn));
    pc.command_pending = true;
    await card.refresh();
    assert.ok(buttons.every(btn => btn.disabled));
    await resume.onclick();
    await item.toggle.onclick();
    assert.deepEqual(sent, []);
    assert.equal(item.controls.children[1].textContent, "Bloquear el PC");
  } finally { card.reset(); }
});

test("group requests freeze IDs and never include a manually paused player", async () => {
  const card = new Card(), sent = [];
  const a = { id:"a", player:"VLC", kind:"video", state:"playing", toggle:true, group:true };
  const b = { ...a, id:"b", player:"foobar2000", kind:"music" };
  const pc = { available:true, rights:["play_pause"], media_selected:"a",
    media_sessions:[a,b,{...b,id:"c",state:"paused"},{...a,id:"d",group:false}] };
  try {
    card.hass = { user:{id:"owner"}, connection:{}, language:"es",
      callWS: async m => m.op==="list" ? ["pc"] : m.op==="read" ? pc : sent.push(m) };
    await flush();
    const item = card.fields.get("pc");
    assert.equal(item.groups.hidden,false);
    assert.equal(item.groupButtons.get("all").textContent,"Pausar compatibles (2)");
    for (const [key, ids] of [["all",["a","b"]],["video",["a"]],["music",["b"]]]) {
      await item.groupButtons.get(key).onclick();
      assert.deepEqual(sent.at(-1).session_ids,ids);
      assert.equal(sent.at(-1).expected_state,"playing");
    }
    await item.toggle.onclick();
    a.state="paused"; a.resumable=true; pc.media_selected="b";
    await card.refresh();
    assert.equal(item.targetId,"a");
    await item.groupButtons.get("resume").onclick();
    assert.deepEqual(sent.at(-1).session_ids,["a"]);
    assert.equal(sent.at(-1).expected_state,"paused");
    pc.available=false;
    await card.refresh();
    assert.ok(item.groups.hidden);
    assert.deepEqual(item.groupButtons.get("resume").targets,[]);
  } finally {card.reset();}
});

test("music can play while the PC is idle without revealing a title", async () => {
  const card = new Card();
  const pc = { rights: ["activity", "media_playing", "media_type", "media_counts_as_activity"],
    available: true, activity: "idle", media_playing: true, media_type: "music", media_counts_as_activity: false };
  try {
    card.hass = { connection: {}, user: { id: "owner" }, language: "es",
      callWS: async ({op}) => op === "list" ? ["pc"] : pc };
    await flush();
    const { metrics } = card.fields.get("pc");
    assert.equal(metrics.get("media_playing").textContent, "Sí");
    assert.equal(metrics.get("media_type").textContent, "Música");
    assert.equal(metrics.get("media_counts_as_activity").textContent, "No");
    assert.ok(!metrics.has("media"));
    delete pc.media_type;
    await card.refresh();
    assert.ok(metrics.get("media_type").parentElement.hidden);
  } finally { card.reset(); }
});

test("media availability and pending status only block the media button", async () => {
  const card = new Card();
  const pc = { rights: ["play_pause", "lock"], available: true, can_toggle: false };
  try {
    card.hass = { connection: {}, user: { id: "owner" }, language: "es",
      callWS: async ({op}) => op === "list" ? ["pc"] : pc };
    await flush();
    const item = card.fields.get("pc");
    assert.ok(item.toggle.disabled);
    assert.match(item.feedback.textContent, /primer plano/);
    pc.media_state = "stopped";
    await card.refresh();
    assert.ok(item.feedback.hidden);
    assert.ok(item.toggle.disabled);
    pc.media_state = "paused";
    pc.media_selected = "vlc";
    pc.media_sessions = [{ id: "vlc", player: "VLC", state: "paused", toggle: false }];
    await card.refresh();
    assert.ok(!item.feedback.hidden);
    assert.match(item.feedback.textContent, /permisos/);
    assert.ok(item.toggle.disabled);
    delete pc.media_selected;
    delete pc.media_sessions;
    pc.can_toggle = true;
    pc.command_pending = true;
    await card.refresh();
    assert.match(item.feedback.textContent, /orden anterior/);
    assert.ok(item.toggle.disabled);
    assert.ok(!item.controls.children[1].disabled);
    delete pc.command_pending;
    delete pc.can_toggle;
    await card.refresh();
    assert.ok(!item.toggle.disabled);
    assert.ok(item.feedback.hidden);
  } finally { card.reset(); }
});

test("Spanish labels keep English commands and follow a live language change", async () => {
  const card = new Card();
  const calls = [];
  const ha = {
    connection: {}, user: { id: "owner" }, language: "es-CL",
    callWS: async msg => {
      calls.push(msg);
      if (msg.op === "list") return ["pc"];
      if (msg.op === "read") return { rights: ["lock", "play_pause"], available: true, grants: {} };
    }
  };
  card.hass = ha;
  await flush();
  assert.match(card.text(), /Gestionar acceso/);
  assert.match(card.text(), /Reproducir o pausar/);
  assert.doesNotMatch(card.text(), /play_pause/);
  const lock = card.fields.get("pc").controls.children.find(node => node.textContent === "Bloquear el PC");
  globalThis.confirm = () => true;
  try {
    await lock.onclick();
    assert.deepEqual(calls.find(msg => msg.op === "request"),
      { type: "umbral_bridge/private", op: "request", device: "pc", action: "lock" });
    card.hass = { ...ha, language: "en" };
    await flush();
    assert.match(card.text(), /Manage access/);
    assert.doesNotMatch(card.text(), /Gestionar acceso/);
  } finally {
    delete globalThis.confirm;
    card.reset();
  }
});
const owner = {
  connection: {}, user: { id: "owner" },
  callWS: async ({ op }) => op === "list" ? ["pc"] : { rights: ["window"], available: true, window: "Document" }
};

test("a change of account removes the previous title", async () => {
  const card = new Card();
  card.hass = owner;
  await flush();
  assert.match(card.text(), /Document/);
  card.hass = { ...owner, user: { id: "other" }, callWS: async () => [] };
  assert.doesNotMatch(card.text(), /Document/);
  await flush();
  assert.doesNotMatch(card.text(), /Document/);
  card.reset();
});

test("a revoked grant clears an open card", async () => {
  const card = new Card();
  card.hass = owner;
  await flush();
  assert.match(card.text(), /Document/);
  card.hass = { ...owner, callWS: async () => [] };
  await card.refresh();
  assert.doesNotMatch(card.text(), /Document/);
  card.reset();
});

test("a late response cannot restore another account's title", async () => {
  let finish;
  const card = new Card();
  card.hass = { ...owner, callWS: async ({ op }) => op === "list" ? ["pc"] : new Promise(resolve => { finish = resolve; }) };
  await flush();
  card.hass = { ...owner, user: { id: "second" }, callWS: async () => [] };
  finish({ rights: ["window"], available: true, window: "Document" });
  await flush();
  assert.doesNotMatch(card.text(), /Document/);
  card.reset();
});

test("owner can opt in to sharing activity without sending titles", async () => {
  const card = new Card();
  const changes = [];
  card.hass = { ...owner, language: "es", callWS: async msg => {
    if (msg.op === "list") return ["pc"];
    if (msg.op === "read") return { rights: [], grants: {}, shared: false, available: true,
      activity: "playing", power: "awake", media: "Film" };
    changes.push(msg);
  }};
  await flush();
  assert.match(card.text(), /Reproduciendo/);
  const button = card.fields.get("pc").settings.children.find(el => el.textContent === "Compartir actividad con Home Assistant");
  globalThis.confirm = () => true;
  try {
    await button.onclick();
    assert.deepEqual(changes, [{ type: "umbral_bridge/private", op: "sharing", device: "pc", shared: true }]);
  } finally {
    delete globalThis.confirm;
    card.reset();
  }
});

test("rename targets one PC even when both report the same connection IP", async () => {
  const card = new Card();
  const names = { "aaaa1111": "Lenovo", "bbbb2222": "" };
  const calls = [];
  let ip = "192.168.50.7";
  card.hass = { ...owner, language: "es", callWS: async msg => {
    if (msg.op === "list") return Object.keys(names);
    if (msg.op === "read") return { rights: [], grants: {}, name: names[msg.device], ip };
    calls.push(msg);
    names[msg.device] = msg.name;
  }};
  try {
    await flush();
    assert.match(card.text(), /Lenovo/);
    assert.doesNotMatch(card.text(), /aaaa1111/);
    assert.match(card.text(), /PC 2/);
    assert.equal(card.fields.get("bbbb2222").address.textContent, "IP de conexión · " + ip);
    const editor = card.fields.get("bbbb2222").settings.children.find(el => el.text().includes("Cambiar nombre"));
    const input = editor.children[1].children[0];
    input.value = "  Estudio  ";
    ip = undefined;
    await card.refresh();
    assert.equal(card.fields.get("bbbb2222").address.textContent, "");
    await editor.children[2].onclick();
    assert.deepEqual(calls, [{ type: "umbral_bridge/private", op: "rename", device: "bbbb2222", name: "Estudio" }]);
    assert.match(card.text(), /Estudio/);
    assert.match(card.text(), /Lenovo/);
    assert.doesNotMatch(card.text(), /aaaa1111/);
    card.hass = owner;
    await card.refresh();
    assert.doesNotMatch(card.text(), /Rename PC|Connection IP|Lenovo|Estudio/);
  } finally {
    card.reset();
  }
});

test("the owner must confirm new automation fields without granting the rest", async () => {
  const card = new Card();
  const changes = [];
  card.hass = { ...owner, language: "es", callWS: async msg => {
    if (msg.op === "list") return ["pc"];
    if (msg.op === "read") return { rights: ["activity", "window", "rule_1", "lock"],
      grants: {}, automation: ["activity"], available: true, rule_1: true };
    changes.push(msg);
  }};
  await flush();
  try {
    assert.match(card.text(), /Regla local 1 Sí/);
    const choose = () => {
      const panel = card.fields.get("pc").settings.children.find(el => el.text().includes("Permisos para automatizaciones"));
      panel.all().find(el => el.value === "rule_1").checked = true;
      return panel.children.at(-1).onclick();
    };
    globalThis.confirm = () => false;
    await choose();
    assert.equal(changes.length, 0);
    globalThis.confirm = () => true;
    await choose();
    assert.deepEqual(changes, [{ type: "umbral_bridge/private", op: "automation", device: "pc", rights: ["activity", "rule_1"] }]);
  } finally {
    delete globalThis.confirm;
    card.reset();
  }
});

test("activity-only guests see playback without owner settings or power access", async () => {
  const card = new Card();
  card.hass = { ...owner, language: "es", callWS: async msg =>
    msg.op === "list" ? ["pc"] : { rights: ["activity"], available: true, activity: "playing" } };
  try {
    await flush();
    assert.match(card.text(), /Reproduciendo/);
    assert.doesNotMatch(card.text(), /Energía|Gestionar acceso|Permisos para automatizaciones/);
  } finally {
    card.reset();
  }
});

test("picker provides a localized description", () => {
  const entry = globalThis.customCards[0];
  document.documentElement = { lang: "es-CL" };
  assert.equal(entry.name, "UmbralBridge · PC privados");
  assert.match(entry.description, /Vincula tus PC/);
  document.documentElement.lang = "en";
  assert.match(entry.description, /Pair your Windows PCs/);
});

const admin = { ...owner, user: { id: "owner", is_admin: true } };

test("machine timeline uses the HA timezone and personal session names stay independent", async () => {
  const card = new Card();
  const pc = { physical: true, grants: {}, rights: ["power", "disconnect_reason", "name"],
    available: true, power: "awake", changed_at: "2026-12-16T11:01:37Z", uptime_seconds: 93780 };
  const session = { grants: {}, rights: ["disconnect_reason"], disconnect_reason: "logoff" };
  try {
    card.hass = { ...admin, language: "es", config: { time_zone: "America/Santiago" },
      callWS: async ({op, device}) => op === "list" ? ["machine", "personal"] : device === "machine" ? pc : session };
    await flush();
    const item = card.fields.get("machine");
    assert.equal(card.fields.get("personal").title, "Mi sesión");
    assert.match(card.content.text(), /Sesión cerrada/);
    assert.match(item.timeline.changed.textContent, /8:01:37/);
    assert.equal(item.timeline.uptime.textContent, "1 d 2 h 3 min");
    assert.match(item.settings.text(), /Alias del equipo/);
    assert.doesNotMatch(item.settings.text(), /comandos de automatización/);
    for (const [request, label] of [["shutdown", "Apagando"], ["restart", "Reiniciando"]]) {
      Object.assign(pc, { power: "shutting_down", power_request: request });
      await card.refresh();
      assert.equal(item.status.textContent, label);
      assert.equal(item.metrics.get("power").textContent, label);
    }
    Object.assign(pc, { available: false, power: "unknown", power_request: undefined, disconnect_reason: "restart",
      last_request: "restart", requested_at: pc.changed_at });
    await card.refresh();
    assert.ok(item.timeline.uptime.parentElement.hidden);
    assert.match(item.timeline.request.textContent, /8:01:37/);
    assert.match(card.text(), /Solicitud recibida/);
    assert.match(card.text(), /Sin conexión desde/);
    assert.equal(item.status.textContent, "Sin conexión");
    Object.assign(pc, { available: true, power: "awake", disconnect_reason: undefined });
    await card.refresh();
    assert.match(item.timeline.request.textContent, /Reinicio solicitado/);
    card.hass = { ...owner, user: { id: "guest" }, callWS: async ({op}) => op === "list" ? ["machine"]
      : { physical: true, rights: ["power"], power: "awake", available: true } };
    await flush();
    assert.equal(card.fields.get("machine").timeline, undefined);
    assert.doesNotMatch(card.text(), /8:01:37|Reinicio solicitado/);
  } finally { card.reset(); }
});

test("unlinked sensor removal needs an explicit review and confirmation", async () => {
  const card = new Card();
  const calls = [];
  try {
    card.hass = { ...admin, language: "es", callWS: async msg => {
      if (msg.op === "list") return [];
      if (msg.op === "orphan_sensors") return calls.length ? [] : ["sensor.old"];
      calls.push(msg);
    }};
    await flush();
    const find = text => card.shadowRoot.all().find(el => el.textContent === text);
    assert.ok(!find("Eliminar"));
    await find("Revisar sensores sin vinculación").onclick();
    globalThis.confirm = () => false;
    await find("Eliminar").onclick();
    assert.equal(calls.length, 0);
    globalThis.confirm = () => true;
    await find("Eliminar").onclick();
    assert.equal(calls[0].op, "remove_orphan");
    assert.equal(calls[0].entity_id, "sensor.old");
    assert.ok(!find("Eliminar"));
  } finally { card.reset(); delete globalThis.confirm; }
});

test("a shared physical PC appears automatically without setup, controls or settings", async () => {
  const card = new Card();
  let visible = true;
  const pc = { physical: true, rights: ["power", "disconnect_reason", "name"], available: true,
    power: "awake", name: "Estudio" };
  try {
    card.hass = { ...owner, language: "es", callWS: async ({op}) =>
      op === "list" ? (visible ? ["machine"] : []) : pc };
    await flush();
    assert.match(card.text(), /Estudio/);
    assert.match(card.text(), /Vincular mi sesión/);
    assert.doesNotMatch(card.text(), /Administración|Vincular equipo físico|Compartir estado básico/);
    const item = card.fields.get("machine");
    assert.equal(item.gear, undefined);
    assert.equal(item.controls.children.length, 0);
    assert.equal(item.status.textContent, "Conectado");
    Object.assign(pc, { available: false, power: "unknown", disconnect_reason: "shutdown" });
    await card.refresh();
    assert.equal(item.status.textContent, "Sin conexión");
    assert.equal(item.metrics.get("disconnect_reason").textContent, "Apagado solicitado");
    visible = false;
    await card.refresh();
    assert.equal(card.fields.size, 0);
    assert.doesNotMatch(card.text(), /Estudio|Apagado solicitado/);
  } finally { card.reset(); }
});

test("the owner grants and revokes basic access without changing automation or session permissions", async () => {
  const card = new Card();
  const changes = [];
  const pc = { physical: true, rights: ["power", "disconnect_reason", "name"], available: true,
    power: "awake", name: "Estudio", grants: {}, automation: [] };
  try {
    card.hass = { ...admin, language: "es", callWS: async msg => {
      if (msg.op === "list") return ["machine"];
      if (msg.op === "read") return pc;
      changes.push(msg);
      pc.grants = msg.rights.length ? { guest: msg.rights } : {};
    }};
    await flush();
    const find = text => card.fields.get("machine").settings.all().find(n => n.textContent === text);
    const share = find("Dar acceso de lectura");
    share.parentElement.all().find(el => el.placeholder === "ID del usuario destinatario").value = "guest";
    globalThis.confirm = () => false;
    await share.onclick();
    assert.equal(changes.length, 0);
    globalThis.confirm = () => true;
    await share.onclick();
    const base = { type: "umbral_bridge/private", op: "grant", device: "machine", recipient: "guest" };
    assert.deepEqual(changes, [{ ...base, rights: ["power", "disconnect_reason", "name"] }]);
    await find("Revocar acceso de lectura").onclick();
    assert.deepEqual(changes[1], { ...base, rights: [] });
    assert.equal(find("Revocar acceso de lectura"), undefined);
  } finally {
    delete globalThis.confirm;
    card.reset();
  }
});

test("setup copies only the HTTPS origin and physical code, then goes back to session-only copy", async () => {
  const card = new Card();
  const saved = ["navigator", "location"].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const copies = [];
  const cancelled = [];
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: {
    clipboard: { writeText: async v => copies.push(v) }
  } });
  Object.defineProperty(globalThis, "location", { configurable: true,
    value: new URL("https://ha.example:8123/dashboard?a=secret#private") });
  try {
    card.hass = { ...admin, language: "es", callWS: async ({op, code}) => {
      if (op === "cancel_pairing") cancelled.push(code);
      return op === "list" ? [] : { code: op === "start_power" ? "physical" : "personal" };
    }};
    await flush();
    const find = label => card.shadowRoot.all().find(n => n.textContent === label);
    const menu = find("Administración").parentElement;
    assert.equal(find("Vincular equipo físico").parentElement, menu);
    await find("Vincular equipo físico").onclick();
    const copy = find("Copiar para el instalador");
    await copy.onclick();
    globalThis.navigator.clipboard = undefined;
    await copy.onclick();
    const selected = card.shadowRoot.all().find(n => n.selected);
    assert.equal(selected.value, "HA-POWER-1 https://ha.example:8123 physical");
    globalThis.navigator.clipboard = { writeText: async v => copies.push(v) };
    await find("Cancelar vinculación").onclick();
    assert.equal(selected.value, "");
    assert.deepEqual(cancelled, ["physical"]);
    assert.ok(!card.shadowRoot.all().some(n => n.value === "physical"));
    await find("Vincular mi sesión").onclick();
    await copy.onclick();
    assert.deepEqual(copies, ["HA-POWER-1 https://ha.example:8123 physical", "personal"]);
    await find("Cancelar vinculación").onclick();
    globalThis.location.protocol = "http:";
    await find("Vincular equipo físico").onclick();
    await copy.onclick();
    assert.equal(copies.at(-1), "physical");
    card.hass = { ...card.ha, user: {id: "owner", is_admin: false} };
    await flush();
    assert.equal(find("Administración"), undefined);
    assert.equal(find("Vincular equipo físico"), undefined);
  } finally {
    card.reset();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});

test("physical pairing uses the setup channel and keeps personal controls out of the PC", async () => {
  const card = new Card();
  const pc = { physical: true, rights: ["power", "disconnect_reason", "name"], available: true,
    power: "awake", grants: {}, automation: [] };
  try {
    card.hass = { ...admin, language: "es", callWS: async ({op}) => {
      if (op === "start_power") return {code: "machine-test"};
      return op === "list" ? ["physical"] : pc;
    }};
    await flush();
    const nodes = card.shadowRoot.all();
    await nodes.find(n => n.textContent === "Vincular equipo físico").onclick();
    assert.ok(nodes.some(n => n.value === "machine-test"));
    assert.ok(nodes.some(n => n.textContent === "Código del equipo físico"));
    assert.match(card.shadowRoot.text(), /instalador de Windows/);
    const item = card.fields.get("physical");
    assert.equal(item.controls.children.length, 0);
    assert.deepEqual([...item.metrics.keys()], ["power", "disconnect_reason"]);
    assert.match(item.settings.text(), /Compartir estado básico/);
    assert.doesNotMatch(item.settings.text(), /Reproducir|Bloquear|Título de la ventana/);
  } finally { card.reset(); }
});

for (const [op, label] of [["start", "Vincular mi sesión"], ["start_power", "Vincular equipo físico"]]) {
  test(label + " clears the consumed code and restores both buttons on refresh", async () => {
    const card = new Card();
    let pending = true;
    const requests = [];
    try {
      card.hass = { ...admin, language: "es", callWS: async msg => {
        requests.push(msg);
        if (msg.op === op) return { code: "secret-code", pairing_id: "reference" };
        if (msg.op === "list" && msg.pairing_id === "reference") {
          return { devices: [], pairing_pending: pending };
        }
        return [];
      }};
      await flush();
      const nodes = card.shadowRoot.all();
      const power = nodes.find(n => n.textContent === "Vincular equipo físico");
      await nodes.find(n => n.textContent === label).onclick();
      const input = nodes.find(n => n.value === "secret-code");
      assert.ok(nodes.some(n => n.textContent === "Cancelar vinculación"));
      assert.equal(input.parentElement.parentElement.hidden, false);
      pending = false;
      await card.refresh();
      assert.equal(input.value, "");
      assert.ok(input.parentElement.parentElement.hidden);
      assert.equal(power.parentElement.hidden, false);
      assert.equal(power.parentElement.open, false);
      assert.ok(nodes.some(n => n.textContent === "Vincular mi sesión"));
      assert.ok(!nodes.some(n => n.textContent === "Cancelar vinculación"));
      assert.ok(requests.every(msg => !msg.code && msg.op !== "cancel_pairing"));
      assert.equal(requests.filter(msg => msg.pairing_id === "reference").length, 2);
    } finally { card.reset(); }
  });
}

test("one-time code is selectable and can be copied without repeating pairing", async () => {
  const card = new Card();
  let requests = 0;
  let cancelled;
  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const copied = [];
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: {
    clipboard: { writeText: async value => copied.push(value) }
  } });
  try {
    card.hass = { ...owner, language: "es", callWS: async ({op, code}) => {
      if (op === "start") { requests++; return {code: "abc123"}; }
      if (op === "cancel_pairing") cancelled = code;
      return [];
    }};
    await flush();
    const nodes = card.shadowRoot.all();
    await nodes.find(n => n.textContent === "Vincular mi sesión").onclick();
    const input = nodes.find(n => n.value === "abc123");
    assert.ok(nodes.some(n => n.textContent === "Código de sesión personal"));
    assert.match(card.shadowRoot.text(), /aplicación Companion/);
    assert.ok(input.readOnly);
    const copy = input.parentElement.children[1];
    await copy.onclick();
    assert.deepEqual(copied, ["abc123"]);
    globalThis.navigator.clipboard = undefined;
    await copy.onclick();
    assert.ok(input.selected && input.focused);
    const cancel = nodes.find(n => n.textContent === "Cancelar vinculación");
    await cancel.onclick();
    assert.equal(cancelled, "abc123");
    assert.equal(cancel.textContent, "Vincular mi sesión");
    assert.equal(input.value, "");
    assert.ok(input.parentElement.parentElement.hidden);
    assert.equal(requests, 1);
    card.reset();
    assert.equal(card.shadowRoot.children.length, 0);
  } finally {
    card.reset();
    if (original) Object.defineProperty(globalThis, "navigator", original);
    else delete globalThis.navigator;
  }
});

test("Spanish live view updates titles and permission labels without exposing raw keys", async () => {
  const card = new Card();
  let pc = { rights: ["activity", "power", "display", "window", "media", "name", "ip", "rule_1"],
    available: true, grants: {}, automation: [], activity: "playing", power: "awake", display: "on",
    name: "Lenovo", window: "Firefox", media: "Documental", rule_1: true };
  try {
    card.hass = { ...owner, language: "es", callWS: async ({op}) => op === "list" ? ["abcd1234"] : pc };
    await flush();
    for (const text of ["Reproduciendo", "Energía", "Pantalla", "Encendida", "Firefox", "Documental",
      "Resultado de la regla 1", "Nombre del PC"]) assert.ok(card.content.text().includes(text));
    assert.doesNotMatch(card.content.text(), /\[object Object\]|rule_1|power|display|abcd1234/);
    pc = { ...pc, rule_names: { rule_1: "Viendo una película" } };
    await card.refresh();
    assert.ok(card.content.text().includes("Resultado de la regla 1 · Viendo una película"));
    assert.ok(card.fields.get("abcd1234").metrics.get("rule_1").parentElement.text().includes("Viendo una película"));
    pc = { ...pc, available: false, activity: "locked", media: undefined, window: undefined, rule_1: undefined, rule_names: undefined };
    await card.refresh();
    assert.doesNotMatch(card.content.text(), /Firefox|Documental|Viendo una película/);
    assert.ok(card.fields.get("abcd1234").metrics.get("rule_1").parentElement.hidden);
  } finally { card.reset(); }
});

const twoComputers = () => ({
  ...owner, language: "es", callWS: async ({ op, device }) => {
    if (op === "list") return ["a", "b"];
    if (op === "choices") return [{ device: "a", name: "Lenovo" }, { device: "b", name: "Studio" }];
    return { available: true, rights: ["media"], name: device === "a" ? "Lenovo" : "Studio",
      grants: device === "a" ? {} : undefined };
  }
});

test("full view filters by ID, keeps the choice during refresh and hides settings from guests", async () => {
  const card = new Card();
  try {
    card.hass = twoComputers();
    await flush();
    assert.deepEqual(card.selector.children.map(el => el.textContent), ["Todos los PC", "Lenovo", "Studio"]);
    const a = card.fields.get("a");
    assert.equal(card.fields.get("b").gear, undefined);
    assert.ok(a.settings.hidden);
    a.gear.onclick();
    assert.equal(a.settings.hidden, false);
    card.selector.value = "b";
    card.selector.onchange();
    await card.refresh();
    assert.ok(a.section.hidden && a.settings.hidden);
    assert.equal(card.fields.get("b").section.hidden, false);
    card.selector.value = "";
    card.selector.onchange();
    assert.equal(a.section.hidden, false);
  } finally { card.reset(); }
});

test("compact rows expand independently of settings", async () => {
  const card = new Card();
  try {
    card.setConfig(Card.getStubConfig());
    card.hass = twoComputers();
    await flush();
    const a = card.fields.get("a");
    assert.ok(a.body.hidden);
    a.summary.onclick();
    await card.refresh();
    assert.equal(a.body.hidden, false);
    assert.ok(a.settings.hidden && card.fields.get("b").body.hidden);
  } finally { card.reset(); }
});

test("individual mode reads only its chosen PC and never falls back to a different PC", async () => {
  const card = new Card();
  const ha = twoComputers();
  const reads = [];
  try {
    card.setConfig({ mode: "individual", device: "b" });
    card.hass = { ...ha, callWS: msg => {
      if (msg.op === "read") reads.push(msg.device);
      return ha.callWS(msg);
    }};
    await flush();
    assert.deepEqual(reads, ["b"]);
    assert.equal(card.selector, null);
    card.setConfig({ mode: "individual", device: "gone" });
    await flush();
    assert.match(card.content.text(), /PC no disponible/);
    assert.deepEqual(reads, ["b"]);
  } finally { card.reset(); }
});

test("editor emits only the selected ID and mode alongside existing settings", async () => {
  const editor = Card.getConfigElement();
  editor.dispatchEvent = event => { editor.last = event.detail.config; };
  editor.setConfig({ type:"custom:umbral-bridge-card", mode:"individual" });
  editor.hass = twoComputers();
  await flush();
  const select = editor.shadowRoot.children.at(-1).children[0];
  assert.equal(select.children[2].textContent, "Studio");
  select.value = "b";
  select.onchange();
  assert.deepEqual(editor.last, { type:"custom:umbral-bridge-card", mode:"individual", device:"b" });
  editor.change("compact");
  assert.deepEqual(editor.last, { type:"custom:umbral-bridge-card", mode:"compact" });
});
