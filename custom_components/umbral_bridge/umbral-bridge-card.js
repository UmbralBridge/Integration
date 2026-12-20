// No private values in card configuration, HTML markup or persistent browser storage.
const privatePcLabels = {
  en: {
    mode: "Display mode", compact: "Compact", full: "Full", individual: "Individual",
    choose: "Select a PC", all: "All PCs", settings: "Settings", unavailable: "PC unavailable",
    copy: "Copy", copied: "Copied", manual: "Select the text and copy it manually.",
    code: "Pairing code", deviceId: "PC ID", myPc: "My PC", empty: "Pair a PC to view its status here.",
    more: "Connection details", missing: "Not available", rules: "Local rules", data: "Information",
    commands: "Controls", accessHint: "Choose what this user can see and control.",
    rulesHint: "Configure each rule in Windows under Privacy and local rules. Disabled rules have no result. The card shows the optional name. Automations only receive yes or no.",
    infoHint: "These permissions apply to the shared sensor and automation commands. They do not change this card. Other users may see published data in Home Assistant history.",
    sessionCode: "Personal session code",
    powerCode: "Physical PC code",
    pairingHint: "Use this code in the Companion app within two minutes. It links only your Windows session.",
    administration: "Administration",
    setupCopy: "Copy for Windows Setup",
    setupHint: "Paste into the code field in Windows Setup within two minutes. Check the HTTPS address before confirming. The PC will appear automatically.",
    setupManual: "Enter the address separately or use an older installer",
    setupData: "Windows Setup data",
    powerAccess: "Share basic status",
    powerAccessHint: "This user will see the PC alias, connection status, power and disconnect reason. Personal sessions and controls stay private.",
    powerGrant: "Give read access",
    powerRevoke: "Revoke read access",
    powerConfirm: "Share basic PC status with this user?",
    powerAdmin: "Use this once during Windows Setup. Authorized PCs appear automatically, even before Windows sign-in.",
    result: "Result of rule",
    error: "Request denied or unavailable.",
    command_pending: "Waiting for the PC to collect the previous command.",
    session_unavailable: "Control is unavailable for this session. Check player permissions in Companion.",
    media_unavailable: "No media control available. Bring the player to the foreground on the PC.",
    activity: {"active":"Active","playing":"Playing","held":"In use (manual)","grace":"Recent playback","idle":"Idle","locked":"Locked","unknown":"Unknown","offline":"Offline","suspending":"Suspending","resuming":"Resuming","shutting_down":"Shutting down or restarting"},
    publish: "Share activity with Home Assistant",
    unpublish: "Stop sharing activity",
    warning: "Activity, playback status, screen and power states will be visible to Home Assistant users and may be recorded in history. Titles stay private. Continue?",
    title: "Private PCs",
    description: "Pair your Windows PCs, view live activity, control playback and manage access.",
    user: "Your user ID",
    pair: "Pair my session",
    pairPower: "Pair physical PC",
    physical: "Physical PC",
    powerHint: "Use this code in Windows Setup within two minutes. The service reports power, Windows uptime and disconnect reasons. Pair each personal session separately.",
    sessionName: "My session", machineName: "PC alias (leave blank to reset)",
    machineInfo: "Select which machine details to publish to the shared sensor. The history may be visible to other users.",
    machineExpose: "Publish these fields to the shared sensor and Home Assistant history?",
    transition: { shutdown: "Shutting down", restart: "Restarting" },
    changed: "Last change", uptime: "Windows uptime", lastRequest: "Last request",
    requestTime: "Request received", offlineAt: "Offline since",
    uptimeHint: "Fast startup can preserve Windows uptime across a shutdown.",
    findOld: "Review unlinked sensors", noneOld: "No unlinked sensors found.",
    removeOld: "Remove", confirmOld: "Remove this unlinked sensor from the registry? Check your automations first.",
    cancelPair: "Cancel pairing",
    rename: "Rename PC",
    name: "Private name (leave blank to reset)",
    save: "Save name",
    ip: "Connection IP",
    automation: "Automation permissions",
    apply: "Save automation permissions",
    expose: "Selected data may be visible to other Home Assistant users and retained in history and traces. Enabled commands allow automations to control this PC. Continue?",
    reasons: { manual: "Disconnected manually", logoff: "Signed out", shutdown: "Shutdown requested", restart: "Restart requested",
      suspend: "Suspension requested", connection_lost: "Communication lost", unknown: "Unknown" },
    field: { disconnect_reason: "Disconnection reason", activity: "Activity", name: "PC name", power: "Power", display: "Screen",
      media_state: "Playback status", media_player: "Player", media_session_count: "Sessions",
      media_playing: "Playing media", media_type: "Media type", media_counts_as_activity: "Playback counts as activity" },
    groupActions: { all: "Pause all", video: "Pause videos", music: "Pause music", resume: "Resume group" },
    compatibleOnly: "Pause compatible players",
    groupHint: "Only compatible players are included. Resume affects only sessions paused by the group.",
    sessionSelect: "Player to control", autoSession: "Automatic", resumeMedia: "Resume", pauseMedia: "Pause",
    mediaStates: { playing: "Playing", paused: "Paused", stopped: "Stopped", unknown: "Unknown" },
    mediaTypes: { music: "Music", video: "Video", unknown: "Unknown" },
    rule: "Local rule",
    yes: "Yes", no: "No",
    states: { awake: "Awake", on: "On", off: "Off", dimmed: "Dimmed" },
    connected: "Connected",
    offline: "Locked or offline",
    play_pause: "Play / pause",
    lock: "Lock PC",
    confirmLock: "Lock this PC?",
    manage: "Manage access",
    revoke: "Revoke all",
    recipient: "Recipient user ID",
    replace: "Replace permissions",
    confirmGrant: "Share the selected data and controls with this user?",
    unpair: "Unpair",
    confirmUnpair: "Remove this PC and all its permissions?",
    window: "Window title",
    media: "Media title",
  },
  es: {
    mode: "Modo de visualización", compact: "Compacto", full: "Completo", individual: "Individual",
    choose: "Selecciona un PC", all: "Todos los PC", settings: "Configuración", unavailable: "PC no disponible",
    copy: "Copiar", copied: "Copiado", manual: "Selecciona el texto y cópialo manualmente.",
    code: "Código de vinculación", deviceId: "ID del PC", myPc: "Mi PC", empty: "Vincula un PC para ver su estado aquí.",
    more: "Detalles de conexión", missing: "Sin datos", rules: "Reglas locales", data: "Información",
    commands: "Controles", accessHint: "Elige qué puede ver y controlar esta persona.",
    rulesHint: "Configura cada regla en «Privacidad y reglas locales» de Windows. Las reglas desactivadas no generan resultados. La tarjeta muestra el nombre opcional. Las automatizaciones solo reciben un sí o un no.",
    infoHint: "Estos permisos afectan al sensor compartido y a los comandos de automatización. La tarjeta privada sigue igual. Otros usuarios podrían ver los datos publicados en el historial.",
    sessionCode: "Código de sesión personal",
    powerCode: "Código del equipo físico",
    pairingHint: "Usa este código en la aplicación Companion antes de dos minutos. Solo vincula tu sesión de Windows.",
    administration: "Administración",
    setupCopy: "Copiar para el instalador",
    setupHint: "Pega los datos en el campo de código del instalador de Windows antes de dos minutos. Revisa la dirección HTTPS antes de confirmar. El equipo aparecerá automáticamente.",
    setupManual: "Introducir la dirección por separado o usar un instalador anterior",
    setupData: "Datos del instalador de Windows",
    powerAccess: "Compartir estado básico",
    powerAccessHint: "Esta persona verá el alias, la conexión, la energía y el motivo de desconexión del equipo. Las sesiones personales y los controles siguen siendo privados.",
    powerGrant: "Dar acceso de lectura",
    powerRevoke: "Revocar acceso de lectura",
    powerConfirm: "¿Compartir el estado básico del equipo con esta persona?",
    powerAdmin: "Se usa una sola vez durante la instalación en Windows. Los equipos autorizados aparecen automáticamente, incluso antes de iniciar sesión en Windows.",
    result: "Resultado de la regla",
    error: "Solicitud denegada o no disponible.",
    command_pending: "El PC aún no ha recibido la orden anterior.",
    session_unavailable: "Control no disponible para esta sesión. Revisa los permisos del reproductor en Companion.",
    media_unavailable: "Control multimedia no disponible. Pon el reproductor en primer plano en el PC.",
    activity: {"active":"Activo","playing":"Reproduciendo","held":"En uso (manual)","grace":"Reproducción reciente","idle":"Inactivo","locked":"Bloqueado","unknown":"Desconocido","offline":"Sin conexión","suspending":"Entrando en suspensión","resuming":"Reanudando","shutting_down":"Apagando o reiniciando"},
    publish: "Compartir actividad con Home Assistant",
    unpublish: "Dejar de compartir actividad",
    warning: "Los usuarios de Home Assistant podrán ver la actividad, la reproducción y los estados de pantalla y energía. Pueden quedar en el historial. Los títulos seguirán siendo privados. ¿Continuar?",
    title: "PC privados",
    description: "Vincula tus PC Windows, consulta su actividad en tiempo real, controla la reproducción y gestiona los permisos.",
    user: "Tu ID de usuario",
    pair: "Vincular mi sesión",
    pairPower: "Vincular equipo físico",
    physical: "Equipo físico",
    powerHint: "Usa este código en el instalador de Windows antes de dos minutos. Se informa la energía, el tiempo de actividad de Windows y el motivo de desconexión. Cada sesión se vincula aparte.",
    sessionName: "Mi sesión", machineName: "Alias del equipo (deja en blanco para restablecer)",
    machineInfo: "Elige qué datos del equipo publicar en el sensor compartido. Otros usuarios podrían verlos en el historial.",
    machineExpose: "¿Publicar estos datos en el sensor compartido y el historial de Home Assistant?",
    transition: { shutdown: "Apagando", restart: "Reiniciando" },
    changed: "Último cambio", uptime: "Tiempo de actividad de Windows", lastRequest: "Última solicitud",
    requestTime: "Solicitud recibida", offlineAt: "Sin conexión desde",
    uptimeHint: "El inicio rápido puede conservar el tiempo de actividad de Windows tras apagar el PC.",
    findOld: "Revisar sensores sin vinculación", noneOld: "Sin sensores pendientes.",
    removeOld: "Eliminar", confirmOld: "¿Eliminar este sensor sin vinculación del registro? Revisa antes tus automatizaciones.",
    cancelPair: "Cancelar vinculación",
    rename: "Cambiar nombre del PC",
    name: "Nombre privado (deja en blanco para restablecer)",
    save: "Guardar nombre",
    ip: "IP de conexión",
    automation: "Permisos para automatizaciones",
    apply: "Guardar permisos de automatización",
    expose: "Otros usuarios de Home Assistant podrían ver los datos seleccionados. Pueden quedar en el historial y en las trazas. Los comandos habilitados permiten que las automatizaciones controlen este PC. ¿Continuar?",
    reasons: { manual: "Desconexión manual", logoff: "Sesión cerrada", shutdown: "Apagado solicitado", restart: "Reinicio solicitado",
      suspend: "Suspensión solicitada", connection_lost: "Comunicación perdida", unknown: "Desconocido" },
    field: { disconnect_reason: "Motivo de desconexión", activity: "Actividad", name: "Nombre del PC", power: "Energía", display: "Pantalla",
      media_state: "Estado multimedia", media_player: "Reproductor", media_session_count: "Sesiones",
      media_playing: "Reproducción en curso", media_type: "Tipo de contenido", media_counts_as_activity: "La reproducción cuenta como actividad" },
    groupActions: { all: "Pausar todo", video: "Pausar vídeos", music: "Pausar música", resume: "Reanudar grupo" },
    compatibleOnly: "Pausar compatibles",
    groupHint: "Solo se incluyen reproductores compatibles. Se reanudan únicamente las sesiones pausadas por el grupo.",
    sessionSelect: "Reproductor que quieres controlar", autoSession: "Automático", resumeMedia: "Reanudar", pauseMedia: "Pausar",
    mediaStates: { playing: "Reproduciendo", paused: "En pausa", stopped: "Sin reproducción", unknown: "Desconocido" },
    mediaTypes: { music: "Música", video: "Video", unknown: "Desconocido" },
    rule: "Regla local",
    yes: "Sí", no: "No",
    states: { awake: "Encendido", on: "Encendida", off: "Apagada", dimmed: "Atenuada" },
    connected: "Conectado",
    offline: "Bloqueado o sin conexión",
    play_pause: "Reproducir o pausar",
    lock: "Bloquear el PC",
    confirmLock: "¿Quieres bloquear este PC?",
    manage: "Gestionar acceso",
    revoke: "Revocar todos los permisos",
    recipient: "ID del usuario destinatario",
    replace: "Reemplazar permisos",
    confirmGrant: "¿Compartir los datos y controles seleccionados con este usuario?",
    unpair: "Desvincular",
    confirmUnpair: "¿Quieres desvincular este PC y revocar todos sus permisos?",
    window: "Título de la ventana",
    media: "Título multimedia",
  },
};

