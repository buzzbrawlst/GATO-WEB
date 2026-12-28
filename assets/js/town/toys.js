/* Everything you can spawn, and what happens when it gets shot, thrown, dropped or blown up. */
window.GatoToys = ({ RAPIER: R, world, scene, town, player, camera, on }) => {
  const { clamp, lerp, rand, pick, sound } = window.Gato, G3 = window.Gato3D, { V, T } = G3, make = G3.props().make, toys = [], byBody = new Map(), MAX = 70, q = new T.Quaternion(), e = new T.Euler(), UP = V(0, 1, 0);
  const bits = new G3.Voxels(scene, 900), sparks = new G3.Voxels(scene, 500, { glow: true }), opts = { blood: true };
  const ground = (p, skip) => { const h = world.castRay(new R.Ray({ x: p.x, y: p.y, z: p.z }, { x: 0, y: -1, z: 0 }), 12, true, R.QueryFilterFlags.EXCLUDE_DYNAMIC, undefined, undefined, skip); return h ? p.y - h.timeOfImpact : null; };
  const { Npc } = window.GatoCats({ RAPIER: R, world, scene, ground, water: town.water });

  /* ---------- marks on walls and floors ---------- */
  const splat = (paint) => { const t = G3.pixels(32, 32, paint); return new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); }, blobby = (c, k, n) => (g) => { for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const d = Math.hypot(x - 15.5, y - 15.5) / 15.5; if (d + Math.random() * k < n) { g.fillStyle = pick(c); g.fillRect(x, y, 1, 1); } } };
  const MARKS = { burn: splat(blobby(["#0b0a10d0", "#14121ac0", "#1c1a24a0"], .55, 1)), blood: splat((g) => { blobby(["#8e1a18", "#a3211d", "#7a1414"], .5, .62)(g); for (let i = 0; i < 16; i++) { g.fillStyle = "#8e1a18"; g.fillRect(Math.random() * 30, Math.random() * 30, 2, 2); } }), hole: splat(blobby(["#0c0b12"], .4, .7)) }, flat = new T.PlaneGeometry(1, 1), marks = [];
  const mark = (kind, p, n, size) => { let m = marks.length > 70 ? marks.shift() : null; if (!m) { m = new T.Mesh(flat, MARKS[kind]); scene.add(m); } m.material = MARKS[kind]; m.position.set(p.x + n.x * .012, p.y + n.y * .012, p.z + n.z * .012); m.quaternion.setFromUnitVectors(V(0, 0, 1), n).multiply(q.setFromAxisAngle(V(0, 0, 1), rand(0, 6.28))); m.scale.setScalar(size); m.visible = true; marks.push(m); };
  const bleed = (p, n, v = 3) => { const f = ground(p) ?? p.y - 5; for (let i = 0; i < n; i++) (opts.blood ? bits : sparks).add({ x: p.x, y: p.y, z: p.z, vx: rand(-v, v), vy: rand(0, v * 1.3), vz: rand(-v, v), g: 14, s: rand(.03, .08), t: rand(.6, 1.6), f, c: opts.blood ? pick(["#a3211d", "#8e1a18", "#c0342b"]) : pick(["#fff6d6", "#f3dcb1", "#ffd23f"]) }); if (opts.blood && f > p.y - 2.5) mark("blood", V(p.x + rand(-.3, .3), f, p.z + rand(-.3, .3)), UP, rand(.5, 1.1)); };
  const shards = (p, n, colors, v = 3, s = .07) => { const f = ground(p) ?? p.y - 6; for (let i = 0; i < n; i++) bits.add({ x: p.x + rand(-.2, .2), y: p.y + rand(-.2, .2), z: p.z + rand(-.2, .2), vx: rand(-v, v), vy: rand(-.5, v * 1.2), vz: rand(-v, v), g: 13, s: rand(s * .4, s), t: rand(.8, 2.2), f, c: pick(colors) }); };

  /* ---------- the spawn list ---------- */
  const cube = R.ColliderDesc, scaled = (m, s) => { m.scale.setScalar(s); return m; }, held = (make0, s) => { const g = new T.Group(), m = make0(); m.scale.setScalar(s); g.add(m); g.userData.muzzle = m.userData.muzzle?.clone().multiplyScalar(s); return g; };
  const vapeMesh = () => { const g = new T.Group(), m = G3.props().mat, box = (w, h, d, x, y, c) => { const o = G3.props().solid(new T.BoxGeometry(w, h, d), m({ color: c, roughness: .4 })); o.position.set(x, y, 0); g.add(o); }; box(.075, .24, .05, 0, 0, "#6fbdec"); box(.077, .07, .052, 0, -.04, "#f3dcb1"); box(.045, .05, .035, 0, .145, "#1d1e3c"); box(.02, .02, .056, 0, .05, "#b52d25"); g.userData.muzzle = V(0, .17, 0); return g; };
  const goodsMat = ["#b52d25", "#2a5aa0", "#e0b23a", "#3f7a46", "#6b3f8f", "#d9d6cc"].map((c) => G3.props().mat({ color: c, roughness: .7 })), goodsGeo = new T.BoxGeometry(.18, .26, .12);
  const LIST = {
    crate: { name: "Crate", mass: 4, hp: 4, mesh: () => scaled(make.crate(), .62 / 66), shape: () => cube.cuboid(.31, .31, .31).setFriction(.7) },
    barrel: { name: "Barrel", mass: 7, mesh: () => scaled(make.barrel(), .92 / 69), shape: () => cube.cylinder(.46, .345).setFriction(.6) },
    ball: { name: "Ball", mass: 1, mesh: () => scaled(make.ball(), .4 / 37), shape: () => cube.ball(.4).setRestitution(.8).setFriction(.5) },
    yarn: { name: "Yarn", mass: 1.2, mesh: () => scaled(make.yarn(), .24 / 28), shape: () => cube.ball(.24).setRestitution(.35).setFriction(.9) },
    gun: { name: "Gun", mass: 2, tool: true, mesh: () => held(make.gun, .0056), shape: () => cube.cuboid(.36, .13, .05) },
    rocket: { name: "Rocket launcher", mass: 5, tool: true, mesh: () => held(make.rocket, .0058), shape: () => cube.cuboid(.66, .17, .13) },
    vape: { name: "Vape", mass: .5, tool: true, mesh: vapeMesh, shape: () => cube.cuboid(.06, .14, .05) },
    goods: { name: "Shopping", mass: .5, mesh: () => { const m = new T.Mesh(goodsGeo, pick(goodsMat)); m.castShadow = true; return m; }, shape: () => cube.cuboid(.09, .13, .06) },
  };
  const SPAWN = ["cat", "crate", "barrel", "ball", "yarn", "gun", "rocket", "vape"];
  function add(kind, p, yaw = rand(-3, 3), more = {}) {
    if (toys.length >= MAX) { const old = toys.find((t) => !t.keep && !t.tool && player.held !== t.b.handle); if (old) remove(old); }
    if (kind === "cat") { const c = new Npc(p, { yaw, ...more }); town.kinds.set(c.c.handle, { grip: "rough", toy: c }); byBody.set(c.b.handle, c); toys.push(c); return c; }
    const L = LIST[kind], mesh = L.mesh(), b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q.setFromAxisAngle(UP, yaw)).setCcdEnabled(true).setAngularDamping(.35).setLinearDamping(.05)), c = world.createCollider(L.shape().setMass(L.mass), b); mesh.traverse((o) => { o.castShadow = o.receiveShadow = true; }); scene.add(mesh);
    const o = { kind, b, c, mesh, hp: L.hp || 1, fuse: 0, last: V(), ...more }; town.kinds.set(c.handle, { grip: "rough", toy: o }); byBody.set(b.handle, o); toys.push(o); return o;
  }
  function remove(o) { const i = toys.indexOf(o); if (i < 0) return; o.dead = true; toys.splice(i, 1); player.hands.forEach((h) => { if (h.grip?.body?.handle === o.b.handle) player.release(h.i); if (h.tool === o) h.tool = null; }); byBody.delete(o.b.handle); town.kinds.delete(o.c.handle); if (o.gone) o.gone(); else { world.removeRigidBody(o.b); scene.remove(o.mesh); } }

  /* ---------- getting hurt ---------- */
  function smash(pane, v = V()) { if (!town.smash(pane)) return; sound.hiss(); sound.pop(); const f = ground(pane.p) ?? pane.p.y - 2; for (let i = 0; i < 38; i++) { const p = V(rand(-.5, .5) * pane.w, rand(-.5, .5) * pane.h, 0).applyQuaternion(pane.q).add(pane.p); sparks.add({ x: p.x, y: p.y, z: p.z, vx: rand(-1.4, 1.4) + v.x * .25, vy: rand(-.5, 2), vz: rand(-1.4, 1.4) + v.z * .25, g: 13, s: rand(.03, .10), t: rand(.7, 1.8), f, c: pick(["#cfe8f5", "#9fc7de", "#e9f6fb"]) }); } on.glass?.(); }
  function spill(p, r, v = 3) { const hit = town.knock(p, r); hit.slice(0, 9).forEach((c) => { const o = add("goods", c.clone().add(V(rand(-.1, .1), .05, rand(-.1, .1)))); const d = c.clone().sub(p).normalize(); o.b.setLinvel({ x: d.x * v + rand(-1, 1), y: rand(1, v), z: d.z * v + rand(-1, 1) }, true); o.b.setAngvel({ x: rand(-9, 9), y: rand(-9, 9), z: rand(-9, 9) }, true); }); if (hit.length) shards(hit[0], hit.length * 4, ["#b52d25", "#2a5aa0", "#e0b23a", "#d9d6cc"], v, .09); }
  function hurt(o, n, p, v) {
    if (o.dead) return;
    if (o.kind === "cat") { bleed(p, n > 1 ? 34 : 16); if (o.hurt(n, 2.6)) on.ko?.(o); return; }
    if (o.kind === "barrel") { if (!o.fuse) { o.fuse = n > 2 ? rand(.08, .25) : .001; } return; }
    if (o.kind === "crate") { shards(p, 7, ["#9c8259", "#7f6a46", "#6b5636"]); if ((o.hp -= n) <= 0) { const t = o.b.translation(); shards(t, 46, ["#9c8259", "#a08760", "#7f6a46", "#4e3b28"], 4, .16); sound.thud(.7); remove(o); on.crate?.(); } return; }
    if (o.kind === "ball" && n >= 1) { const t = o.b.translation(); shards(t, 30, ["#eceae4", "#2a5aa0", "#c0342b", "#e0b23a"], 3.4, .12); sound.pop(); remove(o); return; }
    if (o.kind === "yarn") shards(p, 8, ["#9a4f86", "#b566a0"]);
  }
  let chain = 0, chainT = 0;
  function explode(p, power = 1, by = "barrel") {
    const r = 6.2 * power; sound.boom(); town.flash(p, "#ffb35c", 5, 17 * power, .5); const f = ground(V(p.x, p.y + .4, p.z)) ?? p.y - 6;
    for (let i = 0; i < 70; i++) { const d = V(rand(-1, 1), rand(-.3, 1.2), rand(-1, 1)).normalize(), v = rand(2, 13); sparks.add({ x: p.x, y: p.y, z: p.z, vx: d.x * v, vy: d.y * v, vz: d.z * v, g: 5, drag: .94, s: rand(.12, .42), t: rand(.25, .75), f, c: pick(["#fff3c4", "#ffd23f", "#ff9a2e", "#f0572b"]) }); }
    for (let i = 0; i < 34; i++) bits.add({ x: p.x + rand(-.6, .6), y: p.y + rand(0, .8), z: p.z + rand(-.6, .6), vx: rand(-2.4, 2.4), vy: rand(1, 4), vz: rand(-2.4, 2.4), g: -1, drag: .97, grow: .35, s: rand(.25, .6), t: rand(.9, 2.2), c: pick(["#3a3944", "#4a4954", "#2a2932"]) }); shards(p, 26, ["#c0342b", "#343655", "#2b2d57"], 9, .16); if (f > p.y - 1.8) mark("burn", V(p.x, f, p.z), UP, 3.6 * power);
    chain = chainT > 0 ? chain + 1 : 1; chainT = 1.6; if (by === "barrel") on.chain?.(chain);
    for (const pane of town.panes) if (!pane.gone && pane.p.distanceTo(p) < r * 1.15) smash(pane, pane.p.clone().sub(p).normalize().multiplyScalar(14)); spill(p, r * .62, 6);
    for (const o of [...toys]) { if (o.dead || o.tool_held) continue; const t = o.b.translation(), d = V(t.x - p.x, t.y - p.y + .35, t.z - p.z), l = d.length(); if (l > r) continue; const k = 1 - l / r, block = l > 1 && wall(p, V(t.x, t.y, t.z)); d.normalize(); const push = (block ? .3 : 1) * k * 17; o.b.setLinvel(add3(o.b.linvel(), d, push), true); o.b.setAngvel({ x: rand(-9, 9), y: rand(-9, 9), z: rand(-9, 9) }, true); if (!block) hurt(o, k > .55 ? 3 : 1, t, d); }
    const d = player.p.clone().sub(p); d.y += .5; const l = d.length(); if (l < r * 1.1 && !(l > 1.2 && wall(p, player.p))) { const k = 1 - l / (r * 1.1); d.normalize(); player.hands.forEach((h) => { if (h.grip && !h.grip.carry) { player.release(h.i); h.wait = .3; } }); const v = player.body.linvel(); player.body.setLinvel({ x: v.x + d.x * k * 13, y: Math.max(v.y, 0) + 3 + d.y * k * 12, z: v.z + d.z * k * 13 }, true); player.jumpLock = .25; player.grounded = false; if (k > .5) player.stun = .5; player.cat.say(.4); }
  }
  const add3 = (v, d, k) => ({ x: v.x + d.x * k, y: v.y + d.y * k, z: v.z + d.z * k });
  const wall = (a, b) => { const d = b.clone().sub(a), l = d.length(); d.divideScalar(l); const h = world.castRay(new R.Ray(a, d), l - .3, true, R.QueryFilterFlags.EXCLUDE_DYNAMIC, undefined, player.shape); return !!h && !town.surface(h.collider)?.pane; };

  /* ---------- guns, rockets and clouds ---------- */
  const rockets = [], tracers = []; const beam = new T.MeshBasicMaterial({ color: "#fff0b0", transparent: true, opacity: .8, depthWrite: false }), bar = new T.BoxGeometry(.016, .016, 1), clouds = [];
  const aimAt = (out = V()) => { const d = camera.getWorldDirection(V()), skip = Math.max(0, player.p.clone().sub(camera.position).dot(d) + (player.view === "first" ? 0 : .35)), o = camera.position.clone().addScaledVector(d, skip), h = world.castRay(new R.Ray(o, d), 160, true, undefined, undefined, player.shape); return out.copy(o).addScaledVector(d, h ? Math.max(h.timeOfImpact, 1.2) : 120); };
  /* the end of the barrel, or just short of whatever it's poking into */
  const muzzle = (h) => { const m = h.tool.mesh.localToWorld(h.tool.mesh.userData.muzzle.clone()), s = player.shoulder(h.i), d = m.clone().sub(s), l = d.length(); d.divideScalar(l); const hit = world.castRay(new R.Ray(s, d), l, true, undefined, undefined, player.shape); return hit && !town.surface(hit.collider)?.pane ? s.addScaledVector(d, Math.max(.05, hit.timeOfImpact - .12)) : m; };
  function shoot(h) {
    const from = muzzle(h), to = aimAt(), d = to.sub(from).normalize(); d.x += rand(-.008, .008); d.y += rand(-.008, .008); d.normalize(); sound.shot(); h.kick = 1; town.flash(from, "#ffd98a", 2.2, 6, .07); for (let i = 0; i < 5; i++) sparks.add({ x: from.x, y: from.y, z: from.z, vx: d.x * 6 + rand(-2, 2), vy: d.y * 6 + rand(-2, 2), vz: d.z * 6 + rand(-2, 2), g: 0, s: rand(.05, .11), t: .08, c: pick(["#fff3c4", "#ffd23f"]) });
    const start = V(player.p.x, player.p.y + .1, player.p.z), back = from.clone().sub(start).length(); let o = from.clone().addScaledVector(d, -Math.min(.5, back)), left = 120, end = from.clone().addScaledVector(d, 90);
    for (let k = 0; k < 4; k++) {   // glass doesn't stop a bullet
      const hit = world.castRayAndGetNormal(new R.Ray(o, d), left, true, undefined, undefined, player.shape); if (!hit) break; const p = o.clone().addScaledVector(d, hit.timeOfImpact), n = V(hit.normal.x, hit.normal.y, hit.normal.z), s = town.surface(hit.collider); end = p; left -= hit.timeOfImpact;
      if (s?.pane) { smash(s.pane, d.clone().multiplyScalar(6)); o = p.clone().addScaledVector(d, .05); continue; }
      const B = hit.collider.parent(), toy = s?.toy; if (B?.isDynamic()) B.applyImpulseAtPoint({ x: d.x * 14, y: d.y * 14 + 3, z: d.z * 14 }, p, true); if (toy) hurt(toy, 1, p, d); else { spill(p, .5, 2); shards(p.clone().addScaledVector(n, .05), 7, ["#9aa0ae", "#6d7180", "#c9c9c9"], 2, .05); if (!B?.isDynamic()) mark("hole", p, n, .12); } break;
    }
    const L = end.distanceTo(from), m = new T.Mesh(bar, beam); m.scale.z = L; m.position.copy(from).lerp(end, .5); m.lookAt(end); scene.add(m); tracers.push({ m, t: .05 });
  }
  function launch(h) { const from = muzzle(h), d = aimAt().sub(from).normalize(), m = new T.Group(), body = new T.Mesh(new T.CylinderGeometry(.06, .06, .34, 8), G3.props().mat("#b52d25")), tip = new T.Mesh(new T.ConeGeometry(.06, .14, 8), G3.props().mat("#f3dcb1")); body.rotation.x = Math.PI / 2; tip.rotation.x = Math.PI / 2; tip.position.z = .24; m.add(body, tip); m.position.copy(from); m.lookAt(from.clone().add(d)); scene.add(m); rockets.push({ m, d, p: from.clone(), v: 17, t: 6 }); sound.launch(); h.kick = 1.6; town.flash(from, "#ffb35c", 2.5, 8, .16); player.body.applyImpulse({ x: -d.x * 22, y: -d.y * 22, z: -d.z * 22 }, true); }
  const cloudMat = new T.MeshLambertMaterial({ color: "#eef4f7", transparent: true, opacity: .34, depthWrite: false }), cloudGeo = new T.SphereGeometry(1, 9, 7);
  function puff(h, big) { const f = player.forward(V(), clamp(player.pitch, -.6, .9)), from = V(player.p.x, player.p.y + .42, player.p.z).addScaledVector(f, .45); sound.puff(); const n = 5 + big * 16 | 0; for (let i = 0; i < n; i++) { const m = new T.Mesh(cloudGeo, cloudMat.clone()); m.position.copy(from); m.scale.setScalar(.05); scene.add(m); const v = f.clone().multiplyScalar(rand(.8, 2.6 + big * 1.6)).add(V(rand(-.5, .5), rand(-.2, .5), rand(-.5, .5)).multiplyScalar(.6 + big)); clouds.push({ m, v, t: 0, life: rand(2.2, 4 + big * 2), s: rand(.2, .38) * (1 + big * .8), wait: i * .018 }); } player.cat.say(.5); on.puff?.(big); }

  /* pick up: the thing leaves the physics world and lives in the paw until it's dropped */
  function equip(i, o) { const h = player.hands[i]; h.grip = null; h.plant = null; player.held = undefined; h.tool = o; o.tool_held = true; o.wait = .22; o.b.setEnabled(false); on.tool?.(o.kind, true); }
  function drop(i) { const h = player.hands[i], o = h.tool; if (!o) return; h.tool = null; h.wait = .45; o.tool_held = false; const p = o.mesh.position, r = o.mesh.quaternion, f = player.forward(V(), player.pitch + .2); o.b.setEnabled(true); o.b.setTranslation(p, true); o.b.setRotation(r, true); const v = player.v; o.b.setLinvel({ x: v.x + f.x * 5, y: v.y + 2 + f.y * 4, z: v.z + f.z * 5 }, true); o.b.setAngvel({ x: rand(-4, 4), y: rand(-4, 4), z: rand(-4, 4) }, true); on.tool?.(o.kind, false); }

  /* ---------- every physics step ---------- */
  function step(dt) {
    chainT -= dt; const pp = player.p;
    for (const o of [...toys]) {
      if (o.dead || o.tool_held) continue; const mine = player.held === o.b.handle || player.hands.some((h) => h.grip?.body?.handle === o.b.handle), p = o.b.translation(), v = o.b.linvel(); if (p.y < -20) { if (o.keep) { o.b.setTranslation(o.home || { x: 0, y: 3, z: 0 }, true); o.b.setLinvel({ x: 0, y: 0, z: 0 }, true); } else remove(o); continue; }
      if (mine && LIST[o.kind]?.tool) { const h = player.hands.find((k) => k.grip?.body?.handle === o.b.handle); if (h) { equip(h.i, o); continue; } }
      if (o.kind === "cat") o.step(dt, pp, mine);
      else { const deep = town.water(p); if (deep !== null && p.y < deep + .15) { const k = clamp((deep + .15 - p.y) / .5, 0, 1), sink = LIST[o.kind].tool ? .8 : 1.5; o.b.setLinvel({ x: v.x * (1 - 1.5 * dt), y: v.y * (1 - 2.5 * dt) + 14 * k * sink * dt, z: v.z * (1 - 1.5 * dt) }, true); } }
      // hard knocks: how much did its speed change since the last step?
      const jolt = Math.hypot(v.x - o.last?.x || 0, v.y - o.last?.y || 0, v.z - o.last?.z || 0), fast = Math.hypot(v.x, v.y, v.z); if (o.last && !mine && !o.was_mine && !o.fresh) {
        if (jolt > 3) sound.thud(clamp(jolt / 40, .04, .4)); if (jolt > 9 && o.kind === "barrel") hurt(o, 3, p); else if (jolt > 9.5 && o.kind === "cat") { hurt(o, jolt > 17 ? 2 : .5, p); } else if (jolt > 11 && o.kind === "crate") hurt(o, 1.5, p);
        else if (o.kind === "cat" && jolt > 5) o.limp = Math.max(o.limp, 1.2);
      } if (o.dead) continue; o.fresh = false; o.was_mine = mine; (o.last ||= V()).set(v.x, v.y, v.z);
      if (fast > 5) { const L = fast * dt * 2 + .4, h = world.castRay(new R.Ray(p, { x: v.x / fast, y: v.y / fast, z: v.z / fast }), L, true, undefined, undefined, undefined, o.b), s = h && town.surface(h.collider); if (s?.pane) smash(s.pane, V(v.x, v.y, v.z)); else if (s?.toy?.kind === "cat" && fast > 7 && s.toy !== o && !s.toy.loose) { s.toy.limp = 2; s.toy.b.applyImpulse({ x: v.x * 2, y: 12, z: v.z * 2 }, true); hurt(s.toy, .5, p); } }
      if (o.dead) continue; if (o.fuse > 0 && (o.fuse -= dt) <= 0) { const at = V(p.x, p.y, p.z); remove(o); explode(at); }
    }
    // Gato goes through windows too, if he's quick
    const pv = player.v, sp = pv.length(); if (sp > 5.6) { const h = world.castRay(new R.Ray(pp, { x: pv.x / sp, y: pv.y / sp, z: pv.z / sp }), .5 + sp * dt * 2, true, undefined, undefined, player.shape), s = h && town.surface(h.collider); if (s?.pane && smash(s.pane, pv) !== false) on.leap?.(); }
    for (let i = rockets.length; i--;) { const k = rockets[i], L = k.v * dt; k.v = Math.min(34, k.v + 30 * dt); k.t -= dt; const h = world.castRay(new R.Ray(k.p, k.d), L + .15, true, undefined, undefined, player.shape), s = h && town.surface(h.collider); if (h && s?.pane) { smash(s.pane, k.d.clone().multiplyScalar(8)); } if (h && !s?.pane || k.t < 0) { const at = k.p.clone().addScaledVector(k.d, (h?.timeOfImpact || 0) - .12); scene.remove(k.m); rockets.splice(i, 1); explode(at, 1.1, "rocket"); continue; } k.p.addScaledVector(k.d, L); }
    // triggers
    for (const h of player.hands) { const o = h.tool; if (!o) continue; o.wait -= dt; const down = player.input.paw[h.i]; if (!down) o.ready = true; if (o.kind === "vape") { if (down && o.ready) { o.breath = Math.min(1.4, (o.breath || 0) + dt); } else if (o.breath) { puff(h, o.breath / 1.4); o.breath = 0; } continue; } if (!down || !o.ready || o.wait > 0) continue; if (o.kind === "gun") { o.wait = .11; shoot(h); } else { o.wait = .85; launch(h); } }
  }
  /* ---------- every drawn frame ---------- */
  const m4 = new T.Matrix4(), X = V(), Y = V(), Z = V();
  function draw(dt) {
    for (const o of toys) { if (o.kind === "cat") { o.draw(dt, player.p, camera); continue; } if (o.tool_held) continue; const p = o.b.translation(), r = o.b.rotation(); o.mesh.position.set(p.x, p.y, p.z); o.mesh.quaternion.set(r.x, r.y, r.z, r.w); if (o.kind === "barrel" && o.mesh.userData.hot) o.mesh.userData.hot.emissive.set(o.fuse > 0 ? "#ff6a2a" : "#000000"); }
    const to = player.hands.some((h) => h.tool) ? aimAt() : null;
    for (const h of player.hands) { const o = h.tool; if (!o) continue; if (o.kind === "vape") { const f = player.forward(V()); o.mesh.position.copy(h.at).addScaledVector(f, .06); o.mesh.position.y += .1; if (o.breath) { o.mesh.position.lerp(V(player.p.x + f.x * .42, player.p.y + .28, player.p.z + f.z * .42), .8); h.at.lerp(o.mesh.position, .6); } o.mesh.quaternion.setFromAxisAngle(UP, player.yaw); continue; } o.mesh.position.copy(h.at); X.copy(to).sub(h.at).normalize(); Z.crossVectors(X, UP).normalize(); Y.crossVectors(Z, X); o.mesh.quaternion.setFromRotationMatrix(m4.makeBasis(X, Y, Z)); o.mesh.position.addScaledVector(X, -.02 + (h.kick || 0) * -.08).addScaledVector(Y, .05); if (o.kind === "rocket") o.mesh.position.addScaledVector(Y, .02); o.mesh.updateMatrixWorld(true); }
    for (let i = tracers.length; i--;) if ((tracers[i].t -= dt) <= 0) { scene.remove(tracers[i].m); tracers.splice(i, 1); }
    for (const k of rockets) { k.m.position.copy(k.p); for (let i = 0; i < 2; i++) { sparks.add({ x: k.p.x - k.d.x * .3, y: k.p.y - k.d.y * .3, z: k.p.z - k.d.z * .3, vx: rand(-.6, .6), vy: rand(-.6, .6), vz: rand(-.6, .6), g: 0, s: rand(.08, .18), t: rand(.1, .25), c: pick(["#ffd23f", "#ff9a2e"]) }); bits.add({ x: k.p.x - k.d.x * .4, y: k.p.y - k.d.y * .4, z: k.p.z - k.d.z * .4, vx: rand(-.4, .4), vy: rand(0, .6), vz: rand(-.4, .4), g: -.4, grow: .4, s: rand(.1, .2), t: rand(.5, 1.1), c: pick(["#8b8a96", "#6f6e7a"]) }); } }
    for (let i = clouds.length; i--;) { const c = clouds[i]; if ((c.wait -= dt) > 0) continue; c.t += dt; const k = c.t / c.life; c.v.multiplyScalar(Math.exp(-1.5 * dt)); c.v.y += .1 * dt; c.m.position.addScaledVector(c.v, dt); c.m.scale.setScalar(c.s * (.3 + 1.5 * Math.sqrt(k))); c.m.material.opacity = .34 * (1 - k); if (k >= 1) { scene.remove(c.m); c.m.material.dispose(); clouds.splice(i, 1); } }
    bits.update(dt, -50); sparks.update(dt, -50);
  }
  function tidy() { for (const o of [...toys]) if (!o.keep) remove(o); for (const m of marks) scene.remove(m); marks.length = 0; town.tidy(); }
  return { add, remove, toys, LIST, SPAWN, explode, smash, step, draw, drop, equip, tidy, opts, bits, sparks, ground, mark };
};
