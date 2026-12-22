"use strict";
(function () {
  const { $, el } = PK, { num } = TK, LIB = "https://cdn.jsdelivr.net/npm/jsbarcode@3.12.3/dist/JsBarcode.all.min.js", PDF = "https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js", NS = "http://www.w3.org/2000/svg", MAX = 1000;
  const FACE = 'Arial,"Noto Sans Bengali","Nirmala UI",Vrinda,sans-serif', pen = document.createElement("canvas").getContext("2d");
  const as = PK.seg($("as"), () => { $("sheet").hidden = as.get() !== "pdf"; label(); });
  const HINT = { CODE128: "English letters, numbers and signs.", EAN13: "12 or 13 digits.", UPC: "11 or 12 digits.", EAN8: "7 or 8 digits.", CODE39: "Capital letters, numbers and - . $ / + % and space.", ITF14: "13 or 14 digits.", ITF: "An even number of digits.", codabar: "Digits and - $ : / . +", MSI10: "Only digits. A last check digit is added.", pharmacode: "A number from 3 to 131070." };
  let list = [];

  /* The last digit of EAN, UPC and ITF-14 */
  const last = (s) => String((10 - s.split("").reverse().reduce((a, c, i) => a + c * (i % 2 ? 1 : 3), 0) % 10) % 10);
  const LONG = { EAN13: 13, UPC: 12, EAN8: 8, ITF14: 14 };
  /* What is wrong with a code, in plain words, or null */
  function check(type, c) {
    if (LONG[type]) { const n = LONG[type]; if (!/^\d+$/.test(c)) return "Only digits work in this kind."; if (c.length !== n && c.length !== n - 1) return "This has " + c.length + " digits. It needs " + (n - 1) + " or " + n + "."; if (c.length === n && last(c.slice(0, -1)) !== c.slice(-1)) return "The last digit should be " + last(c.slice(0, -1)) + "."; return null; }
    if (type === "CODE128") return /^[\x20-\x7e]+$/.test(c) ? c.length > 80 ? "This is too long for a barcode." : null : "Only English letters, numbers and signs work in the bars.";
    if (type === "CODE39") return /^[0-9A-Z\-. $/+%]+$/.test(c) ? null : "Code 39 cannot hold one of these signs.";
    if (type === "ITF") return !/^\d+$/.test(c) ? "Only digits work in this kind." : c.length % 2 ? "This has " + c.length + " digits. It needs an even number, so add a 0 at the start." : null;
    if (type === "codabar") return /^([A-D][0-9\-$:.+/]+[A-D]|[0-9\-$:.+/]+)$/i.test(c) ? null : "Codabar holds only digits and - $ : / . +";
    if (type === "MSI10") return /^\d+$/.test(c) ? null : "Only digits work in this kind."; return /^\d+$/.test(c) && +c >= 3 && +c <= 131070 ? null : "Pharmacode needs a number from 3 to 131070.";
  }
  function rows() {
    const type = $("type").value; return TK.lines($("text").value).map((l) => { const m = /^(.*?)\s*(?:\||\t)\s*(.*)$/.exec(l), code = (m ? m[1] : l).trim().replace(/[০-৯]/g, (c) => c.charCodeAt(0) - 0x9e6); return { code: LONG[type] || type === "ITF" ? code.replace(/[\s-]/g, "") : type === "CODE39" ? code.toUpperCase() : code, name: m ? m[2].replace(/\t/g, " ").trim() : "" }; }).filter((r) => r.code || r.name).slice(0, MAX).map((r) => Object.assign(r, { bad: r.code ? check(type, r.code) : "The code is missing." }));
  }
  /* One barcode as an SVG. The thinnest bar is 2 wide, and the name goes above the bars. */
  function svg(r, clear) {
    const s = document.createElementNS(NS, "svg"), ink = $("ink").value, type = $("type").value, shop = /EAN|UPC/.test(type); let ok = false;
    window.JsBarcode(s, r.code, { format: type, width: 2, height: +$("tall").value, displayValue: $("show").checked, lineColor: ink, background: "transparent", margin: 20, marginTop: 10, marginBottom: 10, fontSize: 20, font: shop ? "monospace" : "Arial", valid: (v) => { ok = v; } });
    if (!ok) throw new Error("bad"); let w = parseFloat(s.getAttribute("width")), h = parseFloat(s.getAttribute("height")), up = 0; const g = document.createElementNS(NS, "g"); while (s.firstChild) g.append(s.firstChild);
    const add = [];
    if (r.name) { let px = 18; const wide = () => { pen.font = "600 " + px + "px " + FACE; return pen.measureText(r.name).width; }; while (px > 11 && wide() > w - 16) px--; let t = r.name; while (t.length > 1 && (pen.font = "600 " + px + "px " + FACE, pen.measureText(t + "…").width > w - 16) && wide() > w - 16) t = t.slice(0, -1); up = px + 10; const x = document.createElementNS(NS, "text"); x.setAttribute("x", w / 2); x.setAttribute("y", px + 6); x.setAttribute("text-anchor", "middle"); x.setAttribute("font-family", FACE.replace(/"/g, "'")); x.setAttribute("font-size", px); x.setAttribute("font-weight", "600"); x.setAttribute("fill", ink); x.textContent = t === r.name ? t : t.trim() + "…"; add.push(x); g.setAttribute("transform", "translate(0," + up + ")"); }
    h = Math.ceil(h + up); w = Math.ceil(w); s.setAttribute("width", w); s.setAttribute("height", h); s.setAttribute("viewBox", "0 0 " + w + " " + h); s.removeAttribute("style"); s.setAttribute("role", "img"); s.setAttribute("aria-label", "Barcode " + r.code);
    if (!clear) { const b = document.createElementNS(NS, "rect"); b.setAttribute("width", w); b.setAttribute("height", h); b.setAttribute("fill", "#ffffff"); s.append(b); } s.append(...add, g); return { node: s, w, h, text: '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(s) };
  }
  async function png(r, clear, times) { const s = svg(r, clear), url = URL.createObjectURL(new Blob([s.text], { type: "image/svg+xml" })); try { const im = new Image(); im.src = url; await im.decode(); const c = PK.canvas(s.w * times, s.h * times), x = c.getContext("2d"); x.imageSmoothingEnabled = false; x.drawImage(im, 0, 0, c.width, c.height); return { blob: await PK.toBlob(c, "image/png"), w: s.w, h: s.h }; } finally { URL.revokeObjectURL(url); } }

  const label = () => { const n = list.filter((r) => !r.bad).length; $("save").disabled = !n; $("save").textContent = as.get() === "pdf" ? "Download PDF" : n > 1 ? "Download " + num(n) + " as ZIP" : "Download " + as.get().toUpperCase(); };
  async function draw() {
    $("tallV").textContent = $("tall").value; $("hint").textContent = HINT[$("type").value];
    try { await PK.loadScript(LIB); } catch (e) { return PK.msg($("msg"), e.message, "err"); }
    list = rows(); const v = $("view"), all = TK.lines($("text").value).filter((l) => l.trim()).length; v.textContent = ""; v.classList.toggle("one", list.length === 1);
    list.forEach((r) => { if (!r.bad) try { r.node = svg(r, false).node; } catch (e) { r.bad = "This cannot be made into this kind of barcode."; } });
    const bad = list.filter((r) => r.bad), show = list.slice(0, 24); show.forEach((r) => v.append(el("figure", {}, r.bad ? el("span", { className: "bad", textContent: (r.code || r.name).slice(0, 60) + ": " + r.bad }) : r.node)));
    $("more").textContent = !list.length ? "Your barcodes show up here." : (list.length > 24 ? "The first 24 of " + num(list.length) + ". " : "") + (bad.length ? num(bad.length) + (bad.length === 1 ? " code has" : " codes have") + " a problem and will be left out" + (list.indexOf(bad[0]) >= 24 ? ", such as " + bad[0].code.slice(0, 40) + ": " + bad[0].bad : ".") : "") + (all > MAX ? " Only the first " + num(MAX) + " lines are used." : "");
    const c = $("ink").value, lum = [1, 3, 5].reduce((a, i, k) => a + parseInt(c.slice(i, i + 2), 16) * [.2126, .7152, .0722][k], 0), red = parseInt(c.slice(1, 3), 16) > 150; $("warn").textContent = lum > 110 ? "These bars are light. Scanners need dark bars." : red ? "Many scanners use red light and cannot see red bars. Choose black, blue or green." : $("clear").checked ? "Put the barcode on a white or very light place, or scanners cannot read it." : ""; label();
  }
  const file = (r) => (r.code.replace(/[^\w.-]+/g, "_").slice(0, 60) || "barcode");

  async function pdf(good) {
    await PK.loadScript(PDF); const { PDFDocument, rgb } = window.PDFLib, doc = await PDFDocument.create(), MM = 72 / 25.4, W = 210 * MM, H = 297 * MM, m = 8 * MM, [cols, down] = $("grid").value.split("x").map(Number), cw = (W - 2 * m) / cols, ch = (H - 2 * m) / down, each = PK.clamp(Math.round(+$("copies").value) || 1, 1, 500); if (good.length * each > 5000) throw new Error("That is more than 5,000 labels. Choose fewer copies."); let page = null, n = 0;
    const lines = () => { if ($("lines").checked) for (let i = 0; i <= Math.max(cols, down); i++) { const o = { thickness: .3, color: rgb(.7, .7, .7) }; if (i <= cols) page.drawLine(Object.assign({ start: { x: m + i * cw, y: m }, end: { x: m + i * cw, y: H - m } }, o)); if (i <= down) page.drawLine(Object.assign({ start: { x: m, y: m + i * ch }, end: { x: W - m, y: m + i * ch } }, o)); } };
    for (const r of good) { const p = await png(r, false, 4), im = await doc.embedPng(await p.blob.arrayBuffer()), k = Math.min((cw - 2 * MM) / p.w, (ch - 3 * MM) / p.h, .25 * MM), w = p.w * k, h = p.h * k; r.thin = 2 * k / MM; for (let i = 0; i < each; i++, n++) { const at = n % (cols * down); if (!at) { page = doc.addPage([W, H]); lines(); } page.drawImage(im, { x: m + (at % cols) * cw + (cw - w) / 2, y: H - m - (Math.floor(at / cols) + 1) * ch + (ch - h) / 2, width: w, height: h }); } if (n % 20 < each) await new Promise((ok) => setTimeout(ok)); }
    PK.download(new Blob([await doc.save()], { type: "application/pdf" }), "barcode-labels.pdf"); const tiny = good.filter((r) => r.thin < .19).length; return num(n) + (n === 1 ? " label" : " labels") + " on " + num(doc.getPageCount()) + (doc.getPageCount() === 1 ? " page" : " pages") + ". Print at “Actual size”." + (tiny ? " Careful: " + num(tiny) + (tiny === 1 ? " barcode has" : " barcodes have") + " very thin bars at this size and may not scan. Choose larger labels or shorter codes." : "");
  }
  $("save").onclick = async () => {
    const good = list.filter((r) => !r.bad), b = $("save"), clear = $("clear").checked, t = as.get(); if (!good.length) return; b.disabled = true; b.textContent = "Working…"; PK.msg($("msg"), "");
    try { if (t === "pdf") PK.msg($("msg"), await pdf(good), "ok"); else { const files = []; for (const r of good) files.push({ name: file(r) + "." + t, blob: t === "svg" ? new Blob([svg(r, clear).text], { type: "image/svg+xml" }) : (await png(r, clear, 4)).blob }); if (files.length === 1) PK.download(files[0].blob, files[0].name); else await PK.zip(files, "barcodes.zip"); } } catch (e) { PK.msg($("msg"), e.message || "The file could not be made.", "err"); } label();
  };
  /* ITEM-0001, ITEM-0002 and so on. EAN and similar kinds count without their last digit, which is worked out again. */
  $("run").onclick = () => { $("runBox").hidden = !$("runBox").hidden; };
  $("runGo").onclick = () => {
    const type = $("type").value; let f = $("from").value.trim(); if (LONG[type] && f.length === LONG[type]) f = f.slice(0, -1); const m = /^(.*?)(\d+)(\D*)$/.exec(f), n = PK.clamp(Math.round(+$("many").value) || 1, 1, MAX); if (!m) return PK.msg($("msg"), "The first one needs a number in it, such as ITEM-0001.", "err"); PK.msg($("msg"), "");
    const a = BigInt(m[2]), out = Array.from({ length: n }, (_, i) => m[1] + String(a + BigInt(i)).padStart(m[2].length, "0") + m[3]), now = $("text").value.trim(); $("text").value = (now && now !== "WWT-10025" ? now + "\n" : "") + out.join("\n"); $("runBox").hidden = true; draw();
  };
  TK.wire(); $("text").addEventListener("input", PK.debounce(draw, 150)); $("tall").addEventListener("input", PK.debounce(draw, 60)); ["type", "show", "ink", "clear"].forEach((i) => $(i).addEventListener("change", draw)); draw();
})();