// Keep the two Companion palettes local to the card and its editor.
const nightPalette = `
  color-scheme:dark; --canvas:#191817; --surface:#302d2b; --tile:#272523;
  --ink:#faf5ef; --sub:#c8bbb0; --edge:#514942; --accent:#f1a66e; --end:#dc8b50;
  --on-accent:#25150c; --selection:#543321; --positive:#91d5ab; --danger:#ff9886;`;
const privatePcStyles = `
  :host { display:block; min-width:0; container-type:inline-size; color-scheme:light;
    --canvas:#fffefc; --surface:#fff; --tile:#f7f3ef; --ink:#30251f; --sub:#705e53;
    --edge:#dcd2c9; --accent:#823819; --end:#9a4d2a; --on-accent:white;
    --selection:#f9e2d1; --positive:#23633e; --danger:#a52e20; }
  :host([data-theme="dark"]) { ${nightPalette} }
  @media (prefers-color-scheme:dark) { :host([data-theme="system"]) { ${nightPalette} } }
  * { box-sizing:border-box; min-width:0; }
  [hidden] { display:none !important; }
  ha-card { display:block; overflow-wrap:anywhere; padding:18px; line-height:1.45;
    color:var(--ink); background:var(--canvas); border:1px solid var(--edge);
    border-radius:var(--ha-card-border-radius,16px); font-size:14px; }
  :is(button,summary,select,input):focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
  h2,h3 { margin:0; font-size:19px; font-weight:600; line-height:1.3; }
  h2 { display:flex; align-items:center; gap:7px; color:var(--accent); }
  h2::before { content:""; width:28px; height:28px; flex:none;
    background:center / contain no-repeat url("/api/brands/integration/umbral_bridge/icon.png"); }
  h2[data-theme="dark"]::before {
    background-image:url("/api/brands/integration/umbral_bridge/dark_icon.png"); }
  @media (prefers-color-scheme: dark) {
    h2[data-theme="system"]::before {
      background-image:url("/api/brands/integration/umbral_bridge/dark_icon.png"); }
  }
  h3 { font-size:20px; }
  header,.copy { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
  header { justify-content:space-between; }
  section { margin-top:16px; padding:16px 0 0; border-top:1px solid var(--edge); }
  button,input { font:inherit; border:1px solid var(--edge); color:inherit; border-radius:9px; }
  button { padding:8px 12px; background:transparent; cursor:pointer; font-weight:500;
    max-width:100%; min-height:40px; line-height:1.3; }
  button:hover,summary:hover { background:color-mix(in srgb,var(--accent) 10%,transparent); }
  button:disabled { opacity:.5; cursor:wait; }
  button.primary { background:linear-gradient(110deg,var(--accent),var(--end));
    color:var(--on-accent); border:0; font-weight:600; }
  button.primary:hover { background:var(--end); }
  .actions button:not(.danger) { background:var(--selection); color:var(--accent); border-color:transparent; }
  .actions button:not(.danger):hover { border-color:var(--accent); }
  button.danger { color:var(--danger); }
  input:not([type=checkbox]) { display:block; width:100%; margin:6px 0 10px; padding:10px;
    background:var(--surface); }
  .copy input { flex:1 1 215px; margin:0; font-family:monospace; font-size:14px; }
  .copy, .pairing { margin:10px 0; }
  input,dd,code { user-select:text; -webkit-user-select:text; }
  .state { border-radius:20px; font-weight:600; padding:4px 11px; font-size:13px;
    color:var(--sub); background:color-mix(in srgb,currentColor 10%,transparent); }
  .live::before { content:""; display:inline-block; width:6px; height:6px; margin:0 6px 2px 0;
    border-radius:50%; background:currentColor; }
  .live { color:var(--positive); }
  small,dt { color:var(--sub); font-size:13px; }
  small { display:block; margin:4px 0 8px; }
  dl { margin:14px 0; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }
  dl div { padding:10px 12px; border-radius:10px; background:var(--tile); }
  dl .wide { grid-column:1/-1; }
  dd { margin:3px 0 0; font-weight:600; font-size:15px; }
  .actions { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin:10px 0; }
  .actions button { width:100%; min-width:0; min-height:max(42px,calc(2.6em + 14px));
    padding:6px 8px; font-variant-numeric:tabular-nums; }
  .actions button:only-child { grid-column:1/-1; }
  .actions button:disabled { cursor:default; }
  .actions button:disabled:hover { border-color:transparent; }
  .media-groups .actions { margin-top:0; }
  .media-chooser select { margin-bottom:10px; min-width:0; max-width:100%; }
  @container (min-width:440px) {
    .actions button { min-height:max(42px,calc(1.3em + 14px)); }
    .media-groups button { min-height:max(48px,calc(2.6em + 14px)); }
  }
  @container (max-width:305px) {
    .actions { grid-template-columns:minmax(0,1fr); }
  }
  details { border-top:1px solid var(--edge); padding:0 0 4px; }
  details[open] { padding-bottom:14px; }
  summary { padding:12px 2px 8px; cursor:pointer; font-weight:500; }
  summary::marker { color:var(--accent); }
  label { display:block; }
  label.option { display:flex; align-items:center; gap:10px; padding:8px 0; cursor:pointer; }
  input[type=checkbox] { flex:none; height:19px; width:19px; margin:0; accent-color:var(--accent); order:-1; }
  .options { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(172px,100%),1fr)); gap:0 12px; }
  .group { margin:12px 0 0; font-size:13px; font-weight:600; color:var(--sub); }
  .note { color:var(--danger); }
  select { display:block; width:100%; margin:8px 0 16px; padding:10px; font:inherit;
    border:1px solid var(--edge); border-radius:10px; color:var(--ink);
    background:var(--surface); text-overflow:ellipsis; }
  ha-card > select { margin:6px 0 0; }
  .pc-head { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:6px; }
  .summary { display:flex; align-items:center; flex-wrap:wrap; justify-content:space-between;
    gap:5px; width:100%; text-align:left; padding:5px 0; border:0; }
  .summary strong { font-size:16px; flex:1; }
  .pc-title { display:flex; align-items:center; gap:8px; flex:1 1 135px; }
  .pc-title ha-icon { flex:none; --mdc-icon-size:21px; color:var(--accent); background:var(--selection); padding:8px; border-radius:11px; }
  .pc-title small { font-weight:400; margin:0 0 2px; }
  .pc-title span { font-size:clamp(16px, 4vw, 19px); }
  .machine { margin:8px 0; }
  .machine div { padding:8px 10px; }
  .machine dd { font-variant-numeric:tabular-nums; }
  .machine .history { grid-column:1/-1; background:none; padding:2px 0; }
  .machine .history dd { font-size:14px; }
  .state.transition { color:var(--accent); }
  ha-card > header { margin-bottom:10px; }
  .summary .state { margin-left:auto; }
  .summary .arrow { color:var(--sub); font-size:18px; }
  .gear { border:0; color:var(--accent); padding:0; width:40px; height:40px; font-size:23px; }
  .gear[aria-expanded=true] { color:var(--accent); background:color-mix(in srgb,var(--accent) 12%,transparent); }
  section.compact { margin:0; padding:8px 0; }
  section.compact:first-child { margin-top:14px; }
  .settings { padding:10px 0 0; }
  footer { margin-top:0; }
  @container (max-width:360px) {
    ha-card { padding:12px; }
    h2 { font-size:17px; }
    button.primary { padding:8px 10px; }
    .pc-title { flex-basis:115px; }
    .pc-title span { font-size:16px; }
    dl div { padding:8px; }
    .machine dd { font-size:14px; }
  }
  @media (forced-colors:active) {
    button.primary, .actions button { border:1px solid ButtonText; }
    .live::before { border:1px solid currentColor; }
  }
`;

