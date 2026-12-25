import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { PDFDocument, StandardFonts, rgb, degrees } from "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-config.js";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const status = document.querySelector("#resource-status");
const previewButton = document.querySelector("#preview-button");
const downloadButton = document.querySelector("#download-button");
const previewWrap = document.querySelector("#preview-wrap");
const previewFrame = document.querySelector("#preview-frame");
let resource = null;
let session = null;
let teacherName = "";
const previewPath = "atp/solving-simple-workplace-problems-preview.pdf";
const workbookPath = "atp/solving-simple-workplace-problems.pdf";

function say(message, kind = "info") {
  status.textContent = message;
  status.dataset.kind = kind;
}

async function init() {
  const result = await supabase.auth.getSession();
  session = result.data.session;
  if (!session?.user) {
    say("Sign in to preview or download this teacher resource.");
    previewButton.textContent = "Sign in to access preview";
    downloadButton.textContent = "Sign in to download";
    return;
  }

  const [found, profile] = await Promise.all([
    supabase.from("learning_resources").select("id,title,storage_path")
      .eq("slug", "solving-simple-workplace-problems").eq("is_published", true).single(),
    supabase.from("teacher_profiles").select("full_name").eq("id", session.user.id).maybeSingle()
  ]);

  if (found.error || !found.data) {
    say("This workbook is not available yet. Please try again later.", "error");
    previewButton.disabled = true;
    downloadButton.disabled = true;
    return;
  }

  resource = found.data;
  teacherName = profile.data?.full_name?.trim() || session.user.user_metadata?.full_name?.trim() || "Teacher";

  const logged = await supabase.from("resource_access_events").insert({
    teacher_id: session.user.id,
    resource_id: resource.id,
    event_type: "view"
  });
  if (logged.error) console.error("View event was not recorded", logged.error);
  say("You're signed in. Preview the first four pages or download your personalized, watermarked workbook.");
}

async function signedUrl(path) {
  const { data, error } = await supabase.storage.from("vocational-workbooks").createSignedUrl(path, 300);
  if (error) throw error;
  return data.signedUrl;
}

previewButton.addEventListener("click", async () => {
  if (!session?.user) {
    location.href = "teacher-access.html?next=vocational-atp.html%23workbook";
    return;
  }
  previewButton.disabled = true;
  say("Opening the four-page preview…");
  try {
    const url = await signedUrl(previewPath);
    previewFrame.src = url + "#toolbar=1&navpanes=0&view=FitH";
    previewWrap.hidden = false;
    previewWrap.scrollIntoView({ behavior: "smooth", block: "start" });
    say("Preview ready: pages 1–4.");
  } catch (error) {
    console.error(error);
    say("Preview file is not uploaded yet. Please contact Lumisov.", "error");
  } finally {
    previewButton.disabled = false;
  }
});

async function addPersonalWatermark(sourceBytes) {
  const pdf = await PDFDocument.load(sourceBytes);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdf.embedFont(StandardFonts.HelveticaBold);
  const email = session.user.email || "Email unavailable";
  const date = new Intl.DateTimeFormat("en-US", {
    year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Jakarta"
  }).format(new Date());
  const line1 = "LUMISOV  •  TEACHER RESOURCE";
  const line2 = "DOWNLOADED BY: " + teacherName;
  const line3 = email;
  const line4 = "DATE: " + date;

  for (const page of pdf.getPages()) {
    const { width, height } = page.getSize();
    const centerX = width * 0.13;
    const centerY = height * 0.47;
    const angle = degrees(34);
    const watermarkColor = rgb(0.35, 0.39, 0.34);
    const options = {
      x: centerX, y: centerY, rotate: angle,
      color: watermarkColor, opacity: 0.19
    };
    page.drawText(line1, { ...options, y: centerY + 31, font: boldFont, size: 16 });
    page.drawText(line2, { ...options, y: centerY + 9, font: boldFont, size: 13 });
    page.drawText(line3, { ...options, y: centerY - 11, font, size: 11 });
    page.drawText(line4, { ...options, y: centerY - 30, font, size: 11 });
  }

  return await pdf.save();
}

downloadButton.addEventListener("click", async () => {
  if (!session?.user) {
    location.href = "teacher-access.html?next=vocational-atp.html%23workbook";
    return;
  }

  downloadButton.disabled = true;
  say("Preparing your personalized watermarked workbook…");
  try {
    const url = await signedUrl(workbookPath);
    const response = await fetch(url);
    if (!response.ok) throw new Error("The workbook PDF could not be fetched.");
    const sourceBytes = await response.arrayBuffer();
    const watermarkedBytes = await addPersonalWatermark(sourceBytes);
    const blob = new Blob([watermarkedBytes], { type: "application/pdf" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = "Solving-Simple-Workplace-Problems-Lumisov-Watermarked.pdf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);

    const logged = await supabase.from("resource_access_events").insert({
      teacher_id: session.user.id,
      resource_id: resource.id,
      event_type: "download_requested"
    });
    if (logged.error) console.error("Download request was not logged", logged.error);
    say("Your personalized workbook is ready. The watermark appears on every page.");
  } catch (error) {
    console.error(error);
    say("Download failed while adding the watermark. Please try again or contact Lumisov.", "error");
  } finally {
    downloadButton.disabled = false;
  }
});

document.querySelector("#close-preview").addEventListener("click", () => {
  previewFrame.src = "about:blank";
  previewWrap.hidden = true;
});

init();
