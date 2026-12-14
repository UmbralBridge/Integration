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

let Card;
globalThis.HTMLElement = Element;
globalThis.customElements = { define: (_, type) => { Card = type; }, get: () => Card };
globalThis.document = { hidden: false, createElement: () => new Element() };
await import("../custom_components/hass_agent/private-pc-card.js");

test("the bundled card registers once in the dashboard picker", async () => {
  const original = Card;
  await import("../custom_components/hass_agent/private-pc-card.js?reload");
  assert.equal(Card, original);
  assert.deepEqual(globalThis.customCards.map(card => card.type), ["private-pc-card"]);
});

const flush = () => new Promise(resolve => setImmediate(resolve));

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
      { type: "hass_agent/private", op: "request", device: "pc", action: "lock" });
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
  const button = card.content.children[0].children.find(el => el.textContent === "Compartir actividad con Home Assistant");
  globalThis.confirm = () => true;
  try {
    await button.onclick();
    assert.deepEqual(changes, [{ type: "hass_agent/private", op: "sharing", device: "pc", shared: true }]);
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
    const editor = card.content.children[1].children.find(el => el.text().includes("Cambiar nombre"));
    const input = editor.children[1].children[0];
    input.value = "  Estudio  ";
    ip = undefined;
    await card.refresh();
    assert.equal(card.fields.get("bbbb2222").address.textContent, "");
    await editor.children[2].onclick();
    assert.deepEqual(calls, [{ type: "hass_agent/private", op: "rename", device: "bbbb2222", name: "Estudio" }]);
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
      const panel = card.content.children[0].children.find(el => el.text().includes("Permisos para automatizaciones"));
      panel.all().find(el => el.value === "rule_1").checked = true;
      return panel.children.at(-1).onclick();
    };
    globalThis.confirm = () => false;
    await choose();
    assert.equal(changes.length, 0);
    globalThis.confirm = () => true;
    await choose();
    assert.deepEqual(changes, [{ type: "hass_agent/private", op: "automation", device: "pc", rights: ["activity", "rule_1"] }]);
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
  assert.equal(entry.name, "HASS.Agent · PC privados");
  assert.match(entry.description, /Vincula tus PC/);
  document.documentElement.lang = "en";
  assert.match(entry.description, /Pair your Windows PCs/);
});

test("one-time code is selectable and can be copied without repeating pairing", async () => {
  const card = new Card();
  let requests = 0;
  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const copied = [];
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: {
    clipboard: { writeText: async value => copied.push(value) }
  } });
  try {
    card.hass = { ...owner, language: "es", callWS: async ({op}) => {
      if (op === "start") { requests++; return {code: "abc123"}; }
      return [];
    }};
    await flush();
    const nodes = card.shadowRoot.all();
    await nodes.find(n => n.textContent === "Vincular un PC").onclick();
    const input = nodes.find(n => n.value === "abc123");
    assert.ok(input.readOnly);
    const copy = input.parentElement.children[1];
    await copy.onclick();
    assert.deepEqual(copied, ["abc123"]);
    globalThis.navigator.clipboard = undefined;
    await copy.onclick();
    assert.ok(input.selected && input.focused);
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
    pc = { ...pc, available: false, activity: "locked", media: undefined, window: undefined, rule_1: undefined };
    await card.refresh();
    assert.doesNotMatch(card.content.text(), /Firefox|Documental/);
    assert.ok(card.fields.get("abcd1234").metrics.get("rule_1").parentElement.hidden);
  } finally { card.reset(); }
});
