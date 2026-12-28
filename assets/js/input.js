/* Mouse and keyboard, touch, and gamepad. They all end up as the same few numbers in player.input. */
window.GatoInput = (canvas, player, on) => {
  const { clamp } = window.Gato, I = player.input, keys = {}, el = (id) => document.getElementById(id), mouse = [false, false], touchPaw = [false, false], pad = { paw: [false, false], x: 0, z: 0, was: {} }, stick = { id: null, x: 0, z: 0 }; let active = false, locked = false, edge = 0, edgeNow = 0;
  const touch = matchMedia("(pointer: coarse)").matches; document.documentElement.dataset.touch = touch;
  const look = (x, y) => { I.look.x += x; I.look.y += y; };
  // browsers sometimes report one huge fake mouse move. Anything far bigger than the moves around it gets dropped
  let usual = 12; const mouseLook = (x, y) => { const n = Math.hypot(x, y); if (n > 90 && n > usual * 7) { usual = Math.min(200, usual * 1.6 + 4); return; } usual = clamp(usual * .85 + n * .15, 8, 200); look(x, y); };

  /* ---------- keyboard ---------- */
  const press = { Space: () => { I.jump = true; }, KeyV: on.camera, KeyF: () => { I.throw = true; }, KeyR: on.restart, KeyT: on.tune };
  addEventListener("keydown", (e) => { if (!active || e.target.closest?.("input, button, a")) return; if (!keys[e.code]) press[e.code]?.(); keys[e.code] = true; if (/^(Arrow|Space|Key[WASDQE])/.test(e.code) && !e.ctrlKey && !e.metaKey) e.preventDefault(); });
  addEventListener("keyup", (e) => { keys[e.code] = false; });
  const clear = () => { for (const k in keys) keys[k] = false; mouse[0] = mouse[1] = touchPaw[0] = touchPaw[1] = false; stick.x = stick.z = 0; stick.id = null; }; addEventListener("blur", clear);

  /* ---------- mouse: some browsers and previews refuse to capture it, so there is a plain-cursor mode too ---------- */
  document.addEventListener("pointerlockchange", () => { const now = document.pointerLockElement === canvas; if (locked && !now && active) on.pause(); locked = now; document.documentElement.dataset.locked = now; });
  canvas.addEventListener("wheel", (e) => { if (!active) return; e.preventDefault(); on.zoom(Math.sign(e.deltaY) * .35); }, { passive: false });
  const capture = async () => { if (touch) return; try { await canvas.requestPointerLock?.({ unadjustedMovement: true }); } catch { try { await canvas.requestPointerLock?.(); } catch { /* cursor mode it is */ } } };
  canvas.addEventListener("mousedown", (e) => { if (!active || touch) return; e.preventDefault(); canvas.focus({ preventScroll: true }); if (e.button === 0) mouse[0] = true; if (e.button === 2) mouse[1] = true; });
  addEventListener("mouseup", (e) => { if (e.button === 0) mouse[0] = false; if (e.button === 2) mouse[1] = false; }); canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  // without capture: moving the cursor looks around, and resting it near a side keeps turning, gently at first
  let lx = null, ly = 0; const lost = () => { edge = 0; lx = null; };
  addEventListener("mousemove", (e) => {
    if (!active || touch) return; if (locked) { edge = 0; lx = null; return mouseLook(e.movementX, e.movementY); } if (e.target !== canvas) return lost();
    if (lx !== null) mouseLook(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; const x = e.clientX / innerWidth * 2 - 1; edge = Math.sign(x) * Math.pow(clamp((Math.abs(x) - .7) / .3, 0, 1), 2);
  });
  document.addEventListener("mouseleave", lost);

  /* ---------- touch: left side runs, right side looks, paw buttons grab; drag a held paw down to pull ---------- */
  const zone = el("stick"), knob = el("knob"), eye = { id: null, x: 0, y: 0 };
  canvas.addEventListener("pointerdown", (e) => { if (!active || e.pointerType === "mouse") return; canvas.setPointerCapture(e.pointerId); if (e.clientX < innerWidth * .42 && stick.id === null) { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; zone.style.cssText = `left:${e.clientX}px;top:${e.clientY}px`; zone.dataset.on = "1"; } else if (eye.id === null) { eye.id = e.pointerId; eye.x = e.clientX; eye.y = e.clientY; } });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId === stick.id) { let x = (e.clientX - stick.ox) / 52, y = (e.clientY - stick.oy) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.z = -y; stick.run = l > 1.5; knob.style.transform = `translate(${x * 40}px,${y * 40}px)`; }
    else if (e.pointerId === eye.id) { look((e.clientX - eye.x) * 2.6, (e.clientY - eye.y) * 2.2); eye.x = e.clientX; eye.y = e.clientY; }
  });
  for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, (e) => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.z = 0; stick.run = false; knob.style.transform = ""; zone.dataset.on = ""; zone.style.cssText = ""; } if (e.pointerId === eye.id) eye.id = null; });
  for (const [i, id] of [[0, "paw-l"], [1, "paw-r"]]) { const b = el(id), last = { x: 0, y: 0 }; b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); touchPaw[i] = true; last.x = e.clientX; last.y = e.clientY; }); b.addEventListener("pointermove", (e) => { if (!touchPaw[i]) return; look((e.clientX - last.x) * 2.6, (e.clientY - last.y) * 2.4); last.x = e.clientX; last.y = e.clientY; }); for (const n of ["pointerup", "pointercancel"]) b.addEventListener(n, () => { touchPaw[i] = false; }); b.addEventListener("contextmenu", (e) => e.preventDefault()); }
  el("jump").addEventListener("pointerdown", (e) => { e.preventDefault(); I.jump = true; });

  /* ---------- once a frame ---------- */
  function poll(dt) {
    const g = [...(navigator.getGamepads?.() || [])].find((p) => p?.connected && p.mapping === "standard"); pad.x = pad.z = 0; pad.paw[0] = pad.paw[1] = false;
    if (g && active) { const d = (v) => Math.abs(v) < .16 ? 0 : (v - Math.sign(v) * .16) / .84, b = (n) => g.buttons[n]?.pressed; pad.x = d(g.axes[0]); pad.z = -d(g.axes[1]); look(d(g.axes[2]) * 1300 * dt, d(g.axes[3]) * 950 * dt); pad.paw[0] = b(6) || b(4); pad.paw[1] = b(7) || b(5); for (const [n, f] of [[0, press.Space], [2, press.KeyF], [3, on.camera], [8, on.restart]]) { if (b(n) && !pad.was[n]) f(); pad.was[n] = b(n); } pad.run = b(10) || b(1); }
    edgeNow += (edge - edgeNow) * (1 - Math.exp(-6 * dt)); if (Math.abs(edgeNow) > .002) look(edgeNow * 900 * dt, 0);
    I.x = clamp((keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x + pad.x, -1, 1); I.z = clamp((keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + stick.z + pad.z, -1, 1);
    I.sprint = !!(keys.ShiftLeft || keys.ShiftRight || stick.run || pad.run); I.paw[0] = mouse[0] || !!keys.KeyQ || touchPaw[0] || pad.paw[0]; I.paw[1] = mouse[1] || !!keys.KeyE || touchPaw[1] || pad.paw[1];
  }
  return { poll, touch, start() { active = true; capture(); }, stop() { active = false; clear(); I.paw[0] = I.paw[1] = false; if (document.pointerLockElement) document.exitPointerLock(); }, get active() { return active; } };
};
