/* Horror toy: keep a failing flashlight on the thing in the hallway until the bell rings. Gato, in 3D, is holding it. */
(() => {
  const { img, ready, rand, clamp, lerp, sound, stage, calm } = window.Gato;
  const canvas = document.getElementById("hall"), card = document.getElementById("card"), hud = document.getElementById("hud"), timeEl = document.getElementById("time");
  const G = window.Gato3D, { V, T } = G, front = document.getElementById("gato");
  const text = { h: document.getElementById("card-h"), p: document.getElementById("card-p"), go: document.getElementById("start"), scare: document.getElementById("scare") };
  const hall = img("maps/school.webp"), beast = img("cats/monster.webp");
  const ROUND = 60, FAR = .06;
  let mode = "idle", left = ROUND, light = { x: 610, y: 380, tx: 610, ty: 380 }, view = null, keys = {}, face = "calm";
  let near = FAR, lane = 0, held = 0, dark = 0, glint = 0, beat = 0, breath = 2, dead = 0, seen = false, idleT = 0;
  const layer = document.createElement("canvas"), lc = layer.getContext("2d");

  /* The art is 1200 x 675. "cover" it, keeping the end of the hallway in frame. */
  function fit(v) { const s = Math.max(v.w / 1200, v.h / 675); return { s, x: clamp(v.w / 2 - 612 * s, v.w - 1200 * s, 0), y: (v.h - 675 * s) * .5 }; }
  /* near: 0 is the far end, 1 is on top of you. Returns the monster's box in art pixels. */
  function where() {
    const k = near * near, h = lerp(26, 760, k), feet = lerp(392, 830, Math.pow(near, 1.7)), x = 612 + lane * lerp(16, 330, k);
    return { x, y: feet - h, w: h * .882, h };
  }
  const setFace = (n) => { face = n; };

  /* ---------- the cat with the flashlight ---------- */
  const st = G.studio(front, { shadows: false, sun: .9, sky: .75 }), cam = new G.PlaneCamera(), gato = new G.Cat({ size: 1 }), torch = G.props().make.torch(), bulb = new T.PointLight("#ffe9b0", 0, 0, 1.4); st.scene.add(gato.group, torch, bulb);
  st.key.color.set("#8fa6ff"); st.key.position.set(-500, 700, -400); st.hemi.color.set("#7f90d8"); st.hemi.groundColor.set("#141a3a");
  const spin = { yaw: Math.PI, tremble: 0 }, tmp = V(), dirv = V(), upv = V(0, 1, 0), lens = { x: 0, y: 0 };
  function drawCat(dt, t, v, f) {
    const small = v.w < 760, size = Math.min(v.h * .5, small ? v.w * .62 : 420), x = v.w * (small ? .5 : .73), y = -v.h - size * .2, lx = light.x * f.s + f.x, ly = -(light.y * f.s + f.y), scared = mode === "play" ? clamp((near - .3) * 1.6, 0, 1) : mode === "lost" ? 1 : .35;
    const facing = mode === "won" || mode === "lost" ? 0 : Math.PI - clamp((lx - x) / v.w, -.7, .7) * .7; spin.yaw = lerp(spin.yaw, facing, 1 - Math.exp(-6 * dt)); const sh = calm ? 0 : Math.sin(t * 47) * scared * size * .004;
    gato.group.scale.setScalar(size); gato.group.position.set(x + sh, y, 0); gato.group.rotation.set(0, spin.yaw, 0); gato.mood = mode === "won" ? "happy" : mode === "lost" ? "shocked" : near > .55 ? "shocked" : "sad"; gato.turn.x = clamp((ly + v.h * .5) / v.h * .5, -.35, .3) * (spin.yaw > 1.5 ? 1 : -1); gato.turn.y = spin.yaw > 1.5 ? clamp((x - lx) / v.w * 1.1, -.7, .7) * -1 : 0; gato.look.set(0, 0, 1); gato.update(dt || .001);
    // the torch is held out to the side, pointing at wherever the light is
    const away = spin.yaw > 1.5 ? -1 : 1, hx = x - size * .36, hy = y + size * .62 + Math.sin(t * 1.7) * 3; tmp.set(hx + sh * 2, hy, away * size * .22); dirv.set(lx - hx, ly - hy, away * v.h * .55).normalize(); if (mode === "won" || mode === "lost") dirv.set(-.3, .9, .3).normalize();
    torch.scale.setScalar(size / 330); torch.position.copy(tmp).addScaledVector(dirv, size * .05); torch.quaternion.setFromUnitVectors(upv, dirv); torch.updateMatrixWorld(true);
    const lit = dark > 0 || mode === "lost" ? 0 : 1; torch.userData.lens.material.color.set(lit ? "#fff6d6" : "#4a4030"); bulb.position.copy(torch.position).addScaledVector(dirv, size * .3); bulb.intensity = lit * size * size * .00006 * 400;
    const hand = spin.yaw > 1.5 ? 0 : 1; gato.reach(hand, tmp, null, 1.5); gato.grip(hand, .9); gato.reach(1 - hand, V(x + size * .4, y + size * (.12 + scared * .5), away * size * (.1 + scared * .1))); gato.grip(1 - hand, 0);
    tmp.set(0, 50, 0).applyMatrix4(torch.matrixWorld); cam.frame(0, v.w, -v.h, 0, 1500, 0, 0); tmp.project(cam); lens.x = (tmp.x + 1) / 2 * v.w; lens.y = (1 - tmp.y) / 2 * v.h;
    st.render(cam, dt);
  }

  function begin() {
    mode = "play"; left = ROUND; near = FAR; lane = rand(-1, 1); held = 0; dark = 0; card.hidden = true; hud.hidden = false; canvas.focus({ preventScroll: true }); sound.flicker(); setFace("calm");
  }
  function finish(won) {
    mode = won ? "won" : "lost"; hud.hidden = true; dead = 0;
    if (won) { sound.win(); setFace("happy"); show("The bell rang", "You made it to the end of the period. The game has the real monster, and there you have to run.", "Go again"); }
    else { setFace("shocked"); if (text.scare.checked) sound.scream(); else sound.thud(.5); setTimeout(() => show("It found you", `You had ${Math.ceil(left)} seconds left. Look for its eyes in the dark, and get the light on it before it gets close.`, "Try again"), text.scare.checked && !calm ? 1500 : 300); }
  }
  function show(h, p, go) { text.h.textContent = h; text.p.textContent = p; text.go.textContent = go; card.hidden = false; text.go.focus({ preventScroll: true }); }
  text.go.addEventListener("click", begin);

  canvas.addEventListener("pointermove", (e) => aim(e)); canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); aim(e); });
  function aim(e) { if (!view) return; const r = canvas.getBoundingClientRect(), f = fit(view); light.tx = (e.clientX - r.left - f.x) / f.s; light.ty = (e.clientY - r.top - f.y) / f.s; }
  canvas.addEventListener("keydown", (e) => { if (e.key.startsWith("Arrow")) { keys[e.key] = true; e.preventDefault(); } });
  canvas.addEventListener("keyup", (e) => { keys[e.key] = false; });
  canvas.addEventListener("blur", () => { keys = {}; });

  function update(dt, t) {
    const kx = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0), ky = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0);
    light.tx = clamp(light.tx + kx * 620 * dt, 0, 1200); light.ty = clamp(light.ty + ky * 480 * dt, 0, 675);
    if (mode === "idle") { idleT += dt; near = .74 + Math.sin(idleT * .4) * .03; lane = 0; const m = where(); light.tx = m.x + Math.sin(idleT * .55) * 130; light.ty = m.y + m.h * (.24 + Math.sin(idleT * .8) * .12); }
    light.x = lerp(light.x, light.tx, 1 - Math.exp(-14 * dt)); light.y = lerp(light.y, light.ty, 1 - Math.exp(-14 * dt));
    if (mode === "lost") { dead += dt; return; }
    if (mode !== "play") return;

    left -= dt; timeEl.textContent = Math.max(0, Math.ceil(left)); if (left <= 0) return finish(true);
    const m = where(), hard = 1 - left / ROUND, r = 118;
    const dx = Math.max(m.x - m.w * .22 - light.x, 0, light.x - m.x - m.w * .22), dy = Math.max(m.y + m.h * .05 - light.y, 0, light.y - m.y - m.h * .8);
    seen = dark <= 0 && Math.hypot(dx, dy) < r * .72;
    if (dark > 0) { dark -= dt; if (dark <= 0) sound.flicker(); }
    if (seen) {
      held += dt; near = Math.max(FAR, near - .16 * dt);
      // the longer you hold it, the likelier the torch gives out and it slips somewhere else
      if (held > 1.1 && Math.random() < dt * (.55 + hard)) { dark = rand(.6, 1.1) + hard * .4; held = 0; sound.flicker(); const old = lane; do lane = rand(-1.15, 1.15); while (Math.abs(lane - old) < .7); near = clamp(near + rand(.05, .16), FAR, .82); }
    } else { held = Math.max(0, held - dt); near += (.075 + .095 * hard) * dt * (dark > 0 ? .5 : 1) * (1 + near * .5); lane = clamp(lane + Math.sin(t * .9) * .12 * dt, -1.2, 1.2); }
    if (near >= 1) return finish(false);
    if ((beat -= dt) <= 0) { sound.beat(.2 + near * .6); beat = lerp(1.35, .42, near); }
    if ((breath -= dt) <= 0) { sound.breathe(.05 + near * .4, lane); breath = rand(1.8, 2.8); }
    setFace(near > .62 ? "shocked" : near > .36 ? "sad" : "calm");
  }

  function frame(dt, t, v) {
    view = v; update(dt, t); const { c } = v, f = fit(v), m = where();
    const jump = mode === "lost" && text.scare.checked && !calm, bump = jump && dead < 1.2 ? rand(-16, 16) : 0, sway = calm ? 0 : Math.sin(t * 1.3) * 3;
    const place = (ctx) => ctx.setTransform(v.dpr * f.s, 0, 0, v.dpr * f.s, v.dpr * (f.x + bump), v.dpr * (f.y + bump * .6));
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = "#04050b"; c.fillRect(0, 0, canvas.width, canvas.height);
    drawCat(dt, t, v, f); if (!ready(hall)) return;

    // lit version on its own layer, then cut down to the torch beam
    if (layer.width !== canvas.width || layer.height !== canvas.height) { layer.width = canvas.width; layer.height = canvas.height; }
    lc.globalCompositeOperation = "source-over"; place(lc); lc.clearRect(-400, -400, 2400, 1800); lc.drawImage(hall, -6, -6, 1212, 687);
    if (mode !== "won" && ready(beast)) { lc.fillStyle = "#0007"; lc.beginPath(); lc.ellipse(m.x, m.y + m.h, m.w * .3, m.h * .03, 0, 0, 7); lc.fill(); lc.drawImage(beast, m.x - m.w / 2 + sway * near, m.y, m.w, m.h); }
    const blink = dark > 0 ? (Math.random() < .1 ? .35 : 0) : Math.random() < .015 ? .6 : 1, R = 178;
    const g = lc.createRadialGradient(light.x, light.y, 10, light.x, light.y, R); g.addColorStop(0, `rgba(0,0,0,${blink})`); g.addColorStop(.55, `rgba(0,0,0,${blink * .97})`); g.addColorStop(.8, `rgba(0,0,0,${blink * .3})`); g.addColorStop(1, "rgba(0,0,0,0)");
    lc.globalCompositeOperation = "destination-in"; lc.fillStyle = g; lc.fillRect(-400, -400, 2400, 1800);

    place(c); c.globalAlpha = mode === "won" ? .95 : .2; c.drawImage(hall, -6, -6, 1212, 687); c.globalAlpha = 1;
    c.setTransform(1, 0, 0, 1, 0, 0); if (mode !== "won") { c.drawImage(layer, 0, 0); c.globalCompositeOperation = "lighter"; c.globalAlpha = .4; c.drawImage(layer, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; }
    place(c);
    if (mode !== "won" && !jump) {   // eyes catch a little light even in the dark
      glint = lerp(glint, Math.sin(t * 1.9) > -.55 ? .85 : 0, .3); c.globalAlpha = glint; c.fillStyle = "#e9ecff"; const s = Math.max(1.6, m.h * .008);
      for (const e of [-.105, -.04]) c.fillRect(m.x + m.w * (e + .012) + sway * near, m.y + m.h * .142, s, s); c.globalAlpha = 1;
    }
    if (jump && ready(beast)) {
      const k = Math.min(1, dead / .13), h = lerp(700, 2100, k); c.fillStyle = `rgba(90,0,0,${.55 * k})`; c.fillRect(-400, -400, 2400, 1800);
      const cx = (v.w / 2 - f.x) / f.s, cy = (v.h / 2 - f.y) / f.s; c.drawImage(beast, cx - h * .882 * .405, cy - h * .2, h * .882, h);
      if (dead > 1.2) { c.fillStyle = `rgba(4,5,11,${clamp((dead - 1.2) * 3, 0, .94)})`; c.fillRect(-400, -400, 2400, 1800); }
    }
    c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); const vg = c.createRadialGradient(v.w / 2, v.h / 2, v.h * .3, v.w / 2, v.h / 2, Math.max(v.w, v.h) * .75); vg.addColorStop(0, "#0000"); vg.addColorStop(1, "#04050be6"); if (mode !== "won") { c.fillStyle = vg; c.fillRect(0, 0, v.w, v.h); }
    if (mode === "play" || mode === "idle") {   // a faint beam between the torch and the spot
      const lx = light.x * f.s + f.x, ly = light.y * f.s + f.y, a = Math.atan2(ly - lens.y, lx - lens.x) + Math.PI / 2, rr = 120 * f.s, b = c.createLinearGradient(lens.x, lens.y, lx, ly); b.addColorStop(0, `rgba(255,240,196,${.3 * blink})`); b.addColorStop(1, `rgba(255,240,196,${.02 * blink})`);
      c.fillStyle = b; c.beginPath(); c.moveTo(lens.x - Math.cos(a) * 9, lens.y - Math.sin(a) * 9); c.lineTo(lens.x + Math.cos(a) * 9, lens.y + Math.sin(a) * 9); c.lineTo(lx + Math.cos(a) * rr, ly + Math.sin(a) * rr); c.lineTo(lx - Math.cos(a) * rr, ly - Math.sin(a) * rr); c.fill();
    }
    if (mode === "play") { c.fillStyle = `rgba(140,10,10,${clamp((near - .55) * .7, 0, .3)})`; c.fillRect(0, 0, v.w, v.h); }
  }
  G.ready.then(() => stage(canvas, { frame, resize(v) { st.size(v); } }));
  window.GatoHorror = { where, get mode() { return mode; }, get left() { return left; }, get dark() { return dark; } };   // handy in the console
})();
