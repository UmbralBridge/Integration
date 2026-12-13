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
globalThis.customElements = { define: (_, type) => { Card = type; } };
globalThis.document = { hidden: false, createElement: () => new Element() };
await import("../private-pc-card.js");

const flush = () => new Promise(resolve => setImmediate(resolve));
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
