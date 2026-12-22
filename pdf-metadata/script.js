"use strict";
(function () {
  const { $ } = PK, TEXT = ["Title", "Author", "Subject", "Keywords", "Creator", "Producer"], DATES = ["CreationDate", "ModDate"], ALL = TEXT.concat(DATES);
  const S = { file: null, bytes: null, was: null, busy: false };
  const two = (n) => String(n).padStart(2, "0"), local = (d) => d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + "T" + two(d.getHours()) + ":" + two(d.getMinutes()) + ":" + two(d.getSeconds());
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function info(doc, L) { // the old-style details
    const r = doc.context.trailerInfo.Info, d = r && doc.context.lookup(r); return d instanceof L.PDFDict ? d : null;
  }
  function xmp(doc, L) { // the newer details, kept as XML
    try { const s = doc.catalog.lookup(L.PDFName.of("Metadata")); return s && s.contents ? new TextDecoder().decode(L.decodePDFRawStream(s).decode()) : ""; } catch (e) { return ""; }
  }
  const TAG = { Title: "dc:title", Author: "dc:creator", Subject: "dc:description", Keywords: "pdf:Keywords", Creator: "xmp:CreatorTool", Producer: "pdf:Producer", CreationDate: "xmp:CreateDate", ModDate: "xmp:ModifyDate" };
  function fromXmp(x, k) {
    try {
      const d = new DOMParser().parseFromString(x.slice(x.indexOf("<x:xmpmeta") < 0 ? x.indexOf("<rdf:RDF") : x.indexOf("<x:xmpmeta")).replace(/<\?xpacket[^>]*\?>[\s\S]*$/, ""), "text/xml"), e = d.getElementsByTagName(TAG[k])[0]; if (e) { const li = Array.from(e.getElementsByTagName("rdf:li"), (n) => n.textContent.trim()); return (li.length ? li.join(", ") : e.textContent).trim(); }
      for (const n of d.getElementsByTagName("rdf:Description")) if (n.hasAttribute(TAG[k])) return n.getAttribute(TAG[k]).trim();
    } catch (e) { /* not readable, so there is nothing to show */ } return "";
  }
  async function readAll(bytes) {
    const L = await PDFK.lib(), doc = await PDFK.edit(bytes), d = info(doc, L), x = xmp(doc, L), v = {};
    TEXT.forEach((k) => { const o = d && d.lookup(L.PDFName.of(k)); v[k] = o && o.decodeText ? o.decodeText().trim() : ""; if (!v[k] && x) v[k] = fromXmp(x, k); });
    DATES.forEach((k) => { const o = d && d.lookup(L.PDFName.of(k)); let t = null; try { t = o && o.decodeDate ? o.decodeDate() : null; } catch (e) { /* a date in an unknown form */ } if (!t && x) t = new Date(fromXmp(x, k)); v[k] = t && !isNaN(t) ? local(t) : ""; });
    const extra = d ? d.keys().map((k) => k.decodeText()).filter((k) => !ALL.includes(k) && k !== "Trapped") : [];
    return { v, x, extra, pages: doc.getPageCount(), ver: (/%PDF-(\d\.\d)/.exec(new TextDecoder("latin1").decode(bytes.slice(0, 1024))) || [])[1] || "" };
  }

  /* All or nothing goes: the old details, the XML copy, and the notes that programs leave on pages and pictures */
  async function save(v) {
    const L = await PDFK.lib(), doc = await PDFK.edit(S.bytes), c = doc.context, N = L.PDFName.of, old = xmp(doc, L), wipe = !v;
    const kill = (dict, key) => { const r = dict.get(N(key)); if (!r) return; dict.delete(N(key)); if (r instanceof L.PDFRef) c.delete(r); };
    const had = info(doc, L); if (wipe) { if (c.trailerInfo.Info instanceof L.PDFRef) c.delete(c.trailerInfo.Info); c.trailerInfo.Info = undefined; }
    if (wipe) c.enumerateIndirectObjects().forEach(([, o]) => { const d = o instanceof L.PDFDict ? o : o.dict; if (d instanceof L.PDFDict && d.get(N("Type")) !== N("Metadata")) { kill(d, "Metadata"); kill(d, "PieceInfo"); } }); else kill(doc.catalog, "Metadata");
    if (wipe) c.enumerateIndirectObjects().forEach(([r, o]) => { if (o.dict && o.dict.get(N("Type")) === N("Metadata")) c.delete(r); });
    if (!wipe) {
      const d = had || c.obj({}); if (!had) c.trailerInfo.Info = c.register(d);
      TEXT.forEach((k) => { if (v[k]) d.set(N(k), L.PDFHexString.fromText(v[k])); else d.delete(N(k)); });
      DATES.forEach((k) => { if (v[k] === S.was.v[k] && d.has(N(k))) return; if (v[k]) d.set(N(k), L.PDFString.fromDate(new Date(v[k]))); else d.delete(N(k)); });
      if (old) { // readers believe the XML copy first, so it must say the same
        const li = (t, s, a) => s ? "<" + t + "><rdf:" + a + "><rdf:li" + (a === "Alt" ? ' xml:lang="x-default"' : "") + ">" + esc(s) + "</rdf:li></rdf:" + a + "></" + t + ">" : "", one = (t, s) => s ? "<" + t + ">" + esc(s) + "</" + t + ">" : "", iso = (s) => s ? new Date(s).toISOString().replace(/\.\d+/, "") : "";
        const pa = (/pdfaid:part(?:>|=")(\d)/.exec(old) || [])[1], pc = (/pdfaid:conformance(?:>|=")([A-Za-z])/.exec(old) || [])[1];
        const xml = '<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/">' +
          li("dc:title", v.Title, "Alt") + li("dc:creator", v.Author, "Seq") + li("dc:description", v.Subject, "Alt") + one("pdf:Keywords", v.Keywords) + one("xmp:CreatorTool", v.Creator) + one("pdf:Producer", v.Producer) + one("xmp:CreateDate", iso(v.CreationDate)) + one("xmp:ModifyDate", iso(v.ModDate)) + one("pdfaid:part", pa) + one("pdfaid:conformance", pc) + '</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';
        doc.catalog.set(N("Metadata"), c.register(c.stream(new TextEncoder().encode(xml), { Type: "Metadata", Subtype: "XML" })));
      }
    }
    return doc.save({ updateFieldAppearances: false, addDefaultPage: false });
  }

  function fill() {
    const w = S.was; ALL.forEach((k) => { $(k).value = w.v[k]; }); $("name").textContent = S.file.name; $("work").hidden = false;
    const rows = [["Pages", w.pages], ["File size", PK.fmtSize(S.file.size)], ["PDF version", w.ver || "Unknown"], ["Second copy (XMP)", w.x ? "Yes" : "No"]]; if (w.extra.length) rows.push(["Other details", w.extra.join(", ")]);
    $("more").replaceChildren(...[].concat(...rows.map(([a, b]) => [PK.el("dt", { textContent: a }), PK.el("dd", { textContent: b })]))); changed();
  }
  const now = () => Object.fromEntries(ALL.map((k) => [k, $(k).value.trim()]));
  function changed() { if (!S.was) return; const v = now(), d = ALL.some((k) => v[k] !== S.was.v[k]); $("run").disabled = $("undo").disabled = !d || S.busy; $("wipe").disabled = S.busy || (!ALL.some((k) => S.was.v[k]) && !S.was.x && !S.was.extra.length); }
  async function work(fn) { if (S.busy) return; S.busy = true; changed(); PK.msg($("msg")); try { await fn(); } catch (e) { console.warn(e); PK.msg($("msg"), e.message, "err"); } S.busy = false; changed(); }
  const give = (v, end, text) => work(async () => { const b = await save(v); PK.download(new Blob([b], { type: "application/pdf" }), PK.baseName(S.file.name) + end + ".pdf"); PK.msg($("msg"), text, "ok"); });
  $("run").addEventListener("click", () => give(now(), "-edited", "Saved. The new PDF is in your downloads."));
  $("wipe").addEventListener("click", () => give(null, "-clean", "All details were removed. The clean PDF is in your downloads."));
  $("undo").addEventListener("click", fill); ALL.forEach((k) => $(k).addEventListener("input", changed));
  $("clear").addEventListener("click", () => $("file").click());
  PK.picker({ zone: $("drop"), input: $("file"), multiple: false, paste: false, onFiles: (f) => work(async () => {
    if (!PDFK.isPdf(f[0])) throw new Error("Choose a PDF file."); const b = new Uint8Array(await f[0].arrayBuffer()), was = await readAll(b); S.file = f[0]; S.bytes = b; S.was = was; fill();
  }) });
})();
