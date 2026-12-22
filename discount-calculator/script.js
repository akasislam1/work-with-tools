"use strict";
(function () {
  const { $ } = PK, { read, fmt, money } = CA, IDS = ["price", "d1", "d2", "coupon", "qty", "buy", "get", "now", "tax"]; let result = "";
  const kind = PK.seg($("kind"), run), cur = (v) => (v < 0 ? "−" : "") + $("cur").value + money(Math.abs(v)), pc = (v) => fmt(v, 2) + "%";
  const whole = (v) => v === null || Number.isInteger(v);

  function run() {
    const k = kind.get(), v = {}; $("p-off").hidden = k !== "off"; $("p-free").hidden = k !== "free"; $("p-find").hidden = k !== "find"; $("p-tax").hidden = k === "find";
    ["d1", "d2"].forEach((i) => { v[i] = read(i, { min: 0, max: 100 }); }); ["price", "coupon", "now", "tax"].forEach((i) => { v[i] = read(i, { min: 0 }); }); ["qty", "buy", "get"].forEach((i) => { v[i] = read(i, { min: 1 }); if (!whole(v[i])) { v[i] = NaN; $(i).setAttribute("aria-invalid", true); } });
    const used = { off: ["price", "d1", "d2", "coupon", "qty", "tax"], free: ["price", "buy", "get", "tax"], find: ["price", "now"] }[k]; result = ""; CA.stats($("stats"), []); $("work").textContent = ""; $("under").textContent = "";
    const wrong = used.find((i) => Number.isNaN(v[i])); if (wrong) { $("big").textContent = "Check the red box"; $("under").textContent = /^d/.test(wrong) ? "A discount is from 0 to 100." : /qty|buy|get/.test(wrong) ? "Use a whole number, 1 or more." : "Use only numbers, with a dot for decimals."; return; }
    if (v.price === null || (k === "find" && v.now === null)) { $("big").textContent = "Your price shows here"; $("under").textContent = v.price === null ? "Type the price first." : "Type the sale price."; return; }
    const z = (i) => v[i] || 0, list = []; let big, under, work;
    if (k === "find") {
      if (!v.price) { $("big").textContent = "The old price cannot be 0"; return; } const d = (v.price - v.now) / v.price * 100; big = d === 0 ? "Same price" : pc(Math.abs(d)) + (d > 0 ? " off" : " more expensive"); under = d > 0 ? "You save " + cur(v.price - v.now) : d < 0 ? "It costs " + cur(v.now - v.price) + " more" : ""; work = "(" + money(v.price) + " − " + money(v.now) + ") ÷ " + money(v.price) + " × 100 = " + fmt(d, 2);
    } else {
      let full, pay, n;
      if (k === "off") { n = v.qty || 1; full = v.price * n; const a = full * (1 - z("d1") / 100), b = a * (1 - z("d2") / 100); pay = Math.max(0, b - z("coupon")); work = cur(full) + (z("d1") ? ", minus " + pc(z("d1")) + " = " + cur(a) : "") + (z("d2") ? ", minus " + pc(z("d2")) + " = " + cur(b) : "") + (z("coupon") ? ", minus coupon " + cur(z("coupon")) + " = " + cur(pay) : ""); }
      else { const buy = v.buy || 2, get = v.get || 1, off = +$("at").value; n = buy + get; full = v.price * n; pay = v.price * buy + v.price * get * (1 - off / 100); work = "You pay for " + fmt(buy) + (off < 100 ? " in full and " + fmt(get) + " at " + pc(100 - off) + " of the price" : "") + ", and take " + fmt(n) + " home."; }
      const tax = pay * z("tax") / 100, total = pay + tax, save = full - pay; big = cur(total); under = "You save " + cur(save) + (full ? " (" + pc(save / full * 100) + ")" : ""); if (tax) work += (k === "off" ? ", plus " : " Plus ") + pc(z("tax")) + " tax = " + cur(total);
      list.push(["Before the offer", cur(full)], ["You save", cur(save)], ["Real discount", full ? pc(save / full * 100) : "0%"]); if (tax) list.push(["Tax", cur(tax)]); if (n > 1) list.push(["Each one costs", cur(total / n)]);
    }
    $("big").textContent = big; $("under").textContent = under; $("work").textContent = work; CA.stats($("stats"), list); result = (k === "find" ? big : "You pay: " + big) + (under ? "\n" + under : "") + "\n" + work;
  }
  IDS.forEach((i) => $(i).addEventListener("input", run)); ["cur", "at"].forEach((i) => $(i).addEventListener("change", run));
  $("clear").onclick = () => { IDS.forEach((i) => { $(i).value = ""; }); run(); $("price").focus(); }; CA.copier($("copy"), () => result); run();
})();
