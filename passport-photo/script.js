"use strict";
(function () {
  const { $ } = PK;
  /* mm sizes; head = [shortest, tallest] height in mm from the top of the hair to the chin; px = exact pixels where a form asks for them */
  const DOCS = [
    ["Bangladesh", [
      { n: "Passport or visa", w: 35, h: 45, head: [32, 36] },
      { n: "Online job form", w: 25.4, h: 25.4, px: [300, 300], kb: 100, note: "Many job forms ask for this size. Check yours for the exact limit." },
      { n: "Stamp size", w: 20, h: 25 }]],
    ["India", [
      { n: "Passport", w: 35, h: 45, px: [630, 810], head: [36, 38.2] },
      { n: "Visa or OCI", w: 51, h: 51, head: [25, 35] }]],
    ["USA", [{ n: "Passport or visa", w: 50.8, h: 50.8, px: [600, 600], head: [25.4, 35] }]],
    ["UK", [{ n: "Passport or visa", w: 35, h: 45, head: [29, 34] }]],
    ["Europe", [{ n: "Schengen visa or passport", w: 35, h: 45, head: [32, 36] }]],
    ["Canada", [{ n: "Passport", w: 50, h: 70, head: [31, 36] }]],
    ["Australia", [{ n: "Passport", w: 35, h: 45, head: [32, 36] }]],
    ["Malaysia", [{ n: "Passport or visa", w: 35, h: 50 }]],
    ["China", [{ n: "Passport or visa", w: 33, h: 48, head: [28, 33] }]],
    ["Saudi Arabia", [{ n: "Passport", w: 40, h: 60 }]],
    ["Pakistan", [{ n: "Passport", w: 35, h: 45 }]]
  ];
  const FLAT = [];
  $("doc").append(...DOCS.map(([g, l]) => {
    const o = PK.el("optgroup", { label: g });
    l.forEach((d) => { FLAT.push(d); o.append(PK.el("option", { value: FLAT.length - 1, textContent: g + " · " + d.n + (d.px && !d.head ? " · " + d.px.join(" × ") + " px" : "") })); });
    return o;
  }), PK.el("option", { value: "own", textContent: "My own size" }));

  const DPI = 300, MAXSRC = 3000;
  const S = { file: null, src: null, cut: null, mips: [], bg: "", cx: 0, cy: 0, k: 1, rot: 0, busy: false, job: 0 };
  const unit = PK.seg($("unit"), changedDoc);

  /* The chosen size: millimetres, pixels and where the head should be */
  function doc() {
    let d;
    if ($("doc").value === "own") {
      const a = +$("ow").value, b = +$("oh").value, u = unit.get();
      if (!(a > 0 && b > 0)) return null;
      const f = u === "mm" ? 1 : u === "in" ? 25.4 : 25.4 / DPI;
      d = { w: a * f, h: b * f, px: u === "px" ? [Math.round(a), Math.round(b)] : null };
    } else d = FLAT[+$("doc").value];
    const px = d.px || [Math.round(d.w / 25.4 * DPI), Math.round(d.h / 25.4 * DPI)];
    if (px[0] < 20 || px[1] < 20 || px[0] > 5000 || px[1] > 5000) return null;
    const head = d.head ? (d.head[0] + d.head[1]) / 2 : d.h * 0.72;
    return { w: d.w, h: d.h, px, head, range: d.head, top: (d.h - head) * 0.35, kb: d.kb || 0, note: d.note };
  }

  /* ---------- drawing ---------- */
  function setPicture(c) { // keep half-size copies: a photo shrunk in one jump looks rough
    S.mips.slice(1).forEach((m) => { m.width = m.height = 0; });
    S.mips = [c];
    while (Math.min(c.width, c.height) > 500) {
      const n = PK.canvas(c.width / 2, c.height / 2), x = n.getContext("2d");
      x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, n.width, n.height); S.mips.push(n); c = n;
    }
  }
  /* S.k = photo pixels per millimetre, S.cx/cy = photo point in the middle of the frame */
  function paint(x, W, H, d) {
    const s = W / d.w / S.k; let i = 0;
    while (i + 1 < S.mips.length && s * (S.mips[0].width / S.mips[i + 1].width) <= 1) i++;
    const m = S.mips[i], f = S.src.width / m.width;
    x.save();
    x.fillStyle = S.bg || "#ffffff"; x.fillRect(0, 0, W, H);
    x.translate(W / 2, H / 2); x.rotate(S.rot * Math.PI / 180); x.scale(s * f, s * f); x.translate(-S.cx / f, -S.cy / f);
    x.imageSmoothingQuality = "high"; x.drawImage(m, 0, 0); x.restore();
    const b = +$("light").value;
    if (b) { // a gentle curve, so white stays white and black stays black
      const g = Math.pow(2, -b / 45), lut = new Uint8ClampedArray(256), im = x.getImageData(0, 0, W, H), p = im.data;
      for (let v = 0; v < 256; v++) lut[v] = Math.pow(v / 255, g) * 255;
      for (let j = 0; j < p.length; j += 4) { p[j] = lut[p[j]]; p[j + 1] = lut[p[j + 1]]; p[j + 2] = lut[p[j + 2]]; }
      if (S.bg) { /* the chosen color must not change: it is re-applied in photo() */ }
      x.putImageData(im, 0, 0);
    }
  }
  /* Finished photo. With a new background the person is painted (and brightened) first and the color goes behind it afterwards. */
  function photo(d, W, H) {
    const c = PK.canvas(W, H), x = c.getContext("2d");
    if (!S.bg || !S.cut) { paint(x, W, H, d); return c; }
    const keep = S.bg; S.bg = "rgba(0,0,0,0)"; paint(x, W, H, d); S.bg = keep;
    x.globalCompositeOperation = "destination-over"; x.fillStyle = S.bg; x.fillRect(0, 0, W, H);
    return c;
  }

  let raf = 0;
  const draw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; view(); }); };
  const sheetSoon = PK.debounce(sheetPreview, 200);
  function view() {
    const d = doc(); if (!S.src || !d) return;
    const v = $("view"), W = 760, H = Math.round(W * d.h / d.w), x = v.getContext("2d");
    if (v.width !== W || v.height !== H) { v.width = W; v.height = H; $("stage").style.width = "min(100%," + Math.round(Math.min(380, 480 * d.w / d.h)) + "px)"; }
    x.drawImage(photo(d, W, H), 0, 0);
    if ($("guide").checked) {
      const u = W / d.w, a = d.top * u, b = (d.top + d.head) * u, rx = d.head * u * 0.36;
      [["#ffffff", 5], ["#1f4bd8", 2.5]].forEach(([col, lw]) => {
        x.strokeStyle = col; x.lineWidth = lw; x.setLineDash(lw < 3 ? [14, 9] : []);
        x.globalAlpha = lw < 3 ? 1 : 0.65;
        x.beginPath(); x.moveTo(0, a); x.lineTo(W, a); x.moveTo(0, b); x.lineTo(W, b); x.stroke();
        x.beginPath(); x.ellipse(W / 2, (a + b) / 2, rx, (b - a) / 2, 0, 0, 7); x.stroke();
      });
      x.setLineDash([]); x.globalAlpha = 1;
    }
    sheetSoon();
  }

  /* ---------- position ---------- */
  function limits(d) { const k = Math.min(S.src.width / d.w, S.src.height / d.h); return [k / 8, k * 1.6]; } // most zoomed in, most zoomed out
  function syncZoom() { const [a, b] = limits(doc()); $("zoom").value = Math.round(1000 * Math.log(b / S.k) / Math.log(b / a)); }
  function setK(k, d) { const [a, b] = limits(d); S.k = PK.clamp(k, a, b); }
  function fitStart() {
    const d = doc(); if (!d || !S.src) return;
    S.k = Math.min(S.src.width / d.w, S.src.height / d.h); S.cx = S.src.width / 2; S.cy = S.k * d.h / 2; S.rot = 0;
    $("rot").value = 0; $("rotOut").textContent = "0°"; $("light").value = 0; $("lightOut").textContent = "0"; syncZoom(); draw();
  }
  function move(dx, dy) { // in millimetres of the finished photo
    const r = -S.rot * Math.PI / 180;
    S.cx = PK.clamp(S.cx - (dx * Math.cos(r) - dy * Math.sin(r)) * S.k, 0, S.src.width);
    S.cy = PK.clamp(S.cy - (dx * Math.sin(r) + dy * Math.cos(r)) * S.k, 0, S.src.height);
    draw();
  }
  async function autoPlace() {
    if (S.busy || !S.src) return; busy(true, "Looking for the face. The first time takes a little longer.");
    try {
      const f = Math.min(1, 1000 / Math.max(S.src.width, S.src.height)), c = PK.canvas(S.src.width * f, S.src.height * f);
      c.getContext("2d").drawImage(S.src, 0, 0, c.width, c.height);
      const list = (await PK.faces(c)).sort((a, b) => b.w * b.h - a.w * a.h), d = doc();
      if (!list.length) return PK.msg($("msg"), "No face was found. Move and zoom the photo by hand.", "err");
      const b = list[0], chin = (b.y + b.h * 1.02) / f, crown = (b.y - b.h * 0.54) / f; // the found box runs from the eyebrows' top to the chin
      S.rot = 0; $("rot").value = 0; $("rotOut").textContent = "0°";
      setK((chin - crown) / d.head, d);
      S.cx = (b.x + b.w / 2) / f; S.cy = crown + (d.h / 2 - d.top) * S.k;
      syncZoom(); draw();
      PK.msg($("msg"), list.length > 1 ? "More than one face was found, so the biggest one was used. Check the two lines." : "Placed. Check that the hair and the chin touch the two lines.", "ok");
    } catch (e) { console.warn(e); PK.msg($("msg"), "The face finder could not start. Move and zoom the photo by hand.", "err"); }
    finally { busy(false); }
  }

  /* ---------- new background: MODNet, a small portrait cutout model, on this device ---------- */
  let net = null;
  function loadNet() {
    if (!net) {
      net = (async () => {
        const t = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.0/dist/transformers.min.js");
        t.env.allowLocalModels = false;
        const [model, proc] = await Promise.all([t.AutoModel.from_pretrained("Xenova/modnet", { dtype: "q8", device: "wasm" }), t.AutoProcessor.from_pretrained("Xenova/modnet")]);
        return { t, model, proc };
      })();
      net.catch(() => { net = null; });
    }
    return net;
  }
  async function cutOut() {
    const { t, model, proc } = await loadNet(), w = S.src.width, h = S.src.height;
    const f = Math.min(1, 1024 / Math.min(w, h)), small = PK.canvas(w * f, h * f), sx = small.getContext("2d");
    sx.fillStyle = "#fff"; sx.fillRect(0, 0, small.width, small.height); PK.draw(sx, S.src, 0, 0, w, h, 0, 0, small.width, small.height);
    const raw = new t.RawImage(sx.getImageData(0, 0, small.width, small.height).data, small.width, small.height, 4).rgb();
    const { pixel_values } = await proc(raw), { output } = await model({ input: pixel_values });
    const mh = output.dims[2], mw = output.dims[3], mask = PK.canvas(mw, mh), mx = mask.getContext("2d"), im = mx.createImageData(mw, mh);
    for (let i = 0; i < mw * mh; i++) im.data[i * 4 + 3] = PK.clamp((output.data[i] - 0.08) / 0.86, 0, 1) * 255;
    mx.putImageData(im, 0, 0);
    const c = PK.canvas(w, h), x = c.getContext("2d");
    x.imageSmoothingQuality = "high"; x.drawImage(S.src, 0, 0); x.globalCompositeOperation = "destination-in"; x.drawImage(mask, 0, 0, w, h);
    return c;
  }
  async function setBg(color) {
    if (S.busy || !S.src) return;
    if (color && !S.cut) {
      busy(true, "Cutting out the person. The first time takes a little longer.");
      const job = S.job; await PK.breathe();
      try { const c = await cutOut(); if (job !== S.job) return; S.cut = c; PK.msg($("msg")); }
      catch (e) { console.warn(e); PK.msg($("msg"), "The background could not be changed. Check your internet connection and try again.", "err"); return; }
      finally { busy(false); }
    }
    S.bg = color; setPicture(color ? S.cut : S.src);
    document.querySelectorAll("#bg button").forEach((b) => { const on = b.dataset.c === color; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    draw();
  }
  function busy(on, text) {
    S.busy = on; ["auto", "run", "sheetJpg", "sheetPdf"].forEach((i) => { $(i).disabled = on; });
    if (text) PK.msg($("msg"), text);
  }

  /* ---------- print sheet ---------- */
  function layout(d) {
    const [pw, ph] = $("paper").value.split("x").map(Number), m = 3, gap = 2;
    const fit = (W, H) => { const c = Math.floor((W - 2 * m + gap) / (d.w + gap)), r = Math.floor((H - 2 * m + gap) / (d.h + gap)); return { W, H, c: Math.max(0, c), r: Math.max(0, r), n: Math.max(0, c) * Math.max(0, r) }; };
    const a = fit(pw, ph), b = fit(ph, pw), L = b.n > a.n ? b : a;
    L.gap = gap; L.count = PK.clamp(Math.floor(+$("copies").value) || 1, 1, Math.max(1, L.n));
    return L;
  }
  function sheet(d, dpi) {
    const L = layout(d), u = dpi / 25.4, c = PK.canvas(L.W * u, L.H * u), x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); if (!L.n) return { c, L };
    const pw = Math.round(d.w * u), ph = Math.round(d.h * u), p = photo(d, pw, ph);
    const rows = Math.ceil(L.count / L.c), cols = Math.min(L.c, L.count);
    const x0 = (L.W - (cols * d.w + (cols - 1) * L.gap)) / 2, y0 = (L.H - (rows * d.h + (rows - 1) * L.gap)) / 2;
    x.strokeStyle = "#b9c2d3"; x.lineWidth = Math.max(1, u * 0.12);
    for (let i = 0; i < L.count; i++) {
      const px = Math.round((x0 + (i % L.c) * (d.w + L.gap)) * u), py = Math.round((y0 + Math.floor(i / L.c) * (d.h + L.gap)) * u);
      x.drawImage(p, px, py); x.strokeRect(px - x.lineWidth / 2, py - x.lineWidth / 2, pw + x.lineWidth, ph + x.lineWidth);
    }
    return { c, L };
  }
  function sheetPreview() {
    const d = doc(); if (!S.src || !d) return;
    const { c, L } = sheet(d, 90), v = $("sheet"); v.width = c.width; v.height = c.height; v.getContext("2d").drawImage(c, 0, 0);
    $("copies").max = L.n; $("sheetJpg").disabled = $("sheetPdf").disabled = !L.n || S.busy;
    $("sheetNote").textContent = L.n ? L.count + (L.count === 1 ? " photo" : " photos") + " on the sheet. Up to " + L.n + " fit. Print at 100%, not Fit to page." : "This photo is too big for this paper.";
  }

  /* Writes the dpi into the JPG header, so print programs know the real size */
  async function withDpi(blob, dpi) {
    const b = new Uint8Array(await blob.arrayBuffer());
    if (b[2] === 0xFF && b[3] === 0xE0 && b[6] === 0x4A && b[7] === 0x46) { b[13] = 1; b[14] = b[16] = dpi >> 8; b[15] = b[17] = dpi & 255; }
    return new Blob([b], { type: "image/jpeg" });
  }
  const guard = (fn) => async () => { if (S.busy || !S.src) return; busy(true); PK.msg($("msg")); try { await fn(doc()); } catch (e) { PK.msg($("msg"), e.message, "err"); } finally { busy(false); sheetPreview(); } };
  const base = () => PK.baseName(S.file.name);
  const saveSheet = async (d) => withDpi(await PK.toBlob(sheet(d, DPI).c, "image/jpeg", 0.95), DPI);

  $("run").addEventListener("click", guard(async (d) => {
    if (!d) throw new Error("Type a size between 20 and 5,000 pixels.");
    const c = photo(d, d.px[0], d.px[1]), kb = +$("kb").value, r = kb ? await PK.jpgUnder(c, kb * 1024) : { blob: await PK.toBlob(c, "image/jpeg", 0.95), ok: true };
    PK.download(await withDpi(r.blob, Math.round(d.px[0] / d.w * 25.4)), base() + "-" + d.px[0] + "x" + d.px[1] + ".jpg");
    PK.msg($("msg"), r.ok ? "Saved: " + d.px[0] + " × " + d.px[1] + " px, " + PK.fmtSize(r.blob.size) + "." : "This photo could not get under " + kb + " KB. The smallest version is " + PK.fmtSize(r.blob.size) + ".", r.ok ? "ok" : "err");
  }));
  $("sheetJpg").addEventListener("click", guard(async (d) => PK.download(await saveSheet(d), base() + "-sheet.jpg")));
  $("sheetPdf").addEventListener("click", guard(async (d) => {
    await PK.loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js");
    const L = layout(d), pdf = await window.PDFLib.PDFDocument.create(), im = await pdf.embedJpg(await (await saveSheet(d)).arrayBuffer());
    const pt = 72 / 25.4, page = pdf.addPage([L.W * pt, L.H * pt]); page.drawImage(im, { x: 0, y: 0, width: L.W * pt, height: L.H * pt });
    pdf.catalog.getOrCreateViewerPreferences().setPrintScaling(window.PDFLib.PrintScaling.None); // print dialogs start at 100%
    PK.download(new Blob([await pdf.save()], { type: "application/pdf" }), base() + "-sheet.pdf");
  }));

  /* ---------- controls ---------- */
  function changedDoc() {
    $("own").hidden = $("doc").value !== "own";
    const d = doc();
    if (!d) { $("docNote").textContent = "Type a size between 20 and 5,000 pixels."; $("run").disabled = true; return; }
    $("run").disabled = S.busy;
    $("docNote").textContent = +d.w.toFixed(1) + " × " + +d.h.toFixed(1) + " mm · " + d.px[0] + " × " + d.px[1] + " px." + (d.range ? " Face from hair to chin: " + Math.round(d.range[0]) + " to " + Math.round(d.range[1]) + " mm." : "") + (d.note ? " " + d.note : "");
    if ($("doc").value !== "own") $("kb").value = String(d.kb);
    $("outNote").textContent = "JPG, " + d.px[0] + " × " + d.px[1] + " pixels";
    if (S.src) { const keep = S.head; S.k = keep ? S.k * keep / d.head : S.k; setK(S.k, d); syncZoom(); draw(); }
    S.head = d.head; // the face keeps filling the guide when another document is picked
  }
  $("doc").addEventListener("change", () => { const old = lastDoc; changedDoc(); const d = doc(); if (S.src && d && old) { S.cy += ((d.h / 2 - d.top - d.head / 2) - (old.h / 2 - old.top - old.head / 2)) * S.k; draw(); } lastDoc = d; });
  let lastDoc = null;
  ["ow", "oh"].forEach((i) => $(i).addEventListener("input", changedDoc));
  ["paper", "copies"].forEach((i) => $(i).addEventListener("input", sheetPreview));
  $("guide").addEventListener("change", draw);
  $("light").addEventListener("input", () => { $("lightOut").textContent = $("light").value; draw(); });
  $("rot").addEventListener("input", () => { S.rot = +$("rot").value; $("rotOut").textContent = S.rot + "°"; draw(); });
  $("zoom").addEventListener("input", () => { const d = doc(); if (!d) return; const [a, b] = limits(d); S.k = b * Math.pow(a / b, $("zoom").value / 1000); draw(); });
  $("auto").addEventListener("click", autoPlace); $("reset").addEventListener("click", fitStart);
  document.querySelectorAll("#bg button").forEach((b) => b.addEventListener("click", () => setBg(b.dataset.c)));
  $("bgOwn").addEventListener("change", () => setBg($("bgOwn").value));

  const st = $("stage"), pts = new Map(); let gap = 0;
  const mm = () => { const d = doc(); return d ? d.w / st.clientWidth : 0; };
  st.addEventListener("pointerdown", (e) => { st.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; });
  st.addEventListener("pointermove", (e) => {
    const p = pts.get(e.pointerId); if (!p) return;
    const n = pts.size, dx = (e.clientX - p[0]) / n, dy = (e.clientY - p[1]) / n; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (n === 2) { const [a, b] = Array.from(pts.values()), g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap && g) { setK(S.k * gap / g, doc()); syncZoom(); } gap = g; }
    move(dx * mm(), dy * mm());
  });
  ["pointerup", "pointercancel"].forEach((t) => st.addEventListener(t, (e) => { pts.delete(e.pointerId); gap = 0; }));
  st.addEventListener("wheel", (e) => { e.preventDefault(); setK(S.k * Math.exp(PK.clamp(e.deltaY, -100, 100) / 900), doc()); syncZoom(); draw(); }, { passive: false });
  st.addEventListener("keydown", (e) => {
    const a = { ArrowLeft: [-0.3, 0], ArrowRight: [0.3, 0], ArrowUp: [0, -0.3], ArrowDown: [0, 0.3] }[e.key];
    if (a) { e.preventDefault(); move(a[0], a[1]); }
    else if (e.key === "+" || e.key === "=" || e.key === "-") { e.preventDefault(); setK(S.k * (e.key === "-" ? 1.02 : 0.98), doc()); syncZoom(); draw(); }
  });

  async function open(files) {
    if (S.busy) return; const file = files[0]; PK.msg($("msg"));
    if (!PK.EXT[file.type]) return PK.msg($("msg"), "Use a JPG, PNG or WebP photo. For iPhone HEIC photos, use HEIC to JPG first.", "err");
    try {
      const img = await PK.openImage(file), f = Math.min(1, MAXSRC / Math.max(img.width, img.height)), c = PK.canvas(img.width * f, img.height * f);
      PK.draw(c.getContext("2d"), img, 0, 0, img.width, img.height, 0, 0, c.width, c.height); PK.close(img);
      S.job++; S.file = file; S.src = c; S.cut = null; S.bg = ""; setPicture(c);
      document.querySelectorAll("#bg button").forEach((b) => b.classList.toggle("on", !b.dataset.c));
      $("work").hidden = false; $("drop").classList.add("pk-small"); changedDoc(); lastDoc = doc(); fitStart();
    } catch (e) { PK.msg($("msg"), e.message, "err"); }
  }
  PK.picker({ zone: $("drop"), input: $("file"), multiple: false, onFiles: open });
  changedDoc(); lastDoc = doc();
})();
