"use strict";
(function () {
  const { $, el } = PK, WHITE = CK.make(255, 255, 255), fg = CK.field("fg", paint), bg = CK.field("bg", paint);
  const USES = [["Normal text", 4.5, 7], ["Large text", 3, 4.5], ["Icons and edges of buttons", 3, null]];
  const cut = (r) => (Math.floor(r * 100) / 100).toFixed(2).replace(/\.?0+$/, ""); // never rounded up, so 4.499 does not look like a pass
  const round = (c) => CK.make(Math.round(c.r), Math.round(c.g), Math.round(c.b));

  /* Changes only the lightness, step by step in both directions, until the goal is met */
  function near(c, other, goal) { const [L, C, H] = CK.oklch(c), out = []; for (const d of [-1, 1]) for (let i = 1; i <= 400; i++) { const l = L + d * i * .25; if (l < 0 || l > 100) { const e = d < 0 ? CK.make(0, 0, 0) : WHITE; if (CK.ratio(e, other) >= goal) out.push([e, i]); break; } const x = round(CK.fromOklch(l, C, H)); if (CK.ratio(x, other) >= goal) { out.push([x, i]); break; } } return out.sort((a, b) => a[1] - b[1]).map((x) => x[0]); }
  function paint() {
    const b = round(CK.over(bg.get(), WHITE)), f = round(CK.over(fg.get(), b)), r = CK.ratio(f, b), v = $("view"); v.style.background = CK.hex(b); v.style.color = CK.hex(f); $("num").textContent = cut(r) + " : 1"; $("word").textContent = r >= 7 ? "Very easy to read" : r >= 4.5 ? "Good for all text" : r >= 3 ? "Only for large text" : "Too hard to read"; $("word").className = r >= 4.5 ? "cn-y" : "cn-n";
    const t = $("rows"); t.textContent = ""; const cell = (g) => g === null ? el("td", { textContent: "–" }) : el("td", { className: r >= g ? "cn-y" : "cn-n", textContent: (r >= g ? "Pass" : "Fail") + " (" + g + ")" }); USES.forEach((u) => t.append(el("tr", {}, el("td", { textContent: u[0] }), cell(u[1]), cell(u[2]))));
    const goal = +$("goal").value, x = $("fix"); x.textContent = ""; if (r >= goal) return x.append(el("p", { className: "pk-note", textContent: "Your colors already pass." }));
    const add = (c, isText) => { const T = isText ? c : f, B = isText ? b : c; x.append(el("button", { type: "button", onclick: () => { (isText ? fg : bg).set(c); if (isText && bg.get().a < 1) bg.set(b); if (!isText && fg.get().a < 1) fg.set(f); paint(); } }, el("i", { textContent: "Aa", style: "background:" + CK.hex(B) + ";color:" + CK.hex(T) }), el("span", {}, (isText ? "Text " : "Background "), el("b", { textContent: CK.hex(c) }), ", " + cut(CK.ratio(T, B)) + " : 1"))); };
    near(f, b, goal).slice(0, 1).forEach((c) => add(c, true)); near(b, f, goal).slice(0, 1).forEach((c) => add(c, false)); if (!x.children.length) x.append(el("p", { className: "pk-note", textContent: "Changing one color is not enough. Make the text darker and the background lighter, or the other way round." }));
  }
  $("swap").onclick = () => { const a = fg.get(), b = bg.get(); fg.set(b); bg.set(a); paint(); }; $("goal").onchange = paint;
  if (window.EyeDropper) [["eyeF", fg], ["eyeB", bg]].forEach(([id, x]) => { $(id).hidden = false; $(id).onclick = async () => { try { x.set(CK.parse((await new EyeDropper().open()).sRGBHex)); paint(); } catch (e) { /* closed without a choice */ } }; }); paint();
})();
