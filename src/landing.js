import { getSession, signIn, signUp, isConfigured } from "./api.js";

let currentTab = "login";
const pageTransitionMs = 420;
let pageTransitionInProgress = false;
let successCallback = null;

const LOGIN_THEME = { bar: "#3d9142", barBorder: "#1e5c24", hdr: "#3d9142", hdrBorder: "#1e5c24" };
const SIGNUP_THEME = { bar: "#f0c030", barBorder: "#7a5230", hdr: "#7a5230", hdrBorder: "#3a1a08" };

const $ = (id) => document.getElementById(id);

function applyTheme(tab) {
  const th = tab === "login" ? LOGIN_THEME : SIGNUP_THEME;
  const bar = document.querySelector(".modal-accent-bar");
  bar.style.background = th.bar;
  bar.style.borderBottomColor = th.barBorder;
  const hdr = $("modalHdr");
  hdr.style.background = th.hdr;
  hdr.style.borderBottomColor = th.hdrBorder;
}

function navigateWithTransition(event, url) {
  if (event) event.preventDefault();
  if (pageTransitionInProgress) return false;
  pageTransitionInProgress = true;
  document.body.classList.add("page-exiting");
  window.setTimeout(() => {
    window.location.href = url;
  }, pageTransitionMs);
  return false;
}

function navigateBackToMainScene(event) {
  sessionStorage.setItem("skipMainLoadingOnce", "1");
  return navigateWithTransition(event, "index.html");
}

function switchTab(tab) {
  currentTab = tab;
  const isLogin = tab === "login";

  $("formLogin").style.display = isLogin ? "flex" : "none";
  $("formSignup").style.display = isLogin ? "none" : "flex";

  const tl = $("tabLogin");
  const ts = $("tabSignup");
  tl.style.background = isLogin ? "#3d9142" : "transparent";
  tl.style.color = isLogin ? "#fff" : "#5a7a5a";
  tl.style.outline = isLogin ? "2px solid #1e5c24" : "none";
  tl.style.boxShadow = isLogin ? "2px 2px 0 rgba(0,0,0,.3)" : "none";
  ts.style.background = !isLogin ? "#7a5230" : "transparent";
  ts.style.color = !isLogin ? "#fff" : "#5a7a5a";
  ts.style.outline = !isLogin ? "2px solid #3a1a08" : "none";
  ts.style.boxShadow = !isLogin ? "2px 2px 0 rgba(0,0,0,.3)" : "none";

  $("modalTitle").textContent = isLogin ? "SIGN IN" : "SIGN UP";
  $("modalSub").textContent = isLogin ? "Welcome back, adventurer!" : "Join the wild today!";
  applyTheme(tab);
}

function togglePw(id, btn) {
  const input = $(id);
  const img = btn.querySelector("img");
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  img.src = show ? "/eye-open.png" : "/eye-closed.png";
  img.alt = show ? "Hide Password" : "Show Password";
}

function showError(id, message) {
  const el = $(id);
  el.textContent = message;
  el.style.display = "flex";
}

function clearErrors() {
  document.querySelectorAll(".field-error").forEach((el) => {
    el.textContent = "";
    el.style.display = "none";
  });
}

function setBusy(button, busy) {
  if (!button) return;
  button.disabled = busy;
  button.style.opacity = busy ? "0.6" : "";
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function signup(event) {
  clearErrors();
  const name = $("signupName").value.trim();
  const email = $("signupEmail").value.trim();
  const password = $("signupPw").value;
  const confirm = $("confirmPw").value;

  let hasError = false;
  if (!name) (showError("signupNameError", "Full name is required"), (hasError = true));
  if (!email) (showError("signupEmailError", "Email is required"), (hasError = true));
  else if (!EMAIL_RE.test(email)) (showError("signupEmailError", "Enter a valid email address"), (hasError = true));
  if (!password) (showError("signupPwError", "Password is required"), (hasError = true));
  else if (password.length < 6) (showError("signupPwError", "Use at least 6 characters"), (hasError = true));
  if (!confirm) (showError("confirmPwError", "Confirm password is required"), (hasError = true));
  if (hasError) return;
  if (password !== confirm) return showError("confirmPwError", "Passwords do not match");

  const btn = event?.currentTarget;
  setBusy(btn, true);
  try {
    const { needsConfirmation } = await signUp({ fullName: name, email, password });
    if (needsConfirmation) {
      showSuccessPopup("Check Your Email", `We sent a confirmation link to ${email}. Confirm it, then sign in.`, () =>
        switchTab("login"),
      );
    } else {
      showSuccessPopup("Account Created!", `Welcome, ${name}!`, () => navigateWithTransition(null, "tours.html"));
    }
  } catch (err) {
    showError("signupEmailError", err.message || "Could not create account.");
  } finally {
    setBusy(btn, false);
  }
}

async function login(event) {
  clearErrors();
  const email = $("loginEmail").value.trim();
  const password = $("loginPw").value;

  let hasError = false;
  if (!email) (showError("loginEmailError", "Email is required"), (hasError = true));
  if (!password) (showError("loginPwError", "Password is required"), (hasError = true));
  if (hasError) return;

  const btn = event?.currentTarget;
  setBusy(btn, true);
  try {
    const session = await signIn({ email, password });
    const name = session.user.user_metadata?.full_name || email;
    showSuccessPopup("Login Successful!", `Welcome back, ${name}!`, () =>
      navigateWithTransition(null, "tours.html"),
    );
  } catch (err) {
    showError("loginPwError", err.message === "Invalid login credentials" ? "Invalid credentials." : err.message);
  } finally {
    setBusy(btn, false);
  }
}

function showSuccessPopup(title, message, callback = null) {
  $("successTitle").textContent = title;
  $("successMessage").textContent = message;
  successCallback = callback;
  $("successPopup").classList.add("show");
}

function closeSuccessPopup() {
  $("successPopup").classList.remove("show");
  if (successCallback) {
    const cb = successCallback;
    successCallback = null;
    cb();
  }
}

// Inline onclick="" handlers in landing.html need these on window.
Object.assign(window, { switchTab, togglePw, login, signup, closeSuccessPopup, navigateBackToMainScene });

["loginEmail", "loginPw", "signupName", "signupEmail", "signupPw", "confirmPw"].forEach((id) => {
  const input = $(id);
  input?.addEventListener("input", () => {
    const error = $(id + "Error");
    if (error) {
      error.textContent = "";
      error.style.display = "none";
    }
  });
  // Enter submits the active form.
  input?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") (currentTab === "login" ? login() : signup());
  });
});

window.musicManager?.mountControls({ defaultTrack: "lofi" });
switchTab(new URLSearchParams(window.location.search).get("tab") === "signup" ? "signup" : "login");

if (!isConfigured) {
  showSuccessPopup(
    "Database Not Connected",
    "Supabase keys are missing. Copy .env.example to .env, add your project URL and anon key, then restart the dev server.",
  );
} else {
  const forcedSignedOut = new URLSearchParams(window.location.search).get("signedout") === "1";
  getSession().then((session) => {
    if (session && !forcedSignedOut) navigateWithTransition(null, "tours.html");
  });
}
