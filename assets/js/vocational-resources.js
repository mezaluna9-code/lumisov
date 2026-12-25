import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-config.js";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const card = document.querySelector("#atp-workbook");
const status = document.querySelector("#atp-access-status");
const action = document.querySelector("#atp-workbook-action");

function show(text, kind = "info") {
  status.textContent = text;
  status.dataset.kind = kind;
}
function showLoginLink() {
  action.textContent = "Sign in to access ↗";
  action.href = "teacher-access.html?next=vocational-english.html#atp";
}

async function start() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) {
    show("Teacher login required to access this workbook.");
    showLoginLink();
    return;
  }

  const { data: resource, error } = await supabase
    .from("learning_resources")
    .select("id, title, storage_path")
    .eq("slug", "solving-simple-workplace-problems")
    .eq("is_published", true)
    .single();

  if (error || !resource) {
    show("This resource is not available yet. Please try again later.", "error");
    showLoginLink();
    return;
  }

  const { error: viewError } = await supabase.from("resource_access_events").insert({
    teacher_id: session.user.id,
    resource_id: resource.id,
    event_type: "view"
  });
  if (viewError) console.error("Could not record resource view:", viewError);

  action.textContent = "Download workbook ↓";
  action.href = "#";
  action.addEventListener("click", async event => {
    event.preventDefault();
    action.setAttribute("aria-disabled", "true");
    show("Preparing your secure download…");
    const { data: signed, error: signError } = await supabase.storage
      .from("vocational-workbooks")
      .createSignedUrl(resource.storage_path, 60, { download: "Solving Simple Workplace Problems.pdf" });

    if (signError || !signed?.signedUrl) {
      show("Download could not be prepared. Please sign in again or contact Lumisov.", "error");
      action.removeAttribute("aria-disabled");
      return;
    }

    const { error: logError } = await supabase.from("resource_access_events").insert({
      teacher_id: session.user.id,
      resource_id: resource.id,
      event_type: "download_requested"
    });
    if (logError) console.error("Could not record download request:", logError);

    window.location.assign(signed.signedUrl);
    show("Your download is being prepared.");
    action.removeAttribute("aria-disabled");
  }, { once: true });
}

start();
