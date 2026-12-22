/* Shared helpers for the calculators. Loaded after text-kit.js. */
window.CA = (function () {
  "use strict";
  const { $, el } = PK;
  const digits = (s) => s.replace(/[০-৯]/g, (c) => c.charCodeAt(0) - 0x9e6);

  /* "1,00,000", "৳ 250" and "১৫%" are all numbers. "12,5" could be 12.5 or 125, so it is refused instead of guessed. NaN means it is not a number. */
  function parse(s) {
    const t = digits(s).replace(/[\s৳$€£₹%]/g, "").replace(/^−/, "-");
    if (t.includes(",") && !/^[-+]?\d{1,3}(,\d{2,3})*,\d{3}(\.\d*)?$/.test(t)) return NaN;
    const n = t.replace(/,/g, ""); return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(n) && isFinite(+n) ? +n : NaN;
  }
  /* Reads a box and marks it when it is wrong. null = empty, NaN = wrong */
  function read(box, o) {
    const n = typeof box === "string" ? $(box) : box, t = n.value.trim(); let v = t ? parse(t) : null;
    if (v !== null && o && ((o.min != null && v < o.min) || (o.max != null && v > o.max))) v = NaN;
    n.setAttribute("aria-invalid", Number.isNaN(v)); return v;
  }
  /* 12 digits hide the small errors of computer numbers, such as 0.30000000000000004 */
  const tidy = (v) => Number(v.toPrecision(12)) || 0;
  function fmt(v, dp) {
    v = tidy(v); const a = Math.abs(v); if (a && (a >= 1e15 || a < 1e-9)) return String(Number(v.toPrecision(8))).replace(/e\+?(-?)(\d+)/, " × 10^$1$2");
    return v.toLocaleString("en-US", { maximumFractionDigits: dp == null ? (a >= 1 ? 6 : 12) : dp });
  }
  const money = (v) => { v = Math.round(tidy(v * 100)) / 100 || 0; return v.toLocaleString("en-US", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
  function copier(b, get) { const w = b.textContent; b.addEventListener("click", async () => { const t = get(); b.textContent = !t ? "Nothing yet" : await TK.copy(t) ? "Copied" : "Could not copy"; clearTimeout(b.timer); b.timer = setTimeout(() => { b.textContent = w; }, 1500); }); }
  function stats(dl, list) { dl.textContent = ""; list.forEach(([k, v]) => dl.append(el("div", {}, el("dt", { textContent: k }), el("dd", { textContent: v })))); dl.hidden = !list.length; }

  return { digits, parse, read, tidy, fmt, money, copier, stats };
})();
