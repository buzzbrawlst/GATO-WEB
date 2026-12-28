/* The real Gato, live in 3D. Loads the avatar, bends the arms to wherever the paws should be, and blends the face.
   Used by Sandbox, Climb and Horror. Needs vendor/three.min.js and model/gato-model.js first. */
window.Gato3D = (() => {
  const T = window.THREE, { clamp, lerp, rand } = window.Gato, M = window.GATO_MODEL;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

  /* ---------- unpack the model ---------- */
  const H = M.head, raw = Uint8Array.from(atob(M.bin), (c) => c.charCodeAt(0)).buffer; M.bin = "";
  const read = (Kind, [at, n]) => new Kind(raw, at, n);
  const geo = new T.BufferGeometry(), shapes = {};
  geo.setIndex(new T.BufferAttribute(read(Uint16Array, H.index), 1));
  geo.setAttribute("position", new T.BufferAttribute(Float32Array.from(read(Int16Array, H.pos), (v) => v / 32767 * H.scale), 3));
  geo.setAttribute("normal", new T.BufferAttribute(read(Int8Array, H.nor), 3, true));
  geo.setAttribute("uv", new T.BufferAttribute(read(Uint16Array, H.uv), 2, true));
  geo.setAttribute("skinIndex", new T.BufferAttribute(read(Uint8Array, H.si), 4));
  geo.setAttribute("skinWeight", new T.BufferAttribute(read(Uint8Array, H.sw), 4, true));
  geo.morphTargetsRelative = true;
  geo.morphAttributes.position = H.morphs.map((m, k) => {
    const full = new Float32Array(H.count * 3), ids = read(Uint16Array, m.i), d = read(Int16Array, m.d); shapes[m.n] = k;
    ids.forEach((v, i) => { for (let c = 0; c < 3; c++) full[v * 3 + c] = d[i * 3 + c] / 32767 * m.s; });
    return new T.BufferAttribute(full, 3);
  });
  const skin = new T.Texture(); skin.colorSpace = T.SRGBColorSpace; skin.anisotropy = 4;
  const ready = new Promise((ok) => { const im = new Image(); im.onload = () => { skin.image = im; skin.needsUpdate = true; ok(); }; im.src = M.texture; });
  const inverses = H.inv.map((m) => new T.Matrix4().fromArray(m)), bind = new T.Matrix4().fromArray(H.bind);
  const coats = { white: "#ffffff", tan: "#d8b083", grey: "#aab4cc" }, mats = {};
  const fur = (coat) => (mats[coat] ??= new T.MeshStandardMaterial({ map: skin, color: coats[coat], roughness: .95, metalness: 0 }));

  /* ---------- faces: each mood is a mix of the avatar's own shapes ---------- */
  const MOODS = {
    calm: { Smile: .25 }, happy: { Happy: 1, JawOpen: .25 }, sad: { Sad: 1, EarDroop: .8, PupilDilate: .5 }, angry: { Angry: 1, EarBack: .7, PupilSlit: .8, JawOpen: .15 },
    shocked: { Surprised: 1, EyeWide: .4, PupilDilate: .8, JawOpen: .35 }, smug: { Smug: 1 }, sly: { Smug: .6, Squint: .5, Smile: .5 }, sleepy: { Sleepy: 1 }, dazed: { Squint: .4, TongueOut: .8, JawOpen: .5, EarDroop: .6 },
  };
  const q1 = new T.Quaternion(), q2 = new T.Quaternion(), q3 = new T.Quaternion(), e1 = new T.Euler(), a = V(), b = V(), c = V(), d = V(), pole = V();

  class Cat {
    constructor({ coat = "white", size = 1 } = {}) {
      this.group = new T.Group(); this.group.scale.setScalar(size); this.size = size; this.mood = "calm"; this.coat = coat; this.time = rand(0, 9); this.blink = rand(1, 4); this.meow = 0;
      this.look = V(0, 0, 1); this.turn = { x: 0, y: 0, z: 0 }; this.lean = { x: 0, z: 0 };
      const nodes = H.nodes.map((n) => { const o = H.joints.length && H.joints.includes(H.nodes.indexOf(n)) ? new T.Bone() : new T.Group(); o.name = n.n; o.position.fromArray(n.t); o.quaternion.fromArray(n.q); o.scale.fromArray(n.s); return o; });
      H.nodes.forEach((n, i) => (n.p < 0 ? this.group : nodes[n.p]).add(nodes[i]));
      this.bones = Object.fromEntries(nodes.map((o) => [o.name, o]));
      const mesh = this.mesh = new T.SkinnedMesh(geo, fur(coat)); mesh.applyMatrix4(bind); this.group.add(mesh);
      mesh.bind(new T.Skeleton(H.joints.map((i) => nodes[i]), inverses), bind); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
      this.w = new Float32Array(H.morphs.length); mesh.morphTargetInfluences = Array.from(this.w);
      // remember the rest pose, measured in the cat's own space
      this.group.updateMatrixWorld(true); const inv = this.group.matrixWorld.clone().invert(); this.rest = {};
      for (const o of nodes) this.rest[o.name] = { p: o.position.clone(), q: o.quaternion.clone(), wp: o.getWorldPosition(V()).applyMatrix4(inv), wq: o.getWorldQuaternion(new T.Quaternion()) };
      this.arms = ["L", "R"].map((s) => { const up = this.rest["UpperArm_" + s], fo = this.rest["Forearm_" + s], ha = this.rest["Hand_" + s], tip = this.rest["Middle1_" + s]; return { s, side: s === "L" ? 1 : -1, l1: up.wp.distanceTo(fo.wp), l2: fo.wp.distanceTo(ha.wp), d1: fo.wp.clone().sub(up.wp).normalize(), d2: ha.wp.clone().sub(fo.wp).normalize(), d3: tip.wp.clone().sub(ha.wp).normalize(), hand: tip.wp.distanceTo(ha.wp) }; });
    }
    /* Reach a paw to a world point. arm 0 is the cat's left (screen right when it faces you). dir: which way the fingers point. */
    reach(i, target, dir = null, maxStretch = 1.35) {
      const A = this.arms[i], up = this.bones["UpperArm_" + A.s], fo = this.bones["Forearm_" + A.s], ha = this.bones["Hand_" + A.s];
      this.group.updateMatrixWorld(true); a.copy(target); this.group.worldToLocal(a);
      this.group.worldToLocal(up.getWorldPosition(b));                                   // b: shoulder, a: target
      if (dir) { d.copy(dir).applyQuaternion(q1.copy(this.group.quaternion).invert()).normalize(); a.addScaledVector(d, -A.hand * .6); }
      c.copy(a).sub(b); let len = c.length() || .001; c.divideScalar(len);
      const full = (A.l1 + A.l2) * .995, k = clamp(len / full, 1, maxStretch), l1 = A.l1 * k, l2 = A.l2 * k; len = Math.min(len, full * k);
      const along = clamp((l1 * l1 - l2 * l2 + len * len) / (2 * len), -l1, l1), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
      pole.set(A.side * .9, .12, -.55); pole.addScaledVector(c, -pole.dot(c)).normalize();
      const elbow = V().copy(b).addScaledVector(c, along).addScaledVector(pole, out), wrist = V().copy(b).addScaledVector(c, len);
      fo.position.copy(this.rest["Forearm_" + A.s].p).multiplyScalar(k); ha.position.copy(this.rest["Hand_" + A.s].p).multiplyScalar(k);
      const d1 = elbow.clone().sub(b).normalize(), d2 = wrist.sub(elbow).normalize(), chest = this.localQ(this.bones.Chest);
      q1.setFromUnitVectors(A.d1, d1).multiply(this.rest["UpperArm_" + A.s].wq); const Q1 = q1.clone();
      up.quaternion.copy(chest.invert()).multiply(q1);
      q2.setFromUnitVectors(A.d2, d2).multiply(this.rest["Forearm_" + A.s].wq); const Q2 = q2.clone(); fo.quaternion.copy(Q1.invert()).multiply(q2);
      q3.setFromUnitVectors(A.d3, dir ? d : d2).multiply(this.rest["Hand_" + A.s].wq); ha.quaternion.copy(Q2.invert()).multiply(q3);
    }
    localQ(o) { const q = o.getWorldQuaternion(new T.Quaternion()); return this.group.getWorldQuaternion(new T.Quaternion()).invert().multiply(q); }
    /* Curl the fingers: 0 flat, 1 closed. */
    grip(i, k) { const A = this.arms[i]; for (const f of ["Index", "Middle", "Ring"]) for (const n of [1, 2]) { const nm = f + n + "_" + A.s, o = this.bones[nm]; o.quaternion.copy(this.rest[nm].q).multiply(q1.setFromEuler(e1.set(k * .7, 0, 0))); } }
    say(t = .35) { this.meow = t; }
    /* Advance face, eyes, ears, tail. Call once a frame, before reach(). */
    update(dt) {
      this.time += dt; const m = MOODS[this.mood] || MOODS.calm, inf = this.mesh.morphTargetInfluences, k = 1 - Math.exp(-16 * dt), t = this.time;
      if ((this.blink -= dt) < -.13) this.blink = rand(1.6, 5); this.meow = Math.max(0, this.meow - dt);
      for (const n in shapes) { let v = m[n] || 0; if (n === "JawOpen" && this.meow > 0) v = Math.max(v, .9); if (n === "Breathe") v = .5 + .5 * Math.sin(t * 2.2); inf[shapes[n]] = lerp(inf[shapes[n]], v, k); }
      if (this.blink < 0 && !m.Happy && !m.Surprised) inf[shapes.Blink] = 1;
      const spin = (n, x, y, z) => { this.bones[n].quaternion.copy(q1.setFromEuler(e1.set(x, y, z))).multiply(this.rest[n].wq); const p = this.rest[H.nodes[H.nodes.findIndex((o) => o.n === n)].p >= 0 ? H.nodes[H.nodes.find((o) => o.n === n).p].n : ""]; if (p) this.bones[n].quaternion.premultiply(q2.copy(p.wq).invert()); };
      spin("Chest", this.lean.x, 0, this.lean.z); spin("Head", this.turn.x, this.turn.y, this.turn.z);
      const lx = clamp(this.look.x, -1, 1) * .42, ly = clamp(this.look.y, -1, 1) * .3; spin("Eye_L", -ly, lx, 0); spin("Eye_R", -ly, lx, 0);
      for (let i = 1; i < 5; i++) spin("Tail" + i, 0, Math.sin(t * 2.6 - i * .7) * .22, 0);
    }
  }

  /* ---------- a camera locked to a flat play area: anything at z = 0 lands exactly on its 2D spot, but you see the tops and sides ---------- */
  class PlaneCamera extends T.PerspectiveCamera {
    frame(x0, x1, y0, y1, dist, liftX = 0, liftY = 0) {
      const cx = (x0 + x1) / 2 + liftX, cy = (y0 + y1) / 2 + liftY, n = dist * .1, k = n / dist;
      this.position.set(cx, cy, dist); this.rotation.set(0, 0, 0);
      this.projectionMatrix.makePerspective((x0 - cx) * k, (x1 - cx) * k, (y1 - cy) * k, (y0 - cy) * k, n, dist * 4); this.projectionMatrixInverse.copy(this.projectionMatrix).invert(); this.updateMatrixWorld(true);
    }
    updateProjectionMatrix() {}
  }

  /* ---------- renderer + lights ---------- */
  function studio(canvas, { shadows = true, sun = 2.6, sky = 1.7 } = {}) {
    let gl; try { gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true }); }
    catch (err) { const p = document.createElement("p"); p.className = "no3d"; p.textContent = "This toy needs 3D graphics, and they're switched off in this browser. Try another browser, or turn on hardware acceleration."; canvas.after(p); throw err; }
    gl.setClearColor(0, 0); gl.outputColorSpace = T.SRGBColorSpace; gl.shadowMap.enabled = shadows; gl.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene(), hemi = new T.HemisphereLight("#eaf4ff", "#7c8a4a", sky), key = new T.DirectionalLight("#fff1d6", sun); scene.add(hemi, key, key.target);
    if (shadows) { key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0006; key.shadow.normalBias = 1.2; }
    /* Start sharp. If the device can't keep up, soften the picture first, then drop the shadows. */
    let w = 1, h = 1, top = 1, level = 0, slow = 0, seen = 0;
    const LEVELS = [1.75, 1.25, 1, .75], apply = () => { gl.setPixelRatio(Math.min(LEVELS[level], top)); gl.setSize(w, h, false); };
    const size = (v) => { w = v.w; h = v.h; top = v.dpr; apply(); };
    const render = (cam, dt) => {
      gl.render(scene, cam); if (dt <= 0 || ++seen < 40) return;
      slow = lerp(slow, dt > 1 / 38 ? 1 : 0, .04); if (slow < .75) return; slow = 0; seen = 0;
      if (level < LEVELS.length - 1) { level++; apply(); gl.render(scene, cam); }   // draw again straight away: resizing blanks the picture
      else if (key.castShadow) { key.castShadow = false; }
    };
    return { gl, scene, hemi, key, size, render };
  }
  /* Pixel-art textures drawn in code, always crisp. */
  function pixels(w, h, paint, repeat) { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; paint(cv.getContext("2d"), w, h); const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.magFilter = T.NearestFilter; if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); } return t; }

  /* ---------- props ---------- */
  const mat = (o) => new T.MeshStandardMaterial({ roughness: .85, metalness: 0, ...(typeof o === "string" ? { color: o } : o) });
  const solid = (g, m) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
  let kit;
  function props() {
    if (kit) return kit;
    const wood = ["#8d7751", "#86704b", "#94805a", "#7f6a46"], pick = (l) => l[(Math.random() * l.length) | 0];
    const crateTex = pixels(32, 32, (g) => {
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { g.fillStyle = pick(["#9c8259", "#a08760", "#967c54"]); g.fillRect(x, y, 1, 1); }
      g.fillStyle = "#4e3b28"; for (const y of [9, 15, 21]) g.fillRect(4, y, 24, 1);
      for (let i = 0; i < 9; i++) { g.fillStyle = "#84694577"; g.fillRect(5 + Math.random() * 14, 5 + ((i * 5) % 22), 7, 1); }
      const beam = (x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { g.fillStyle = pick(wood); g.fillRect(i, j, 1, 1); } g.fillStyle = "#b09a70"; g.fillRect(x, y, w, 1); g.fillStyle = "#5f4d31"; g.fillRect(x, y + h - 1, w, 1); };
      beam(0, 0, 32, 5); beam(0, 27, 32, 5); beam(0, 5, 5, 22); beam(27, 5, 5, 22);
      g.fillStyle = "#3b3d5c"; for (const x of [1, 29]) for (const y of [1, 29]) g.fillRect(x, y, 2, 2);
    });
    const barrelTex = pixels(64, 24, (g) => {
      for (let y = 0; y < 24; y++) for (let x = 0; x < 64; x++) { g.fillStyle = pick(["#c0342b", "#c0342b", "#c83b31", "#b52f27"]); g.fillRect(x, y, 1, 1); }
      g.fillStyle = "#2b2d57"; g.fillRect(0, 4, 64, 2); g.fillRect(0, 18, 64, 2); g.fillStyle = "#f3dcb1";
      for (const x of [14, 46]) { g.fillRect(x, 7, 4, 6); g.fillRect(x + 1, 13, 2, 1); g.fillRect(x + 1, 15, 2, 2); }
    });
    const ballTex = pixels(96, 48, (g) => { ["#eceae4", "#2a5aa0", "#eceae4", "#c0342b", "#eceae4", "#e0b23a"].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 16, 0, 16, 48); }); g.fillStyle = "#eceae4"; g.fillRect(0, 0, 96, 3); g.fillRect(0, 45, 96, 3); });
    const yarnTex = pixels(64, 64, (g) => { g.fillStyle = "#9a4f86"; g.fillRect(0, 0, 64, 64); for (let i = -64; i < 128; i += 4) for (let y = 0; y < 64; y++) { g.fillStyle = i % 8 ? "#7c3b6c" : "#b566a0"; g.fillRect((i + (y >> 1) + 64) % 64, y, 2, 1); } }, [2, 1]);
    const G = { crate: new T.BoxGeometry(66, 66, 66), barrel: new T.CylinderGeometry(25, 25, 69, 14), rim: new T.CylinderGeometry(26.5, 26.5, 5, 14), ball: new T.SphereGeometry(37, 18, 12), yarn: new T.SphereGeometry(28, 14, 10) };
    const Mt = { crate: mat({ map: crateTex }), barrel: mat({ map: barrelTex, roughness: .5, metalness: .1 }), steel: mat({ color: "#343655", roughness: .5, metalness: .3 }), ball: mat({ map: ballTex, roughness: .45 }), yarn: mat({ map: yarnTex }) };
    const make = {
      crate: () => solid(G.crate, Mt.crate),
      barrel: () => { const g = new T.Group(), body = solid(G.barrel, [Mt.barrel.clone(), Mt.steel, Mt.steel]); g.add(body); for (const y of [-32, 32]) { const r = solid(G.rim, Mt.steel); r.position.y = y; g.add(r); } g.userData.hot = body.material[0]; return g; },
      ball: () => solid(G.ball, Mt.ball), yarn: () => solid(G.yarn, Mt.yarn),
      /* guns point along +x, with the grip at the origin */
      rocket: () => {
        const g = new T.Group(), green = mat({ color: "#3f6b46", roughness: .6 }), navy = mat("#2b2d4c"), gold = mat({ color: "#d9a13b", roughness: .5 }), tube = (r, l, m, x) => { const o = solid(new T.CylinderGeometry(r, r, l, 14), m); o.rotation.z = Math.PI / 2; o.position.set(x, 26, 0); g.add(o); return o; };
        tube(17, 190, green, 10); tube(21, 16, gold, 112); tube(20, 12, navy, 40); tube(18, 14, navy, -92); const flare = solid(new T.CylinderGeometry(18, 25, 26, 14), navy); flare.rotation.z = -Math.PI / 2; flare.position.set(-110, 26, 0); g.add(flare);
        const tip = solid(new T.ConeGeometry(12, 26, 10), mat("#b52d25")); tip.rotation.z = -Math.PI / 2; tip.position.set(122, 26, 0); g.add(tip); g.userData.tip = tip;
        const box = (w, h, dp, x, y, m) => { const o = solid(new T.BoxGeometry(w, h, dp), m); o.position.set(x, y, 0); g.add(o); }; box(12, 26, 10, 0, 0, navy); box(12, 24, 10, 62, 0, mat("#6b4128")); box(28, 14, 12, 22, 50, navy); g.userData.muzzle = V(128, 26, 0); g.userData.fore = V(62, -2, 0); return g;
      },
      gun: () => {
        const g = new T.Group(), dark = mat({ color: "#2b2d4c", roughness: .5, metalness: .2 }), grey = mat({ color: "#7b8096", roughness: .5, metalness: .3 }), box = (w, h, dp, x, y, m, r = 0) => { const o = solid(new T.BoxGeometry(w, h, dp), m); o.position.set(x, y, 0); o.rotation.z = r; g.add(o); };
        box(96, 17, 14, 28, 18, dark); box(62, 9, 16, 40, 27, grey); box(12, 30, 11, -2, 0, dark, -.2); box(13, 40, 11, 34, -8, dark, .16); box(40, 8, 8, 88, 17, dark); box(34, 20, 10, -34, 12, dark, .14); for (let i = 0; i < 5; i++) box(4, 5, 17, 18 + i * 10, 18, grey); g.userData.muzzle = V(112, 17, 0); g.userData.fore = V(62, 8, 0); return g;
      },
      torch: () => { const g = new T.Group(), body = solid(new T.CylinderGeometry(9, 9, 62, 12), mat({ color: "#b52d25", roughness: .5 })), headp = solid(new T.CylinderGeometry(17, 10, 22, 14), mat({ color: "#d9a13b", roughness: .5 })), lens = new T.Mesh(new T.CylinderGeometry(14, 14, 2, 14), new T.MeshBasicMaterial({ color: "#fff6d6" })); headp.position.y = 38; lens.position.y = 50; g.add(body, headp, lens); g.userData.lens = lens; return g; },
    };
    return (kit = { make, mat, solid, crateTex });
  }

  /* Little cubes for blood, splinters, sparks and smoke, all in one draw call. */
  class Voxels {
    constructor(scene, max = 900, { glow = false } = {}) {
      this.list = []; this.max = max; this.m = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), glow ? new T.MeshBasicMaterial() : new T.MeshLambertMaterial(), max); this.m.frustumCulled = false; this.m.count = 0; this.m.castShadow = !glow; this.m.setColorAt(0, new T.Color("#fff")); scene.add(this.m);
      this.mx = new T.Matrix4(); this.sc = V(); this.ps = V(); this.col = new T.Color();
    }
    add(o) { if (this.list.length < this.max) this.list.push({ vx: 0, vy: 0, vz: 0, g: 1300, spin: rand(-6, 6), r: rand(0, 6), life: o.t, grow: 0, drag: 1, ...o }); }
    update(dt, floor, onFloor) {
      for (let i = this.list.length; i--;) {
        const p = this.list[i]; p.vy -= p.g * dt; p.vx *= p.drag; p.vz *= p.drag; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.s += p.grow * dt; p.r += p.spin * dt; p.t -= dt;
        const fl = p.f ?? floor; if (p.g > 0 && p.y < fl + p.s / 2 && p.vy < 0) { if (onFloor?.(p)) p.t = 0; else { p.y = fl + p.s / 2; p.vy *= -.3; p.vx *= .6; p.vz *= .6; p.spin *= .5; } }
        if (p.t <= 0) { this.list[i] = this.list[this.list.length - 1]; this.list.pop(); }
      }
      this.m.count = this.list.length;
      this.list.forEach((p, i) => { const s = p.s * Math.min(1, p.t / (p.life * .4)); q1.setFromEuler(e1.set(p.r, p.r * .7, p.r * .4)); this.mx.compose(this.ps.set(p.x, p.y, p.z), q1, this.sc.setScalar(Math.max(.01, s))); this.m.setMatrixAt(i, this.mx); this.m.setColorAt(i, this.col.set(p.c)); });
      this.m.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true;
    }
  }
  return { ready, Cat, PlaneCamera, studio, pixels, props, Voxels, V, T };
})();
