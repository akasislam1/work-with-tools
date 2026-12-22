"use strict";
(function () {
  const { $ } = PK, DPI = 200, MAX_SIDE = 5000;
  const S = { file: null, bytes: null, doc: null, text: null, n: 1, sizes: [], boxes: [], busy: false, id: 0 }; // a box: {n: page, x, y, w, h} in parts of the page, from the top left
  const color = PK.seg($("color")), stage = $("stage"), view = $("view");

  /* ---------- showing a page ---------- */
  let job = 0;
  async function show() {
    const me = ++job, p = await S.doc.getPage(S.n), v = p.getViewport({ scale: 1 }), c = await PDFK.render(p, PK.clamp(1400 / v.width, 0.5, 3)); if (me !== job) return;
    view.width = c.width; view.height = c.height; view.getContext("2d").drawImage(c, 0, 0); c.width = c.height = 0; view.setAttribute("aria-label", "Page " + S.n); refresh();
  }
  const put = (e, b) => { e.style.left = b.x * 100 + "%"; e.style.top = b.y * 100 + "%"; e.style.width = b.w * 100 + "%"; e.style.height = b.h * 100 + "%"; };
  function refresh() {
    $("work").hidden = !S.doc; if (!S.doc) return; const N = S.doc.numPages, on = new Set(S.boxes.map((b) => b.n));
    stage.querySelectorAll(".rd-box").forEach((e) => e.remove());
    S.boxes.filter((b) => b.n === S.n).forEach((b, i) => { const e = PK.el("button", { type: "button", className: "rd-box", ariaLabel: "Take away box " + (i + 1), onclick: () => { if (S.busy) return; S.boxes = S.boxes.filter((q) => q !== b); refresh(); } }); put(e, b); stage.append(e); });
    $("pos").textContent = "Page " + S.n + " of " + N; $("prev").disabled = S.n < 2 || S.busy; $("next").disabled = S.n >= N || S.busy; $("run").disabled = S.busy || !S.boxes.length; $("run").textContent = S.busy ? "Working…" : "Redact PDF"; $("undo").disabled = S.busy || !S.boxes.length; $("clear").disabled = S.busy; $("prog").hidden = !S.busy;
    ["find", "mail", "phone"].forEach((i) => { $(i).disabled = S.busy; });
    $("info").textContent = S.boxes.length ? S.boxes.length + (S.boxes.length === 1 ? " box on " : " boxes on ") + (on.size === 1 ? "page " + Array.from(on)[0] : on.size + " pages") + ". Pages with a box become pictures." : "No boxes yet.";
  }
  const go = (d) => { const n = PK.clamp(S.n + d, 1, S.doc.numPages); if (n !== S.n) { S.n = n; show(); } };
  $("prev").addEventListener("click", () => go(-1)); $("next").addEventListener("click", () => go(1));

  /* ---------- drawing a box ---------- */
  let drag = null; const at = (e) => { const r = view.getBoundingClientRect(); return [PK.clamp((e.clientX - r.left) / r.width, 0, 1), PK.clamp((e.clientY - r.top) / r.height, 0, 1)]; };
  stage.addEventListener("pointerdown", (e) => { if (S.busy || e.button || e.target.classList.contains("rd-box")) return; e.preventDefault(); const [x, y] = at(e); drag = { x, y, el: PK.el("div", { className: "rd-box rd-new" }) }; stage.append(drag.el); stage.setPointerCapture(e.pointerId); });
  stage.addEventListener("pointermove", (e) => { if (!drag) return; const [x, y] = at(e); drag.b = { n: S.n, x: Math.min(x, drag.x), y: Math.min(y, drag.y), w: Math.abs(x - drag.x), h: Math.abs(y - drag.y) }; put(drag.el, drag.b); });
  ["pointerup", "pointercancel"].forEach((n) => stage.addEventListener(n, (e) => { if (!drag) return; const b = drag.b; drag.el.remove(); drag = null; if (n === "pointerup" && b && b.w > 0.004 && b.h > 0.003) S.boxes.push(b); refresh(); }));

  /* ---------- finding text ---------- */
  const ruler = PK.canvas(1, 1).getContext("2d"); ruler.font = "20px Arial, sans-serif"; const wide = (s) => ruler.measureText(s).width;
  function marks(n, re) {
    const [W, H] = S.sizes[n - 1], items = S.text[n - 1], out = []; let all = "", prev = null; const map = [];
    items.forEach((i) => { // one long text for the page, remembering where each letter came from
      const line = prev && (Math.abs(prev.y - i.y) > prev.h * 0.5 || i.x < prev.x), space = prev && !line && i.x - prev.x - prev.w > i.h * 0.17; if (line || space) { all += line ? "\n" : " "; map.push(null); }
      for (let k = 0; k < i.s.length; k++) map.push([i, k]); all += i.s; prev = i;
    });
    for (const m of all.matchAll(re)) {
      const parts = new Map(); for (let k = m.index; k < m.index + m[0].length; k++) if (map[k]) { const [i, q] = map[k], r = parts.get(i); if (r) r[1] = q + 1; else parts.set(i, [q, q + 1]); }
      parts.forEach(([a, b], i) => {
        let x0, x1, y0, y1; // letter widths are guessed from Arial, so the box gets some extra room
        if (i.up) { x0 = i.x - i.h; x1 = i.x + i.h; y0 = i.up < 0 ? i.y : i.y - i.len; y1 = i.up < 0 ? i.y + i.len : i.y; } else { const t = wide(i.s) || 1, pad = i.h * (a || b < i.s.length ? 0.2 : 0.12); x0 = i.x + i.w * wide(i.s.slice(0, a)) / t - pad; x1 = i.x + i.w * wide(i.s.slice(0, b)) / t + pad; y0 = i.y - i.h * 0.32; y1 = i.y + i.h * 1.02;
          if (i.w < t * i.h / 20 * 0.25) { const row = items.filter((q) => !q.up && Math.abs(q.y - i.y) < i.h * 0.6); x0 = Math.min(...row.map((q) => q.x)) - i.h * 0.2; x1 = Math.max(...row.map((q) => q.x + q.w)) + i.h * 0.2; } } // this PDF gives a wrong width, so the whole line is covered
        x0 = PK.clamp(x0 / W, 0, 1); x1 = PK.clamp(x1 / W, 0, 1); y0 = PK.clamp(1 - y0 / H, 0, 1); y1 = PK.clamp(1 - y1 / H, 0, 1); if (x1 > x0) out.push({ n, x: x0, y: Math.min(y0, y1), w: x1 - x0, h: Math.abs(y1 - y0) });
      });
    }
    return out;
  }
  async function find(re, what) {
    if (S.busy) return; S.busy = true; refresh(); $("found").textContent = "Searching…";
    try {
      if (!S.text) S.text = await PDFK.readText(S.bytes, (t) => { $("found").textContent = "Reading… " + t; }); let k = 0, first = 0; const near = (a, b) => a.n === b.n && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) < 0.002;
      for (let n = 1; n <= S.doc.numPages; n++) marks(n, re).forEach((b) => { k++; first = first || n; if (!S.boxes.some((q) => near(q, b))) S.boxes.push(b); });
      $("found").textContent = k ? "Marked " + k + (k === 1 ? " place" : " places") + ". Check that each box covers the whole text." : S.text.every((p) => !p.length) ? "This PDF has no text to search. It is probably a scan, so draw the boxes by hand." : "Nothing found for " + what + ".";
      if (first && !S.boxes.some((b) => b.n === S.n)) { S.n = first; show(); }
    } catch (e) { $("found").textContent = e.message; }
    S.busy = false; refresh();
  }
  const byWord = () => { const q = $("q").value.trim(); if (q) find(new RegExp(q.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+"), "giu"), "“" + q + "”"); else $("q").focus(); };
  $("find").addEventListener("click", byWord); $("q").addEventListener("keydown", (e) => { if (e.key === "Enter") byWord(); });
  $("mail").addEventListener("click", () => find(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu, "emails"));
  $("phone").addEventListener("click", () => find(/(?<![\d০-৯.,/])(?:\+|\(\+?)?[\d০-৯](?:[ ().-]{0,2}[\d০-৯]){8,14}(?![\d০-৯])/gu, "phone numbers"));

  /* ---------- the new PDF ---------- */
  async function build() {
    const L = await PDFK.lib(), src = await PDFK.edit(S.bytes), out = await L.PDFDocument.create({ updateMetadata: false }), N = L.PDFName.of, dirty = new Set(S.boxes.map((b) => b.n)), flat = new Set(dirty), pages = src.getPages(), look = (d, k) => { try { return d.lookup(N(k)); } catch (e) { return undefined; } };
    /* A page can point to other pages, for example through a link or a form field, and a copy would then bring those pages along, with the text that
       was to be removed. So only web links are kept, and every pointer out of the page is cut. */
    pages.forEach((p, n) => {
      const keep = [], list = look(p.node, "Annots"); if (list instanceof L.PDFArray) for (let i = 0; i < list.size(); i++) { const a = list.lookup(i); if (a instanceof L.PDFDict && look(a, "Subtype") !== N("Link")) flat.add(n + 1); // form fields and comments stay visible, as part of a picture
        const act = a instanceof L.PDFDict && look(a, "A"), uri = act instanceof L.PDFDict && look(act, "URI"); if (uri && a.lookup(N("Rect"))) keep.push(src.context.obj({ Type: "Annot", Subtype: "Link", Rect: a.lookup(N("Rect")), Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: uri } })); }
      const has = p.node.Resources(), box = p.node.MediaBox(), crop = p.node.CropBox(), rot = p.getRotation().angle; // these can come from the parent, so they are written down first
      p.node.keys().forEach((k) => { if (!["Type", "Parent", "Contents", "Resources", "MediaBox", "CropBox", "Rotate", "Group", "UserUnit"].includes(k.decodeText())) p.node.delete(k); });
      if (has) p.node.set(N("Resources"), has); if (box) p.node.set(N("MediaBox"), box); if (crop) p.node.set(N("CropBox"), crop); p.node.set(N("Rotate"), src.context.obj(rot)); if (keep.length) p.node.set(N("Annots"), src.context.obj(keep));
    });
    const clean = pages.map((_, i) => i).filter((i) => !flat.has(i + 1)), copies = clean.length ? await out.copyPages(src, clean) : [];
    for (let i = 0; i < pages.length; i++) {
      if (!flat.has(i + 1)) { out.addPage(copies[clean.indexOf(i)]); continue; }
      const p = await S.doc.getPage(i + 1), v = p.getViewport({ scale: 1 }), c = await PDFK.render(p, Math.min(DPI / 72, MAX_SIDE / Math.max(v.width, v.height))), x = c.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = color.get();
      S.boxes.filter((b) => b.n === i + 1).forEach((b) => { const l = Math.floor(b.x * c.width), t = Math.floor(b.y * c.height); x.fillRect(l, t, Math.ceil((b.x + b.w) * c.width) - l, Math.ceil((b.y + b.h) * c.height) - t); });
      const im = await out.embedJpg(await (await PK.toBlob(c, "image/jpeg", 0.92)).arrayBuffer()), np = out.addPage([v.width, v.height]); np.drawImage(im, { x: 0, y: 0, width: v.width, height: v.height }); c.width = c.height = 0; p.cleanup();
      $("bar").style.width = (i + 1) / pages.length * 100 + "%"; await PK.breathe();
    }
    const bytes = await out.save({ updateFieldAppearances: false }), test = await PDFK.open(bytes); // opened again to be sure that no text is left on the pages with boxes
    for (const n of flat) if ((await (await test.getPage(n)).getTextContent()).items.length) throw new Error("Page " + n + " could not be made safe, so no file was saved.");
    test.destroy(); return bytes;
  }
  $("run").addEventListener("click", async () => {
    if (S.busy || !S.boxes.length) return; S.busy = true; $("bar").style.width = "0"; PK.msg($("msg")); refresh();
    try { const b = await build(); PK.download(new Blob([b], { type: "application/pdf" }), PK.baseName(S.file.name) + "-redacted.pdf"); PK.msg($("msg"), "Done. Open the new PDF and check every page before you share it.", "ok"); } catch (e) { console.warn(e); PK.msg($("msg"), e.message, "err"); }
    S.busy = false; refresh();
  });
  $("undo").addEventListener("click", () => { const b = S.boxes.pop(); if (b && b.n !== S.n) { S.n = b.n; show(); } refresh(); });
  function reset() { if (S.doc) S.doc.destroy(); job++; Object.assign(S, { file: null, bytes: null, doc: null, text: null, n: 1, sizes: [], boxes: [] }); $("q").value = ""; $("found").textContent = "Check every page yourself. Text inside pictures is not found by search."; refresh(); $("drop").classList.remove("pk-small"); }
  $("clear").addEventListener("click", () => { reset(); PK.msg($("msg")); });
  PK.picker({ zone: $("drop"), input: $("file"), multiple: false, paste: false, onFiles: async (f) => {
    if (S.busy) return; PK.msg($("msg")); if (!PDFK.isPdf(f[0])) return PK.msg($("msg"), "Choose a PDF file.", "err"); S.busy = true;
    try {
      const b = new Uint8Array(await f[0].arrayBuffer()), d = await PDFK.open(b), z = []; for (let n = 1; n <= d.numPages; n++) { const v = (await d.getPage(n)).getViewport({ scale: 1 }); z.push([v.width, v.height]); }
      S.busy = false; reset(); Object.assign(S, { file: f[0], bytes: b, doc: d, sizes: z }); $("drop").classList.add("pk-small"); await show();
    } catch (e) { S.busy = false; PK.msg($("msg"), e.message, "err"); }
    S.busy = false; refresh();
  } });
})();
