(() => {
"use strict";
const $=s=>document.querySelector(s);
const url=window.VEYAORA_SUPABASE_URL,key=window.VEYAORA_SUPABASE_ANON_KEY;
if(!window.supabase||!url||url.includes("PASTE_")||!key||key.includes("PASTE_")){
 $("#name").textContent="Supabase setup required";
 return;
}
const sb=window.supabase.createClient(url,key);
const username=(new URLSearchParams(location.search).get("u")||"").toLowerCase().replace(/[^a-z0-9_]/g,"");
let currentProfile=null;
let signedInUser=null;
const media=(bucket,path)=>sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
function setBanner(el,raw,theme){let image="";try{if(raw){const u=new URL(raw);if(u.protocol==="https:"||u.protocol==="http:")image='url("'+u.href+'") center/cover';}}catch{}el.style.background=image||"linear-gradient(120deg,"+(theme||"#4545aa")+",#ff79c8)";}
function updateGuestbookAccess(){
 const form=$("#guest-form"),note=$("#guest-auth-note");
 form.hidden=!signedInUser;
 note.hidden=!!signedInUser;
}
async function load(){
 if(!username){$("#name").textContent="No profile specified";return;}
 const {data:p,error}=await sb.from("profiles").select("*").eq("username",username).single();
 if(error)throw error;
 currentProfile=p;
 document.title=(p.display_name||p.username)+" — VEYΛORA Social";
 $("#name").textContent=p.display_name||p.username;
 $("#bio").textContent=p.bio||"";
 $("#meet").textContent=p.meet||"";
 setBanner($("#banner"),p.background_url,p.theme);
 if(p.avatar_path){
  const img=document.createElement("img");
  img.src=media("social-avatars",p.avatar_path);
  img.alt="Profile photo";
  $("#avatar").replaceChildren(img);
 }else $("#avatar").textContent=(p.display_name||p.username||"?")[0].toUpperCase();
 const {data:tracks,error:trackError}=await sb.from("tracks").select("*").eq("user_id",p.id).order("created_at",{ascending:false});
 if(trackError)throw trackError;
 const host=$("#tracks");
 host.replaceChildren();
 if(!tracks.length)host.textContent="No music uploaded yet.";
 tracks.forEach(t=>{
  const box=document.createElement("div"),title=document.createElement("strong"),audio=document.createElement("audio");
  box.className="track";title.textContent=t.title;audio.controls=true;audio.preload="none";audio.src=media("social-music",t.storage_path);
  box.append(title,audio);host.append(box);
 });
 await loadGuestbook();
}
async function loadGuestbook(){
 const {data,error}=await sb.from("guestbook_entries").select("id,message,author_id,created_at,author:profiles!guestbook_entries_author_id_fkey(username,display_name)").eq("profile_id",currentProfile.id).order("created_at",{ascending:false}).limit(30);
 const list=$("#guestbook");list.replaceChildren();
 if(error){list.textContent=error.message;return;}
 if(!data.length){list.textContent="No guestbook entries yet. Be the first to sign!";return;}
 data.forEach(m=>{
  const card=document.createElement("article"),head=document.createElement("div"),n=document.createElement("span"),time=document.createElement("time"),body=document.createElement("p");
  card.className="post";head.className="post-head";
  n.textContent=m.author?.display_name||m.author?.username||"Member";
  time.textContent=new Date(m.created_at).toLocaleString();
  body.textContent=m.message;head.append(n,time);card.append(head,body);if(signedInUser&&m.author_id===signedInUser.id){const remove=document.createElement("button");remove.type="button";remove.className="delete-post";remove.textContent="DELETE ENTRY";remove.addEventListener("click",async()=>{if(!confirm("Delete this guestbook entry?"))return;remove.disabled=true;const {error}=await sb.from("guestbook_entries").delete().eq("id",m.id);if(error){$("#guest-status").textContent=error.message;remove.disabled=false;return;}await loadGuestbook();});card.append(remove);}list.append(card);
 });
}
$("#guest-form").addEventListener("submit",async e=>{
 e.preventDefault();
 if(!currentProfile)return;
 if(!signedInUser){$("#guest-status").textContent="Log in on VEYΛORA Social to sign this guestbook.";return;}
 const message=$("#guest-message").value.trim().slice(0,300);
 if(!message)return;
 const button=e.submitter;button.disabled=true;$("#guest-status").textContent="Signing guestbook...";
 try{
  const {error}=await sb.from("guestbook_entries").insert({profile_id:currentProfile.id,author_id:signedInUser.id,message});
  if(error)throw error;
  e.target.reset();$("#guest-status").textContent="Guestbook signed!";
  await loadGuestbook();
 }catch(err){$("#guest-status").textContent=err.message||"Could not sign guestbook.";}
 finally{button.disabled=false;}
});
(async()=>{
 const {data:{session}}=await sb.auth.getSession();
 signedInUser=session?.user||null;updateGuestbookAccess();
 sb.auth.onAuthStateChange((_event,session)=>{
  signedInUser=session?.user||null;updateGuestbookAccess();
 });
 try{await load();}catch(e){$("#name").textContent=e.message||"Profile unavailable";}
})();
})();