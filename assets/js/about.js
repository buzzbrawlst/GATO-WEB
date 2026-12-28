/* About: copy the invite link, and list the news from settings.js */
(() => {
  const b = document.getElementById("copy");
  b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = "Copied"; window.Gato.sound.meow(1.2); }
    catch { b.textContent = "Couldn't copy"; }
    setTimeout(() => { b.textContent = "Copy link"; }, 2200);
  });
  const news = window.GATO_SITE?.news || [], list = document.getElementById("news-list"), add = (tag, text, to, more) => { const el = Object.assign(document.createElement(tag), { textContent: text }, more); to.append(el); return el; };
  for (const n of news) {
    const li = add("li", "", list), day = new Date(n.date + "T12:00:00");
    if (!isNaN(day)) add("time", day.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }), li, { dateTime: n.date });
    add("h3", n.title || "", li); add("p", n.text || "", li); if (/^https:\/\//.test(n.link || "")) add("a", "Read more", li, { href: n.link });
  }
  document.getElementById("news").hidden = !news.length;
})();
