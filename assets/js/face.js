/* Home, top of the page: a face made of keyboard characters.
   Loose characters drift in the dark, fly together into Gato's head, pick up his colours, then melt into the real thing.
   The head is the live 3D model, drawn to a hidden picture every frame. Each character looks up its own spot in that picture,
   so the characters blink, talk and turn with him. Needs vendor/three.min.js, model/gato-model.js and gato3d.js. */
(() => {
  const { sound, clamp, lerp, calm } = window.Gato, T = window.THREE;
  const hero = document.getElementById("hero"), canvas = document.getElementById("chars"), hint = document.getElementById("hint");
  let gl; try { gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" }); } catch { hero.dataset.off = "1"; return; }   // no 3D here: show the still picture
  gl.outputColorSpace = T.SRGBColorSpace; gl.autoClear = false;
  canvas.addEventListener("webglcontextlost", () => { hero.dataset.off = "1"; });

  /* ---------- timing, in seconds. Change these to make the opening faster or slower ---------- */
  const TIMES = { drift: .7, gather: [0, 2.7], colour: [2.3, 4], picture: [4.2, 6.4] };
  const DARK = "#0a0a12", INK = "#f3dcb1";

  /* ---------- every key on the keyboard, sorted from faint to heavy ---------- */
  const GW = 48, GH = 80, COLS = 10, CHARS = [..."`.-':_,^=;><+!rc*/z?sLTv)J7(|Fi{C}fI31tlu[neoZ5Yxjya]2ESwqkP6h9d4VpOGbUAKXHm8RD#$Bg0MNWQ%&@"], ROWS = Math.ceil(CHARS.length / COLS);
  const font = (g) => { g.font = `700 ${GH * .96}px ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; };
  const weigh = Object.assign(document.createElement("canvas"), { width: GW, height: GH }).getContext("2d", { willReadFrequently: true }); font(weigh);
  const heavy = new Map(CHARS.map((c) => { weigh.clearRect(0, 0, GW, GH); weigh.fillText(c, GW / 2, GH / 2, GW); const d = weigh.getImageData(0, 0, GW, GH).data; let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i]; return [c, s]; }));
  CHARS.sort((a, b) => heavy.get(a) - heavy.get(b));
  const sheet = Object.assign(document.createElement("canvas"), { width: GW * COLS, height: GH * ROWS }), sg = sheet.getContext("2d"); font(sg);
  CHARS.forEach((c, i) => sg.fillText(c, (i % COLS + .5) * GW, (Math.floor(i / COLS) + .5) * GH, GW));
  const atlas = new T.CanvasTexture(sheet); atlas.anisotropy = 4;

  /* ---------- shaders ---------- */
  const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 });
  const U = {
    cat: { value: rt.texture }, heat: { value: null }, atlas: { value: atlas }, res: { value: new T.Vector2(1, 1) }, mid: { value: new T.Vector2() }, side: { value: 1 }, grid: { value: new T.Vector2(1, 1) },
    t: { value: 0 }, gather: { value: 0 }, colour: { value: 0 }, picture: { value: 0 }, away: { value: 0 }, show: { value: 0 }, lean: { value: new T.Vector2() }, ink: { value: new T.Color(INK).convertLinearToSRGB() }, px: { value: 1 },
  };
  // uv runs 0-1 over the square the head is drawn in; the nose is where colour and picture spread from
  const COMMON = `
    uniform sampler2D cat, heat; uniform vec2 res, mid, grid, lean; uniform float side, t, gather, colour, picture, away, show, px;
    const vec2 NOSE = vec2(.48, .4);
    vec3 srgb(vec3 c) { c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
    float soft(vec2 p) { return sin(p.x * 9.1 + 1.7 * sin(p.y * 6.3 + t * .5)) * .5 + sin(p.y * 11.7 - t * .4 + 2.1 * sin(p.x * 5.2)) * .5; }
    float spread(vec2 uv, float k, float edge) { float d = length((uv - NOSE) * vec2(1., .95)) + soft(uv) * .045; return smoothstep(0., edge, k * (.95 + edge) - d); }
    float hem(vec2 uv) { return smoothstep(.03, .2, uv.y + soft(uv * .8) * .03); }      // the shoulders never finish: they stay characters and fade
    float real(vec2 uv) { return spread(uv, picture, .34) * hem(uv) * (1. - texture2D(heat, uv).r); }`;
  const charMat = new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: U,
    vertexShader: `${COMMON} uniform vec3 ink;
      attribute vec2 cell; attribute vec4 seed; attribute vec4 state; varying vec2 vUv; varying vec4 vCol; varying float vGlyph;
      float ease(float x) { x = clamp(x, 0., 1.); return x * x * x * (x * (x * 6. - 15.) + 10.); }
      void main() {
        bool loose = cell.x < 0.; vec2 uv = (cell + .5) / grid, step1 = .27 / grid; vec4 c = vec4(0.);
        if (!loose) { c = (texture2D(cat, uv + step1) + texture2D(cat, uv - step1) + texture2D(cat, uv + step1 * vec2(1., -1.)) + texture2D(cat, uv - step1 * vec2(1., -1.))) * .25; if (c.a > .001) c.rgb /= c.a; }
        vec3 col = srgb(c.rgb); float lum = dot(col, vec3(.3, .56, .14)), here = smoothstep(.15, .6, c.a) * smoothstep(-.02, .2, uv.y);
        // where it drifts, and the curved way home
        float slow = .35 + seed.z * .65; vec2 drift = (seed.xy * 1.16 - .08) * res + vec2(sin(t * .23 * slow + seed.w * 40.), cos(t * .19 * slow + seed.z * 50.)) * 46. + lean * 34. * seed.z;
        drift.y = mod(drift.y + t * 9. * slow + 40., res.y + 80.) - 40.;
        vec2 home = mid + (uv - .5) * side + state.xy;
        float far = clamp(length(uv - NOSE) * .9, 0., 1.), k = loose ? 0. : ease(gather * 1.75 - seed.w * .42 - far * .33) * (1. - ease(away * 1.7 - seed.w * .5 - uv.y * .2));
        vec2 way = home - drift, p = mix(drift, home, k) + vec2(-way.y, way.x) * sin(k * 3.14159) * (.16 + .2 * seed.z) * (seed.x > .5 ? 1. : -1.);
        // how it looks
        float r = loose ? 0. : real(uv), dust = (loose || seed.z * seed.w > .42) ? .1 + .38 * seed.y * seed.y : 0.;
        float tint = loose ? 0. : spread(uv, colour, .3); vec3 mono = min(ink * (.2 + 1.5 * lum), 1.), full = min(pow(col, vec3(.8)) * 1.5 + .03, 1.);
        vec3 paint = mix(mono, full, tint); float a = mix(dust, here * (.45 + .55 * smoothstep(.0, .35, lum)), smoothstep(.35, 1., k)) * (1. - smoothstep(.5, 1., r)) * show;
        float push = length(state.xy), size = mix(.8 + seed.z * 1.1, 1.06 + min(push * .012, .5) + r * .35, k), turn = (1. - k) * (seed.x - .5) * 3. + state.x * .012;
        vec2 q = position.xy * vec2(side / grid.x, side / grid.y) * size, cs = vec2(cos(turn), sin(turn)); q = vec2(q.x * cs.x - q.y * cs.y, q.x * cs.y + q.y * cs.x);
        float n = ${CHARS.length}., pick = pow(clamp(lum * 1.08, 0., 1.), .85) * n + (fract(seed.x * 17. + floor(t * .7 + seed.y * 9.) * .37) - .5) * 9.; pick = mix(seed.y * n, pick, step(.5, k));
        vGlyph = state.w >= 0. ? state.w : clamp(floor(pick), 0., n - 1.);
        vUv = uv0(); vCol = vec4(mix(ink * .8, paint, smoothstep(.2, .9, k)), a);
        gl_Position = a < .004 ? vec4(2., 2., 2., 1.) : vec4((p + q) / res * 2. - 1., 0., 1.);
      }`.replace("void main", "vec2 uv0() { return position.xy + .5; }\n      void main"),
    fragmentShader: `uniform sampler2D atlas; varying vec2 vUv; varying vec4 vCol; varying float vGlyph;
      void main() { float g = floor(vGlyph + .5); vec2 at = vec2(mod(g, ${COLS}.), floor(g / ${COLS}.)); float a = texture2D(atlas, vec2((at.x + vUv.x) / ${COLS}., 1. - (at.y + 1. - vUv.y) / ${ROWS}.)).a * vCol.a; if (a < .01) discard; gl_FragColor = vec4(vCol.rgb, a); }` });
  const headMat = new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: U,
    vertexShader: `${COMMON} varying vec2 vUv; void main() { vUv = position.xy + .5; gl_Position = vec4((mid + position.xy * side) / res * 2. - 1., 0., 1.); }`,
    fragmentShader: `${COMMON} varying vec2 vUv;
      void main() { vec4 c = texture2D(cat, vUv); float a = c.a * smoothstep(.0, 1., real(vUv)) * show; if (a < .003) discard; gl_FragColor = vec4(srgb(c.rgb / max(c.a, .001)), a); }` });

  const flat = new T.Scene(), eye = new T.PerspectiveCamera(), square = new T.PlaneGeometry(1, 1);
  const head = new T.Mesh(square, headMat); head.frustumCulled = false; head.renderOrder = 0; flat.add(head);
  let chars = null, N = 0, cols = 0, rows = 0, cw = 0, ch = 0, state, vel, hot, aim, stateAttr, heatTex, heatData;
  const LOOSE = 110;

  /* ---------- size: how big the head is, and how many characters make it ---------- */
  let W = 0, Hh = 0, side = 1, mx = 0, my = 0, quality = 0;
  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h || (w === W && h === Hh)) return; W = w; Hh = h;
    const wide = w > 820; side = wide ? Math.min(h * 1.04, w * .62) : Math.min(w * 1.1, h * .68);
    mx = wide ? w * .7 : w * .5; my = side * .5 + (wide ? (h - side) * .4 : Math.max(0, h * .56 - side * .82) * .5);       // measured from the bottom, like the shaders
    U.res.value.set(w, h); U.mid.value.set(mx, my); U.side.value = side; sharp(); build(); if (calm) still();
  }
  function sharp() { const d = Math.min(devicePixelRatio || 1, [2, 1.5, 1][quality]); gl.setPixelRatio(d); gl.setSize(W, Hh, false); const s = Math.round(Math.min(side * d, 1500)); rt.setSize(s, s); }
  function build() {
    ch = clamp(side / 70, 7.2, 13); rows = Math.round(side / ch); cols = Math.round(side / (ch * .6)); cw = side / cols; ch = side / rows; N = cols * rows; const all = N + LOOSE;
    if (chars) { flat.remove(chars); chars.geometry.dispose(); heatTex.dispose(); }
    const g = new T.InstancedBufferGeometry(); g.setIndex(square.index); g.setAttribute("position", square.getAttribute("position")); g.instanceCount = all;
    const cell = new Float32Array(all * 2), seed = new Float32Array(all * 4).map(Math.random); state = new Float32Array(all * 4); vel = new Float32Array(all * 2); hot = new Float32Array(N); aim = new Float32Array(N);
    for (let i = 0; i < all; i++) { cell[i * 2] = i < N ? i % cols : -1; cell[i * 2 + 1] = i < N ? (i / cols) | 0 : -1; state[i * 4 + 3] = -1; }
    g.setAttribute("cell", new T.InstancedBufferAttribute(cell, 2)); g.setAttribute("seed", new T.InstancedBufferAttribute(seed, 4)); stateAttr = new T.InstancedBufferAttribute(state, 4); stateAttr.setUsage(T.DynamicDrawUsage); g.setAttribute("state", stateAttr);
    heatData = new Uint8Array(N * 4); heatTex = new T.DataTexture(heatData, cols, rows); heatTex.magFilter = heatTex.minFilter = T.LinearFilter; heatTex.needsUpdate = true; U.heat.value = heatTex; U.grid.value.set(cols, rows);
    chars = new T.Mesh(g, charMat); chars.frustumCulled = false; chars.renderOrder = 1; flat.add(chars);
  }

  /* ---------- the real Gato, lit for the dark ---------- */
  let cat = null, scene, cam, moodT = 0, rub = 0;
  function meet() {
    const G3 = window.Gato3D; scene = new T.Scene(); cat = new G3.Cat({ size: 1 }); scene.add(cat.group);
    const key = new T.DirectionalLight("#fff2dc", 2.7), rim = new T.DirectionalLight("#9fc2ff", 2.6), low = new T.DirectionalLight("#ffb59a", .55); key.position.set(-2.2, 2.6, 4); rim.position.set(3.2, 2.4, -3); low.position.set(2, -1.5, 3);
    scene.add(key, rim, low, new T.HemisphereLight("#dfe6ff", "#3a2f3f", .95));
    const a = cat.rest.Eye_L.wp, b = cat.rest.Eye_R.wp, gap = a.distanceTo(b), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    cam = new T.PerspectiveCamera(20, 1, .01, 50); const far = gap * 1.92 / Math.tan(Math.PI / 18); cam.position.set(x, y + gap * .12, a.z + far); cam.lookAt(x, y + gap * .06, a.z); cam.updateMatrixWorld();
  }
  const mood = (name, hold) => { if (cat) { cat.mood = name; moodT = hold; } };

  /* ---------- what you do to him ---------- */
  const ptr = { x: 0, y: 0, vx: 0, vy: 0, on: 0, seen: -99 }, waves = []; let clock = 0, begun = -1, lastPurr = -9, lastDir = 0;
  const spot = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, r.bottom - e.clientY]; };
  const onFace = (x, y) => ((x - mx) / (side * .42)) ** 2 + ((y - my) / (side * .46)) ** 2 < 1;
  const wave = (x, y, power, key = -1) => { if (waves.length > 9) waves.shift(); waves.push({ x, y, power, key, r: 0 }); };
  hero.addEventListener("pointermove", (e) => {
    const [x, y] = spot(e), dx = x - ptr.x; if (clock - ptr.seen < .2) { ptr.vx += dx * .5; ptr.vy += (y - ptr.y) * .5; } ptr.x = x; ptr.y = y; ptr.seen = clock; ptr.on = 1;
    if (!cat || U.picture.value < 1 || !onFace(x, y)) return;
    const dir = Math.sign(dx); if (dir && dir !== lastDir) rub += .5; if (dir) lastDir = dir; rub += Math.abs(dx) / side * .6;
    if (rub > 3.2) { rub = 2.2; mood("happy", 1.8); if (clock - lastPurr > .5) { lastPurr = clock; sound.purr(); } }
  }, { passive: true });
  hero.addEventListener("pointerleave", () => { ptr.on = 0; }); addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") ptr.on = 0; }); addEventListener("pointercancel", () => { ptr.on = 0; });
  const boop = (x, y) => { if (!cat || begun < 0) return; if (calm) { sound.meow(); return; } wave(x, y, 1); mood("shocked", .55); cat.say(.4); sound.meow(1.15); };
  canvas.addEventListener("click", (e) => { const [x, y] = spot(e); if (onFace(x, y)) boop(x, y); else if (!calm) wave(x, y, .7); });
  addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || calm || !cat || scrollY > Hh * .6) return;
    if (e.key === "Enter" && document.activeElement === canvas) return boop(mx, my);
    const k = CHARS.indexOf(e.key.length === 1 ? e.key.toUpperCase() : ""); if (k < 0 || U.picture.value < .4) return;
    wave(mx + (Math.random() - .5) * side * .5, my + (Math.random() - .4) * side * .5, .45, k); cat.say(.12);          // he says what you type
  });

  /* Springs pull every character home. The pointer and the waves push them, and heat turns picture back into characters. */
  function push(dt) {
    const R = clamp(side * .17, 58, 130), on = ptr.on && clock - ptr.seen < 2.5 ? 1 : 0, sp = Math.min(Math.hypot(ptr.vx, ptr.vy), 60), damp = Math.exp(-7.5 * dt), cool = Math.exp(-dt / .75), up = 1 - Math.exp(-13 * dt), x0 = mx - side / 2, y0 = my - side / 2;
    for (const w of waves) w.r += (w.key < 0 ? 760 : 620) * Math.max(.6, side / 700) * dt; while (waves.length && waves[0].r > side * 1.5) waves.shift();
    for (let i = 0, r = 0; r < rows; r++) {
      const hy = y0 + (r + .5) * ch;
      for (let c = 0; c < cols; c++, i++) {
        const hx = x0 + (c + .5) * cw, s = i * 4, v = i * 2; let want = 0, fx = 0, fy = 0;
        if (on) { const dx = hx + state[s] * .5 - ptr.x, dy = hy + state[s + 1] * .5 - ptr.y, d = Math.sqrt(dx * dx + dy * dy); if (d < R) { const n = 1 - d / R, f = n * n * (520 + sp * 60) / (d + 8); want = Math.min(1, n * 2.4); fx += dx * f - dy * f * .35 + ptr.vx * n * 16; fy += dy * f + dx * f * .35 + ptr.vy * n * 16; } }
        for (const w of waves) { const dx = hx - w.x, dy = hy - w.y, d = Math.sqrt(dx * dx + dy * dy), n = 1 - Math.abs(d - w.r) / 58; if (n > 0) { const fade = Math.max(0, 1 - w.r / (side * 1.45)), f = n * fade * w.power * 5200 / (d + 1); fx += dx * f; fy += dy * f; want = Math.max(want, Math.min(1, n * 2) * Math.min(1, fade * 2.2)); if (w.key >= 0 && n > .3) state[s + 3] = w.key; } }
        if (want > aim[i]) aim[i] = want; else aim[i] *= cool;
        hot[i] += (aim[i] - hot[i]) * up; if (hot[i] < .03 && state[s + 3] >= 0) state[s + 3] = -1;
        vel[v] = (vel[v] + (fx - state[s] * 62) * dt) * damp; vel[v + 1] = (vel[v + 1] + (fy - state[s + 1] * 62) * dt) * damp; state[s] += vel[v] * dt; state[s + 1] += vel[v + 1] * dt;
        const q = Math.min(1, hot[i] * 1.25); heatData[s] = q * q * (3 - 2 * q) * 255;
      }
    }
    ptr.vx *= .8; ptr.vy *= .8; stateAttr.needsUpdate = heatTex.needsUpdate = true;
  }

  /* ---------- every frame ---------- */
  const between = ([a, b], x) => clamp((x - a) / (b - a), 0, 1), smooth = (x) => x * x * (3 - 2 * x), look = { x: 0, y: 0 };
  function draw() {
    if (cat) { gl.setRenderTarget(rt); gl.setClearColor(0, 0); gl.clear(); gl.render(scene, cam); gl.setRenderTarget(null); }
    gl.setClearColor(DARK, 1); gl.clear(); gl.render(flat, eye);
  }
  function step(dt) {
    clock += dt; U.t.value = clock; U.show.value = Math.min(1, U.show.value + dt * 1.4);
    if (begun >= 0) {
      const x = clock - begun; U.gather.value = between(TIMES.gather, x); U.colour.value = smooth(between(TIMES.colour, x)); U.picture.value = smooth(between(TIMES.picture, x));
      if (x > TIMES.picture[1] && !hero.dataset.done) { hero.dataset.done = "1"; cat.blink = 0; }
      // he watches the pointer, or looks about when there isn't one
      const on = ptr.on && clock - ptr.seen < 4, gx = on ? clamp((ptr.x - mx) / (side * .75), -1, 1) : Math.sin(clock * .55) * .45 + Math.sin(clock * .23 + 1) * .3, gy = on ? clamp((ptr.y - my) / (side * .75), -1, 1) : Math.sin(clock * .4 + 2) * .22, k = 1 - Math.exp(-4.5 * dt);
      look.x = lerp(look.x, gx, k); look.y = lerp(look.y, gy, k); U.lean.value.set(look.x, look.y);
      cat.look.set(clamp(gx * 1.2, -1, 1), clamp(gy * 1.2, -1, 1), 1); cat.turn.y = look.x * .42; cat.turn.x = -look.y * .24; cat.turn.z = -look.x * .07 + Math.sin(clock * .8) * .018; cat.lean.z = -look.x * .03;
      rub = Math.max(0, rub - dt * 1.4); if (moodT > 0 && (moodT -= dt) <= 0) cat.mood = "calm"; cat.update(dt);
    }
    const past = clamp(scrollY / Math.max(1, Hh), 0, 1); U.away.value = lerp(U.away.value, smooth(between([.12, .85], past)), 1 - Math.exp(-10 * dt));
    push(dt); if (U.away.value > .002) { const a = smooth(between([0, .35], U.away.value)) * 255; for (let i = 0; i < N * 4; i += 4) if (heatData[i] < a) heatData[i] = a; }
    draw();
  }
  function still() { if (!cat || !W) return; U.gather.value = U.colour.value = U.picture.value = U.show.value = 1; clock = U.t.value = 3; cat.blink = 9; for (let i = 0; i < 40; i++) cat.update(1 / 30); draw(); hero.dataset.done = hero.dataset.live = "1"; }

  let raf = 0, last = 0, seen = true, slow = 0, count = 0;
  function loop(now) {
    raf = seen && !document.hidden && !hero.dataset.off ? requestAnimationFrame(loop) : 0; const real = (now - last) / 1000; last = now; if (real > 0) step(Math.min(real, 1 / 20));
    if (++count > 50 && quality < 2) { slow = lerp(slow, real > 1 / 40 && real < .5 ? 1 : 0, .04); if (slow > .75) { slow = count = 0; quality++; sharp(); draw(); } }   // can't keep up: soften the picture
  }
  const wake = () => { if (!raf && seen && !document.hidden && !calm && !test) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  let test = false;
  new ResizeObserver(size).observe(canvas); size(); new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }).observe(canvas); document.addEventListener("visibilitychange", wake);
  hero.dataset.live = "1"; wake();

  // the model is a big file, so the characters are already drifting while it arrives
  document.addEventListener("DOMContentLoaded", () => {
    if (!window.Gato3D) { hero.dataset.off = "1"; return; }
    window.Gato3D.ready.then(() => { meet(); cat.update(.01); draw(); if (calm) still(); else begun = Math.max(clock, TIMES.drift); if (matchMedia("(hover: none)").matches) hint.textContent = "Touch his face."; });
  });
  window.GatoFace = { gl, step, wave, boop, U, ptr, get cat() { return cat; }, get cam() { return cam; }, get n() { return N; }, hold() { test = true; cancelAnimationFrame(raf); raf = 0; }, at: () => [mx, my, side], begun: () => begun };
})();
