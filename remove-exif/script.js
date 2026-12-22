"use strict";
(function () {
  const { $ } = PK;
  const LIB = "https://cdn.jsdelivr.net/npm/exifr@7.1.3/dist/full.umd.js";
  const S = { items: [], cur: null, busy: false };

  /* ---------- file parts ---------- */
  const ascii = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));
  function kindOf(b) {
    if (b[0] === 0xFF && b[1] === 0xD8) return "jpg";
    if (b[0] === 0x89 && ascii(b, 1, 3) === "PNG") return "png";
    if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "webp";
    if (ascii(b, 4, 4) === "ftyp" && /hei|hev|mif1|msf1/.test(ascii(b, 8, 24))) return "heic";
    return "";
  }
  const TYPE = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
  const broken = () => new Error("This file is damaged and could not be cleaned.");
  const BLOCK = { 0xE1: "EXIF or XMP", 0xED: "IPTC", 0xEB: "Content credentials", 0xFE: "Comment" };

  /* Smallest possible EXIF part: only the direction of the photo (1 = normal, 2 to 8 = turned or mirrored) */
  const tiff = (o) => [0x4D, 0x4D, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0];

  /* Each cleaner copies the file part by part and leaves the hidden ones out. gone = names of what was left out. */
  function cleanJpg(b, turn) {
    const keep = [b.subarray(0, 2)], gone = new Set(); let i = 2, put = false;
    const addTurn = () => { if (put || !(turn > 1)) return; put = true; const t = tiff(turn), n = t.length + 8; keep.push(new Uint8Array([0xFF, 0xE1, n >> 8, n & 255, 0x45, 0x78, 0x69, 0x66, 0, 0].concat(t))); };
    for (;;) {
      if (i + 1 >= b.length) { if (keep.length < 3) throw broken(); break; }
      if (b[i] !== 0xFF) throw broken();
      const m = b[i + 1];
      if (m === 0xFF) { i++; continue; }
      if (m === 0xD9) { keep.push(b.subarray(i, i + 2)); if (b.length - i - 2 > 64) gone.add("Extra pictures or video at the end"); break; } // anything after the end mark is not part of the photo
      if (m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { keep.push(b.subarray(i, i + 2)); i += 2; continue; }
      const len = b[i + 2] << 8 | b[i + 3]; let end = i + 2 + len; if (len < 2 || end > b.length) throw broken();
      const app = m >= 0xE1 && m <= 0xEF, need = m === 0xEE || (m === 0xE2 && ascii(b, i + 4, 11) === "ICC_PROFILE");
      if (m === 0xDA) { // the picture itself: runs until the next real marker
        while (end + 1 < b.length && !(b[end] === 0xFF && b[end + 1] !== 0 && b[end + 1] !== 0xFF && !(b[end + 1] >= 0xD0 && b[end + 1] <= 0xD7))) end++;
        if (end + 1 >= b.length) end = b.length;
      }
      if ((app && !need) || m === 0xFE) gone.add(BLOCK[m] || "Camera maker data");
      else { if (m !== 0xE0) addTurn(); keep.push(b.subarray(i, end)); }
      i = end;
    }
    return { parts: keep, gone };
  }
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
  function pngPart(name, data) {
    const p = new Uint8Array(data.length + 12), v = new DataView(p.buffer); v.setUint32(0, data.length); for (let i = 0; i < 4; i++) p[4 + i] = name.charCodeAt(i); p.set(data, 8);
    let c = ~0; for (let i = 4; i < p.length - 4; i++) c = CRC[(c ^ p[i]) & 255] ^ (c >>> 8); v.setUint32(p.length - 4, ~c >>> 0); return p;
  }
  function cleanPng(b, turn) {
    const v = new DataView(b.buffer, b.byteOffset, b.length), keep = [b.subarray(0, 8)], gone = new Set(), drop = { tEXt: "Text notes", zTXt: "Text notes", iTXt: "Text notes or XMP", eXIf: "EXIF", tIME: "Date", caBX: "Content credentials" }; let i = 8, ended = false;
    while (i + 12 <= b.length) {
      const n = v.getUint32(i), t = ascii(b, i + 4, 4), end = i + 12 + n; if (end > b.length) throw broken();
      if (drop[t]) gone.add(drop[t]); else keep.push(b.subarray(i, end));
      if (t === "IHDR" && turn > 1) keep.push(pngPart("eXIf", new Uint8Array(tiff(turn))));
      i = end; if (t === "IEND") { ended = true; break; }
    }
    if (!ended) throw broken(); if (b.length - i > 16) gone.add("Extra data at the end");
    return { parts: keep, gone };
  }
  function webpParts(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.length), out = []; let i = 12;
    while (i + 8 <= b.length) { const n = v.getUint32(i + 4, true), end = i + 8 + n + (n & 1); if (i + 8 + n > b.length) throw broken(); out.push({ t: ascii(b, i, 4), d: b.subarray(i + 8, i + 8 + n), all: b.subarray(i, Math.min(end, b.length)) }); i = end; }
    return out;
  }
  function cleanWebp(b, turn) {
    const gone = new Set(), keep = []; let head = null;
    webpParts(b).forEach((p) => {
      if (p.t === "EXIF") gone.add("EXIF"); else if (p.t === "XMP ") gone.add("XMP"); else if (!/^(VP8[ LX]|ALPH|ANIM|ANMF|ICCP)$/.test(p.t)) gone.add("Other data");
      else if (p.t === "VP8X") { head = p.all.slice(); head[8] &= ~0x0C; keep.push(head); } else keep.push(p.all);
    });
    if (turn > 1 && head) { const t = tiff(turn); head[8] |= 8; keep.push(new Uint8Array([0x45, 0x58, 0x49, 0x46, t.length, 0, 0, 0].concat(t))); }
    const size = keep.reduce((a, p) => a + p.length, 4), h = new Uint8Array(12); h.set(b.subarray(0, 12)); new DataView(h.buffer).setUint32(4, size, true);
    return { parts: [h].concat(keep), gone };
  }
  const CLEAN = { jpg: cleanJpg, png: cleanPng, webp: cleanWebp };

  /* ---------- reading ---------- */
  async function read(b, kind) {
    await PK.loadScript(LIB); let src = b;
    if (kind === "webp") { // the reader does not know WebP, but the EXIF part inside is the usual kind
      const p = webpParts(b).find((x) => x.t === "EXIF"); if (!p) return {}; src = ascii(p.d, 0, 4) === "Exif" ? p.d.slice(6) : p.d.slice();
    }
    try { return (await window.exifr.parse(src, { tiff: true, ifd0: true, exif: true, gps: true, xmp: true, iptc: true, icc: false, jfif: false, ihdr: false, interop: false, makerNote: false, userComment: true, reviveValues: true, translateValues: true })) || {}; }
    catch (e) { console.warn(e); return {}; }
  }
  async function turnOf(b, kind) { if (kind === "webp") { const p = webpParts(b).find((x) => x.t === "EXIF"); if (!p) return 1; b = ascii(p.d, 0, 4) === "Exif" ? p.d.slice(6) : p.d.slice(); } try { return (await window.exifr.orientation(b)) || 1; } catch (e) { return 1; } }

  const two = (n) => String(n).padStart(2, "0");
  function show(v) {
    if (v instanceof Date) return isNaN(v) ? "" : v.getFullYear() + "-" + two(v.getMonth() + 1) + "-" + two(v.getDate()) + " " + two(v.getHours()) + ":" + two(v.getMinutes()) + ":" + two(v.getSeconds());
    if (v == null) return ""; if (typeof v === "number") return String(+v.toFixed(5));
    if (ArrayBuffer.isView(v)) return v.length > 24 ? v.length + " bytes" : Array.from(v).join(", ");
    if (typeof v === "object") { const s = v.value != null ? String(v.value) : JSON.stringify(v); return s.length > 300 ? s.slice(0, 300) + "…" : s; }
    const s = String(v).replace(/\0/g, "").trim(); return s.length > 300 ? s.slice(0, 300) + "…" : s;
  }
  function main(m) { // the details people care about, in plain words
    const r = [], add = (k, v) => { const s = show(v); if (s) r.push([k, s]); };
    add("Date taken", m.DateTimeOriginal || m.CreateDate || m.DateCreated); add("Last changed", m.ModifyDate);
    add("Camera or phone", [m.Make, m.Model].filter(Boolean).map(show).filter((x, i, a) => !(i === 0 && a[1] && a[1].toLowerCase().startsWith(x.toLowerCase()))).join(" ")); add("Lens", m.LensModel);
    const e = m.ExposureTime, set = [m.FNumber && "f/" + show(m.FNumber), e && (e < 1 ? "1/" + Math.round(1 / e) : show(e)) + " s", m.ISO && "ISO " + show(m.ISO), m.FocalLength && show(m.FocalLength) + " mm"].filter(Boolean); add("Camera settings", set.join(" · "));
    add("Program used", m.Software || m.CreatorTool); add("Author", m.Artist || m.creator || m.Byline); add("Copyright", m.Copyright || m.rights); add("Description", m.ImageDescription || m.description || m.Caption); add("Note", m.UserComment); add("Serial number", m.BodySerialNumber || m.SerialNumber);
    return r;
  }
  const table = (rows) => PK.el("table", { className: "ex-t" }, PK.el("tbody", {}, ...rows.map(([k, v]) => PK.el("tr", {}, PK.el("th", { scope: "row", textContent: k }), PK.el("td", { textContent: v })))));

  function panel() {
    const it = S.cur, box = $("info"); if (!it) return; const out = [PK.el("h2", { textContent: it.file.name })];
    if (it.err) out.push(PK.el("p", { className: "pk-msg err", textContent: it.err }));
    else if (it.out) {
      out.push(PK.el("p", { className: "pk-msg ok", textContent: it.gone.length ? "Clean. Removed: " + it.gone.join(", ") + "." : "There was nothing to remove. The photo was already clean." }));
    } else {
      const m = it.meta, rows = main(m), gps = typeof m.latitude === "number" && isFinite(m.latitude) && isFinite(m.longitude), all = Object.keys(m).filter((k) => !/^(latitude|longitude)$/.test(k)).map((k) => [k, show(m[k])]).filter((r) => r[1]);
      if (gps) {
        const p = m.latitude.toFixed(6) + ", " + m.longitude.toFixed(6);
        out.push(PK.el("div", { className: "ex-warn" }, PK.el("span", {}, PK.el("b", { textContent: "This photo shows where it was taken: " }), p), PK.el("a", { href: "https://www.openstreetmap.org/?mlat=" + m.latitude.toFixed(6) + "&mlon=" + m.longitude.toFixed(6) + "#map=16/" + m.latitude.toFixed(6) + "/" + m.longitude.toFixed(6), target: "_blank", rel: "noopener noreferrer", textContent: "Open on a map" })));
      }
      if (rows.length) out.push(table(rows));
      if (!gps && !all.length) out.push(PK.el("p", { className: "pk-msg", textContent: it.hidden.length ? "No location or camera details, but the file has other hidden parts: " + it.hidden.join(", ") + "." : "No hidden details were found in this photo." }));
      else if (!gps) out.push(PK.el("p", { className: "pk-note", textContent: "No location was found." }));
      if (all.length) out.push(PK.el("details", { className: "ex-more" }, PK.el("summary", { textContent: "Show all " + all.length + " details" }), table(all)));
      if (it.kind === "heic") out.push(PK.el("p", { className: "pk-msg" }, "To get a clean copy of a HEIC photo, use ", PK.el("a", { href: "/heic-to-jpg/", textContent: "HEIC to JPG" }), ". It leaves all of this out."));
    }
    out.slice(1).forEach((n) => { n.style.marginTop = "12px"; }); box.replaceChildren(...out);
  }
  const canClean = (i) => !i.err && i.kind !== "heic";
  function paint() {
    const n = S.items.length, ok = S.items.filter(canClean); $("work").hidden = !n; if (!n) return;
    $("run").disabled = S.busy || !ok.length; $("run").textContent = ok.length > 1 ? "Clean " + ok.length + " photos (ZIP)" : "Remove hidden data";
    S.items.forEach((i) => {
      const g = typeof i.meta.latitude === "number"; i.li.classList.toggle("on", n > 1 && i === S.cur);
      i.mt.className = "mt" + (i.err || (g && !i.out) ? " err" : i.out ? " ok" : ""); i.mt.textContent = i.err || (i.out ? "Clean · " + PK.fmtSize(i.out.size) + " (was " + PK.fmtSize(i.file.size) + ")" : g ? "Has a GPS location" : Object.keys(i.meta).length || i.hidden.length ? "Has hidden details" : "No hidden details"); i.dl.hidden = !i.out;
    }); panel();
  }
  const outName = (it) => PK.baseName(it.file.name) + "-clean." + it.kind;

  async function add(files) {
    if (S.busy) return; S.busy = true; let bad = 0; PK.msg($("msg"));
    for (const file of files) {
      const b = new Uint8Array(await file.arrayBuffer()), kind = kindOf(b); if (!kind) { bad++; continue; }
      const it = { file, kind, meta: {}, hidden: [], out: null, gone: [], err: "", mt: PK.el("div"), th: PK.el("button", { type: "button", className: "th", ariaLabel: "Show details of " + file.name, onclick: () => { S.cur = it; paint(); } }) };
      try { it.meta = await read(b, kind); if (CLEAN[kind]) it.hidden = Array.from(CLEAN[kind](b, 1).gone); } catch (e) { it.err = e.message; }
      delete it.meta.errors;
      if (Object.keys(it.meta).join() === "Orientation") { it.meta = {}; it.hidden = it.hidden.filter((h) => !/^EXIF/.test(h)); } // only says which way is up: nothing private
      it.dl = PK.el("button", { type: "button", className: "pk-btn sm", textContent: "Download", ariaLabel: "Download " + file.name, onclick: () => PK.download(it.out, outName(it)) });
      it.li = PK.el("li", { className: "pk-item" }, it.th, PK.el("div", { className: "tx" }, PK.el("div", { className: "nm", textContent: file.name, title: file.name }), it.mt), it.dl,
        PK.el("button", { type: "button", className: "pk-x", textContent: "×", ariaLabel: "Remove " + file.name, onclick: () => { if (S.busy) return; S.items = S.items.filter((x) => x !== it); it.li.remove(); if (S.cur === it) S.cur = S.items[0] || null; paint(); } }));
      $("list").append(it.li); S.items.push(it); if (!S.cur || !S.items.includes(S.cur)) S.cur = it; paint();
      if (kind !== "heic") try { const img = await PK.openImage(file), s = Math.min(img.width, img.height), t = PK.canvas(108, 108); PK.draw(t.getContext("2d"), img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 108, 108); PK.close(img); it.th.style.backgroundImage = "url(" + t.toDataURL("image/jpeg", 0.8) + ")"; } catch (e) { /* the row works without a small picture */ }
    }
    S.busy = false; paint();
    if (bad) PK.msg($("msg"), bad + (bad === 1 ? " file was" : " files were") + " skipped. Use JPG, PNG, WebP or HEIC photos.", "err");
  }
  $("run").addEventListener("click", async () => {
    if (S.busy) return; S.busy = true; PK.msg($("msg")); const todo = S.items.filter(canClean), done = [];
    for (const it of todo) {
      try {
        const b = new Uint8Array(await it.file.arrayBuffer()), turn = await turnOf(b, it.kind), r = CLEAN[it.kind](b, turn), blob = new Blob(r.parts, { type: TYPE[it.kind] });
        const left = Object.keys(await read(new Uint8Array(await blob.arrayBuffer()), it.kind)).filter((k) => !/^(Orientation|errors)$/.test(k)); // read the new file again: nothing else may be left
        if (left.length) throw new Error("Some details could not be removed from this photo: " + left.slice(0, 4).join(", ") + ".");
        it.out = blob; it.gone = Array.from(r.gone); done.push(it);
      } catch (e) { it.err = e.message; }
      paint(); await PK.breathe();
    }
    S.busy = false; paint();
    try { if (done.length === 1) PK.download(done[0].out, outName(done[0])); else if (done.length) await PK.zip(done.map((i) => ({ name: outName(i), blob: i.out })), "clean-photos.zip"); } catch (e) { PK.msg($("msg"), e.message, "err"); }
  });
  $("clear").addEventListener("click", () => { if (S.busy) return; S.items = []; S.cur = null; $("list").replaceChildren(); PK.msg($("msg")); paint(); });
  PK.picker({ zone: $("drop"), input: $("file"), onFiles: add });
})();
