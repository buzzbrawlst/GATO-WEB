/* Maps: sideways tour with weather, plus the gallery lightbox. */
(() => {
  const { rand, stage, calm } = window.Gato;
  const track = document.getElementById("track"), maps = [...track.querySelectorAll(".map")], tabs = [...document.querySelectorAll("#tabs a")], prev = document.getElementById("prev"), next = document.getElementById("next");
  let now = 0;
  const go = (i, smooth = true) => track.scrollTo({ left: maps[Math.max(0, Math.min(maps.length - 1, i))].offsetLeft - track.offsetLeft, behavior: smooth && !calm ? "smooth" : "instant" });
  function mark(i) { now = i; tabs.forEach((t, k) => (k === i ? t.setAttribute("aria-current", "true") : t.removeAttribute("aria-current"))); prev.disabled = i === 0; next.disabled = i === maps.length - 1; }
  track.addEventListener("scroll", () => { const i = Math.round(track.scrollLeft / track.clientWidth); if (i !== now) mark(i); }, { passive: true });
  tabs.forEach((t, i) => t.addEventListener("click", (e) => { e.preventDefault(); go(i); history.replaceState(null, "", "#" + t.dataset.map); }));
  prev.addEventListener("click", () => go(now - 1)); next.addEventListener("click", () => go(now + 1));
  track.addEventListener("keydown", (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); go(now + d); } });
  // keyboard focus on a cat in the next panel brings that panel into view
  track.addEventListener("focusin", (e) => { const i = maps.findIndex((m) => m.contains(e.target)); if (i >= 0 && i !== now) go(i, false); });
  function fromHash() { const i = maps.findIndex((m) => "#" + m.id === location.hash); if (i >= 0) { go(i, false); mark(i); scrollTo(0, 0); } }
  mark(0); fromHash(); addEventListener("hashchange", fromHash); addEventListener("load", fromHash); new ResizeObserver(() => go(now, false)).observe(track);

  /* ---------- weather ---------- */
  const many = (n, make) => Array.from({ length: n }, make);
  const FX = {
    lobby() {   // dust in the window light
      const p = many(46, () => ({ x: Math.random(), y: Math.random(), s: rand(2, 5), v: rand(.006, .02), o: rand(0, 6) }));
      return (c, w, h, dt, t) => { c.fillStyle = "#fff8dc"; for (const d of p) { d.y -= d.v * dt; if (d.y < 0) d.y = 1; c.globalAlpha = .2 + .3 * Math.sin(t + d.o) ** 2; c.fillRect((d.x + Math.sin(t * .3 + d.o) * .02) * w, d.y * h, d.s, d.s); } c.globalAlpha = 1; };
    },
    field() {   // blades of grass on the wind
      const p = many(30, () => ({ x: Math.random(), y: rand(.3, 1), v: rand(.09, .24), o: rand(0, 6), s: rand(5, 11) }));
      return (c, w, h, dt, t) => { for (const d of p) { d.x += d.v * dt; if (d.x > 1.05) { d.x = -.05; d.y = rand(.3, 1); } c.save(); c.translate(d.x * w, (d.y + Math.sin(t * 2 + d.o) * .02) * h); c.rotate(t * 2 * d.v * 9 + d.o); c.fillStyle = d.o > 3 ? "#8fb81d" : "#b9dc45"; c.fillRect(-d.s, -1.5, d.s * 2, 3); c.restore(); } };
    },
    town() {    // rain, splashes and a slow roll of lightning
      const p = many(170, () => ({ x: Math.random(), y: Math.random(), z: rand(.5, 1.25) })), hits = []; let bolt = 4;
      return (c, w, h, dt) => {
        c.fillStyle = "#cfd8f28c"; for (const d of p) { d.y += d.z * 1.7 * dt; if (d.y > .68 + d.z * .3) { hits.push({ x: d.x * w, y: d.y * h, t: .18 }); d.y = rand(-.2, 0); d.x = Math.random(); } c.fillRect(d.x * w, d.y * h, d.z * 2, 30 * d.z); }
        for (let i = hits.length; i--;) { const s = hits[i], k = 1 - s.t / .18; c.fillRect(s.x - 8 * k, s.y - 6 * k, 3, 3); c.fillRect(s.x + 8 * k, s.y - 6 * k, 3, 3); if ((s.t -= dt) <= 0) hits.splice(i, 1); }
        if (!calm) { bolt -= dt; if (bolt < 0) { c.fillStyle = `rgba(214,222,255,${Math.max(0, .3 + bolt * .55)})`; c.fillRect(0, 0, w, h); if (bolt < -.55) bolt = rand(6, 13); } }
      };
    },
    school() {  // failing lights
      let next = 2, off = 0, d = .28;
      return (c, w, h, dt) => {
        if (!calm) { next -= dt; if (next < 0) { off = rand(.05, .2); next = Math.random() < .45 ? .22 : rand(2, 5); } off -= dt; } const want = off > 0 ? .72 : .28; d += (want - d) * Math.min(1, dt * 26);
        const g = c.createRadialGradient(w * .5, h * .45, h * .1, w * .5, h * .45, Math.max(w, h) * .75); g.addColorStop(0, `rgba(4,5,16,${d * .55})`); g.addColorStop(1, `rgba(4,5,16,${Math.min(.95, d + .5)})`); c.fillStyle = g; c.fillRect(0, 0, w, h);
      };
    },
  };
  for (const m of maps) {
    const paint = FX[m.dataset.fx]();
    stage(m.querySelector(".fx"), { frame(dt, t, v) { v.c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); v.c.clearRect(0, 0, v.w, v.h); paint(v.c, v.w, v.h, calm ? 0 : dt, calm ? 1 : t); } });
  }

  /* ---------- the fall: the height counts down as you scroll past the zones ---------- */
  const tower = document.getElementById("tower"), alt = document.getElementById("alt"), rows = [...tower.querySelectorAll("li")];
  const fall = () => { const y = innerHeight * .55, at = rows.map((r) => { const b = r.getBoundingClientRect(); return b.top + b.height / 2; }); let m = 250, from = tower.getBoundingClientRect().top, was = 250; for (let i = 0; i < rows.length; i++) { const to = +rows[i].dataset.m; if (y >= at[i]) m = to; else { if (y > from) m = was + (to - was) * (y - from) / (at[i] - from); break; } from = at[i]; was = to; } alt.textContent = Math.round(m); };
  addEventListener("scroll", fall, { passive: true }); fall();

  /* ---------- gallery ---------- */
  const box = document.getElementById("box"), big = box.querySelector("img");
  document.getElementById("shots").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; big.src = b.dataset.full; big.alt = b.querySelector("img").alt; box.showModal(); });
  box.addEventListener("click", (e) => { if (e.target === box || e.target === big) box.close(); });
})();
