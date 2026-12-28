/* The rainy town itself: unpacks the Blender model, lights it, makes it solid, and runs the sky, rain and water.
   Only Up loads its tower through here too, as a second model on top of the first. */
window.GatoTown = async ({ RAPIER: R, world, scene, through, gl, step = () => {} }) => {
  const { clamp, lerp, rand } = window.Gato, G3 = window.Gato3D, { V, T } = G3, UP = V(0, 1, 0);

  /* ---------- unpack ---------- */
  const unzip = async (name) => {
    const zipped = Uint8Array.from(atob(window[name]), (c) => c.charCodeAt(0)); window[name] = "";
    const raw = new Uint8Array(await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());
    const size = new DataView(raw.buffer).getUint32(0, true), M = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + size))), base = 4 + size;
    M.read = (Kind, [at, n]) => { const b = Kind.BYTES_PER_ELEMENT, out = new Uint8Array(n * b); for (let k = 0; k < b; k++) for (let i = 0, s = base + at + k * n; i < n; i++) out[i * b + k] = raw[s + i]; return new Kind(out.buffer); }; return M;
  };
  const M = await unzip("GATO_TOWN"), tower = window.GATO_CLIMB ? await unzip("GATO_CLIMB") : null, packs = tower ? [M, tower] : [M];
  const textures = {}; await Promise.all(Object.entries({ ...window.GATO_TOWN_TEXTURES, ...window.GATO_CLIMB_TEXTURES }).map(([n, src]) => new Promise((ok, no) => { const im = new Image(); im.onload = () => { const t = textures[n] = new T.Texture(im); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.minFilter = T.LinearMipmapLinearFilter; if (/^(sign|goods)/.test(n)) t.magFilter = T.NearestFilter; t.needsUpdate = true; ok(); }; im.onerror = no; im.src = src; }))); window.GATO_TOWN_TEXTURES = window.GATO_CLIMB_TEXTURES = null;
  step("Building the town"); await new Promise((ok) => setTimeout(ok));

  /* ---------- light: lamps and open sky were baked in Blender, sun and shadows are live ---------- */
  const GLINTS = 10, vec = (n) => Array.from({ length: n }, () => new T.Vector4()), U = {
    uTime: { value: 0 }, uSky: { value: new T.Color() }, uSun: { value: new T.Color() }, uLamps: { value: 1 }, uWet: { value: 0 }, uGlow: { value: 1 }, uZen: { value: new T.Color() }, uHor: { value: new T.Color() }, uStars: { value: 0 }, uSunDir: { value: V(0, 1, 0) }, uCloud: { value: 0 }, uCloudC: { value: new T.Color() },
    uGl: { value: vec(GLINTS) }, uGlC: { value: vec(GLINTS) }, uFl: { value: vec(3) }, uFlC: { value: vec(3) }, uRain: { value: 0 },
  };
  const NOISE = `float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
    vec2 drops(vec2 p, float t){ vec2 c = floor(p), n = vec2(0.); for (int x = -1; x < 1; x++) for (int y = -1; y < 1; y++) { vec2 g = c + vec2(x, y); float h = hash(g), a = fract(t * .9 + h); vec2 d = p - g - .5 - .4 * vec2(hash(g + 7.), hash(g + 3.)); float r = length(d); n += d / (r + .01) * sin((r - a * .8) * 26.) * exp(-abs(r - a * .8) * 14.) * (1. - a); } return n; }`;
  const GLINT = `uniform vec4 uGl[${GLINTS}], uGlC[${GLINTS}];
    vec3 glints(vec3 r, vec3 w, float tight){ vec3 s = vec3(0.); for (int i = 0; i < ${GLINTS}; i++) { vec3 d = uGl[i].xyz - w; float l = length(d); d /= l; vec3 e = d - r; float a = dot(e, normalize(vec3(-d.z, 0., d.x) + 1e-5)); s += uGlC[i].rgb * uGl[i].w * exp(-a * a * tight - e.y * e.y * tight * .07) / (1. + l * .06); } return s; }`;
  const kindOf = { asphalt: 1, sidewalk: .55, planks: .4, metalroof: .5, shingle: .3, tilefloor: .3, tileteal: .3, tiletrim: .3, checker: .25 }, GLOW = { sign_mart: 1.1, sign_pool: 1.1, sign_open: 1.2, sign_bus: .25, fridge: .9, sign_exit: 1.1, sign_up: .25, cloud: .10 }, BULB = { globe: "#ffd9a0", tube: "#eafff6", lens: "#dbe9ff" }, mats = {};
  function material(n) {
    if (mats[n]) return mats[n]; if (BULB[n]) { const m = mats[n] = new T.MeshBasicMaterial({ color: BULB[n], fog: false }); return m; }
    const leaf = n === "leaf" || n === "willow", m = mats[n] = new T.MeshLambertMaterial({ map: textures[n], alphaTest: leaf ? .42 : 0, side: leaf ? T.DoubleSide : T.FrontSide }), wet = kindOf[n] || 0, tile = n.startsWith("tile") || n === "checker";
    if (n !== "grass") through.patch(m); const before = m.onBeforeCompile; m.customProgramCacheKey = () => `town-${leaf}-${wet > 0}-${tile}-${!!GLOW[n]}-${n !== "grass"}`;
    m.onBeforeCompile = (sh) => {
      if (n !== "grass") before(sh); Object.assign(sh.uniforms, U, { kWet: { value: wet }, kGlow: { value: GLOW[n] || 0 } });
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 bake; varying vec4 vBake; varying vec3 vW, vNw; uniform float uTime, uRain;").replace("#include <begin_vertex>", `#include <begin_vertex>
        vBake = bake; vNw = normal; ${leaf ? `{ float w = (.6 + uRain * .7) * clamp(position.y * .14, 0., 1.); transformed.x += sin(uTime * 1.1 + position.x * .5 + position.y * .7) * .07 * w; transformed.z += sin(uTime * .8 + position.z * .6 + position.x * .4) * .08 * w; }` : ""} vW = transformed;`);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec4 vBake; varying vec3 vW, vNw; uniform vec3 uSky, uSun, uHor, uZen, uSunDir; uniform float uLamps, uWet, uGlow, uTime, uRain, kWet, kGlow; uniform vec4 uFl[3], uFlC[3];\n${NOISE}\n${GLINT}`)
        .replace(/#include <lights_fragment_begin>[\s\S]*#include <aomap_fragment>/, `
          vec3 Nw = normalize(vNw); float open = vBake.a * vBake.a; vec3 lamp = vBake.rgb * vBake.rgb * ${M.lightMax.toFixed(2)};
          float shade = 1.;
          #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
            shade = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
          #endif
          float sun = ${leaf ? "(.35 + .65 * max(dot(Nw, uSunDir), 0.))" : "max(dot(Nw, uSunDir), 0.)"} * shade * smoothstep(.10, .42, open);
          lamp *= uLamps; lamp /= 1. + .30 * max(lamp.r, max(lamp.g, lamp.b)); vec3 light = uSky * open + uSun * sun + lamp;
          for (int i = 0; i < 3; i++) { vec3 d = uFl[i].xyz - vW; float l = length(d); light += uFlC[i].rgb * pow(max(0., 1. - l / uFl[i].w), 2.) * (.35 + .65 * max(dot(Nw, d / l), 0.)); }
          reflectedLight.indirectDiffuse = diffuseColor.rgb * light * mix(1., .62, uWet * min(1., kWet * 1.4) * smoothstep(.3, .8, open)) + diffuseColor.rgb * kGlow * uGlow;
          ${wet ? `if (Nw.y > .55) { float puddle = ${tile ? "1." : "uWet * smoothstep(.25, .75, open) * mix(.35, 1., smoothstep(.42, .62, noise(vW.xz * .45) * .65 + noise(vW.xz * 1.7) * .35))"}; if (puddle > .02) {
            vec2 rip = (vec2(noise(vW.xz * 7. + uTime * .4), noise(vW.zx * 7. - uTime * .4)) - .5) * .05 ${tile ? "" : "+ drops(vW.xz * 3., uTime) * .05 * uRain"}; vec3 n2 = normalize(vec3(rip.x, 1., rip.y)), e = normalize(vW - cameraPosition), r = reflect(e, n2); r.y = abs(r.y);
            float f = .03 + .75 * pow(1. - max(dot(-e, n2), 0.), 4.); reflectedLight.indirectDiffuse += puddle * kWet * (f * mix(uHor, uZen, sqrt(r.y)) * smoothstep(.3, .8, open) + glints(r, vW, 150.) * (.07 + f * .8) * uGlow); } }` : ""}`);
      if (leaf) sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
    }; return m;
  }

  /* ---------- everything that never moves, merged into a few big pieces ---------- */
  const buckets = new Map(), kinds = new Map(), panes = [], lamps = [], movers = [], seats = [], roofs = [], at = V(), q0 = new T.Quaternion(), q1 = new T.Quaternion();
  const sort = (kind, bar) => kind === "cloud" ? { grip: "rough", bounce: 10.4 } : { grip: kind || "plain", bar };   // clouds are bouncy
  const solid = (desc, kind, bar) => { const c = world.createCollider(desc.setFriction(kind === "slick" ? .1 : .8)); kinds.set(c.handle, sort(kind, bar)); return c; };
  for (const { read, objs } of packs) for (const o of objs) {
    const n = o.n, P = read(Int16Array, o.pos), N = read(Int8Array, o.nor), uv = read(Float32Array, o.uv), I = read(Int32Array, o.idx), Lt = read(Uint8Array, o.light); for (let i = 1; i < I.length; i++) I[i] += I[i - 1]; const k = o.s / 32767;
    if (o.loose) { seats.push({ o, P, N, uv, I, k }); continue; }
    if (o.move) { movers.push({ o, P, N, uv, I, Lt, k }); continue; }
    o.places.forEach(([px, py, pz, ry], w) => {
      const c = Math.cos(ry), s = Math.sin(ry), off = w * 4 * n, X = (i) => c * P[i] * k + s * P[2 * n + i] * k + px, Z = (i) => -s * P[i] * k + c * P[2 * n + i] * k + pz;
      for (const mt in o.parts) {
        const [a, b] = o.parts[mt], maps = {};
        for (let t = a * 3; t < b * 3; t += 3) {
          const i0 = I[t], key = mt === "goods" ? mt : `${mt}|${Math.floor(X(i0) / 64)}|${Math.floor(Z(i0) / 64)}|${Math.floor((P[n + i0] * k + py + 8) / 64)}`; let B = buckets.get(key); if (!B) buckets.set(key, B = { mt, p: [], n: [], u: [], l: [], i: [], tree: o.tree }); const map = maps[key] ||= new Map();
          for (let j = 0; j < 3; j++) { const v = I[t + j]; let id = map.get(v); if (id === undefined) { id = B.p.length / 3; map.set(v, id); B.p.push(X(v), P[n + v] * k + py, Z(v)); B.n.push(c * N[v] + s * N[2 * n + v], N[n + v], -s * N[v] + c * N[2 * n + v]); B.u.push(uv[v], uv[n + v]); B.l.push(Lt[off + v], Lt[off + n + v], Lt[off + 2 * n + v], Lt[off + 3 * n + v]); } B.i.push(id); }
        }
      }
      // solid shapes
      q0.setFromAxisAngle(UP, ry); const put = (x, y, z) => at.set(x, y, z).applyQuaternion(q0).add({ x: px, y: py, z: pz });
      for (const [x, y, z, hx, hy, hz, a, b, d, e, kind] of o.box) { put(x, y, z); q1.set(a, b, d, e).premultiply(q0); solid(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(at.x, at.y, at.z).setRotation(q1), kind); }
      for (const [x, y, z, x2, y2, z2, r, kind, bar] of o.cyl) { const A = put(x, y, z).clone(), D = put(x2, y2, z2).clone().sub(A), L = D.length(); D.divideScalar(L); q1.setFromUnitVectors(UP, D); A.addScaledVector(D, L / 2); solid(R.ColliderDesc.cylinder(L / 2, r).setTranslation(A.x, A.y, A.z).setRotation(q1), kind, bar ? (Math.abs(D.y) > .75 ? "y" : "x") : undefined); }
      for (const kind in o.tri) { const t = read(Float32Array, o.tri[kind]), f = new Uint32Array(t.length / 3); for (let i = 0; i < f.length; i++) { put(t[i * 3], t[i * 3 + 1], t[i * 3 + 2]); t[i * 3] = at.x; t[i * 3 + 1] = at.y; t[i * 3 + 2] = at.z; f[i] = i; } solid(R.ColliderDesc.trimesh(t, f), kind); }
      for (const [x, y, z, pw, ph, a, b, d, e] of o.glass) { put(x, y, z); q1.set(a, b, d, e).premultiply(q0); const c2 = world.createCollider(R.ColliderDesc.cuboid(pw / 2, ph / 2, .02).setTranslation(at.x, at.y, at.z).setRotation(q1)), pane = { c: c2, p: at.clone(), q: q1.clone(), w: pw, h: ph, i: panes.length }; kinds.set(c2.handle, { grip: "slick", pane }); panes.push(pane); }
      for (const [x, y, z, r, g, b, I2, reach, kind] of o.lamps) lamps.push({ p: put(x, y, z).clone(), c: new T.Color(r, g, b), I: I2, reach, out: kind !== "in" });
      const roof = { House_A: [4.9, 4.6, 6], House_B: [4.9, 4.6, 6], GatoMart: [7.2, 7.6, 4.2], Pool: [12.2, 10.2, 5.1], Gazebo: [3.2, 3.2, 3], BusStop: [1.75, .8, 2.3] }[o.name]; if (roof) { const turn = Math.abs(s) > .7, hx = turn ? roof[1] : roof[0], hz = turn ? roof[0] : roof[1]; roofs.push(new T.Vector4(px - hx, px + hx, pz - hz, pz + hz)); roofs[roofs.length - 1].top = py + roof[2]; }
    });
  }
  const meshes = []; let goods = null;
  for (const B of buckets.values()) {
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(B.p), 3)); g.setAttribute("normal", new T.BufferAttribute(new Int8Array(B.n), 3, true)); g.setAttribute("uv", new T.BufferAttribute(new Float32Array(B.u), 2)); g.setAttribute("bake", new T.BufferAttribute(new Uint8Array(B.l), 4, true)); g.setIndex(new T.BufferAttribute(B.p.length / 3 > 65535 ? new Uint32Array(B.i) : new Uint16Array(B.i), 1));
    const m = new T.Mesh(g, material(B.mt)); m.matrixAutoUpdate = false; m.castShadow = !BULB[B.mt] && B.mt !== "grass" && B.mt !== "goods"; m.receiveShadow = true; scene.add(m); meshes.push(m); if (B.mt === "goods") goods = { g, cells: [] };
  }
  if (goods) { const I = goods.g.index.array, P = goods.g.attributes.position.array; for (let i = 0; i < I.length; i += 6) { const c = V(); for (let j = 0; j < 6; j++) c.add(at.fromArray(P, I[i + j] * 3)); goods.cells.push({ at: c.divideScalar(6), i }); } }
  // you can't walk off the end of the world
  for (const [x, z, hx, hz] of [[-103, 0, 1, 120], [103, 0, 1, 120], [0, -103, 120, 1], [0, 77, 120, 1]]) solid(R.ColliderDesc.cuboid(hx, tower ? 220 : 40, hz).setTranslation(x, tower ? 210 : 30, z), "slick");

  /* ---------- glass ---------- */
  const glassMat = new T.MeshBasicMaterial({ color: "#9fc3e0", transparent: true, opacity: .16, depthWrite: false }), glass = new T.InstancedMesh(new T.BoxGeometry(1, 1, .02), glassMat, panes.length), mx = new T.Matrix4(); panes.forEach((p) => glass.setMatrixAt(p.i, mx.compose(p.p, p.q, V(p.w, p.h, 1)))); glass.frustumCulled = false; glass.renderOrder = 3; scene.add(glass);

  /* ---------- sky ---------- */
  const sky = new T.Mesh(new T.SphereGeometry(400, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: U, vertexShader: "varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }",
    fragmentShader: `varying vec3 vD; uniform vec3 uZen, uHor, uSunDir, uSun; uniform vec3 uCloudC; uniform float uTime, uStars, uCloud; ${NOISE}
      void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.); vec3 c = mix(uHor, uZen, pow(h, .55)); vec2 p = d.xz / (h + .18);
        float n = noise(p * 1.6 + uTime * .01) * .5 + noise(p * 3.7 - uTime * .014) * .3 + noise(p * 8.) * .2; float cl = smoothstep(.62 - uCloud * .4, .95 - uCloud * .3, n) * smoothstep(.0, .22, h); 
        vec2 s = floor(d.xz / (1. + h) * 190.); float star = step(.9965, hash(s)) * uStars * (1. - cl) * smoothstep(.05, .4, h) * (.5 + .5 * sin(uTime * 2. + hash(s + 4.) * 40.)); c += star;
        float sun = max(dot(d, uSunDir), 0.); c += uSun * (smoothstep(.9985, .9992, sun) * 3. * (1. - uCloud) + pow(sun, 60.) * .25 * (1. - uCloud * .8)); c = mix(c, uCloudC, cl * .75); gl_FragColor = vec4(c, 1.);\n#include <colorspace_fragment>\n
      }` })); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

  /* ---------- water: a real mirror for the lake, simple shiny water in the pool ---------- */
  const target = new T.WebGLRenderTarget(512, 512, { type: T.HalfFloatType }), Um = { uMirror: { value: target.texture }, uMat: { value: new T.Matrix4() }, uHasMirror: { value: 0 } };
  const waterMat = (pool) => new T.ShaderMaterial({ transparent: true, uniforms: { ...U, ...Um, fogColor: { value: new T.Color() }, fogNear: { value: 1 }, fogFar: { value: 2 } }, vertexShader: "varying vec3 vW; varying vec4 vM; uniform mat4 uMat; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vM = uMat * w; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `varying vec3 vW; varying vec4 vM; uniform sampler2D uMirror; uniform float uHasMirror, uTime, uRain, uGlow, fogNear, fogFar; uniform vec3 uHor, uZen, uSky, fogColor; ${NOISE}\n${GLINT}
      void main(){ vec3 to = vW - cameraPosition; float dist = length(to); vec3 e = to / dist; float calm = 1. / (1. + dist * .03);
        vec2 q = vW.xz, r = (vec2(noise(q * .9 + uTime * .35) + noise(q * 2.3 - uTime * .5) * .5, noise(q.yx * .9 - uTime * .3) + noise(q.yx * 2.3 + uTime * .45) * .5) - .75) * ${pool ? ".05" : ".075"} * calm; ${pool ? "" : "r += drops(q * 1.6, uTime) * .06 * uRain * calm;"}
        vec3 n = normalize(vec3(r.x, 1., r.y)), R = reflect(e, n); R.y = abs(R.y); float f = .04 + .9 * pow(1. - max(dot(-e, n), 0.), 4.2);
        ${pool ? `vec3 body = vec3(.02, .22, .21) * (.7 + uGlow * .3), ref = vec3(.10, .24, .22);` : `vec3 body = uSky * vec3(.05, .10, .12) + uHor * .03, ref = mix(uHor, uZen, sqrt(R.y)); if (uHasMirror > .5) ref = texture2D(uMirror, vM.xy / vM.w + n.xz * vec2(.55, .9)).rgb;`}
        vec3 c = mix(body, ref, f) + glints(R, vW, ${pool ? "120." : "320."}) * uGlow * ${pool ? ".5" : "mix(.8, .10, uHasMirror)"}; c = mix(c, fogColor, ${pool ? "0." : "smoothstep(fogNear, fogFar, dist)"}); gl_FragColor = vec4(c, ${pool ? "mix(.62, .95, f)" : "mix(.86, 1., f)"});\n#include <colorspace_fragment>\n
      }` });
  const lake = new T.Mesh(new T.PlaneGeometry(900, 410), waterMat(false)); lake.rotation.x = -Math.PI / 2; lake.position.set(0, M.water, 215); lake.renderOrder = 1; const pool = new T.Mesh(new T.PlaneGeometry(16, 11.2), waterMat(true)); pool.rotation.x = -Math.PI / 2; pool.position.set(42, .02, -52.4); pool.renderOrder = 1; scene.add(lake, pool);
  const upright = (p) => { for (const w of stands) { const x = p.x - w.x, z = p.z - w.z; if (p.y > w.y0 && p.y < w.y1 + .6 && Math.abs(x * w.c - z * w.s) < w.hx && Math.abs(x * w.s + z * w.c) < w.hz) return w.y1; } return null; };
  const wet = (p) => p.y > 5 ? upright(p) : p.z > 12 && p.y < M.water + .6 ? M.water : p.x > 34 && p.x < 50 && p.z > -58 && p.z < -46.8 && p.y < .6 && p.y > -3 ? .02 : null;   // where the water surface is, if you're in some
  const eye = new T.PerspectiveCamera(), clip = new T.Vector4(), qv = new T.Vector4(), fwd = V(), look = V(); let mirrorOn = true;
  function mirror(cam) {
    const show = mirrorOn && cam.position.z > -45 && cam.position.y > M.water + .05 && cam.getWorldDirection(fwd).z > -.75; Um.uHasMirror.value = show ? 1 : 0; if (!show) return;
    const w = Math.min(1024, gl.domElement.width >> 1), h = Math.max(1, Math.round(w / cam.aspect)); if (target.width !== w || target.height !== h) target.setSize(w, h);
    eye.position.copy(cam.position); eye.position.y = 2 * M.water - cam.position.y; look.copy(cam.position).add(fwd); look.y = 2 * M.water - look.y; eye.up.set(0, 1, 0).applyQuaternion(cam.quaternion); eye.up.y *= -1; eye.lookAt(look); eye.projectionMatrix.copy(cam.projectionMatrix); eye.updateMatrixWorld(true);
    Um.uMat.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    // cut off everything below the water by tilting the near plane onto it
    const e = eye.matrixWorldInverse.elements, y = M.water - .02; clip.set(e[4], e[5], e[6], 0); clip.w = -(clip.x * (e[4] * y + e[12]) + clip.y * (e[5] * y + e[13]) + clip.z * (e[6] * y + e[14])); const p = eye.projectionMatrix.elements; qv.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]); clip.multiplyScalar(2 / clip.dot(qv)); p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;
    const auto = gl.shadowMap.autoUpdate; lake.visible = pool.visible = rain.visible = glass.visible = false; gl.shadowMap.autoUpdate = false; gl.setRenderTarget(target); gl.clear(); gl.render(scene, eye); gl.setRenderTarget(null); gl.shadowMap.autoUpdate = auto; lake.visible = pool.visible = glass.visible = true; rain.visible = U.uRain.value > .02;
  }

  /* ---------- rain: streaks that wrap around the camera and stay out of buildings ---------- */
  const DROPS = 2600, BOX = 26, rg = new T.BufferGeometry(); { const p = new Float32Array(DROPS * 12), c = new Float32Array(DROPS * 8), ix = new Uint32Array(DROPS * 6); for (let i = 0; i < DROPS; i++) { const x = rand(0, BOX), y = rand(0, BOX), z = rand(0, BOX); for (let j = 0; j < 4; j++) { p.set([x, y, z], i * 12 + j * 3); c.set([j & 1 ? 1 : -1, j >> 1], i * 8 + j * 2); } ix.set([0, 1, 2, 2, 1, 3].map((k) => k + i * 4), i * 6); } rg.setAttribute("position", new T.BufferAttribute(p, 3)); rg.setAttribute("uv", new T.BufferAttribute(c, 2)); rg.setIndex(new T.BufferAttribute(ix, 1)); }
  const rain = new T.Mesh(rg, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uRoof: { value: roofs }, uTop: { value: roofs.map((r) => r.top) } }, vertexShader: `uniform float uTime, uRain, uTop[${roofs.length}]; uniform vec4 uRoof[${roofs.length}]; varying float vA;
      void main(){ vec3 b = position; float sp = 13. + 5. * fract(b.x * 7.3); b.y -= uTime * sp; b.x += uTime * 1.2; vec3 w = mod(b - cameraPosition, ${BOX}.) + cameraPosition - ${BOX / 2}.; vA = uv.y; bool dry = fract(b.z * 3.7 + position.x) > uRain;
        for (int i = 0; i < ${roofs.length}; i++) if (w.x > uRoof[i].x && w.x < uRoof[i].y && w.z > uRoof[i].z && w.z < uRoof[i].w && w.y < uTop[i]) dry = true; if (w.y < ${M.water.toFixed(2)}) dry = true;
        vec3 side = normalize(cross(vec3(.09, -1., 0.), w - cameraPosition)); w += side * uv.x * .0055 + vec3(-.055, .62, 0.) * uv.y; gl_Position = dry ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: "varying float vA; uniform vec3 uHor, uSky; void main(){ gl_FragColor = vec4(uHor * .7 + uSky * .25 + .12, .30 * (1. - vA));\n#include <colorspace_fragment>\n\n}" })); rain.frustumCulled = false; rain.renderOrder = 6; scene.add(rain);

  /* ---------- swings: they really hang from the frame ---------- */
  const swings = [];
  for (const { o, P, N, uv, I, k } of seats) {
    const n = o.n, g = new T.BufferGeometry(), p = new Float32Array(n * 3), no = new Float32Array(n * 3), u = new Float32Array(n * 2); for (let i = 0; i < n; i++) { p.set([P[i] * k, P[n + i] * k, P[2 * n + i] * k], i * 3); no.set([N[i] / 127, N[n + i] / 127, N[2 * n + i] / 127], i * 3); u.set([uv[i], uv[n + i]], i * 2); } g.setAttribute("position", new T.BufferAttribute(p, 3)); g.setAttribute("normal", new T.BufferAttribute(no, 3)); g.setAttribute("uv", new T.BufferAttribute(u, 2)); g.setIndex(new T.BufferAttribute(new Uint32Array(I), 1));
    for (const [x, y, z, ry] of o.places) {
      const mesh = new T.Mesh(g, new T.MeshLambertMaterial({ color: "#5d6180" })); mesh.castShadow = true; scene.add(mesh); const q = new T.Quaternion().setFromAxisAngle(UP, ry), pin = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation(q)), b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, y - 1.97, z).setRotation(q).setAngularDamping(.25).setLinearDamping(.05)), c = world.createCollider(R.ColliderDesc.cuboid(.3, .04, .15).setMass(12), b); kinds.set(c.handle, { grip: "rough" });
      world.createImpulseJoint(R.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: 1.97, z: 0 }, { x: 1, y: 0, z: 0 }), pin, b, true); swings.push({ b, mesh });
    }
  }

  /* ---------- platforms that drift back and forth ---------- */
  let ticks = 0; const drift = movers.map(({ o, P, N, uv, I, Lt, k }) => {
    const n = o.n, [x, y, z] = o.places[0], mesh = new T.Group(), b = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z)), G = new T.BufferGeometry(), f = (K, m, w) => { const out = new K(n * m); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) out[i * m + j] = w(j * n + i); return out; };
    G.setAttribute("position", new T.BufferAttribute(f(Float32Array, 3, (i) => P[i] * k), 3)); G.setAttribute("normal", new T.BufferAttribute(f(Int8Array, 3, (i) => N[i]), 3, true)); G.setAttribute("uv", new T.BufferAttribute(f(Float32Array, 2, (i) => uv[i]), 2)); G.setAttribute("bake", new T.BufferAttribute(f(Uint8Array, 4, (i) => Lt[i]), 4, true));
    for (const mt in o.parts) { const g = G.clone(), [a, c] = o.parts[mt]; g.setIndex(new T.BufferAttribute(new Uint32Array(I.slice(a * 3, c * 3)), 1)); const m = new T.Mesh(g, material(mt)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; mesh.add(m); } mesh.position.set(x, y, z); scene.add(mesh);
    const on = (desc, kind) => kinds.set(world.createCollider(desc.setFriction(.8), b).handle, sort(kind)); for (const [a, c, d, hx, hy, hz, q, w, e, h, kind] of o.box) on(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(a, c, d).setRotation({ x: q, y: w, z: e, w: h }), kind);
    for (const [a, c, d, a2, c2, d2, r, kind] of o.cyl) { const A = V(a, c, d), D = V(a2, c2, d2).sub(A), L = D.length(); D.divideScalar(L); q1.setFromUnitVectors(UP, D); A.addScaledVector(D, L / 2); on(R.ColliderDesc.cylinder(L / 2, r).setTranslation(A.x, A.y, A.z).setRotation(q1), kind); }
    for (const kind in o.tri) { const t = tower.read(Float32Array, o.tri[kind]); on(R.ColliderDesc.trimesh(t, Uint32Array.from({ length: t.length / 3 }, (_, i) => i)), kind); }
    return { b, mesh, x, y, z, by: o.move };
  });
  const carryOn = (dt) => { ticks += dt; for (const m of drift) { const [dx, dy, dz, period, late] = m.by, s = Math.sin(ticks * 2 * Math.PI / period + late); m.b.setNextKinematicTranslation({ x: m.x + dx * s, y: m.y + dy * s, z: m.z + dz * s }); } };

  /* ---------- water that stands up by itself ---------- */
  const stands = (tower?.waters || []).map((w) => {
    const h = w.y1 - w.y0, top = new T.Mesh(new T.PlaneGeometry(w.hx * 2, w.hz * 2), waterMat(true)); top.rotation.set(-Math.PI / 2, 0, w.ry); top.position.set(w.x, w.y1, w.z); top.renderOrder = 2;
    const side = new T.Mesh(new T.BoxGeometry(w.hx * 2 - .02, h, w.hz * 2 - .02), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: U, vertexShader: "varying vec3 vP, vW, vN; void main(){ vP = position; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `varying vec3 vP, vW, vN; uniform float uTime; uniform vec3 uHor, uZen, uSky; ${NOISE} void main(){ vec2 q = vec2(vP.x + vP.z, vP.y); float n = noise(q * vec2(1.6, .7) + vec2(uTime * .2, -uTime * .5)) * .6 + noise(q * vec2(4., 2.) - uTime * .4) * .4; vec3 e = normalize(vW - cameraPosition); float f = pow(1. - abs(dot(e, normalize(vN))), 3.);
        float line = smoothstep(.06, .0, abs(n - .5)) * .22; vec3 c = mix(vec3(.05, .42, .42) * (.45 + .7 * uSky), uHor, f * .7) + line * (.35 + uSky); gl_FragColor = vec4(c, .34 + f * .4 + line);\n#include <colorspace_fragment>\n }` })); side.rotation.y = w.ry; side.position.set(w.x, w.y0 + h / 2, w.z); side.renderOrder = 2; scene.add(top, side); return { ...w, c: Math.cos(w.ry), s: Math.sin(w.ry) };
  });

  /* ---------- time of day and weather ---------- */
  const C = (h) => new T.Color(h), SKIES = {
    night: { zen: C("#0f2050"), hor: C("#3a5c93"), puff: C("#2c4676"), sky: C("#4a70b8").multiplyScalar(.80), sun: C("#8fa8e0").multiplyScalar(.22), dir: V(-.45, .75, .35), lamps: 2.7, glow: 1, stars: 1, near: 40, far: 240, cloud: .25 },
    nightRain: { zen: C("#12224a"), hor: C("#30497a"), puff: C("#1d3158"), sky: C("#4568a6").multiplyScalar(.72), sun: C("#8fa8e0").multiplyScalar(.05), dir: V(-.45, .75, .35), lamps: 2.7, glow: 1, stars: 0, near: 14, far: 170, cloud: 1 },
    day: { zen: C("#3a86cc"), hor: C("#bfe0ee"), puff: C("#f4fafc"), sky: C("#a9c8ec").multiplyScalar(.72), sun: C("#fff0d2").multiplyScalar(1.05), dir: V(.42, .72, .5), lamps: 1.0, glow: .35, stars: 0, near: 60, far: 330, cloud: .25 },
    dayRain: { zen: C("#76889a"), hor: C("#a7b6c0"), puff: C("#8c9ba8"), sky: C("#a3b1c0").multiplyScalar(.92), sun: C("#ffffff").multiplyScalar(.10), dir: V(.42, .72, .5), lamps: 1.5, glow: .6, stars: 0, near: 20, far: 190, cloud: 1 },
  };
  const hemi = scene.children.find((o) => o.isHemisphereLight), key = scene.children.find((o) => o.isDirectionalLight), now = { night: 1, rain: 1 }, want = { night: 1, rain: 1 }, fog = scene.fog = new T.Fog("#000", 10, 100), A = {}, B2 = {};
  const spots = Array.from({ length: 4 }, () => { const l = new T.PointLight("#fff", 0, 0, 2); scene.add(l); return l; });
  const mixSky = (n, r) => { const out = {}; for (const k of Object.keys(SKIES.night)) { const m = (a, b, t) => a.isColor || a.isVector3 ? a.clone().lerp(b, t) : lerp(a, b, t); out[k] = m(m(SKIES.day[k], SKIES.dayRain[k], r), m(SKIES.night[k], SKIES.nightRain[k], r), n); } return out; };
  const fill = new T.Color(0, 0, 0), bounce = new T.Color(0, 0, 0); let S = null, over = null, open = 1, tick = 0; const flashes = [0, 1, 2].map(() => ({ t: 0, len: 1, c: new T.Color() }));
  function light(force) {
    if (!force && !over && S && Math.abs(now.night - want.night) < .002 && Math.abs(now.rain - want.rain) < .002) return; S = over || mixSky(now.night, now.rain); S.dir.normalize();
    U.uZen.value.copy(S.zen); U.uHor.value.copy(S.hor); U.uSky.value.copy(S.sky); U.uSun.value.copy(S.sun); U.uSunDir.value.copy(S.dir); U.uLamps.value = S.lamps; U.uGlow.value = S.glow; U.uStars.value = S.stars; U.uCloud.value = S.cloud; U.uCloudC.value.copy(S.puff); U.uRain.value = now.rain; U.uWet.value = now.rain; rain.visible = now.rain > .02;
    fog.color.copy(S.hor); fog.near = S.near; fog.far = S.far; for (const m of [lake.material, pool.material]) { m.uniforms.fogColor.value.copy(S.hor); m.uniforms.fogNear.value = S.near; m.uniforms.fogFar.value = S.far; } glassMat.color.copy(S.hor).lerp(C("#ffffff"), .25); key.color.copy(S.sun); key.intensity = Math.PI; for (const n in BULB) if (mats[n]) mats[n].color.set(BULB[n]).multiplyScalar(n === "globe" || n === "lens" ? lerp(.75, 1.15, S.glow) : 1.05);
  }
  const near = (list, p, n) => list.map((l) => ({ l, d: l.p.distanceTo(p) })).sort((a, b) => a.d - b.d).slice(0, n + 1);
  function update(dt, p, cam) {
    U.uTime.value += dt; for (const k in now) now[k] += clamp(want[k] - now[k], -dt * .6, dt * .6); light(); for (const m of drift) m.mesh.position.copy(m.b.translation());
    // which lamps shine on moving things, and which ones glint in puddles
    const g = near(lamps, cam.position, GLINTS), edge = g[g.length - 1].d; for (let i = 0; i < GLINTS; i++) { const { l, d } = g[i], k = clamp((edge - d) / 6, 0, 1); U.uGl.value[i].set(l.p.x, l.p.y, l.p.z, k * Math.min(1, l.I / 9) * 1.4); U.uGlC.value[i].set(l.c.r, l.c.g, l.c.b, 0); }
    const s = near(lamps, p, 4), e2 = s[4].d; spots.forEach((o, i) => { const { l, d } = s[i]; o.position.copy(l.p); o.color.copy(l.c); o.intensity = 1.1 * l.I * S.lamps * clamp((e2 - d) / 3, 0, 1); });
    if (--tick < 0) { tick = 5; let n = 0; for (const [x, y, z] of [[0, 1, 0], [.8, .6, 0], [-.8, .6, 0], [0, .6, .8], [0, .6, -.8]]) if (!world.castRay(new R.Ray({ x: p.x, y: p.y + .8, z: p.z }, { x, y, z }), 14, true, R.QueryFilterFlags.EXCLUDE_DYNAMIC)) n++; update.aim = .12 + .88 * n / 5; }
    open = lerp(open, update.aim ?? 1, 1 - Math.exp(-4 * dt)); // light bouncing off nearby walls and floors
    fill.multiplyScalar(0); for (const { l, d } of s.slice(0, 4)) { const k = l.I * S.lamps / (d * d + 6) * (l.out ? .05 : .17) * clamp((e2 - d) / 3, 0, 1); fill.r += l.c.r * k; fill.g += l.c.g * k; fill.b += l.c.b * k; }
    bounce.lerp(fill, 1 - Math.exp(-5 * dt)); hemi.color.copy(S.sky).multiplyScalar(open * 1.05).add(bounce); hemi.groundColor.copy(S.sky).multiplyScalar(open * .47).add(bounce); hemi.intensity = Math.PI;
    flashes.forEach((f, i) => { f.t = Math.max(0, f.t - dt); const k = (f.t / f.len) ** 2; U.uFlC.value[i].set(f.c.r * k, f.c.g * k, f.c.b * k, 0); });
    for (const w of swings) { const t = w.b.translation(), r = w.b.rotation(); w.mesh.quaternion.set(r.x, r.y, r.z, r.w); w.mesh.position.set(0, 1.97, 0).applyQuaternion(w.mesh.quaternion).add(t); }
  }
  light(true);

  return {
    surface: (c) => kinds.get(c.handle), kinds, panes, lamps, water: wet, level: M.water, mirror, update, want, now, U, meshes, SKIES, NOISE, tower, drift, carryOn, sky(o) { over = o; }, sun: () => S.dir, get dark() { return now.night; },
    quality(on) { mirrorOn = on; }, skip() { Object.assign(now, want); light(true); },
    flash(p, color, power = 2, reach = 12, len = .35) { const i = flashes.reduce((m, f, k) => f.t < flashes[m].t ? k : m, 0), f = flashes[i]; f.t = f.len = len; f.c.set(color).multiplyScalar(power); U.uFl.value[i].set(p.x, p.y, p.z, reach); },
    /* the pane goes for good, until the town is tidied up */
    smash(pane) { if (pane.gone) return false; pane.gone = true; pane.c.setEnabled(false); glass.setMatrixAt(pane.i, mx.makeScale(0, 0, 0)); glass.instanceMatrix.needsUpdate = true; return true; },
    knock(p, r) { const out = []; if (!goods) return out; const I = goods.g.index; for (const c of goods.cells) if (!c.gone && c.at.distanceTo(p) < r) { c.gone = I.array.slice(c.i, c.i + 6); I.array.fill(0, c.i, c.i + 6); out.push(c.at); } if (out.length) I.needsUpdate = true; return out; },
    tidy() { for (const p of panes) if (p.gone) { p.gone = false; p.c.setEnabled(true); glass.setMatrixAt(p.i, mx.compose(p.p, p.q, V(p.w, p.h, 1))); } glass.instanceMatrix.needsUpdate = true; if (goods) { for (const c of goods.cells) if (c.gone) { goods.g.index.array.set(c.gone, c.i); c.gone = null; } goods.g.index.needsUpdate = true; } },
  };
};
