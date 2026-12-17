/* VEYΛORA ARCADE — console dashboard controller */
(() => {
  "use strict";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const GAME_URL = "eaglercraft/x1d8r4p6.html?v=26.2";
  const EXTRA_VERSIONS = [
    { version: "1.8.8", file: "b8t1f6j3.html", title: "Minecraft 1.8.8" },
    { version: "1.5.2", file: "z5w2c9h4.html", title: "Minecraft 1.5.2" },
    { version: "Beta 1.7.3", file: "n6c3w9y1.html", title: "Minecraft Beta 1.7.3" },
    { version: "Beta 1.3", file: "r4p7k2v8.html", title: "Minecraft Beta 1.3" },
    { version: "Indev", file: "h9j2m5q7.html", title: "Minecraft Indev" }
  ];
  const ALLOWED_PLAYERS = ["colton", "ethan", "john", "noah"];
  const AVATARS = ["V.", "⚡", "🎮", "👾", "🦊", "🚀", "🌙", "💠"];
  const store = {
    get(key, fallback) { try { const value = localStorage.getItem(key); return value === null ? fallback : JSON.parse(value); } catch (_) { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {} }
  };
  let activePlayer = "Colton";
  let currentView = "discover";
  let activeFilter = "all";
  let favoritesOnly = false;
  let favorites = store.get("veyaoraFavorites", []);
  let recentGames = store.get("veyaoraRecentGames", []);
  let activeGameUrl = GAME_URL;
  let activeGameTitle = "Eaglercraft 26.2";
  let gameTimeout = null;

  const profileKey = player => "veyaoraProfile_" + player.toLowerCase();
  const getProfile = player => {
    const saved = store.get(profileKey(player), {});
    return {
      displayName: typeof saved.displayName === "string" && saved.displayName.trim() ? saved.displayName.trim().slice(0, 18) : player,
      avatar: AVATARS.includes(saved.avatar) ? saved.avatar : player.charAt(0).toUpperCase()
    };
  };
  const saveProfile = (player, profile) => store.set(profileKey(player), profile);
  const profileClass = player => ({colton:"avatar-v",ethan:"avatar-e",john:"avatar-j",noah:"avatar-n"}[player.toLowerCase()] || "avatar-v");

  const login = $("#login-view");
  const home = $("#home-view");
  const gameScreen = $("#game-view");
  const loginForm = $("#login-form");
  const loginName = $("#login-name");
  const loginPassword = $("#login-password");
  const loginError = $("#login-error");
  const settingsDialog = $("#settings-dialog");
  const friendsDialog = $("#friends-dialog");
  const announcementDialog = $("#december-overhaul-dialog");
  const communityDialog = $("#community-dialog");
  const profileMenu = $("#profile-menu");
  const supabase = window.veyaoraSupabase || null;
  let arcadeAuthUser = null;
  let communityDb = null;
  let communityUser = null;
  let communityPresenceRef = null;
  let deviceKicked = false;
  let communityMessagesRef = null;
  let phoneRepliesRef = null;
  const privatePhoneReplies = new Map();
  let phoneRepliesInitializing = true;
  let communityReady = null;
  let lastCommunitySend = 0;
  let notificationRef = null;
  let notificationInitializing = true;
  const knownMessageIds = new Set();
  const pendingMessageNotifications = new Map();
  let unreadCommunityMessages = 0;
  let onlinePresenceRef = null;
  let incomingCallsRef = null;
  let activeCall = null;
  const incomingCommunityCalls = new Map();



  function showLogin() {
    home.hidden = true;
    gameScreen.hidden = true;
    login.hidden = false;
    loginError.textContent = "";
    loginPassword.value = "";
    document.body.style.overflow = "";
  }
  function showHome() {
    login.hidden = true;
    gameScreen.hidden = true;
    home.hidden = false;
    document.body.style.overflow = "";
    closeOverlays();
    applyProfileToUI();
    setView("discover");
    if (announcementDialog && sessionStorage.getItem("veyaoraDecemberOverhaulNotice") !== "shown") {
      sessionStorage.setItem("veyaoraDecemberOverhaulNotice", "shown");
      openDialog(announcementDialog);
    }
  }


  function refreshProfilePicker() {
    $$(".profile-choice").forEach(button => {
      const player = button.dataset.player;
      const profile = getProfile(player);
      const avatar = $(".avatar", button);
      const name = $("span:last-child", button);
      if (avatar) {
        avatar.textContent = profile.avatar;
        avatar.className = "avatar " + profileClass(player);
        if (AVATARS.includes(profile.avatar) && profile.avatar.length > 1) avatar.classList.add("avatar-custom");
      }
      if (name) name.textContent = profile.displayName;
    });
  }

  function setPlayerSelection(player) {
    loginName.value = player;
    $$(".profile-choice").forEach(button => {
      const selected = button.dataset.player.toLowerCase() === player.toLowerCase();
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }
  $$(".profile-choice").forEach(button => button.addEventListener("click", () => setPlayerSelection(button.dataset.player)));
  loginName.addEventListener("input", () => {
    $$(".profile-choice").forEach(button => {
      const selected = button.dataset.player.toLowerCase() === loginName.value.trim().toLowerCase();
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  });
  const requestPanel = $("#account-request-panel");
  const requestStatus = $("#account-request-status");
  $("#open-account-request").addEventListener("click", () => {
    loginForm.hidden = true;
    requestPanel.hidden = false;
    requestStatus.textContent = "";
    $("#request-name").focus();
  });
  $("#back-to-login").addEventListener("click", () => {
    requestPanel.hidden = true;
    loginForm.hidden = false;
    loginError.textContent = "";
    loginName.focus();
  });
  $("#submit-account-request").addEventListener("click", async () => {
    const name = $("#request-name").value.trim();
    const requestedUsername = $("#request-username").value.trim().toLowerCase();
    const invitedBy = $("#request-inviter").value.trim();
    if (name.length < 2 || name.length > 30 ||
        !/^[a-z0-9_]{3,20}$/.test(requestedUsername) ||
        invitedBy.length < 2 || invitedBy.length > 30) {
      requestStatus.textContent = "CHECK YOUR NAME, USERNAME, AND INVITER. USERNAMES MUST BE 3–20 LETTERS, NUMBERS, OR UNDERSCORES.";
      return;
    }
    if (!supabase) {
      requestStatus.textContent = "SUPABASE IS NOT CONFIGURED YET. PLEASE TRY AGAIN LATER.";
      return;
    }
    const submit = $("#submit-account-request");
    submit.disabled = true;
    requestStatus.textContent = "SENDING REQUEST...";
    try {
      const { error } = await supabase.from("arcade_account_requests").insert({
        name, requested_username: requestedUsername, invited_by: invitedBy
      });
      if (error) throw error;
      requestStatus.textContent = "REQUEST RECEIVED. THE SITE OWNER WILL REVIEW IT.";
      $("#request-name").value = "";
      $("#request-username").value = "";
      $("#request-inviter").value = "";
    } catch (error) {
      requestStatus.textContent = error?.code === "23505"
        ? "THAT USERNAME HAS ALREADY BEEN REQUESTED. TRY ANOTHER."
        : "COULDN’T SEND THE REQUEST. PLEASE TRY AGAIN LATER.";
    } finally {
      submit.disabled = false;
    }
  });

  async function checkArcadeAdmin() {
    const button = $("#open-account-inbox");
    if (!button || !supabase || !arcadeAuthUser) return;
    try {
      const { data, error } = await supabase.rpc("is_arcade_admin");
      button.hidden = Boolean(error || data !== true);
    } catch (_) {
      button.hidden = true;
    }
  }

  async function loadAccountRequests() {
    const host = $("#account-request-list");
    const status = $("#account-inbox-status");
    if (!host || !supabase) return;
    host.replaceChildren();
    status.textContent = "LOADING…";
    const { data, error } = await supabase.from("arcade_account_requests")
      .select("id,name,requested_username,invited_by,created_at,status")
      .eq("status", "pending").order("created_at", { ascending: true });
    if (error) {
      status.textContent = "COULDN’T LOAD REQUESTS. CHECK ADMIN ACCESS AND DATABASE SETUP.";
      return;
    }
    if (!data?.length) {
      host.textContent = "No pending account requests.";
      status.textContent = "";
      return;
    }
    data.forEach(request => {
      const card = document.createElement("article");
      card.className = "friend-entry";
      const details = document.createElement("div");
      details.style.flex = "1";
      const title = document.createElement("strong");
      title.textContent = request.name + "  ·  @" + request.requested_username;
      const meta = document.createElement("small");
      meta.textContent = "Invited by " + request.invited_by;
      const date = document.createElement("small");
      date.textContent = new Date(request.created_at).toLocaleString();
      details.append(title, meta, date);
      const actions = document.createElement("div");
      actions.className = "friend-actions";
      ["approved", "rejected"].forEach(decision => {
        const button = document.createElement("button");
        button.className = "person-action";
        button.textContent = decision.toUpperCase();
        button.addEventListener("click", async () => {
          button.disabled = true;
          if (decision === "approved") {
            status.textContent = "CREATING ARCADE ACCOUNT…";
            try {
              const { data: result, error: invokeError } = await supabase.functions.invoke(
                "arcade-create-approved-account",
                { body: { request_id: request.id } }
              );
              if (invokeError) throw invokeError;
              if (!result?.success || !result?.temporary_password) {
                throw new Error(result?.error || "Account creation failed.");
              }
              const credential = document.createElement("section");
              credential.className = "account-credential";
              const heading = document.createElement("strong");
              heading.textContent = "ACCOUNT CREATED — COPY THIS TEMPORARY PASSWORD";
              const username = document.createElement("p");
              username.textContent = "Username: " + result.username;
              const password = document.createElement("code");
              password.textContent = result.temporary_password;
              const copy = document.createElement("button");
              copy.className = "person-action";
              copy.textContent = "COPY PASSWORD";
              copy.addEventListener("click", async () => {
                try {
                  await navigator.clipboard.writeText(result.temporary_password);
                  copy.textContent = "COPIED";
                } catch (_) {
                  copy.textContent = "SELECT AND COPY THE PASSWORD";
                }
              });
              const warning = document.createElement("small");
              warning.textContent = "Give this password to the new player securely. They will be asked to choose a new password at first sign-in. This password will not be shown again.";
              credential.append(heading, username, password, copy, warning);
              status.replaceChildren(credential);
              await loadAccountRequests();
              status.append(credential);
            } catch (error) {
              status.textContent = "COULDN’T CREATE ACCOUNT: " + (error?.message || "Please try again.");
              button.disabled = false;
            }
            return;
          }
          const { error: updateError } = await supabase.from("arcade_account_requests")
            .update({ status: "rejected", reviewed_by: arcadeAuthUser.id, reviewed_at: new Date().toISOString() })
            .eq("id", request.id).eq("status", "pending");
          if (updateError) {
            status.textContent = "COULDN’T UPDATE THIS REQUEST: " + updateError.message;
            button.disabled = false;
            return;
          }
          status.textContent = "REQUEST REJECTED.";
          await loadAccountRequests();
        });
        actions.append(button);
      });
      card.append(details, actions);
      host.append(card);
    });
    status.textContent = "APPROVING A REQUEST CREATES ITS ARCADE LOGIN AUTOMATICALLY.";
  }

  $("#open-account-inbox")?.addEventListener("click", async () => {
    profileMenu.hidden = true;
    openDialog($("#account-inbox-dialog"));
    await loadAccountRequests();
  });

  loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    const submitted = loginName.value.trim().toLowerCase();
    const email = submitted + "@arcade.veyaora.app";
    const password = loginPassword.value;
    if (!/^[a-z0-9_]{3,20}$/.test(submitted) || !password) {
      loginError.textContent = "ENTER YOUR USERNAME AND PASSWORD.";
      return;
    }
    if (!supabase) {
      loginError.textContent = "SUPABASE IS NOT CONFIGURED. CHECK THE WEBSITE SETUP.";
      return;
    }
    const submit = loginForm.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    loginError.textContent = "SIGNING IN…";
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });
      if (error) throw error;
      const metadataName = String(data.user?.user_metadata?.username || submitted).toLowerCase();
      if (metadataName !== submitted) {
        await supabase.auth.signOut();
        throw new Error("That account's username metadata does not match the login name.");
      }
      if (data.user?.user_metadata?.must_change_password === true) {
        const newPassword = window.prompt("FIRST SIGN-IN: Choose a new password (at least 8 characters).");
        if (!newPassword || newPassword.length < 8) {
          await supabase.auth.signOut();
          throw new Error("You must choose a new password of at least 8 characters before entering the Arcade.");
        }
        const { error: passwordError } = await supabase.auth.updateUser({
          password: newPassword,
          data: { must_change_password: false }
        });
        if (passwordError) {
          await supabase.auth.signOut();
          throw new Error("Could not save your new password: " + passwordError.message);
        }
      }
      arcadeAuthUser = data.user;
      activePlayer = metadataName.charAt(0).toUpperCase() + metadataName.slice(1);
      deviceKicked = false;
      loginPassword.value = "";
      await checkArcadeAdmin();
      showHome();
      updateCommunityPresence();
    } catch (error) {
      loginError.textContent = error?.message || "SIGN IN FAILED. CHECK YOUR USERNAME AND PASSWORD.";
      loginPassword.value = "";
      loginPassword.focus();
    } finally {
      if (submit) submit.disabled = false;
    }
  });

  function applyProfileToUI() {
    const profile = getProfile(activePlayer);
    const initial = profile.avatar || activePlayer.charAt(0).toUpperCase();
    const elements = [$("#sidebar-avatar"), $("#top-avatar"), $("#profile-edit-avatar")];
    elements.forEach(el => {
      if (!el) return;
      el.textContent = initial;
      el.className = "avatar " + profileClass(activePlayer);
      if (AVATARS.includes(initial) && initial.length > 1) el.classList.add("avatar-custom");
    });
    ["#sidebar-username", "#top-username", "#welcome-username", "#profile-edit-name"].forEach(selector => {
      const el = $(selector);
      if (el) el.textContent = profile.displayName;
    });
    const displayInput = $("#display-name-input");
    if (displayInput) displayInput.value = profile.displayName;
    const footer = $("#footer-player");
    if (footer) footer.textContent = "PLAYER / " + profile.displayName.toUpperCase();
    $$("#avatar-options button").forEach(button => button.classList.toggle("selected", button.dataset.avatar === initial));
  }

  function setView(view) {
    currentView = view;
    $$(".nav-item[data-view]").forEach(button => button.classList.toggle("active", button.dataset.view === view));
    const crumb = $("#breadcrumb-current");
    const heading = $("#library-heading");
    const librarySection = $("#library-section");
    const hero = $(".hero-card");
    const continueSection = $(".continue-section");
    const titleMap = {discover:"HOME", library:"GAME LIBRARY", favorites:"FAVORITES"};
    if (crumb) crumb.textContent = titleMap[view] || "HOME";
    if (heading) heading.innerHTML = view === "favorites" ? 'Your favorites<span class="accent-dot">.</span>' : 'Game library<span class="accent-dot">.</span>';
    if (hero) hero.hidden = view !== "discover";
    if (continueSection) continueSection.hidden = view === "favorites";
    if (librarySection) librarySection.hidden = view === "discover";
    if (view === "favorites") {
      favoritesOnly = true;
      updateFavoriteFilterButton();
    } else if (view !== "favorites") {
      favoritesOnly = false;
      updateFavoriteFilterButton();
    }
    applyGameFilters();
    if (view !== "discover") librarySection?.scrollIntoView({behavior:document.body.classList.contains("reduce-motion") ? "auto" : "smooth", block:"start"});
    else window.scrollTo({top:0,behavior:document.body.classList.contains("reduce-motion") ? "auto" : "smooth"});
  }
  $$("[data-view]").forEach(button => button.addEventListener("click", () => setView(button.dataset.view)));
  $("#hero-library").addEventListener("click", () => setView("library"));

  function gameCards() {
    return $$(".game-card[data-game]");
  }
  function updateFavoriteButtons() {
    $$("[data-favorite]").forEach(button => {
      const yes = favorites.includes(button.dataset.favorite);
      button.classList.toggle("is-favorite", yes);
      button.textContent = yes ? "♥" : "♡";
      button.setAttribute("aria-pressed", String(yes));
    });
  }
  function updateFavoriteFilterButton() {
    const button = $("#show-favorites");
    if (!button) return;
    button.classList.toggle("active", favoritesOnly);
    button.setAttribute("aria-pressed", String(favoritesOnly));
  }
  function applyGameFilters() {
    const query = ($("#game-search")?.value || "").trim().toLowerCase();
    let visible = 0;
    gameCards().forEach(card => {
      const matchesQuery = !query || (card.dataset.game + " " + card.textContent).toLowerCase().includes(query);
      const matchesCategory = activeFilter === "all" || card.dataset.category === activeFilter;
      const favKey = card.querySelector("[data-favorite]")?.dataset.favorite;
      const matchesFavorite = !favoritesOnly || favorites.includes(favKey);
      const show = matchesQuery && matchesCategory && matchesFavorite;
      card.hidden = !show;
      if (show) visible++;
    });
    const noGames = $("#no-games");
    if (noGames) noGames.hidden = visible > 0;
    const count = $("#library-count");
    if (count) count.textContent = String(visible).padStart(2, "0");
    const extras = $("#other-versions-section");
    if (extras) {
      const extraCards = $$(".extra-version-card", extras);
      extraCards.forEach(card => {
        const title = card.dataset.game || card.textContent;
        card.hidden = !!query && !title.toLowerCase().includes(query);
      });
      extras.hidden = extraCards.length === 0 || !extraCards.some(card => !card.hidden);
    }
  }
  $("#game-search").addEventListener("input", applyGameFilters);
  $$(".filter-button").forEach(button => button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    $$(".filter-button").forEach(item => item.classList.toggle("active", item === button));
    applyGameFilters();
  }));
  $("#reset-search").addEventListener("click", () => {
    $("#game-search").value = "";
    activeFilter = "all";
    favoritesOnly = false;
    $$(".filter-button").forEach(button => button.classList.toggle("active", button.dataset.filter === "all"));
    updateFavoriteFilterButton();
    applyGameFilters();
  });
  $$("[data-favorite]").forEach(button => button.addEventListener("click", () => {
    const key = button.dataset.favorite;
    favorites = favorites.includes(key) ? favorites.filter(item => item !== key) : [...favorites, key];
    store.set("veyaoraFavorites", favorites);
    updateFavoriteButtons();
    applyGameFilters();
  }));
  $("#show-favorites")?.addEventListener("click", () => {
    favoritesOnly = !favoritesOnly;
    updateFavoriteFilterButton();
    applyGameFilters();
  });

  function rememberRecent(title, url, mark, kind = "local") {
    recentGames = [{title,url,mark,kind}, ...recentGames.filter(game => game.title !== title)].slice(0,8);
    store.set("veyaoraRecentGames", recentGames);
    renderRecents();
  }
  function renderRecents() {
    const container = $("#recent-games");
    container.replaceChildren();
    if (!recentGames.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No recent sessions yet. Launch a game and it will show up here.";
      container.appendChild(empty);
      return;
    }
    recentGames.slice(0,4).forEach(game => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "recent-game";
      const art = document.createElement("span");
      art.className = "recent-art";
      art.textContent = game.mark || "V.";
      const copy = document.createElement("span");
      copy.className = "recent-copy";
      const title = document.createElement("strong");
      title.textContent = game.title;
      const hint = document.createElement("small");
      hint.textContent = "PLAY AGAIN ↗";
      copy.append(title,hint);
      button.append(art,copy);
      button.addEventListener("click", () => launchGame(game.url, game.title, game.kind));
      container.appendChild(button);
    });
  }
  $("#clear-recent").addEventListener("click", () => {
    recentGames = [];
    store.set("veyaoraRecentGames", recentGames);
    renderRecents();
  });

  function bindGameChatHotkey() {
    try {
      const frameDoc = $("#game-frame").contentDocument;
      if (!frameDoc || frameDoc.__veyaoraChatHotkeyBound) return;
      frameDoc.__veyaoraChatHotkeyBound = true;
      frameDoc.addEventListener("keydown",event => {
        if (event.key === "]" && !event.repeat) {
          event.preventDefault();
          event.stopPropagation();
          toggleCommunityChat();
        }
      },true);
    } catch (_) { /* Cross-origin game frames cannot expose their keyboard events. */ }
  }

  function toggleCommunityChat() {
    if (communityDialog && !communityDialog.hidden) closeOverlays();
    else openCommunityChat();
  }

  function launchGame(url, title, kind = "local") {
    if (kind === "external") {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    activeGameUrl = url;
    activeGameTitle = title;
    $("#game-title").textContent = title;
    $("#game-frame").title = title;
    $("#loader-text").textContent = "STARTING " + title.toUpperCase();
    $("#game-loader").hidden = false;
    $("#game-frame").classList.remove("loaded");
    gameScreen.hidden = false;
    home.hidden = true;
    document.body.style.overflow = "hidden";
    updateCommunityPresence();
    if (gameTimeout) window.clearTimeout(gameTimeout);
    gameTimeout = window.setTimeout(() => {
      if (!$("#game-frame").classList.contains("loaded")) $("#loader-text").textContent = "STILL LOADING · CHECK THE GAME WINDOW";
    }, 12000);
    $("#game-frame").onload = () => {
      $("#game-frame").classList.add("loaded");
      $("#game-loader").hidden = true;
      bindGameChatHotkey();
      if (gameTimeout) window.clearTimeout(gameTimeout);
      $("#status-text").textContent = "GAME ACTIVE";
    };
    $("#game-frame").onerror = () => {
      $("#loader-text").textContent = "GAME COULD NOT LOAD · TRY RELOAD";
      $("#game-loader").hidden = false;
      if (gameTimeout) window.clearTimeout(gameTimeout);
    };
    if ($("#game-frame").getAttribute("src") !== url) $("#game-frame").src = url;
    else {
      try { $("#game-frame").contentWindow.location.reload(); }
      catch (_) { $("#game-frame").src = url; }
    }
    rememberRecent(title,url,title.toLowerCase().includes("neon") ? "NR" : title.slice(0,2).toUpperCase(),kind);
  }
  $("#play-btn").addEventListener("click", () => launchGame(GAME_URL,"Eaglercraft 26.2"));
  $$("[data-launch]").forEach(button => button.addEventListener("click", () => {
    const key = button.dataset.launch;
    const routes = {
      eaglercraft: {url:GAME_URL,title:"Eaglercraft 26.2",kind:"local"},
      neon: {url:"neon-runner/p8h4z7m2.html",title:"Neon Runner",kind:"local"},
      yippie: {url:"games/new-game/c3y6t1w8.html",title:"Yippie",kind:"local"},
      "last-signal": {url:"the-last-signal/dist/y7b1n5q9.html",title:"The Last Signal",kind:"local"},
      "project-echo": {url:"project%20echo/w2r7j4k8.html",title:"PROJECT: ECHO",kind:"local"},
      "hollow-shift": {url:"games/hollow-shift/hollow_shift.html",title:"Hollow Shift",kind:"local"},
      android: {url:"https://github.com/Z3BOS/afterburner",title:"Android Lab",kind:"external"},
      xbox: {url:"/idk/xbox360/g5w9c4v7.html",title:"VEYΛORA Xbox Lab",kind:"local"},
      ssf2: {url:"t4x8p2h6.html?v=1",title:"Super Smash Flash 2 · Ruffle",kind:"local"}
    };
    const route = routes[key];
    if (route) launchGame(route.url,route.title,route.kind);
  }));
  function renderExtraVersions() {
    const section = $("#other-versions-section");
    const grid = $("#other-versions-grid");
    if (!section || !grid) return;
    grid.replaceChildren();
    EXTRA_VERSIONS.forEach((entry,index) => {
      const card = document.createElement("article");
      card.className = "game-card extra-version-card";
      card.dataset.game = entry.title || ("Eaglercraft " + entry.version);
      const art = document.createElement("div");
      art.className = "game-art art-eagler";
      const chip = document.createElement("span");
      chip.className = "art-chip";
      chip.textContent = "EXTRA BUILD";
      const number = document.createElement("div");
      number.className = "art-title";
      number.textContent = entry.version;
      const foot = document.createElement("span");
      foot.className = "art-foot";
      foot.textContent = "EAGLERCRAFT / " + entry.version;
      art.append(chip,number,foot);
      const info = document.createElement("div");
      info.className = "game-info";
      const meta = document.createElement("div");
      meta.className = "game-meta";
      const status = document.createElement("span");
      status.className = "available-dot";
      status.textContent = "● CONFIGURED BUILD";
      meta.appendChild(status);
      const title = document.createElement("h3");
      title.textContent = entry.title || ("Eaglercraft " + entry.version);
      const description = document.createElement("p");
      description.textContent = "Launch this alternate build in its own game window.";
      const launch = document.createElement("button");
      launch.type = "button";
      launch.className = "button button-card";
      launch.innerHTML = 'LAUNCH VERSION <span>↗</span>';
      launch.addEventListener("click", () => launchGame(entry.url || ("eaglercraft/" + entry.file),entry.title || ("Eaglercraft " + entry.version)));
      info.append(meta,title,description,launch);
      card.append(art,info);
      grid.appendChild(card);
    });
    section.hidden = false;
  }

  function openDialog(dialog) {
    closeProfileMenu();
    if (dialog) {
      dialog.hidden = false;
      const close = $("[data-close-dialog]",dialog);
      close?.focus();
    }
  }
  function closeOverlays() {
    [settingsDialog,friendsDialog,announcementDialog,communityDialog].forEach(dialog => { if (dialog) dialog.hidden = true; });
    if (communityMessagesRef) communityMessagesRef.off("value");
    closeProfileMenu();
  }

  function updateChatUnreadUI() {
    [$("#top-chat"),$("#nav-community")].forEach(button => {
      if (!button) return;
      let badge = $(".chat-unread-badge",button);
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "chat-unread-badge";
        button.appendChild(badge);
      }
      badge.textContent = unreadCommunityMessages > 99 ? "99+" : String(unreadCommunityMessages);
      badge.hidden = unreadCommunityMessages === 0;
      button.classList.toggle("has-unread",unreadCommunityMessages > 0);
    });
  }

  function showChatNotification(message) {
    if (communityDialog && !communityDialog.hidden) return;
    unreadCommunityMessages++;
    updateChatUnreadUI();
    const profile = getProfile(activePlayer);
    if (message.uid === communityUser?.uid) return;
    const host = $("#chat-notification-stack");
    if (host) {
      const toast = document.createElement("button");
      toast.type = "button";
      toast.className = "chat-notification-toast";
      const title = document.createElement("strong");
      title.textContent = String(message.name || "Player").slice(0,18) + " sent a message";
      const body = document.createElement("span");
      body.textContent = String(message.text || "").slice(0,100);
      toast.append(title,body);
      toast.addEventListener("click",() => { openCommunityChat(); });
      host.appendChild(toast);
      window.setTimeout(() => toast.remove(),6500);
    }
    if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
      try {
        const notification = new Notification("VEYΛORA · " + String(message.name || "Player").slice(0,18), {
          body:String(message.text || "New community message").slice(0,120),
          tag:"veyaora-community-chat",
          silent:true
        });
        notification.onclick = () => { window.focus(); openCommunityChat(); notification.close(); };
      } catch (_) {}
    }
  }

  function isRecentCommunityNotification(message) {
    const createdAt = Number(message?.createdAt);
    if (!Number.isFinite(createdAt) || createdAt <= 0) return false;
    const age = Date.now() - createdAt;
    return age >= -5000 && age <= 30000;
  }

  function watchCommunityNotifications() {
    if (!communityDb || notificationRef) return;
    notificationInitializing = true;
    notificationRef = communityDb.ref("community/messages").limitToLast(50);
    notificationRef.on("child_added",snapshot => {
      if (notificationInitializing) {
        pendingMessageNotifications.set(snapshot.key,snapshot.val() || {});
        return;
      }
      if (knownMessageIds.has(snapshot.key)) return;
      knownMessageIds.add(snapshot.key);
      const message = snapshot.val() || {};
      if (message.uid !== communityUser?.uid && isRecentCommunityNotification(message)) {
        showChatNotification(message);
      }
    });
    notificationRef.once("value").then(snapshot => {
      snapshot.forEach(child => knownMessageIds.add(child.key));
      notificationInitializing = false;
      pendingMessageNotifications.forEach((message,id) => {
        if (!knownMessageIds.has(id)) {
          knownMessageIds.add(id);
          if (message.uid !== communityUser?.uid && isRecentCommunityNotification(message)) {
            showChatNotification(message);
          }
        }
      });
      pendingMessageNotifications.clear();
    }).catch(() => { notificationInitializing = false; });
  }
  function watchPhoneReplies() {
    if (!communityDb || !communityUser || phoneRepliesRef) return;
    phoneRepliesInitializing = true;
    phoneRepliesRef = communityDb.ref("phoneReplies/" + communityUser.uid).limitToLast(50);
    phoneRepliesRef.on("child_added",snapshot => {
      const reply = snapshot.val() || {};
      privatePhoneReplies.set(snapshot.key,reply);
      if (!phoneRepliesInitializing) {
        showChatNotification({
          uid:reply.ownerUid || "",
          name:reply.senderName || "You",
          text:"Private reply: " + String(reply.text || "").slice(0,260),
          createdAt:reply.createdAt
        });
        if (communityMessagesRef) communityMessagesRef.once("value").then(renderCommunityMessages).catch(()=>{});
      }
    });
    phoneRepliesRef.once("value").then(snapshot => {
      snapshot.forEach(child => privatePhoneReplies.set(child.key,child.val() || {}));
      phoneRepliesInitializing = false;
      if (communityMessagesRef) communityMessagesRef.once("value").then(renderCommunityMessages).catch(()=>{});
    }).catch(() => { phoneRepliesInitializing = false; });
  }

  function closeProfileMenu() { if (profileMenu) profileMenu.hidden = true; }
  $$("[data-close-dialog]").forEach(button => button.addEventListener("click",closeOverlays));
  [settingsDialog,friendsDialog,announcementDialog,communityDialog].forEach(dialog => dialog?.addEventListener("click",event => { if (event.target === dialog) closeOverlays(); }));
  window.addEventListener("keydown",event => {
    const target = event.target;
    const typing = target && (target.matches?.("input,textarea,select,[contenteditable='true']") || target.isContentEditable);
    const chatKey = event.key === "]" || event.code === "BracketRight";
    if (chatKey && !event.repeat && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      event.stopPropagation();
      toggleCommunityChat();
      return;
    }
    if (event.key === "Escape") {
      closeOverlays();
      if (!gameScreen.hidden) exitGame();
    }
  }, true);
  $("#nav-friends").addEventListener("click",() => openDialog(friendsDialog));
  $("#top-friends").addEventListener("click",() => openDialog(friendsDialog));
  $("#nav-community").addEventListener("click",openCommunityChat);
  $("#top-chat").addEventListener("click",openCommunityChat);
  $("#nav-settings").addEventListener("click",() => openDialog(settingsDialog));
  $("#top-settings").addEventListener("click",() => openDialog(settingsDialog));
  $("#network-settings-button")?.addEventListener("click",() => openDialog(settingsDialog));
  $("#network-friends-button")?.addEventListener("click",() => openDialog(friendsDialog));
  $("#sidebar-profile").addEventListener("click",() => { profileMenu.hidden = !profileMenu.hidden; });
  $("#top-profile").addEventListener("click",() => { profileMenu.hidden = !profileMenu.hidden; });
  $("#edit-profile").addEventListener("click",() => { openDialog(settingsDialog); selectSettingsTab("profile"); });
  $("#open-profile-settings").addEventListener("click",() => { openDialog(settingsDialog); selectSettingsTab("profile"); });
  $("#profile-signout").addEventListener("click",signOut);
  $("#sign-out").addEventListener("click",signOut);
  async function openCommunityChat() {
    closeOverlays();
    communityDialog.hidden = false;
    if ("Notification" in window && Notification.permission === "default") {
      try { await Notification.requestPermission(); } catch (_) {}
    }
    unreadCommunityMessages = 0;
    updateChatUnreadUI();
    const status = $("#community-chat-status");
    const input = $("#community-chat-input");
    const send = $("#community-send");
    if (!communityReady) {
      status.textContent = "COMMUNITY CHAT NEEDS FIREBASE CONFIGURATION.";
      return;
    }
    status.textContent = "CONNECTING TO COMMUNITY...";
    try {
      await communityReady;
      if (!communityDb || !communityUser) throw new Error("Community service is not connected.");
      status.textContent = "CONNECTED · LIVE MESSAGES";
      input.disabled = false;
      send.disabled = false;
      if (!communityMessagesRef) communityMessagesRef = communityDb.ref("community/messages").limitToLast(50);
      communityMessagesRef.off("value");
      communityMessagesRef.on("value", snapshot => renderCommunityMessages(snapshot));
    } catch (error) {
      status.textContent = error && error.message ? error.message.toUpperCase() : "COMMUNITY CONNECTION FAILED.";
      input.disabled = true;
      send.disabled = true;
    }
  }

  function renderCommunityMessages(snapshot) {
    const list = $("#community-messages");
    if (!list) return;
    list.replaceChildren();
    if (!snapshot || !snapshot.exists()) {
      const empty = document.createElement("p");
      empty.className = "community-empty";
      empty.textContent = "No public messages yet.";
      list.appendChild(empty);
    } else {
      snapshot.forEach(child => {
        const message = child.val() || {};
        const row = document.createElement("article");
        row.className = "community-message";
        const meta = document.createElement("div");
        meta.className = "community-message-meta";
        const author = document.createElement("strong");
        author.textContent = String(message.name || "Player").slice(0,18);
        const time = document.createElement("time");
        const stamp = Number(message.createdAt);
        time.textContent = Number.isFinite(stamp) && stamp > 0 ? new Date(stamp).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}) : "JUST NOW";
        const body = document.createElement("p");
        body.textContent = String(message.text || "").slice(0,300);
        meta.append(author,time);
        row.append(meta,body);
        list.appendChild(row);
      });
    }
    privatePhoneReplies.forEach(reply => {
      const row = document.createElement("article");
      row.className = "community-message";
      row.style.borderLeft = "2px solid var(--accent)";
      const meta = document.createElement("div");
      meta.className = "community-message-meta";
      const author = document.createElement("strong");
      author.textContent = String(reply.senderName || "You").slice(0,18) + " · PRIVATE REPLY";
      const time = document.createElement("time");
      const stamp = Number(reply.createdAt);
      time.textContent = Number.isFinite(stamp) && stamp > 0 ? new Date(stamp).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}) : "JUST NOW";
      const body = document.createElement("p");
      body.textContent = String(reply.text || "").slice(0,300);
      meta.append(author,time);
      row.append(meta,body);
      list.appendChild(row);
    });
    list.scrollTop = list.scrollHeight;
  }


  async function handleKickoffAccountCommand() {
    if (activePlayer.toLowerCase() !== "colton") {
      $("#community-chat-status").textContent = "THIS COMMAND IS OWNER-ONLY.";
      return;
    }
    const password = window.prompt("OWNER PASSWORD");
    if (password === null) return;
    if (password !== "12345") {
      $("#community-chat-status").textContent = "INCORRECT OWNER PASSWORD.";
      return;
    }
    if (!communityDb || !communityUser) {
      $("#community-chat-status").textContent = "FIREBASE IS NOT CONNECTED.";
      return;
    }

    try {
      $("#community-chat-status").textContent = "LOADING CONNECTED DEVICES...";
      const snapshot = await communityDb.ref("presence/veyaora").once("value");
      const accounts = new Map();
      snapshot.forEach(child => {
        const device = child.val() || {};
        if (!isPresenceActive(device)) return;
        const account = ALLOWED_PLAYERS.find(name => name.toLowerCase() === String(device.player || "").toLowerCase());
        if (!account) return;
        if (!accounts.has(account)) accounts.set(account, []);
        accounts.get(account).push({uid:child.key,device});
      });

      const names = Array.from(accounts.keys()).sort((a,b) => a.localeCompare(b));
      if (!names.length) {
        $("#community-chat-status").textContent = "NO CONNECTED DEVICES FOUND.";
        return;
      }
      const accountList = names.map((name,index) => (index + 1) + ". " + name + " (" + accounts.get(name).length + " device(s))").join("\n");
      const accountChoice = window.prompt("CHOOSE AN ACCOUNT:\n" + accountList + "\n\nENTER THE NUMBER");
      if (accountChoice === null) return;
      const accountIndex = Number.parseInt(accountChoice,10) - 1;
      if (!Number.isInteger(accountIndex) || accountIndex < 0 || accountIndex >= names.length) {
        $("#community-chat-status").textContent = "INVALID ACCOUNT SELECTION.";
        return;
      }

      const selectedAccount = names[accountIndex];
      const devices = accounts.get(selectedAccount);
      const deviceList = devices.map((entry,index) => {
        const name = String(entry.device.name || entry.device.player || selectedAccount).slice(0,24);
        const activity = String(entry.device.activity || "In Arcade").slice(0,40);
        return (index + 1) + ". " + name + " — " + activity + " [..." + entry.uid.slice(-6) + "]";
      }).join("\n");
      const deviceChoice = window.prompt("CHOOSE A DEVICE FOR " + selectedAccount.toUpperCase() + ":\n" + deviceList + "\n\nENTER THE NUMBER");
      if (deviceChoice === null) return;
      const deviceIndex = Number.parseInt(deviceChoice,10) - 1;
      if (!Number.isInteger(deviceIndex) || deviceIndex < 0 || deviceIndex >= devices.length) {
        $("#community-chat-status").textContent = "INVALID DEVICE SELECTION.";
        return;
      }

      const target = devices[deviceIndex];
      const deviceName = String(target.device.name || target.device.player || selectedAccount).slice(0,24);
      if (!window.confirm("LOG OUT " + deviceName + " (" + selectedAccount + ") FROM THIS DEVICE?")) return;

      const requestId = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2,10);
      await communityDb.ref("kickRequests").child(target.uid).set({
        targetUid:target.uid,
        requestedBy:"Colton",
        requestId,
        createdAt:firebase.database.ServerValue.TIMESTAMP
      });
      $("#community-chat-status").textContent = "LOGOUT REQUEST SENT TO " + deviceName.toUpperCase() + ".";
    } catch (_) {
      $("#community-chat-status").textContent = "COULDN’T LOAD DEVICES OR SEND THE LOGOUT REQUEST. CHECK FIREBASE RULES.";
    }
  }

  function watchDeviceKickRequests(db, uid) {
    const requestRef = db.ref("kickRequests").child(uid);
    let initialized = false;
    let lastRequestId = null;
    requestRef.on("value", snapshot => {
      const request = snapshot.val();
      const requestId = request && request.requestId;
      if (!initialized) {
        initialized = true;
        lastRequestId = requestId || null;
        return;
      }
      if (!request || request.targetUid !== uid || !requestId || requestId === lastRequestId) return;
      lastRequestId = requestId;
      deviceKicked = true;
      if (communityPresenceRef) communityPresenceRef.remove().catch(() => {});
      if (supabase) supabase.auth.signOut().catch(() => {});
      arcadeAuthUser = null;
      $("#open-account-inbox").hidden = true;
      showLogin();
      loginError.textContent = "THIS DEVICE WAS LOGGED OUT BY THE ACCOUNT OWNER.";
    }, () => {});
  }

  $("#community-chat-form").addEventListener("submit", async event => {
    event.preventDefault();
    const input = $("#community-chat-input");
    const send = $("#community-send");
    const message = input.value.trim();
    if (!message || !communityDb || !communityUser) return;
    const lowerMessage = message.toLowerCase();
    if (lowerMessage === "/kickoffaccount") {
      input.value = "";
      await handleKickoffAccountCommand();
      return;
    }
    const phoneCommand = lowerMessage === "/phone" || lowerMessage.startsWith("/phone ");
    const phoneText = phoneCommand ? message.slice(6).trim() : "";
    if (phoneCommand && !phoneText) {
      $("#community-chat-status").textContent = "USE /PHONE FOLLOWED BY YOUR MESSAGE.";
      return;
    }
    if (phoneCommand && phoneText.length > 300) {
      $("#community-chat-status").textContent = "PHONE MESSAGE IS TOO LONG · 300 CHARACTERS MAX.";
      return;
    }
    if (!phoneCommand && message.length > 300) return;
    const now = Date.now();
    if (now - lastCommunitySend < 1800) {
      $("#community-chat-status").textContent = "PLEASE WAIT A MOMENT BEFORE SENDING AGAIN.";
      return;
    }
    lastCommunitySend = now;
    send.disabled = true;
    const profile = getProfile(activePlayer);
    try {
      if (phoneCommand) {
        const ownerSnapshot = await communityDb.ref("phoneOwnerUid").once("value");
        const ownerUid = ownerSnapshot.val();
        if (typeof ownerUid !== "string" || !ownerUid.trim()) throw new Error("PHONE_NOT_CONFIGURED");
        await communityDb.ref("phoneInbox").child(ownerUid).child("messages").push().set({
          senderUid: communityUser.uid,
          senderName: profile.displayName,
          text: phoneText,
          createdAt: firebase.database.ServerValue.TIMESTAMP
        });
        input.value = "";
        $("#community-chat-status").textContent = "SENT PRIVATELY TO PHONE.";
      } else {
        await communityDb.ref("community/messages").push().set({
          uid: communityUser.uid,
          player: activePlayer,
          name: profile.displayName,
          avatar: profile.avatar,
          text: message,
          createdAt: firebase.database.ServerValue.TIMESTAMP
        });
        input.value = "";
        $("#community-chat-status").textContent = "CONNECTED · LIVE MESSAGES";
      }
    } catch (error) {
      $("#community-chat-status").textContent = error?.message === "PHONE_NOT_CONFIGURED"
        ? "PHONE INBOX IS NOT SET UP YET."
        : (phoneCommand ? "PHONE MESSAGE NOT SENT · CHECK PHONE SETUP / RULES." : "MESSAGE NOT SENT · CHECK FIREBASE DATABASE RULES.");
    } finally {
      send.disabled = false;
      input.focus();
    }
  });

  function updateCommunityPresence() {
    if (!communityPresenceRef || !communityUser) return;
    const profile = getProfile(activePlayer);
    const playingGame = gameScreen && !gameScreen.hidden;
    communityPresenceRef.update({
      player:activePlayer,
      name:profile.displayName,
      avatar:profile.avatar,
      activity:(playingGame ? "Playing · " + activeGameTitle : "In Arcade").slice(0,40)
    }).catch(() => {});
  }


  // One-to-one WebRTC calls use Firebase only for private signaling.
  // Camera and microphone are requested only after a deliberate call/accept action.
  const rtcConfig = {iceServers:[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun1.l.google.com:19302"},{urls:"stun:stun.cloudflare.com:3478"}]};
  async function getCallMedia(callType) {
    try {
      return await navigator.mediaDevices.getUserMedia({audio:true,video:callType==="video"});
    } catch (error) {
      if (callType !== "video") throw error;
      const audioOnly = await navigator.mediaDevices.getUserMedia({audio:true,video:false});
      setCallStatus("CAMERA UNAVAILABLE · JOINED WITH MICROPHONE ONLY.");
      return audioOnly;
    }
  }
  const callPanel = $("#community-call-panel");
  const incomingCallHost = $("#community-incoming-calls");
  const onlinePlayersHost = $("#community-online-users");

  function setCallStatus(message) {
    const node = $("#community-call-status");
    if (node) node.textContent = message;
  }

  function isPresenceActive(player) {
    const lastSeen = Number(player?.lastSeen);
    return Number.isFinite(lastSeen) && lastSeen > 0;
  }

  function renderOnlinePlayers(snapshot) {
    if (!onlinePlayersHost) return;
    onlinePlayersHost.replaceChildren();
    if(!onlinePresenceSnapshot && snapshot) onlinePresenceSnapshot=snapshot;
    let count = 0;
    snapshot?.forEach(child => {
      if (child.key === communityUser?.uid) return;
      const player = child.val() || {};
      if (!isPresenceActive(player)) return;
      const name = String(player.name || player.player || "Player").slice(0,18);
      const row = document.createElement("div");
      row.className = "community-online-player";
      const identity = document.createElement("div");
      identity.className = "community-online-identity";
      const label = document.createElement("strong");
      label.textContent = name;
      const activity = document.createElement("span");
      activity.className = "community-online-activity";
      activity.textContent = String(player.activity || "In Arcade").slice(0,40);
      identity.append(label,activity);
      const actions = document.createElement("div");
      actions.className = "community-call-actions";
      if(activeGroupCall?.role==="host"){
        const invite=document.createElement("button");invite.type="button";invite.className="button button-secondary community-call-button";
        invite.textContent="INVITE TO GROUP";invite.dataset.groupCall=child.key;invite.disabled=Object.keys(activeGroupCall.participants).length>=4;actions.appendChild(invite);
      }
      for (const [kind,labelText] of [["voice","VOICE"],["video","VIDEO"]]) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "button button-secondary community-call-button";
        button.textContent = labelText;
        button.dataset.callKind = kind;
        button.dataset.callUid = child.key;
        button.dataset.callName = name;
        button.disabled = Boolean(activeCall || activeGroupCall);
        actions.appendChild(button);
      }
      row.append(identity,actions);
      onlinePlayersHost.appendChild(row);
      count++;
    });
    if (!count) {
      const empty = document.createElement("p");
      empty.className = "community-empty";
      empty.textContent = "No other players are online right now.";
      onlinePlayersHost.appendChild(empty);
    }
  }

  function renderIncomingCalls() {
    if (!incomingCallHost) return;
    incomingCallHost.replaceChildren();
    incomingCallHost.hidden = incomingCommunityCalls.size === 0;
    incomingCommunityCalls.forEach((invite,id) => {
      const card = document.createElement("article");
      card.className = "community-incoming-call";
      const copy = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = String(invite.callerName || "A player").slice(0,18) + " is calling";
      const detail = document.createElement("small");
      detail.textContent = invite.callType === "video" ? "INCOMING VIDEO CALL" : "INCOMING VOICE CALL";
      copy.append(title,detail);
      const actions = document.createElement("div");
      actions.className = "community-call-actions";
      const accept = document.createElement("button");
      accept.type = "button";
      accept.className = "button button-primary";
      accept.textContent = "ACCEPT";
      accept.addEventListener("click",() => acceptCommunityCall(id));
      const decline = document.createElement("button");
      decline.type = "button";
      decline.className = "button button-secondary";
      decline.textContent = "DECLINE";
      decline.addEventListener("click",() => declineCommunityCall(id));
      actions.append(accept,decline);
      card.append(copy,actions);
      incomingCallHost.appendChild(card);
    });
  }

  function watchIncomingCommunityCalls() {
    if (!communityDb || !communityUser || incomingCallsRef) return;
    incomingCallsRef = communityDb.ref("incomingCalls/" + communityUser.uid);
    incomingCallsRef.on("child_added",snapshot => {
      const invite = snapshot.val() || {};
      const age = Date.now() - Number(invite.createdAt || 0);
      if (invite.calleeUid !== communityUser.uid || age > 60000) {
        snapshot.ref.remove().catch(() => {});
        return;
      }
      incomingCommunityCalls.set(snapshot.key,invite);
      renderIncomingCalls();
      if (communityDialog?.hidden) {
        const host = $("#chat-notification-stack");
        if (host) {
          const toast = document.createElement("button");
          toast.type = "button";
          toast.className = "chat-notification-toast";
          const title = document.createElement("strong");
          title.textContent = String(invite.callerName || "A player").slice(0,18) + " is calling";
          const body = document.createElement("span");
          body.textContent = "Open community chat to accept or decline.";
          toast.append(title,body);
          toast.addEventListener("click",() => { openCommunityChat(); toast.remove(); });
          host.appendChild(toast);
          window.setTimeout(() => toast.remove(),15000);
          if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
            try {
              const notification = new Notification("VEYΛORA · INCOMING CALL", {
                body:title.textContent + " · " + (invite.callType === "video" ? "Video call" : "Voice call"),
                tag:"veyaora-incoming-call-" + snapshot.key,
                requireInteraction:true
              });
              notification.onclick = () => { window.focus(); openCommunityChat(); notification.close(); };
            } catch (_) {}
          }
        }
      }
    });
    incomingCallsRef.on("child_removed",snapshot => {
      incomingCommunityCalls.delete(snapshot.key);
      renderIncomingCalls();
    });
  }

  function attachRemoteMedia(stream,callType) {
    const remoteVideo = $("#community-remote-video");
    const remoteAudio = $("#community-remote-audio");
    if (callType === "video") {
      remoteVideo.hidden = false;
      remoteAudio.hidden = true;
      remoteVideo.srcObject = stream;
      remoteVideo.autoplay = true;
      remoteVideo.playsInline = true;
      remoteVideo.muted = false;
      remoteVideo.play().catch(error => {
        setCallStatus("VIDEO RECEIVED · PRESS PLAY IF VIDEO DOES NOT START.");
        console.warn("[VEYΛORA VIDEO PLAYBACK]",error?.name || error);
      });
    } else {
      remoteVideo.hidden = true;
      remoteAudio.hidden = false;
      remoteAudio.srcObject = stream;
      remoteAudio.play().catch(() => {});
    }
  }

  function createCallPeer(call) {
    const pc = new RTCPeerConnection(rtcConfig);
    call.pc = pc;
    pc.onicecandidate = event => {
      if (!event.candidate || !activeCall || activeCall.id !== call.id) return;
      const path = call.role === "caller" ? "callerCandidates" : "calleeCandidates";
      call.callRef.child(path).push().set(event.candidate.toJSON()).catch(() => {
        setCallStatus("NETWORK SIGNALING FAILED.");
      });
    };
    call.remoteStream = call.remoteStream || new MediaStream();
    pc.ontrack = event => {
      const tracks = [...(event.streams?.[0]?.getTracks?.() || []),event.track];
      tracks.forEach(track => {
        if (!call.remoteStream.getTracks().some(existing => existing.id === track.id)) call.remoteStream.addTrack(track);
      });
      attachRemoteMedia(call.remoteStream,call.callType);
      setCallStatus("CONNECTED · " + call.callType.toUpperCase() + " CALL");
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") setCallStatus("CONNECTED · " + call.callType.toUpperCase() + " CALL");
      if (pc.connectionState === "failed") setCallStatus("CONNECTION FAILED · TRY AGAIN.");
      if (pc.connectionState === "disconnected") setCallStatus("CONNECTION INTERRUPTED...");
    };
    return pc;
  }

  function listenForIce(call,remotePath) {
    const ref = call.callRef.child(remotePath);
    call.remoteCandidatesRef = ref;
    call.pendingCandidates = [];
    ref.on("child_added",async snapshot => {
      const value = snapshot.val();
      if (!value || !value.candidate || !call.pc) return;
      const candidate = new RTCIceCandidate(value);
      if (!call.pc.remoteDescription) call.pendingCandidates.push(candidate);
      else {
        try { await call.pc.addIceCandidate(candidate); } catch (_) {}
      }
    });
  }

  async function flushPendingIce(call) {
    if (!call.pc?.remoteDescription) return;
    const pending = call.pendingCandidates || [];
    call.pendingCandidates = [];
    for (const candidate of pending) {
      try { await call.pc.addIceCandidate(candidate); } catch (_) {}
    }
  }

  function watchActiveCallStatus(call) {
    call.statusRef = call.callRef.child("status");
    call.statusRef.on("value",snapshot => {
      const status = snapshot.val();
      if (!activeCall || activeCall.id !== call.id) return;
      if (status === "accepted") setCallStatus("PLAYER ACCEPTED · CONNECTING...");
      if (status === "declined") {
        setCallStatus("CALL DECLINED.");
        cleanupCommunityCall(call.role === "caller");
      }
      if (status === "ended") {
        setCallStatus("CALL ENDED.");
        cleanupCommunityCall(call.role === "caller");
      }
    });
  }

  function showActiveCall(call) {
    if (!callPanel) return;
    callPanel.hidden = false;
    $("#community-call-title").textContent = (call.callType === "video" ? "VIDEO" : "VOICE") + " CALL · " + call.peerName;
    $("#community-local-video").hidden = call.callType !== "video" || call.stream.getVideoTracks().length === 0;
    $("#community-remote-video").hidden = call.callType !== "video";
    $("#community-remote-audio").hidden = call.callType === "video";
    $("#community-camera-toggle").disabled = call.callType !== "video";
    $("#community-camera-toggle").textContent = call.callType === "video" ? "CAMERA ON" : "CAMERA OFF";
    const localVideo = $("#community-local-video");
    localVideo.srcObject = call.stream;
    if (call.callType === "video") localVideo.play().catch(() => {});
    setCallStatus(call.role === "caller" ? "CALLING " + call.peerName.toUpperCase() + "..." : "JOINING CALL...");
    renderOnlinePlayers(onlinePresenceSnapshot);
  }

  let onlinePresenceSnapshot = null;

  function cleanupCommunityCall(removeRecord = false, keepPanel = false) {
    const call = activeCall;
    if (!call) return;
    activeCall = null;
    if (call.statusRef) call.statusRef.off();
    if (call.remoteCandidatesRef) call.remoteCandidatesRef.off();
    if (call.answerRef) call.answerRef.off();
    if (call.timeout) window.clearTimeout(call.timeout);
    if (call.pc) {
      call.pc.onicecandidate = null;
      call.pc.ontrack = null;
      call.pc.close();
    }
    call.stream?.getTracks().forEach(track => track.stop());
    $("#community-local-video").srcObject = null;
    $("#community-call-mute").textContent = "MUTE MIC";
    $("#community-camera-toggle").textContent = "CAMERA OFF";
    $("#community-remote-video").srcObject = null;
    $("#community-remote-audio").srcObject = null;
    if (callPanel && !keepPanel) callPanel.hidden = true;
    renderOnlinePlayers(onlinePresenceSnapshot);
    if (removeRecord && call.role === "caller") {
      call.callRef.remove().catch(() => {});
      communityDb?.ref("incomingCalls/" + call.peerUid + "/" + call.id).remove().catch(() => {});
    }
  }

  async function startCommunityCall(peerUid,peerName,callType) {
    if (activeCall || activeGroupCall) {
      setCallStatus("YOU ARE ALREADY IN A CALL.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
      setCallStatus("THIS BROWSER DOES NOT SUPPORT WEBRTC CALLS.");
      return;
    }
    let stream;
    try {
      setCallStatus("REQUESTING " + (callType === "video" ? "CAMERA + MICROPHONE" : "MICROPHONE") + " PERMISSION...");
      stream = await getCallMedia(callType);
      const callRef = communityDb.ref("calls").push();
      const call = activeCall = {
        id:callRef.key,callRef,role:"caller",peerUid,peerName,callType,stream,pc:null,
        timeout:null,statusRef:null,remoteCandidatesRef:null,answerRef:null,pendingCandidates:[]
      };
      await callRef.child("callerUid").set(communityUser.uid);
      await callRef.child("calleeUid").set(peerUid);
      await callRef.child("callerName").set(getProfile(activePlayer).displayName);
      await callRef.child("callType").set(callType);
      await callRef.child("createdAt").set(firebase.database.ServerValue.TIMESTAMP);
      const createdAtSnapshot = await callRef.child("createdAt").once("value");
      const createdAt = createdAtSnapshot.val();
      await callRef.child("status").set("ringing");
      call.callRef.child("status").onDisconnect().set("ended");
      showActiveCall(call);
      const pc = createCallPeer(call);
      stream.getTracks().forEach(track => pc.addTrack(track,stream));
      // Always negotiate a video receive slot for video calls. If this caller's
      // camera is unavailable, the other participant can still send video.
      if (callType === "video" && !stream.getVideoTracks().length) {
        pc.addTransceiver("video",{direction:"recvonly"});
      }
      listenForIce(call,"calleeCandidates");
      call.answerRef = callRef.child("answer");
      call.answerRef.on("value",async snapshot => {
        if (!snapshot.exists() || !activeCall || activeCall.id !== call.id || pc.remoteDescription) return;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(snapshot.val()));
          await flushPendingIce(call);
        } catch (_) { setCallStatus("COULDN’T CONNECT THE CALL ANSWER."); }
      });
      watchActiveCallStatus(call);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await callRef.child("offer").set({type:offer.type,sdp:offer.sdp});
      await communityDb.ref("incomingCalls/" + peerUid + "/" + call.id).set({
        callerUid:communityUser.uid,calleeUid:peerUid,
        callerName:getProfile(activePlayer).displayName,callType,
        createdAt
      });
      call.timeout = window.setTimeout(async () => {
        if (activeCall?.id !== call.id) return;
        const status = (await callRef.child("status").once("value")).val();
        if (status === "ringing") {
          await callRef.child("status").set("ended").catch(() => {});
          setCallStatus("NO ANSWER · CALL ENDED.");
          cleanupCommunityCall(true);
        }
      },45000);
    } catch (error) {
      stream?.getTracks().forEach(track => track.stop());
      if (activeCall?.role === "caller") cleanupCommunityCall(true,true);
      const detail = String(error?.code || error?.name || error?.message || error || "UNKNOWN ERROR").slice(0,110);
      setCallStatus("CALL FAILED · " + detail.toUpperCase());
    }
  }

  async function acceptCommunityCall(callId) {
    if (activeCall || activeGroupCall) return;
    const invite = incomingCommunityCalls.get(callId);
    if (!invite || invite.calleeUid !== communityUser?.uid) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
      setCallStatus("THIS BROWSER DOES NOT SUPPORT WEBRTC CALLS.");
      return;
    }
    const callRef = communityDb.ref("calls/" + callId);
    let stream;
    try {
      setCallStatus("REQUESTING " + (invite.callType === "video" ? "CAMERA + MICROPHONE" : "MICROPHONE") + " PERMISSION...");
      stream = await getCallMedia(invite.callType);
      const snapshot = await callRef.once("value");
      const data = snapshot.val();
      if (!data || data.calleeUid !== communityUser.uid || data.status !== "ringing" || !data.offer) {
        stream.getTracks().forEach(track => track.stop());
        incomingCommunityCalls.delete(callId);
        renderIncomingCalls();
        setCallStatus("THIS CALL IS NO LONGER AVAILABLE.");
        return;
      }
      const call = activeCall = {
        id:callId,callRef,role:"callee",peerUid:invite.callerUid,peerName:invite.callerName || "Player",
        callType:invite.callType,stream,pc:null,timeout:null,statusRef:null,remoteCandidatesRef:null,
        answerRef:null,pendingCandidates:[]
      };
      showActiveCall(call);
      const pc = createCallPeer(call);
      await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
      listenForIce(call,"callerCandidates");
      await flushPendingIce(call);
      stream.getTracks().forEach(track => pc.addTrack(track,stream));
      // The caller now always offers a video m-line for video calls, even when
      // their own camera is unavailable, so this side can still send its camera.
      watchActiveCallStatus(call);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await callRef.child("answer").set({type:answer.type,sdp:answer.sdp});
      await callRef.child("status").set("accepted");
      await communityDb.ref("incomingCalls/" + communityUser.uid + "/" + callId).remove();
      incomingCommunityCalls.delete(callId);
      renderIncomingCalls();
      setCallStatus("CONNECTING TO " + call.peerName.toUpperCase() + "...");
    } catch (error) {
      stream?.getTracks().forEach(track => track.stop());
      await callRef.child("status").set("declined").catch(() => {});
      await communityDb.ref("incomingCalls/" + communityUser.uid + "/" + callId).remove().catch(() => {});
      if (activeCall?.id === callId) cleanupCommunityCall(false,true);
      const detail = String(error?.code || error?.name || error?.message || error || "UNKNOWN ERROR").slice(0,110);
      setCallStatus("JOIN FAILED · " + detail.toUpperCase());
    }
  }

  async function declineCommunityCall(callId) {
    const invite = incomingCommunityCalls.get(callId);
    if (!invite) return;
    await communityDb.ref("calls/" + callId + "/status").set("declined").catch(() => {});
    await communityDb.ref("incomingCalls/" + communityUser.uid + "/" + callId).remove().catch(() => {});
    incomingCommunityCalls.delete(callId);
    renderIncomingCalls();
  }

  async function endCommunityCall() {
    const call = activeCall;
    if (!call) {
      if (callPanel) callPanel.hidden = true;
      return;
    }
    setCallStatus("ENDING CALL...");
    await call.callRef.child("status").set("ended").catch(() => {});
    if (call.role === "caller") cleanupCommunityCall(true);
    else cleanupCommunityCall(false);
  }

  // Group-call launch controls are added to the existing call panel, keeping the original layout.
  const groupLaunch=document.createElement("div");groupLaunch.className="community-call-controls";
  groupLaunch.innerHTML='<button id="community-start-group-voice" class="button button-secondary" type="button">START GROUP VOICE</button><button id="community-start-group-video" class="button button-secondary" type="button">START GROUP VIDEO</button>';
  onlinePlayersHost?.insertAdjacentElement("afterend",groupLaunch);
  $("#community-start-group-voice")?.addEventListener("click",()=>startGroupCall("voice"));
  $("#community-start-group-video")?.addEventListener("click",()=>startGroupCall("video"));

  $("#community-online-users")?.addEventListener("click",event => {
    const button = event.target.closest("[data-call-kind]");
    if (!button || button.disabled) return;
    startCommunityCall(button.dataset.callUid,button.dataset.callName,button.dataset.callKind);
  });
  $("#community-call-mute")?.addEventListener("click",() => {
    if (!activeCall?.stream) return;
    const tracks = activeCall.stream.getAudioTracks();
    const enabled = tracks.some(track => track.enabled);
    tracks.forEach(track => track.enabled = !enabled);
    $("#community-call-mute").textContent = enabled ? "UNMUTE MIC" : "MUTE MIC";
  });
  $("#community-camera-toggle")?.addEventListener("click",() => {
    if (!activeCall?.stream) return;
    const tracks = activeCall.stream.getVideoTracks();
    const enabled = tracks.some(track => track.enabled);
    tracks.forEach(track => track.enabled = !enabled);
    $("#community-camera-toggle").textContent = enabled ? "CAMERA OFF" : "CAMERA ON";
  });
  $("#community-call-end")?.addEventListener("click",endCommunityCall);


  // Group calls use a four-person WebRTC mesh. Each pair negotiates once;
  // screen sharing replaces the outgoing video track and needs no Firebase rule changes.
  let activeGroupCall = null;
  const incomingGroupCalls = new Map();
  const groupInviteRefs = [];
  const groupInviteStatusRefs = new Map();
  const groupCallHost = $("#community-incoming-calls");
  const groupInviteHost = document.createElement("div");
  groupInviteHost.className = "community-incoming-calls";
  groupInviteHost.id = "community-group-invites";
  groupCallHost?.insertAdjacentElement("afterend",groupInviteHost);
  const groupPanel = document.createElement("section");
  groupPanel.className = "community-call-panel";
  groupPanel.id = "community-group-call-panel";
  groupPanel.hidden = true;
  groupPanel.innerHTML = '<div class="community-call-heading"><strong id="community-group-title">GROUP CALL</strong><span id="community-group-status" role="status">CONNECTING...</span></div><div id="community-group-media" class="community-call-media" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px"></div><div class="community-call-controls"><button id="community-group-mute" class="button button-secondary" type="button">MUTE MIC</button><button id="community-group-camera" class="button button-secondary" type="button">CAMERA ON</button><button id="community-group-share" class="button button-secondary" type="button">SHARE SCREEN / TAB</button><button id="community-group-fullscreen" class="button button-secondary" type="button">FULL SCREEN</button><button id="community-group-end" class="button button-danger" type="button">LEAVE CALL</button></div>';
  callPanel?.insertAdjacentElement("afterend",groupPanel);
  const groupStatus = message => { const node=$("#community-group-status"); if(node) node.textContent=message; setCallStatus(message); };
  const groupName = () => getProfile(activePlayer).displayName;
  const groupPath = id => communityDb.ref("groupCalls/"+id);
  const groupPair = (a,b) => [a,b].sort();
  const groupPairKey = (a,b) => groupPair(a,b).join("__");
  function renderGroupInvites() {
    const host=groupInviteHost;
    if(!host) return;
    host.replaceChildren();
    host.hidden=incomingGroupCalls.size===0;
    incomingGroupCalls.forEach((invite,id)=>{
      if(host.querySelector('[data-group-invite="'+id+'"]')) return;
      const card=document.createElement("article"); card.className="community-incoming-call"; card.dataset.groupInvite=id;
      const copy=document.createElement("div"), title=document.createElement("strong"), detail=document.createElement("small");
      title.textContent=(invite.callerName||"A player")+" invited you to a group call";
      detail.textContent=(invite.callType==="video"?"GROUP VIDEO CALL":"GROUP VOICE CALL")+" · UP TO 4 PLAYERS";
      copy.append(title,detail);
      const actions=document.createElement("div"); actions.className="community-call-actions";
      const accept=document.createElement("button"); accept.type="button"; accept.className="button button-primary"; accept.textContent="JOIN";
      accept.addEventListener("click",async()=>{if(accept.disabled)return;accept.disabled=true;accept.textContent="JOINING...";try{await acceptGroupCall(id);}finally{if(card.isConnected){accept.disabled=false;accept.textContent="JOIN";}}});
      const decline=document.createElement("button"); decline.type="button"; decline.className="button button-secondary"; decline.textContent="DECLINE";
      decline.addEventListener("click",()=>declineGroupCall(id));
      actions.append(accept,decline); card.append(copy,actions); host.append(card);
    });
  }
  function watchGroupInvites() {
    if(!communityDb||!communityUser) return;
    const ref=communityDb.ref("groupInvites/"+communityUser.uid);
    ref.on("child_added",snap=>{
      const invite=snap.val()||{};
      incomingGroupCalls.set(snap.key,invite);
      const statusRef=groupPath(snap.key).child("status");
      groupInviteStatusRefs.get(snap.key)?.off();
      groupInviteStatusRefs.set(snap.key,statusRef);
      statusRef.on("value",statusSnap=>{
        if(!statusSnap.exists()||statusSnap.val()!=="active"){
          snap.ref.remove().catch(()=>{});
          incomingGroupCalls.delete(snap.key);
          renderGroupInvites();
        }
      });
      renderGroupInvites();
    });
    ref.on("child_removed",snap=>{
      groupInviteStatusRefs.get(snap.key)?.off();
      groupInviteStatusRefs.delete(snap.key);
      incomingGroupCalls.delete(snap.key);
      renderGroupInvites();
    });
    groupInviteRefs.push(ref);
  }
  function addGroupTile(id,label,stream,local=false) {
    const host=$("#community-group-media"); if(!host) return;
    let tile=host.querySelector('[data-group-peer="'+id+'"]');
    if(!tile){tile=document.createElement("div");tile.dataset.groupPeer=id;tile.style.cssText="min-width:0;padding:8px;background:rgba(255,255,255,.06);border-radius:8px";
      const name=document.createElement("strong");name.textContent=label;name.style.display="block";
      const video=document.createElement("video");video.autoplay=true;video.playsInline=true;video.style.cssText="width:100%;max-height:220px;object-fit:cover;background:#000";video.hidden=true;
      const debug=document.createElement("small");debug.dataset.groupVideoDebug="";debug.style.cssText="display:block;opacity:.8;margin-top:4px";
      const audio=document.createElement("audio");audio.autoplay=true;audio.playsInline=true;audio.controls=true;audio.setAttribute("aria-label","Remote call audio");tile.append(name,video,debug,audio);host.append(tile);}
    const video=tile.querySelector("video"),audio=tile.querySelector("audio");
    tile.querySelector("strong").textContent=label+(local?" · YOU":"");
    video.srcObject=stream;
    video.muted=true;
    const videoTracks=stream.getVideoTracks();
    const liveVideo=videoTracks.find(t=>t.readyState==="live");
    const activeVideo=videoTracks.find(t=>t.readyState==="live"&&!t.muted);
    video.hidden=!activeVideo;
    tile.querySelector("[data-group-video-debug]").textContent=local
      ?(liveVideo?"CAMERA TRACK: LIVE"+(liveVideo.enabled?" · ENABLED":" · DISABLED"):"CAMERA TRACK: MISSING")
      :(liveVideo?(activeVideo?"REMOTE VIDEO: ACTIVE":"REMOTE VIDEO: TRACK RECEIVED, MUTED"):"REMOTE VIDEO: NO TRACK RECEIVED");
    videoTracks.forEach(track=>{
      track.onunmute=()=>{video.hidden=false;tile.querySelector("[data-group-video-debug]").textContent=local?"CAMERA TRACK: LIVE · ENABLED":"REMOTE VIDEO: ACTIVE";video.play().catch(()=>{});};
      track.onmute=()=>{video.hidden=true;tile.querySelector("[data-group-video-debug]").textContent=local?"CAMERA TRACK: MUTED":"REMOTE VIDEO: TRACK RECEIVED, MUTED";};
    });
    audio.srcObject=stream;
    audio.muted=local;
    audio.autoplay=!local;
    audio.playsInline=true;
    video.playsInline=true;
    video.play().catch(()=>{});
    if(!local){
      // Browsers may block remote autoplay until the user interacts with the page.
      // Keep native audio controls visible so the listener can start playback manually.
      audio.play().catch(error=>{
        groupStatus("REMOTE AUDIO READY · PRESS PLAY IN "+label.toUpperCase()+"'S AUDIO CONTROLS.");
        console.warn("[VEYΛORA GROUP AUDIO]",label,error?.name||error);
      });
      audio.onplaying=()=>groupStatus("REMOTE AUDIO PLAYING · "+label.toUpperCase());
    }
  }
  async function makeGroupPeer(call,peerUid,peerName) {
    if(call.peers.has(peerUid)||!call.participants[peerUid]) return;
    const [uidA,uidB]=groupPair(communityUser.uid,peerUid);
    const pairRef=groupPath(call.id).child("connections/"+uidA+"/"+uidB);
    const pc=new RTCPeerConnection(rtcConfig);
    const audioTrack=call.stream.getAudioTracks()[0];
    const cameraTrack=call.stream.getVideoTracks()[0];
    const outgoingVideo=call.screenTrack||cameraTrack;
    // Add real camera tracks directly instead of creating an empty video
    // transceiver and replacing its track before negotiation. This is more
    // interoperable across desktop/mobile WebRTC implementations.
    const videoSender=outgoingVideo
      ?pc.addTrack(outgoingVideo,call.stream)
      :pc.addTransceiver("video",{direction:call.callType==="video"?"recvonly":"inactive"}).sender;
    const audioSender=audioTrack?pc.addTrack(audioTrack,call.stream):null;
    const entry={pc,pairRef,peerUid,peerName,pending:[],offerRef:null,answerRef:null,candidateRef:null,senders:[videoSender],videoSender,remoteStream:new MediaStream()};
    if(audioSender) entry.senders.push(audioSender);
    // Reserve this peer before any awaited setup so two browser events cannot
    // create duplicate peer connections for the same participant.
    call.peers.set(peerUid,entry);
    pc.onicecandidate=event=>{
      if(event.candidate) pairRef.child("candidates/"+communityUser.uid).push().set(event.candidate.toJSON()).catch(()=>groupStatus("SIGNALING FAILED."));
    };
    pc.ontrack=event=>{
      // Some desktop browsers provide an empty event.streams array and fire
      // audio/video as separate track events. Keep one combined stream per peer.
      const stream=entry.remoteStream;
      const tracks=[...(event.streams?.[0]?.getTracks?.()||[]),event.track];
      tracks.forEach(track=>{
        if(!stream.getTracks().some(existing=>existing.id===track.id)) stream.addTrack(track);
      });
      call.remoteStreams.set(peerUid,stream);
      addGroupTile(peerUid,peerName,stream,false);
      if(event.track.kind==="video"){
        groupStatus("VIDEO TRACK RECEIVED FROM "+peerName.toUpperCase()+" · WAITING FOR CAMERA FRAMES");
        event.track.addEventListener("unmute",()=>{
          addGroupTile(peerUid,peerName,stream,false);
          groupStatus("VIDEO ACTIVE · "+peerName.toUpperCase());
        });
      }
    };
    pc.onconnectionstatechange=()=>{
      if(pc.connectionState==="connected") groupStatus("CONNECTED · "+call.peers.size+" PEER CONNECTION(S)");
      if(pc.connectionState==="failed") groupStatus("A CONNECTION FAILED · CHECK NETWORK");
    };
    pc.oniceconnectionstatechange=async()=>{
      const iceState=pc.iceConnectionState;
      let media={audio:{packets:0,bytes:0},video:{packets:0,bytes:0}};
      try{
        const stats=await pc.getStats();
        stats.forEach(report=>{
          if(report.type==="inbound-rtp"&&!report.isRemote){
            const kind=report.kind||report.mediaType;
            if(kind==="audio"||kind==="video"){
              media[kind]={packets:report.packetsReceived||0,bytes:report.bytesReceived||0};
            }
          }
        });
      }catch(error){console.warn("[VEYΛORA GROUP STATS]",peerName,error);}
      console.info("[VEYΛORA GROUP ICE]",peerName,{
        iceConnectionState:iceState,
        connectionState:pc.connectionState,
        gatheringState:pc.iceGatheringState,
        inboundMedia:media
      });
      if(iceState==="failed") groupStatus("MEDIA NETWORK FAILED WITH "+peerName.toUpperCase()+" · THIS NETWORK MAY REQUIRE A TURN RELAY.");
      else if(iceState==="disconnected") groupStatus("MEDIA NETWORK INTERRUPTED WITH "+peerName.toUpperCase()+" · RECONNECTING...");
      else if(iceState==="connected"||iceState==="completed"){
        const audioBytes=media.audio.bytes,videoBytes=media.video.bytes;
        groupStatus("MEDIA LINK "+iceState.toUpperCase()+" · "+peerName.toUpperCase()+" · AUDIO "+audioBytes+"B · VIDEO "+videoBytes+"B");
      }else if(iceState==="checking") groupStatus("CHECKING MEDIA NETWORK WITH "+peerName.toUpperCase()+"...");
    };
    pc.onicecandidateerror=event=>{
      console.warn("[VEYΛORA GROUP ICE ERROR]",peerName,{
        errorCode:event.errorCode,
        errorText:event.errorText,
        url:event.url
      });
    };
    entry.senders=[];
    const remoteCandidates=pairRef.child("candidates/"+peerUid);
    entry.candidateRef=remoteCandidates;
    remoteCandidates.on("child_added",async snap=>{
      const candidate=snap.val(); if(!candidate?.candidate) return;
      const ice=new RTCIceCandidate(candidate);
      if(!pc.remoteDescription) entry.pending.push(ice);
      else {try{await pc.addIceCandidate(ice);}catch(_){}}
    });
    const flush=async()=>{for(const ice of entry.pending.splice(0)){try{await pc.addIceCandidate(ice);}catch(_){}}};
    if(communityUser.uid===uidA){
      const offer=await pc.createOffer(); await pc.setLocalDescription(offer);
      const offerHasVideo=/^m=video /m.test(offer.sdp||"");
      console.info("[VEYAORA GROUP DEBUG]",{peer:peerName,role:"offerer",localCamera:cameraTrack?{readyState:cameraTrack.readyState,enabled:cameraTrack.enabled,muted:cameraTrack.muted}:null,offerHasVideo,videoMLine:(offer.sdp||"").split("\\r\\n").filter(line=>line.startsWith("m=video"))});
      groupStatus("GROUP DEBUG · "+peerName.toUpperCase()+" · "+(cameraTrack&&cameraTrack.readyState==="live"?"CAMERA LIVE":"NO LOCAL CAMERA")+" · "+(offerHasVideo?"VIDEO IN OFFER":"NO VIDEO IN OFFER"));
      await pairRef.child("offer").set({type:offer.type,sdp:offer.sdp});
      entry.answerRef=pairRef.child("answer");
      entry.answerRef.on("value",async snap=>{
        if(!snap.exists()||pc.remoteDescription||activeGroupCall!==call)return;
        try{
          await pc.setRemoteDescription(new RTCSessionDescription(snap.val()));await flush();
          const answerHasVideo=/^m=video /m.test(snap.val()?.sdp||"");
          console.info("[VEYAORA GROUP DEBUG]",{peer:peerName,role:"offerer",remoteAnswerHasVideo:answerHasVideo,videoTransceivers:pc.getTransceivers().filter(t=>t.receiver.track.kind==="video").map(t=>({direction:t.direction,currentDirection:t.currentDirection,senderTrack:!!t.sender.track}))});
          groupStatus("GROUP DEBUG · "+peerName.toUpperCase()+" · "+(answerHasVideo?"REMOTE VIDEO ANSWER OK":"REMOTE ANSWER HAS NO VIDEO"));
        }catch(_){groupStatus("COULDN’T APPLY CALL ANSWER.");}
      });
    }else{
      entry.offerRef=pairRef.child("offer");
      entry.offerRef.on("value",async snap=>{
        if(!snap.exists()||pc.remoteDescription||activeGroupCall!==call)return;
        try{
          await pc.setRemoteDescription(new RTCSessionDescription(snap.val())); await flush();
          const answer=await pc.createAnswer(); await pc.setLocalDescription(answer);
          const offerHasVideo=/^m=video /m.test(snap.val()?.sdp||"");
          const answerHasVideo=/^m=video /m.test(answer.sdp||"");
          console.info("[VEYAORA GROUP DEBUG]",{peer:peerName,role:"answerer",localCamera:cameraTrack?{readyState:cameraTrack.readyState,enabled:cameraTrack.enabled,muted:cameraTrack.muted}:null,remoteOfferHasVideo:offerHasVideo,localAnswerHasVideo:answerHasVideo,videoTransceivers:pc.getTransceivers().filter(t=>t.receiver.track.kind==="video").map(t=>({direction:t.direction,currentDirection:t.currentDirection,senderTrack:!!t.sender.track,receiverTrackState:t.receiver.track.readyState}))});
          groupStatus("GROUP DEBUG · "+peerName.toUpperCase()+" · "+(offerHasVideo?"VIDEO OFFER OK":"OFFER HAS NO VIDEO")+" · "+(answerHasVideo?"VIDEO ANSWER OK":"ANSWER HAS NO VIDEO"));
          await pairRef.child("answer").set({type:answer.type,sdp:answer.sdp});
        }catch(_){groupStatus("COULDN’T CONNECT TO "+peerName.toUpperCase()+".");}
      });
    }
  }
  async function syncGroupParticipants(call) {
    const snap=await groupPath(call.id).child("participants").once("value");
    call.participants=snap.val()||{};
    Object.entries(call.participants).forEach(([uid,p])=>{if(uid!==communityUser.uid) makeGroupPeer(call,uid,p.name||"Player").catch(()=>{});});
    const ref=groupPath(call.id).child("participants");
    ref.on("child_added",child=>{
      const p=child.val()||{}; call.participants[child.key]=p;
      if(child.key!==communityUser.uid) makeGroupPeer(call,child.key,p.name||"Player").catch(()=>{});
      groupStatus("IN GROUP · "+Object.keys(call.participants).length+"/4");
    });
    ref.on("child_removed",child=>{
      delete call.participants[child.key];
      const peer=call.peers.get(child.key);
      if(peer){peer.pc.close();peer.candidateRef?.off();peer.offerRef?.off();peer.answerRef?.off();call.peers.delete(child.key);}
      $("#community-group-media [data-group-peer='"+child.key+"']")?.remove();
      groupStatus("IN GROUP · "+Object.keys(call.participants).length+"/4");
    });
    call.participantsRef=ref;
    call.statusRef=groupPath(call.id).child("status");
    call.statusRef.on("value",s=>{
      if(s.val()==="ended"&&activeGroupCall===call) cleanupGroupCall(false);
    });
  }
  async function startGroupCall(callType) {
    if(activeCall||activeGroupCall){groupStatus("END YOUR CURRENT CALL FIRST.");return;}
    let stream;
    try{
      if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection) throw new Error("WEBRTC NOT SUPPORTED");
      groupStatus("REQUESTING MEDIA PERMISSION...");
      stream=await getCallMedia(callType);
      const ref=communityDb.ref("groupCalls").push(), id=ref.key, uid=communityUser.uid;
      const profile=groupName();
      const call=activeGroupCall={id,ref,role:"host",callType,stream,peers:new Map(),remoteStreams:new Map(),participants:{},screenTrack:null,invitedUids:new Set(),statusRef:null};
      call.participants[uid]={name:profile,joinedAt:firebase.database.ServerValue.TIMESTAMP};
      await ref.set({hostUid:uid,hostName:profile,callType,createdAt:firebase.database.ServerValue.TIMESTAMP,status:"active",participants:call.participants});
      await ref.child("status").onDisconnect().set("ended");
      groupPanel.hidden=false; $("#community-call-panel").hidden=true;
      $("#community-group-title").textContent=(callType==="video"?"VIDEO":"VOICE")+" GROUP CALL";
      $("#community-group-camera").textContent=stream.getVideoTracks().some(t=>t.enabled)?"CAMERA ON":"CAMERA OFF";
      addGroupTile(uid,"You",stream,true); groupStatus("GROUP CREATED · INVITE UP TO 3 PLAYERS");
      await syncGroupParticipants(call); renderOnlinePlayers(onlinePresenceSnapshot);
    }catch(error){
      if(activeGroupCall?.role==="host") await cleanupGroupCall(true);
      else {stream?.getTracks().forEach(t=>t.stop());activeGroupCall=null;}
      renderOnlinePlayers(onlinePresenceSnapshot);
      groupStatus("GROUP CALL FAILED · "+String(error?.message||error).toUpperCase().slice(0,90));
    }
  }
  async function inviteToGroup(uid) {
    const call=activeGroupCall;if(!call||call.role!=="host")return;
    const count=Object.keys(call.participants).length;
    if(count>=4){groupStatus("GROUP IS FULL · 4/4 PLAYERS.");return;}
    try{
      await communityDb.ref("groupInvites/"+uid+"/"+call.id).set({
        callerUid:communityUser.uid,callerName:groupName(),callType:call.callType,createdAt:firebase.database.ServerValue.TIMESTAMP
      });
      call.invitedUids.add(uid);
      groupStatus("INVITE SENT · "+count+"/4 PLAYERS");
    }catch(_){groupStatus("INVITE FAILED · CHECK DATABASE RULES.");}
  }
  async function acceptGroupCall(id) {
    if(activeCall||activeGroupCall){groupStatus("END YOUR CURRENT CALL FIRST.");return;}
    const invite=incomingGroupCalls.get(id);if(!invite)return;
    let stream;
    try{
      const ref=groupPath(id), snap=await ref.once("value"), data=snap.val();
      if(!data||data.status!=="active"||Object.keys(data.participants||{}).length>=4)throw new Error("GROUP IS FULL OR HAS ENDED");
      stream=await getCallMedia(invite.callType);
      const call=activeGroupCall={id,ref,role:"member",callType:invite.callType,stream,peers:new Map(),remoteStreams:new Map(),participants:data.participants||{},screenTrack:null,invitedUids:new Set(),statusRef:null};
      await ref.child("participants/"+communityUser.uid).set({name:groupName(),joinedAt:firebase.database.ServerValue.TIMESTAMP});
      await ref.child("participants/"+communityUser.uid).onDisconnect().remove();
      await communityDb.ref("groupInvites/"+communityUser.uid+"/"+id).remove();
      incomingGroupCalls.delete(id);renderGroupInvites();
      groupPanel.hidden=false;$("#community-call-panel").hidden=true;
      $("#community-group-title").textContent=(call.callType==="video"?"VIDEO":"VOICE")+" GROUP CALL";
      $("#community-group-camera").textContent=stream.getVideoTracks().some(t=>t.enabled)?"CAMERA ON":"CAMERA OFF";
      addGroupTile(communityUser.uid,"You",stream,true);groupStatus("JOINING GROUP...");
      await syncGroupParticipants(call);renderOnlinePlayers(onlinePresenceSnapshot);
    }catch(error){
      if(activeGroupCall?.id===id) await cleanupGroupCall(false);
      else stream?.getTracks().forEach(t=>t.stop());
      incomingGroupCalls.delete(id); renderGroupInvites();
      groupStatus("COULDN’T JOIN · "+String(error?.message||error).toUpperCase().slice(0,90));
    }
  }
  async function declineGroupCall(id) {
    await communityDb.ref("groupInvites/"+communityUser.uid+"/"+id).remove().catch(()=>{});
    incomingGroupCalls.delete(id);renderGroupInvites();
  }
  async function cleanupGroupCall(endForEveryone=false) {
    const call=activeGroupCall;if(!call)return;activeGroupCall=null;
    call.participantsRef?.off();call.statusRef?.off();
    for(const peer of call.peers.values()){peer.candidateRef?.off();peer.offerRef?.off();peer.answerRef?.off();peer.pc.close();}
    call.screenTrack?.stop();call.stream?.getTracks().forEach(t=>t.stop());
    if(call.role==="host"){
      await call.ref.child("status").set("ended").catch(()=>{});
      await Promise.all([...call.invitedUids].map(uid=>communityDb.ref("groupInvites/"+uid+"/"+call.id).remove().catch(()=>{})));
      await call.ref.remove().catch(()=>{});
    } else {
      await call.ref.child("participants/"+communityUser.uid).remove().catch(()=>{});
    }
    groupPanel.hidden=true;$("#community-group-media").replaceChildren();
    $("#community-group-mute").textContent="MUTE MIC";
    $("#community-group-camera").textContent="CAMERA OFF";
    $("#community-group-share").textContent="SHARE SCREEN / TAB";
    renderOnlinePlayers(onlinePresenceSnapshot);
  }
  async function restoreGroupCamera(call, stopTrack=true) {
    const track=call.screenTrack;
    call.screenTrack=null;
    const camera=call.stream.getVideoTracks()[0]||null;
    for(const peer of call.peers.values()){if(peer.videoSender)await peer.videoSender.replaceTrack(camera);}
    if(stopTrack&&track)track.stop();
    addGroupTile(communityUser.uid,"You",call.stream,true);
    groupStatus("SCREEN SHARE STOPPED.");
  }
  async function toggleGroupScreenShare() {
    const call=activeGroupCall;if(!call)return;
    if(call.screenTrack){await restoreGroupCamera(call,true);return;}
    if(!navigator.mediaDevices?.getDisplayMedia){groupStatus("SCREEN SHARING ISN’T SUPPORTED IN THIS BROWSER.");return;}
    try{
      const display=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:15},audio:false});
      const track=display.getVideoTracks()[0];if(!track)return;
      call.screenTrack=track;
      for(const peer of call.peers.values()){if(peer.videoSender)await peer.videoSender.replaceTrack(track);}
      addGroupTile(communityUser.uid,"You · Sharing screen",new MediaStream([track]),true);
      track.onended=()=>{if(activeGroupCall===call&&call.screenTrack===track)restoreGroupCamera(call,false).catch(()=>{});};
      groupStatus("SHARING SCREEN · SELECT A TAB OR WINDOW IN THE BROWSER PROMPT.");
    }catch(error){groupStatus("SCREEN SHARE CANCELLED · "+String(error?.name||"").toUpperCase());}
  }
  $("#community-online-users")?.addEventListener("click",event=>{
    const button=event.target.closest("[data-group-call]");
    if(button&&!button.disabled)inviteToGroup(button.dataset.groupCall);
  });
  $("#community-group-mute").addEventListener("click",()=>{
    const tracks=activeGroupCall?.stream.getAudioTracks()||[];const enabled=tracks.some(t=>t.enabled);tracks.forEach(t=>t.enabled=!enabled);
    $("#community-group-mute").textContent=enabled?"UNMUTE MIC":"MUTE MIC";
  });
  $("#community-group-camera").addEventListener("click",()=>{
    const tracks=activeGroupCall?.stream.getVideoTracks()||[];const enabled=tracks.some(t=>t.enabled);tracks.forEach(t=>t.enabled=!enabled);
    $("#community-group-camera").textContent=enabled?"CAMERA OFF":"CAMERA ON";
  });
  $("#community-group-share").addEventListener("click",toggleGroupScreenShare);
  $("#community-group-fullscreen").addEventListener("click",async()=>{
    const media=$("#community-group-media");
    if(!media||!media.querySelector("video:not([hidden])")){groupStatus("NO VIDEO TO SHOW FULL SCREEN.");return;}
    try{
      if(document.fullscreenElement===media){await document.exitFullscreen();return;}
      if(document.fullscreenElement)await document.exitFullscreen();
      if(media.requestFullscreen)await media.requestFullscreen();
      else groupStatus("FULL SCREEN ISN’T SUPPORTED IN THIS BROWSER.");
    }catch(_){groupStatus("COULDN’T OPEN FULL SCREEN · USE YOUR BROWSER CONTROLS.");}
  });
  $("#community-group-end").addEventListener("click",()=>cleanupGroupCall(activeGroupCall?.role==="host"));

  async function signOut() {
    closeOverlays();
    if (supabase) await supabase.auth.signOut();
    arcadeAuthUser = null;
    $("#open-account-inbox").hidden = true;
    gameScreen.hidden = true;
    home.hidden = true;
    showLogin();
    setPlayerSelection(ALLOWED_PLAYERS.some(name => name.toLowerCase() === activePlayer.toLowerCase()) ? activePlayer : "Colton");
  }

  function selectSettingsTab(tab) {
    $$(".settings-tab").forEach(button => button.classList.toggle("active",button.dataset.settingsTab === tab));
    $$(".settings-pane").forEach(pane => { pane.hidden = pane.dataset.settingsPane !== tab; });
    $("#settings-feedback").textContent = "";
    if (tab === "profile") applyProfileToUI();
  }
  $$(".settings-tab").forEach(button => button.addEventListener("click",() => selectSettingsTab(button.dataset.settingsTab)));
  $("#display-name-input").addEventListener("input",() => { $("#profile-edit-name").textContent = $("#display-name-input").value || activePlayer; });
  $("#avatar-options").addEventListener("click",event => {
    const button = event.target.closest("[data-avatar]");
    if (!button) return;
    $$("#avatar-options button").forEach(item => item.classList.toggle("selected",item === button));
    $("#profile-edit-avatar").textContent = button.dataset.avatar;
  });
  $("#save-profile").addEventListener("click",() => {
    const displayName = $("#display-name-input").value.trim().slice(0,18) || activePlayer;
    const avatar = $("[data-avatar].selected",$("#avatar-options"))?.dataset.avatar || getProfile(activePlayer).avatar;
    saveProfile(activePlayer,{displayName,avatar});
    applyProfileToUI();
    refreshProfilePicker();
    updateCommunityPresence();
    $("#settings-feedback").textContent = "PROFILE SAVED.";
  });

  const accentSetting = $("#accent-setting");
  const motionSetting = $("#motion-setting");
  const validAccents = ["green","cyan","blue","violet"];
  function applyAccent(value) {
    document.body.classList.remove("accent-cyan","accent-blue","accent-violet");
    if (validAccents.includes(value) && value !== "green") document.body.classList.add("accent-" + value);
    if (accentSetting) accentSetting.value = validAccents.includes(value) ? value : "green";
  }
  const savedAccent = store.get("veyaoraAccent","green");
  applyAccent(savedAccent);
  accentSetting.addEventListener("change",() => {
    applyAccent(accentSetting.value);
    store.set("veyaoraAccent",accentSetting.value);
    $("#settings-feedback").textContent = "APPEARANCE UPDATED.";
  });
  const savedMotion = Boolean(store.get("veyaoraReduceMotion",false));
  motionSetting.checked = savedMotion;
  document.body.classList.toggle("reduce-motion",savedMotion);
  motionSetting.addEventListener("change",() => {
    document.body.classList.toggle("reduce-motion",motionSetting.checked);
    store.set("veyaoraReduceMotion",motionSetting.checked);
    $("#settings-feedback").textContent = "MOTION PREFERENCE SAVED.";
  });
  $("#reset-settings").addEventListener("click",() => {
    store.set("veyaoraAccent","green");
    store.set("veyaoraReduceMotion",false);
    applyAccent("green");
    motionSetting.checked = false;
    document.body.classList.remove("reduce-motion");
    $("#settings-feedback").textContent = "APPEARANCE RESET.";
  });

  function exitGame() {
    gameScreen.hidden = true;
    home.hidden = false;
    document.body.style.overflow = "";
    updateCommunityPresence();
    $("#status-text").textContent = "SYSTEM READY";
    window.scrollTo({top:0,behavior:document.body.classList.contains("reduce-motion") ? "auto" : "smooth"});
  }
  $("#exit-game").addEventListener("click",exitGame);
  $("#reload-game").addEventListener("click",() => {
    $("#game-loader").hidden = false;
    $("#loader-text").textContent = "RESTARTING GAME";
    try { $("#game-frame").contentWindow.location.reload(); }
    catch (_) { $("#game-frame").src = activeGameUrl; }
  });
  $("#retry-game").addEventListener("click",() => {
    $("#game-loader").hidden = false;
    $("#loader-text").textContent = "RETRYING GAME";
    $("#game-frame").src = activeGameUrl;
  });
  $("#fullscreen-game").addEventListener("click",async () => {
    const target = $("#game-container");
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (target.requestFullscreen) await target.requestFullscreen();
      else $("#game-frame").requestFullscreen?.();
    } catch (_) {
      $("#loader-text").textContent = "USE YOUR BROWSER FULLSCREEN CONTROL";
      $("#game-loader").hidden = false;
    }
  });

  function setupLiveVisitors() {
    const config = window.VEYAORA_FIREBASE_CONFIG || null;
    const count = $("#live-visitors");
    const communityCount = $("#community-online-count");
    const validConfig = config && config.apiKey && config.databaseURL && config.projectId && config.appId &&
      !String(config.apiKey).startsWith("PASTE_") && !String(config.databaseURL).includes("PASTE_") &&
      !String(config.projectId).startsWith("PASTE_") && !String(config.appId).startsWith("PASTE_");
    if (!validConfig || !window.firebase) {
      if (count) count.textContent = "—";
      if (communityCount) communityCount.textContent = "—";
      return;
    }
    try {
      if (!firebase.apps.length) firebase.initializeApp(config);
      const auth = firebase.auth();
      const db = firebase.database();
      const presence = db.ref("presence/veyaora");
      communityReady = auth.signInAnonymously().then(() => {
        communityUser = auth.currentUser;
        if (!communityUser) throw new Error("Anonymous sign-in was not available.");
        communityDb = db;
        const mine = presence.child(communityUser.uid);
        communityPresenceRef = mine;
        watchDeviceKickRequests(db, communityUser.uid);
        let presenceConnected = false;
        window.setInterval(() => {
          if (presenceConnected) {
            mine.update({lastSeen:firebase.database.ServerValue.TIMESTAMP}).catch(() => {});
          }
        },15000);
        db.ref(".info/connected").on("value",snapshot => {
          presenceConnected = snapshot.val() === true;
          if (presenceConnected && !deviceKicked) {
            mine.onDisconnect().remove().then(() => mine.set({
              since:firebase.database.ServerValue.TIMESTAMP,
              lastSeen:firebase.database.ServerValue.TIMESTAMP,
              player:activePlayer,
              name:getProfile(activePlayer).displayName,
              avatar:getProfile(activePlayer).avatar,
              activity:(gameScreen && !gameScreen.hidden ? "Playing · " + activeGameTitle : "In Arcade").slice(0,40)
            }));
          }
        });
        watchCommunityNotifications();
        watchPhoneReplies();
        onlinePresenceRef = presence;
        presence.on("value",snapshot => {
          onlinePresenceSnapshot = snapshot;
          let total = 0;
          snapshot.forEach(child => {
            if (isPresenceActive(child.val())) total++;
          });
          if (count) count.textContent = String(total);
          if (communityCount) communityCount.textContent = String(total);
          renderOnlinePlayers(snapshot);
        });
        watchIncomingCommunityCalls();
        watchGroupInvites();
        updateCommunityPresence();
      }).catch(error => {
        if (count) count.textContent = "—";
        if (communityCount) communityCount.textContent = "—";
        throw error;
      });
    } catch (_) {
      communityReady = Promise.reject(new Error("Firebase community service is unavailable."));
      communityReady.catch(() => {});
    }
  }

  renderExtraVersions();
  updateFavoriteButtons();
  renderRecents();
  applyGameFilters();
  refreshProfilePicker();
  setPlayerSelection("Colton");
  setupLiveVisitors();
  if (!supabase) {
    showLogin();
    loginError.textContent = "SUPABASE CONFIGURATION DID NOT LOAD. CHECK THE ARCADE SETUP.";
  } else {
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (error || !data?.session?.user) {
        arcadeAuthUser = null;
        showLogin();
        return;
      }
      arcadeAuthUser = data.session.user;
      const username = String(arcadeAuthUser.user_metadata?.username || "").toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(username)) {
        await supabase.auth.signOut();
        arcadeAuthUser = null;
        showLogin();
        loginError.textContent = "THIS ACCOUNT IS MISSING ITS ARCADE USERNAME. CONTACT THE SITE OWNER.";
        return;
      }
      activePlayer = username.charAt(0).toUpperCase() + username.slice(1);
      await checkArcadeAdmin();
      showHome();
      updateCommunityPresence();
    }).catch(() => {
      showLogin();
      loginError.textContent = "COULDN’T RESTORE YOUR SUPABASE SESSION. PLEASE SIGN IN AGAIN.";
    });
  }
})();