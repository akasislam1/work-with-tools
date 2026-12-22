"use strict";
(function () {
  const { $, el } = PK, { num } = TK, box = $("text"), size = PK.seg($("group"), top);
  const STOP = new Set(("a an the and or but if then else of to in on at by for from with as is are was were be been being am do does did have has had it its this that these those i you he she we they me him her us them my your his our their not no so than too very can will would should could just about into over after before up down out more most some such only own same there here what which who when where why how all any both each few other " +
    "এবং ও আর কিন্তু বা যে সে এই ওই সেই তা এ যা কি না নয় করে করা হয় হয়ে ছিল আছে জন্য থেকে সঙ্গে সাথে মধ্যে উপর পর আমি আমার আমাদের তুমি তোমার আপনি আপনার তিনি তার তারা তাদের একটি এক কোনো কিছু সব তবে যদি তাহলে হবে হলো হচ্ছে করতে দিয়ে নিয়ে").normalize("NFC").split(" "));
  const LIMITS = [["X (Twitter) post", 280, tweet], ["Google title", 60], ["Google description", 155], ["YouTube title", 100], ["Instagram caption", 2200], ["LinkedIn post", 3000]];

  /* X counts every link as 23, and signs such as emoji and Chinese as 2 */
  function tweet(t) { let n = 0; t = t.normalize("NFC").replace(/https?:\/\/\S+/gi, () => { n += 23; return ""; }); for (const g of shapes(t)) if (/\p{Extended_Pictographic}/u.test(g)) n += 2; else for (const c of g) { const k = c.codePointAt(0); n += k <= 4351 || (k >= 8192 && k <= 8205) || (k >= 8208 && k <= 8223) || (k >= 8242 && k <= 8247) ? 1 : 2; } return n; }
  const seg = window.Intl && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
  function shapes(t) { return seg ? Array.from(seg.segment(t), (s) => s.segment) : Array.from(t); }

  /* One SMS holds 160 plain signs, or 70 when Bangla, emoji or other special signs are used */
  const GSM = new Set("@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"), EXTRA = new Set("^{}\\[~]|€\f");
  function sms(t) { let n = 0, plain = true; for (const c of t) if (GSM.has(c)) n++; else if (EXTRA.has(c)) n += 2; else { plain = false; break; } if (!plain) n = t.length; const one = plain ? 160 : 70, many = plain ? 153 : 67, parts = n ? (n <= one ? 1 : Math.ceil(n / many)) : 0; return { n, parts, left: parts > 1 ? parts * many - n : one - n, plain }; }
  const span = (words, speed) => { const s = Math.round(words / speed * 60); return s < 60 ? s + " s" : s < 3600 ? Math.floor(s / 60) + " min" + (s % 60 >= 1 && s < 600 ? " " + s % 60 + " s" : "") : Math.floor(s / 3600) + " h " + Math.round(s % 3600 / 60) + " min"; };

  let list = [];
  function count() {
    const t = box.value, chars = Array.from(t).length; list = TK.words(t); const sen = TK.sentences(t), n = list.length, set = (i, v) => { $(i).textContent = v; };
    set("words", num(n)); set("chars", num(chars)); set("nospace", num(Array.from(t.replace(/\s/g, "")).length)); set("sent", num(sen.length)); set("para", num(t.split(/\n\s*\n|\n/).filter((p) => p.trim()).length)); set("lines", num(t ? TK.lines(t).length : 0)); set("read", span(n, 230)); set("speak", span(n, 140));
    const seen = shapes(t).length; $("more").textContent = n ? "Average: " + (Math.round(n / Math.max(1, sen.length) * 10) / 10) + " words in a sentence. Longest word: " + list.map(TK.bare).reduce((a, w) => Array.from(w).length > Array.from(a).length ? w : a, "").slice(0, 60) + "." + (seen !== chars ? " Letters as you see them: " + num(seen) + ", because some letters are made of several characters." : "") : "";
    LIMITS.forEach((l, i) => { const v = l[2] ? l[2](t) : chars, r = $("limits").children[i]; r.querySelector(".pk-val").textContent = num(v) + " / " + num(l[1]); r.querySelector("i").style.width = Math.min(100, v / l[1] * 100) + "%"; r.classList.toggle("over", v > l[1]); });
    const s = sms(t); $("sms").textContent = s.parts ? s.parts + " SMS. " + s.left + " characters left in this one. " + (s.plain ? "Plain text: 160 fit in one SMS." : "With Bangla, emoji or special signs, only 70 fit in one SMS.") : "Write something to see how many SMS it takes."; top();
  }
  function top() {
    const k = +size.get(), skip = $("skip").checked, w = list.map((x) => TK.bare(x).normalize("NFC").toLowerCase()), m = new Map();
    for (let i = 0; i + k <= w.length; i++) { const p = w.slice(i, i + k); if (skip && (k === 1 ? STOP.has(p[0]) || /^\p{N}+$/u.test(p[0]) : STOP.has(p[0]) || STOP.has(p[k - 1]))) continue; const s = p.join(" "); m.set(s, (m.get(s) || 0) + 1); }
    const all = Array.from(m).filter((x) => k === 1 || x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 15), body = $("top"); body.textContent = ""; $("none").hidden = all.length > 0; $("none").textContent = w.length ? "No group of words is used more than once." : "The words you use most show up here.";
    all.forEach(([s, c]) => body.append(el("li", {}, el("span", { textContent: s }), el("b", { textContent: c + " × " }), el("span", { className: "pk-val", textContent: (c * k / w.length * 100).toFixed(1) + "%" }))));
  }
  LIMITS.forEach((l) => $("limits").append(el("li", {}, el("div", { className: "pk-row sp" }, el("span", { textContent: l[0] }), el("span", { className: "pk-val" })), el("div", { className: "pk-bar" }, el("i")))));
  TK.wire(); box.addEventListener("input", PK.debounce(count, 60)); $("skip").addEventListener("change", top); count();
})();