const modes = ["compact", "individual", "full"];

function pcLabels(hass) {
  const language = hass.language || hass.locale?.language || hass.config?.language || "en";
  return /^es(?:[-_]|$)/i.test(language) ? privatePcLabels.es : privatePcLabels.en;
}

function pcNames(entries, labels) {
  const sessions = entries.filter(v => !v.physical);
  let index = 0;
  const names = entries.map(({ name, physical, grants, own_session }) => {
    if (physical) return [labels.physical, name].filter(Boolean).join(" · ");
    index++;
    if (name) return name;
    if (sessions.length === 1) return grants || own_session ? labels.sessionName : labels.myPc;
    return "PC " + index;
  });
  return names.map((name, i) => names.indexOf(name) === names.lastIndexOf(name) ? name : name + " · " + (i + 1));
}

function addOption(select, value, text) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = text;
  select.append(option);
}

class PrivatePcEditor extends HTMLElement {
  generation = 0;

  setConfig(config) {
    this.config = { ...config };
    this.render();
  }

  set hass(value) {
    if (!value?.user?.id) {
      this.ha = null;
      this.generation++;
      this.shadowRoot?.replaceChildren();
      return;
    }
    const changed = this.ha?.user.id !== value.user.id || this.ha?.connection !== value.connection
      || this.labels !== pcLabels(value);
    this.ha = value;
    this.labels = pcLabels(value);
    const dark = value.themes?.darkMode;
    this.setAttribute("data-theme", typeof dark === "boolean" ? (dark ? "dark" : "light") : "system");
    if (changed) this.render();
  }

