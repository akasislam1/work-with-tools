"use strict";
(function () {
  const { $, EXT } = PK, MAX = 4096;
  const S = { items: [], cur: null, busy: false }, view = $("view");
  const shape = PK.seg($("shape"), refresh), fmt = PK.seg($("fmt"), refresh);

  /* ---------- the shapes ---------- */
  const poly = (x, pts, X, Y, W, H) => { // points are stretched so the shape fills the whole box
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), a = Math.min(...xs), b = Math.min(...ys), w = Math.max(...xs) - a, h = Math.max(...ys) - b;
    pts.forEach((p, i) => x[i ? "lineTo" : "moveTo"](X + (p[0] - a) / w * W, Y + (p[1] - b) / h * H));
  };
  const ring = (n, r) => Array.from({ length: n }, (_, i) => { const t = -Math.PI / 2 + i * 2 * Math.PI / n, k = r && i % 2 ? r : 1; return [Math.cos(t) * k, Math.sin(t) * k]; });
  const HEART = Array.from({ length: 121 }, (_, i) => { const t = i * Math.PI / 60; return [16 * Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; });
  function trace(x, X, Y, W, H, r) {
    const s = shape.get(); x.beginPath();
    if (s === "circle" || s === "oval") x.ellipse(X + W / 2, Y + H / 2, W / 2, H / 2, 0, 0, Math.PI * 2);
    else if (s === "round") {
      const c = [0, 1, 2, 3].map((i) => $("c" + i).checked ? Math.max(0, r) : 0);
      x.moveTo(X + c[0], Y); x.lineTo(X + W - c[1], Y); x.arcTo(X + W, Y, X + W, Y + c[1], c[1]); x.lineTo(X + W, Y + H - c[2]); x.arcTo(X + W, Y + H, X + W - c[2], Y + H, c[2]);
      x.lineTo(X + c[3], Y + H); x.arcTo(X, Y + H, X, Y + H - c[3], c[3]); x.lineTo(X, Y + c[0]); x.arcTo(X, Y, X + c[0], Y, c[0]);
    } else poly(x, s === "heart" ? HEART : s === "star" ? ring(10, 0.45) : ring(6), X, Y, W, H);
    x.closePath();
  }
  const ratio = (it) => { const s = shape.get(); return s === "round" || s === "oval" ? it.w / it.h : s === "hexagon" ? Math.sqrt(3) / 2 : s === "heart" ? 1.1 : s === "star" ? 1.05 : 1; };
  function frame(it) { // the largest part of the photo with the right sides, made smaller by zoom
    const r = ratio(it), w = Math.min(it.w, it.h * r) / it.zoom, h = w / r;
    it.x = PK.clamp(it.x, w / 2 / it.w, 1 - w / 2 / it.w); it.y = PK.clamp(it.y, h / 2 / it.h, 1 - h / 2 / it.h);
    return { sx: it.x * it.w - w / 2, sy: it.y * it.h - h / 2, w, h };
  }
  function outSize(it) { const f = frame(it), n = +$("size").value, k = n ? n / Math.max(f.w, f.h) : Math.min(1, MAX / Math.max(f.w, f.h)); return [Math.max(1, Math.round(f.w * k)), Math.max(1, Math.round(f.h * k))]; }
  function paint(c, it) {
    const x = c.getContext("2d"), W = c.width, H = c.height, m = Math.min(W, H), e = +$("edge").value / 100 * m, r = +$("rad").value / 100 * m, f = frame(it); x.clearRect(0, 0, W, H);
    const bg = $("bgOn").checked ? $("bg").value : fmt.get() === "image/jpeg" ? "#ffffff" : ""; if (bg) { x.fillStyle = bg; x.fillRect(0, 0, W, H); }
    x.save(); trace(x, 0, 0, W, H, r); x.clip(); PK.draw(x, it.c, f.sx, f.sy, f.w, f.h, 0, 0, W, H);
    if (e) { x.lineWidth = e * 2; x.lineJoin = "round"; x.strokeStyle = $("edgeC").value; trace(x, 0, 0, W, H, r); x.stroke(); } // the outer half of the line is cut off, so the border stays inside
    x.restore();
  }

  /* ---------- the page ---------- */
  let queued = 0;
  function show() {
    if (queued) return; queued = requestAnimationFrame(() => {
      queued = 0; const it = S.cur; if (!it) return; const [w, h] = outSize(it), k = Math.min(1, 900 / Math.max(w, h)), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
      if (view.width !== W || view.height !== H) { view.width = W; view.height = H; } paint(view, it); $("cap").textContent = w + " × " + h + " px. Drag to move the photo.";
    });
  }
  function refresh() {
    const n = S.items.length, s = shape.get(); $("work").hidden = !n; if (!n) return;
    document.querySelectorAll("[data-on]").forEach((e) => { e.hidden = e.dataset.on !== s; }); $("edgeBox").hidden = !+$("edge").value; $("bg").hidden = !$("bgOn").checked;
    $("radV").textContent = $("rad").value + "%"; $("edgeV").textContent = +$("edge").value ? $("edge").value + "%" : "None"; $("zoom").value = S.cur.zoom; $("zoomV").textContent = S.cur.zoom.toFixed(2) + "×";
    $("run").disabled = S.busy; $("run").textContent = S.busy ? "Working…" : n > 1 ? "Download " + n + " photos (ZIP)" : "Download " + EXT[fmt.get()].toUpperCase();
    S.items.forEach((i) => { i.li.classList.toggle("on", n > 1 && i === S.cur); i.mt.textContent = outSize(i).join(" × ") + " px"; }); $("list").hidden = n < 2; show();
  }
  async function add(files) {
    if (S.busy) return; PK.msg($("msg")); const bad = [];
    for (const f of files) {
      try {
        const im = await PK.openImage(f), k = Math.min(1, MAX / Math.max(im.width, im.height)), c = PK.canvas(im.width * k, im.height * k); PK.draw(c.getContext("2d"), im, 0, 0, im.width, im.height, 0, 0, c.width, c.height); PK.close(im);
        const t = PK.canvas(108, 108), s = Math.min(c.width, c.height); PK.draw(t.getContext("2d"), c, (c.width - s) / 2, (c.height - s) / 2, s, s, 0, 0, 108, 108);
        const it = { name: f.name, c, w: c.width, h: c.height, x: 0.5, y: 0.5, zoom: 1, mt: PK.el("div", { className: "mt" }) }, th = PK.el("button", { type: "button", className: "th", ariaLabel: "Edit " + f.name, onclick: () => { S.cur = it; refresh(); } }); th.style.backgroundImage = "url(" + t.toDataURL("image/png") + ")";
        it.li = PK.el("li", { className: "pk-item" }, th, PK.el("div", { className: "tx" }, PK.el("div", { className: "nm", textContent: f.name, title: f.name }), it.mt),
          PK.el("button", { type: "button", className: "pk-x", textContent: "×", ariaLabel: "Remove " + f.name, onclick: () => { if (S.busy) return; S.items = S.items.filter((q) => q !== it); it.li.remove(); PK.close(it.c); if (S.cur === it) S.cur = S.items[0] || null; refresh(); } }));
        $("list").append(it.li); S.items.push(it); if (!S.cur) S.cur = it;
      } catch (e) { bad.push(f.name + " could not be opened."); }
      await PK.breathe();
    }
    refresh(); if (bad.length) PK.msg($("msg"), bad.slice(0, 3).join(" ") + (bad.length > 3 ? " And " + (bad.length - 3) + " more." : ""), "err");
  }

  let drag = null; const stage = $("stage");
  const move = (dx, dy) => { const f = frame(S.cur); S.cur.x -= dx * f.w / S.cur.w; S.cur.y -= dy * f.h / S.cur.h; frame(S.cur); show(); };
  stage.addEventListener("pointerdown", (e) => { if (!S.cur || S.busy) return; drag = [e.clientX, e.clientY]; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener("pointermove", (e) => { if (!drag) return; const r = view.getBoundingClientRect(); move((e.clientX - drag[0]) / r.width, (e.clientY - drag[1]) / r.height); drag = [e.clientX, e.clientY]; });
  ["pointerup", "pointercancel"].forEach((n) => stage.addEventListener(n, () => { drag = null; }));
  stage.addEventListener("keydown", (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d || !S.cur) return; e.preventDefault(); move(d[0] * 0.02, d[1] * 0.02); });
  $("zoom").addEventListener("input", () => { S.cur.zoom = +$("zoom").value; refresh(); });
  ["rad", "c0", "c1", "c2", "c3", "edge", "edgeC", "bgOn", "bg", "size"].forEach((i) => $(i).addEventListener("input", refresh));
  $("clear").addEventListener("click", () => { if (S.busy) return; S.items.forEach((i) => PK.close(i.c)); S.items = []; S.cur = null; $("list").replaceChildren(); PK.msg($("msg")); refresh(); });
  $("run").addEventListener("click", async () => {
    if (S.busy) return; S.busy = true; refresh(); PK.msg($("msg")); const t = fmt.get(), out = [];
    try {
      for (const it of S.items) { const c = PK.canvas(...outSize(it)); paint(c, it); out.push({ name: PK.baseName(it.name) + "-" + (shape.get() === "round" ? "rounded" : shape.get()) + "." + EXT[t], blob: await PK.toBlob(c, t, 0.94) }); c.width = c.height = 0; await PK.breathe(); }
      if (out.length === 1) PK.download(out[0].blob, out[0].name); else await PK.zip(out, "photos.zip");
    } catch (e) { PK.msg($("msg"), e.message, "err"); }
    S.busy = false; refresh();
  });
  PK.picker({ zone: $("drop"), input: $("file"), onFiles: add });
})();
