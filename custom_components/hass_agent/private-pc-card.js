// No private values in card configuration, HTML markup or persistent browser storage.
const privatePcLabels = {
  en: {
    error: "Request denied or unavailable.",
    activity: {"active":"Active","playing":"Playing","held":"In use (manual)","grace":"Recent playback","idle":"Idle","locked":"Locked","unknown":"Unknown","offline":"Offline","suspending":"Suspending","resuming":"Resuming","shutting_down":"Shutting down or restarting"},
    publish: "Share activity with Home Assistant",
    unpublish: "Stop sharing activity",
    warning: "Activity, playback status, screen and power states will be visible to Home Assistant users and may be recorded in history. Titles stay private. Continue?",
    title: "Private PCs",
    user: "Your user ID",
    pair: "Pair a PC",
    rename: "Rename PC",
    name: "Private name (leave blank to reset)",
    save: "Save name",
    ip: "Connection IP",
    hint: "Enter this one-time code on your PC within two minutes. No account token is needed.",
    connected: "Connected",
    offline: "Locked or offline",
    play_pause: "Play / pause",
    lock: "Lock PC",
    confirmLock: "Lock this PC?",
    manage: "Manage access",
    revoke: "Revoke all",
    recipient: "Recipient user ID",
    replace: "Replace permissions",
    unpair: "Unpair",
    confirmUnpair: "Remove this PC and all its permissions?",
    window: "Window title",
    media: "Media title",
  },
  es: {
    error: "Solicitud denegada o no disponible.",
    activity: {"active":"Activo","playing":"Reproduciendo","held":"En uso (manual)","grace":"Reproducción reciente","idle":"Inactivo","locked":"Bloqueado","unknown":"Desconocido","offline":"Sin conexión","suspending":"Entrando en suspensión","resuming":"Reanudando","shutting_down":"Apagando o reiniciando"},
    publish: "Compartir actividad con Home Assistant",
    unpublish: "Dejar de compartir actividad",
    warning: "Los usuarios de Home Assistant podrán ver la actividad, la reproducción y los estados de pantalla y energía. Pueden quedar en el historial. Los títulos seguirán siendo privados. ¿Continuar?",
    title: "PC privados",
    user: "Tu ID de usuario",
    pair: "Vincular un PC",
    rename: "Cambiar nombre del PC",
    name: "Nombre privado (deja en blanco para restablecer)",
    save: "Guardar nombre",
    ip: "IP de conexión",
    hint: "Usa este código una sola vez en tu PC antes de dos minutos. No necesitas un token de tu cuenta.",
    connected: "Conectado",
    offline: "Bloqueado o sin conexión",
    play_pause: "Reproducir o pausar",
    lock: "Bloquear el PC",
    confirmLock: "¿Quieres bloquear este PC?",
    manage: "Gestionar acceso",
    revoke: "Revocar todos los permisos",
    recipient: "ID del usuario destinatario",
    replace: "Reemplazar permisos",
    unpair: "Desvincular",
    confirmUnpair: "¿Quieres desvincular este PC y revocar todos sus permisos?",
    window: "Título de la ventana",
    media: "Título multimedia",
  },
};

class PrivatePcCard extends HTMLElement {
  setConfig() {}

