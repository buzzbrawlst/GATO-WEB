/* Sandbox page: flick through what you can spawn, and tick off what you already did in the browser version. */
(() => {
  const { sound, chars, store } = window.Gato, box = document.getElementById("picks"), line = document.getElementById("pick-line"), pic = document.getElementById("spawn-pic"), img = pic.querySelector("img"), SAY = { barrel: "thud", gun: "shot", rocket: "launch", vape: "puff", crate: "thud", yarn: "whoosh", ball: "pop" };
  let now = "barrel";
  box.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; now = b.dataset.key.split("/")[1]; for (const k of box.children) k.setAttribute("aria-pressed", k === b); line.textContent = b.dataset.line; chars.swap(img, b.dataset.key, `assets/img/${b.dataset.key}.webp`, b.textContent); sound[SAY[now]](); });
  pic.addEventListener("click", () => { sound[now === "barrel" ? "boom" : SAY[now]](); });
  let done = {}; try { done = JSON.parse(store.get("town-done", "{}")) || {}; } catch { /* nothing saved */ }
  let n = 0; for (const li of document.querySelectorAll("#todo li")) if (done[li.dataset.done]) { n++; li.classList.add("done"); li.append(Object.assign(document.createElement("em"), { textContent: "Done" })); }
  if (n) document.getElementById("todo-p").textContent = n === 6 ? "All six done. The town is yours." : `You have done ${n} of 6 on this device.`;
})();
