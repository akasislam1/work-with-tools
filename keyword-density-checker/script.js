"use strict";
(function () {
  const { $, el } = PK, { num } = TK, box = $("text"), size = PK.seg($("group"), top);
  const STOP = new Set(("a an the and or but if then else of to in on at by for from with as is are was were be been being am do does did have has had it its this that these those i you he she we they me him her us them my your his our their not no so than too very can will would should could just about into over after before up down out more most some such only own same there here what which who when where why how all any both each few other " +
    "এবং ও আর কিন্তু বা যে সে এই ওই সেই তা এ যা কি না নয় করে করা হয় হয়ে ছিল আছে জন্য থেকে সঙ্গে সাথে মধ্যে উপর পর আমি আমার আমাদের তুমি তোমার আপনি আপনার তিনি তার তারা তাদের একটি এক কোনো কিছু সব তবে যদি তাহলে হবে হলো হচ্ছে করতে দিয়ে নিয়ে").normalize("NFC").split(" "));
  const clean = (t) => TK.words(t).map((w) => TK.bare(w).normalize("NFC").toLowerCase()).filter(Boolean);
  let words = [], page = null;

  /* Pasted page code: only the text that readers see is counted */
  function open(t) {
    if (!/<(?:!doctype|html|head|body|p|div|h[1-6]|article|section)\b[^>]*>/i.test(t)) return { text: t };
    const d = new DOMParser().parseFromString(t, "text/html"), get = (s) => Array.from(d.querySelectorAll(s), (n) => n.textContent).join(" \n "), meta = d.querySelector('meta[name="description" i]');
    const p = { title: d.querySelector("title") ? d.title : null, desc: meta ? meta.getAttribute("content") || "" : null, h1: get("h1"), h2: get("h2,h3"), alt: Array.from(d.images, (i) => i.alt).join(" \n ") };
    d.querySelectorAll("script,style,noscript,template,svg,head").forEach((n) => n.remove());
    d.querySelectorAll("p,div,li,td,th,h1,h2,h3,h4,h5,h6,br,section,article,header,footer,nav,a,button,option,dt,dd").forEach((n) => n.after(" ")); p.text = d.body ? d.body.textContent : ""; p.html = true; return p;
  }
  /* How often the words of a keyword stand next to each other */
  const times = (list, key) => { let n = 0; for (let i = 0; i + key.length <= list.length; i++) if (key.every((k, j) => list[i + j] === k)) { n++; i += key.length - 1; } return n; };
  const pct = (n) => (words.length ? n / words.length * 100 : 0).toFixed(2) + "%";

  function run() {
    page = open(box.value); words = clean(page.text);
    $("info").textContent = words.length ? num(words.length) + " words, " + num(new Set(words).size) + " different." + (page.html ? " This is page code, so only its visible text is counted." : "") : ""; mine(); top();
  }
  function mine() {
    const keys = [...new Map($("keys").value.split(/[,\n;،]+/).map((k) => [clean(k).join(" "), k.trim()]).filter((k) => k[0])).entries()].slice(0, 20), body = $("mine").tBodies[0], w = $("where"); body.textContent = ""; w.textContent = ""; $("mine").hidden = !keys.length || !words.length; if ($("mine").hidden) return;
    keys.forEach(([k, name]) => { const n = times(words, k.split(" ")); body.append(el("tr", {}, el("td", { textContent: name }), el("td", { textContent: num(n) }), el("td", { textContent: pct(n) }))); });
    const key = keys[0][0].split(" "), has = (t) => times(clean(t), key) > 0, rows = [["First 100 words", times(words.slice(0, 100), key) > 0]];
    if (page.html) { if (page.title !== null) rows.unshift(["Page title", has(page.title)]); if (page.desc !== null) rows.push(["Description", has(page.desc)]); if (page.h1) rows.push(["Main heading (H1)", has(page.h1)]); if (page.h2) rows.push(["Smaller headings", has(page.h2)]); if (page.alt.trim()) rows.push(["Picture descriptions", has(page.alt)]); }
    const tb = el("tbody"); rows.forEach(([n, ok]) => tb.append(el("tr", {}, el("td", { textContent: n }), el("td", { className: ok ? "kd-ok" : "kd-no", textContent: ok ? "Yes" : "No" })))); w.append(el("p", { className: "pk-lbl", textContent: "Where “" + keys[0][1] + "” is used", style: "margin:0 0 6px" }), el("table", { className: "kd" }, tb));
  }
  function phrases(k) {
    const skip = $("skip").checked, m = new Map();
    for (let i = 0; i + k <= words.length; i++) { const a = words[i], z = words[i + k - 1]; if (skip && (STOP.has(a) || STOP.has(z) || (k === 1 && /^\p{N}+$/u.test(a)))) continue; const s = words.slice(i, i + k).join(" "); m.set(s, (m.get(s) || 0) + 1); }
    return Array.from(m).filter((x) => k === 1 || x[1] > 1).sort((a, b) => b[1] - a[1]);
  }
  function top() {
    const all = phrases(+size.get()), body = $("top"); body.textContent = ""; body.parentNode.hidden = !all.length; $("csv").disabled = !words.length;
    all.slice(0, 20).forEach(([s, n]) => body.append(el("tr", {}, el("td", { textContent: s }), el("td", { textContent: num(n) }), el("td", { textContent: pct(n) }))));
    $("none").textContent = !words.length ? "The words you use most show up here." : !all.length ? "No phrase of this length is used more than once." : all.length > 20 ? "The first 20 of " + num(all.length) + "." : "";
  }
  /* A sign such as = at the start would run as a formula in Excel */
  const cell = (s) => '"' + String(s).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"';
  $("csv").onclick = () => TK.save(["Words in phrase,Phrase,Times,Density"].concat([1, 2, 3, 4].flatMap((k) => phrases(k).map(([s, n]) => [k, cell(s), n, pct(n)].join(",")))).join("\n"), "keyword-density.csv");
  TK.wire(); box.addEventListener("input", PK.debounce(run, 120)); $("keys").addEventListener("input", PK.debounce(mine, 120)); $("skip").addEventListener("change", top); run();
})();
