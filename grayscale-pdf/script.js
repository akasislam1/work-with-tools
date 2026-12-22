"use strict";
(function () {
  const { $ } = PK, S = { items: [], cur: null, busy: false };
  const mode = PK.seg($("mode"), refresh);

  function gray(c, dark) { // the same light and dark as the eye sees, with darker middle tones if asked
    const x = c.getContext("2d", { willReadFrequently: true }), im = x.getImageData(0, 0, c.width, c.height), d = im.data, k = 1 + dark / 40, map = Uint8Array.from({ length: 256 }, (_, i) => Math.round(255 * Math.pow(i / 255, k)));
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = map[Math.round(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114)]; x.putImageData(im, 0, 0);
  }
  /* A white sheet that only takes the color away ("Saturation") is laid over each page. Text, lines and pictures under it stay as they are. */
  async function build(it, tell) {
    const L = await PDFK.lib(), doc = await PDFK.edit(it.bytes), N = L.PDFName.of, pages = doc.getPages(), pic = mode.get() === "pic"; let src = null;
    const look = (d, k) => { try { return d.lookup(N(k)); } catch (e) { return undefined; } };
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i], an = look(p.node, "Annots"); let extra = false; if (an instanceof L.PDFArray) for (let k = 0; k < an.size(); k++) { const a = an.lookup(k); if (a instanceof L.PDFDict && look(a, "Subtype") !== N("Link")) extra = true; }
      if (!pic && !extra) {
        const gs = p.node.newExtGState("Gray", doc.context.obj({ Type: "ExtGState", BM: "Saturation", ca: 1, SMask: "None" })), m = p.getMediaBox(); // pdf-lib has no name for this mode, so it is written by hand
        p.pushOperators(L.pushGraphicsState(), L.setGraphicsState(gs), L.setFillingGrayscaleColor(1), L.PDFOperator.of("re", [m.x - 10, m.y - 10, m.width + 20, m.height + 20].map((v) => L.PDFNumber.of(v))), L.PDFOperator.of("f"), L.popGraphicsState());
      } else {
        if (!src) src = await PDFK.open(it.bytes); const q = await src.getPage(i + 1), v = q.getViewport({ scale: 1 }), c = await PDFK.render(q, Math.min((pic ? +$("dpi").value : 200) / 72, 6000 / Math.max(v.width, v.height))); gray(c, pic ? +$("dark").value : 0);
        const im = await doc.embedJpg(await (await PK.toBlob(c, "image/jpeg", 0.88)).arrayBuffer()), at = doc.getPages().indexOf(p); doc.removePage(at); doc.insertPage(at, [v.width, v.height]).drawImage(im, { x: 0, y: 0, width: v.width, height: v.height }); c.width = c.height = 0; q.cleanup();
      }
      tell((i + 1) / pages.length); await PK.breathe();
    }
    if (src) src.destroy(); let out = doc;
    if (src) { out = await L.PDFDocument.create({ updateMetadata: false }); (await out.copyPages(doc, doc.getPageIndices())).forEach((p) => out.addPage(p)); if (doc.getTitle()) out.setTitle(doc.getTitle()); } // a copy leaves the old color pages out of the file
    return out.save({ updateFieldAppearances: false });
  }

  let job = 0;
  const preview = PK.debounce(async () => {
    const it = S.cur, me = ++job; if (!it || !it.first) return; const a = it.first, b = $("v2"); if ($("v1").it !== it) { $("v1").width = a.width; $("v1").height = a.height; $("v1").getContext("2d").drawImage(a, 0, 0); $("v1").it = it; }
    const c = PK.canvas(a.width, a.height); c.getContext("2d").drawImage(a, 0, 0); gray(c, mode.get() === "pic" ? +$("dark").value : 0); if (me !== job) return; b.width = c.width; b.height = c.height; b.getContext("2d").drawImage(c, 0, 0);
  }, 60);
  function refresh() {
    const pic = mode.get() === "pic", g = S.items.filter((i) => i.first).length; $("work").hidden = !S.items.length; document.querySelectorAll("[data-on]").forEach((e) => { e.hidden = !pic; }); $("darkV").textContent = +$("dark").value ? $("dark").value + "%" : "Off";
    $("hint").textContent = pic ? "Every page becomes a picture with no color in it. Text cannot be copied." : "Text stays sharp and can be copied."; $("run").disabled = S.busy || !g; $("run").textContent = S.busy ? "Working…" : g > 1 ? "Download " + g + " gray PDFs (ZIP)" : "Download gray PDF"; $("prog").hidden = !S.busy;
    S.items.forEach((i) => { i.li.classList.toggle("on", S.items.length > 1 && i === S.cur); i.mt.className = "mt" + (i.err ? " err" : ""); i.mt.textContent = i.err || (i.first ? i.n + (i.n === 1 ? " page · " : " pages · ") + PK.fmtSize(i.file.size) : "Opening…"); }); preview();
  }
  async function add(files) {
    if (S.busy) return; PK.msg($("msg")); if (files.some((f) => !PDFK.isPdf(f))) PK.msg($("msg"), "Only PDF files can be used here.", "err");
    for (const file of files.filter(PDFK.isPdf)) {
      const it = { file, mt: PK.el("div") }; it.li = PK.el("li", { className: "pk-item" }, PK.el("div", { className: "tx" }, PK.el("div", { className: "nm", textContent: file.name, title: file.name }), it.mt), PK.el("button", { type: "button", className: "pk-btn sm", textContent: "Show", ariaLabel: "Show " + file.name, onclick: () => { if (it.first) { S.cur = it; refresh(); } } }),
        PK.el("button", { type: "button", className: "pk-x", textContent: "×", ariaLabel: "Remove " + file.name, onclick: () => { if (S.busy) return; S.items = S.items.filter((q) => q !== it); it.li.remove(); if (S.cur === it) S.cur = S.items.find((q) => q.first) || null; refresh(); } })); $("list").append(it.li); S.items.push(it); refresh();
      try { it.bytes = new Uint8Array(await file.arrayBuffer()); const d = await PDFK.open(it.bytes), p = await d.getPage(1); it.n = d.numPages; it.first = await PDFK.render(p, 900 / p.getViewport({ scale: 1 }).width); d.destroy(); if (!S.cur) S.cur = it; } catch (e) { it.err = e.message; } refresh();
    }
  }
  $("run").addEventListener("click", async () => {
    if (S.busy) return; S.busy = true; $("bar").style.width = "0"; PK.msg($("msg")); refresh(); const out = [], bad = [], g = S.items.filter((i) => i.first);
    for (let k = 0; k < g.length; k++) try { const b = await build(g[k], (v) => { $("bar").style.width = (k + v) / g.length * 100 + "%"; }); out.push({ name: PK.baseName(g[k].file.name) + "-gray.pdf", blob: new Blob([b], { type: "application/pdf" }) }); } catch (e) { console.warn(e); bad.push(g[k].file.name + ": " + e.message); }
    try { if (out.length === 1) PK.download(out[0].blob, out[0].name); else if (out.length) await PK.zip(out, "gray-pdfs.zip"); } catch (e) { bad.push(e.message); } if (bad.length) PK.msg($("msg"), bad.join(" "), "err"); S.busy = false; refresh();
  });
  $("dpi").addEventListener("input", refresh); $("dark").addEventListener("input", refresh);
  $("clear").addEventListener("click", () => { if (S.busy) return; S.items = []; S.cur = null; $("v1").it = null; $("list").replaceChildren(); PK.msg($("msg")); refresh(); });
  PK.picker({ zone: $("drop"), input: $("file"), paste: false, onFiles: add });
})();
