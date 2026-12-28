/* Sandbox toy. Matter.js works out the physics on a flat plane; everything is then drawn in 3D with the real Gato. */
(() => {
  const { img, ready, rand, pick, clamp, lerp, sound, stage, calm } = window.Gato, G = window.Gato3D, { V, T } = G;
  const { Engine, Bodies, Body, Composite, Constraint, Query, Sleeping } = Matter;
  const VIEW = 675, S = 165, R = 38;              // view height, cat size, torso radius
  let GROUND = 588;                               // where things land; raised on phones so the toolbar never covers it
  const canvas = document.getElementById("sand"), back = document.getElementById("sky"), hint = document.getElementById("hint");
  const art = { field: img("maps/field-open.webp"), town: img("maps/town.webp") };
  const engine = Engine.create({ enableSleeping: true }), world = engine.world; engine.gravity.y = 1.15;
  let W = 1200, scale = 1, map = "field", tool = "paw", slow = false, blood = true, walls = [], shake = 0, flash = 0, opened = false;
  const things = [], cats = [], stains = [], clouds = [], rockets = [], tracers = [];
  const pointer = { x: 600, y: 300, down: false, grab: null, next: 0 };

  /* ---------- 3D scene ---------- */
  const st = G.studio(canvas), { scene } = st, cam = new G.PlaneCamera(), P = G.props(), bits = new G.Voxels(scene, 800), glow = new G.Voxels(scene, 300, { glow: true }), smoke = new G.Voxels(scene, 700);
  const floor = new T.Mesh(new T.PlaneGeometry(6000, 900), new T.ShadowMaterial({ opacity: .36, color: "#0c1405" })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const boomLight = new T.PointLight("#ffb347", 0, 900, 1.2); scene.add(boomLight);
  const flat = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial(), 260); flat.count = 0; flat.frustumCulled = false; flat.setColorAt(0, new T.Color()); scene.add(flat);
  const tufts = new T.InstancedMesh(new T.BoxGeometry(5, 1, 3), new T.MeshLambertMaterial(), 420), rain = new T.InstancedMesh(new T.BoxGeometry(1.6, 1, 1.6), new T.MeshBasicMaterial({ color: "#c9d4f0", transparent: true, opacity: .5 }), 170);
  for (const m of [tufts, rain]) { m.frustumCulled = false; scene.add(m); }
  const drops = Array.from({ length: 170 }, () => ({ x: Math.random(), y: rand(0, VIEW), z: rand(-250, 260), l: rand(18, 34) })), mx = new T.Matrix4(), I = new T.Quaternion(), p3 = V(), s3 = V(), col = new T.Color();
  const beam = Array.from({ length: 6 }, () => { const m = new T.Mesh(new T.BoxGeometry(1, 3, 3), new T.MeshBasicMaterial({ color: "#ffe9a8" })); m.visible = false; scene.add(m); return m; });

  /* the cat in the corner who does your shooting */
  const op = { cat: new G.Cat({ size: 235 }), arms: { rocket: P.make.rocket(), gun: P.make.gun(), vape: vapeProp() }, kick: 0, show: 0, muzzle: V() };
  scene.add(op.cat.group); for (const k in op.arms) { op.arms[k].visible = false; scene.add(op.arms[k]); }
  function vapeProp() { const g = new T.Group(), box = (w, h, d, y, c) => { const o = P.solid(new T.BoxGeometry(w, h, d), P.mat({ color: c, roughness: .4 })); o.position.y = y; g.add(o); }; box(30, 52, 18, 0, "#b52d25"); box(16, 10, 20, 4, "#f3dcb1"); box(24, 22, 15, 37, "#8fd0f0"); box(10, 14, 9, 55, "#1d1e3c"); g.userData.muzzle = V(0, 62, 0); return g; }

  /* ---------- spawning ---------- */
  const HINTS = { cat: "Click to drop a cat.", crate: "Click to drop a crate.", barrel: "Click to drop a barrel. Keep it away from other barrels.", ball: "Click to drop a beach ball.", yarn: "Click to drop some yarn.",
    paw: "Drag anything. Let go to throw it.", gun: "Click and hold to shoot.", rocket: "Click where the rocket should go.", vape: "Hold to blow a cloud. Things float in it." };
  function spawn(kind, x, y) {
    if (things.length + cats.length * 5 > 100) remove(things[0] || cats[0]);
    x = clamp(x, 45, W - 45); y = Math.min(y, GROUND - 50);
    if (kind === "cat") return spawnCat(x, y);
    const b = { crate: () => Bodies.rectangle(x, y, 66, 66, { density: .0014, friction: .6 }), barrel: () => Bodies.rectangle(x, y, 52, 69, { density: .002, friction: .5, chamfer: { radius: 5 } }),
      ball: () => Bodies.circle(x, y, 37, { density: .0003, restitution: .82, frictionAir: .008 }), yarn: () => Bodies.circle(x, y, 28, { density: .0006, restitution: .35 }) }[kind]();
    b.kind = kind; b.hp = kind === "barrel" ? 2 : 4; b.owner = b; b.sleepThreshold = 90; things.push(b); Composite.add(world, b);
    b.view = P.make[kind](); b.depth = rand(-10, 10); b.yaw = kind === "crate" ? 0 : rand(0, 6); scene.add(b.view); b.born = 0; sound.pop(); return b;
  }
  function spawnCat(x, y) {
    if (cats.length > 7) remove(cats[0]);
    const filter = { collisionFilter: { group: Body.nextGroup(true) } }, torso = Bodies.circle(x, y, R), head = Bodies.circle(x, y - 66, 37);
    const body = Body.create({ parts: [torso, head], ...filter, density: .0011, friction: .7, frictionAir: .012, restitution: .15, sleepThreshold: Infinity });
    const hand = (s) => Bodies.circle(x + s * 80, y + 14, 12, { ...filter, density: .0008, friction: .7, frictionAir: .015, sleepThreshold: Infinity });
    const k = { kind: "cat", body, torso: torso.position.y - body.position.y, l: hand(-1), r: hand(1), mood: "calm", moodUntil: 0, pitch: rand(.8, 1.35), hurt: 0, yaw: rand(-.4, .4), spin: 0, up: 0, rest: 0, hop: rand(2, 6), z: rand(-6, 20) };
    const link = (b, s) => Constraint.create({ bodyA: body, bodyB: b, pointA: { x: s * 24, y: k.torso - 18 }, pointB: { x: 0, y: 0 }, length: 74, stiffness: .05, damping: .12 });
    k.parts = [body, k.l, k.r]; k.links = [link(k.l, -1), link(k.r, 1)]; for (const p of k.parts) p.owner = k;
    k.cat = new G.Cat({ coat: Math.random() < .4 ? "tan" : "white", size: S }); scene.add(k.cat.group);
    cats.push(k); Composite.add(world, [...k.parts, ...k.links]); meow(k, 1); return k;
  }
  function meow(k, p) { sound.meow(k.pitch * p); k.cat.say(.4); }
  function remove(t) {
    if (!t) return; if (pointer.grab?.owner === t) drop();
    if (t.kind === "cat") { cats.splice(cats.indexOf(t), 1); Composite.remove(world, t.parts); Composite.remove(world, t.links); scene.remove(t.cat.group); t.cat.mesh.skeleton.dispose(); }
    else { things.splice(things.indexOf(t), 1); Composite.remove(world, t); scene.remove(t.view); }
  }
  const feel = (k, mood, secs) => { k.mood = mood; k.moodUntil = performance.now() + secs * 1000; };

  /* ---------- damage ---------- */
  const GORE = ["#8d1015", "#6c0b11", "#a8181d"], WOOD = ["#8a7550", "#6d5a3c", "#a48d65"], FIRE = ["#fff3b0", "#f9b233", "#ef6b2b", "#d8401f"], SOOT = ["#3a3c55", "#2c2e44", "#55576f"];
  function burst(to, x, y, n, colours, power, life = 1, size = 9) {
    for (let i = 0; i < n; i++) { const a = rand(0, 6.3), v = rand(.2, 1) * power; to.add({ x, y: -y, z: rand(-10, 30), vx: Math.cos(a) * v, vy: Math.sin(a) * v + power * .35, vz: rand(-.6, .8) * v * .6, s: rand(.5, 1.25) * size, c: pick(colours), t: life * rand(.5, 1.2), wet: colours === GORE }); }
  }
  function bleed(k, x, y, n) {
    feel(k, pick(["shocked", "angry", "shocked"]), 1.6); k.after = "dazed";
    if (performance.now() - k.hurt > 260) { k.hurt = performance.now(); meow(k, 1.45); }
    if (blood) burst(bits, x, y, n, GORE, 340, 1.8, 8);
  }
  function explode(x, y, power = 1) {
    sound.boom(); shake = Math.min(26, shake + 18 * power); flash = 1; boomLight.position.set(x, -y + 30, 120);
    burst(glow, x, y, 44, FIRE, 640 * power, .55, 20); burst(bits, x, y, 14, SOOT, 500, 1, 9);
    for (let i = 0; i < 26; i++) smoke.add({ x: x + rand(-50, 50), y: -y + rand(-30, 50), z: rand(-40, 40), vx: rand(-60, 60), vy: rand(40, 150), vz: rand(-30, 30), g: 0, s: rand(24, 50), grow: 14, spin: rand(-1, 1), drag: .97, c: pick(SOOT), t: rand(.6, 1.5) });
    const reach = 250 * power;
    for (const b of Composite.allBodies(world)) {
      if (b.isStatic) continue; const dx = b.position.x - x, dy = b.position.y - y, d = Math.hypot(dx, dy); if (d > reach) continue;
      const k = 1 - d / reach; Sleeping.set(b, false);
      Body.setVelocity(b, { x: b.velocity.x + dx / (d || 1) * 28 * k * power, y: b.velocity.y + dy / (d || 1) * 22 * k * power - 13 * k }); Body.setAngularVelocity(b, rand(-.3, .3) * k);
      if (b.kind === "barrel" && k > .12) b.fuse = Math.min(b.fuse ?? 9, rand(.08, .32));
      if (b.kind === "crate" && k > .62) b.hp = 0;
      if (b.owner.kind === "cat" && b === b.owner.body) { b.owner.spin = rand(-9, 9); bleed(b.owner, b.position.x, b.position.y, 8 + 34 * k); }
    }
  }
  function shoot(x, y) {
    const m = op.muzzle; sound.shot(); op.kick = 1; shake = Math.min(26, shake + 1.4); tracers.push({ a: m.clone(), b: V(x, -y, 0), t: .06 });
    for (let i = 0; i < 4; i++) glow.add({ x: m.x, y: m.y, z: m.z, vx: rand(-120, 120), vy: rand(-90, 120), vz: 0, g: 0, s: rand(8, 20), c: pick(FIRE), t: .07 });
    const all = Composite.allBodies(world), hit = Query.point(all, { x, y })[0] || Query.region(all, { min: { x: x - 9, y: y - 9 }, max: { x: x + 9, y: y + 9 } }).find((b) => !b.isStatic);
    if (!hit || hit.isStatic) return burst(bits, x, y, 3, ["#f3dcb1", "#d8c08d"], 150, .3, 5);
    const dx = x - m.x, dy = y + m.y, d = Math.hypot(dx, dy) || 1; Sleeping.set(hit, false);
    Body.setVelocity(hit, { x: hit.velocity.x + dx / d * 7, y: hit.velocity.y + dy / d * 7 - 2 }); Body.setAngularVelocity(hit, hit.angularVelocity + rand(-.1, .1));
    if (hit.owner.kind === "cat") bleed(hit.owner, x, y, 8);
    else { hit.hp--; burst(bits, x, y, 5, hit.kind === "crate" ? WOOD : ["#f3dcb1", "#c0342b"], 200, .6, 7); if (hit.kind === "barrel" && hit.hp <= 0) hit.fuse = .05; }
  }
  function launch(x, y) {
    const a = op.muzzle.clone(), b = V(x, -y, 0), d = a.distanceTo(b) || 1, view = P.make.rocket().userData.tip.clone(), g = new T.Group(), tube = P.solid(new T.CylinderGeometry(9, 9, 34, 10), P.mat("#3f6b46")); view.position.set(26, 0, 0); tube.rotation.z = Math.PI / 2; g.add(view, tube); scene.add(g);
    rockets.push({ p: a, dir: b.clone().sub(a).divideScalar(d), v: 380, left: d, g }); op.kick = 2.4; sound.launch();
  }

  /* ---------- input ---------- */
  const spawner = (t) => t in P.make && t !== "rocket" && t !== "gun" && t !== "torch" || t === "cat";
  function choose(t) { tool = t; drop(); hint.textContent = HINTS[t]; for (const b of document.querySelectorAll(".tool")) b.setAttribute("aria-pressed", b.dataset.tool === t); }
  const locate = (e) => { const r = canvas.getBoundingClientRect(); pointer.x = (e.clientX - r.left) / scale; pointer.y = (e.clientY - r.top) / scale; };
  function use() {
    if (spawner(tool)) spawn(tool, pointer.x, pointer.y);
    else if (tool === "rocket") { aimOperator(0); launch(pointer.x, pointer.y); }
    else if (tool === "gun") { aimOperator(0); shoot(pointer.x, pointer.y); pointer.next = .11; }
    else if (tool === "paw") {
      const at = { x: pointer.x, y: pointer.y }, all = Composite.allBodies(world).filter((b) => !b.isStatic), near = Query.point(all, at)[0] || all.map((b) => ({ b, d: Math.hypot(b.position.x - at.x, b.position.y - at.y) })).filter((o) => o.d < 70).sort((p, q) => p.d - q.d)[0]?.b;
      if (!near) return; Sleeping.set(near, false); const c = Math.cos(-near.angle), s = Math.sin(-near.angle), dx = at.x - near.position.x, dy = at.y - near.position.y;
      pointer.grab = Constraint.create({ pointA: at, bodyB: near, pointB: { x: dx, y: dy }, length: 0, stiffness: .14, damping: .1 }); pointer.grab.owner = near.owner;
      Composite.add(world, pointer.grab); sound.grab(); if (near.owner.kind === "cat") { feel(near.owner, "shocked", 1.2); meow(near.owner, 1.2); }
    }
  }
  function drop() { if (pointer.grab) { Composite.remove(world, pointer.grab); pointer.grab = null; } }
  canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); locate(e); pointer.down = true; use(); });
  canvas.addEventListener("pointermove", locate); for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, () => { pointer.down = false; drop(); });
  document.getElementById("tools").addEventListener("click", (e) => { const b = e.target.closest(".tool"); if (b) choose(b.dataset.tool); });
  canvas.addEventListener("keydown", (e) => {
    const tools = [...document.querySelectorAll(".tool")], step = { ArrowLeft: [-30, 0], ArrowRight: [30, 0], ArrowUp: [0, -30], ArrowDown: [0, 30] }[e.key];
    if (tools[+e.key - 1]) choose(tools[+e.key - 1].dataset.tool);
    else if (step) { pointer.x = clamp(pointer.x + step[0], 0, W); pointer.y = clamp(pointer.y + step[1], 0, VIEW); pointer.keys = true; if (pointer.grab) return e.preventDefault(); }
    else if (e.key === "Enter" || e.key === " ") { if (tool === "paw" && pointer.grab) drop(); else use(); if (tool === "vape") cloud(8); } else return;
    e.preventDefault();
  });
  const mapBtn = document.getElementById("map");
  mapBtn.addEventListener("click", () => { map = map === "field" ? "town" : "field"; mapBtn.textContent = map === "field" ? "Rainy town" : "Grassy field"; stains.length = 0; mood(); });
  function mood() { const f = map === "field"; st.key.color.set(f ? "#fff1d6" : "#aebcff"); st.key.intensity = f ? 2.6 : 1.9; st.hemi.color.set(f ? "#eaf4ff" : "#8c9be0"); st.hemi.groundColor.set(f ? "#7c8a4a" : "#3a3a55"); st.hemi.intensity = f ? 1.7 : 2.3; tufts.visible = f; rain.visible = !f; }
  mood();
  const toggle = (id, fn) => document.getElementById(id).addEventListener("click", (e) => { const v = e.currentTarget.getAttribute("aria-pressed") !== "true"; e.currentTarget.setAttribute("aria-pressed", v); fn(v); });
  toggle("slow", (v) => { slow = v; }); toggle("blood", (v) => { blood = v; if (!v) { stains.length = 0; bits.list = bits.list.filter((b) => !b.wet); } });
  document.getElementById("clear").addEventListener("click", () => { while (things.length) remove(things[0]); while (cats.length) remove(cats[0]); bits.list.length = stains.length = 0; sound.whoosh(); });

  function cloud(n, x = pointer.x, y = pointer.y) { for (let i = 0; i < n; i++) { smoke.add({ x: x + rand(-18, 18), y: -y + rand(-14, 14), z: rand(-20, 40), vx: rand(-40, 40), vy: rand(10, 60), vz: rand(-14, 14), g: 0, s: rand(16, 34), grow: 16, spin: rand(-1, 1), drag: .98, c: pick(["#f7f4ff", "#e4e0f2", "#d6d3ea"]), t: rand(1, 2.2) }); } clouds.push({ x, y, t: 1.6 }); }

  /* ---------- simulation ---------- */
  let carry = 0, puffAt = 0, vapeSound = 0;
  function update(dt) {
    if (pointer.grab) { pointer.grab.pointA.x = pointer.x; pointer.grab.pointA.y = Math.min(pointer.y, GROUND - 6); Sleeping.set(pointer.grab.bodyB, false); }
    if (pointer.down) {
      if (tool === "gun" && (pointer.next -= dt) <= 0) { pointer.next = .11; shoot(pointer.x + rand(-9, 9), pointer.y + rand(-9, 9)); }
      if (tool === "vape") { if ((puffAt -= dt) <= 0) { puffAt = .035; cloud(1); } if ((vapeSound -= dt) <= 0) { vapeSound = .5; sound.puff(); } }
    }
    for (let i = clouds.length; i--;) { const p = clouds[i]; p.y -= 34 * dt; if ((p.t -= dt) <= 0) { clouds.splice(i, 1); continue; }
      for (const b of Composite.allBodies(world)) if (!b.isStatic && Math.hypot(b.position.x - p.x, b.position.y - p.y) < 86) { Sleeping.set(b, false); if (b.velocity.y > -3.2) b.force.y -= b.mass * .0004; if (b.owner.kind === "cat" && b === b.owner.body) feel(b.owner, "sly", 1); } }
    carry += dt; let n = 0; while (carry >= 1 / 60 && n++ < 3) { Engine.update(engine, 1000 / 60); carry -= 1 / 60; } if (n > 3) carry = 0;

    for (const k of cats) {
      const b = k.body, held = pointer.grab?.owner === k, gentle = !held && b.speed < 5, sn = Math.sin(b.angle);
      Body.setAngularVelocity(b, b.angularVelocity * (gentle ? .9 : .985) - Math.sin(b.angle) * (gentle ? .028 : .003) - (gentle && Math.cos(b.angle) < -.6 ? .02 : 0));
      k.rest = gentle && b.speed < 1.1 && Math.abs(sn) < .35 && Math.cos(b.angle) > 0 ? k.rest + dt : 0;
      if (k.rest > .5 && (k.hop -= dt) <= 0 && !calm) { k.hop = rand(2.5, 7); const dir = b.position.x < 160 ? 1 : b.position.x > W - 260 ? -1 : pick([-1, 1]); Body.setVelocity(b, { x: dir * rand(2, 5), y: rand(-9, -6) }); k.rest = 0; feel(k, "happy", .8); }
      if (performance.now() > k.moodUntil) { if (k.after && b.speed < 5) { feel(k, k.after, 1.6); k.after = null; } else k.mood = b.speed > 11 ? "shocked" : k.rest > 9 ? "sleepy" : "calm"; }
    }
    for (const t of [...things]) {
      if (t.fuse != null && (t.fuse -= dt) <= 0) { const { x, y } = t.position; remove(t); explode(x, y); continue; }
      if (t.kind === "crate" && t.hp <= 0) { burst(bits, t.position.x, t.position.y, 26, WOOD, 380, 1.4, 17); sound.thud(.7); remove(t); }
    }
    for (let i = rockets.length; i--;) {
      const r = rockets[i]; r.v += 1500 * dt; const d = r.v * dt; r.p.addScaledVector(r.dir, d); r.left -= d;
      smoke.add({ x: r.p.x, y: r.p.y, z: r.p.z, vx: rand(-20, 20), vy: rand(-20, 20), vz: 0, g: 0, s: rand(12, 22), grow: 20, spin: 1, c: pick(["#eceaf2", "#cfcddd"]), t: .5 }); glow.add({ x: r.p.x - r.dir.x * 22, y: r.p.y - r.dir.y * 22, z: r.p.z, g: 0, s: 14, c: pick(FIRE), t: .09 });
      if (r.left <= 0 || -r.p.y > GROUND || (Math.abs(r.p.z) < 60 && Query.point(Composite.allBodies(world), { x: r.p.x, y: -r.p.y }).some((b) => !b.isStatic))) { rockets.splice(i, 1); scene.remove(r.g); explode(r.p.x, -r.p.y, 1.1); }
    }
    for (let i = tracers.length; i--;) if ((tracers[i].t -= dt) <= 0) tracers.splice(i, 1);
    for (let i = stains.length; i--;) if ((stains[i].t -= dt) <= 0) stains.splice(i, 1);
    const wet = (p) => { if (!p.wet) return false; stains.push({ x: p.x, z: p.z, w: p.s * rand(1.2, 3), d: p.s * rand(1, 2), c: p.c, t: 14 }); if (stains.length > 250) stains.shift(); return true; };
    bits.update(dt, -GROUND, wet); glow.update(dt, -GROUND); smoke.update(dt, -5000);
    shake *= Math.exp(-7 * dt); flash = Math.max(0, flash - dt * 5); op.kick *= Math.exp(-14 * dt);
  }
  Matter.Events.on(engine, "collisionStart", (e) => {
    for (const pair of e.pairs) {
      const a = pair.bodyA.parent, b = pair.bodyB.parent, hit = Math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y); if (hit < 9) continue; sound.thud(Math.min(.5, hit / 50));
      for (const o of [a, b]) { if (o.kind === "barrel" && hit > 24) o.fuse ??= .1; if (o.owner?.kind === "cat" && o === o.owner.body && hit > 25) bleed(o.owner, o.position.x, o.position.y, 6); }
    }
  });

  /* ---------- posing ---------- */
  const Z = new T.Vector3(0, 0, 1), Y = new T.Vector3(0, 1, 0), qz = new T.Quaternion(), qy = new T.Quaternion(), t1 = V(), t2 = V(), FWD = V(0, -.12, 1);
  function poseCat(k, dt) {
    const { cat, body: b } = k, stand = k.rest > .18 ? 1 : 0; k.up = lerp(k.up, stand, 1 - Math.exp(-11 * dt));
    const c = Math.cos(b.angle), s = Math.sin(b.angle), down = k.torso + .36 * S - k.up * 21, x = b.position.x - s * down, y = b.position.y + c * down;
    if (b.speed < 5) { k.spin *= Math.exp(-6 * dt); const want = clamp((pointer.x - b.position.x) / 900, -.55, .55); k.yaw -= Math.round((k.yaw - want) / 6.283) * 6.283; k.yaw = lerp(k.yaw, want, 1 - Math.exp(-5 * dt)); } else k.yaw += k.spin * dt;
    cat.group.position.set(x, -y, k.z); cat.group.quaternion.copy(qz.setFromAxisAngle(Z, -b.angle)).multiply(qy.setFromAxisAngle(Y, k.yaw));
    cat.mood = k.mood; cat.look.set((pointer.x - b.position.x) / 260 - k.yaw, (b.position.y - 40 - pointer.y) / 260, 1); const w = 1 - Math.exp(-9 * dt);
    cat.turn.z = lerp(cat.turn.z, clamp(b.angularVelocity * 3, -.4, .4), w); cat.turn.x = lerp(cat.turn.x, clamp(-b.velocity.y * .03, -.4, .35), w); cat.turn.y = lerp(cat.turn.y, clamp((pointer.x - b.position.x) / 700 - k.yaw * .5, -.6, .6) * k.up, w); cat.update(dt);
    // paws: planted while standing, thrown about by the physics otherwise. When it faces us, its left arm is on our right.
    const foot = b.position.y + k.torso + R - 5, face = Math.cos(k.yaw) >= 0;
    for (const [i, h, side] of [[0, face ? k.r : k.l, 1], [1, face ? k.l : k.r, -1]]) {
      t1.set(b.position.x + Math.cos(k.yaw) * side * 66, -foot, k.z + 34 - Math.sin(k.yaw) * side * 66); t2.set(h.position.x, -h.position.y, k.z + 26); t2.lerp(t1, k.up);
      cat.reach(i, t2, k.up > .6 ? FWD : null); cat.grip(i, k.up > .6 ? 0 : .15);
    }
  }
  function aimOperator(dt) {
    const on = tool === "rocket" || tool === "gun" || tool === "vape", small = W < 620; op.show = lerp(op.show, on ? 1 : 0, dt ? 1 - Math.exp(-13 * dt) : 1); const sz = small ? .62 : 1;
    const { cat } = op, x = W - (small ? 60 : 120), y = -GROUND - 34 * sz - (1 - op.show) * 420, z = 150; cat.group.visible = op.show > .02; cat.group.scale.setScalar(235 * sz); for (const n in op.arms) op.arms[n].visible = on && n === tool && op.show > .02; if (!on) { cat.group.position.set(x, y, z); return; }
    const g = op.arms[tool]; g.scale.setScalar(sz * (tool === "gun" ? 1.05 : 1)); const chest = t1.set(x - 18 * sz, y + 84 * sz, z + 84 * sz), ang = Math.atan2(-pointer.y - chest.y, pointer.x - chest.x), left = Math.cos(ang) < 0;
    const face = clamp((pointer.x - x) / 620, -1.05, .5); cat.group.position.set(x, y, z); cat.group.rotation.set(0, face * .75, 0); cat.mood = tool === "vape" ? (pointer.down ? "sly" : "smug") : pointer.down || op.kick > .3 ? "happy" : "angry"; cat.turn.y = face * .45; cat.turn.x = clamp((chest.y + pointer.y) / 1400, -.4, .4); cat.look.set((pointer.x - x) / 500, -(pointer.y + y + 150) / 500, 1); cat.update(dt || .001);
    if (tool === "vape") { g.position.set(x - 46 * sz, y + 128 * sz, z + 92 * sz); g.quaternion.setFromAxisAngle(Z, .35); cat.group.updateMatrixWorld(true); cat.reach(1, g.position, V(.3, .5, .6)); cat.grip(1, .8); cat.reach(0, V(x + 88 * sz, y + 60 * sz, z + 40)); return; }
    g.position.copy(chest); g.position.x -= Math.cos(ang) * op.kick * 9; g.position.y -= Math.sin(ang) * op.kick * 9; g.quaternion.copy(qz.setFromAxisAngle(Z, ang)); if (left) g.quaternion.multiply(qy.setFromAxisAngle(t2.set(1, 0, 0), Math.PI)); g.updateMatrixWorld(true);
    op.muzzle.copy(g.userData.muzzle).applyMatrix4(g.matrixWorld); const front = g.userData.fore.clone().applyMatrix4(g.matrixWorld), grip = V(0, -4, 6).applyMatrix4(g.matrixWorld); cat.reach(left ? 1 : 0, front); cat.reach(left ? 0 : 1, grip); cat.grip(0, .8); cat.grip(1, .8);
  }

  let view = { bw: 1200, bh: 675, horizon: 440 };
  function frame(dt, t, v) {
    const step = slow ? dt * .25 : dt; update(step); const { c } = v, sx = calm ? 0 : rand(-shake, shake), sy = calm ? 0 : rand(-shake, shake), k = v.dpr * scale;
    c.setTransform(k, 0, 0, k, sx * k, sy * k); c.fillStyle = map === "field" ? "#6db4e2" : "#4a5590"; c.fillRect(-40, -40, W + 80, VIEW + 80); if (ready(art[map])) c.drawImage(art[map], (W - view.bw) * .72, VIEW - view.bh + 6, view.bw, view.bh);
    if (flash > .5 && !calm) { c.fillStyle = `rgba(255,240,190,${flash * .5})`; c.fillRect(-40, -40, W + 80, VIEW + 80); }
    cam.frame(-sx, W - sx, sy - VIEW, sy, 1500, (pointer.x / W - .5) * (calm ? 0 : 120), VIEW / 2 - view.horizon);

    for (const b of things) { b.born = Math.min(1, b.born + dt * 7); const o = b.view; o.position.set(b.position.x, -b.position.y, b.depth); o.quaternion.copy(qz.setFromAxisAngle(Z, -b.angle)); if (b.yaw) o.quaternion.multiply(qy.setFromAxisAngle(Y, b.yaw)); o.scale.setScalar(lerp(.5, 1, b.born)); if (o.userData.hot) { o.userData.hot.emissive.set("#ff5a2a"); o.userData.hot.emissiveIntensity = b.fuse != null ? 1.4 : 0; } }
    for (const q of cats) poseCat(q, step); aimOperator(dt);
    for (const r of rockets) { r.g.position.copy(r.p); r.g.quaternion.setFromUnitVectors(t1.set(1, 0, 0), r.dir); }
    beam.forEach((m, i) => { const s = tracers[tracers.length - 1 - i]; m.visible = !!s; if (s) { t1.copy(s.b).sub(s.a); const l = t1.length(); m.position.copy(s.a).addScaledVector(t1, .5); m.scale.x = l; m.quaternion.setFromUnitVectors(t2.set(1, 0, 0), t1.normalize()); } });
    flat.count = stains.length; stains.forEach((s, i) => { flat.setMatrixAt(i, mx.compose(p3.set(s.x, -GROUND + .6, s.z), I, s3.set(s.w * Math.min(1, s.t), 1, s.d * Math.min(1, s.t)))); flat.setColorAt(i, col.set(s.c)); }); flat.instanceMatrix.needsUpdate = true; if (flat.instanceColor) flat.instanceColor.needsUpdate = true;
    if (rain.visible) { drops.forEach((d, i) => { d.y += 1300 * step; if (d.y > GROUND) { d.y = -rand(0, 200); d.x = Math.random(); } rain.setMatrixAt(i, mx.compose(p3.set(d.x * (W + 200) - 100, -d.y, d.z), I, s3.set(1, d.l, 1))); }); rain.instanceMatrix.needsUpdate = true; }
    boomLight.intensity = flash * 2.2e4; st.render(cam, dt);
  }
  function resize(v) {
    scale = v.h / VIEW; W = v.w / scale; const tb = document.getElementById("tools").getBoundingClientRect(); GROUND = Math.min(588, VIEW - (tb.height + 26) / scale);
    // line the camera's horizon up with the horizon in the painted background
    view.bh = Math.max((VIEW - GROUND + 148) / .348, (W + 60) * .5625); view.bw = view.bh / .5625; view.horizon = VIEW - .348 * view.bh;
    st.size(v); floor.position.set(W / 2, -GROUND, 0);
    const sh = st.key.shadow.camera, r = Math.max(W, 700) * .62; st.key.position.set(W / 2 + 260, 420, 620); st.key.target.position.set(W / 2, -GROUND + 120, 0); Object.assign(sh, { left: -r, right: r, top: 620, bottom: -420, near: 50, far: 2600 }); sh.updateProjectionMatrix();
    for (let i = 0; i < 420; i++) { const z = rand(90, 330), h = rand(6, 26); tufts.setMatrixAt(i, mx.compose(p3.set(rand(-150, W + 150), -GROUND + h / 2 - 2, z), I, s3.set(1, h, 1))); tufts.setColorAt(i, col.set(pick(["#7fa318", "#9ac525", "#6d9410", "#8fb81d"]))); } tufts.instanceMatrix.needsUpdate = true; tufts.instanceColor.needsUpdate = true;
    Composite.remove(world, walls); walls = [Bodies.rectangle(W / 2, GROUND + 100, W + 800, 200), Bodies.rectangle(-50, 0, 100, 3000), Bodies.rectangle(W + 50, 0, 100, 3000)]; for (const b of walls) Body.setStatic(b, true); Composite.add(world, walls);
    for (const b of [...things, ...cats.flatMap((k) => k.parts)]) { Sleeping.set(b, false); if (b.position.x > W - 30) Body.setPosition(b, { x: W - 60, y: b.position.y - 40 }); }
    if (!opened) { opened = true; setUp(); }
  }
  /* a scene to break as soon as the page opens */
  function setUp() {
    const cx = W * .5, y = GROUND - 40;
    const pile = W > 700 ? [["crate", cx + 60, y], ["crate", cx + 128, y], ["crate", cx + 94, y - 68], ["barrel", cx + 200, y], ["barrel", cx + 94, y - 140], ["ball", cx - 390, y - 160], ["yarn", cx - 50, y], ["cat", cx - 210, y - 60], ["cat", cx + 370, y - 60]] : [["crate", W * .74, y], ["barrel", W * .74, y - 80], ["ball", W * .14, y - 100], ["cat", W * .4, y - 60]];
    for (const [k, x, yy] of pile) spawn(k, x, yy); cats.forEach((k, i) => { if (i) { scene.remove(k.cat.group); k.cat = new G.Cat({ coat: "tan", size: S }); scene.add(k.cat.group); } });
  }
  G.ready.then(() => stage(back, { resize, frame }));
  window.GatoSandbox = { cats, things };   // handy in the console
})();
