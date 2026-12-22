"use strict";
(function () {
  const { $, EXT } = PK, MAX = 4096, WRAP = 0.94, MAX_TEXTS = 12;
  const BN = '"Baloo Da 2","Noto Sans Bengali",Vrinda,sans-serif'; // Bangla letters fall through to this font in every choice
  const FONT = { anton: ["400", "Anton,Impact," + BN], bangla: ["800", BN], bangers: ["400", "Bangers," + BN], plain: ["700", '"Instrument Sans",' + BN] };
  const S = { img: null, blank: false, name: "", tx: [], cur: null, busy: false };
  const view = $("view"), fmt = PK.seg($("fmt")), bar = PK.seg($("bar"), setBar);

  /* ---------- drawing ---------- */
  function outSize() { // the whole meme, and where the picture sits in it
    const k = Math.min(1, MAX / Math.max(S.img.width, S.img.height)), w = Math.round(S.img.width * k), h = Math.round(S.img.height * k), b = bar.get() === "none" ? 0 : Math.round(w * 0.2);
    return { w, h: h + b, y: bar.get() === "top" ? b : 0, ih: h, b };
  }
  function lines(x, t, max) { // keeps typed line breaks, wraps long lines, and cuts a word only when it is wider than the picture
    const out = [], seg = window.Intl && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
    t.split("\n").forEach((p) => {
      let l = "";
      p.split(/\s+/).filter(Boolean).forEach((w) => {
        if (l && x.measureText(l + " " + w).width <= max) { l += " " + w; return; } if (l) out.push(l); l = "";
        if (x.measureText(w).width <= max) { l = w; return; }
        for (const c of seg ? Array.from(seg.segment(w), (g) => g.segment) : Array.from(w)) { if (l && x.measureText(l + c).width > max) { out.push(l); l = ""; } l += c; }
      });
      out.push(l);
    });
    return out;
  }
  function paint(c, o, marks) {
    const W = c.width, H = c.height, k = W / o.w, x = c.getContext("2d"); x.fillStyle = "#ffffff"; x.fillRect(0, 0, W, H);
    if (S.blank) { x.fillStyle = $("paper").value; x.fillRect(0, o.y * k, W, o.ih * k); } else PK.draw(x, S.img, 0, 0, S.img.width, S.img.height, 0, o.y * k, W, o.ih * k);
    S.tx.forEach((t) => {
      const px = Math.min(W, H) * t.size / 100, f = FONT[t.font], str = t.caps ? t.text.toUpperCase() : t.text; x.font = f[0] + " " + px + "px " + f[1]; x.textAlign = "center"; x.textBaseline = "alphabetic"; x.lineJoin = "round";
      if (!str.trim()) { t.box = null; return; }
      const ls = lines(x, str, W * WRAP), lh = px * 1.16, h = lh * ls.length, w = Math.max(...ls.map((l) => x.measureText(l).width)), pad = px * 0.12;
      const m0 = x.measureText(ls[0]), m1 = x.measureText(ls[ls.length - 1]), out = pad / 3 + px * t.thick / 120; // Bangla signs reach far above and below the line, so the real letter height is used
      const top = Math.max(h / 2, h / 2 - lh * 0.82 + m0.actualBoundingBoxAscent + out), low = Math.min(H - h / 2, H - h / 2 + lh * 0.18 - m1.actualBoundingBoxDescent - out);
      const cx = PK.clamp(t.x * W, Math.min(W / 2, w / 2 + pad), Math.max(W / 2, W - w / 2 - pad)), cy = PK.clamp(t.y * H, Math.min(H / 2, top), Math.max(H / 2, low)); // always inside the picture
      t.box = { x: (cx - w / 2) / W, y: (cy - h / 2) / H, w: w / W, h: h / H, cx: cx / W, cy: cy / H };
      const line = (i) => cy - h / 2 + lh * i + lh * 0.82;
      if (t.thick) { x.strokeStyle = t.edge; x.lineWidth = px * t.thick / 60; ls.forEach((l, i) => x.strokeText(l, cx, line(i))); }
      x.fillStyle = t.color; ls.forEach((l, i) => x.fillText(l, cx, line(i)));
      if (marks && t === S.cur && S.tx.length > 1) { x.save(); x.setLineDash([6, 5]); x.lineWidth = 2; x.strokeStyle = "#1f4bd8"; x.strokeRect(cx - w / 2 - pad, cy - h / 2, w + 2 * pad, h); x.restore(); }
    });
  }
  let queued = 0;
  function show() { if (queued || !S.img) return; queued = requestAnimationFrame(() => { queued = 0; if (!S.img) return; const o = outSize(), k = Math.min(1, 1100 / Math.max(o.w, o.h)), w = Math.max(1, Math.round(o.w * k)), h = Math.max(1, Math.round(o.h * k)); if (view.width !== w || view.height !== h) { view.width = w; view.height = h; } paint(view, o, true); }); }
  /* Web fonts arrive in parts, so the letters in use are asked for before drawing */
  const fonts = () => Promise.all(S.tx.map((t) => { const f = FONT[t.font], s = t.caps ? t.text.toUpperCase() : t.text; return document.fonts.load(f[0] + " 40px " + f[1], s || "A").catch(() => {}); }));
  function changed() { show(); fonts().then(show); }

  /* ---------- texts ---------- */
  const fresh = (y) => ({ text: "", x: 0.5, y, size: 9, font: "anton", color: "#ffffff", edge: "#000000", thick: 9, caps: true });
  function addText(t, ph) {
    const a = PK.el("textarea", { rows: 1, placeholder: ph, value: t.text, ariaLabel: ph, spellcheck: false });
    a.addEventListener("input", () => { t.text = a.value; changed(); }); a.addEventListener("focus", () => pick(t));
    t.row = PK.el("div", { className: "mm-t" }, a, PK.el("button", { type: "button", className: "pk-x", textContent: "×", ariaLabel: "Remove " + ph, onclick: () => { S.tx = S.tx.filter((q) => q !== t); t.row.remove(); pick(S.cur === t ? S.tx[0] || null : S.cur); } })); t.area = a; t.label = ph;
    S.tx.push(t); $("texts").append(t.row); return t;
  }
  function pick(t) {
    S.cur = t; S.tx.forEach((q) => q.row.classList.toggle("on", q === t)); $("styleBox").hidden = !t; $("addText").disabled = S.tx.length >= MAX_TEXTS;
    if (t) { $("styleT").textContent = "Style of “" + t.label.toLowerCase() + "”"; ["font", "size", "color", "edge", "thick"].forEach((k) => { $(k).value = t[k]; }); $("caps").checked = t.caps; $("sizeV").textContent = t.size; }
    show();
  }
  ["font", "size", "color", "edge", "thick", "caps"].forEach((k) => $(k).addEventListener("input", () => { const t = S.cur; if (!t) return; t[k] = k === "caps" ? $(k).checked : k === "size" || k === "thick" ? +$(k).value : $(k).value; $("sizeV").textContent = t.size; changed(); }));
  function setBar(v) {
    const t = S.tx[v === "bottom" ? S.tx.length - 1 : 0], o = outSize(); S.tx.forEach((q) => { if (q.inBar) Object.assign(q, q.inBar, { inBar: null }); });
    if (t && v !== "none") { t.inBar = { x: t.x, y: t.y, color: t.color, thick: t.thick, size: t.size, caps: t.caps, font: t.font }; Object.assign(t, { x: 0.5, y: (v === "top" ? o.b / 2 : o.h - o.b / 2) / o.h, color: "#000000", thick: 0, size: Math.max(3, Math.round(o.w * 0.07 / Math.min(o.w, o.h) * 200) / 2), caps: false, font: "plain" }); }
    pick(t || S.cur); changed();
  }
  $("addText").addEventListener("click", () => { let n = 1; while (S.tx.some((t) => t.label === "Text " + n)) n++; const t = addText(fresh(0.5), "Text " + n); pick(t); t.area.focus(); });

  /* ---------- moving a text ---------- */
  const at = (e) => { const r = view.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  let drag = null;
  $("stage").addEventListener("pointerdown", (e) => {
    const [x, y] = at(e), hit = S.tx.slice().reverse().find((t) => t.box && x > t.box.x - 0.02 && x < t.box.x + t.box.w + 0.02 && y > t.box.y - 0.02 && y < t.box.y + t.box.h + 0.02); if (!hit) return;
    e.preventDefault(); $("stage").focus({ preventScroll: true }); pick(hit); drag = { t: hit, dx: hit.box.cx - x, dy: hit.box.cy - y }; $("stage").setPointerCapture(e.pointerId);
  });
  $("stage").addEventListener("pointermove", (e) => { if (!drag) return; const [x, y] = at(e); drag.t.x = PK.clamp(x + drag.dx, 0, 1); drag.t.y = PK.clamp(y + drag.dy, 0, 1); if (Math.abs(drag.t.x - 0.5) < 0.015) drag.t.x = 0.5; show(); });
  ["pointerup", "pointercancel"].forEach((n) => $("stage").addEventListener(n, () => { drag = null; }));
  $("stage").addEventListener("keydown", (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], t = S.cur; if (!d || !t || !t.box) return; e.preventDefault(); t.x = PK.clamp(t.box.cx + d[0] * 0.01, 0, 1); t.y = PK.clamp(t.box.cy + d[1] * 0.01, 0, 1); show(); });

  /* ---------- start and finish ---------- */
  function start(img, name, blank) {
    const first = !S.img; if (S.img) PK.close(S.img); S.img = img; S.name = name; S.blank = blank; $("paperBox").hidden = !blank; $("drop").classList.add("pk-small"); $("blankBox").hidden = true; $("work").hidden = false;
    if (first) { addText(fresh(0.02), "Top text"); addText(fresh(0.98), "Bottom text"); pick(S.tx[0]); } else if (bar.get() !== "none") { const v = bar.get(); setBar(v); } changed();
  }
  $("blank").addEventListener("click", () => start(PK.canvas(1080, 1080), "meme", true)); $("paper").addEventListener("input", show);
  async function finish() { await fonts(); const o = outSize(), c = PK.canvas(o.w, o.h); paint(c, o, false); return c; }
  async function busy(fn) { if (S.busy) return; S.busy = true; $("run").disabled = $("copy").disabled = true; PK.msg($("msg")); try { await fn(); } catch (e) { PK.msg($("msg"), e.message, "err"); } S.busy = false; $("run").disabled = $("copy").disabled = false; }
  $("run").addEventListener("click", () => busy(async () => { const c = await finish(), t = fmt.get(); PK.download(await PK.toBlob(c, t, 0.93), S.name + (S.blank ? "." : "-meme.") + EXT[t]); }));
  $("copy").addEventListener("click", () => busy(async () => {
    if (!navigator.clipboard || !window.ClipboardItem) throw new Error("Your browser cannot copy pictures. Download it instead.");
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": finish().then((c) => PK.toBlob(c, "image/png")) })]); } catch (e) { throw new Error("The picture could not be copied. Download it instead."); }
    PK.msg($("msg"), "Copied. Paste it into a chat or a post.", "ok");
  }));
  $("clear").addEventListener("click", () => { PK.close(S.img); S.img = S.cur = null; S.tx = []; $("texts").replaceChildren(); bar.set("none"); $("drop").classList.remove("pk-small"); $("work").hidden = true; $("blankBox").hidden = false; PK.msg($("msg")); });
  PK.picker({ zone: $("drop"), input: $("file"), multiple: false, onFiles: async (f) => { PK.msg($("msg")); try { start(await PK.openImage(f[0]), PK.baseName(f[0].name), false); } catch (e) { PK.msg($("msg"), e.message, "err"); } } });
})();
