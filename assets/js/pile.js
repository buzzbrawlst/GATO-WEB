/* Home: press a key and something falls out of the sky. Round bodies, a few passes a frame, no library. */
(() => {
  const { sound, clamp, rand, pick, calm, img, ready } = window.Gato, room = document.getElementById("pile-room"), cv = document.getElementById("pile"), c = cv.getContext("2d"), board = document.getElementById("keys");
  // [picture, radius, picture height in radiuses, sound]
  const THING = { B: ["items/barrel.webp", 38, 2.25], C: ["items/crate.webp", 38, 2.3], G: ["items/gun.webp", 30, 1.5], R: ["items/rocket.webp", 34, 1.35], V: ["items/vape.webp", 27, 2.7], Y: ["items/yarn.webp", 34, 2.05], O: ["items/ball.webp", 40, 2.05], T: ["items/torch.webp", 28, 2.4], K: ["heads/calm.webp", 40, 2.1], M: ["gato/hooray.webp", 46, 2.5] };
  const art = Object.fromEntries(Object.entries(THING).map(([k, t]) => [k, img(t[0])])), LIVELY = new Set(["K", "M"]), COL = ["#f3dcb1", "#b52d25", "#8fa2ff", "#9fd8c4", "#f3dcb1", "#e2978d"];
  let W = 0, H = 0, D = 1, k = 1, raf = 0, then = 0, seen = false, still = 0, held = null; const L = [], bits = [], at = { x: 0, y: 0, vx: 0, vy: 0 };

  function drop(key, x = rand(.2, .8) * W, y = -60) {
    const t = THING[key], r = (t ? t[1] : 25) * k * rand(.94, 1.08); if (L.length >= (W < 700 ? 46 : 84)) L.shift();
    L.push({ key, x, y, r, vx: rand(-60, 60), vy: rand(40, 220), a: rand(-.6, .6), va: rand(-2, 2), col: pick(COL), hit: 0, fuse: 0 }); go();
    if (LIVELY.has(key)) sound.meow(rand(.8, 1.5)); else sound.pop();
  }
  function boom(o) {
    const i = L.indexOf(o); if (i < 0) return; L.splice(i, 1); sound.boom(); const R = 230 * k;
    for (const q of L) { const dx = q.x - o.x, dy = q.y - o.y, d = Math.hypot(dx, dy) || 1, f = Math.max(0, 1 - d / R); if (!f) continue; q.vx += dx / d * f * 1500; q.vy += dy / d * f * 1500 - 420 * f; q.va += rand(-9, 9) * f; if (q.key === "B" && !q.fuse) q.fuse = .08 + d / 1400; }
    for (let n = 0; n < (calm ? 12 : 60); n++) { const a = rand(0, 6.3), v = rand(80, 760); bits.push({ x: o.x, y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 200, t: rand(.4, 1.1), ch: String.fromCharCode(33 + Math.random() * 93), s: rand(11, 26), col: pick(["#ffd27a", "#ff8b4a", "#b52d25", "#f3dcb1"]) }); } go();
  }
  const ACT = { shake() { for (const o of L) { o.vy -= rand(500, 1150); o.vx += rand(-420, 420); o.va += rand(-8, 8); } sound.thud(.7); go(); }, boom() { const b = L.find((o) => o.key === "B") || L[0]; if (b) boom(b); else drop("B"); }, clear() { while (L.length) { const o = L.pop(); for (let i = 0; i < 3; i++) bits.push({ x: o.x, y: o.y, vx: rand(-160, 160), vy: rand(-380, -60), t: rand(.4, .9), ch: o.key, s: 18, col: "#f3dcb1" }); } sound.whoosh(); go(); } };

  function step(dt) {
    for (let i = L.length; i--;) { const o = L[i]; if (o.fuse && (o.fuse -= dt) <= 0) { boom(o); return; } }
    if (held) { held.vx = clamp((at.x - held.x) * 14, -2400, 2400); held.vy = clamp((at.y - held.y) * 14, -2400, 2400); }
    const S = 4, h = dt / S; for (const o of L) { o.on = 0; o.px = o.x; o.py = o.y; }
    for (let s = 0; s < S; s++) {
      for (const o of L) { if (o !== held) o.vy += 1900 * h; o.x += o.vx * h; o.y += o.vy * h; }
      for (let i = 0; i < L.length; i++) {
        const o = L[i];
        for (let j = i + 1; j < L.length; j++) {
          const q = L[j], dx = q.x - o.x, dy = q.y - o.y, m = o.r + q.r; if (dx > m || dx < -m || dy > m || dy < -m) continue; const d = Math.hypot(dx, dy) || .01; if (d >= m) continue;
          const nx = dx / d, ny = dy / d, over = (o.on = q.on = 1, Math.max(0, m - d - .6) * .42), wo = o === held ? 0 : 1, wq = q === held ? 0 : 1; o.x -= nx * over * wo; o.y -= ny * over * wo; q.x += nx * over * wq; q.y += ny * over * wq;
          const rv = (q.vx - o.vx) * nx + (q.vy - o.vy) * ny; if (rv < 0) { const im = -rv * (rv < -160 ? .62 : .5); o.vx -= nx * im * wo; o.vy -= ny * im * wo; q.vx += nx * im * wq; q.vy += ny * im * wq; o.hit = Math.max(o.hit, -rv); q.hit = Math.max(q.hit, -rv); }
          const tv = (q.vx - o.vx) * -ny + (q.vy - o.vy) * nx, fr = clamp(tv * .06, -30, 30); o.vx += -ny * fr * wo; o.vy += nx * fr * wo; q.vx -= -ny * fr * wq; q.vy -= nx * fr * wq; o.va += (tv / o.r - o.va) * .02; q.va += (tv / q.r - q.va) * .02;
        }
        if (o.x < o.r) { o.x = o.r; if (o.vx < 0) o.vx *= -.45; } if (o.x > W - o.r) { o.x = W - o.r; if (o.vx > 0) o.vx *= -.45; }
        if (o.y > H - o.r) { o.y = H - o.r; o.on = 1; if (o.vy > 0) { o.hit = Math.max(o.hit, o.vy); o.vy *= o.vy > 220 ? -.32 : 0; } o.vx *= 1 - 2.4 * h; o.va += (o.vx / o.r - o.va) * .25; }
      }
    }
    let busy = 0; for (const o of L) { o.a += o.va * dt; o.va *= 1 - 1.4 * dt; o.vx *= 1 - .3 * dt; if (o.key === "B" && o.hit > 1500 && !o.fuse) o.fuse = .01; if (o.hit > 700 && Math.random() < .25) sound.thud(clamp(o.hit / 5000, .05, .25)); o.hit = 0; if (o.on && Math.abs(o.vx) + Math.abs(o.vy) < 60) { o.vx *= .82; o.vy *= .82; o.va *= .82; } busy += (Math.abs(o.x - o.px) + Math.abs(o.y - o.py)) / dt; }
    for (let i = bits.length; i--;) { const b = bits[i]; b.vy += 1100 * dt; b.x += b.vx * dt; b.y += b.vy * dt; if ((b.t -= dt) <= 0) bits.splice(i, 1); }
    still = busy / (L.length || 1) < 9 && !bits.length && !held ? still + dt : 0;
  }
  function draw() {
    c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, W, H); c.textAlign = "center"; c.textBaseline = "middle";
    for (const o of L) {
      const t = THING[o.key], im = art[o.key]; c.save(); c.translate(o.x, o.y); c.rotate(o.a);
      if (t && ready(im)) { const h = o.r * t[2], w = h * im.naturalWidth / im.naturalHeight; c.drawImage(im, -w / 2, -h / 2, w, h); }
      else { c.font = `${o.r * 2.1}px "Gato Block", "Arial Black", sans-serif`; const y = o.r * .14; for (let i = Math.round(o.r * .24); i > 0; i--) { c.fillStyle = i > o.r * .12 ? "#1d1e3c" : "#7c1a17"; c.fillText(o.key, i, y + i); } c.fillStyle = o.col; c.fillText(o.key, 0, y); }
      c.restore();
    }
    for (const b of bits) { c.globalAlpha = Math.min(1, b.t * 2.4); c.fillStyle = b.col; c.font = `700 ${b.s}px ui-monospace, Menlo, Consolas, monospace`; c.fillText(b.ch, b.x, b.y); } c.globalAlpha = 1;
  }
  const loop = (now) => { const dt = Math.min(.028, (now - then) / 1000); then = now; if (dt > 0) step(dt); draw(); raf = seen && !document.hidden && still < .6 ? requestAnimationFrame(loop) : 0; };
  function go() { still = 0; if (!raf && seen && W) { then = performance.now(); raf = requestAnimationFrame(loop); } }
  new ResizeObserver(() => { W = cv.clientWidth; H = cv.clientHeight; D = Math.min(2, devicePixelRatio || 1); k = clamp(W / 900, .62, 1.12); cv.width = W * D; cv.height = H * D; for (const o of L) o.x = clamp(o.x, o.r, W - o.r); draw(); go(); }).observe(cv);
  let first = true; new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && first && e.intersectionRatio > .25) { first = false; [..."GATOBYCKMOV"].forEach((l, i) => setTimeout(() => { const s = sound.pop, m = sound.meow; sound.pop = sound.meow = () => {}; drop(l, W * (i < 4 ? .32 + i * .12 : rand(.12, .88)), -60 - i * 20); sound.pop = s; sound.meow = m; }, i * 90)); } go(); }, { threshold: [0, .25, .5] }).observe(cv);

  /* ---------- keyboard, on the screen and on the desk ---------- */
  const press = (key) => { const b = board.querySelector(`[data-key="${key}"]`); if (b) { b.classList.add("down"); setTimeout(() => b.classList.remove("down"), 130); } drop(key); };
  board.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.key) press(b.dataset.key); else ACT[b.dataset.do](); });
  addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const r = cv.getBoundingClientRect(), mid = innerHeight / 2; if (r.top > mid + 120 || r.bottom < mid - 120) return;
    const key = e.key.toUpperCase(); if (/^[A-Z]$/.test(key)) press(key); else if (e.key === " " && document.activeElement === cv) { e.preventDefault(); ACT.shake(); }
  });

  /* ---------- grab, throw, poke ---------- */
  const spot = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; let down = null;
  cv.addEventListener("pointerdown", (e) => { const [x, y] = spot(e); at.x = x; at.y = y; let best = null, bd = 1e9; for (const o of L) { const d = Math.hypot(o.x - x, o.y - y) - o.r; if (d < 14 && d < bd) { bd = d; best = o; } } down = { t: performance.now(), x, y, o: best }; if (best) { held = best; cv.setPointerCapture(e.pointerId); cv.dataset.held = "1"; go(); } });
  cv.addEventListener("pointermove", (e) => { [at.x, at.y] = spot(e); if (held) go(); });
  const up = () => { delete cv.dataset.held; const o = held; held = null; if (!down) return; const poke = performance.now() - down.t < 260 && Math.hypot(at.x - down.x, at.y - down.y) < 8; if (poke && o) { if (o.key === "B") boom(o); else { o.vy -= 620; o.vx += rand(-160, 160); o.va += rand(-6, 6); LIVELY.has(o.key) ? sound.meow(rand(.9, 1.4)) : sound.pop(); } } down = null; go(); };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  window.GatoPile = { L, drop, boom, ACT, get resting() { return still > .5; } };   // handy in the console
})();
