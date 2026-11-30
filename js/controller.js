(() => {
  "use strict";

  const frame = document.getElementById("game-frame");
  const gameScreen = document.getElementById("game-view");
  if (!frame || !gameScreen || !navigator.getGamepads) return;

  const DEADZONE = 0.28;
  const TRIGGER_THRESHOLD = 0.55;
  const MOUSE_SPEED = 18;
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

  function pollController() {
    const pads = Array.from(navigator.getGamepads()).filter(Boolean);
    const pad = connectedPadIndex === null
      ? pads.find(item => item.connected)
      : pads.find(item => item.index === connectedPadIndex && item.connected);

    const doc = getGameDocument();
    const gameActive = !gameScreen.hidden && Boolean(doc);

    if (!pad || !gameActive) {
      if (heldKeys.size) releaseAll(doc || lastFrameDocument);
      if (!pad) connectedPadIndex = null;
      if (!gameActive) pointerReady = false;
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
    }
  });

  frame.addEventListener("load", () => {
    lastFrameDocument = getGameDocument();
    pointerReady = false;
  });

  requestAnimationFrame(pollController);
})();