(() => {
"use strict";const $=s=>document.querySelector(s),url=window.VEYAORA_SUPABASE_URL,key=window.VEYAORA_SUPABASE_ANON_KEY;
if(!window.supabase||!url||url.includes("PASTE_")||!key||key.includes("PASTE_")){$("#name").textContent="Supabase setup required";return;}
const sb=window.supabase.createClient(url,key),username=(new URLSearchParams(location.search).get("u")||"").toLowerCase().replace(/[^a-z0-9_]/g,"");
if(!username){$("#name").textContent="No profile specified";return;}
const media=(bucket,path)=>sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
async function load(){
 const {data:p,error}=await sb.from("profiles").select("*").eq("username",username).single();if(error)throw error;
 document.title=(p.display_name||p.username)+" — VEYΛORA Social";$("#name").textContent=p.display_name||p.username;$("#bio").textContent=p.bio||"";$("#meet").textContent=p.meet||"";
 $("#banner").style.background=p.background_url?'url("'+p.background_url+'") center/cover':'linear-gradient(120deg,'+(p.theme||"#4545aa")+',#ff79c8)';
 if(p.avatar_path){const img=document.createElement("img");img.src=media("social-avatars",p.avatar_path);img.alt="Profile photo";$("#avatar").replaceChildren(img);}else $("#avatar").textContent=(p.display_name||p.username||"?")[0].toUpperCase();
 const {data:tracks,error:trackError}=await sb.from("tracks").select("*").eq("user_id",p.id).order("created_at",{ascending:false});if(trackError)throw trackError;
 const host=$("#tracks");host.replaceChildren();if(!tracks.length)host.textContent="No music uploaded yet.";tracks.forEach(t=>{const box=document.createElement("div");box.className="track";const title=document.createElement("strong");title.textContent=t.title;const audio=document.createElement("audio");audio.controls=true;audio.preload="none";audio.src=media("social-music",t.storage_path);box.append(title,audio);host.append(box);});
 await loadGuestbook(p);
}
async function loadGuestbook(p){
 const {data,error}=await sb.from("guestbook_entries").select("id,message,created_at,author:profiles!guestbook_entries_author_id_fkey(username,display_name)").eq("profile_id",p.id).order("created_at",{ascending:false}).limit(30);const list=$("#guestbook");list.replaceChildren();if(error){list.textContent=error.message;return;}
 data.forEach(m=>{const card=document.createElement("article");card.className="post";const head=document.createElement("div");head.className="post-head";const n=document.createElement("span");n.textContent=m.author?.display_name||m.author?.username||"Member";const time=document.createElement("time");time.textContent=new Date(m.created_at).toLocaleString();const body=document.createElement("p");body.textContent=m.message;head.append(n,time);card.append(head,body);list.append(card);});
}
$("#guest-form").addEventListener("submit",async e=>{e.preventDefault();const {data:{user}}=await sb.auth.getUser();if(!user){$("#guest-status").textContent="Log in on the Social page to sign a guestbook.";return;}const message=$("#guest-message").value.trim().slice(0,300);const {error}=await sb.from("guestbook_entries").insert({profile_id:(await sb.from("profiles").select("id").eq("username",username).single()).data.id,author_id:user.id,message});if(error){$("#guest-status").textContent=error.message;return;}e.target.reset();$("#guest-status").textContent="Guestbook signed!";await load();}
load().catch(e=>{$("#name").textContent=e.message||"Profile unavailable";});
})();