  connectedCallback() { this.render(); }
  disconnectedCallback() {
    this.generation++;
    this.shadowRoot?.replaceChildren();
  }

  change(mode, device) {
    const config = { ...this.config, mode };
    if (mode === "individual" && device) config.device = device;
    else delete config.device;
    this.setConfig(config);
    this.dispatchEvent(new CustomEvent("config-changed", {
      detail: { config }, bubbles: true, composed: true,
    }));
  }

  async render() {
    if (!this.isConnected || !this.config || !this.ha) return;
    const generation = ++this.generation;
    const root = this.shadowRoot || this.attachShadow({ mode: "open" });
    root.replaceChildren();
    const style = document.createElement("style");
    style.textContent = privatePcStyles;
    root.append(style);
    const field = text => {
      const label = document.createElement("label");
      label.textContent = text;
      const select = document.createElement("select");
      label.append(select);
      root.append(label);
      return select;
    };
    const mode = field(this.labels.mode);
    for (const key of modes) addOption(mode, key, this.labels[key]);
    mode.value = this.config.mode || "full";
    mode.onchange = () => this.change(mode.value);
    if (mode.value !== "individual") return;
    const pc = field(this.labels.choose);
    pc.disabled = true;
    try {
      const entries = await this.ha.callWS({ type: "umbral_bridge/private", op: "choices" });
      if (generation !== this.generation) return;
      const names = pcNames(entries, this.labels);
      addOption(pc, "", this.config.device ? this.labels.unavailable : this.labels.choose);
      entries.forEach(({ device }, i) => addOption(pc, device, names[i]));
      pc.value = entries.some(entry => entry.device === this.config.device) ? this.config.device : "";
      pc.disabled = !entries.length;
      pc.onchange = () => this.change("individual", pc.value);
    } catch {
      if (generation === this.generation) addOption(pc, "", this.labels.error);
    }
  }
}

class PrivatePcCard extends HTMLElement {
  mode = "full";
  filter = "";
  expanded = new Set();

  static getConfigElement() { return document.createElement("umbral-bridge-editor"); }
  static getStubConfig() { return { mode: "compact" }; }

  setConfig(config) {
    const mode = config.mode ?? "full";
    if (!modes.includes(mode)) throw new Error("Invalid PC card mode");
    const device = mode === "individual" ? config.device || "" : "";
    if (mode === this.mode && device === this.device) return;
    this.mode = mode;
    this.device = device;
    this.filter = "";
    this.reset();
    if (this.ha && this.isConnected) this.refresh();
  }

  set hass(value) {
    if (!value?.user?.id) {
      this.ha = null;
      this.filter = "";
      this.reset();
      return;
    }
    const labels = pcLabels(value);
    if (this.ha?.user.id !== value.user.id) this.filter = "";
    if (this.labels !== labels || this.ha?.connection !== value.connection || this.ha?.user.id !== value.user.id ||
        this.ha?.user.is_admin !== value.user.is_admin) {
      this.labels = labels;
      this.reset();
      this.ha = value;
      if (this.isConnected) this.refresh();
    }
    this.ha = value;
    this.updateBrand();
  }

