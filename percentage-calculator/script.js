"use strict";
(function () {
  const { $ } = PK, { fmt, read, tidy } = CA, par = (v) => (v < 0 ? "(" + fmt(v) + ")" : fmt(v));
  /* Each gives [answer, how it was found]. A text alone is a problem to show. m is 1 or -1 from the list, where there is one. */
  const SUM = {
    of: (p, n) => [fmt(p / 100 * n), fmt(p) + " ÷ 100 × " + par(n) + " = " + fmt(p / 100 * n)],
    what: (a, b) => b === 0 ? "The second number cannot be 0." : [fmt(a / b * 100, 4) + "%", fmt(a) + " ÷ " + par(b) + " × 100 = " + fmt(a / b * 100, 4)],
    change: (a, b) => { if (a === 0) return "There is no percent change from 0."; const c = tidy((b - a) / Math.abs(a) * 100); return [c === 0 ? "No change" : fmt(Math.abs(c), 4) + "% " + (c > 0 ? "more" : "less"), "(" + fmt(b) + " − " + par(a) + ") ÷ " + fmt(Math.abs(a)) + " × 100 = " + fmt(c, 4) + ". The difference is " + fmt(Math.abs(b - a)) + "."]; },
    add: (n, p, m) => [fmt(n * (1 + m * p / 100)), fmt(p) + "% of " + fmt(n) + " is " + fmt(n * p / 100) + ". " + fmt(n) + (m > 0 ? " + " : " − ") + par(tidy(n * p / 100)) + " = " + fmt(n * (1 + m * p / 100))],
    before: (n, p, m) => { const k = tidy(1 + m * p / 100); if (k <= 0) return "Taking away 100% or more leaves nothing to count back from."; return [fmt(n / k), fmt(n) + " ÷ " + fmt(k) + " = " + fmt(n / k) + ". The percent part was " + fmt(Math.abs(n - n / k)) + "."]; },
    whole: (a, p) => p === 0 ? "The percent cannot be 0." : [fmt(a / p * 100), fmt(a) + " ÷ " + par(p) + " × 100 = " + fmt(a / p * 100)]
  };
  const cards = Array.from(document.querySelectorAll("#all [data-k]")).map((c) => {
    const [a, b] = c.querySelectorAll("input"), sel = c.querySelector("select"), out = c.querySelector("output"), work = c.querySelector(".ca-w"); let ans = "";
    function run() { const x = read(a), y = read(b); ans = ""; out.textContent = ""; work.textContent = ""; if (Number.isNaN(x) || Number.isNaN(y)) { work.textContent = "Use only numbers, with a dot for decimals."; return; } if (x === null || y === null) return; const r = SUM[c.dataset.k](x, y, sel ? +sel.value : 1); if (typeof r === "string") { work.textContent = r; return; } ans = out.textContent = r[0]; work.textContent = r[1]; }
    c.addEventListener("input", run); CA.copier(c.querySelector("button"), () => ans); return { run, clear() { a.value = b.value = ""; run(); } };
  });
  $("clear").onclick = () => { cards.forEach((c) => c.clear()); document.querySelector("#all input").focus(); }; cards.forEach((c) => c.run());
})();
