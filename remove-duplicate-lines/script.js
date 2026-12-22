"use strict";
(function () {
  const { $ } = PK, { num } = TK, view = PK.seg($("view"), show); let mix = 0;
  const SEP = { line: [/\n/, "\n"], comma: [/[,،]|\n/, ", "], semi: [/;|\n/, "; "], space: [/\s+/, " "] };
  function show() {
    const sep = SEP[$("sep").value], fold = $("case").checked, trim = $("trim").checked, blank = $("blank").checked, src = $("text").value.replace(/\r\n?/g, "\n"), all = src === "" ? [] : src.split(sep[0]).map((l) => trim || $("sep").value !== "line" ? l.trim() : l), m = new Map();
    const key = (l) => { let k = l.normalize("NFC").replace(/[\u200b\ufeff]/g, ""); if (trim) k = k.replace(/\s+/g, " ").trim(); return fold ? k.toLowerCase() : k; };
    let empty = 0; const rest = []; // empty lines are not duplicates of each other: they are kept or removed as a group
    all.forEach((l, i) => { if (!l.trim()) { empty++; if (!blank && $("sep").value === "line") rest.push({ l: "", i, n: 1, gap: true }); return; } const k = key(l), h = m.get(k); if (h) { h.n++; if ($("keep").value === "last") { h.l = l; h.i = i; } } else { const x = { l, i, n: 1 }; m.set(k, x); rest.push(x); } });
    const v = view.get(), items = Array.from(m.values()), dup = items.filter((x) => x.n > 1); let out = v === "dup" ? dup : v === "once" ? items.filter((x) => x.n === 1) : rest; if (v === "all" && $("keep").value === "last") out = out.slice().sort((a, b) => a.i - b.i); else out = out.slice();
    const how = $("sort").value, c = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }), len = (x) => Array.from(x.l).length; if (how !== "no") out = out.filter((x) => !x.gap);
    if (how === "az") out.sort((a, b) => c.compare(a.l, b.l)); if (how === "za") out.sort((a, b) => c.compare(b.l, a.l)); if (how === "short") out.sort((a, b) => len(a) - len(b)); if (how === "long") out.sort((a, b) => len(b) - len(a)); if (how === "most") out.sort((a, b) => b.n - a.n);
    if (how === "mix") { let s = mix + 1; const r = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } }
    $("out").value = out.map((x) => $("num").checked && !x.gap ? x.n + "\t" + x.l : x.l).join($("num").checked ? "\n" : sep[1]);
    const lines = all.length - empty; $("total").textContent = num(lines); $("gone").textContent = num(lines - items.length); $("left").textContent = num(items.length); $("many").textContent = num(dup.length); $("again").hidden = how !== "mix";
  }
  TK.wire({ name: "list.txt" }); $("text").addEventListener("input", PK.debounce(show, 80)); ["sep", "keep", "sort", "case", "trim", "blank", "num"].forEach((i) => $(i).addEventListener("change", show)); $("again").addEventListener("click", () => { mix = Math.floor(Math.random() * 1e6); show(); }); $("use").addEventListener("click", () => { $("text").value = $("out").value; show(); }); show();
})();