  updateBrand() {
    const dark = this.ha?.themes?.darkMode;
    const theme = typeof dark === "boolean" ? (dark ? "dark" : "light") : "system";
    if (this.brandHeading && this.brandTheme !== theme) {
      this.setAttribute("data-theme", theme);
      this.brandHeading.setAttribute("data-theme", theme);
      this.brandTheme = theme;
    }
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
    this.pairing = null;
    this.shadowRoot?.replaceChildren();
    this.fields?.clear();
    this.expanded.clear();
    this.selector = null;
    this.content = null;
    this.signature = null;
    this.brandHeading = null;
  }

  call(op, data = {}) {
    return this.ha.callWS({ type: "umbral_bridge/private", op, ...data });
  }

  node(parent, tag, text = "") {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  }

  button(parent, text, action) {
    const button = this.node(parent, "button", text);
    button.type = "button";
    button.onclick = async () => {
      if (button.disabled || button.blocked) return;
      const generation = this.generation;
      button.disabled = true;
      try {
        await action();
        if (generation === this.generation) {
          this.message.textContent = "";
          await this.refresh();
        }
      } catch (error) {
        if (generation === this.generation) this.message.textContent =
          ["command_pending", "media_unavailable"].includes(error?.code) ? this.labels[error.code] : this.labels.error;
      } finally {
        button.disabled = !!button.blocked;
      }
    };
    return button;
  }

