/* Shared helpers for the newer PDF tools (PDF to Text, Text to PDF, Redact PDF, PDF Metadata). Loaded after photo-kit.js. */
window.PDFK = (function () {
  "use strict";
  const JS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/", LIB = "https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js", DATA = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/";
  const isPdf = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
  const LOCKED = "This PDF has a password. Remove it first with Protect & Unlock PDF.", BROKEN = "This PDF could not be opened. It may be damaged.";

  async function lib() { await PK.loadScript(LIB); return window.PDFLib; }

  /* For reading and drawing pages. bytes is copied, because pdf.js takes it away. */
  async function open(bytes) {
    await PK.loadScript(JS + "pdf.min.js"); const p = window.pdfjsLib; p.GlobalWorkerOptions.workerSrc = JS + "pdf.worker.min.js";
    try { return await p.getDocument({ data: new Uint8Array(bytes).slice(), cMapUrl: DATA + "cmaps/", cMapPacked: true, standardFontDataUrl: DATA + "standard_fonts/", isEvalSupported: false }).promise; }
    catch (e) { console.warn(e); throw new Error(e && e.name === "PasswordException" ? LOCKED : BROKEN); }
  }
  /* For changing a PDF */
  async function edit(bytes) {
    const L = await lib();
    try { return await L.PDFDocument.load(bytes, { updateMetadata: false }); }
    catch (e) { console.warn(e); throw new Error(/encrypt/i.test(e && e.message) ? LOCKED : BROKEN); }
  }
  async function render(page, scale) {
    const v = page.getViewport({ scale }), c = PK.canvas(v.width, v.height), x = c.getContext("2d"); x.fillStyle = "#ffffff"; x.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: x, viewport: v }).promise; return c;
  }
  /* "1-3, 5" -> [1, 2, 3, 5]. Empty means every page. null means it could not be read. */
  function pages(text, n) {
    if (!text.trim()) return Array.from({ length: n }, (_, i) => i + 1); const out = new Set();
    for (const part of text.split(/[,;\s]+(?![-–])/).filter(Boolean)) { const m = /^(\d+)(?:\s*[-–]\s*(\d*))?$/.exec(part.trim()); if (!m) return null; const a = +m[1], b = m[2] === undefined ? a : m[2] ? +m[2] : n; if (a < 1 || b < a || a > n) return null; for (let i = a; i <= Math.min(b, n); i++) out.add(i); }
    return Array.from(out).sort((a, b) => a - b);
  }
  /* In Bangla, Hindi and similar scripts one sign on the page can stand for several letters. Good PDFs keep the real letters beside
     the signs as "ActualText", which pdf.js skips. Each of these notes is swapped for a number that pdf.js does report. */
  async function realLetters(bytes) {
    const L = await lib(), doc = await edit(bytes), c = doc.context, notes = [], RE = /<<[^<>]*\/ActualText\s*(<[0-9A-Fa-f\s]*>|\((?:\\[\s\S]|[^\\)])*\))[^<>]*>>\s*BDC/g;
    c.enumerateIndirectObjects().forEach(([ref, o]) => {
      if (!(o instanceof L.PDFRawStream) || o.dict.get(L.PDFName.of("Subtype")) === L.PDFName.of("Image")) return; let raw; try { raw = L.decodePDFRawStream(o).decode(); } catch (e) { return; }
      const t = Array.from({ length: Math.ceil(raw.length / 32768) }, (_, i) => String.fromCharCode.apply(null, raw.subarray(i * 32768, (i + 1) * 32768))).join(""); if (!t.includes("/ActualText")) return;
      const n = t.replace(RE, (_, v) => { notes.push((v[0] === "<" ? L.PDFHexString.of(v.slice(1, -1).replace(/\s/g, "")) : L.PDFString.of(v.slice(1, -1))).decodeText()); return "<</MCID " + (900000 + notes.length - 1) + ">> BDC"; });
      const d = o.dict.clone(c); d.delete(L.PDFName.of("Filter")); d.delete(L.PDFName.of("DecodeParms")); c.assign(ref, L.PDFRawStream.of(d, Uint8Array.from(n, (q) => q.charCodeAt(0))));
    });
    return notes.length ? { bytes: await doc.save({ updateFieldAppearances: false }), notes } : null;
  }
  async function readPages(bytes, notes, tell, gone) {
    const doc = await open(bytes), pages = [];
    for (let n = 1; n <= doc.numPages && !gone(); n++) {
      const p = await doc.getPage(n), v = p.getViewport({ scale: 1 }), c = await p.getTextContent({ includeMarkedContent: !!notes }), U = window.pdfjsLib.Util, out = []; let depth = 0, span = null, space = false;
      c.items.forEach((i) => {
        if (i.type) {
          if (i.type === "endMarkedContent") { depth--; if (span && depth < span.depth) { const g = span.got, last = out[out.length - 1]; if (g.length) { const x = Math.min(...g.map((q) => q.x)); out.push({ s: span.s, x, y: g[0].y, h: g[0].h, w: Math.max(...g.map((q) => q.x + q.w)) - x, up: 0, len: 0 }); } else if (last) last.s += span.s; span = null; } } else { depth++; const m = /_mc(\d+)$/.exec(i.id || ""); if (!span && m && m[1] >= 900000) span = { depth, s: notes[m[1] - 900000], got: [] }; }
          return;
        }
        if (!i.str) return; const m = U.transform(v.transform, i.transform), up = Math.abs(m[1]) > Math.abs(m[0]); const to = span ? span.got : out, q = to[to.length - 1]; if (!i.str.trim()) { if (q && !q.w && !up && Math.abs(q.x - m[4]) < 0.1) q.w = i.width; else space = true; return; } // pdf.js adds these spaces itself; real gaps are measured later
        to.push({ s: i.str.replace(/[\u0000-\u0008\u000b-\u001f]/g, ""), x: m[4], y: v.height - m[5], w: up ? 0 : i.width, h: Math.hypot(m[2], m[3]) || 10, up: up ? Math.sign(m[1]) : 0, len: i.width, sp: space || /^\s/.test(i.str) }); space = false;
      });
      out.forEach((q, k) => { // pdf.js reports no width for a word with joined letters, so it is worked out from the next word
        if (q.w || q.up || !q.s.trim()) return; const r = out[k + 1], row = r && Math.abs(r.y - q.y) < q.h * 0.5 && r.x > q.x; q.s = q.s.trim();
        const guess = q.h * 0.55 * (q.s.match(/\P{M}/gu) || [1]).length, w = row ? r.x - q.x - (r.sp ? q.h * 0.26 : 0) : guess; q.w = w > guess * 2.5 || w <= 0 ? guess : w;
      });
      pages.push(out); p.cleanup(); if (n % 5 === 0) tell(n + " of " + doc.numPages + " pages");
    }
    doc.destroy(); return pages;
  }
  /* All text pieces of all pages: {s: text, x, y: where it starts (points, from the bottom left as the page is shown), w, h, up: 1 or -1 when it runs up or down, len} */
  async function readText(bytes, tell, gone) {
    tell = tell || (() => {}); gone = gone || (() => false); const pages = await readPages(bytes, null, tell, gone);
    if (pages.some((p) => p.some((i) => /[\u0900-\u109f\u1780-\u17ff]/.test(i.s)))) try { const r = await realLetters(bytes); if (r) return await readPages(r.bytes, r.notes, tell, gone); } catch (e) { console.warn(e); /* the first reading is still good */ }
    return pages;
  }
  return { readText, isPdf, lib, open, edit, render, pages };
})();
