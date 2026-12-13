// No private values in card configuration, HTML markup or persistent browser storage.
class PrivatePcCard extends HTMLElement {
  setConfig() {}

  set hass(value) {
    if (this.ha?.connection !== value.connection || this.ha?.user.id !== value.user.id) {
      this.reset();
      this.ha = value;
      if (this.isConnected) this.refresh();
    }
    this.ha = value;
  }

  connectedCallback() {
    if (this.ha) this.refresh();
    this.timer = setInterval(() => this.refresh(), 2000);
    this.visibility = () => {
      if (document.hidden) this.reset();
      else this.refresh();
    };
    document.addEventListener("visibilitychange", this.visibility);
  }

  disconnectedCallback() {
    clearInterval(this.timer);
    document.removeEventListener("visibilitychange", this.visibility);
    this.reset();
  }

  reset() {
    this.generation = (this.generation || 0) + 1;
    this.busy = false;
    clearTimeout(this.expiry);
    clearTimeout(this.codeTimer);
    this.replaceChildren();
    this.content = null;
    this.signature = null;
  }

  call(op, data = {}) {
    return this.ha.callWS({ type: "hass_agent/private", op, ...data });
  }

  node(parent, tag, text = "") {
    const el = document.createElement(tag);
    el.textContent = text;
    el.style.margin = "5px";
    parent.append(el);
    return el;
  }

  button(parent, text, action) {
    const button = this.node(parent, "button", text);
    button.type = "button";
    button.onclick = async () => {
      const generation = this.generation;
      button.disabled = true;
      try {
        await action();
        if (generation === this.generation) {
          this.message.textContent = "";
          this.signature = null;
          await this.refresh();
        }
      } catch {
        if (generation === this.generation) this.message.textContent = "Request denied or unavailable.";
      } finally {
        button.disabled = false;
      }
    };
  }

  build() {
    const card = this.node(this, "ha-card");
    card.style.cssText = "padding:16px;overflow-wrap:anywhere;display:block";
    this.node(card, "h2", "Private PCs");
    this.node(card, "div", "Your user ID · " + this.ha.user.id);
    const output = this.node(card, "code");
    this.button(card, "Pair a PC", async () => {
      const { code } = await this.call("start");
      output.textContent = code;
      clearTimeout(this.codeTimer);
      this.codeTimer = setTimeout(() => { output.textContent = ""; }, 120000);
    });
    this.node(card, "small", "Enter the code on your own PC within two minutes.");
    this.message = this.node(card, "div");
    this.content = this.node(card, "div");
  }

  async refresh() {
    if (!this.ha || !this.isConnected || document.hidden || this.busy) return;
    const generation = this.generation;
    this.busy = true;
    if (!this.content) this.build();
    try {
      const ids = await this.call("list");
      const rows = await Promise.all(ids.map(async device => [device, await this.call("read", { device })]));
      if (generation !== this.generation) return;
      clearTimeout(this.expiry);
      this.expiry = setTimeout(() => this.reset(), 5500);
      const signature = JSON.stringify(rows.map(([id, v]) => [id, v.rights, v.grants]));
      if (this.signature !== signature) {
        this.content.replaceChildren();
        this.fields = new Map();
        for (const [device, value] of rows) this.addPc(device, value);
        this.signature = signature;
      }
      for (const [device, value] of rows) {
        const { status, controls } = this.fields.get(device);
        status.textContent = value.available
          ? [value.window, value.media].filter(Boolean).join(" · ") || "Connected"
          : "Locked or offline";
        controls.hidden = !value.available;
      }
    } catch {
      if (generation === this.generation) this.reset();
    } finally {
      if (generation === this.generation) this.busy = false;
    }
  }

  addPc(device, value) {
    const section = this.node(this.content, "section");
    this.node(section, "h3", "PC · " + device.slice(-8));
    const status = this.node(section, "p");
    const controls = this.node(section, "div");
    this.fields.set(device, { status, controls });
    for (const [action, text] of [["play_pause", "Play / pause"], ["lock", "Lock PC"]]) {
      if (value.rights.includes(action)) this.button(controls, text, () => {
        if (action === "lock" && !confirm("Lock this PC?")) return;
        return this.call("request", { device, action });
      });
    }
    if (!value.grants) return;
    const details = this.node(section, "details");
    this.node(details, "summary", "Manage access");
    for (const [recipient, rights] of Object.entries(value.grants)) {
      const row = this.node(details, "div", recipient + " · " + rights.join(", "));
      this.button(row, "Revoke all", () => this.call("grant", { device, recipient, rights: [] }));
    }
    const input = this.node(details, "input");
    input.placeholder = "Recipient user ID";
    const boxes = [];
    for (const right of value.rights) {
      const label = this.node(details, "label", right);
      const box = this.node(label, "input");
      box.type = "checkbox";
      box.value = right;
      boxes.push(box);
    }
    this.button(details, "Replace permissions", () => {
      const rights = boxes.filter(box => box.checked).map(box => box.value);
      return this.call("grant", { device, recipient: input.value.trim(), rights });
    });
    this.button(details, "Unpair", () => {
      if (confirm("Remove this PC and all its permissions?")) return this.call("forget", { device });
    });
  }
}

customElements.define("private-pc-card", PrivatePcCard);