  copyField(parent, label, value) {
    const row = this.node(parent, "div");
    row.className = "copy";
    const input = this.node(row, "input");
    input.readOnly = true;
    input.value = value;
    input.setAttribute("aria-label", label);
    input.onclick = () => input.select();
    const copy = this.node(row, "button", this.labels.copy);
    copy.type = "button";
    copy.onclick = async () => {
      const text = input.value;
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        if (text === input.value) copy.textContent = this.labels.copied;
      } catch {
        input.focus();
        input.select();
        copy.textContent = this.labels.manual;
      }
    };
    return { input, copy };
  }

  build() {
    this.view = this.shadowRoot || this.attachShadow({ mode: "open" });
    this.node(this.view, "style", privatePcStyles);
    const card = this.node(this.view, "ha-card");
    const top = this.node(card, "header");
    this.brandHeading = this.node(top, "h2", this.labels.title);
    this.brandTheme = null;
    this.updateBrand();
    const pairing = this.node(card, "div");
    pairing.className = "pairing";
    pairing.hidden = true;
    const codeTitle = this.node(pairing, "strong", this.labels.code);
    const output = this.copyField(pairing, this.labels.code, "");
    const hint = this.node(pairing, "small", this.labels.pairingHint);
    const manual = this.node(pairing, "details");
    this.node(manual, "summary", this.labels.setupManual);
    const raw = this.copyField(manual, this.labels.powerCode, "");
    this.node(manual, "small", this.labels.powerHint);
    const closePairing = () => {
      clearTimeout(this.codeTimer);
      this.pairing = null;
      manual.open = false;
      raw.input.value = "";
      output.input.value = "";
      pairing.hidden = true;
      pair.textContent = this.labels.pair;
      if (administration) administration.hidden = false;
    };
    const startPairing = async physical => {
      const generation = this.generation;
      if (!pairing.hidden) {
        await this.call("cancel_pairing", { code: raw.input.value || output.input.value });
        if (generation === this.generation) closePairing();
        return;
      }
      const { code, pairing_id } = await this.call(physical ? "start_power" : "start");
      if (generation !== this.generation) return;
      if (pairing_id) this.pairing = { id: pairing_id, close: closePairing };
      const setupOrigin = physical && globalThis.location?.protocol === "https:" ? globalThis.location.origin : "";
      codeTitle.textContent = setupOrigin ? this.labels.setupData : physical ? this.labels.powerCode : this.labels.sessionCode;
      output.input.setAttribute("aria-label", codeTitle.textContent);
      hint.textContent = setupOrigin ? this.labels.setupHint : physical ? this.labels.powerHint : this.labels.pairingHint;
      if (administration) {
        administration.open = false;
        administration.hidden = true;
      }
      manual.hidden = !setupOrigin;
      raw.input.value = setupOrigin ? code : "";
      raw.copy.textContent = this.labels.copy;
      output.input.value = setupOrigin ? `HA-POWER-1 ${setupOrigin} ${code}` : code;
      output.copy.textContent = setupOrigin ? this.labels.setupCopy : this.labels.copy;
      pairing.hidden = false;
      pair.textContent = this.labels.cancelPair;
      clearTimeout(this.codeTimer);
      this.codeTimer = setTimeout(closePairing, 120000);
    };
    const pair = this.button(top, this.labels.pair, () => startPairing(false));
    pair.className = "primary";
    const administration = this.ha.user.is_admin ? this.node(card, "details") : null;
    if (administration) {
      this.node(administration, "summary", this.labels.administration);
      this.node(administration, "small", this.labels.powerAdmin);
      this.button(administration, this.labels.pairPower, () => startPairing(true));
      const old = this.node(administration, "div");
      const review = async () => {
        old.replaceChildren();
        const ids = await this.call("orphan_sensors");
        if (!ids.length) this.node(old, "small", this.labels.noneOld);
        for (const entity_id of ids) {
          const row = this.node(old, "div");
          row.className = "actions";
          this.node(row, "code", entity_id);
          this.button(row, this.labels.removeOld, async () => {
            if (!confirm(this.labels.confirmOld + "\n" + entity_id)) return;
            await this.call("remove_orphan", { entity_id });
            await review();
          }).className = "danger";
        }
      };
      this.button(administration, this.labels.findOld, review);
    }
    this.message = this.node(card, "div");
    this.message.className = "note";
    this.message.setAttribute("role", "status");
    if (this.mode === "full") {
      this.selector = this.node(card, "select");
      this.selector.hidden = true;
      this.selector.setAttribute("aria-label", this.labels.choose);
      this.selector.onchange = () => {
        this.filter = this.selector.value;
        this.applyFilter();
      };
    }
    this.content = this.node(card, "div");
    const account = this.node(this.node(card, "footer"), "details");
    this.node(account, "summary", this.labels.user);
    this.copyField(account, this.labels.user, this.ha.user.id);
  }

  applyFilter() {
    for (const [id, item] of this.fields) {
      item.section.hidden = !!this.filter && id !== this.filter;
      if (item.section.hidden && item.settings) {
        item.settings.hidden = true;
        item.gear.setAttribute("aria-expanded", "false");
      }
    }
  }

  updateSessions(item, value) {
    const sessions = value.media_sessions || [];
    const current = sessions.find(s => s.id === value.media_selected);
    if (!item.playerSelect) return current;
    const select = item.playerSelect;
    const options = sessions.map((s, i) => {
      const title = Array.from(s.title || (s.use_window ? value.window : "") || "");
      const shortTitle = title.length > 36 ? title.slice(0, 35).join("") + "…" : title.join("");
      return [s.id, [s.player || "#" + (i + 1), this.labels.mediaStates[s.state],
        shortTitle || this.labels.mediaTypes[s.kind]].filter(Boolean).join(" · ")];
    });
    const signature = JSON.stringify(options);
    if (item.sessionSignature !== signature) {
      const choice = select.value;
      select.replaceChildren();
      addOption(select, "", this.labels.autoSession);
      options.forEach(([id, label], i) => addOption(select, id, (i + 1) + ". " + label));
      select.value = sessions.length > 1 && sessions.some(s => s.id === choice) ? choice : "";
      item.sessionSignature = signature;
    }
    select.parentElement.hidden = !item.toggle || !value.available || !Array.isArray(value.media_sessions);
    select.disabled = sessions.length < 2;
    return sessions.find(s => s.id === select.value) || current;
  }

  updateGroups(item, value) {
    if (!item.groups) return;
    const sessions = value.available ? value.media_sessions || [] : [];
    const eligible = sessions.filter(s => s.group && s.toggle);
    const playing = eligible.filter(s => s.state === "playing");
    const resume = eligible.filter(s => s.state === "paused" && s.resumable);
    item.groups.hidden = !resume.length && sessions.length < 2;
    for (const [key, button] of item.groupButtons) {
      const targets = key === "resume" ? resume : playing.filter(s => key === "all" || key === s.kind);
      button.targets = targets.map(s => s.id);
      // Keep each command in its own slot even when all players are paused.
      button.disabled = button.blocked = !!value.command_pending || item.groups.hidden || !targets.length ||
        (key !== "resume" && sessions.length < 2);
      const partial = key === "all" && sessions.some(s => s.state === "playing" && !(s.group && s.toggle));
      button.textContent = (partial ? this.labels.compatibleOnly : this.labels.groupActions[key]) + " (" + targets.length + ")";
    }
  }

  formatTime(iso) {
    if (!iso || !Number.isFinite(Date.parse(iso))) return "";
    const options = { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit",
      minute: "2-digit", second: "2-digit", timeZone: this.ha.config?.time_zone };
    const language = (this.ha.language || "en").replace("_", "-");
    try { return new Date(iso).toLocaleString(language, options); }
    catch { return new Date(iso).toISOString(); }
  }

  updateTimeline(item, value) {
    const { changed, uptime, request } = item.timeline;
    const time = this.formatTime(value.changed_at);
    changed.parentElement.children[0].textContent = value.available ? this.labels.changed : this.labels.offlineAt;
    changed.parentElement.hidden = !time;
    changed.textContent = time;
    const seconds = value.uptime_seconds;
    const active = value.available && Number.isInteger(seconds) && seconds >= 0;
    uptime.parentElement.hidden = !active;
    const days = Math.floor(seconds / 86400);
    uptime.textContent = active ? (days ? days + " d " : "") + Math.floor(seconds / 3600) % 24
      + " h " + Math.floor(seconds / 60) % 60 + " min" : "";
    const last = this.formatTime(value.requested_at);
    const reason = this.labels.reasons[value.last_request];
    const same = value.disconnect_reason && value.disconnect_reason === value.last_request;
    request.parentElement.hidden = !(last && reason) || !!value.power_request || value.power === "suspending";
    request.parentElement.children[0].textContent = same ? this.labels.requestTime : this.labels.lastRequest;
    request.textContent = last && reason ? (same ? last : reason + " · " + last) : "";
  }

  updatePc(device, value) {
    const { status, controls, address, metrics } = this.fields.get(device);
    const state = value.power && !["unknown", "awake"].includes(value.power) ? value.power : value.activity;
    const transition = value.physical && state === "shutting_down" && this.labels.transition[value.power_request];
    status.textContent = transition || this.labels.activity[state] || (value.available ? this.labels.connected :
      value.physical ? this.labels.activity.offline : this.labels.offline);
    status.className = transition ? "state transition" : value.available ? "state live" : "state";
    if (address) {
      address.hidden = !value.ip;
      address.textContent = value.ip ? this.labels.ip + " · " + value.ip : "";
    }
    const item = this.fields.get(device);
    item.latest = value;
    if (item.timeline) this.updateTimeline(item, value);
    const target = this.updateSessions(item, value);
    this.updateGroups(item, value);
    item.targetId = target?.id;
    item.expectedState = target?.state;
    const primary = value.media_sessions?.find(s => s.id === value.media_selected);
    for (const [key, output] of metrics) {
      const raw = value[key];
      let text = raw;
      if (key === "media" && !raw) text = primary?.title || (primary?.use_window ? value.window : "");
      if (key === "disconnect_reason") {
        output.parentElement.hidden = !raw;
        text = this.labels.reasons[raw];
      }
      if (key === "media_state") text = this.labels.mediaStates[raw];
      if (key === "media_session_count" && raw != null) text = String(raw);
      if (["power", "display"].includes(key)) text = transition || this.labels.states[raw] || this.labels.activity[raw];
      if (value.physical && key === "power") output.parentElement.hidden = !value.available;
      if (key.startsWith("media_")) output.parentElement.hidden = raw == null;
      if (key === "media_type") text = this.labels.mediaTypes[raw];
      if (typeof raw === "boolean") text = raw ? this.labels.yes : this.labels.no;
      if (key.startsWith("rule_")) output.parentElement.hidden = typeof raw !== "boolean";
      if (output.textContent !== (text || this.labels.missing)) output.textContent = text || this.labels.missing;
    }
    controls.hidden = !value.available || !controls.children.length;
    const { toggle, feedback } = this.fields.get(device);
    if (toggle) {
      toggle.textContent = target ? (target.state === "playing" ? this.labels.pauseMedia : this.labels.resumeMedia) : this.labels.play_pause;
      const unavailable = (target?.toggle ?? value.can_toggle) === false;
      const reason = value.command_pending ? "command_pending" :
        unavailable ? (target ? "session_unavailable" : "media_unavailable") : "";
      toggle.disabled = toggle.blocked = !!reason;
      feedback.hidden = !reason || !value.available ||
        (reason === "media_unavailable" && value.media_state === "stopped");
      feedback.textContent = reason ? this.labels[reason] : "";
    }
  }

  async refresh() {
    if (!this.ha || !this.isConnected || document.hidden || this.busy) return;
    const generation = this.generation;
    this.busy = true;
    if (!this.content) this.build();
    try {
      const pairing = this.pairing;
      const listing = await this.call("list", pairing ? { pairing_id: pairing.id } : {});
      if (generation !== this.generation) return;
      if (pairing && this.pairing === pairing && listing.pairing_pending === false) pairing.close();
      const ids = Array.isArray(listing) ? listing : listing.devices;
      const selected = this.mode === "individual" ? ids.filter(id => id === this.device) : ids;
      const rows = await Promise.all(selected.map(async device => [device, await this.call("read", { device })]));
      if (generation !== this.generation) return;
      clearTimeout(this.expiry);
      this.expiry = setTimeout(() => this.reset(), 5500);
      const signature = JSON.stringify(rows.map(([id, v]) => [id, v.physical, v.rights, v.grants, v.shared, v.name, v.automation, v.rule_names]));
      if (this.signature !== signature) {
        this.content.replaceChildren();
        this.fields = new Map();
        const names = pcNames(rows.map(([, value]) => value), this.labels);
        if (!rows.length) this.node(this.content, "p", this.mode !== "individual" ? this.labels.empty
          : this.device ? this.labels.unavailable : this.labels.choose);
        if (this.selector) {
          this.selector.replaceChildren();
          addOption(this.selector, "", this.labels.all);
          rows.forEach(([id], i) => addOption(this.selector, id, names[i]));
          if (!ids.includes(this.filter)) this.filter = "";
          this.selector.value = this.filter;
          this.selector.hidden = !rows.length;
        }
        rows.forEach(([device, value], i) => this.addPc(device, value, names[i]));
        this.applyFilter();
        this.signature = signature;
      }
      for (const [device, value] of rows) this.updatePc(device, value);
    } catch {
      if (generation === this.generation) this.reset();
    } finally {
      if (generation === this.generation) this.busy = false;
    }
  }

  label(key, names, permission = false) {
    if (key.startsWith("rule_")) {
      const name = names?.[key];
      const number = (permission ? this.labels.result : this.labels.rule) + " " + key.slice(5);
      return name ? (permission ? number + " · " + name : name) : number;
    }
    return this.labels.field[key] || this.labels[key] || key;
  }

  permissions(parent, rights, names, selected = []) {
    const boxes = [];
    const groups = { data: [], rules: [], commands: [] };
    for (const right of rights) {
      const group = right.startsWith("rule_") ? "rules" : ["play_pause", "lock"].includes(right) ? "commands" : "data";
      groups[group].push(right);
    }
    for (const [group, keys] of Object.entries(groups)) {
      if (!keys.length) continue;
      this.node(parent, "div", this.labels[group]).className = "group";
      if (group === "rules") this.node(parent, "small", this.labels.rulesHint);
      const options = this.node(parent, "div");
      options.className = "options";
      for (const right of keys) {
        const label = this.node(options, "label", this.label(right, names, true));
        label.className = "option";
        const box = this.node(label, "input");
        box.type = "checkbox";
        box.value = right;
        box.checked = selected.includes(right);
        boxes.push(box);
      }
    }
    return () => boxes.filter(box => box.checked).map(box => box.value);
  }

  addPc(device, value, title) {
    const section = this.node(this.content, "section");
    const compact = this.mode === "compact";
    if (compact) section.className = "compact";
    const header = this.node(section, "header");
    header.className = "pc-head";
    const summary = this.node(header, compact ? "button" : "div");
    summary.className = "summary";
    const heading = this.node(summary, compact ? "strong" : "h3");
    heading.className = "pc-title";
    const icon = this.node(heading, "ha-icon");
    icon.setAttribute("icon", value.physical ? "mdi:desktop-tower" : "mdi:account-circle-outline");
    icon.setAttribute("aria-hidden", "true");
    const caption = this.node(heading, "span");
    const alias = value.physical && value.name && title.startsWith(this.labels.physical + " · ");
    if (alias) this.node(caption, "small", this.labels.physical);
    this.node(caption, "span", alias ? title.slice(this.labels.physical.length + 3) : title);
    const status = this.node(summary, "span");
    const body = this.node(section, "div");
    if (compact) {
      summary.type = "button";
      const arrow = this.node(summary, "span");
      arrow.className = "arrow";
      const show = open => {
        body.hidden = !open;
        summary.setAttribute("aria-expanded", String(open));
        arrow.textContent = open ? "▾" : "▸";
        if (open) this.expanded.add(device);
        else this.expanded.delete(device);
      };
      show(this.expanded.has(device));
      summary.onclick = () => show(body.hidden);
    }
    const address = !value.physical && (value.grants || value.rights.includes("ip")) ? this.node(body, "small") : null;
    const grid = document.createElement("dl");
    const metrics = new Map();
    for (const key of ["power", "display", "disconnect_reason", "media_playing", "media_type", "media_counts_as_activity", "media_state", "media_player", "media_session_count", "window", "media", "rule_1", "rule_2", "rule_3", "rule_4"]) {
      if (!value.rights.includes(key)) continue;
      const entry = this.node(grid, "div");
      if (value.physical ? !value.grants : ["window", "media", "disconnect_reason"].includes(key)) entry.className = "wide";
      this.node(entry, "dt", this.label(key, value.rule_names));
      metrics.set(key, this.node(entry, "dd"));
    }
    const chooser = this.node(body, "label", this.labels.sessionSelect);
    chooser.className = "media-chooser";
    chooser.hidden = true;
    const playerSelect = this.node(chooser, "select");
    const controls = this.node(body, "div");
    controls.className = "actions";
    const item = { status, controls, address, metrics, title, section, body, summary, playerSelect };
    if (value.physical) {
      grid.className = "machine";
      if (value.grants) {
        const metric = (label, style = "") => {
          const entry = this.node(grid, "div");
          entry.className = style;
          this.node(entry, "dt", label);
          return this.node(entry, "dd");
        };
        item.timeline = { changed: metric(this.labels.changed), uptime: metric(this.labels.uptime, "wide"),
          request: metric(this.labels.lastRequest, "history") };
        item.timeline.uptime.parentElement.title = this.labels.uptimeHint;
      }
    }
    playerSelect.onchange = () => this.updatePc(device, item.latest);
    this.fields.set(device, item);
    for (const [action, text] of [["play_pause", this.labels.play_pause], ["lock", this.labels.lock]]) {
      if (!value.rights.includes(action)) continue;
      const button = this.button(controls, text, () => {
        if (action === "lock" && !confirm(this.labels.confirmLock + "\n" + title)) return;
        const request = { device, action };
        if (action === "play_pause" && item.targetId) {
          // Pin an automatic choice so the next click resumes the same player.
          if (item.latest.media_sessions?.length > 1) item.playerSelect.value = item.targetId;
          request.session_id = item.targetId;
          request.expected_state = item.expectedState;
        }
        return this.call("request", request);
      });
      if (action === "play_pause") {
        item.groups = this.node(body, "div");
        item.groups.className = "media-groups";
        item.groups.hidden = true;
        const actions = this.node(item.groups, "div");
        actions.className = controls.className;
        item.groupButtons = new Map();
        for (const key of ["all", "resume", "video", "music"]) {
          const label = this.labels.groupActions[key];
          const group = this.button(actions, label, () => {
            if (!group.targets?.length || group.blocked || item.groups.hidden) return;
            return this.call("request", { device, action, session_ids: group.targets,
              expected_state: key === "resume" ? "paused" : "playing" });
          });
          item.groupButtons.set(key, group);
        }
        this.node(item.groups, "small", this.labels.groupHint);
        item.toggle = button;
        item.feedback = this.node(body, "small");
        item.feedback.setAttribute("role", "status");
      }
    }
    // Place variable-length media titles and metrics below the controls.
    body.append(grid);
    if (!value.grants) return;
    const gear = this.node(header, "button", "⚙︎");
    gear.type = "button";
    gear.className = "gear";
    gear.title = this.labels.settings + " · " + title;
    gear.setAttribute("aria-label", gear.title);
    gear.setAttribute("aria-expanded", "false");
    const settings = this.node(section, "div");
    settings.className = "settings";
    settings.hidden = true;
    item.gear = gear;
    item.settings = settings;
    gear.onclick = () => {
      settings.hidden = !settings.hidden;
      gear.setAttribute("aria-expanded", String(!settings.hidden));
    };
    const rename = this.node(settings, "details");
    this.node(rename, "summary", this.labels.rename);
    const name = this.node(this.node(rename, "label", value.physical ? this.labels.machineName : this.labels.name), "input");
    name.maxLength = 64;
    name.autocomplete = "off";
    name.value = value.name || "";
    this.button(rename, this.labels.save, () => this.call("rename", { device, name: name.value.trim() }));
    if (Array.isArray(value.automation)) {
      const options = this.node(settings, "details");
      this.node(options, "summary", this.labels.automation);
      this.node(options, "small", value.physical ? this.labels.machineInfo : this.labels.infoHint);
      const chosen = this.permissions(options, value.rights, value.rule_names, value.automation);
      this.button(options, this.labels.apply, () => {
        const rights = chosen();
        const added = rights.filter(key => !value.automation.includes(key));
        const warning = value.physical ? this.labels.machineExpose : this.labels.expose;
        if (added.length && !confirm(title + "\n" + added.map(key => this.label(key, value.rule_names, true)).join(", ") + "\n" + warning)) return;
        return this.call("automation", { device, rights });
      });
    } else if (typeof value.shared === "boolean") {
      this.button(settings, value.shared ? this.labels.unpublish : this.labels.publish, () => {
        if (value.shared || confirm(this.labels.warning)) {
          return this.call("sharing", { device, shared: !value.shared });
        }
      });
    }
    this.addGrants(settings, device, value, title);
    const connection = this.node(settings, "details");
    this.node(connection, "summary", this.labels.more);
    this.node(connection, "small", this.labels.deviceId);
    this.copyField(connection, this.labels.deviceId, device);
    this.button(connection, this.labels.unpair, () => {
      if (confirm(this.labels.confirmUnpair + "\n" + title)) return this.call("forget", { device });
    }).className = "danger";
  }

  addGrants(settings, device, value, title) {
    const details = this.node(settings, "details");
    this.node(details, "summary", value.physical ? this.labels.powerAccess : this.labels.manage);
    this.node(details, "small", value.physical ? this.labels.powerAccessHint : this.labels.accessHint);
    for (const [recipient, rights] of Object.entries(value.grants)) {
      const row = this.node(details, "div", recipient + " · " + rights.map(right => this.label(right, value.rule_names, true)).join(", "));
      this.button(row, value.physical ? this.labels.powerRevoke : this.labels.revoke,
        () => this.call("grant", { device, recipient, rights: [] }));
    }
    const input = this.node(details, "input");
    input.placeholder = this.labels.recipient;
    input.setAttribute("aria-label", this.labels.recipient);
    const chosen = value.physical ? () => value.rights : this.permissions(details, value.rights, value.rule_names);
    this.button(details, value.physical ? this.labels.powerGrant : this.labels.replace, () => {
      const rights = chosen();
      const recipient = input.value.trim();
      if (rights.length && !confirm([title, recipient, rights.map(key => this.label(key, value.rule_names, true)).join(", "),
          value.physical ? this.labels.powerConfirm : this.labels.confirmGrant].join("\n"))) return;
      return this.call("grant", { device, recipient, rights });
    });
  }
}

function pickerLabels() {
  const locale = document.querySelector?.("home-assistant")?.hass?.language || document.documentElement?.lang || globalThis.navigator?.language || "en";
  return /^es(?:[-_]|$)/i.test(locale) ? privatePcLabels.es : privatePcLabels.en;
}

if (!customElements.get("umbral-bridge-editor")) customElements.define("umbral-bridge-editor", PrivatePcEditor);

if (!customElements.get("umbral-bridge-card")) {
  customElements.define("umbral-bridge-card", PrivatePcCard);
  globalThis.customCards ??= [];
  globalThis.customCards.push({
    type: "umbral-bridge-card",
    get name() { return "UmbralBridge · " + pickerLabels().title; },
    get description() { return pickerLabels().description; },
    preview: false,
  });
}
