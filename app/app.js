const STORAGE_KEY = "licencepass.v1";
const SESSION_KEY = "licencepass.session";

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

const $ = (id) => document.getElementById(id);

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

function showPage(name) {
  const pages = name === "login" ? [] : ["dashboard", "licence", "profile"];
  pages.forEach((p) => {
    $("page-" + p).hidden = p !== name;
  });
  $("page-login").hidden = name !== "login";
  $("tabbar").hidden = name === "login";
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.page === name));
  if (name === "licence") startVerify();
  if (name === "login") {
    $("login-form").reset();
    $("login-error").hidden = true;
  }
  window.scrollTo(0, 0);
}

function signedIn() {
  try {
    return sessionStorage.getItem(SESSION_KEY) === "1";
  } catch (e) {
    return false;
  }
}

function signIn() {
  try {
    sessionStorage.setItem(SESSION_KEY, "1");
  } catch (e) { /* session-only sign-in is best effort */ }
  showPage("dashboard");
}

function signOut() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch (e) { /* nothing to clear */ }
  showPage("login");
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => showPage(tab.dataset.page));
});
document.querySelectorAll("[data-goto]").forEach((btn) => {
  btn.addEventListener("click", () => showPage(btn.dataset.goto));
});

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

render();
showPage(signedIn() ? "dashboard" : "login");

$("login-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const email = $("l-email").value.trim();
  const password = $("l-password").value;
  const err = $("login-error");
  if (!email || !email.includes("@")) {
    err.textContent = "Enter a valid email address.";
    err.hidden = false;
    return;
  }
  if (password.length < 4) {
    err.textContent = "Password must be at least 4 characters.";
    err.hidden = false;
    return;
  }
  signIn();
});

$("btn-signout").addEventListener("click", signOut);

render();