  set hass(value) {
    const locale = value.language || value.locale?.language || value.config?.language || "en";
    const labels = /^es(?:[-_]|$)/i.test(locale) ? privatePcLabels.es : privatePcLabels.en;
    if (this.labels !== labels || this.ha?.connection !== value.connection || this.ha?.user.id !== value.user.id) {
      this.labels = labels;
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
    this.fields?.clear();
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
        if (generation === this.generation) this.message.textContent = this.labels.error;
      } finally {
        button.disabled = false;
      }
    };
  }

  build() {
    const card = this.node(this, "ha-card");
    card.style.cssText = "padding:16px;overflow-wrap:anywhere;display:block";
    this.node(card, "h2", this.labels.title);
    this.node(card, "div", this.labels.user + " · " + this.ha.user.id);
    const output = this.node(card, "code");
    this.button(card, this.labels.pair, async () => {
      const { code } = await this.call("start");
      output.textContent = code;
      clearTimeout(this.codeTimer);
      this.codeTimer = setTimeout(() => { output.textContent = ""; }, 120000);
    });
    this.node(card, "small", this.labels.hint);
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
      const signature = JSON.stringify(rows.map(([id, v]) => [id, v.rights, v.grants, v.shared, v.name]));
      if (this.signature !== signature) {
        this.content.replaceChildren();
        this.fields = new Map();
        for (const [device, value] of rows) this.addPc(device, value);
        this.signature = signature;
      }
      for (const [device, value] of rows) {
        const { status, controls, address } = this.fields.get(device);
        if (address) {
          address.hidden = !value.ip;
          address.textContent = value.ip ? this.labels.ip + " · " + value.ip : "";
        }
        status.textContent = value.available
          ? [value.window, value.media].filter(Boolean).join(" · ") || this.labels.connected
          : this.labels.offline;
        if (value.grants && value.activity) {
          const state = ["awake", "unknown"].includes(value.power) ? value.activity : value.power;
          const label = this.labels.activity[state] || this.labels.activity.unknown;
          status.textContent = value.available ? label + " · " + status.textContent : label;
        }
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
    const title = (value.grants && value.name || "PC") + " · " + device.slice(-8);
    this.node(section, "h3", title);
    const address = value.grants ? this.node(section, "small") : null;
    const status = this.node(section, "p");
    const controls = this.node(section, "div");
    this.fields.set(device, { status, controls, address });
    for (const [action, text] of [["play_pause", this.labels.play_pause], ["lock", this.labels.lock]]) {
      if (value.rights.includes(action)) this.button(controls, text, () => {
        if (action === "lock" && !confirm(this.labels.confirmLock + "\n" + title)) return;
        return this.call("request", { device, action });
      });
    }
    if (!value.grants) return;
    const rename = this.node(section, "details");
    this.node(rename, "summary", this.labels.rename);
    const name = this.node(this.node(rename, "label", this.labels.name), "input");
    name.maxLength = 64;
    name.autocomplete = "off";
    name.value = value.name || "";
    this.button(rename, this.labels.save, () => this.call("rename", { device, name: name.value.trim() }));
    if (typeof value.shared === "boolean") {
      this.button(section, value.shared ? this.labels.unpublish : this.labels.publish, () => {
        if (value.shared || confirm(this.labels.warning)) {
          return this.call("sharing", { device, shared: !value.shared });
        }
      });
    }
    const details = this.node(section, "details");
    this.node(details, "summary", this.labels.manage);
    for (const [recipient, rights] of Object.entries(value.grants)) {
      const row = this.node(details, "div", recipient + " · " + rights.map(right => this.labels[right] || right).join(", "));
      this.button(row, this.labels.revoke, () => this.call("grant", { device, recipient, rights: [] }));
    }
    const input = this.node(details, "input");
    input.placeholder = this.labels.recipient;
    const boxes = [];
    for (const right of value.rights) {
      const label = this.node(details, "label", this.labels[right] || right);
      const box = this.node(label, "input");
      box.type = "checkbox";
      box.value = right;
      boxes.push(box);
    }
    this.button(details, this.labels.replace, () => {
      const rights = boxes.filter(box => box.checked).map(box => box.value);
      return this.call("grant", { device, recipient: input.value.trim(), rights });
    });
    this.button(details, this.labels.unpair, () => {
      if (confirm(this.labels.confirmUnpair + "\n" + title)) return this.call("forget", { device });
    });
  }
}

if (!customElements.get("private-pc-card")) {
  customElements.define("private-pc-card", PrivatePcCard);
  globalThis.customCards ??= [];
  globalThis.customCards.push({
    type: "private-pc-card",
    name: "HASS.Agent · Private PCs",
    preview: false,
  });
}
