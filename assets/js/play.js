/* Puts the test together: physics world, picture, checklist and the tuning panel. */
(async () => {
  const { clamp, lerp, rand, pick, store, sound } = window.Gato, G3 = window.Gato3D, { V, T } = G3, $ = (id) => document.getElementById(id), root = document.documentElement;
  const canvas = $("view"), menu = $("menu"), tune = $("tune"), say = (t) => { $("toast").textContent = t; $("toast").dataset.on = "1"; clearTimeout(say.t); say.t = setTimeout(() => { $("toast").dataset.on = ""; }, 2600); };
  const R = window.RAPIER; try { await R.init(); } catch (err) { $("lead").textContent = "The physics engine couldn't start in this browser. Try the latest Chrome, Edge, Firefox or Safari."; $("play").hidden = true; throw err; }
  await G3.ready;
  const world = new R.World({ x: 0, y: -14, z: 0 }), st = G3.studio(canvas, { sun: 2.7, sky: 1.55 }), { scene } = st, camera = new T.PerspectiveCamera(62, 1, .04, 260);
  scene.background = G3.pixels(2, 128, (g, w, h) => { const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, "#3d8fd0"); s.addColorStop(.55, "#8ccbee"); s.addColorStop(1, "#d8eff6"); g.fillStyle = s; g.fillRect(0, 0, w, h); }); scene.fog = new T.Fog("#bfe2f1", 45, 125);
  st.key.shadow.normalBias = .03; st.key.shadow.bias = -.0004; const sc = st.key.shadow.camera; Object.assign(sc, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 70 }); sc.updateProjectionMatrix();
  const through = window.GatoThrough({ T }), course = window.GatoCourse({ RAPIER: R, world, scene, through }), dust = new G3.Voxels(scene, 260);
  world.step(); const { Player, DEFAULTS } = window.GatoPlayer, player = new Player({ RAPIER: R, world, scene, camera, surface: course.surface }); player.home.set(0, .8, 4); player.respawn();
  // a soft dot under him, so you can always tell where you'll land
  const blob = new T.Mesh(new T.RingGeometry(.16, .24, 20), new T.MeshBasicMaterial({ color: "#1d1e3c", transparent: true, opacity: .5, depthWrite: false })); blob.rotation.x = -Math.PI / 2; scene.add(blob);

  /* ---------- checklist ---------- */
  const NAMES = { climb: "Climb a wall", run: "Finish the run", swing: "Swing across the bars", throw: "Throw something through the ring", top: "Reach the top of Only Up" }, done = {};
  const list = () => { $("goals").replaceChildren(...Object.entries(NAMES).map(([k, n]) => Object.assign(document.createElement("li"), { textContent: n, className: done[k] ? "done" : "" }))); }; list();
  const score = (k) => { if (done[k]) return; done[k] = true; list(); player.mood = "happy"; setTimeout(() => { player.mood = null; }, 2500); player.cat.say(.5); sound.win(); say(Object.keys(NAMES).every((n) => done[n]) ? "All five done. Top cat." : NAMES[k] + ": done"); for (let i = 0; i < 46; i++) dust.add({ x: player.p.x + rand(-.5, .5), y: player.p.y + rand(0, .8), z: player.p.z + rand(-.5, .5), vx: rand(-3, 3), vy: rand(2, 6), vz: rand(-3, 3), g: 9, s: rand(.05, .11), t: rand(.8, 1.7), c: pick(["#f3dcb1", "#b52d25", "#df6f58", "#6fbdec", "#8fbb1c"]) }); };
  const puff = (at, n, c, v = 1) => { for (let i = 0; i < n; i++) dust.add({ x: at.x, y: at.y + .04, z: at.z, vx: rand(-v, v), vy: rand(.3, 1.4) * v, vz: rand(-v, v), g: 6, s: rand(.03, .07), t: rand(.25, .55), c: pick(c) }); };
  Object.assign(player.events, { land: (s) => { if (s > 5) puff(V(player.p.x, player.p.y - .55, player.p.z), 8 + s | 0, ["#d8d0b8", "#b9c46a", "#e9e3d2"], 1.6); }, grab: (i, g) => puff(player.anchor(g), 5, ["#f3dcb1", "#e0c79b"], .7), slip: () => { sound.whoosh(); say("Slipped"); } });
  player.onStep = () => { course.step(() => score("throw")); for (const g of course.goals) if (!g.done && g.at.distanceTo(player.p) < g.r) { g.done = true; g.g.visible = false; score(g.id); } };

  // a ring on the exact spot a paw would take. From behind, that tells you far more than a dot in the middle of the screen
  const TINT = { rough: "#a8e35a", edge: "#a8e35a", pick: "#a8e35a", plain: "#ffc84a", slick: "#f0503c" }, ring = new T.Mesh(new T.RingGeometry(.075, .115, 4, 1, Math.PI / 4), new T.MeshBasicMaterial({ transparent: true, depthTest: false, side: T.DoubleSide, fog: false })); ring.renderOrder = 5; ring.visible = false; scene.add(ring);
  const mark = (t) => { ring.visible = !!t; if (!t) return; const n = t.edge ? V(t.n.x, 1, t.n.z).normalize() : t.n; ring.position.lerp(V(t.p.x + n.x * .03, t.p.y + n.y * .03, t.p.z + n.z * .03), ring.position.distanceTo(t.p) > .8 ? 1 : .45); ring.quaternion.setFromUnitVectors(V(0, 0, 1), n); ring.scale.setScalar(1 + Math.sin(clock * 6) * .1); ring.material.color.set(TINT[t.light ? "pick" : t.grip]); };

  /* ---------- buttons ---------- */
  const setView = (v) => { player.view = v; $("cam").textContent = v === "first" ? "Behind Gato" : "Paws view"; root.dataset.view = v; store.set("move-view", v); };
  const restart = () => { player.respawn(); say("Back to the start"); }, showTune = (v = tune.hidden) => { tune.hidden = !v; $("tune-btn").setAttribute("aria-expanded", v); if (v) document.exitPointerLock?.(); };
  const input = window.GatoInput(canvas, player, { camera: () => setView(player.view === "first" ? "third" : "first"), restart, tune: () => showTune(), zoom: (d) => { rows.camera(clamp(player.tune.camera + d, 2.5, 8)); store.set("move-tune", JSON.stringify(player.tune)); }, pause: () => { if (tune.hidden) stop(); } });
  let fresh = true; const start = () => { if (fresh) { fresh = false; player.respawn(); } menu.hidden = true; root.dataset.playing = "1"; input.start(); canvas.focus({ preventScroll: true }); }, stop = () => { input.stop(); menu.hidden = false; root.dataset.playing = ""; $("play").textContent = "Keep playing"; };
  $("play").addEventListener("click", start); $("cam").addEventListener("click", () => { setView(player.view === "first" ? "third" : "first"); canvas.focus({ preventScroll: true }); }); $("again").addEventListener("click", () => { restart(); canvas.focus({ preventScroll: true }); }); $("tune-btn").addEventListener("click", () => showTune()); $("tune-x").addEventListener("click", () => { showTune(false); if (input.active) start(); }); $("pause").addEventListener("click", stop); setView(store.get("move-view", "third"));

  /* ---------- tuning ---------- */
  const DIALS = { speed: ["Run speed", 3, 10, .1], jump: ["Jump", 4, 11, .1], strength: ["Arm strength", 20, 80, 1], reach: ["Arm reach", .8, 1.4, .02], gravity: ["Gravity", 7, 24, .5], haul: ["Pull per mouse move", .4, 2.5, .05], look: ["Look speed", .3, 2.5, .05], camera: ["Camera distance", 2.5, 8, .1], rise: ["Camera height", .3, 2, .05] };
  let saved = {}; try { saved = JSON.parse(store.get("move-tune", "{}")); } catch { /* start fresh */ } if (saved.rise == null) delete saved.camera; const rows = {};
  for (const k in DIALS) { const [name, min, max, step] = DIALS[k], l = document.createElement("label"), r = Object.assign(document.createElement("input"), { type: "range", id: "t-" + k, min, max, step }), o = document.createElement("output"); l.append(name, o, r); $("dials").append(l); const set = (v) => { player.tune[k] = +v; r.value = v; o.textContent = +(+v).toFixed(2); }; set(saved[k] ?? DEFAULTS[k]); rows[k] = set; r.addEventListener("input", () => { set(r.value); store.set("move-tune", JSON.stringify(player.tune)); }); }
  $("tune-reset").addEventListener("click", () => { for (const k in DIALS) rows[k](DEFAULTS[k]); store.set("move-tune", "{}"); });
  $("tune-copy").addEventListener("click", async () => { const text = "Gato movement settings: " + Object.keys(DIALS).map((k) => `${k} ${+player.tune[k].toFixed(2)}`).join(", "); try { await navigator.clipboard.writeText(text); $("tune-copy").textContent = "Copied"; } catch { $("tune-out").hidden = false; $("tune-out").value = text; $("tune-out").select(); } setTimeout(() => { $("tune-copy").textContent = "Copy my settings"; }, 1800); });

  /* ---------- frame loop ---------- */
  let last = 0, clock = 0, dot = "";
  const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; camera.aspect = w / h; st.size({ w, h, dpr: devicePixelRatio || 1 }); }; new ResizeObserver(size).observe(canvas); size();
  function frame(dt) {
    clock += dt; input.poll(dt); if (!input.active) { player.input.look.x += menu.hidden ? 0 : 14 * dt * 10; player.input.x = player.input.z = 0; }
    player.update(dt); course.draw(clock); dust.update(dt, -50); const p = player.p, drop = player.ray(V(p.x, p.y, p.z), V(0, -1, 0), 40); blob.visible = !!drop && drop.d > 1; if (drop) { blob.position.set(p.x, p.y - drop.d + .02, p.z); blob.scale.setScalar(clamp(drop.d / 4, .8, 2.4)); }
    st.key.position.set(p.x + 14, p.y + 26, p.z + 12); st.key.target.position.copy(p); through.update(camera, st.gl, player.shown || p, player.blocked, dt); st.render(camera, dt);
    const spare = player.hands.filter((h) => !h.grip), carrying = player.hands.some((h) => h.grip?.carry), pickHand = spare.length === 2 ? (player.right(V()).dot(V(player.v.x, 0, player.v.z)) < -.5 ? 1 : 0) : spare[0]?.i, t = spare.length && menu.hidden ? player.seek(pickHand) : null; mark(t && !(player.grounded && !t.wall && !t.light) ? t : null); root.dataset.carry = carrying ? "1" : ""; const kind = player.hands.some((h) => h.grip) ? "held" : t ? (t.light ? "pick" : t.grip) : ""; if (kind !== dot) $("dot").dataset.kind = dot = kind; for (const h of player.hands) { const el = $(h.i ? "paw-r" : "paw-l"), s = h.grip ? "held" : player.input.paw[h.i] ? "want" : ""; if (el.dataset.state !== s) el.dataset.state = s; }
    $("high").textContent = Math.max(0, p.y - .65).toFixed(1);
  }
  const loop = (now) => { const dt = clamp((now - last) / 1000, 0, .1); last = now; if (!document.hidden && !window.GatoTest.manual) frame(dt); requestAnimationFrame(loop); };
  window.GatoTest = { player, course, world, input, frame, done, manual: false }; $("play").disabled = false; $("play").textContent = "Play"; requestAnimationFrame((t) => { last = t; loop(t); });
})();
