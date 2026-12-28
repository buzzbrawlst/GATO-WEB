/* The test course: plain blocks, one area per thing Gato can do. */
window.GatoCourse = ({ RAPIER: R, world, scene, through }) => {
  const { rand, pick } = window.Gato, G3 = window.Gato3D, { V, T } = G3, kinds = new Map(), loose = [], goals = [];
  const tex = (n, paint) => { const t = G3.pixels(n, n, paint); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; return t; };
  const speck = (list) => (g, n) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = pick(list); g.fillRect(x, y, 1, 1); } };
  /* rough = claws hold. plain = claws slide after a second. slick = no grip. m = metres per texture tile */
  const LOOK = {
    grass: { grip: "plain", m: 4, rough: 1, t: tex(64, speck(["#8fb81d", "#8fb81d", "#86ae1a", "#7da516", "#9ac525"])) },
    rough: { grip: "rough", m: 1, rough: 1, t: tex(32, (g, n) => { speck(["#df6f58", "#d9674f", "#e87d67", "#cf5e48"])(g, n); g.fillStyle = "#c2523d"; for (let i = 0; i < 26; i++) g.fillRect((i * 7) % 32, (i * 13) % 32, 1, 3); }) },
    plain: { grip: "plain", m: 2, rough: .9, t: tex(64, (g, n) => { speck(["#d9d0bd", "#d9d0bd", "#d3c9b4", "#dfd7c6"])(g, n); g.fillStyle = "#b9ae97"; g.fillRect(0, 0, n, 1); g.fillRect(0, 32, n, 1); g.fillRect(0, 0, 1, 32); g.fillRect(32, 32, 1, 32); }) },
    slick: { grip: "slick", m: 1, rough: .15, t: tex(32, (g, n) => { speck(["#58a9dd", "#5fb0e3"])(g, n); g.fillStyle = "#8fd0f4"; for (const k of [0, 16]) { g.fillRect(0, k, n, 1); g.fillRect(k, 0, 1, n); } g.fillStyle = "#c8ecff"; g.fillRect(3, 3, 5, 1); g.fillRect(3, 3, 1, 5); }) },
    wood: { grip: "rough", m: 1, rough: .9, t: tex(32, (g, n) => { speck(["#9a7b4f", "#a08355", "#937448"])(g, n); g.fillStyle = "#6e5533"; for (const y of [0, 8, 16, 24]) g.fillRect(0, y, n, 1); for (const [x, y] of [[6, 0], [20, 8], [11, 16], [27, 24]]) g.fillRect(x, y, 1, 8); }) },
    navy: { grip: "rough", m: 1, rough: .7, t: tex(8, speck(["#2b2d57", "#30325f", "#272950"])) },
    red: { grip: "rough", m: 1, rough: .8, t: tex(8, speck(["#b52d25", "#ba332a", "#ab2922"])) },
    rope: { grip: "rough", m: .5, rough: 1, t: tex(16, (g, n) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = (y * 2 + (x >> 2)) % 8; g.fillStyle = q < 1 ? "#8f7346" : q < 4 ? "#b8985f" : "#c9aa70"; g.fillRect(x, y, 1, 1); } }) },
  };
  for (const k in LOOK) LOOK[k].mat = new T.MeshStandardMaterial({ map: LOOK[k].t, roughness: LOOK[k].rough, metalness: 0 }), k !== "grass" && through.patch(LOOK[k].mat);
  const fit = (geo, w, h, d, m) => { const uv = geo.attributes.uv, S = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; for (let i = 0; i < uv.count; i++) { const [a, b] = S[(i / 4) | 0]; uv.setXY(i, uv.getX(i) * a / m, uv.getY(i) * b / m); } return geo; };
  const quat = (rx = 0, ry = 0, rz = 0) => new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, "YXZ"));
  const put = (mesh, x, y, z, r) => { mesh.position.set(x, y, z); if (r) mesh.quaternion.copy(r); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); return mesh; };
  const solid = (desc, kind, x, y, z, r) => { desc.setTranslation(x, y, z).setFriction(kind === "slick" ? .1 : .8); if (r) desc.setRotation(r); const c = world.createCollider(desc); kinds.set(c.handle, LOOK[kind]); return c; };
  /* y is the bottom of the block */
  const box = (kind, x, y, z, w, h, d, rx, ry, rz) => { const r = rx || ry || rz ? quat(rx, ry, rz) : null; solid(R.ColliderDesc.cuboid(w / 2, h / 2, d / 2), kind, x, y + h / 2, z, r); return put(new T.Mesh(fit(new T.BoxGeometry(w, h, d), w, h, d, LOOK[kind].m), LOOK[kind].mat), x, y + h / 2, z, r); };
  const pole = (kind, x, y, z, rad, len, axis = "y") => { const r = axis === "x" ? quat(0, 0, Math.PI / 2) : axis === "z" ? quat(Math.PI / 2) : null, g = new T.CylinderGeometry(rad, rad, len, 14), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * len / LOOK[kind].m); const o = axis === "y" ? y + len / 2 : y; const c = solid(R.ColliderDesc.cylinder(len / 2, rad), kind, x, o, z, r); if (rad < .3) kinds.set(c.handle, { grip: LOOK[kind].grip, bar: axis }); return put(new T.Mesh(g, LOOK[kind].mat), x, o, z, r); };
  const sign = (text, x, y, z, ry = 0, w = 2.6) => {
    const cv = document.createElement("canvas"), g = cv.getContext("2d"), lines = text.split("\n"); cv.width = 512; cv.height = 512 * (.12 + lines.length * .13); const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    const draw = () => { g.fillStyle = "#1d1e3c"; g.fillRect(0, 0, cv.width, cv.height); g.textAlign = "center"; g.textBaseline = "middle"; lines.forEach((l, i) => { g.fillStyle = "#f3dcb1"; g.font = i ? '500 38px Rubik, sans-serif' : '58px "Gato Block", monospace'; g.fillText(i ? l : l.toUpperCase(), 256, 66 + i * 62, 480); }); t.needsUpdate = true; };
    draw(); document.fonts.load('58px "Gato Block"').then(() => document.fonts.load("500 38px Rubik")).then(draw); const h = w * cv.height / cv.width, m = new T.Mesh(new T.BoxGeometry(w, h, .08), [null, null, null, null, 0, 0].map((v) => v === null ? LOOK.navy.mat : new T.MeshBasicMaterial({ map: t }))); put(m, x, y + h / 2, z, quat(0, ry)); m.castShadow = false; return m;
  };
  const goal = (id, x, y, z, r = 1.3) => { const g = new T.Group(), y0 = G3.props().make.yarn(); y0.scale.setScalar(.011); g.add(y0); g.position.set(x, y, z); scene.add(g); goals.push({ id, g, at: V(x, y, z), r, done: false }); };
  const drop = (mesh, desc, x, y, z, kind, mass, home = true) => { const b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, y, z).setCcdEnabled(true).setAngularDamping(.3)), c = world.createCollider(desc.setMass(mass), b); kinds.set(c.handle, { grip: "rough" }); mesh.castShadow = mesh.receiveShadow = true; mesh.traverse((o) => { o.castShadow = o.receiveShadow = true; }); scene.add(mesh); const o = { b, mesh, home: V(x, y, z), kind }; loose.push(o); return o; };

  /* ---------- ground and sky ---------- */
  box("grass", 0, -2, 0, 120, 2, 120);
  { const n = 1400, t = new T.InstancedMesh(new T.BoxGeometry(.04, 1, .04), new T.MeshLambertMaterial(), n), m = new T.Matrix4(), q = new T.Quaternion(), col = new T.Color(); for (let i = 0; i < n; i++) { const r = rand(4, 50), a = rand(0, 6.283), h = rand(.08, .32); t.setMatrixAt(i, m.compose(V(Math.cos(a) * r, h / 2, Math.sin(a) * r), q, V(1, h, 1))); t.setColorAt(i, col.set(pick(["#7fa318", "#9ac525", "#6d9410", "#8fb81d"]))); } t.receiveShadow = true; scene.add(t); }
  { const m = new T.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: .85, fog: false }); for (let i = 0; i < 26; i++) { const a = rand(0, 6.283), r = rand(70, 130), x = Math.cos(a) * r, y = rand(22, 60), z = Math.sin(a) * r, g = new T.Group(); for (let k = 0; k < 4; k++) { const b = new T.Mesh(new T.BoxGeometry(rand(7, 15), rand(2, 4), rand(5, 9)), m); b.position.set(rand(-7, 7), rand(-1, 2), rand(-3, 3)); g.add(b); } g.position.set(x, y, z); g.lookAt(0, y, 0); scene.add(g); } }

  /* ---------- 1. walls: what claws can and can't hold ---------- */
  box("rough", -4.2, 0, -12.5, 4, 5, 1); box("plain", 0, 0, -12.5, 4, 5, 1); box("slick", 4.2, 0, -12.5, 4, 5, 1);
  for (const [x, y] of [[-1.1, 1.35], [.8, 2.25], [-.8, 3.15], [.7, 4.05]]) box("navy", x, y, -11.86, 1, .16, .3);
  box("plain", 0, 0, -15.5, 12.8, 5, 5); box("red", 0, 5, -17.9, 12.8, .5, .2);
  sign("Carpet\nClaws hold it", -4.2, 5.7, -12.4); sign("Concrete\nYou slide. Use the ledges", 0, 5.7, -12.4); sign("Tiles\nNo grip at all", 4.2, 5.7, -12.4);
  goal("climb", -2.2, 5.9, -15.5, 2.2);

  /* ---------- 2. running: steps, ramps, hurdles, slalom ---------- */
  sign("Run\nSteps, ramps, hurdles", -9, 2.3, 2, Math.PI / 2 - .5); for (const z of [2.6]) pole("navy", -9, 0, z - .6, .07, 2.3);
  for (let i = 0; i < 5; i++) box("plain", -13 - i * .75, 0, 0, .75, .24 * (i + 1), 3); box("plain", -17.9, 0, 0, 3.3, 1.2, 3);
  { const L = Math.hypot(5, 1.2); box("wood", -22, .5, 0, L, .2, 3, 0, 0, Math.atan2(1.2, 5)); }
  for (let i = 0; i < 4; i++) { box("red", -23.5, 0, 5 + i * 3, 3.2, .35 + i * .12, .3); }
  for (let i = 0; i < 6; i++) pole("rope", -21 + i * 2.2, 0, 18.4 + (i % 2 ? .9 : -.9), .22, 2.4);
  box("slick", -5.5, .005, 18, 4.5, .06, 4.5); sign("Tiles are slippery\nto run on too", -5.5, 1.4, 21); goal("run", -1.6, 1, 18);

  /* ---------- 3. swinging ---------- */
  sign("Swing\nGrab a bar, lean, let go", 10, 3.3, 1.6, -Math.PI / 2 + .6); box("plain", 11.5, 0, -2, 3, 2.2, 3); for (let i = 0; i < 3; i++) box("plain", 9.6 - i * .75, 0, -2, .75, 1.65 - i * .55, 3);
  for (let i = 0; i < 8; i++) pole("rope", 14.2 + i * 1.25, 4.05, -2, .06, 2.6, "z"); for (const z of [-3.35, -.65]) box("navy", 18.55, 3.95, z, 11.5, .16, .16); for (const x of [13.2, 23.9]) for (const z of [-3.35, -.65]) box("navy", x, x < 20 ? 2.2 : 0, z, .16, x < 20 ? 1.8 : 3.95, .16);
  box("plain", 25.4, 0, -2, 3.2, 2.2, 3); goal("swing", 25.2, 3.1, -2, 1.7);

  /* ---------- 4. throwing ---------- */
  sign("Throw\nGrab a crate, get it in the ring", 9, 2.2, 13.4, -2.4); pole("navy", 9, 0, 13.4, .07, 2.2);
  const crate = (x, y, z) => { const m = G3.props().make.crate(); m.scale.setScalar(.55 / 66); return drop(m, R.ColliderDesc.cuboid(.275, .275, .275).setFriction(.7), x, y, z, "crate", 4); };
  for (const [x, y, z] of [[8, .3, 9], [8.7, .3, 9.1], [8.35, .9, 9], [7.2, .3, 10]]) crate(x, y, z); { const m = G3.props().make.ball(); m.scale.setScalar(.4 / 37); drop(m, R.ColliderDesc.ball(.4).setRestitution(.75).setFriction(.5), 10, .5, 8.4, "ball", 1); }
  { const m = G3.props().make.crate(); m.scale.setScalar(1.1 / 66); drop(m, R.ColliderDesc.cuboid(.55, .55, .55).setFriction(.6), 6, .6, 13, "heavy", 30); }
  const ring = V(15.5, 1.9, 13); { const m = put(new T.Mesh(new T.TorusGeometry(.95, .09, 8, 28), LOOK.red.mat), ring.x, ring.y, ring.z); m.rotation.y = Math.PI / 2; pole("navy", 15.5, 0, 13, .08, .9); }

  /* ---------- 5. a taste of Only Up ---------- */
  sign("Only up\nHow high can you get?", 6.9, 0, -9.6, -.35, 2.2);
  const TOWER = [["wood", 9.2, 0, -12.4, 1.6, 1.3, 1.6], ["wood", 11, 1.7, -13.6, 1.5, .8, 1.5], ["rough", 13.2, 2.4, -14.6, 1.8, 1.4, 1.8, .4], ["plain", 14.6, 4.2, -17.2, 3.2, .3, 1.1], ["navy", 12.3, 5.2, -18.6, 1.6, .4, 1.6], ["wood", 10, 6.2, -19.8, 1.2, 1.2, 1.2, .5], ["rough", 7.6, 6.6, -19.4, 1.5, 3, 2.2], ["plain", 5.6, 10, -20.6, 2.4, .3, 1.2], ["red", 3, 10.7, -21.8, 1.4, .5, 1.4], ["wood", 1, 11.6, -20.4, 1.1, .5, 3], ["wood", .4, 12.4, -17.6, 1.3, 1.3, 1.3, .3]];
  for (const [k, x, y, z, w, h, d, ry] of TOWER) box(k, x, y, z, w, h, d, 0, ry); pole("rope", -1.8, 12.6, -16.6, .24, 5); box("plain", -4.6, 17.2, -16.4, 3.4, .35, 3.4); box("navy", -4.6, 17.55, -17.9, 3.4, .25, .25); goal("top", -4.6, 18.6, -16.4, 1.5);

  /* ---------- loose things follow the physics ---------- */
  const m0 = V(), last = new Map();
  return {
    surface: (c) => kinds.get(c.handle), goals, loose, ring,
    reset() { for (const o of loose) { o.b.setTranslation(o.home, true); o.b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); o.b.setLinvel({ x: 0, y: 0, z: 0 }, true); o.b.setAngvel({ x: 0, y: 0, z: 0 }, true); } for (const g of goals) { g.done = false; g.g.visible = true; } this.thrown = false; },
    step(onThrow) { for (const o of loose) { const t = o.b.translation(), was = last.get(o); if (was && (was.x - ring.x) * (t.x - ring.x) <= 0 && Math.abs(t.x - was.x) < 2) { const k = Math.abs(t.x - was.x) < 1e-6 ? 0 : (ring.x - was.x) / (t.x - was.x); if (Math.abs(t.x - was.x) > .01 && Math.hypot(was.y + (t.y - was.y) * k - ring.y, was.z + (t.z - was.z) * k - ring.z) < .85) onThrow(o); } last.set(o, { x: t.x, y: t.y, z: t.z }); if (t.y < -20) { o.b.setTranslation(o.home, true); o.b.setLinvel({ x: 0, y: 0, z: 0 }, true); } } },
    draw(t) { for (const o of loose) { const p = o.b.translation(), r = o.b.rotation(); o.mesh.position.set(p.x, p.y, p.z); o.mesh.quaternion.set(r.x, r.y, r.z, r.w); } for (const g of goals) if (!g.done) { g.g.rotation.y = t; g.g.position.y = g.at.y + Math.sin(t * 2) * .12; } },
  };
};
