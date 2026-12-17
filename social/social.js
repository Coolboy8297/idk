(() => {
"use strict";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const authBox=$("#auth"),appBox=$("#app"),authStatus=$("#auth-status"),cfg=window.VEYAORA_FIREBASE_CONFIG;
if(!cfg||!window.firebase){authStatus.textContent="Firebase configuration did not load.";return;}
const app=firebase.apps.find(a=>a.name==="VEYΛORA_SOCIAL")||firebase.initializeApp(cfg,"VEYΛORA_SOCIAL");
const auth=app.auth(),db=app.database(),storage=app.storage();
let currentUser=null,profile=null,postsRef=null;
const cleanName=s=>String(s||"").trim().toLowerCase(),safeText=(s,n)=>String(s||"").trim().slice(0,n);
const status=(id,msg)=>{const el=$(id);if(el)el.textContent=msg;};
function setAuthTab(tab){$$("[data-auth-tab]").forEach(b=>b.classList.toggle("active",b.dataset.authTab===tab));$("#login-form").hidden=tab!=="login";$("#register-form").hidden=tab!=="register";authStatus.textContent="";}
$$("[data-auth-tab]").forEach(b=>b.addEventListener("click",()=>setAuthTab(b.dataset.authTab)));
function renderProfile(){
 const p=profile||{},name=p.displayName||p.username||"Your Name";
 $("#hello").textContent="Welcome, "+name+".";$ ("#display-name").value=p.displayName||name;$("#bio").value=p.bio||"";$("#meet").value=p.meet||"";$("#theme").value=p.theme||"#4545aa";$("#background-url").value=p.backgroundUrl||"";
 $("#preview-name").textContent=name;$("#preview-bio").textContent=p.bio||"Your bio will appear here. Make it yours.";
 $(".preview-banner").style.background=p.backgroundUrl?'url("'+p.backgroundUrl+'") center/cover':'linear-gradient(120deg,'+(p.theme||"#303078")+',#ff79c8)';
 $("#preview-avatar").textContent=(name[0]||"?").toUpperCase();
 if(p.avatarUrl){const img=document.createElement("img");img.src=p.avatarUrl;img.alt="Profile";$("#preview-avatar").replaceChildren(img);}
 $("#profile-link").href="./profile.html?u="+encodeURIComponent(p.username||"");
}
async function loadProfile(){let snap=await db.ref("social/profiles/"+currentUser.uid).once("value");
 if(!snap.exists()){
  for(let attempt=0;attempt<12&&!snap.exists();attempt++){
   await new Promise(resolve=>setTimeout(resolve,250));
   snap=await db.ref("social/profiles/"+currentUser.uid).once("value");
  }
 }
 if(!snap.exists())throw new Error("No profile was found for this account yet. Try signing out and back in.");
 profile=snap.val()||{};renderProfile();await loadTracks();}
function showApp(){authBox.hidden=true;appBox.hidden=false;$("#logout").hidden=false;}
function showAuth(){authBox.hidden=false;appBox.hidden=true;$("#logout").hidden=true;}
$("#register-form").addEventListener("submit",async e=>{
 e.preventDefault();const name=safeText($("#register-name").value,20),key=cleanName(name),email=safeText($("#register-email").value,120).toLowerCase(),password=$("#register-password").value;
 if(!/^[a-z0-9_]{3,20}$/.test(key)){status("#auth-status","Profile names must be 3–20 letters, numbers, or underscores.");return;}
 status("#auth-status","Creating your account...");
 try{
  const taken=await db.ref("social/usernames/"+key).once("value");if(taken.exists())throw new Error("That profile name is already taken.");
  const credential=await auth.createUserWithEmailAndPassword(email,password),uid=credential.user.uid;
  const claim=await db.ref("social/usernames/"+key).transaction(v=>v===null?uid:undefined);if(!claim.committed)throw new Error("That profile name was just claimed. Choose another.");
  profile={uid:uid,username:key,displayName:name,bio:"Welcome to my space!",meet:"",theme:"#4545aa",createdAt:firebase.database.ServerValue.TIMESTAMP};
  await db.ref("social/profiles/"+uid).set(profile);status("#auth-status","Account created! Welcome to VEYΛORA Social.");
 }catch(err){status("#auth-status",err.message||"Registration failed.");}
});
$("#login-form").addEventListener("submit",async e=>{e.preventDefault();status("#auth-status","Logging in...");try{await auth.signInWithEmailAndPassword($("#login-email").value.trim(),$("#login-password").value);}catch(err){status("#auth-status",err.message||"Login failed.");}});
$("#logout").addEventListener("click",()=>auth.signOut());
auth.onAuthStateChanged(async user=>{currentUser=user;if(!user){showAuth();return;}try{await loadProfile();showApp();startFeed();}catch(e){status("#profile-status","Could not load your profile: "+e.message);showApp();}});
$("#profile-form").addEventListener("submit",async e=>{
 e.preventDefault();if(!currentUser)return;const file=$("#avatar-file").files[0];let avatarUrl=profile.avatarUrl||"";status("#profile-status","Saving profile...");
 try{
  if(file){if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>3*1024*1024)throw new Error("Use a JPG, PNG, or WebP image under 3 MB.");const ref=storage.ref("social/avatars/"+currentUser.uid+"/avatar");await ref.put(file,{contentType:file.type});avatarUrl=await ref.getDownloadURL();}
  profile=Object.assign({},profile,{displayName:safeText($("#display-name").value,24),bio:safeText($("#bio").value,500),meet:safeText($("#meet").value,180),theme:$("#theme").value,backgroundUrl:safeText($("#background-url").value,500),avatarUrl:avatarUrl,updatedAt:firebase.database.ServerValue.TIMESTAMP});
  await db.ref("social/profiles/"+currentUser.uid).update(profile);renderProfile();status("#profile-status","Profile saved and published.");
 }catch(err){status("#profile-status",err.message||"Could not save profile.");}
});
$("#music-form").addEventListener("submit",async e=>{
 e.preventDefault();if(!currentUser)return;const file=$("#music-file").files[0],title=safeText($("#track-title").value,60);if(!file)return;
 if(file.type!=="audio/mpeg"&&!file.name.toLowerCase().endsWith(".mp3")){status("#music-status","Please choose an MP3 file.");return;}if(file.size>10*1024*1024){status("#music-status","MP3 must be 10 MB or smaller.");return;}
 const button=e.submitter;button.disabled=true;status("#music-status","Uploading MP3...");
 try{const id=crypto.randomUUID?crypto.randomUUID():Date.now().toString(36),ref=storage.ref("social/music/"+currentUser.uid+"/"+id+".mp3");await ref.put(file,{contentType:"audio/mpeg"});const url=await ref.getDownloadURL();await db.ref("social/tracks/"+currentUser.uid+"/"+id).set({title:title,url:url,path:ref.fullPath,createdAt:firebase.database.ServerValue.TIMESTAMP});$("#music-form").reset();await loadTracks();status("#music-status","Track uploaded to your profile.");}
 catch(err){status("#music-status",err.message||"Upload failed.");}finally{button.disabled=false;}
});
async function loadTracks(){
 const host=$("#tracks");host.replaceChildren();const snap=await db.ref("social/tracks/"+currentUser.uid).orderByChild("createdAt").once("value");
 if(!snap.exists()){host.textContent="No tracks uploaded yet.";host.className="tracks muted";return;}host.className="tracks";
 const entries=[];snap.forEach(c=>entries.unshift(Object.assign({id:c.key},c.val())));
 entries.forEach(track=>{const card=document.createElement("div");card.className="track";const title=document.createElement("strong");title.textContent=track.title||"Untitled track";const audio=document.createElement("audio");audio.controls=true;audio.preload="none";audio.src=track.url;const remove=document.createElement("button");remove.type="button";remove.textContent="REMOVE TRACK";remove.addEventListener("click",async()=>{if(!confirm("Remove this track from your profile?"))return;try{await storage.ref(track.path).delete();await db.ref("social/tracks/"+currentUser.uid+"/"+track.id).remove();await loadTracks();}catch(err){status("#music-status","Could not remove track: "+err.message);}});card.append(title,audio,remove);host.append(card);});
}
function startFeed(){
 if(postsRef)postsRef.off();postsRef=db.ref("social/posts").orderByChild("createdAt").limitToLast(40);
 postsRef.on("value",snap=>{const host=$("#posts");host.replaceChildren();if(!snap.exists()){host.textContent="No community posts yet. Start things off!";return;}
 const items=[];snap.forEach(c=>items.unshift(Object.assign({id:c.key},c.val())));
 items.forEach(post=>{const card=document.createElement("article");card.className="post";const head=document.createElement("div");head.className="post-head";const who=document.createElement("span");who.textContent=post.displayName||post.username||"Member";const time=document.createElement("time");time.textContent=post.createdAt?new Date(post.createdAt).toLocaleString():"JUST NOW";const body=document.createElement("p");body.textContent=post.text||"";head.append(who,time);card.append(head,body);const link=document.createElement("a");link.href="./profile.html?u="+encodeURIComponent(post.username||"");link.textContent="VIEW PROFILE ↗";card.append(link);host.append(card);});
 });
}
$("#post-form").addEventListener("submit",async e=>{e.preventDefault();if(!currentUser||!profile)return;const text=safeText($("#post-text").value,500);if(!text)return;const button=e.submitter;button.disabled=true;status("#feed-status","Publishing...");try{await db.ref("social/posts").push().set({uid:currentUser.uid,username:profile.username,displayName:profile.displayName,text:text,createdAt:firebase.database.ServerValue.TIMESTAMP});$("#post-text").value="";status("#feed-status","Posted to the community.");}catch(err){status("#feed-status","Could not post: "+err.message);}finally{button.disabled=false;}});
})();