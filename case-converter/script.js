"use strict";
(function () {
  const { $ } = PK, SMALL = new Set("a an and as at but by for from if in into nor of off on onto or over per so the to up via vs with yet".split(" "));
  const mode = PK.seg($("mode"), show), up = (w) => w.charAt(0).toUpperCase() + w.slice(1), WORD = /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’][\p{L}\p{M}]+)*/gu;
  /* Words such as NASA and iPhone stay as they are, unless the whole text is in capitals */
  function keeper(t) { const l = (t.match(/\p{Ll}/gu) || []).length, u = (t.match(/\p{Lu}/gu) || []).length; if (!$("keep").checked || u > l) return () => false; return (w) => (/^[\p{Lu}\p{N}]{2,}$/u.test(w) && /\p{Lu}/u.test(w)) || /\p{Ll}\p{Lu}/u.test(w); }

  function sentence(t) {
    const keep = keeper(t); let start = true;
    return t.replace(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’][\p{L}\p{M}]+)*|[.!?…।]+["'”’)\]]*(?=\s|$)|\n/gu, (w, at) => {
      if (!/[\p{L}\p{N}]/u.test(w)) { if (w !== "." || !/(?:^|\s)(?:mr|mrs|ms|dr|prof|vs|e\.g|i\.e|st)$/i.test(t.slice(Math.max(0, at - 6), at))) start = true; return w; }
      const first = start; start = false; if (keep(w)) return w; const l = w.toLowerCase(); return first || /^i(['’]|$)/.test(l) ? up(l) : l;
    });
  }
  function title(t) {
    return t.split("\n").map((line) => {
      const keep = keeper(t), all = Array.from(line.matchAll(WORD)), last = all.length - 1; let i = -1;
      return line.replace(WORD, (w, at) => { i++; if (keep(w)) return w; const l = w.toLowerCase(), after = /[:?!–—]\s*["'“‘(]?$/.test(line.slice(0, at)); return SMALL.has(l) && i && i !== last && !after ? l : up(l); });
    }).join("\n");
  }
  /* camelCase and snake_case work on one line at a time. "userName", "user-name" and "user name" all count as two words. */
  const parts = (l) => l.normalize("NFC").replace(/(\p{Ll}|\p{N})(\p{Lu})/gu, "$1 $2").replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, "$1 $2").replace(/['’]/g, "").split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean).map((w) => w.toLowerCase());
  const code = (f) => (t) => t.split("\n").map((l) => { const p = parts(l); return p.length ? /^\s*/.exec(l)[0] + f(p) : l.trim(); }).join("\n");
  const swap = (c) => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase();
  const MODES = {
    sentence, title, lower: (t) => t.toLowerCase(), upper: (t) => t.toUpperCase(), each: (t) => { const k = keeper(t); return t.replace(WORD, (w) => k(w) ? w : up(w.toLowerCase())); },
    swap: (t) => Array.from(t, swap).join(""), alt: (t) => { let i = 0; return Array.from(t, (c) => /\p{L}/u.test(c) ? i++ % 2 ? c.toUpperCase() : c.toLowerCase() : c).join(""); },
    camel: code((p) => p[0] + p.slice(1).map(up).join("")), pascal: code((p) => p.map(up).join("")), snake: code((p) => p.join("_")), kebab: code((p) => p.join("-")), constant: code((p) => p.join("_").toUpperCase())
  };
  function show() {
    let t = $("text").value.replace(/\r\n?/g, "\n"); const m = mode.get(); $("keep").disabled = !["sentence", "title", "each"].includes(m); $("keep").parentNode.style.opacity = $("keep").disabled ? 0.5 : 1;
    if ($("tidy").checked) t = t.replace(/[ \t\u00a0]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").replace(/ +([,.;:!?।])/g, "$1").trim();
    $("out").value = MODES[m](t); $("info").textContent = t ? TK.num(TK.words(t).length) + " words, " + TK.num(Array.from(t).length) + " characters" : "";
  }
  TK.wire({ name: "converted.txt" }); ["text", "keep", "tidy"].forEach((i) => $(i).addEventListener("input", show)); $("use").addEventListener("click", () => { $("text").value = $("out").value; show(); }); show();
})();
