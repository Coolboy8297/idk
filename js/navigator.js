(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const app = $("navigator-app");
  const frame = $("navigator-frame");
  const address = $("navigator-address");
  if (!app || !frame || !address) return;

  function openNavigator() {
    app.hidden = false;
    document.body.style.overflow = "hidden";
    address.focus();
  }
  function closeNavigator() {
    app.hidden = true;
    document.body.style.overflow = "";
  }
  function normalizeUrl(value) {
    let v = String(value || "").trim();
    if (!v) return "";
    if (!/^[a-zA-Z][a-zA-Z\\d+.-]*:\/\//.test(v)) {
      v = v.includes(".") && !v.includes(" ")
        ? "https://" + v
        : "https://www.google.com/search?q=" + encodeURIComponent(v);
    }
    try {
      const u = new URL(v);
      return ["http:", "https:"].includes(u.protocol) ? u.href : "";
    } catch (_) { return ""; }
  }
  function send(type, extra = {}) {
    frame.contentWindow.postMessage({ type, ...extra }, location.origin);
  }
  function navigate(value) {
    const url = normalizeUrl(value === undefined ? address.value : value);
    if (!url) { address.focus(); return; }
    address.value = url;
    send("veyaora-navigate", { url });
  }

  $("nav-navigator")?.addEventListener("click", openNavigator);
  $("navigator-close")?.addEventListener("click", closeNavigator);
  app.addEventListener("click", e => { if (e.target === app) closeNavigator(); });
  $("navigator-go")?.addEventListener("click", () => navigate());
  address.addEventListener("keydown", e => { if (e.key === "Enter") navigate(); });
  $("navigator-back")?.addEventListener("click", () => send("veyaora-back"));
  $("navigator-home")?.addEventListener("click", () => {
    address.value = "https://www.google.com";
    navigate(address.value);
  });
  window.addEventListener("keydown", e => {
    if (e.key === "Escape" && !app.hidden) closeNavigator();
  });
  window.addEventListener("message", e => {
    if (e.origin === location.origin && e.data?.type === "veyaora-address" && typeof e.data.url === "string") {
      address.value = e.data.url;
    }
  });
})();
