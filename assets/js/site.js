/* Shared across every page: menu, sound effects, scene parallax, boopable cats. */
window.Gato = (() => {
  const root = document.documentElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (list) => list[(Math.random() * list.length) | 0];
  const store = {
    get(key, fallback) { try { return localStorage.getItem("gato-" + key) ?? fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem("gato-" + key, value); } catch { /* private mode */ } },
  };
  const img = (src) => Object.assign(new Image(), { src: "assets/img/" + src });
  const ready = (im) => im.complete && im.naturalWidth > 0;

  /* ---------- sound: everything is synthesised, so there are no audio files to load ---------- */
  let ctx, out, noiseBuf, touched = false, on = store.get("sound", "on") === "on";
  root.dataset.sound = on ? "on" : "off";
  for (const n of ["pointerdown", "keydown", "click"]) addEventListener(n, () => { touched = true; }, { capture: true, once: true });
  function audio() {
    if (!on || !touched) return null;   // browsers only allow sound after a click or key press
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      out = ctx.createGain(); out.gain.value = .5;
      const comp = ctx.createDynamicsCompressor(); out.connect(comp).connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  function env(vol, attack, length, pan = 0) {
    const g = ctx.createGain(), t = ctx.currentTime;
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + length);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p).connect(out); } else g.connect(out);
    return g;
  }
  function noise(vol, length, f0, f1, type = "lowpass", pan = 0) {
    if (!audio()) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), t = ctx.currentTime;
    s.buffer = noiseBuf; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + length);
    s.connect(f).connect(env(vol, .004, length, pan)); s.start(t, Math.random()); s.stop(t + length);
  }
  function tone(vol, length, f0, f1, type = "sine", pan = 0) {
    if (!audio()) return;
    const o = ctx.createOscillator(), t = ctx.currentTime;
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + length);
    o.connect(env(vol, .005, length, pan)); o.start(t); o.stop(t + length);
  }
  const sound = {
    /* a buzzy oscillator through two moving vowel filters: mee-ow */
    meow(pitch = 1) {
      if (!audio()) return;
      const t = ctx.currentTime, len = rand(.42, .62), o = ctx.createOscillator(), g = env(.5, .05, len);
      const base = 430 * pitch * rand(.94, 1.08);
      o.type = "sawtooth"; o.frequency.setValueAtTime(base * .85, t); o.frequency.linearRampToValueAtTime(base * 1.4, t + len * .35); o.frequency.linearRampToValueAtTime(base * .8, t + len);
      for (const [a, b, c, q] of [[500, 1000, 480, 7], [2100, 1500, 800, 9]]) {
        const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.Q.value = q;
        f.frequency.setValueAtTime(a, t); f.frequency.linearRampToValueAtTime(b, t + len * .45); f.frequency.linearRampToValueAtTime(c, t + len);
        o.connect(f).connect(g);
      }
      o.start(t); o.stop(t + len);
    },
    purr() { for (let i = 0; i < 5; i++) setTimeout(() => noise(.35, .09, 320, 120), i * 62); },
    hiss() { noise(.35, .5, 5200, 3000, "highpass"); },
    pop() { tone(.35, .09, 340, 760, "square"); },
    thud(v = .4) { tone(v, .14, 130, 46); },
    grab() { noise(.22, .06, 1800, 500); tone(.18, .06, 220, 140, "triangle"); },
    whoosh() { noise(.25, .3, 500, 1800, "bandpass"); },
    shot() { noise(.45, .13, 5000, 400); tone(.3, .1, 210, 60, "square"); },
    launch() { noise(.5, .6, 900, 2600, "bandpass"); tone(.35, .25, 160, 50); },
    boom() { noise(.95, 1, 1500, 45); tone(.9, .5, 110, 28); },
    puff() { noise(.18, .8, 900, 2400, "bandpass"); },
    beat(v = .5) { tone(v, .12, 74, 42); setTimeout(() => tone(v * .7, .12, 64, 38), 170); },
    breathe(v, pan) { noise(v, 1.1, 300, 750, "bandpass", pan); },
    flicker() { noise(.16, .05, 7000, 3000, "highpass"); tone(.05, .05, 2100, 1700, "square"); },
    scream() { for (const f of [310, 466, 622, 880]) tone(.35, 1.2, f * 1.6, f * .6, "sawtooth"); noise(.9, 1.1, 6000, 500); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(.25, .22, f, f, "square"), i * 110)); },
  };

  /* ---------- top bar ---------- */
  const menuBtn = document.querySelector(".menu-btn"), soundBtn = document.querySelector(".sound-btn");
  menuBtn?.addEventListener("click", () => {
    const open = root.classList.toggle("menu-open");
    menuBtn.setAttribute("aria-expanded", open); menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && root.classList.contains("menu-open")) { menuBtn.click(); menuBtn.focus(); } });
  soundBtn?.setAttribute("aria-pressed", on);
  soundBtn?.addEventListener("click", () => {
    on = !on; root.dataset.sound = on ? "on" : "off"; soundBtn.setAttribute("aria-pressed", on); store.set("sound", on ? "on" : "off");
    if (on) sound.meow(); else if (ctx) ctx.suspend();
  });

  /* ---------- SideQuest: a sign until assets/js/settings.js has a link, then a button ---------- */
  const site = window.GATO_SITE || {}, sq = /^https:\/\//.test(site.sidequest || "") ? site.sidequest : "";
  if (sq) for (const sign of document.querySelectorAll("[data-sidequest]")) {
    const a = Object.assign(document.createElement("a"), { className: "btn " + sign.dataset.sidequest, href: sq, textContent: "Get it on SideQuest" }); sign.replaceWith(a);
  }

  /* ---------- scenes: sprites drift with the pointer by their depth (--d) ---------- */
  if (!calm) for (const scene of document.querySelectorAll(".scene[data-parallax]")) {
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
    const step = () => {
      x = lerp(x, tx, .09); y = lerp(y, ty, .09);
      scene.style.setProperty("--mx", x.toFixed(3)); scene.style.setProperty("--my", y.toFixed(3));
      raf = Math.abs(tx - x) + Math.abs(ty - y) > .004 ? requestAnimationFrame(step) : 0;
    };
    const go = () => { if (!raf) raf = requestAnimationFrame(step); };
    scene.addEventListener("pointermove", (e) => {
      const r = scene.getBoundingClientRect();
      tx = -((e.clientX - r.left) / r.width * 2 - 1); ty = -((e.clientY - r.top) / r.height * 2 - 1); go();
    });
    scene.addEventListener("pointerleave", () => { tx = ty = 0; go(); });
  }
  for (const cat of document.querySelectorAll("button.spr")) cat.addEventListener("click", () => {
    cat.classList.remove("hop"); void cat.offsetWidth; cat.classList.add("hop"); sound.meow(+cat.dataset.pitch || 1);
  });

  /* ---------- canvas helper: sizes for the screen, pauses when out of view ---------- */
  function stage(canvas, { resize, frame }) {
    const c = canvas.getContext("2d"), view = { w: 0, h: 0, c };
    let last = 0, raf = 0, seen = false;
    const loop = (now) => {
      raf = 0; if (!seen || document.hidden) return;
      const dt = Math.min(.034, (now - last) / 1000 || .016); last = now; frame(dt, now / 1000, view); raf = requestAnimationFrame(loop);
    };
    const kick = () => { if (!raf && seen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } };
    const sizer = new ResizeObserver(() => {
      const dpr = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
      canvas.width = w * dpr; canvas.height = h * dpr; view.w = w; view.h = h; view.dpr = dpr; resize?.(view); frame(0, performance.now() / 1000, view);
    });
    sizer.observe(canvas);
    const watcher = new IntersectionObserver(([e]) => { seen = e.isIntersecting; kick(); }); watcher.observe(canvas);
    document.addEventListener("visibilitychange", kick);
    return view;
  }

  return { calm, clamp, lerp, rand, pick, store, img, ready, sound, stage };
})();
