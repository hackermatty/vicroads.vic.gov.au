const STORAGE_KEY = "licencepass.v1";
const SESSION_KEY = "licencepass.session";
const ACCOUNTS_KEY = "licencepass.accounts";
const REMEMBER_KEY = "licencepass.remember";

const TYPES = {
  learner: { banner: "LEARNER PERMIT", badge: "L", badgeClass: "learner", proficiency: "Learner" },
  probationary: { banner: "PROBATIONARY DRIVER LICENCE", badge: "P", badgeClass: "", proficiency: "P1 Probationary" },
  full: { banner: "DRIVER LICENCE", badge: "", badgeClass: "", proficiency: "Open" },
};

const DEMO = {
  name: "Jane Citizen",
  dob: "1998-04-12",
  number: "01234567",
  type: "full",
  klass: "Car",
  issue: "2026-01-03",
  conditions: "",
  expiry: "2028-04-12",
  address: "12 Example St, Melbourne VIC 3000",
  photo: "",
};

let state = load();
let pinAttempts = 0;
let pinMode = "verify";
let pinFirst = "";
let pinEntry = "";

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEMO, ...JSON.parse(raw) };
  } catch (e) { /* corrupted storage falls back to demo */ }
  return { ...DEMO };
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    alert("Could not save: storage is full or unavailable.");
  }
}

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    return false;
  }
  return true;
}

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const $ = (id) => document.getElementById(id);

function currentUser() {
  try {
    return sessionStorage.getItem(SESSION_KEY) || "";
  } catch (e) {
    return "";
  }
}

function accounts() {
  return readJSON(ACCOUNTS_KEY, {});
}

function pinKey(email) {
  return "licencepass.pin." + email.toLowerCase();
}

async function getPinHash(email) {
  return readJSON(pinKey(email), "");
}

async function setPinHash(email, hash) {
  return writeJSON(pinKey(email), hash);
}

function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso + "T00:00:00");
  return isNaN(d) ? "—" : d.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
}

function daysUntil(iso) {
  if (!iso) return null;
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d)) return null;
  return Math.ceil((d - new Date()) / 86400000);
}

function ageInYears(iso) {
  if (!iso) return null;
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d)) return null;
  return Math.floor((new Date() - d) / (365.25 * 86400000));
}

function plusYears(iso, years) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d)) return "";
  d.setFullYear(d.getFullYear() + years);
  return d.toISOString().slice(0, 10);
}

function cardNumber() {
  const prefix = state.type === "probationary" ? "P" : state.type === "learner" ? "L" : "";
  return prefix + (state.number || "");
}

function setPhoto(img, fallbackText) {
  if (state.photo) {
    img.src = state.photo;
    img.style.visibility = "visible";
  } else {
    img.removeAttribute("src");
    img.style.visibility = "hidden";
  }
  img.alt = fallbackText;
}

function setCheck(dotId, valId, ok, okText, badText) {
  const dot = $(dotId);
  const val = $(valId);
  if (!dot || !val) return;
  dot.classList.toggle("bad", !ok);
  val.textContent = ok ? okText : badText;
}

function setBadge(id, text) {
  const el = $(id);
  if (!el) return;
  const t = TYPES[state.type] || TYPES.full;
  if (t.badge) {
    el.hidden = false;
    el.textContent = t.badge;
    el.className = "type-badge " + t.badgeClass;
  } else {
    el.hidden = true;
  }
}

function buildBarcode(seed) {
  let h = 5381;
  for (let i = 0; i < seed.length; i++) h = (Math.imul(h, 33) ^ seed.charCodeAt(i)) >>> 0;
  const rand = () => {
    h ^= h << 13; h >>>= 0;
    h ^= h >>> 17;
    h ^= h << 5; h >>>= 0;
    return h / 4294967296;
  };
  const host = $("vd-barcode");
  host.innerHTML = "";
  const frag = document.createDocumentFragment();
  for (let i = 0; i < 40; i++) {
    const bar = document.createElement("i");
    bar.style.flexGrow = (1 + Math.floor(rand() * 3)).toFixed(0);
    if (i % 2 === 1) bar.style.visibility = "hidden";
    frag.appendChild(bar);
  }
  host.appendChild(frag);
}

