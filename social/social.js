(() => {
"use strict";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const cfgUrl=window.VEYAORA_SUPABASE_URL,key=window.VEYAORA_SUPABASE_ANON_KEY;
const authStatus=$("#auth-status");
if(!window.supabase||!cfgUrl||cfgUrl.includes("PASTE_")||!key||key.includes("PASTE_")){authStatus.textContent="Add your Supabase Project URL and anon key to supabase-config.js first.";return;}
const sb=window.supabase.createClient(cfgUrl,key);
let user=null,profile=null,feedChannel=null;
const clean=s=>String(s||"").trim(), short=(s,n)=>clean(s).slice(0,n);
const say=(id,msg)=>{const el=$(id);if(el)el.textContent=msg;};
function showTab(tab){$$("[data-auth-tab]").forEach(b=>b.classList.toggle("active",b.dataset.authTab===tab));$("#login-form").hidden=tab!=="login";$("#register-form").hidden=tab!=="register";say("#auth-status","");}
$$("[data-auth-tab]").forEach(b=>b.addEventListener("click",()=>showTab(b.dataset.authTab)));
function showApp(on){$("#auth").hidden=on;$("#app").hidden=!on;$("#logout").hidden=!on;$("#post-form").hidden=!on;$("#post-auth-note").hidden=on;}
function publicUrl(bucket,path){return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;}
function setBanner(el,raw,theme){let image="";try{if(raw){const u=new URL(raw);if(u.protocol==="https:"||u.protocol==="http:")image='url("'+u.href+'") center/cover';}}catch{}el.style.background=image||"linear-gradient(120deg,"+(theme||"#303078")+",#ff79c8)";}
function renderProfile(){
 const p=profile||{},name=p.display_name||p.username||"Your Name";
 $("#hello").textContent="Welcome, "+name+".";$("#display-name").value=p.display_name||name;$("#bio").value=p.bio||"";$("#meet").value=p.meet||"";$("#theme").value=p.theme||"#4545aa";$("#background-url").value=p.background_url||"";
 $("#preview-name").textContent=name;$("#preview-bio").textContent=p.bio||"Your bio will appear here. Make it yours.";
 setBanner($(".preview-banner"),p.background_url,p.theme);
 $("#preview-avatar").textContent=(name[0]||"?").toUpperCase();
 if(p.avatar_path){const img=document.createElement("img");img.src=publicUrl("social-avatars",p.avatar_path);img.alt="Profile";$("#preview-avatar").replaceChildren(img);}
 $("#profile-link").href="./profile.html?u="+encodeURIComponent(p.username||"");
}
async function loadProfile(){
 const {data,error}=await sb.from("profiles").select("*").eq("id",user.id).single();
 if(error)throw error;profile=data;renderProfile();await loadTracks();
}
$("#register-form").addEventListener("submit",async e=>{
 e.preventDefault();const username=short($("#register-name").value,20).toLowerCase(),display_name=short($("#register-name").value,20),email=clean($("#register-email").value).toLowerCase(),password=$("#register-password").value;
 if(!/^[a-z0-9_]{3,20}$/.test(username)){say("#auth-status","Profile names must be 3–20 letters, numbers, or underscores.");return;}
 say("#auth-status","Creating your account...");
 const {data,error}=await sb.auth.signUp({email,password,options:{data:{username,display_name}}});
 if(error){say("#auth-status",error.message);return;}
 say("#auth-status",data.session?"Account created!":"Check your email to confirm your account, then log in.");
});
$("#login-form").addEventListener("submit",async e=>{e.preventDefault();say("#auth-status","Logging in...");const {error}=await sb.auth.signInWithPassword({email:$("#login-email").value.trim(),password:$("#login-password").value});if(error)say("#auth-status",error.message);});
$("#logout").addEventListener("click",()=>sb.auth.signOut());
sb.auth.onAuthStateChange(async(_event,session)=>{
 user=session?.user||null;if(!user){showApp(false);await loadFeed();return;}
 try{await loadProfile();showApp(true);await loadFeed();}catch(e){say("#profile-status","Could not load profile: "+e.message);showApp(true);}
});
$("#profile-form").addEventListener("submit",async e=>{
 e.preventDefault();if(!user)return;let avatar_path=profile.avatar_path||"",file=$("#avatar-file").files[0];say("#profile-status","Saving profile...");
 try{
  if(file){if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>3*1024*1024)throw new Error("Use a JPG, PNG, or WebP image under 3 MB.");avatar_path=user.id+"/avatar-"+Date.now();const {error}=await sb.storage.from("social-avatars").upload(avatar_path,file,{contentType:file.type,upsert:true});if(error)throw error;}
  let background_url=short($("#background-url").value,500);if(background_url){const parsed=new URL(background_url);if(parsed.protocol!=="https:"&&parsed.protocol!=="http:")throw new Error("Background images must use an HTTP or HTTPS URL.");background_url=parsed.href;}const update={display_name:short($("#display-name").value,24),bio:short($("#bio").value,500),meet:short($("#meet").value,180),theme:$("#theme").value,background_url,avatar_path,updated_at:new Date().toISOString()};
  const {data,error}=await sb.from("profiles").update(update).eq("id",user.id).select().single();if(error)throw error;profile=data;renderProfile();say("#profile-status","Profile saved and published.");
 }catch(err){say("#profile-status",err.message||"Could not save profile.");}
});
$("#music-form").addEventListener("submit",async e=>{
 e.preventDefault();if(!user)return;const file=$("#music-file").files[0],title=short($("#track-title").value,60);if(!file)return;
 if(file.type!=="audio/mpeg"&&!file.name.toLowerCase().endsWith(".mp3")){say("#music-status","Please choose an MP3 file.");return;}if(file.size>10*1024*1024){say("#music-status","MP3 must be 10 MB or smaller.");return;}
 const button=e.submitter;button.disabled=true;say("#music-status","Uploading MP3...");
 try{const path=user.id+"/"+crypto.randomUUID()+".mp3";let r=await sb.storage.from("social-music").upload(path,file,{contentType:"audio/mpeg"});if(r.error)throw r.error;r=await sb.from("tracks").insert({user_id:user.id,title,storage_path:path});if(r.error){await sb.storage.from("social-music").remove([path]);throw r.error;}$("#music-form").reset();await loadTracks();say("#music-status","Track uploaded.");}
 catch(err){say("#music-status",err.message||"Upload failed.");}finally{button.disabled=false;}
});
async function loadTracks(){
 const host=$("#tracks");host.replaceChildren();const {data,error}=await sb.from("tracks").select("*").eq("user_id",user.id).order("created_at",{ascending:false});if(error)throw error;
 if(!data.length){host.textContent="No tracks uploaded yet.";host.className="tracks muted";return;}host.className="tracks";
 data.forEach(t=>{const card=document.createElement("div");card.className="track";const title=document.createElement("strong");title.textContent=t.title;const audio=document.createElement("audio");audio.controls=true;audio.preload="none";audio.src=publicUrl("social-music",t.storage_path);const remove=document.createElement("button");remove.type="button";remove.textContent="REMOVE TRACK";remove.addEventListener("click",async()=>{if(!confirm("Remove this track?"))return;const a=await sb.from("tracks").delete().eq("id",t.id);if(a.error){say("#music-status",a.error.message);return;}await sb.storage.from("social-music").remove([t.storage_path]);await loadTracks();});card.append(title,audio,remove);host.append(card);});
}
async function loadFeed(){
 const host=$("#posts");host.replaceChildren();const {data,error}=await sb.from("posts").select("id,text,created_at,user_id,profiles(username,display_name)").order("created_at",{ascending:false}).limit(40);
 if(error){host.textContent=error.message;return;}if(!data.length){host.textContent="No community posts yet. Start things off!";return;}
 data.forEach(p=>{const card=document.createElement("article");card.className="post";const head=document.createElement("div");head.className="post-head";const who=document.createElement("span");who.textContent=p.profiles?.display_name||p.profiles?.username||"Member";const time=document.createElement("time");time.textContent=new Date(p.created_at).toLocaleString();const body=document.createElement("p");body.textContent=p.text;head.append(who,time);card.append(head,body);const link=document.createElement("a");link.href="./profile.html?u="+encodeURIComponent(p.profiles?.username||"");link.textContent="VIEW PROFILE ↗";card.append(link);if(user&&p.user_id===user.id){const remove=document.createElement("button");remove.type="button";remove.className="delete-post";remove.textContent="DELETE POST";remove.addEventListener("click",async()=>{if(!confirm("Delete this post?"))return;remove.disabled=true;const {error}=await sb.from("posts").delete().eq("id",p.id);if(error){say("#feed-status",error.message);remove.disabled=false;return;}await loadFeed();});card.append(remove);}host.append(card);});
}
$("#post-form").addEventListener("submit",async e=>{e.preventDefault();if(!user)return;const text=short($("#post-text").value,500);if(!text)return;const button=e.submitter;button.disabled=true;say("#feed-status","Publishing...");const {error}=await sb.from("posts").insert({user_id:user.id,text});button.disabled=false;if(error){say("#feed-status",error.message);return;}$("#post-text").value="";say("#feed-status","Posted!");await loadFeed();});
})();