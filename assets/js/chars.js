/* Pictures and headings made of keyboard characters, used on every page.
   <img data-chars="art/town">            builds itself from characters when it scrolls into view, then turns into the real picture.
                                          The pointer turns it back into characters, a tap sends a ripple through it.
   <img data-chars="..." data-torch>      the other way round: it stays characters, and the pointer is a torch that shows the real thing.
   The names are the keys in pictures.js. With reduced motion, or without 3D graphics, you simply get the picture. */
(() => {
  const { calm, clamp, lerp, sound } = window.Gato, PICS = window.GATO_PICS || {}, DARK = [10 / 255, 10 / 255, 18 / 255];
  const pics = new Map(), api = window.Gato.chars = { get: (img) => pics.get(img), swap: (img, key, src, alt) => { const p = pics.get(img); if (p) p.swap(key, src, alt); else { img.src = src; img.alt = alt; } }, wave: () => {} };

  /* ---------- headings: letters fly in and settle ---------- */
  if (!calm) {
    const fly = new IntersectionObserver((list) => { for (const { target: h, isIntersecting } of list) if (isIntersecting) { fly.unobserve(h); go(h); } }, { rootMargin: "0px 0px -12% 0px" });
    const go = (h) => {
      const text = h.textContent, letters = []; h.setAttribute("aria-label", text); h.textContent = "";
      text.split(" ").forEach((word, i) => {
        if (i) h.append(" "); const w = document.createElement("span"); w.className = "word"; w.ariaHidden = "true"; h.append(w);
        for (const ch of word) { const l = document.createElement("span"); l.textContent = ch; l.className = "letter"; w.append(l); letters.push(l); }
      });
      const runs = letters.map((l, i) => l.animate([{ transform: `translate(${(Math.random() - .5) * 240}px, ${(Math.random() - .3) * 190}px) rotate(${(Math.random() - .5) * 150}deg) scale(.4)`, opacity: 0 }, { opacity: 1, offset: .45 }, { transform: "none", opacity: 1 }], { duration: 900, delay: i * 14, easing: "cubic-bezier(.16, 1, .3, 1)", fill: "backwards" }).finished);
      Promise.allSettled(runs).then(() => { h.textContent = text; h.removeAttribute("aria-label"); });
    };
    for (const h of document.querySelectorAll("main h2")) if (!h.children.length && !h.closest(".card, dialog, .sr")) fly.observe(h);
  }

  /* ---------- a few loose characters drifting behind the whole page ---------- */
  if (!calm) {
    const cv = Object.assign(document.createElement("canvas"), { id: "dust", ariaHidden: "true" }), c = cv.getContext("2d"), bits = []; document.body.prepend(cv);
    let w = 0, h = 0, d = 1, mx = -999, my = -999, sy = scrollY, vs = 0, last = 0;
    const size = () => { w = innerWidth; h = innerHeight; d = Math.min(1.5, devicePixelRatio || 1); cv.width = w * d; cv.height = h * d; const n = clamp(Math.round(w * h / 17000), 26, 90); while (bits.length < n) bits.push({ x: Math.random(), y: Math.random(), z: .3 + Math.random() * .7, ch: String.fromCharCode(33 + Math.random() * 93), r: Math.random() * 6, ox: 0, oy: 0 }); bits.length = n; };
    size(); addEventListener("resize", size); addEventListener("pointermove", (e) => { mx = e.clientX; my = e.clientY; }, { passive: true });
    const loop = (now) => {
      requestAnimationFrame(loop); if (now - last < 30) return; const dt = Math.min(.06, (now - last) / 1000); last = now; vs = lerp(vs, scrollY - sy, .3); sy = scrollY;
      c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h); c.fillStyle = "#f3dcb1"; c.textAlign = "center";
      for (const b of bits) {
        b.y -= (dt * 9 * b.z + vs * b.z * .22) / h; b.y -= Math.floor(b.y); const px = (b.x * w + Math.sin(now / 4000 * b.z + b.r) * 30), py = b.y * (h + 60) - 30, dx = px + b.ox - mx, dy = py + b.oy - my, q = Math.hypot(dx, dy), f = Math.max(0, 1 - q / 130);
        b.ox = (b.ox + dx / (q + 1) * f * 26) * .93; b.oy = (b.oy + dy / (q + 1) * f * 26) * .93;
        c.save(); c.translate(px + b.ox, py + b.oy); c.rotate(b.r + now / 9000 * (b.z - .6)); c.globalAlpha = .05 + b.z * b.z * .2; c.font = `700 ${9 + b.z * 10}px ui-monospace, Menlo, Consolas, monospace`; c.fillText(b.ch, 0, 0); c.restore();
      }
    }; requestAnimationFrame(loop);
  }

  /* ---------- one hidden WebGL canvas draws every picture, then it is copied into place ---------- */
  if (calm) return; const imgs = [...document.querySelectorAll("img[data-chars]")]; if (!imgs.length) return;
  const glc = document.createElement("canvas"), gl = glc.getContext("webgl", { premultipliedAlpha: true, preserveDrawingBuffer: true }); if (!gl) return;
  const GW = 32, GH = 54, COLS = 16, CH = [..."`.-':_,^=;><+!rc*/z?sLTv)J7(|Fi{C}fI31tlu[neoZ5Yxjya]2ESwqkP6h9d4VpOGbUAKXHm8RD#$Bg0MNWQ%&@"], ROWS = Math.ceil(CH.length / COLS);
  const font = (g) => { g.font = `700 ${GH * .96}px ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; };
  const one = Object.assign(document.createElement("canvas"), { width: GW, height: GH }).getContext("2d", { willReadFrequently: true }); font(one);
  const ink = new Map(CH.map((c) => { one.clearRect(0, 0, GW, GH); one.fillText(c, GW / 2, GH / 2, GW); const d = one.getImageData(0, 0, GW, GH).data; let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i]; return [c, s]; })); CH.sort((a, b) => ink.get(a) - ink.get(b));
  const sheet = Object.assign(document.createElement("canvas"), { width: GW * COLS, height: GH * ROWS }), sg = sheet.getContext("2d"); font(sg); CH.forEach((c, i) => sg.fillText(c, (i % COLS + .5) * GW, (Math.floor(i / COLS) + .5) * GH, GW));
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, "attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }"));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `precision highp float;
    uniform sampler2D A, B, atlas; uniform vec2 size, grid; uniform vec4 fitA, fitB, lens; uniform vec4 wave[3]; uniform float dpr, t, gather, real, swap, torch;
    float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    vec4 look(vec2 p) { vec2 a = p / size * fitA.xy + fitA.zw, b = p / size * fitB.xy + fitB.zw; vec4 x = texture2D(A, a) * step(abs(a.x - .5), .5) * step(abs(a.y - .5), .5), y = texture2D(B, b) * step(abs(b.x - .5), .5) * step(abs(b.y - .5), .5); return mix(x, y, smoothstep(.3, .7, swap)); }
    float solid(vec2 p) { vec2 a = p / size * fitA.xy + fitA.zw, b = p / size * fitB.xy + fitB.zw; return max(texture2D(A, a).a * step(abs(a.x - .5), .5) * step(abs(a.y - .5), .5), texture2D(B, b).a * step(abs(b.x - .5), .5) * step(abs(b.y - .5), .5)); }
    void main() {
      vec2 p = vec2(gl_FragCoord.x, size.y * dpr - gl_FragCoord.y) / dpr, q = p; float hot = 0.;
      vec2 d = p - lens.xy; float r = length(d), n = max(0., 1. - r / max(lens.z, 1.)) * lens.w; q -= d / (r + 6.) * n * n * 26. * (1. - torch); hot = max(hot, smoothstep(0., .45, n));
      for (int i = 0; i < 3; i++) { if (wave[i].w <= 0.) continue; vec2 e = p - wave[i].xy; float f = length(e), k = max(0., 1. - abs(f - wave[i].z) / 70.) * wave[i].w; q -= e / (f + 6.) * k * 22.; hot = max(hot, smoothstep(0., .5, k) * (1. - torch)); }
      vec2 cell = floor(q / grid), mid = (cell + .5) * grid; float z = rnd(cell); vec4 c = look(mid); if (c.a > .01) c.rgb /= c.a;
      float lum = dot(c.rgb, vec3(.3, .56, .14)), far = length(mid - size * vec2(.5, .55)) / length(size);
      float on = clamp(gather * 2.1 - z * .7 - far * .6, 0., 1.); on = on * on * (3. - 2. * on);
      float idx = floor(clamp(pow(clamp(lum * 1.1, 0., 1.), .8) * ${CH.length}. + (fract(z * 17. + floor(t * .8 + z * 9.) * .37) - .5) * 9., 0., ${CH.length - 1}.)); idx = mix(floor(rnd(cell + floor(t * 11.)) * ${CH.length}.), idx, step(.7, on));
      vec2 in1 = (fract(q / grid) - .5) / mix(.2, 1.04, on) + .5; float ink = step(abs(in1.x - .5), .5) * step(abs(in1.y - .5), .5) * texture2D(atlas, (vec2(mod(idx, ${COLS}.), floor(idx / ${COLS}.)) + clamp(in1, .02, .98)) / vec2(${COLS}., ${ROWS}.)).a;
      vec3 mono = vec3(.953, .863, .694) * (.2 + 1.4 * lum), full = min(pow(c.rgb, vec3(.8)) * 1.45 + .04, 1.); float tint = max(smoothstep(.15, .6, real * 1.5 - far * .5), step(.5, swap * 0. + torch) * .0);
      vec3 col = mix(mono, full, tint); ink *= on * smoothstep(.15, .6, c.a) * (.4 + .6 * smoothstep(0., .3, lum));
      float seen = smoothstep(0., .4, real * 1.75 - .35 - far * .9 - z * .05); seen *= 1. - hot; if (torch > .5) { seen = hot * smoothstep(.5, 1., gather); }
      seen *= 1. - smoothstep(0., .25, swap) * (1. - smoothstep(.75, 1., swap));
      float cover = max(solid(p), max(max(solid(p + vec2(4., 4.)), solid(p - vec2(4., 4.))), max(solid(p + vec2(4., -4.)), solid(p + vec2(-4., 4.))))); cover = max(smoothstep(.0, .12, cover), ink);   // only where there is a picture, so coloured backgrounds stay visible
      gl_FragColor = vec4(mix(vec3(${DARK.join(",")}), col, ink), 1.) * (1. - seen) * cover;
    }`)); gl.linkProgram(prog); gl.useProgram(prog);
  const u = (n) => gl.getUniformLocation(prog, n), U = Object.fromEntries(["A", "B", "atlas", "size", "grid", "fitA", "fitB", "lens", "wave", "dpr", "t", "gather", "real", "swap", "torch"].map((n) => [n, u(n)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, "a"); gl.vertexAttribPointer(gl.getAttribLocation(prog, "a"), 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.uniform1i(U.A, 0); gl.uniform1i(U.B, 1); gl.uniform1i(U.atlas, 2);
  const texture = (src) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return x; };
  gl.activeTexture(gl.TEXTURE2); const at = texture(sheet); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, at); gl.activeTexture(gl.TEXTURE0);
  const cache = {}, load = (key) => (cache[key] ??= new Promise((ok) => { const im = new Image(); im.onload = () => { gl.activeTexture(gl.TEXTURE0); ok({ tex: texture(im), w: im.naturalWidth, h: im.naturalHeight }); }; im.src = PICS[key]; }));

  let raf = 0, then = 0; const live = new Set(), wake = () => { if (!raf) { then = performance.now(); raf = requestAnimationFrame(tick); } };
  // on a slow device the characters get drawn with fewer pixels until it keeps up; once a picture is finished it is the real, sharp one anyway
  let sharp = 1, pace = 16, count = 0;
  function tick(now) { const gap = now - then, dt = Math.min(.05, gap / 1000); then = now; if (gap < 400) { pace = lerp(pace, gap, .2); if (++count > 5 && pace > 25 && sharp > .62) { sharp *= pace > 45 ? .6 : .78; count = 0; pace = 16; for (const p of live) p.fit(); } } for (const p of live) if (!p.step(dt, now / 1000)) live.delete(p); raf = live.size && !document.hidden ? requestAnimationFrame(tick) : 0; }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && live.size) wake(); });

  class Picture {
    constructor(img) {
      this.img = img; this.torch = "torch" in img.dataset ? 1 : 0; this.t = 0; this.started = false; this.lens = { x: 0, y: 0, tx: 0, ty: 0, k: 0, on: 0 }; this.waves = []; this.mix = 0; this.key = img.dataset.chars;
      this.cv = Object.assign(document.createElement("canvas"), { className: "over", ariaHidden: "true" }); this.c = this.cv.getContext("2d"); img.style.visibility = "hidden"; img.after(this.cv);
      load(this.key).then((a) => { this.a = this.b = a; this.fit(); this.draw(0); img.style.visibility = ""; if (this.wait) this.start(); });
      const hit = img.closest("a, button") || img.parentElement, spot = (e) => { const r = this.cv.getBoundingClientRect(); return [(e.clientX - r.left) * this.w / r.width, (e.clientY - r.top) * this.h / r.height]; };
      hit.addEventListener("pointermove", (e) => { const [x, y] = spot(e), l = this.lens; if (!l.on && l.k < .05) { l.x = x; l.y = y; } l.tx = x; l.ty = y; l.on = 1; this.go(); }, { passive: true });
      hit.addEventListener("pointerleave", () => { this.lens.on = 0; }); hit.addEventListener("click", (e) => { if (e.detail) this.wave(...spot(e)); });
      new ResizeObserver(() => { if (this.a) { this.fit(); this.draw(this.time || 0); } }).observe(img);
    }
    fit() {
      const w = this.w = this.img.clientWidth || 1, h = this.h = this.img.clientHeight || 1, d = this.d = Math.min(2, devicePixelRatio || 1, Math.sqrt(1.5e6 / (w * h))) * sharp, s = getComputedStyle(this.img), [ox, oy] = s.objectPosition.split(" ").map((v) => parseFloat(v) / 100);
      this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); this.cv.style.cssText = `left:${this.img.offsetLeft}px;top:${this.img.offsetTop}px;width:${w}px;height:${h}px;border-radius:${s.borderRadius}`;
      const ch = clamp(Math.min(w / 48, h / 26), 6.5, 13); this.gh = h / Math.round(h / ch); this.gw = w / Math.round(w / (ch * .6));
      const uv = (p) => { let sx = 1, sy = 1; const box = w / h, pic = p.w / p.h; if (s.objectFit !== "fill" && (s.objectFit === "cover") === (box > pic)) sy = pic / box; else if (s.objectFit !== "fill") sx = box / pic; return [sx, sy, (1 - sx) * ox, (1 - sy) * oy]; }; this.fa = uv(this.a); this.fb = uv(this.b);
    }
    start() { if (!this.a) { this.wait = 1; return; } if (!this.started) { this.started = true; this.go(); } }
    go() { if (this.started && this.a) { live.add(this); wake(); } }
    wave(x = this.w / 2, y = this.h / 2) { if (this.waves.length > 2) this.waves.shift(); this.waves.push({ x, y, r: 0 }); this.go(); }
    async swap(key, src, alt) {      // melt into characters, change shape, come back as something else
      const run = this.run = (this.run || 0) + 1, next = new Image(); next.src = src; const [b] = await Promise.all([load(key), next.decode?.().catch(() => {})]); if (run !== this.run) return;
      if (this.mix > .5) { this.a = this.b; } this.b = b; this.mix = .001; this.src = src; this.alt = alt; this.fit(); this.t = 9; this.started = true; this.go();
    }
    step(dt, time) {
      this.time = time; this.t += dt; const l = this.lens, k = 1 - Math.exp(-11 * dt); const idle = this.torch && !l.on;
      if (idle) { l.tx = this.w * (.5 + Math.sin(time * .5) * .22); l.ty = this.h * (.3 + Math.sin(time * .37 + 1) * .2); } l.x = lerp(l.x, l.tx, k); l.y = lerp(l.y, l.ty, k); l.k = lerp(l.k, l.on || idle ? 1 : 0, 1 - Math.exp(-(l.on ? 9 : 3.4) * dt));
      for (const w of this.waves) w.r += dt * 620; this.waves = this.waves.filter((w) => w.r < Math.hypot(this.w, this.h));
      if (this.mix) { const was = this.mix; this.mix = Math.min(1, this.mix + dt / .75); if (was < .5 && this.mix >= .5) { this.img.src = this.src; this.img.alt = this.alt; } if (this.mix === 1) { this.a = this.b; this.fa = this.fb; this.mix = 0; } }
      this.draw(time); if (this.torch) return this.near; return this.t < 3 || l.k > .01 || this.waves.length || this.mix;
    }
    draw(time) {
      const { w, h, d } = this, W = this.cv.width, H = this.cv.height; if (glc.width < W || glc.height < H) { glc.width = Math.max(glc.width, W); glc.height = Math.max(glc.height, H); }
      gl.viewport(0, 0, W, H); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.b.tex); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.a.tex);
      gl.uniform2f(U.size, w, h); gl.uniform2f(U.grid, this.gw, this.gh); gl.uniform4fv(U.fitA, this.fa); gl.uniform4fv(U.fitB, this.fb); gl.uniform1f(U.dpr, d); gl.uniform1f(U.t, time % 1000); gl.uniform1f(U.torch, this.torch); gl.uniform1f(U.swap, this.mix);
      const R = this.torch ? clamp(Math.min(w, h) * .42, 90, 230) : clamp(Math.min(w, h) * .3, 60, 150), l = this.lens; gl.uniform4f(U.lens, l.x, l.y, R, l.k);
      const far = Math.hypot(w, h), v = new Float32Array(12); this.waves.forEach((s, i) => v.set([s.x, s.y, s.r, Math.max(0, 1 - s.r / far)], i * 4)); gl.uniform4fv(U.wave, v);
      gl.uniform1f(U.gather, clamp(this.t / 1.1, 0, 1)); gl.uniform1f(U.real, clamp((this.t - 1) / 1.7, 0, 1)); gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.c.clearRect(0, 0, W, H); this.c.drawImage(glc, 0, glc.height - H, W, H, 0, 0, W, H);
    }
  }
  const near = new IntersectionObserver((list) => { for (const e of list) { const p = pics.get(e.target); p.near = e.isIntersecting; if (e.isIntersecting) { p.start(); p.go(); } } }, { rootMargin: "-8% 0px -14% 0px" });
  for (const img of imgs) if (PICS[img.dataset.chars]) { pics.set(img, new Picture(img)); near.observe(img); }
  api.wave = (img, x, y) => pics.get(img)?.wave(x, y);
  api.all = pics;
})();
