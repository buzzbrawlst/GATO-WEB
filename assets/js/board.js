/* Horror page: the notice board is dark until your light is on it. On phones the light follows your finger, or wanders by itself. */
(() => {
  const { calm, lerp } = window.Gato, b = document.getElementById("board"); if (calm) return; b.dataset.dark = "1";
  let x = .5, y = .5, tx = .5, ty = .5, on = false, seen = false, raf = 0;
  const loop = (t) => { if (!on) { tx = .5 + Math.sin(t / 2100) * .34; ty = .58 + Math.sin(t / 1500 + 1) * .22; } x = lerp(x, tx, .1); y = lerp(y, ty, .1); b.style.setProperty("--x", (x * 100).toFixed(2) + "%"); b.style.setProperty("--y", (y * 100).toFixed(2) + "%"); raf = seen ? requestAnimationFrame(loop) : 0; };
  b.addEventListener("pointermove", (e) => { const r = b.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width; ty = (e.clientY - r.top) / r.height; on = true; }, { passive: true }); for (const n of ["pointerleave", "pointercancel"]) b.addEventListener(n, () => { on = false; });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !raf) raf = requestAnimationFrame(loop); }).observe(b);
})();
