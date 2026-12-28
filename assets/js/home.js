/* Home: your saved runs on the game cards, the face that reacts, and cats to boop. */
(() => {
  const { sound, clamp, lerp, calm, store, chars } = window.Gato, $ = (id) => document.getElementById(id), saved = (k) => { try { return JSON.parse(store.get(k, "null")); } catch { return null; } };

  // what you did in the browser games, read from this device
  const climb = saved("climb-best"), town = saved("town-done"), top = climb && Math.max(climb.real || 0, climb.easy || 0), ticks = town && Object.values(town).filter(Boolean).length;
  if (top) { $("my-climb").textContent = top >= 250 ? "You made it to the moon" : `Your best: ${top} m`; $("my-climb").hidden = false; }
  if (ticks) { $("my-town").textContent = `You did ${ticks} of 6 things to try`; $("my-town").hidden = false; }

  /* ---------- the face ---------- */
  const btn = $("face"), img = btn.querySelector("img"), mood = $("mood"), keys = [...document.querySelectorAll(".treats button")];
  let now = "calm", back = 0, bored = 0, rub = 0, lastX = 0, lastDir = 0, lastPurr = 0; const a = { x: 0, y: 0, tx: 0, ty: 0, raf: 0 };
  function show(name, line, hold = 2600) {
    if (name !== now) { now = name; chars.swap(img, "moods/" + name, `assets/img/moods/${name}.webp`, ""); }
    for (const k of keys) k.setAttribute("aria-pressed", k.dataset.face === name); if (line) mood.textContent = line;
    clearTimeout(back); clearTimeout(bored);
    if (hold) back = setTimeout(() => show("calm", "Gato is waiting.", 0), hold); else bored = setTimeout(() => show("sad", "Gato noticed you stopped petting.", 0), 14000);
  }
  const tick = () => { a.x = lerp(a.x, a.tx, .12); a.y = lerp(a.y, a.ty, .12); btn.style.setProperty("--rx", a.x.toFixed(2)); btn.style.setProperty("--ry", a.y.toFixed(2)); a.raf = Math.abs(a.tx - a.x) + Math.abs(a.ty - a.y) > .02 ? requestAnimationFrame(tick) : 0; };
  if (!calm) addEventListener("pointermove", (e) => { const r = btn.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return; a.tx = clamp((e.clientX - r.left - r.width / 2) / innerWidth * 34, -16, 16); a.ty = clamp(-(e.clientY - r.top - r.height / 2) / innerHeight * 16, -8, 8); if (!a.raf) a.raf = requestAnimationFrame(tick); }, { passive: true });
  btn.addEventListener("pointermove", (e) => {      // rubbing: count direction changes
    const dx = e.clientX - lastX, dir = Math.sign(dx); lastX = e.clientX; if (Math.abs(dx) > 120) return;
    rub = Math.max(0, rub - .02) + Math.abs(dx) / 260 + (dir && dir !== lastDir ? .25 : 0); if (dir) lastDir = dir;
    if (rub > 2.4) { show("happy", "Gato approves.", 2200); rub = 1.8; if (performance.now() - lastPurr > 420) { lastPurr = performance.now(); sound.purr(); } }
  });
  btn.addEventListener("click", (e) => {
    const r = btn.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    if (e.detail && Math.hypot(x - .5, y - .58) < .06) { show("angry", "Not the nose.", 2600); sound.hiss(); } else { show("happy", "Gato approves.", 2400); sound.meow(); }
  });
  for (const k of keys) k.addEventListener("click", () => { show(k.dataset.face, k.dataset.line, 6000); sound.meow({ sad: .75, shocked: 1.5, smug: .85, sleepy: .6, angry: .9 }[k.dataset.face] || 1); });
  show("calm", "", 0);

  for (const c of document.querySelectorAll(".cat")) c.addEventListener("click", () => { sound.meow(+c.dataset.pitch || 1); if (!calm) c.firstElementChild.animate([{ transform: "none" }, { transform: "translateY(-22%) rotate(-7deg)", easing: "cubic-bezier(.5, 0, .8, .4)" }, { transform: "scale(1.06, .92)" }, { transform: "none" }], { duration: 620, easing: "cubic-bezier(.2, .7, .4, 1)" }); });
})();