function render() {
  const t = TYPES[state.type] || TYPES.full;
  const expired = (daysUntil(state.expiry) ?? 1) < 0;
  const age = ageInYears(state.dob);
  const adult = age !== null && age >= 18;
  const num = cardNumber();

  $("header-status").textContent = expired ? "Expired" : "Verified";
  $("header-status").style.color = expired ? "#b91c1c" : "";
  $("header-status").style.background = expired ? "#fdeaea" : "";

  document.querySelectorAll(".licence-card").forEach((c) => c.setAttribute("data-type", state.type));

  $("dash-type").textContent = t.banner;
  $("dash-name").textContent = state.name || "—";
  $("dash-number").textContent = "Permit No. " + (state.number || "—");
  $("dash-expiry").textContent = "Valid until " + fmtDate(state.expiry);
  const days = daysUntil(state.expiry);
  $("dash-days").textContent = days === null ? "—" : (days >= 0 ? days : "Expired");
  setCheck("dash-status-dot", "dash-status", !expired, "Active", "Expired");
  setCheck("dash-age-dot", "dash-age", adult, "18+ Verified", "Under 18");

  const notice = $("dash-notice");
  if (days !== null && days >= 0 && days <= 60) {
    notice.hidden = false;
    notice.textContent = "⚠ Your licence expires in " + days + " day" + (days === 1 ? "" : "s") + " (" + fmtDate(state.expiry) + "). Renew before it expires.";
  } else if (expired) {
    notice.hidden = false;
    notice.textContent = "⚠ Your licence expired on " + fmtDate(state.expiry) + ". Update your details in Profile.";
  } else {
    notice.hidden = true;
  }

  $("dash-greeting").textContent = "Welcome back, " + (state.name.split(" ")[0] || "there");

  $("card-banner-text").textContent = t.banner;
  $("tl-number").textContent = state.number || "—";
  $("tl-expiry").textContent = fmtDate(state.expiry);
  $("tl-klass").textContent = state.klass || "—";
  setBadge("tl-badge", t.badge);
  $("tl-dob").textContent = fmtDate(state.dob);
  $("tl-address").textContent = state.address || "—";
  $("ti-name").textContent = (state.name || "—").toUpperCase();
  $("ti-dob").textContent = fmtDate(state.dob);
  $("ti-address").textContent = state.address || "—";
  $("ti-cardnum").textContent = num;
  setCheck("ta-age-dot", "ta-age", adult, "18+ Verified", "Under 18");
  $("ta-dob").textContent = fmtDate(state.dob);
  $("ta-years").textContent = age === null ? "—" : age + " years";

  setCheck("vd-status-dot", "vd-status", !expired, "Current", "Expired");
  setBadge("vd-badge", t.badge);
  $("vd-proficiency").textContent = t.proficiency;
  $("vd-issue").textContent = fmtDate(state.issue);
  const p1end = plusYears(state.issue, 1);
  $("vd-p1-row").hidden = !(state.type === "probationary" && p1end);
  $("vd-p1end").textContent = fmtDate(p1end);
  $("vd-expiry").textContent = fmtDate(state.expiry);
  $("vd-conditions").textContent = state.conditions ? "C " + state.conditions : "None";
  $("vd-cardnum").textContent = num;
  buildBarcode(num);

  const f = $("profile-form");
  f.elements["f-name"].value = state.name;
  f.elements["f-dob"].value = state.dob;
  f.elements["f-number"].value = state.number;
  f.elements["f-type"].value = state.type;
  f.elements["f-class"].value = state.klass;
  f.elements["f-issue"].value = state.issue || "";
  f.elements["f-conditions"].value = state.conditions;
  f.elements["f-expiry"].value = state.expiry;
  f.elements["f-address"].value = state.address;

  setPhoto($("card-photo"), state.name + " licence photo");
  setPhoto($("profile-photo"), state.name + " profile photo");
}

function buildQr(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const rand = () => {
    h ^= h << 13; h >>>= 0;
    h ^= h >>> 17;
    h ^= h << 5; h >>>= 0;
    return h / 4294967296;
  };
  const size = 21;
  const grid = new Array(size * size).fill(false);
  const finder = (ox, oy) => {
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        const edge = x === 0 || x === 6 || y === 0 || y === 6;
        const core = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        grid[(oy + y) * size + (ox + x)] = edge || core;
      }
    }
  };
  finder(0, 0);
  finder(14, 0);
  finder(0, 14);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inFinder = (x < 8 && y < 8) || (x >= 13 && y < 8) || (x < 8 && y >= 13);
      if (!inFinder) grid[y * size + x] = rand() < 0.45;
    }
  }
  const host = $("qr-code");
  host.innerHTML = "";
  const frag = document.createDocumentFragment();
  grid.forEach((on) => {
    const cell = document.createElement("i");
    if (!on) cell.style.visibility = "hidden";
    frag.appendChild(cell);
  });
  host.appendChild(frag);
}

const APP_PAGES = ["dashboard", "details", "licence", "profile"];
const AUTH_PAGES = ["login", "register", "forgot", "reset", "pin"];

