const STORAGE_KEY = "licencepass.v1";
const SESSION_KEY = "licencepass.session";
const ACCOUNTS_KEY = "licencepass.accounts";
const REMEMBER_KEY = "licencepass.remember";

const TYPES = {
  learner: { label: "Learner permit", banner: "LEARNER PERMIT" },
  probationary: { label: "Probationary licence", banner: "PROBATIONARY" },
  full: { label: "Driver licence", banner: "DRIVER LICENCE" },
};

const DEMO = {
  name: "Jane Citizen",
  dob: "1998-04-12",
  number: "01234567",
  type: "full",
  klass: "C (Car)",
  conditions: "",
  expiry: "2028-04-12",
  address: "12 Example St, Melbourne VIC 3000",
  photo: "",
};

let state = load();
let pinAttempts = 0;
let pinMode = "verify";
let pinFirst = "";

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

function render() {
  const t = TYPES[state.type] || TYPES.full;

  ["dash", "card"].forEach((p) => {
    setPhoto($(p + "-photo"), state.name + " licence photo");
    $(p + "-name").textContent = state.name || "—";
  });
  $("dash-type").textContent = t.label;
  $("dash-number").textContent = "Licence No. " + (state.number || "—");
  $("dash-expiry").textContent = "Valid until " + fmtDate(state.expiry);
  $("dash-class").textContent = state.klass || "—";
  $("dash-conditions").textContent = state.conditions || "None";

  $("card-banner-text").textContent = t.banner;
  $("card-type").textContent = "Victoria — " + t.label;
  $("card-number").textContent = "Licence No. " + (state.number || "—");
  $("card-class").textContent = "Class " + (state.klass || "—");
  $("card-dob").textContent = fmtDate(state.dob);
  $("card-expiry").textContent = fmtDate(state.expiry);
  $("card-address").textContent = state.address || "—";
  $("card-conditions").textContent = state.conditions || "None";
  $("card-serial").textContent = "Serial " + String(state.number || "00000000").padEnd(8, "0").slice(0, 4) + "-" + String(state.number || "00000000").padEnd(8, "0").slice(4, 8);

  const days = daysUntil(state.expiry);
  $("dash-days").textContent = days === null ? "—" : (days >= 0 ? days : "Expired");
  $("dash-status").textContent = days !== null && days < 0 ? "Expired" : "Active";
  $("header-status").textContent = days !== null && days < 0 ? "Expired" : "Verified";

  const notice = $("dash-notice");
  if (days !== null && days >= 0 && days <= 60) {
    notice.hidden = false;
    notice.textContent = "⚠ Your licence expires in " + days + " day" + (days === 1 ? "" : "s") + " (" + fmtDate(state.expiry) + "). Renew before it expires.";
  } else if (days !== null && days < 0) {
    notice.hidden = false;
    notice.textContent = "⚠ Your licence expired on " + fmtDate(state.expiry) + ". Update your details in Profile.";
  } else {
    notice.hidden = true;
  }

  $("dash-greeting").textContent = "Welcome back, " + (state.name.split(" ")[0] || "there");

  document.querySelectorAll(".licence-card").forEach((c) => c.setAttribute("data-type", state.type));

  const f = $("profile-form");
  f.elements["f-name"].value = state.name;
  f.elements["f-dob"].value = state.dob;
  f.elements["f-number"].value = state.number;
  f.elements["f-type"].value = state.type;
  f.elements["f-class"].value = state.klass;
  f.elements["f-conditions"].value = state.conditions;
  f.elements["f-expiry"].value = state.expiry;
  f.elements["f-address"].value = state.address;

  setPhoto($("profile-photo"), state.name + " profile photo");
}

let verifyTimer = null;
function rotateVerify() {
  const code = Array.from({ length: 8 }, () => Math.floor(Math.random() * 10)).join("");
  $("card-verify").textContent = code.slice(0, 4) + " " + code.slice(4);
}
function startVerify() {
  rotateVerify();
  clearInterval(verifyTimer);
  verifyTimer = setInterval(rotateVerify, 30000);
}

