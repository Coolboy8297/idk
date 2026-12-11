/* VEYΛORA DESKTOP shell — keeps the existing Firebase arcade modules intact */
(() => {
  "use strict";
  const $ = (s, r=document) => r.querySelector(s);
  const desktop = document.createElement("section");
  desktop.id = "veyaora-desktop";
  desktop.setAttribute("aria-label","VEYΛORA Desktop");
  desktop.innerHTML = `
    <div class="desk-wallpaper"></div>
    <header class="desk-topline"><div class="desk-brand"><span class="desk-brand-mark">V</span> VEYΛORA DESKTOP <span style="opacity:.45">/</span> SESSION 01</div><div class="desk-top-right"><span class="desk-vpn-state">VPN NOT CONNECTED</span><span id="desk-top-clock">--:--</span></div></header>
    <nav class="desk-icons" aria-label="Desktop applications">
      <button class="desk-icon" data-open-app="arcade"><span class="desk-icon-glyph">▦</span>Arcade</button>
      <button class="desk-icon" data-open-app="navigator"><span class="desk-icon-glyph">◎</span>Navigator</button>
      <button class="desk-icon" data-open-app="friends"><span class="desk-icon-glyph">♧</span>Friends</button>
      <button class="desk-icon" data-open-app="community"><span class="desk-icon-glyph">▤</span>Community</button>
      <button class="desk-icon" data-open-app="settings"><span class="desk-icon-glyph">⚙</span>Settings</button>
    </nav>
    <div class="desk-window" id="desk-window-arcade" data-app-window="arcade" style="z-index:2">
      <div class="desk-titlebar"><div class="desk-window-title"><span>▦</span> VEYΛORA Arcade</div><div class="desk-window-controls"><button data-minimize aria-label="Minimize">—</button><button data-maximize aria-label="Maximize">□</button><button class="desk-close" data-close aria-label="Close">×</button></div></div>
      <div class="desk-window-body arcade-body" id="desk-arcade-mount"></div>
    </div>
    <div class="desk-window" id="desk-window-navigator" data-app-window="navigator" hidden style="z-index:3">
      <div class="desk-titlebar"><div class="desk-window-title"><span>◎</span> VEYΛORA Navigator</div><div class="desk-window-controls"><button data-minimize aria-label="Minimize">—</button><button data-maximize aria-label="Maximize">□</button><button class="desk-close" data-close aria-label="Close">×</button></div></div>
      <div class="desk-window-body browser-body"><div class="desk-browser-toolbar"><button data-browser-back title="Back">←</button><button data-browser-home title="Home">⌂</button><input class="desk-address" id="desk-address" type="url" placeholder="Search or enter a website address"><button data-browser-go>GO ↗</button><button data-browser-external title="Open in a full browser tab">↗</button></div><div class="desk-browser-home" id="desk-browser-home"><div style="font:10px 'DM Mono',monospace;letter-spacing:2px;color:#76d8ff">VEYΛORA / NAVIGATOR</div><h2>Where to next?</h2><p>Enter a web address or search the web.</p><div class="desk-browser-links"><button data-quick-url="https://www.google.com">Google</button><button data-quick-url="https://www.wikipedia.org">Wikipedia</button><button data-quick-url="https://www.youtube.com">YouTube</button></div><p style="font-size:10px;margin-top:32px">Some websites block embedding. Use ↗ to open them in your normal browser.</p></div><iframe class="desk-browser-frame" id="desk-browser-frame" title="VEYΛORA remote browser" src="browser/remote.html" referrerpolicy="strict-origin"></iframe></div>
    </div>
    <div class="desk-window" data-app-window="about" hidden style="z-index:4"><div class="desk-titlebar"><div class="desk-window-title"><span>V</span> About VEYΛORA Desktop</div><div class="desk-window-controls"><button data-minimize>—</button><button data-maximize>□</button><button class="desk-close" data-close>×</button></div></div><div class="desk-window-body"><div class="desk-app-content"><p style="font:10px 'DM Mono',monospace;color:#7bdcff;letter-spacing:2px">SYSTEM INFORMATION</p><h2>VEYΛORA Desktop</h2><p>A desktop-style home for the VEYΛORA Arcade website. Existing player accounts, community chat, online presence, and game library remain powered by the original site.</p><div class="desk-app-grid"><div class="desk-app-tile"><span>▦</span><strong>Arcade</strong><small>Game library and launcher</small></div><div class="desk-app-tile"><span>◎</span><strong>Navigator</strong><small>Web content in an embedded frame where supported</small></div><div class="desk-app-tile"><span>♧</span><strong>Community</strong><small>Existing live chat and friends</small></div></div><p style="font-size:11px">VPN status is informational only. A website cannot turn on a device-wide VPN; use a trusted VPN app on the device for that.</p></div></div></div>
    <div class="desk-start-menu" id="desk-start-menu" hidden><div class="desk-start-heading"><strong>Applications</strong><small>VEYΛORA DESKTOP</small></div><div class="desk-start-grid"><button data-open-app="arcade"><span>▦</span><small>Arcade</small></button><button data-open-app="navigator"><span>◎</span><small>Navigator</small></button><button data-open-app="friends"><span>♧</span><small>Friends</small></button><button data-open-app="community"><span>▤</span><small>Community</small></button><button data-open-app="settings"><span>⚙</span><small>Settings</small></button><button data-open-app="about"><span>V</span><small>About</small></button></div></div>
    <footer class="desk-taskbar"><button class="desk-start" id="desk-start-button" aria-label="Start menu">V</button><span class="desk-taskbar-sep"></span><button data-open-app="arcade" title="Arcade">▦</button><button data-open-app="navigator" title="Navigator">◎</button><button data-open-app="community" title="Community">▤</button><button data-open-app="friends" title="Friends">♧</button><span class="desk-taskbar-sep"></span><div class="desk-tray"><span class="desk-vpn-label">VPN OFF</span><span id="desk-task-clock">--:--</span><button id="desk-about-button" title="About VEYΛORA">⋯</button></div></footer>
  `;
  document.body.appendChild(desktop);
  const home = $("#home-view");
  const originalMain = home && $(".main-shell", home);
  const arcadeMount = $("#desk-arcade-mount");
  if (originalMain && arcadeMount) arcadeMount.appendChild(originalMain);
  const appWindows = () => [...desktop.querySelectorAll("[data-app-window]")];
  let z = 10;
  function focus(win){ if(!win)return; z++; win.style.zIndex=String(z); }
  function openWindow(name){
    if(name==="friends"){ const b=$("#top-friends"); if(b)b.click(); return; }
    if(name==="community"){ const b=$("#top-chat"); if(b)b.click(); return; }
    if(name==="settings"){ const b=$("#top-settings"); if(b)b.click(); return; }
    const win=desktop.querySelector('[data-app-window="'+name+'"]');
    if(!win)return;
    win.hidden=false; win.classList.remove("minimized"); focus(win);
    const start=$("#desk-start-menu"); if(start)start.hidden=true;
  }
  function closeWindow(win){ if(!win)return; win.hidden=true; }
  desktop.addEventListener("click",e=>{
    const open=e.target.closest("[data-open-app]");
    if(open){openWindow(open.dataset.openApp);return;}
    const win=e.target.closest("[data-app-window]");
    if(win && !e.target.closest("button"))focus(win);
    if(e.target.closest("[data-close]")){closeWindow(e.target.closest("[data-app-window]"));return;}
    if(e.target.closest("[data-minimize]")){const w=e.target.closest("[data-app-window]");w.hidden=true;return;}
    if(e.target.closest("[data-maximize]")){const w=e.target.closest("[data-app-window]");w.classList.toggle("maximized");focus(w);return;}
    if(e.target.closest("#desk-start-button")){$("#desk-start-menu").hidden=!$("#desk-start-menu").hidden;return;}
    if(e.target.closest("#desk-about-button")){openWindow("about");return;}
    if(e.target.closest("[data-browser-home]")){ $("#desk-address").value="";$("#desk-browser-frame").contentWindow.postMessage({type:"veyaora-navigate",url:"https://www.google.com"},location.origin);return;}
    if(e.target.closest("[data-browser-go]"))navigate();
    if(e.target.closest("[data-browser-external]"))openExternal();
    const quick=e.target.closest("[data-quick-url]");if(quick){$("#desk-address").value=quick.dataset.quickUrl;navigate();}
    if(e.target.closest("[data-browser-back]")){$("#desk-browser-frame").contentWindow.postMessage({type:"veyaora-back"},location.origin);}
  });
  function normalizeUrl(value){
    let v=(value||"").trim();if(!v)return "";
    if(!/^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(v)){
      if(v.includes(".")&&!v.includes(" "))v="https://"+v;
      else v="https://www.google.com/search?q="+encodeURIComponent(v);
    }
    try{const u=new URL(v);if(!["http:","https:"].includes(u.protocol))return "";return u.href}catch(_){return ""}
  }
  function navigate(){
    const url=normalizeUrl($("#desk-address").value);if(!url){$("#desk-address").focus();return;}
    $("#desk-address").value=url;$("#desk-browser-home").hidden=true;$("#desk-browser-frame").hidden=false;
    $("#desk-browser-frame").contentWindow.postMessage({type:"veyaora-navigate",url},location.origin);
  }
  function openExternal(){const url=normalizeUrl($("#desk-address").value);if(url)window.open(url,"_blank","noopener,noreferrer");}
  $("#desk-address").addEventListener("keydown",e=>{if(e.key==="Enter")navigate()});
  window.addEventListener("message",e=>{if(e.origin===location.origin&&e.data&&e.data.type==="veyaora-address")$("#desk-address").value=e.data.url;});
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape")$("#desk-start-menu").hidden=true;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="l"&&desktop.classList.contains("active")){e.preventDefault();openWindow("navigator");$("#desk-address").focus();}
  });
  for(const win of appWindows()){
    const bar=$(".desk-titlebar",win);let drag=null;
    bar.addEventListener("pointerdown",e=>{
      if(e.target.closest("button")||win.classList.contains("maximized"))return;
      focus(win);const r=win.getBoundingClientRect();drag={x:e.clientX-r.left,y:e.clientY-r.top};bar.setPointerCapture(e.pointerId);
    });
    bar.addEventListener("pointermove",e=>{
      if(!drag)return;const x=Math.max(0,Math.min(innerWidth-win.offsetWidth,e.clientX-drag.x));const y=Math.max(38,Math.min(innerHeight-100,e.clientY-drag.y));
      win.style.left=x+"px";win.style.top=y+"px";win.style.transform="none";
    });
    bar.addEventListener("pointerup",()=>drag=null);bar.addEventListener("pointercancel",()=>drag=null);
  }
  function updateClock(){
    const now=new Date();const time=now.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"});
    $("#desk-top-clock").textContent=time;$("#desk-task-clock").textContent=time;
  }
  updateClock();setInterval(updateClock,15000);
  function sync(){
    const loggedIn=home && !home.hidden;
    desktop.classList.toggle("active",!!loggedIn);
    if(loggedIn){
      const arcade=desktop.querySelector('[data-app-window="arcade"]');
      if(arcade.hidden)arcade.hidden=false;
    }
  }
  if(home){
    new MutationObserver(sync).observe(home,{attributes:true,attributeFilter:["hidden","class","style"]});
    sync();
  }
  // Keep the original login and game views above the desktop shell.
  const login=$("#login-view");if(login)login.style.zIndex="9000";
  const game=$("#game-view");if(game)game.style.zIndex="1100";
  // The desktop replaces the old navigation rail, but the full original dashboard stays inside Arcade.
  const oldSidebar=$(".sidebar",home);if(oldSidebar)oldSidebar.style.display="none";
  // Preserve existing keyboard shortcut for community chat.
  document.addEventListener("keydown",e=>{if(e.key==="]"&&!e.repeat&&desktop.classList.contains("active")){const b=$("#top-chat");if(b)b.click();}});
})();