import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-config.js";
const supabase=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const status=document.querySelector("#analytics-status");
const setStatus=(s)=>status.textContent=s;
const esc=(v)=>String(v??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function load(){
 document.querySelector("#refresh").disabled=true;setStatus("Loading analytics…");
 try{
  const {data:{session}}=await supabase.auth.getSession();
  if(!session?.user){setStatus("Please sign in with the Lumisov admin account.");return;}
  const {data:admin,error:adminError}=await supabase.from("platform_admins").select("user_id").eq("user_id",session.user.id).maybeSingle();
  if(adminError||!admin){setStatus("Access restricted. This account is not an authorized Lumisov administrator.");return;}
  const [eventsRes,profilesRes,resourcesRes]=await Promise.all([
   supabase.from("resource_access_events").select("teacher_id,resource_id,event_type,created_at").order("created_at",{ascending:false}).limit(500),
   supabase.from("teacher_profiles").select("id,full_name,school_name,city,province"),
   supabase.from("learning_resources").select("id,title,program_code")
  ]);
  if(eventsRes.error)throw eventsRes.error;if(profilesRes.error)throw profilesRes.error;if(resourcesRes.error)throw resourcesRes.error;
  const profiles=new Map((profilesRes.data||[]).map(p=>[p.id,p]));const resources=new Map((resourcesRes.data||[]).map(r=>[r.id,r]));
  const events=eventsRes.data||[];const views=events.filter(e=>e.event_type==="view").length;const downloads=events.filter(e=>e.event_type==="download_requested").length;const teachers=new Set(events.map(e=>e.teacher_id)).size;
  document.querySelector("#views-count").textContent=views;document.querySelector("#downloads-count").textContent=downloads;document.querySelector("#teachers-count").textContent=teachers;document.querySelector("#activity-total").textContent=events.length+" recent events";
  document.querySelector("#activity-rows").innerHTML=events.length?events.map(e=>{const p=profiles.get(e.teacher_id)||{};const r=resources.get(e.resource_id)||{};return `<tr><td>${esc(p.full_name)}</td><td>${esc(p.school_name)}</td><td>${esc(r.title)}</td><td><span class="event-pill">${e.event_type==="view"?"View":"Download request"}</span></td><td>${new Date(e.created_at).toLocaleString("en-US",{timeZone:"UTC",dateStyle:"medium",timeStyle:"short"})}</td></tr>`}).join(""):'<tr><td colspan="5">No activity recorded yet.</td></tr>';
  const list=profilesRes.data||[];document.querySelector("#teacher-total").textContent=list.length+" registered";document.querySelector("#teacher-rows").innerHTML=list.length?list.map(p=>`<tr><td>${esc(p.full_name)}</td><td>${esc(p.school_name)}</td><td>${esc(p.city)}</td><td>${esc(p.province)}</td></tr>`).join(""):'<tr><td colspan="4">No teacher profiles yet.</td></tr>';
  setStatus("Analytics updated. Showing up to 500 latest activity events.");
 }catch(error){console.error(error);setStatus("Could not load analytics: "+error.message);}
 finally{document.querySelector("#refresh").disabled=false;}
}
document.querySelector("#refresh").addEventListener("click",load);
const {data:{session}}=await supabase.auth.getSession();
if(!session?.user){setStatus("Sign in to continue. Redirecting to Teacher Access…");location.href="teacher-access.html?next=teacher-analytics.html";}else await load();
