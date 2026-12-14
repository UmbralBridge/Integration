import assert from "node:assert/strict";
import test from "node:test";

class Element {
  style = {};
  children = [];
  isConnected = true;
  append(child) { this.children.push(child); }
  replaceChildren() { this.children = []; }
  text() { return [this.textContent, ...this.children.map(child => child.text())].join(" "); }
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
    assert.match(card.text(), /Lenovo · aaaa1111/);
    assert.match(card.text(), /PC · bbbb2222/);
    assert.equal(card.fields.get("bbbb2222").address.textContent, "IP de conexión · " + ip);
    const editor = card.content.children[1].children.find(el => el.text().includes("Cambiar nombre"));
    const input = editor.children[1].children[0];
    input.value = "  Estudio  ";
    ip = undefined;
    await card.refresh();
    assert.equal(card.fields.get("bbbb2222").address.textContent, "");
    await editor.children[2].onclick();
    assert.deepEqual(calls, [{ type: "hass_agent/private", op: "rename", device: "bbbb2222", name: "Estudio" }]);
    assert.match(card.text(), /Estudio · bbbb2222/);
    assert.match(card.text(), /Lenovo · aaaa1111/);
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
    assert.match(card.text(), /Regla local 1 · Sí/);
    const choose = () => {
      const panel = card.content.children[0].children.find(el => el.text().includes("Permisos para automatizaciones"));
      panel.children.find(el => el.textContent === "Regla local 1").children[0].checked = true;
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
