/* The Sandbox: puts Gato, the town and the toys together, and looks after the buttons. */
(async () => {
  const { clamp, rand, pick, store, sound } = window.Gato, G3 = window.Gato3D, { V, T } = G3, $ = (id) => document.getElementById(id), root = document.documentElement, UP = V(0, 1, 0);
  const canvas = $("view"), menu = $("menu"), tune = $("tune"), say = (t) => { $("toast").textContent = t; $("toast").dataset.on = "1"; clearTimeout(say.t); say.t = setTimeout(() => { $("toast").dataset.on = ""; }, 2600); }, fail = (t, err) => { $("lead").textContent = t; $("play").hidden = true; throw err; };
  if (!window.DecompressionStream) fail("This browser is too old to open the town. Try the latest Chrome, Edge, Firefox or Safari.", new Error("no DecompressionStream"));
  const R = window.RAPIER; try { await R.init(); } catch (err) { fail("The physics engine couldn't start in this browser. Try the latest Chrome, Edge, Firefox or Safari.", err); }
  await G3.ready; let st; try { st = G3.studio(canvas); } catch (err) { fail("The town needs 3D graphics, and they're switched off in this browser. Try another browser, or turn on hardware acceleration.", err); }
  const world = new R.World({ x: 0, y: -14, z: 0 }), { scene, gl } = st, camera = new T.PerspectiveCamera(62, 1, .05, 460), through = window.GatoThrough({ T });
  const town = await window.GatoTown({ RAPIER: R, world, scene, through, gl, step: (t) => { $("play").textContent = t; } }); world.step();
  st.key.shadow.bias = -.0004; st.key.shadow.normalBias = .05; Object.assign(st.key.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 110 }); st.key.shadow.camera.updateProjectionMatrix();
  const { Player, DEFAULTS } = window.GatoPlayer, player = new Player({ RAPIER: R, world, scene, camera, surface: town.surface }); player.home.set(0, .8, 2.4); player.respawn();
  const blob = new T.Mesh(new T.RingGeometry(.16, .24, 20), new T.MeshBasicMaterial({ color: "#0c0d1c", transparent: true, opacity: .55, depthWrite: false })); blob.rotation.x = -Math.PI / 2; scene.add(blob);

  /* ---------- things to try ---------- */
  const NAMES = { roof: "Stand on top of the GATO Mart", window: "Leap through a window", chain: "Set off 4 barrels in a row", fly: "Launch yourself with a rocket", raft: "Swim to the raft", cloud: "Blow the biggest cloud" }, done = JSON.parse(store.get("town-done", "{}"));
  const list = () => $("goals").replaceChildren(...Object.entries(NAMES).map(([k, n]) => Object.assign(document.createElement("li"), { textContent: n, className: done[k] ? "done" : "" }))); list();
  const score = (k) => { if (done[k]) return; done[k] = true; store.set("town-done", JSON.stringify(done)); list(); player.mood = "happy"; setTimeout(() => { player.mood = null; }, 2500); sound.win(); say(Object.keys(NAMES).every((n) => done[n]) ? "All six done. The town is yours." : NAMES[k] + ": done"); for (let i = 0; i < 46; i++) toys.sparks.add({ x: player.p.x + rand(-.5, .5), y: player.p.y + rand(0, .8), z: player.p.z + rand(-.5, .5), vx: rand(-3, 3), vy: rand(2, 6), vz: rand(-3, 3), g: 9, s: rand(.05, .11), t: rand(.8, 1.7), c: pick(["#f3dcb1", "#b52d25", "#df6f58", "#6fbdec", "#8fbb1c"]) }); };
  const TIPS = { gun: "Gun: that paw's button fires", rocket: "Rocket launcher: that paw's button fires", vape: "Vape: hold that paw's button, then let go" };
  const toys = window.GatoToys({ RAPIER: R, world, scene, town, player, camera, on: { leap: () => score("window"), chain: (n) => { if (n >= 4) score("chain"); }, puff: (k) => { if (k > .95) score("cloud"); }, tool: (kind, got) => { if (got) { say(TIPS[kind]); player.hands.forEach((h) => { h.wait = .2; }); } hold(); } } });
  const hold = () => { root.dataset.tool = player.hands.some((h) => h.tool) ? "1" : ""; };
  const puff = (at, n, c, v = 1) => { for (let i = 0; i < n; i++) toys.bits.add({ x: at.x, y: at.y + .04, z: at.z, vx: rand(-v, v), vy: rand(.3, 1.4) * v, vz: rand(-v, v), g: 6, s: rand(.03, .07), t: rand(.25, .55), c: pick(c) }); };
  Object.assign(player.events, { drop: (i) => toys.drop(i), land: (s) => { if (s > 5) puff(V(player.p.x, player.p.y - .55, player.p.z), 8 + s | 0, ["#8b8f9e", "#a9adb8", "#6f7484"], 1.6); }, grab: (i, g) => puff(player.anchor(g), 5, ["#f3dcb1", "#e0c79b"], .7), slip: () => { sound.whoosh(); say("Slipped"); } });

  /* ---------- what's lying around when you arrive ---------- */
  function furnish() {
    const keep = { keep: true }, A = (k, x, y, z, yaw, more) => { const o = toys.add(k, V(x, y, z), yaw, { ...keep, ...more }); o.home = { x, y, z }; return o; };
    for (const [x, y] of [[0, 0], [.68, 0], [1.36, 0], [.34, .66], [1.02, .66], [.68, 1.32]]) A("crate", 40 + x, .36 + y, -20, 0, { keep: false });
    for (const [x, z] of [[0, 0], [.75, .1], [.35, .72], [1.1, .8], [-.4, .75]]) A("barrel", 51 + x, .52, -30 + z, 0, { keep: false }); for (const [x, z] of [[27.2, -45], [27.4, -46.1], [-10.2, -34.8]]) A("barrel", x, .75, z, 0, { keep: false });
    for (const [x, z] of [[39, -51], [44, -54], [46, -50]]) A("ball", x, .6, z, 0, { keep: false }); A("yarn", -37, .5, -22, 0); A("gun", 14.4, 1.5, -12.6, 1.2); A("gun", -1.9, .4, -3, .6); A("rocket", 8, 3.75, 64.3, .4); A("rocket", 53.8, .4, -18, .3); A("vape", 38.4, .8, 15.2, 0); A("crate", 2.4, .5, -9.5, .3, { keep: false }); A("crate", 2.1, 1.15, -9.4, .7, { keep: false });
    for (const [x, y, z, yaw, coat, still] of [[13.7, .95, -10.9, -1.57, "grey", true], [37, 1.3, 16.2, -2, "white", false], [4.6, .95, 66.4, 0, "tan", true], [-35, .9, -25, .8, "white", false], [33, 1, -45, 1.2, "white", false], [2.6, .8, -7, 0, "tan", false]]) A("cat", x, y, z, yaw, { coat, still });
  }
  furnish();

  /* ---------- spawning ---------- */
  const ICON = { cat: "heads/calm.webp", crate: "props/crate.webp", barrel: "props/barrel.svg", ball: "props/ball.webp", yarn: "props/yarn.webp", gun: "props/gun.svg", rocket: "props/rocket.svg", vape: "props/vape.svg" }, SHORT = { rocket: "Rocket" };
  function spawn(kind) {
    const f = player.forward(V(), clamp(player.pitch, -.5, .3)), from = V(player.p.x, player.p.y + .5, player.p.z), h = world.castRay(new R.Ray(from, f), 3.2, true, undefined, undefined, player.shape), d = Math.max(.7, (h ? h.timeOfImpact : 3.2) - .5), p = from.addScaledVector(f, d); p.y = Math.max(p.y, (toys.ground(V(p.x, p.y + .4, p.z)) ?? p.y - 1) + .62);
    toys.add(kind, p, player.yaw + (kind === "cat" ? 0 : Math.PI / 2)); sound.pop(); for (let i = 0; i < 12; i++) toys.sparks.add({ x: p.x, y: p.y, z: p.z, vx: rand(-2, 2), vy: rand(-1, 2.5), vz: rand(-2, 2), g: 3, s: rand(.04, .1), t: rand(.2, .5), c: pick(["#f3dcb1", "#ffffff"]) });
    const b = $("spawn").querySelector(`[data-kind="${kind}"]`); b.classList.remove("hit"); void b.offsetWidth; b.classList.add("hit");
  }
  toys.SPAWN.forEach((k, i) => { const b = document.createElement("button"), im = new Image(38, 38), n = document.createElement("kbd"); b.type = "button"; b.dataset.kind = k; b.tabIndex = -1; im.src = "assets/img/" + ICON[k]; im.alt = ""; n.textContent = i + 1; b.append(n, im, SHORT[k] || toys.LIST[k]?.name || "Cat"); b.setAttribute("aria-label", "Spawn " + (toys.LIST[k]?.name || "Cat")); b.addEventListener("click", () => { spawn(k); canvas.focus({ preventScroll: true }); }); $("spawn").append(b); });

  // a ring on the exact spot a paw would take
  const TINT = { rough: "#a8e35a", edge: "#a8e35a", pick: "#a8e35a", plain: "#ffc84a", slick: "#f0503c" }, ring = new T.Mesh(new T.RingGeometry(.075, .115, 4, 1, Math.PI / 4), new T.MeshBasicMaterial({ transparent: true, depthTest: false, side: T.DoubleSide, fog: false })); ring.renderOrder = 7; ring.visible = false; scene.add(ring);
  const markAt = (t) => { ring.visible = !!t; if (!t) return; const n = t.edge ? V(t.n.x, 1, t.n.z).normalize() : t.n; ring.position.lerp(V(t.p.x + n.x * .03, t.p.y + n.y * .03, t.p.z + n.z * .03), ring.position.distanceTo(t.p) > .8 ? 1 : .45); ring.quaternion.setFromUnitVectors(V(0, 0, 1), n); ring.scale.setScalar(1 + Math.sin(clock * 6) * .1); ring.material.color.set(TINT[t.light ? "pick" : t.grip]); };

  /* ---------- buttons and switches ---------- */
  const setView = (v) => { player.view = v; $("cam").textContent = v === "first" ? "Behind Gato" : "Paws view"; root.dataset.view = v; store.set("move-view", v); }, flip = () => setView(player.view === "first" ? "third" : "first");
  const restart = () => { player.respawn(); hold(); say("Back to the crossroads"); }, showTune = (v = tune.hidden) => { tune.hidden = !v; $("tune-btn").setAttribute("aria-expanded", v); if (v) document.exitPointerLock?.(); };
  const sw = { night: true, rain: true, blood: true, slow: false }, SAY = { night: ["Night", "Day"], rain: ["Rain", "Rain stopped"], blood: ["Blood on", "Blood off"], slow: ["Slow motion", "Normal speed"] };
  const set = (k, v, quiet) => { sw[k] = v; $("sw-" + k).checked = v; if (k === "night" || k === "rain") town.want[k] = +v; if (k === "blood") toys.opts.blood = v; if (k !== "slow") store.set("town-" + k, v ? 1 : 0); if (!quiet) say(SAY[k][v ? 0 : 1]); };
  for (const k in sw) { $("sw-" + k).addEventListener("change", (e) => set(k, e.target.checked)); set(k, k === "slow" ? false : store.get("town-" + k, "1") + "" === "1", true); } town.skip();
  const tidy = () => { for (const h of player.hands) h.tool = null; for (const o of [...toys.toys]) { o.keep = false; o.tool_held = false; } toys.tidy(); furnish(); hold(); say("Good as new"); }; $("tidy").addEventListener("click", tidy);
  const input = window.GatoInput(canvas, player, { camera: flip, restart, tune: () => showTune(), zoom: (d) => { rows.camera(clamp(player.tune.camera + d, 2.5, 8)); keep(); }, pause: () => { if (tune.hidden) stop(); } });
  addEventListener("keydown", (e) => { if (!input.active || e.repeat || e.ctrlKey || e.metaKey || e.target.closest?.("input")) return; const n = /^(Digit|Numpad)([1-8])$/.exec(e.code); if (n) return spawn(toys.SPAWN[n[2] - 1]); ({ KeyN: () => set("night", !sw.night), KeyM: () => set("rain", !sw.rain), KeyB: () => set("blood", !sw.blood), KeyX: () => set("slow", !sw.slow), KeyG: tidy })[e.code]?.(); });
  let fresh = true; const start = () => { if (fresh) { fresh = false; player.respawn(); } menu.hidden = true; root.dataset.playing = "1"; input.start(); canvas.focus({ preventScroll: true }); ambience(); }, stop = () => { input.stop(); menu.hidden = false; root.dataset.playing = ""; $("play").textContent = "Keep playing"; };
  $("play").addEventListener("click", start); $("cam").addEventListener("click", () => { flip(); canvas.focus({ preventScroll: true }); }); $("again").addEventListener("click", () => { restart(); canvas.focus({ preventScroll: true }); }); $("tune-btn").addEventListener("click", () => showTune()); $("tune-x").addEventListener("click", () => { showTune(false); if (input.active) start(); }); $("pause").addEventListener("click", stop); $("drop").addEventListener("pointerdown", (e) => { e.preventDefault(); player.input.throw = true; }); setView(store.get("move-view", "third"));
  const DIALS = { look: ["Look speed", .3, 2.5, .05], camera: ["Camera distance", 2.5, 8, .1], rise: ["Camera height", .3, 2, .05] }, rows = {}; let saved = {}; try { saved = JSON.parse(store.get("move-tune", "{}")); } catch { /* start fresh */ } for (const k in DEFAULTS) if (saved[k] != null && (k !== "camera" || saved.rise != null)) player.tune[k] = +saved[k]; const keep = () => store.set("move-tune", JSON.stringify(player.tune));
  for (const k in DIALS) { const [name, min, max, step] = DIALS[k], l = document.createElement("label"), r = Object.assign(document.createElement("input"), { type: "range", id: "t-" + k, min, max, step }), o = document.createElement("output"); l.append(name, o, r); $("dials").append(l); rows[k] = (v) => { player.tune[k] = +v; r.value = v; o.textContent = +(+v).toFixed(2); }; rows[k](player.tune[k]); r.addEventListener("input", () => { rows[k](r.value); keep(); }); }

  /* ---------- the sound of rain ---------- */
  let ac = null, wash = null, tone = null; function ambience() { if (ac) return; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ac = new AC(); const b = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = b.getChannelData(0); let last = 0; for (let i = 0; i < d.length; i++) { last = last * .82 + (Math.random() * 2 - 1) * .18; d[i] = last * 1.6 + (Math.random() < .0009 ? Math.random() * .7 : 0); } const s = ac.createBufferSource(); s.buffer = b; s.loop = true; tone = ac.createBiquadFilter(); tone.type = "lowpass"; tone.frequency.value = 5200; wash = ac.createGain(); wash.gain.value = 0; s.connect(tone).connect(wash).connect(ac.destination); s.start(); }

  /* ---------- water: he floats, he paddles, he climbs out ---------- */
  let wasIn = false; const splash = (p, n, v) => { for (let i = 0; i < n; i++) toys.sparks.add({ x: p.x + rand(-.3, .3), y: p.y, z: p.z + rand(-.3, .3), vx: rand(-v, v) * .5, vy: rand(.5, v), vz: rand(-v, v) * .5, g: 12, s: rand(.04, .1), t: rand(.3, .8), c: pick(["#cfe3f2", "#8fb3d0", "#e8f3fa"]) }); };
  player.onStep = (dt) => {
    const b = player.body, p = b.translation(), v = b.linvel(), top = town.water(p), low = top !== null ? top - (p.y - .35) : 0, inside = top !== null && low > 0;
    if (inside) {
      if (!wasIn && v.y < -2) { splash(V(p.x, top, p.z), clamp(-v.y * 6, 10, 60) | 0, clamp(-v.y * .6, 2, 6)); sound.whoosh(); sound.thud(.2); } const k = clamp(low / .55, 0, 1), I = player.input; if (low > .4) { player.jumpLock = Math.max(player.jumpLock, .05); player.grounded = false; } let y = v.y * (1 - 2.6 * k * dt) + 14 * 1.7 * k * dt; if (!player.gripping) { if (player.jumpAsk > 0 && k > .4) { y = 5.4; player.jumpAsk = 0; sound.whoosh(); splash(V(p.x, top, p.z), 12, 3); } const f = player.forward(V()), r = player.right(V()), s = 9 * dt * k * (I.sprint ? 1.5 : 1); b.setLinvel({ x: v.x * (1 - 1.9 * k * dt) + (f.x * I.z + r.x * I.x) * s, y, z: v.z * (1 - 1.9 * k * dt) + (f.z * I.z + r.z * I.x) * s }, true); if (Math.hypot(I.x, I.z) > .3 && Math.random() < .12) splash(V(p.x, top, p.z), 3, 2); }
    } wasIn = inside; player.swim = inside; toys.step(dt);
    if (!done.roof && p.y > 4.3 && p.x > 9.5 && p.x < 25.5 && p.z > -24 && p.z < -9.5 && player.grounded) score("roof"); if (!done.raft && Math.abs(p.x - 34) < 2 && Math.abs(p.z - 57) < 1.6 && p.y > -.2 && player.grounded) score("raft"); if (!done.fly && v.y > 9.5) score("fly");
  };

  /* ---------- frame loop ---------- */
  let last = 0, clock = 0, dot = "", lag = 0; const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; camera.aspect = w / h; st.size({ w, h, dpr: devicePixelRatio || 1 }); }; new ResizeObserver(size).observe(canvas); size();
  function frame(real) {
    const dt = real * (sw.slow ? .28 : 1); clock += real; input.poll(real); if (!input.active) { if (menu.hidden === false && fresh) player.input.look.x += 9 * real; player.input.x = player.input.z = 0; }
    player.update(dt); toys.draw(dt); const p = player.p, drop = player.ray(V(p.x, p.y, p.z), V(0, -1, 0), 40); blob.visible = !!drop && drop.d > 1 && !player.swim; if (drop) { blob.position.set(p.x, p.y - drop.d + .02, p.z); blob.scale.setScalar(clamp(drop.d / 4, .8, 2.4)); }
    town.update(dt, p, camera); st.key.position.copy(p).addScaledVector(town.sun(), 50); st.key.target.position.copy(p); through.update(camera, gl, player.shown || p, player.blocked, real); town.mirror(camera); st.render(camera, real);
    if (real > 0) { lag = lag * .97 + (real > 1 / 36 ? .03 : 0); if (lag > .8) town.quality(false); }
    if (wash) { const on = root.dataset.sound !== "off" && !document.hidden; wash.gain.setTargetAtTime(on ? town.now.rain * .16 * (.35 + .65 * (town.update.aim ?? 1)) : 0, ac.currentTime, .3); tone.frequency.setTargetAtTime(900 + 4600 * (town.update.aim ?? 1), ac.currentTime, .3); }
    const free = player.hands.filter((h) => !h.grip && !h.tool), carrying = player.hands.some((h) => h.grip?.carry || h.tool), hand = free.length === 2 ? (player.right(V()).dot(V(player.v.x, 0, player.v.z)) < -.5 ? 1 : 0) : free[0]?.i, t = free.length && menu.hidden ? player.seek(hand) : null; markAt(t && !(player.grounded && !t.wall && !t.light) ? t : null); root.dataset.carry = carrying ? "1" : ""; const kind = player.hands.some((h) => h.grip || h.tool) ? "held" : t ? (t.light ? "pick" : t.grip) : ""; if (kind !== dot) $("dot").dataset.kind = dot = kind;
    for (const h of player.hands) { const el = $(h.i ? "paw-r" : "paw-l"), s = h.tool ? "tool" : h.grip ? "held" : player.input.paw[h.i] ? "want" : ""; if (el.dataset.state !== s) { el.dataset.state = s; el.querySelector("img").src = h.tool ? "assets/img/" + ICON[h.tool.kind] : ""; } }
  }
  const loop = (now) => { const dt = clamp((now - last) / 1000, 0, .1); last = now; if (!document.hidden && !window.GatoTest.manual) frame(dt); requestAnimationFrame(loop); };
  window.GatoTest = { player, town, toys, world, input, frame, done, camera, st, set, spawn, sw, manual: false }; $("play").disabled = false; $("play").textContent = "Play"; requestAnimationFrame((t) => { last = t; loop(t); });
})();
