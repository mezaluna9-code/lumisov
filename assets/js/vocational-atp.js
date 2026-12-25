import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-config.js";
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const status = document.querySelector("#resource-status");
const previewButton = document.querySelector("#preview-button");
const downloadButton = document.querySelector("#download-button");
const previewWrap = document.querySelector("#preview-wrap");
const previewFrame = document.querySelector("#preview-frame");
let resource = null;
let session = null;
const previewPath = "atp/solving-simple-workplace-problems-preview.pdf";
const workbookPath = "atp/solving-simple-workplace-problems.pdf";
function say(message, kind="info"){status.textContent=message;status.dataset.kind=kind;}
async function init(){
 const result=await supabase.auth.getSession(); session=result.data.session;
 if(!session?.user){say("Sign in to preview or download this teacher resource.");previewButton.textContent="Sign in to access preview";downloadButton.textContent="Sign in to download";return;}
 const found=await supabase.from("learning_resources").select("id,title,storage_path").eq("slug","solving-simple-workplace-problems").eq("is_published",true).single();
 if(found.error||!found.data){say("This workbook is not available yet. Please try again later.","error");previewButton.disabled=true;downloadButton.disabled=true;return;}
 resource=found.data;
 const logged=await supabase.from("resource_access_events").insert({teacher_id:session.user.id,resource_id:resource.id,event_type:"view"});
 if(logged.error) console.error("View event was not recorded",logged.error);
 say("You're signed in. Preview the first four pages or download the full workbook.");
}
async function signedUrl(path,download=false){
 const {data,error}=await supabase.storage.from("vocational-workbooks").createSignedUrl(path,300,download?{download:"Solving Simple Workplace Problems.pdf"}:undefined);
 if(error) throw error; return data.signedUrl;
}
previewButton.addEventListener("click",async()=>{
 if(!session?.user){location.href="teacher-access.html?next=vocational-atp.html%23workbook";return;}
 previewButton.disabled=true;say("Opening the four-page preview…");
 try{const url=await signedUrl(previewPath);previewFrame.src=url+"#toolbar=1&navpanes=0&view=FitH";previewWrap.hidden=false;previewWrap.scrollIntoView({behavior:"smooth",block:"start"});say("Preview ready: pages 1–4.");}
 catch(error){console.error(error);say("Preview file is not uploaded yet. Please contact Lumisov.","error");}
 finally{previewButton.disabled=false;}
});
downloadButton.addEventListener("click",async()=>{
 if(!session?.user){location.href="teacher-access.html?next=vocational-atp.html%23workbook";return;}
 downloadButton.disabled=true;say("Preparing your secure download…");
 try{const url=await signedUrl(workbookPath,true);const logged=await supabase.from("resource_access_events").insert({teacher_id:session.user.id,resource_id:resource.id,event_type:"download_requested"});if(logged.error)console.error("Download request was not logged",logged.error);location.assign(url);say("Your download is being prepared.");}
 catch(error){console.error(error);say("Download failed. Check that the workbook PDF is uploaded to the private bucket.","error");}
 finally{downloadButton.disabled=false;}
});
document.querySelector("#close-preview").addEventListener("click",()=>{previewFrame.src="about:blank";previewWrap.hidden=true;});
init();