function showPage(name) {
  [...APP_PAGES, ...AUTH_PAGES].forEach((p) => {
    const el = $("page-" + p);
    if (el) el.hidden = p !== name;
  });
  $("tabbar").hidden = AUTH_PAGES.includes(name);
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.page === name));
  if (name === "licence") {
    hideQr();
    selectTab("licence");
  }
  if (name === "pin") resetPinEntry();
  if (name === "login") {
    $("login-error").hidden = true;
    $("login-success").hidden = true;
    $("l-email").value = readJSON(REMEMBER_KEY, "");
  }
  window.scrollTo(0, 0);
}

function setError(id, message) {
  const el = $(id);
  el.textContent = message;
  el.hidden = false;
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function afterLogin(email) {
  try {
    sessionStorage.setItem(SESSION_KEY, email);
  } catch (e) { /* session-only sign-in is best effort */ }
  const hash = await getPinHash(email);
  pinMode = hash ? "verify" : "setup";
  showPage("pin");
}

function resetPinEntry() {
  pinAttempts = 0;
  pinFirst = "";
  pinEntry = "";
  $("pin-error").hidden = true;
  $("pin-sub").textContent = pinMode === "setup"
    ? "Choose a 4-digit PIN to secure your licence"
    : "Enter your PIN to continue";
  updateDots();
}

function updateDots() {
  document.querySelectorAll("#pin-dots .pin-dot").forEach((d, i) => {
    d.classList.toggle("filled", i < pinEntry.length);
  });
}

async function handlePinComplete() {
  const pin = pinEntry;
  const email = currentUser();

  if (pinMode === "setup") {
    if (!pinFirst) {
      pinFirst = pin;
      pinEntry = "";
      updateDots();
      $("pin-sub").textContent = "Confirm your PIN";
      return;
    }
    if (pin !== pinFirst) {
      pinFirst = "";
      setError("pin-error", "PINs do not match. Start again.");
      resetPinEntry();
      $("pin-sub").textContent = "Confirm your PIN";
      return;
    }
    await setPinHash(email, await sha256(pin));
    pinFirst = "";
    showPage("dashboard");
    return;
  }

  const hash = await getPinHash(email);
  if (hash !== (await sha256(pin))) {
    pinAttempts += 1;
    pinEntry = "";
    updateDots();
    if (pinAttempts >= 3) {
      setError("pin-error", "Too many incorrect attempts. Sign in again.");
      setTimeout(signOut, 1200);
      return;
    }
    setError("pin-error", "Incorrect PIN. " + (3 - pinAttempts) + " attempt" + (3 - pinAttempts === 1 ? "" : "s") + " left.");
    return;
  }
  showPage("dashboard");
}

async function signOut() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch (e) { /* nothing to clear */ }
  pinMode = "verify";
  pinFirst = "";
  showPage("login");
}

function hideQr() {
  $("qr-result").hidden = true;
  $("btn-reveal-qr").textContent = "Reveal QR code";
}

function selectTab(name) {
  document.querySelectorAll("#card-tabs .tab-pill").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === name);
  });
  ["licence", "identity", "age"].forEach((p) => {
    $("tab-" + p).hidden = p !== name;
  });
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => showPage(tab.dataset.page));
});
document.querySelectorAll("[data-goto]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.goto;
    if (target === "forgot") {
      $("forgot-email").value = $("l-email").value.trim();
      showPage("forgot");
    } else {
      showPage(target);
    }
  });
});

document.querySelectorAll("#card-tabs .tab-pill").forEach((pill) => {
  pill.addEventListener("click", () => selectTab(pill.dataset.tab));
});

$("btn-reveal-qr").addEventListener("click", () => {
  if ($("qr-result").hidden) {
    buildQr((state.number || "0000") + "|" + state.name);
    $("qr-status").textContent = "Sharing enabled";
    $("qr-result").hidden = false;
    $("btn-reveal-qr").textContent = "Hide QR code";
  } else {
    hideQr();
  }
});

$("btn-eye").addEventListener("click", () => {
  const val = $("vd-cardnum");
  val.textContent = val.textContent.includes("•") ? cardNumber() : "•".repeat(Math.min(8, cardNumber().length || 8));
});

$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("l-email").value.trim().toLowerCase();
  const password = $("l-password").value;
  $("login-error").hidden = true;
  $("login-success").hidden = true;

  if (!validEmail(email)) {
    setError("login-error", "Enter a valid email address.");
    return;
  }
  if (password.length < 4) {
    setError("login-error", "Password must be at least 4 characters.");
    return;
  }
  const acct = accounts()[email];
  if (!acct || acct.pass !== (await sha256(password))) {
    setError("login-error", "No account found for that email, or the password is incorrect. Register first.");
    return;
  }
  if ($("l-remember").checked) {
    writeJSON(REMEMBER_KEY, email);
  } else {
    writeJSON(REMEMBER_KEY, "");
  }
  state = { ...DEMO, ...(acct.licence || {}) };
  save();
  render();
  await afterLogin(email);
});