const APP_PAGES = ["dashboard", "licence", "profile"];
const AUTH_PAGES = ["login", "register", "forgot", "reset", "pin"];

function showPage(name) {
  const all = [...APP_PAGES, ...AUTH_PAGES];
  all.forEach((p) => {
    const el = $("page-" + p);
    if (el) el.hidden = p !== name;
  });
  $("tabbar").hidden = AUTH_PAGES.includes(name);
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.page === name));
  if (name === "licence") startVerify();
  if (name === "login") {
    $("login-error").hidden = true;
    $("login-success").hidden = true;
    const remembered = readJSON(REMEMBER_KEY, "");
    $("l-email").value = remembered;
  }
  if (name === "pin") {
    pinAttempts = 0;
    $("pin-error").hidden = true;
    refreshPinBoxes();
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

async function enterApp() {
  showPage("dashboard");
}

async function afterLogin(email) {
  try {
    sessionStorage.setItem(SESSION_KEY, email);
  } catch (e) { /* session-only sign-in is best effort */ }
  const hash = await getPinHash(email);
  pinMode = hash ? "verify" : "setup";
  updatePinTitle();
  showPage("pin");
}

function updatePinTitle() {
  $("pin-title").textContent = pinMode === "setup" ? "Create your PIN" : "Enter your PIN";
  $("pin-sub").textContent = pinMode === "setup"
    ? "Choose a 4-digit PIN to secure your licence. You will be asked for it each time you sign in."
    : "Enter the 4-digit PIN you created for this account.";
  $("pin-error").hidden = true;
}

function pinBoxes() {
  return Array.from(document.querySelectorAll(".pin-box"));
}

function refreshPinBoxes() {
  pinBoxes().forEach((b) => (b.value = ""));
  pinBoxes()[0].focus();
}

function pinValue() {
  return pinBoxes().map((b) => b.value).join("");
}

async function handlePinComplete() {
  const pin = pinValue();
  if (pin.length !== 4) return;
  const email = currentUser();
  const err = $("pin-error");

  if (pinMode === "setup") {
    if (!pinFirst) {
      pinFirst = pin;
      refreshPinBoxes();
      $("pin-title").textContent = "Confirm your PIN";
      return;
    }
    if (pin !== pinFirst) {
      pinFirst = "";
      setError("pin-error", "PINs do not match. Start again.");
      updatePinTitle();
      $("pin-title").textContent = "Confirm your PIN";
      refreshPinBoxes();
      return;
    }
    await setPinHash(email, await sha256(pin));
    pinFirst = "";
    await enterApp();
    return;
  }

  const hash = await getPinHash(email);
  if (hash !== (await sha256(pin))) {
    pinAttempts += 1;
    if (pinAttempts >= 3) {
      setError("pin-error", "Too many incorrect attempts. Sign in again.");
      setTimeout(signOut, 1200);
      return;
    }
    setError("pin-error", "Incorrect PIN. " + (3 - pinAttempts) + " attempt" + (3 - pinAttempts === 1 ? "" : "s") + " left.");
    refreshPinBoxes();
    return;
  }
  await enterApp();
}

async function signOut() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch (e) { /* nothing to clear */ }
  pinMode = "verify";
  pinFirst = "";
  showPage("login");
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

pinBoxes().forEach((box, i) => {
  box.addEventListener("input", () => {
    box.value = box.value.replace(/\D/g, "").slice(-1);
    if (box.value && i < 3) pinBoxes()[i + 1].focus();
    if (pinValue().length === 4) handlePinComplete();
  });
  box.addEventListener("keydown", (e) => {
    if (e.key === "Backspace" && !box.value && i > 0) pinBoxes()[i - 1].focus();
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
  if (accounts()[email]) {
    const acct = accounts()[email];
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
