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
