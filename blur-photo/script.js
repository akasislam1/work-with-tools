"use strict";
(function () {
  const { $ } = PK;
  /* An area is {t: "rect" | "oval", x, y, w, h} or {t: "brush", r, p: [[x, y], ...]}, all in pixels of the full photo */
  const S = { file: null, src: null, small: null, k: 1, list: [], sel: -1, busy: false, past: [] };
  const tool = PK.seg($("tool"), () => { S.sel = -1; ui(); }), fx = PK.seg($("fx"), ui);

  /* ---------- effect ---------- */
  function box(a) {
    if (a.t !== "brush") return a;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    a.p.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
    return { x: x0 - a.r, y: y0 - a.r, w: x1 - x0 + 2 * a.r, h: y1 - y0 + 2 * a.r };
  }
  /* Size of one mosaic square, set by the area itself: a small face in a big photo is hidden as well as a large one */
  function cell(a) {
    const cells = [14, 12, 10, 8.5, 7.5, 6.5, 5.5, 4.5, 3.8, 3][+$("str").value - 1];
    return (a.t === "brush" ? a.r * 5 : Math.min(a.w, a.h)) / cells;
  }
  /* Draws a hidden version of the part b of src into x. step = size of one square in src pixels. */
  function hide(x, src, b, step) {
    if (fx.get() === "solid") { x.fillStyle = $("col").value; x.fillRect(b.x, b.y, b.w, b.h); return; }
    const soft = fx.get() === "blur", st = Math.max(1.5, step);
    const x0 = Math.max(0, Math.floor(b.x - st)), y0 = Math.max(0, Math.floor(b.y - st)), x1 = Math.min(src.width, Math.ceil(b.x + b.w + st)), y1 = Math.min(src.height, Math.ceil(b.y + b.h + st)), w = x1 - x0, h = y1 - y0;
    if (w < 1 || h < 1) return;
    let t = PK.canvas(Math.max(1, Math.round(w / st)), Math.max(1, Math.round(h / st)));
    PK.draw(t.getContext("2d"), src, x0, y0, w, h, 0, 0, t.width, t.height);
    if (!soft) { x.imageSmoothingEnabled = false; x.drawImage(t, 0, 0, t.width, t.height, x0, y0, w, h); x.imageSmoothingEnabled = true; return; }
    while (t.width * 2 < w && t.height * 2 < h) { // growing step by step gives an even blur in every browser
      const n = PK.canvas(t.width * 2, t.height * 2), nx = n.getContext("2d"); nx.imageSmoothingQuality = "high"; nx.drawImage(t, 0, 0, n.width, n.height); t.width = 0; t = n;
    }
    x.imageSmoothingQuality = "high"; x.drawImage(t, 0, 0, t.width, t.height, x0, y0, w, h);
  }
  function shape(x, a) { // fills the area; the caller decides what the fill does
    x.beginPath();
    if (a.t === "rect") x.rect(a.x, a.y, a.w, a.h);
    else if (a.t === "oval") x.ellipse(a.x + a.w / 2, a.y + a.h / 2, a.w / 2, a.h / 2, 0, 0, 7);
    else {
      x.lineCap = x.lineJoin = "round"; x.lineWidth = a.r * 2; x.moveTo(a.p[0][0], a.p[0][1]);
      a.p.forEach(([p, q]) => x.lineTo(p, q)); if (a.p.length === 1) x.lineTo(a.p[0][0] + 0.01, a.p[0][1]);
      x.stroke(); return;
    }
    x.fill();
  }
  const scaled = (a, k) => a.t === "brush" ? { t: a.t, r: a.r * k, p: a.p.map(([x, y]) => [x * k, y * k]) } : { t: a.t, x: a.x * k, y: a.y * k, w: a.w * k, h: a.h * k };
  function render(src, k) {
    const c = PK.canvas(src.width, src.height), x = c.getContext("2d"), W = c.width, H = c.height; x.drawImage(src, 0, 0);
    if ($("inv").checked) {
      if (!S.list.length) return c;
      hide(x, src, { x: 0, y: 0, w: W, h: H }, Math.min(W, H) / [90, 75, 62, 52, 44, 36, 30, 24, 19, 14][+$("str").value - 1]);
      const m = PK.canvas(W, H), mx = m.getContext("2d"); S.list.forEach((a) => shape(mx, scaled(a, k)));
      mx.globalCompositeOperation = "source-in"; mx.drawImage(src, 0, 0); x.drawImage(m, 0, 0); m.width = 0; return c;
    }
    S.list.forEach((a0) => {
      const a = scaled(a0, k), b = box(a), ox = Math.floor(b.x), oy = Math.floor(b.y), m = PK.canvas(Math.ceil(b.w) + 2, Math.ceil(b.h) + 2), mx = m.getContext("2d");
      mx.translate(-ox, -oy); shape(mx, a); mx.globalCompositeOperation = "source-in"; // keep the hidden picture only where the area is
      const l = PK.canvas(m.width, m.height), lx = l.getContext("2d"); lx.translate(-ox, -oy); hide(lx, src, b, cell(a));
      mx.drawImage(l, ox, oy); x.drawImage(m, ox, oy); m.width = l.width = 0;
    });
    return c;
  }

  /* ---------- preview ---------- */
  let raf = 0;
  const draw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; view(); }); };
  const HS = 11;
  function view() {
    if (!S.small) return;
    const v = $("view"), x = v.getContext("2d"), c = render(S.small, S.k); x.clearRect(0, 0, v.width, v.height); x.drawImage(c, 0, 0); c.width = 0;
    const u = v.width / Math.max(1, $("stage").clientWidth); // keeps the lines equally thick on a phone
    S.list.forEach((a0, i) => {
      if (a0.t === "brush" && i !== S.sel) return;
      const a = scaled(a0, S.k), b = box(a), on = i === S.sel;
      x.lineWidth = (on ? 2.5 : 1.5) * u; x.strokeStyle = on ? "#1f4bd8" : "rgba(255,255,255,.9)"; x.setLineDash(on ? [] : [6 * u, 4 * u]);
      x.strokeRect(b.x, b.y, b.w, b.h); x.setLineDash([]);
      if (on && a.t !== "brush") corners(b).forEach(([p, q]) => { x.fillStyle = "#fff"; x.beginPath(); x.arc(p, q, HS * u * 0.6, 0, 7); x.fill(); x.stroke(); });
    });
  }
  const corners = (b) => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
  function ui() {
    const t = tool.get(), n = S.list.length;
    $("brBox").hidden = t !== "brush"; $("brOut").textContent = $("br").value;
    $("stBox").hidden = fx.get() === "solid"; $("colBox").hidden = fx.get() !== "solid"; $("strOut").textContent = $("str").value;
    $("tip").textContent = t === "brush" ? "Paint over what you want to hide." : n ? "Drag to add another area. Click an area to move it or change its size." : "Drag over the part you want to hide.";
    $("undo").disabled = !S.past.length; $("del").disabled = S.sel < 0; $("none").disabled = !n; $("run").disabled = !n || S.busy; $("faces").disabled = S.busy;
    draw();
  }
  const save = () => { S.past.push(JSON.stringify(S.list)); if (S.past.length > 60) S.past.shift(); };

  /* ---------- mouse and touch ---------- */
  const st = $("stage"); let act = null;
  const at = (e) => { const r = $("view").getBoundingClientRect(); return [(e.clientX - r.left) * S.src.width / r.width, (e.clientY - r.top) * S.src.height / r.height]; };
  const inside = (a, [x, y]) => { const b = box(a); return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; };
  st.addEventListener("pointerdown", (e) => {
    if (!S.src || act || e.button) return; const p = at(e), t = tool.get(), per = S.src.width / st.clientWidth, a = S.list[S.sel];
    st.setPointerCapture(e.pointerId); const before = JSON.stringify(S.list);
    if (t === "brush") { const r = Math.max(S.src.width, S.src.height) * +$("br").value / 400; act = { m: "brush", before }; S.list.push({ t, r, p: [p] }); S.sel = -1; }
    else {
      const h = a && a.t !== "brush" ? corners(a).findIndex(([x, y]) => Math.hypot(x - p[0], y - p[1]) < 18 * per) : -1;
      if (h >= 0) { const c = corners(a)[(h + 2) % 4]; act = { m: "size", c, before }; }
      else {
        let i = S.list.length - 1; while (i >= 0 && (S.list[i].t === "brush" || !inside(S.list[i], p))) i--;
        if (i >= 0) { S.sel = i; act = { m: "move", p, x: S.list[i].x, y: S.list[i].y, before }; }
        else { S.list.push({ t, x: p[0], y: p[1], w: 0, h: 0 }); S.sel = S.list.length - 1; act = { m: "size", c: p, fresh: true, before }; }
      }
    }
    ui();
  });
  st.addEventListener("pointermove", (e) => {
    if (!act) return; const W = S.src.width, H = S.src.height, p = at(e);
    if (act.m === "brush") { const l = S.list[S.list.length - 1], q = l.p[l.p.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > l.r / 5) l.p.push(p); }
    else {
      const a = S.list[S.sel];
      if (act.m === "move") { a.x = PK.clamp(act.x + p[0] - act.p[0], -a.w / 2, W - a.w / 2); a.y = PK.clamp(act.y + p[1] - act.p[1], -a.h / 2, H - a.h / 2); }
      else { const x = PK.clamp(p[0], 0, W), y = PK.clamp(p[1], 0, H); a.x = Math.min(x, act.c[0]); a.y = Math.min(y, act.c[1]); a.w = Math.abs(x - act.c[0]); a.h = Math.abs(y - act.c[1]); }
    }
    draw();
  });
  const end = () => {
    if (!act) return; const a = S.list[S.sel], tiny = 5 * S.src.width / st.clientWidth;
    if (act.fresh && a && (a.w < tiny || a.h < tiny)) { S.list.pop(); S.sel = -1; } // just a click on an empty place
    if (JSON.stringify(S.list) !== act.before) { S.past.push(act.before); if (S.past.length > 60) S.past.shift(); }
    act = null; ui();
  };
  st.addEventListener("pointerup", end); st.addEventListener("pointercancel", end);
  function remove() { if (S.sel < 0) return; save(); S.list.splice(S.sel, 1); S.sel = -1; ui(); }
  function undo() { if (!S.past.length) return; S.list = JSON.parse(S.past.pop()); S.sel = -1; ui(); }
  st.addEventListener("keydown", (e) => {
    const a = S.list[S.sel], d = S.src ? S.src.width / 200 : 0, m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(); }
    else if (m && a && a.t !== "brush") { e.preventDefault(); save(); a.x += m[0]; a.y += m[1]; ui(); }
  });
  document.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z" && S.src) { e.preventDefault(); undo(); } });

  /* ---------- faces ---------- */
  /* The finder shrinks what it gets to 128 px, so small faces vanish in a big photo. It looks at the whole photo and then at overlapping parts. */
  async function findFaces() {
    if (S.busy) return; S.busy = true; ui(); PK.msg($("msg"), "Looking for faces. The first time takes a little longer.");
    try {
      const W = S.src.width, H = S.src.height, found = [];
      const look = async (x, y, w, h) => {
        const f = Math.min(1, 640 / Math.max(w, h)), c = PK.canvas(w * f, h * f); PK.draw(c.getContext("2d"), S.src, x, y, w, h, 0, 0, c.width, c.height);
        (await PK.faces(c)).forEach((b) => found.push({ x: x + b.x / f, y: y + b.y / f, w: b.w / f, h: b.h / f, score: b.score })); await PK.breathe();
      };
      await look(0, 0, W, H);
      for (const n of [2, 4]) {
        const s = Math.min(W, H) / n * 1.3; if (s < 160) break;
        const nx = Math.ceil((W - s) / (s * 0.7)) + 1, ny = Math.ceil((H - s) / (s * 0.7)) + 1;
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) await look(nx > 1 ? i * (W - s) / (nx - 1) : 0, ny > 1 ? j * (H - s) / (ny - 1) : 0, Math.min(s, W), Math.min(s, H));
      }
      const keep = [], over = (a, b) => { const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return w > 0 && h > 0 ? w * h / Math.min(a.w * a.h, b.w * b.h) : 0; };
      found.sort((a, b) => b.score - a.score).forEach((b) => { if (!keep.some((k) => over(k, b) > 0.35)) keep.push(b); });
      const areas = keep.map((b) => ({ t: "oval", x: b.x - b.w * 0.14, y: b.y - b.h * 0.42, w: b.w * 1.28, h: b.h * 1.56 }));
      const fresh = areas.filter((a) => !S.list.some((o) => over(box(o), a) > 0.6)); // pressing twice must not add them twice
      if (fresh.length) { save(); S.list.push(...fresh); S.sel = -1; }
      PK.msg($("msg"), areas.length ? areas.length + (areas.length === 1 ? " face" : " faces") + " found. Check the photo: a small face can be missed, and something else can be marked by mistake." : "No face was found. Mark the area by hand.", areas.length ? "ok" : "err");
    } catch (e) { console.warn(e); PK.msg($("msg"), "The face finder could not start. Mark the area by hand.", "err"); }
    S.busy = false; ui();
  }

  async function open(files) {
    if (S.busy) return; const file = files[0]; PK.msg($("msg"));
    if (!PK.EXT[file.type]) return PK.msg($("msg"), "Use a JPG, PNG or WebP photo. For iPhone HEIC photos, use HEIC to JPG first.", "err");
    try {
      const img = await PK.openImage(file); if (PK.tooBig(img.width, img.height)) throw new Error("This photo is too large for a browser.");
      const c = PK.canvas(img.width, img.height); c.getContext("2d").drawImage(img, 0, 0); PK.close(img);
      if (S.src) S.src.width = S.small.width = 0;
      const k = Math.min(1, 1400 / Math.max(c.width, c.height)), s = PK.canvas(c.width * k, c.height * k); PK.draw(s.getContext("2d"), c, 0, 0, c.width, c.height, 0, 0, s.width, s.height);
      Object.assign(S, { file, src: c, small: s, k: s.width / c.width, list: [], sel: -1, past: [] });
      const v = $("view"); v.width = s.width; v.height = s.height; $("stage").style.width = "min(100%," + Math.round(Math.min(c.width, 600 * c.width / c.height)) + "px)";
      $("work").hidden = false; $("drop").classList.add("pk-small"); ui();
    } catch (e) { PK.msg($("msg"), e.message, "err"); }
  }

  $("faces").addEventListener("click", findFaces); $("undo").addEventListener("click", undo); $("del").addEventListener("click", remove);
  $("none").addEventListener("click", () => { save(); S.list = []; S.sel = -1; ui(); });
  ["br", "str", "col", "inv"].forEach((i) => $(i).addEventListener("input", ui));
  $("run").addEventListener("click", async () => {
    if (S.busy || !S.list.length) return; S.busy = true; ui(); PK.msg($("msg")); await PK.breathe();
    try {
      const t = $("fmt").value === "same" ? S.file.type : $("fmt").value; let c = render(S.src, 1);
      if (t === "image/jpeg") { const j = PK.canvas(c.width, c.height), x = j.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, j.width, j.height); x.drawImage(c, 0, 0); c.width = 0; c = j; }
      PK.download(await PK.toBlob(c, t, 0.94), PK.baseName(S.file.name) + "-blurred." + PK.EXT[t]); c.width = 0;
    } catch (e) { PK.msg($("msg"), e.message, "err"); }
    S.busy = false; ui();
  });
  window.addEventListener("resize", draw);
  PK.picker({ zone: $("drop"), input: $("file"), multiple: false, onFiles: open });
})();
