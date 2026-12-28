/* Stuff page: Gato as plain text, with a speech bubble. Everything is worked out here from the small pictures in pictures.js. */
(() => {
  const { sound, clamp, store } = window.Gato, $ = (id) => document.getElementById(id), out = $("text"), say = $("say"), note = $("text-note"), RAMP = " .`:-=+*cs#%@", cache = {};
  const look = (key) => (cache[key] ??= new Promise((ok) => { const im = new Image(); im.onload = () => { const c = Object.assign(document.createElement("canvas"), { width: im.width, height: im.height }).getContext("2d", { willReadFrequently: true }); c.drawImage(im, 0, 0); ok({ w: im.width, h: im.height, d: c.getImageData(0, 0, im.width, im.height).data }); }; im.src = window.GATO_PICS[key]; }));
  const val = (name) => document.querySelector(`input[name="${name}"]:checked`).value;
  function bubble(words, wide) {
    const lines = [""]; for (let w of words.trim().split(/\s+/)) { while (w.length > wide - 6) { lines.push(w.slice(0, wide - 6)); w = w.slice(wide - 6); } const l = lines.length - 1; if ((lines[l] + " " + w).trim().length > wide - 6) lines.push(w); else lines[l] = (lines[l] + " " + w).trim(); }
    const L = lines.filter(Boolean); if (!L.length) return ""; const n = Math.max(...L.map((l) => l.length)), pad = " ".repeat(Math.max(0, Math.floor((wide - n - 4) / 2)));
    return [pad + "." + "-".repeat(n + 2) + ".", ...L.map((l) => pad + "| " + l.padEnd(n) + " |"), pad + "'" + "-".repeat(Math.ceil(n / 2)) + "v" + "-".repeat(n + 1 - Math.ceil(n / 2)) + "'"].join("\n") + "\n";
  }
  if (innerWidth < 700) document.querySelector('input[name="wide"][value="30"]').checked = true;
  let text = "";
  async function make() {
    const key = val("who"), wide = +val("wide"), p = await look(key), rows = Math.round(wide * .47 * .93), cell = p.w / wide, high = p.h * .93 / rows, L = []; if (key !== val("who") || wide !== +val("wide")) return;
    for (let y = 0; y < rows; y++) { let line = ""; for (let x = 0; x < wide; x++) { let s = 0, a = 0, n = 0; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const px = clamp(Math.floor((x + (i + .5) / 3) * cell), 0, p.w - 1), py = clamp(Math.floor((y + (j + .5) / 3) * high), 0, p.h - 1), o = (py * p.w + px) * 4; s += (p.d[o] * .3 + p.d[o + 1] * .56 + p.d[o + 2] * .14) / 255 * p.d[o + 3]; a += p.d[o + 3]; n++; } const lum = a ? s / a : 0; line += a / n < 110 ? " " : RAMP[clamp(Math.round(1 + Math.pow(clamp((lum - .1) / .72, 0, 1), .95) * (RAMP.length - 1)), 1, RAMP.length - 1)]; } L.push(line.trimEnd()); }
    while (L.length && !L[0]) L.shift(); text = bubble(say.value, wide) + L.join("\n").replace(/`/g, "'"); out.textContent = text; out.style.setProperty("--n", wide); note.textContent = text.length + 8 > 2000 ? "Too long for one message. Try the phone size." : "Fits in one Discord message.";
  }
  document.querySelector(".maker").addEventListener("input", (e) => { if (e.target.name) sound.pop(); make(); }); make();
  $("copy-text").addEventListener("click", async () => { try { await navigator.clipboard.writeText("```\n" + text + "\n```"); note.textContent = "Copied. Go and paste him somewhere."; sound.meow(1.2); } catch { const r = document.createRange(); r.selectNodeContents(out); const s = getSelection(); s.removeAllRanges(); s.addRange(r); note.textContent = "Couldn't copy by itself. He's selected, so copy him by hand."; } });
  for (const b of document.querySelectorAll(".sheet-of button")) b.addEventListener("click", () => sound.meow(.8 + Math.random() * .6));
})();
