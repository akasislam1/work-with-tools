"use strict";
(function () {
  const { $, el } = PK, { read, fmt } = CA, LB = 0.45359237, LO = 15, HI = 40; let result = "", was = "ft";
  /* [starts at, name, color]. WHO 2004: 23 and 27.5 are the public health action points for Asian adults. */
  const SETS = {
    who: [[0, "Underweight", "#5b8def"], [18.5, "Healthy weight", "#2fa36b"], [25, "Overweight", "#e9b23a"], [30, "Obesity, class 1", "#ea8a3c"], [35, "Obesity, class 2", "#dd5b45"], [40, "Obesity, class 3", "#b7313a"]],
    asia: [[0, "Underweight", "#5b8def"], [18.5, "Healthy weight", "#2fa36b"], [23, "Higher risk", "#e9b23a"], [27.5, "High risk", "#dd5b45"]]
  };
  const set = PK.seg($("set"), run), one = (v) => v.toFixed(1), bound = (L, i) => i === 0 ? "under " + one(L[1][0]) : i === L.length - 1 ? one(L[i][0]) + " and more" : one(L[i][0]) + " to " + one(L[i + 1][0] - 0.1);

  function run() {
    const ft = $("hu").value === "ft", L = SETS[set.get()], at = (v) => (Math.min(HI, Math.max(LO, v)) - LO) / (HI - LO) * 100; $("in-box").hidden = !ft; $("h1").placeholder = ft ? "Feet, such as 5" : "Such as 170"; $("h2").placeholder = "Such as 7"; $("w").placeholder = $("wu").value === "kg" ? "Such as 65" : "Such as 143"; $("h1").setAttribute("aria-label", ft ? "Height, feet" : "Height in cm");
    $("bar").textContent = ""; L.forEach((r, i) => { const w = at(L[i + 1] ? L[i + 1][0] : HI) - at(r[0]); if (w > 0) { const b = el("i"); b.style.cssText = "width:" + w + "%;background:" + r[2]; $("bar").append(b); } });
    const a = read("h1", { min: 0 }), b = ft ? read("h2", { min: 0, max: 11.999 }) : 0, w = read("w", { min: 0 }); let bmi = null, on = -1, big = "Your BMI shows here", under = "Type your height and weight.", range = ""; result = ""; $("pin").hidden = true;
    if ([a, b, w].some(Number.isNaN)) { big = "Check the red box"; under = ft && Number.isNaN(b) ? "Inches are from 0 to 11." : "Use only numbers, with a dot for decimals."; }
    else if (a !== null) {
      const cm = ft ? (a * 12 + (b || 0)) * 2.54 : a, m = cm / 100;
      if (cm < 100 || cm > 250) { big = "Check the height"; under = ft ? "It should be from 3 ft 4 in to 8 ft 2 in." : cm < 3 ? "Type it in cm, such as 170, not in metres." : "It should be from 100 to 250 cm."; $("h1").setAttribute("aria-invalid", w !== null || !ft); }
      else {
        const kg = (v) => $("wu").value === "kg" ? fmt(v, 1) + " kg" : fmt(v / LB, 1) + " lb"; range = "Healthy weight for this height: " + kg(Math.ceil(18.5 * m * m * 10) / 10) + " to " + kg(Math.floor((L[2][0] - 0.05) * m * m * 10) / 10); under = range + ".";
        if (w !== null) { const k = $("wu").value === "kg" ? w : w * LB; if (k < 20 || k > 400) { big = "Check the weight"; under = "It should be from " + kg(20) + " to " + kg(400) + "."; $("w").setAttribute("aria-invalid", true); } else { bmi = Math.round(k / m / m * 10) / 10; on = L.length - 1; while (bmi < L[on][0]) on--; big = one(bmi) + " · " + L[on][1]; $("pin").style.left = at(bmi) + "%"; $("pin").hidden = false; result = "BMI: " + one(bmi) + " (" + L[on][1] + ", " + (set.get() === "asia" ? "limits for Asian adults" : "limits for all adults") + ")\n" + range; } }
      }
    }
    $("big").textContent = big; $("under").textContent = under; $("rows").textContent = ""; L.forEach((r, i) => { const s = el("i"); s.style.background = r[2]; $("rows").append(el("tr", { className: i === on ? "on" : "" }, el("td", {}, s, r[1]), el("td", { textContent: bound(L, i) }))); });
  }
  ["h1", "h2", "w"].forEach((i) => $(i).addEventListener("input", run));
  /* Changing the unit changes the number too, so the height and weight stay the same */
  $("hu").addEventListener("change", () => { const n = $("hu").value, a = read("h1", { min: 0 }), b = read("h2", { min: 0 }); if (a && n !== was) { if (n === "cm") { $("h1").value = +((a * 12 + (b || 0)) * 2.54).toFixed(1); $("h2").value = ""; } else { const t = Math.round(a / 2.54 * 10) / 10; $("h1").value = Math.floor(t / 12); $("h2").value = +(t % 12).toFixed(1); } } was = n; run(); });
  $("wu").addEventListener("change", () => { const w = read("w", { min: 0 }); if (w) $("w").value = +($("wu").value === "lb" ? w / LB : w * LB).toFixed(1); run(); });
  $("clear").onclick = () => { ["h1", "h2", "w"].forEach((i) => { $(i).value = ""; }); run(); $("h1").focus(); }; CA.copier($("copy"), () => result); $("hu").value = "ft"; $("wu").value = "kg"; run();
})();
