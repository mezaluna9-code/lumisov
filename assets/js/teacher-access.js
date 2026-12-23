import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-config.js";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const status = document.querySelector("#auth-status");
const loginForm = document.querySelector("#login-form");
const registerForm = document.querySelector("#register-form");
const tabs = document.querySelectorAll("[data-auth-tab]");
const panels = document.querySelectorAll("[data-auth-panel]");
const account = document.querySelector("#account-panel");

function message(text, kind = "info") {
  status.textContent = text;
  status.dataset.kind = kind;
}
function setTab(tab) {
  tabs.forEach(button => button.setAttribute("aria-selected", String(button.dataset.authTab === tab)));
  panels.forEach(panel => panel.hidden = panel.dataset.authPanel !== tab);
  message("");
}
tabs.forEach(button => button.addEventListener("click", () => setTab(button.dataset.authTab)));

document.querySelectorAll("[data-toggle-password]").forEach(toggle => {
  toggle.addEventListener("click", () => {
    const input = toggle.parentElement.querySelector('input[name="password"]');
    const reveal = input.type === "password";
    input.type = reveal ? "text" : "password";
    toggle.textContent = reveal ? "Hide" : "Show";
    toggle.setAttribute("aria-label", reveal ? "Hide password" : "Show password");
    toggle.setAttribute("aria-pressed", String(reveal));
    input.focus();
  });
});


function friendlyError(error) {
  const text = error?.message || "Something went wrong. Please try again.";
  if (/invalid login credentials/i.test(text)) return "Email or password is incorrect.";
  if (/email not confirmed/i.test(text)) return "Please confirm your email before signing in.";
  if (/already registered|already exists/i.test(text)) return "This email is already registered. Please sign in instead.";
  return text;
}

async function showSession(session) {
  if (!session?.user) {
    account.hidden = true;
    document.querySelector("#auth-forms").hidden = false;
    return;
  }
  const { data, error } = await supabase.from("teacher_profiles")
    .select("full_name, school_name, school_type, province, city")
    .eq("id", session.user.id).maybeSingle();
  document.querySelector("#account-name").textContent = data?.full_name || session.user.email;
  document.querySelector("#account-school").textContent = data?.school_name || "Profile details are not available yet.";
  document.querySelector("#account-email").textContent = session.user.email || "";
  document.querySelector("#auth-forms").hidden = true;
  account.hidden = false;
  if (error) message("Signed in, but the profile could not be loaded: " + error.message, "error");
  else message("You're signed in. Teacher access is ready for the next resource release.", "success");
}

loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  const button = loginForm.querySelector('button[type="submit"]');
  button.disabled = true; message("Signing in…");
  const form = new FormData(loginForm);
  const { data, error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email")).trim(),
    password: String(form.get("password"))
  });
  button.disabled = false;
  if (error) return message(friendlyError(error), "error");
  await showSession(data.session);
});

registerForm.addEventListener("submit", async event => {
  event.preventDefault();
  const button = registerForm.querySelector('button[type="submit"]');
  button.disabled = true; message("Creating your teacher account…");
  const form = new FormData(registerForm);
  const email = String(form.get("email")).trim();
  const profile = {
    full_name: String(form.get("full_name")).trim(),
    school_name: String(form.get("school_name")).trim(),
    school_type: String(form.get("school_type")).trim() || null,
    province: String(form.get("province")).trim() || null,
    city: String(form.get("city")).trim() || null
  };
  const { data, error } = await supabase.auth.signUp({
    email,
    password: String(form.get("password")),
    options: { data: profile, emailRedirectTo: `${window.location.origin}/teacher-access.html` }
  });
  if (error) {
    button.disabled = false;
    return message(friendlyError(error), "error");
  }
  if (data.session) {
    const { error: profileError } = await supabase.from("teacher_profiles").upsert({
      id: data.user.id, ...profile
    });
    button.disabled = false;
    if (profileError) return message("Account created, but profile setup needs attention: " + profileError.message, "error");
    registerForm.reset();
    await showSession(data.session);
  } else {
    button.disabled = false;
    registerForm.reset();
    message("Account created. Check your inbox for the confirmation email, then return here to sign in.", "success");
    setTab("login");
  }
});

document.querySelector("#sign-out").addEventListener("click", async () => {
  const { error } = await supabase.auth.signOut();
  if (error) return message(friendlyError(error), "error");
  await showSession(null);
  message("You've signed out.", "success");
});

const { data: { session } } = await supabase.auth.getSession();
await showSession(session);
supabase.auth.onAuthStateChange((_event, session) => {
  queueMicrotask(() => showSession(session));
});
