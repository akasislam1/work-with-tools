"use strict";
(function () {
  const { $ } = PK, S = { file: null, bytes: null, n: 0, out: null, run: 0 }, GRID = { 2: [1, 2], 3: [1, 3], 4: [2, 2], 6: [2, 3], 8: [2, 4], 9: [3, 3], 16: [4, 4] };
  const later = PK.debounce(make, 250), num = PK.seg($("num"), later);

  async function build(want) {
    const L = await PDFK.lib(), src = await PDFK.edit(S.bytes), out = await L.PDFDocument.create(), all = src.getPages(), k = +num.get(), gap = +$("gap").value, edge = +$("edge").value; try { src.getForm().flatten(); } catch (e) { console.warn(e); /* the form cannot be flattened, so it is left out */ }
    const info = want.map((n) => { const p = all[n - 1], c = p.getCropBox(), m = p.getMediaBox(), x = Math.max(c.x, m.x), y = Math.max(c.y, m.y), w = Math.min(c.x + c.width, m.x + m.width) - x, h = Math.min(c.y + c.height, m.y + m.height) - y, r = ((p.getRotation().angle % 360) + 360) % 360; return { p, x, y, w, h, r, W: r % 180 ? h : w, H: r % 180 ? w : h }; });
    const [pw, ph] = $("paper").value.split(",").map(Number), fit = (side, cols, rows) => { const w = side ? ph : pw, h = side ? pw : ph, cw = (w - 2 * edge - gap * (cols - 1)) / cols, ch = (h - 2 * edge - gap * (rows - 1)) / rows; return { w, h, cols, rows, cw, ch, k: Math.min(cw / info[0].W, ch / info[0].H) }; };
    const [a, b] = GRID[k], t = $("turn").value, best = [].concat(...[false, true].filter((s) => t === "auto" || (t === "l") === s).map((s) => [fit(s, a, b), fit(s, b, a)])).sort((q, r) => r.k - q.k)[0]; // the way in which the pages are largest
    const form = await Promise.all(info.map((i) => i.p.node.Contents() ? out.embedPage(i.p, { left: i.x, bottom: i.y, right: i.x + i.w, top: i.y + i.h }) : null)), list = $("same").checked ? [].concat(...info.map((_, i) => Array(k).fill(i))) : info.map((_, i) => i), o = $("order").value; let sheet;
    list.forEach((i, n) => {
      const q = n % k; if (!q) sheet = out.addPage([best.w, best.h]); let col = o === "col" ? Math.floor(q / best.rows) : q % best.cols; const row = o === "col" ? q % best.rows : Math.floor(q / best.cols); if (o === "rtl") col = best.cols - 1 - col;
      const f = info[i], z = Math.min(best.cw / f.W, best.ch / f.H), w = f.W * z, h = f.H * z, x = edge + col * (best.cw + gap) + (best.cw - w) / 2, y = best.h - edge - (row + 1) * best.ch - row * gap + (best.ch - h) / 2;
      const at = { 0: [x, y, 0], 90: [x, y + h, -90], 180: [x + w, y + h, 180], 270: [x + w, y, 90] }[f.r] || [x, y, 0]; if (form[i]) sheet.drawPage(form[i], { x: at[0], y: at[1], xScale: z, yScale: z, rotate: L.degrees(at[2]) });
      if ($("line").checked) sheet.drawRectangle({ x, y, width: w, height: h, borderWidth: 0.6, borderColor: L.rgb(0.55, 0.6, 0.7) });
    });
    return out.save();
  }
  async function make() {
    if (!S.bytes) return; const me = ++S.run, want = PDFK.pages($("range").value, S.n); $("run").disabled = true; S.out = null; if (!want || !want.length) { $("cap").textContent = "Type pages like 1-3, 5. This PDF has " + S.n + "."; return; } $("cap").textContent = "Making the sheets…";
    try {
      const b = await build(want); if (me !== S.run) return; const d = await PDFK.open(b), list = []; for (let i = 1; i <= Math.min(d.numPages, 10); i++) { const p = await d.getPage(i), v = p.getViewport({ scale: 1 }), c = await PDFK.render(p, 1200 / Math.max(v.width, v.height)); if (me !== S.run) { d.destroy(); return; } c.style.width = "min(100%," + Math.round(620 * v.width / Math.max(v.width, v.height)) + "px)"; c.setAttribute("role", "img"); c.setAttribute("aria-label", "Sheet " + i); list.push(c); }
      $("cap").textContent = want.length + (want.length === 1 ? " page on " : " pages on ") + d.numPages + (d.numPages === 1 ? " sheet" : " sheets") + (d.numPages > 10 ? ". The first 10 are shown." : ""); d.destroy(); $("pages").replaceChildren(...list); S.out = b; $("run").disabled = false; PK.msg($("msg"));
    } catch (e) { if (me !== S.run) return; console.warn(e); $("cap").textContent = ""; PK.msg($("msg"), e.message, "err"); }
  }
  ["paper", "turn", "order", "gap", "edge", "line", "same", "range"].forEach((i) => $(i).addEventListener("input", later));
  $("run").addEventListener("click", () => { if (S.out) PK.download(new Blob([S.out], { type: "application/pdf" }), PK.baseName(S.file.name) + "-" + num.get() + "-per-sheet.pdf"); });
  $("clear").addEventListener("click", () => { S.run++; S.file = S.bytes = S.out = null; $("range").value = ""; $("work").hidden = true; $("pages").replaceChildren(); $("drop").classList.remove("pk-small"); PK.msg($("msg")); });
  PK.picker({ zone: $("drop"), input: $("file"), multiple: false, paste: false, onFiles: async (f) => {
    PK.msg($("msg")); if (!PDFK.isPdf(f[0])) return PK.msg($("msg"), "Choose a PDF file.", "err");
    try { const b = new Uint8Array(await f[0].arrayBuffer()), d = await PDFK.open(b); S.n = d.numPages; d.destroy(); S.file = f[0]; S.bytes = b; $("range").value = ""; $("work").hidden = false; $("drop").classList.add("pk-small"); $("pages").replaceChildren(); await make(); } catch (e) { PK.msg($("msg"), e.message, "err"); }
  } });
})();
