(() => {
  "use strict";

  const frame = document.getElementById("game-frame");
  const gameScreen = document.getElementById("game-view");
  if (!frame || !gameScreen || !navigator.getGamepads) return;

  const DEADZONE = 0.28;
  const TRIGGER_THRESHOLD = 0.55;
  const MOUSE_SPEED = 9;
  const heldKeys = new Set();
  let pointerX = 0;
  let pointerY = 0;
  let pointerReady = false;
  let lastFrameDocument = null;
  let previousButtons = [];
  let connectedPadIndex = null;

  function getGameDocument() {
    try {
      const doc = frame.contentDocument;
      return doc && doc.defaultView ? doc : null;
    } catch (_) {
      return null;
    }
  }

  function getTarget(doc) {
    if (!doc) return null;
    const locked = doc.pointerLockElement;
    if (locked) return locked;
    return doc.elementFromPoint(pointerX, pointerY) || doc.querySelector("canvas") || doc.body;
  }

  function dispatchKey(doc, key, down) {
    if (!doc || !key) return;
    const view = doc.defaultView;
    const target = doc.activeElement && doc.activeElement !== doc.body
      ? doc.activeElement : doc;
    const code = ({ w:"KeyW", a:"KeyA", s:"KeyS", d:"KeyD", e:"KeyE", q:"KeyQ", " ":"Space" })[key] || "";
    const event = new view.KeyboardEvent(down ? "keydown" : "keyup", {
      key, code, bubbles: true, cancelable: true, composed: true,
      repeat: false
    });
    target.dispatchEvent(event);
  }

  function setKey(doc, key, down) {
    const wasDown = heldKeys.has(key);
    if (down && !wasDown) {
      heldKeys.add(key);
      dispatchKey(doc, key, true);
    } else if (!down && wasDown) {
      heldKeys.delete(key);
      dispatchKey(doc, key, false);
    }
  }

  function dispatchMouse(doc, type, button, buttons, movementX = 0, movementY = 0) {
    const target = getTarget(doc);
    if (!target) return;
    const view = doc.defaultView;
    const event = new view.MouseEvent(type, {
      bubbles: true, cancelable: true, composed: true,
      view, button, buttons, clientX: pointerX, clientY: pointerY,
      screenX: pointerX, screenY: pointerY
    });
    for (const [name, value] of Object.entries({ movementX, movementY })) {
      try { Object.defineProperty(event, name, { get: () => value }); } catch (_) {}
    }
    target.dispatchEvent(event);
  }

  function setMouseButton(doc, button, down) {
    const key = button === 0 ? "mouse-left" : "mouse-right";
    const wasDown = heldKeys.has(key);
    if (down && !wasDown) {
      heldKeys.add(key);
      dispatchMouse(doc, "mousedown", button, button === 0 ? 1 : 2);
    } else if (!down && wasDown) {
      heldKeys.delete(key);
      dispatchMouse(doc, "mouseup", button, 0);
      dispatchMouse(doc, "click", button, 0);
    }
  }

  function moveMouse(doc, dx, dy) {
    if (!doc || (!dx && !dy)) return;
    if (!pointerReady) {
      pointerX = Math.max(1, Math.floor(doc.documentElement.clientWidth / 2));
      pointerY = Math.max(1, Math.floor(doc.documentElement.clientHeight / 2));
      pointerReady = true;
    }
    const maxX = Math.max(1, doc.documentElement.clientWidth - 1);
    const maxY = Math.max(1, doc.documentElement.clientHeight - 1);
    const nextX = Math.max(0, Math.min(maxX, pointerX + dx));
    const nextY = Math.max(0, Math.min(maxY, pointerY + dy));
    const movedX = nextX - pointerX;
    const movedY = nextY - pointerY;
    pointerX = nextX;
    pointerY = nextY;
    dispatchMouse(doc, "mousemove", 0, heldKeys.has("mouse-left") ? 1 : heldKeys.has("mouse-right") ? 2 : 0, movedX, movedY);
  }

  function scroll(doc, direction) {
    const target = getTarget(doc);
    if (!target) return;
    const view = doc.defaultView;
    target.dispatchEvent(new view.WheelEvent("wheel", {
      bubbles: true, cancelable: true, deltaY: direction * 100,
      deltaMode: 0, clientX: pointerX, clientY: pointerY
    }));
  }

  function releaseAll(doc) {
    for (const key of [...heldKeys]) {
      if (key === "mouse-left" || key === "mouse-right") {
        setMouseButton(doc, key === "mouse-left" ? 0 : 2, false);
      } else {
        setKey(doc, key, false);
      }
    }
    previousButtons = [];
  }

  function buttonPressed(pad, index) {
    const button = pad.buttons[index];
    return Boolean(button && (button.pressed || button.value > TRIGGER_THRESHOLD));
  }

  function axisValue(pad, index) {
    const value = pad.axes[index] || 0;
    return Math.abs(value) < DEADZONE ? 0 : value;
  }


  // Controller status UI and menu navigation (outside the game iframe).
  let lastConnectedId = null;
  let menuFocusIndex = -1;
  let previousMenuButtons = [];
  let previousMenuDirection = "";

  function ensureControllerUI() {
    if (!document.getElementById("veyaora-controller-style")) {
      const style = document.createElement("style");
      style.id = "veyaora-controller-style";
      style.textContent = `
        #veyaora-controller-status{display:inline-flex;align-items:center;gap:7px;padding:7px 10px;border:1px solid #34483a;border-radius:4px;background:#101a13;color:#b8ff61;font:8px 'DM Mono',monospace;letter-spacing:.6px;white-space:nowrap}
        #veyaora-controller-status .controller-dot{width:6px;height:6px;border-radius:50%;background:#b8ff61;box-shadow:0 0 9px #b8ff6180}
        #veyaora-controller-toast{position:fixed;z-index:12000;top:18px;right:18px;display:flex;align-items:center;gap:11px;max-width:min(360px,calc(100vw - 36px));padding:13px 16px;border:1px solid #466044;border-radius:6px;background:#101a13;color:#f1f4f6;box-shadow:0 15px 45px #0009;font:10px 'DM Mono',monospace;letter-spacing:.5px;opacity:0;transform:translateY(-8px);transition:opacity .18s,transform .18s;pointer-events:none}
        #veyaora-controller-toast.visible{opacity:1;transform:translateY(0)}
        #veyaora-controller-toast .controller-toast-dot{width:8px;height:8px;flex:0 0 8px;border-radius:50%;background:#b8ff61;box-shadow:0 0 10px #b8ff6180}
        #veyaora-controller-toast.disconnected{border-color:#55323a;background:#211419}
        #veyaora-controller-toast.disconnected .controller-toast-dot{background:#ff737d;box-shadow:0 0 10px #ff737d80}
        .controller-menu-focus{outline:2px solid var(--accent,#b8ff61)!important;outline-offset:4px!important;scroll-margin:90px}
        @media(max-width:700px){#veyaora-controller-status{font-size:7px;padding:6px}#veyaora-controller-toast{top:10px;right:10px}}
      `;
      document.head.appendChild(style);
    }
    if (!document.getElementById("veyaora-controller-status")) {
      const status = document.createElement("div");
      status.id = "veyaora-controller-status";
      status.hidden = true;
      status.innerHTML = '<span class="controller-dot"></span><span>CONTROLLER CONNECTED</span>';
      document.querySelector(".topbar-actions")?.prepend(status);
    }
    if (!document.getElementById("veyaora-controller-toast")) {
      const toast = document.createElement("div");
      toast.id = "veyaora-controller-toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      toast.innerHTML = '<span class="controller-toast-dot"></span><span class="controller-toast-message"></span>';
      document.body.appendChild(toast);
    }
  }

  let toastTimer = 0;
  function showControllerToast(message, disconnected = false) {
    ensureControllerUI();
    const toast = document.getElementById("veyaora-controller-toast");
    if (!toast) return;
    toast.classList.toggle("disconnected", disconnected);
    toast.querySelector(".controller-toast-message").textContent = message;
    toast.classList.add("visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 3500);
  }

  function updateControllerStatus(pad) {
    ensureControllerUI();
    const status = document.getElementById("veyaora-controller-status");
    if (!pad) {
      if (lastConnectedId !== null) {
        status.hidden = true;
        showControllerToast("CONTROLLER DISCONNECTED", true);
        lastConnectedId = null;
      }
      return;
    }
    const id = pad.id || "Controller";
    if (lastConnectedId !== pad.index) {
      lastConnectedId = pad.index;
      showControllerToast("CONTROLLER DETECTED · " + id);
    }
    status.hidden = false;
    status.querySelector("span:last-child").textContent = "CONTROLLER CONNECTED";
    status.title = id;
  }

  function visibleElement(element) {
    return Boolean(element && !element.disabled && !element.closest("[hidden]") &&
      element.getClientRects().length && getComputedStyle(element).visibility !== "hidden");
  }

  function getMenuScope() {
    const overlays = [
      document.querySelector("#settings-dialog:not([hidden])"),
      document.querySelector("#friends-dialog:not([hidden])"),
      document.querySelector("#community-dialog:not([hidden])"),
      document.querySelector("#december-overhaul-dialog:not([hidden])"),
      document.querySelector("#profile-menu:not([hidden])"),
      document.querySelector("#account-request-panel:not([hidden])")
    ];
    return overlays.find(Boolean) || (document.querySelector("#login-view:not([hidden])") ||
      document.querySelector("#home-view:not([hidden])") || document.body);
  }

  function getMenuItems() {
    const scope = getMenuScope();
    return Array.from(scope.querySelectorAll(
      'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
    )).filter(visibleElement);
  }

  function focusMenuItem(items, nextIndex) {
    if (!items.length) return;
    menuFocusIndex = (nextIndex + items.length) % items.length;
    items.forEach((item, index) => item.classList.toggle("controller-menu-focus", index === menuFocusIndex));
    const target = items[menuFocusIndex];
    target.focus({preventScroll:true});
    target.scrollIntoView({block:"nearest",inline:"nearest",behavior:"auto"});
  }

  function handleMenuController(pad) {
    const items = getMenuItems();
    const direction = pad.buttons[12]?.pressed ? "up" :
      pad.buttons[13]?.pressed ? "down" :
      pad.buttons[14]?.pressed ? "left" :
      pad.buttons[15]?.pressed ? "right" :
      Math.abs(pad.axes[1] || 0) > 0.6 ? ((pad.axes[1] || 0) < 0 ? "up" : "down") :
      Math.abs(pad.axes[0] || 0) > 0.6 ? ((pad.axes[0] || 0) < 0 ? "left" : "right") : "";
    if (direction && direction !== previousMenuDirection) {
      const active = document.activeElement;
      let index = items.indexOf(active);
      if (index < 0) index = menuFocusIndex;
      const step = direction === "up" || direction === "left" ? -1 : 1;
      focusMenuItem(items, index < 0 ? 0 : index + step);
    }
    previousMenuDirection = direction;

    const confirm = Boolean(pad.buttons[0]?.pressed);
    if (confirm && !previousMenuButtons[0] && items.length) {
      const active = document.activeElement;
      const index = items.indexOf(active);
      const target = index >= 0 ? items[index] : items[Math.max(0, menuFocusIndex)];
      if (target) target.click();
    }

    const back = Boolean(pad.buttons[1]?.pressed);
    if (back && !previousMenuButtons[1]) {
      const closeButton = document.querySelector(
        '#settings-dialog:not([hidden]) [data-close-dialog],#friends-dialog:not([hidden]) [data-close-dialog],#community-dialog:not([hidden]) [data-close-dialog],#december-overhaul-dialog:not([hidden]) [data-close-dialog],#profile-menu:not([hidden])'
      );
      if (closeButton && closeButton.id !== "profile-menu") closeButton.click();
      else if (document.querySelector("#profile-menu:not([hidden])")) document.getElementById("profile-menu").hidden = true;
      else if (document.querySelector("#account-request-panel:not([hidden])")) document.getElementById("back-to-login")?.click();
      else if (document.querySelector("#home-view:not([hidden])") && !document.querySelector("#settings-dialog:not([hidden]),#friends-dialog:not([hidden]),#community-dialog:not([hidden])")) {
        document.getElementById("sidebar-profile")?.click();
      }
      else document.activeElement?.blur?.();
    }
    previousMenuButtons[0] = confirm;
    previousMenuButtons[1] = back;
  }

  function pollController() {
    const pads = Array.from(navigator.getGamepads()).filter(Boolean);
    const pad = connectedPadIndex === null
      ? pads.find(item => item.connected)
      : pads.find(item => item.index === connectedPadIndex && item.connected);

    updateControllerStatus(pad);
    const doc = getGameDocument();
    const gameActive = !gameScreen.hidden && Boolean(doc);

    if (!pad || !gameActive) {
      if (heldKeys.size) releaseAll(doc || lastFrameDocument);
      if (!pad) connectedPadIndex = null;
      if (!gameActive) {
        pointerReady = false;
        if (pad) handleMenuController(pad);
        else { previousMenuButtons = []; previousMenuDirection = ""; }
      }
      ensureControllerUI();
  requestAnimationFrame(pollController);
      return;
    }

    connectedPadIndex = pad.index;
    if (doc !== lastFrameDocument) {
      if (heldKeys.size) releaseAll(lastFrameDocument);
      lastFrameDocument = doc;
      pointerReady = false;
    }

    // Left stick: analog WASD.
    const lx = axisValue(pad, 0);
    const ly = axisValue(pad, 1);
    setKey(doc, "w", ly < 0);
    setKey(doc, "s", ly > 0);
    setKey(doc, "a", lx < 0);
    setKey(doc, "d", lx > 0);

    // Face buttons: X = E, B = Q, A = Space.
    setKey(doc, "e", buttonPressed(pad, 2));
    setKey(doc, "q", buttonPressed(pad, 1));
    setKey(doc, " ", buttonPressed(pad, 0));

    // Triggers: RT = right mouse button, LT = left mouse button.
    setMouseButton(doc, 2, buttonPressed(pad, 7));
    setMouseButton(doc, 0, buttonPressed(pad, 6));

    // Right stick: mouse movement.
    const rx = axisValue(pad, 2);
    const ry = axisValue(pad, 3);
    moveMouse(doc, rx * MOUSE_SPEED, ry * MOUSE_SPEED);

    // Bumpers: RB scroll up, LB scroll down (once per press).
    const rb = buttonPressed(pad, 5);
    const lb = buttonPressed(pad, 4);
    if (rb && !previousButtons[5]) scroll(doc, -1);
    if (lb && !previousButtons[4]) scroll(doc, 1);
    previousButtons[5] = rb;
    previousButtons[4] = lb;

    requestAnimationFrame(pollController);
  }

  window.addEventListener("gamepadconnected", event => {
    connectedPadIndex = event.gamepad.index;
    previousButtons = [];
  });

  window.addEventListener("gamepaddisconnected", event => {
    if (connectedPadIndex === event.gamepad.index) {
      releaseAll(getGameDocument() || lastFrameDocument);
      connectedPadIndex = null;
      pointerReady = false;
      updateControllerStatus(null);
      previousMenuButtons = [];
      previousMenuDirection = "";
    }
  });

  frame.addEventListener("load", () => {
    lastFrameDocument = getGameDocument();
    pointerReady = false;
  });

  requestAnimationFrame(pollController);
})();