$("register-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const name = f.elements["r-name"].value.trim();
  const email = f.elements["r-email"].value.trim().toLowerCase();
  const password = f.elements["r-password"].value;
  const confirm = f.elements["r-confirm"].value;

  if (!name) return setError("register-error", "Enter your full name.");
  if (!validEmail(email)) return setError("register-error", "Enter a valid email address.");
  if (password.length < 4) return setError("register-error", "Password must be at least 4 characters.");
  if (password !== confirm) return setError("register-error", "Passwords do not match.");
  if (accounts()[email]) return setError("register-error", "An account with that email already exists.");

  const all = accounts();
  all[email] = { name, pass: await sha256(password) };
  if (!writeJSON(ACCOUNTS_KEY, all)) {
    setError("register-error", "Could not save the account (storage unavailable).");
    return;
  }
  f.reset();
  showPage("login");
  $("l-email").value = email;
  $("login-success").textContent = "Account created ✓. Sign in to continue.";
  $("login-success").hidden = false;
});

$("forgot-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const email = $("forgot-email").value.trim().toLowerCase();
  if (!validEmail(email)) {
    setError("forgot-error", "Enter a valid email address.");
    return;
  }
  $("reset-error").hidden = true;
  $("reset-email").value = email;
  showPage("reset");
});

$("reset-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const email = f.elements["reset-email"].value.trim().toLowerCase();
  const password = f.elements["reset-password"].value;
  const confirm = f.elements["reset-confirm"].value;

  if (!validEmail(email)) return setError("reset-error", "Enter a valid email address.");
  if (password.length < 4) return setError("reset-error", "Password must be at least 4 characters.");
  if (password !== confirm) return setError("reset-error", "Passwords do not match.");

  const all = accounts();
  if (all[email]) {
    all[email].pass = await sha256(password);
  } else {
    all[email] = { name: email.split("@")[0], pass: await sha256(password) };
  }
  if (!writeJSON(ACCOUNTS_KEY, all)) {
    setError("reset-error", "Could not save the new password (storage unavailable).");
    return;
  }
  await setPinHash(email, "");
  f.reset();
  showPage("login");
  $("l-email").value = email;
  $("login-success").textContent = "Password reset ✓. Sign in with your new password.";
  $("login-success").hidden = false;
});

document.querySelectorAll("#pin-pad button").forEach((btn) => {
  btn.addEventListener("click", () => {
    const key = btn.dataset.key;
    if (key === "del") {
      pinEntry = pinEntry.slice(0, -1);
    } else if (key && pinEntry.length < 4) {
      pinEntry += key;
    }
    updateDots();
    if (pinEntry.length === 4) handlePinComplete();
  });
});

$("btn-pin-different").addEventListener("click", signOut);

$("profile-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  state = {
    ...state,
    name: f.elements["f-name"].value.trim(),
    dob: f.elements["f-dob"].value,
    number: f.elements["f-number"].value.trim(),
    type: f.elements["f-type"].value,
    klass: f.elements["f-class"].value.trim(),
    issue: f.elements["f-issue"].value,
    conditions: f.elements["f-conditions"].value.trim(),
    expiry: f.elements["f-expiry"].value,
    address: f.elements["f-address"].value.trim(),
  };
  save();
  const email = currentUser();
  if (email && accounts()[email]) {
    const all = accounts();
    all[email].licence = state;
    writeJSON(ACCOUNTS_KEY, all);
  }
  render();
  const note = $("save-note");
  note.hidden = false;
  setTimeout(() => (note.hidden = true), 2000);
});

$("btn-cancel").addEventListener("click", render);

$("photo-input").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    alert("Please choose an image file.");
    e.target.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    state.photo = reader.result;
    save();
    render();
  };
  reader.readAsDataURL(file);
  e.target.value = "";
});

$("btn-remove-photo").addEventListener("click", () => {
  state.photo = "";
  save();
  render();
});

$("btn-toggle-demo").addEventListener("click", () => {
  if (!confirm("Reset all details and photo to the demo licence?")) return;
  state = { ...DEMO };
  save();
  render();
});

$("btn-signout").addEventListener("click", signOut);

render();
if (currentUser()) {
  const email = currentUser();
  const acct = accounts()[email];
  if (acct) {
    state = { ...DEMO, ...(acct.licence || {}) };
    save();
    render();
    afterLogin(email);
  } else {
    signOut();
  }
} else {
  showPage("login");
}
