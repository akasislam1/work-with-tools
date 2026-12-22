"use strict";
(function () {
  const { $ } = PK;
  const MAX = 12, KEEP = 2400; // photos are kept at 2400 px, which is enough for a 4096 px collage and easy on memory

  /* A layout is a list of frames [x, y, width, height] in parts of the whole */
  function rows(counts, weights) {
    const w = weights || counts.map(() => 1), sum = w.reduce((a, b) => a + b, 0), out = []; let y = 0;
    counts.forEach((n, i) => { const h = w[i] / sum; for (let k = 0; k < n; k++) out.push([k / n, y, 1 / n, h]); y += h; });
    return out;
  }
  const cols = (c, w) => rows(c, w).map(([x, y, a, b]) => [y, x, b, a]);
  const flipX = (l) => l.map(([x, y, w, h]) => [1 - x - w, y, w, h]);
  const big = (n) => { // one large photo with a strip on the right and below
    const k = n / 2, s = 1 / (k + 0), out = [[0, 0, 1 - s, 1 - s]];
    for (let i = 0; i < k; i++) out.push([1 - s, i * s, s, s]);
    for (let i = 0; i < k - 1; i++) out.push([i * s, 1 - s, s, s]);
    return out;
  };
  const LAY = {
    1: [rows([1])],
    2: [cols([1, 1]), rows([1, 1]), cols([1, 1], [2, 1]), cols([1, 1], [1, 2]), rows([1, 1], [2, 1]), rows([1, 1], [1, 2])],
    3: [cols([1, 2]), rows([1, 2]), rows([2, 1]), flipX(cols([1, 2])), cols([1, 1, 1]), rows([1, 1, 1]), cols([1, 2], [2, 1]), rows([1, 2], [2, 1])],
    4: [rows([2, 2]), cols([1, 3], [2, 1]), rows([1, 3], [2, 1]), flipX(cols([1, 3], [2, 1])), rows([1, 2, 1]), cols([1, 2, 1]), cols([1, 1, 1, 1]), rows([1, 1, 1, 1])],
    5: [rows([2, 3]), rows([3, 2]), cols([2, 3]), cols([3, 2]), rows([2, 1, 2]), cols([1, 2, 2], [2, 1, 1]), rows([1, 4], [2, 1])],
    6: [rows([3, 3]), rows([2, 2, 2]), big(6), rows([1, 2, 3]), rows([3, 2, 1]), cols([1, 2, 3])],
    7: [rows([2, 3, 2]), cols([2, 3, 2]), rows([1, 3, 3], [2, 1, 1]), rows([3, 4]), rows([3, 1, 3])],
    8: [rows([4, 4]), rows([2, 2, 2, 2]), big(8), rows([3, 2, 3]), cols([3, 2, 3])],
    9: [rows([3, 3, 3]), rows([1, 4, 4], [2, 1, 1]), rows([4, 1, 4], [1, 2, 1]), rows([2, 3, 4])],
    10: [rows([3, 4, 3]), rows([5, 5]), rows([2, 3, 3, 2]), big(10)],
    11: [rows([4, 3, 4]), rows([3, 3, 3, 2]), cols([4, 3, 4])],
    12: [rows([4, 4, 4]), rows([3, 3, 3, 3]), big(12)]
  };

  const S = { ph: [], lay: 0, sel: -1, over: -1, busy: false, replace: false };

  /* ---------- drawing ---------- */
  function outSize(longest) { const [a, b] = $("shape").value.split(":").map(Number), k = longest / Math.max(a, b); return [Math.round(a * k), Math.round(b * k)]; }
  /* Space, border and corners are set for a 1000 px picture and grow with it, so the download looks like the preview */
  function frames(W, H) {
    const u = Math.max(W, H) / 1000, g = +$("gap").value * u, e = +$("edge").value * u, l = LAY[S.ph.length][S.lay], iw = W - 2 * e, ih = H - 2 * e;
    return l.map(([x, y, w, h]) => { // one space is added to the right and bottom edge, then taken off every frame: all frames stay equal
      const x0 = Math.round(e + x * (iw + g)), y0 = Math.round(e + y * (ih + g));
      return { x: x0, y: y0, w: Math.max(1, Math.round(e + (x + w) * (iw + g) - g) - x0), h: Math.max(1, Math.round(e + (y + h) * (ih + g) - g) - y0) };
    });
  }
  function place(p, f) { // which part of the photo shows in frame f
    const k = Math.max(f.w / p.c.width, f.h / p.c.height) * p.zoom, sw = f.w / k, sh = f.h / k;
    p.x = PK.clamp(p.x, sw / 2 / p.c.width, 1 - sw / 2 / p.c.width); p.y = PK.clamp(p.y, sh / 2 / p.c.height, 1 - sh / 2 / p.c.height);
    return { k, sx: p.x * p.c.width - sw / 2, sy: p.y * p.c.height - sh / 2, sw, sh };
  }
  function path(x, f, r) {
    r = Math.min(r, f.w / 2, f.h / 2); x.beginPath(); x.moveTo(f.x + r, f.y);
    x.arcTo(f.x + f.w, f.y, f.x + f.w, f.y + f.h, r); x.arcTo(f.x + f.w, f.y + f.h, f.x, f.y + f.h, r); x.arcTo(f.x, f.y + f.h, f.x, f.y, r); x.arcTo(f.x, f.y, f.x + f.w, f.y, r); x.closePath();
  }
  function paint(c, fast) {
    const x = c.getContext("2d"), W = c.width, H = c.height, r = +$("round").value * Math.max(W, H) / 1000;
    x.fillStyle = $("color").value; x.fillRect(0, 0, W, H);
    frames(W, H).forEach((f, i) => {
      const p = S.ph[i], a = place(p, f); x.save(); path(x, f, r); x.clip();
      if (fast) { x.imageSmoothingQuality = "medium"; x.drawImage(p.c, a.sx, a.sy, a.sw, a.sh, f.x, f.y, f.w, f.h); } else PK.draw(x, p.c, a.sx, a.sy, a.sw, a.sh, f.x, f.y, f.w, f.h);
      x.restore();
    });
  }
  let raf = 0;
  const draw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; view(); }); };
  function view() {
    if (!S.ph.length) return;
    const v = $("view"), [W, H] = outSize(1200); if (v.width !== W || v.height !== H) { v.width = W; v.height = H; $("stage").style.width = "min(100%," + Math.round(560 * W / H) + "px)"; }
    paint(v, true);
    const x = v.getContext("2d"), fs = frames(W, H), mark = (i, col, dash) => { const f = fs[i]; if (!f) return; x.save(); x.setLineDash(dash); x.lineWidth = 6; x.strokeStyle = col; path(x, { x: f.x + 3, y: f.y + 3, w: f.w - 6, h: f.h - 6 }, +$("round").value * 1.2); x.stroke(); x.restore(); };
    if (S.sel >= 0) mark(S.sel, "#1f4bd8", []);
    if (S.over >= 0) mark(S.over, "#f5a524", [16, 10]);
  }

  /* ---------- panels ---------- */
  function layouts() {
    const L = LAY[S.ph.length] || []; if (S.lay >= L.length) S.lay = 0;
    $("lay").replaceChildren(...L.map((l, i) => {
      const b = PK.el("button", { type: "button", ariaLabel: "Layout " + (i + 1), className: i === S.lay ? "on" : "", onclick: () => { S.lay = i; S.ph.forEach((p) => { p.zoom = 1; p.x = p.y = 0.5; }); refresh(); } });
      b.setAttribute("aria-pressed", i === S.lay);
      b.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true">' + l.map(([x, y, w, h]) => '<rect x="' + (x * 40 + 1) + '" y="' + (y * 40 + 1) + '" width="' + (w * 40 - 2) + '" height="' + (h * 40 - 2) + '" rx="1.5"/>').join("") + "</svg>";
      return b;
    }));
  }
  function refresh() {
    const n = S.ph.length; $("work").hidden = !n; if (!n) { S.sel = -1; return; }
    layouts(); if (S.sel >= n) S.sel = -1; pick(S.sel);
    ["gap", "edge", "round"].forEach((i) => { $(i + "Out").textContent = $(i).value; });
    const [w, h] = outSize(+$("size").value); $("outNote").textContent = w + " × " + h + " pixels, no watermark. Your photos stay on this device.";
    $("run").disabled = n < 2 || S.busy; if (n < 2) $("outNote").textContent = "Add one more photo to make a collage.";
  }
  function pick(i) { S.sel = i; $("one").hidden = i < 0; if (i >= 0) $("zoom").value = Math.round(S.ph[i].zoom * 100); draw(); }

  /* ---------- photos ---------- */
  async function read(file) {
    const img = await PK.openImage(file), f = Math.min(1, KEEP / Math.max(img.width, img.height)), c = PK.canvas(img.width * f, img.height * f);
    PK.draw(c.getContext("2d"), img, 0, 0, img.width, img.height, 0, 0, c.width, c.height); PK.close(img);
    return { c, zoom: 1, x: 0.5, y: 0.5 };
  }
  async function add(files) {
    if (S.busy) return; S.busy = true; PK.msg($("msg")); let bad = 0, extra = 0;
    for (const f of files) {
      if (S.ph.length >= MAX) { extra++; continue; }
      if (!PK.EXT[f.type]) { bad++; continue; }
      try { S.ph.push(await read(f)); } catch (e) { bad++; }
    }
    S.busy = false; S.lay = 0; refresh();
    const t = []; if (bad) t.push(bad + (bad === 1 ? " file was" : " files were") + " skipped. Use JPG, PNG or WebP photos."); if (extra) t.push("A collage holds up to " + MAX + " photos, so " + extra + (extra === 1 ? " was" : " were") + " left out.");
    PK.msg($("msg"), t.join(" "), "err");
  }
  function redo(fn, w, h) { // rotate or flip the selected photo
    const p = S.ph[S.sel]; if (!p) return; const c = PK.canvas(w(p.c), h(p.c)), x = c.getContext("2d"); fn(x, c); x.drawImage(p.c, 0, 0); p.c.width = p.c.height = 0; p.c = c; p.x = p.y = 0.5; draw();
  }

  /* ---------- mouse and touch ---------- */
  const st = $("stage"); let drag = null; const pts = new Map(); let pinch = 0;
  const at = (e) => { const r = $("view").getBoundingClientRect(), v = $("view"); return [(e.clientX - r.left) * v.width / r.width, (e.clientY - r.top) * v.height / r.height]; };
  const hit = ([x, y]) => frames($("view").width, $("view").height).findIndex((f) => x >= f.x && x <= f.x + f.w && y >= f.y && y <= f.y + f.h);
  st.addEventListener("pointerdown", (e) => {
    pts.set(e.pointerId, [e.clientX, e.clientY]); st.setPointerCapture(e.pointerId);
    if (pts.size > 1) { drag = null; S.over = -1; pinch = 0; return; }
    const p = at(e), i = hit(p); pick(i); if (i >= 0) { drag = { i, p, x: S.ph[i].x, y: S.ph[i].y }; st.classList.add("move"); }
  });
  st.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2 && S.sel >= 0) {
      const [a, b] = Array.from(pts.values()), g = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) { S.ph[S.sel].zoom = PK.clamp(S.ph[S.sel].zoom * g / pinch, 1, 4); $("zoom").value = S.ph[S.sel].zoom * 100; draw(); }
      pinch = g; return;
    }
    if (!drag) return;
    const n = at(e), o = hit(n), ph = S.ph[drag.i], f = frames($("view").width, $("view").height)[drag.i], k = place(ph, f).k;
    S.over = o >= 0 && o !== drag.i ? o : -1;
    ph.x = drag.x - (n[0] - drag.p[0]) / k / ph.c.width; ph.y = drag.y - (n[1] - drag.p[1]) / k / ph.c.height; draw();
  });
  const end = (e) => {
    pts.delete(e.pointerId); pinch = 0; st.classList.remove("move");
    if (drag && S.over >= 0 && e.type === "pointerup") {
      const a = drag.i, b = S.over, t = S.ph[a]; S.ph[a] = S.ph[b]; S.ph[b] = t; [S.ph[a], S.ph[b]].forEach((p) => { p.zoom = 1; p.x = p.y = 0.5; }); S.over = -1; pick(b);
    }
    S.over = -1; drag = null; draw();
  };
  st.addEventListener("pointerup", end); st.addEventListener("pointercancel", end);
  st.addEventListener("keydown", (e) => {
    const n = S.ph.length, p = S.ph[S.sel], m = { ArrowLeft: [0.02, 0], ArrowRight: [-0.02, 0], ArrowUp: [0, 0.02], ArrowDown: [0, -0.02] }[e.key];
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick((S.sel + 1) % n); }
    else if (m && p) { e.preventDefault(); p.x += m[0]; p.y += m[1]; draw(); }
  });

  $("zoom").addEventListener("input", () => { if (S.ph[S.sel]) { S.ph[S.sel].zoom = $("zoom").value / 100; draw(); } });
  $("turn").addEventListener("click", () => redo((x, c) => { x.translate(c.width, 0); x.rotate(Math.PI / 2); }, (c) => c.height, (c) => c.width));
  $("flip").addEventListener("click", () => redo((x, c) => { x.translate(c.width, 0); x.scale(-1, 1); }, (c) => c.width, (c) => c.height));
  $("del").addEventListener("click", () => { S.ph.splice(S.sel, 1); S.sel = -1; S.lay = 0; refresh(); });
  $("swap").addEventListener("click", () => $("file2").click());
  $("file2").addEventListener("change", async () => {
    const f = $("file2").files[0], i = S.sel; $("file2").value = ""; if (!f || i < 0) return;
    if (!PK.EXT[f.type]) return PK.msg($("msg"), "Use a JPG, PNG or WebP photo.", "err");
    try { S.ph[i] = await read(f); PK.msg($("msg")); pick(i); } catch (e) { PK.msg($("msg"), e.message, "err"); }
  });
  ["shape", "gap", "edge", "round", "color", "size", "fmt"].forEach((i) => $(i).addEventListener("input", refresh));
  $("clear").addEventListener("click", () => { S.ph.forEach((p) => { p.c.width = p.c.height = 0; }); S.ph = []; PK.msg($("msg")); refresh(); });
  $("run").addEventListener("click", async () => {
    if (S.busy || S.ph.length < 2) return; S.busy = true; $("run").disabled = true; PK.msg($("msg")); await PK.breathe();
    try {
      const [w, h] = outSize(+$("size").value), c = PK.canvas(w, h), t = $("fmt").value; paint(c, false);
      PK.download(await PK.toBlob(c, t, 0.93), "collage-" + w + "x" + h + "." + PK.EXT[t]); c.width = c.height = 0;
    } catch (e) { PK.msg($("msg"), e.message, "err"); }
    S.busy = false; $("run").disabled = false;
  });
  const small = () => $("drop").classList.toggle("pk-small", S.ph.length > 0);
  PK.picker({ zone: $("drop"), input: $("file"), onFiles: async (f) => { await add(f); small(); } });
  $("clear").addEventListener("click", small); $("del").addEventListener("click", small);
})();
