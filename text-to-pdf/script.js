"use strict";
(function () {
  const { $ } = PK, CDN = "https://cdn.jsdelivr.net/npm/", HB = CDN + "harfbuzzjs@1.6.4/dist/";
  const G = (pkg, v, file, bold) => CDN + "@expo-google-fonts/" + pkg + "@" + v + "/" + (bold ? "700Bold/" + file + "_700Bold.ttf" : "400Regular/" + file + "_400Regular.ttf");
  /* [address, does it have a bold one, letters it is for] */
  const FONTS = {
    sans: [(b) => G("noto-sans", "0.4.2", "NotoSans", b), true], serif: [(b) => G("noto-serif", "0.4.2", "NotoSerif", b), true], mono: [(b) => G("noto-sans-mono", "0.4.2", "NotoSansMono", b), false],
    bnsans: [(b) => G("noto-sans-bengali", "0.4.4", "NotoSansBengali", b), true, /[\u0980-\u09ff\u0964\u0965]/], bnserif: [(b) => G("noto-serif-bengali", "0.4.4", "NotoSerifBengali", b), true, /[\u0980-\u09ff\u0964\u0965]/],
    hindi: [(b) => G("noto-sans-devanagari", "0.4.2", "NotoSansDevanagari", b), true, /[\u0900-\u097f\ua8e0-\ua8ff]/], emoji: [(b) => G("noto-emoji", "0.4.8", "NotoEmoji", b), false, /\p{Extended_Pictographic}|[\u{1f1e6}-\u{1f1ff}\u{1f3fb}-\u{1f3ff}\u20e3]/u],
    sym: [(b) => G("noto-sans-symbols", "0.4.1", "NotoSansSymbols", b), false, /[\u2000-\u2bff\u{1f000}-\u{1fbff}]/u], sym2: [(b) => G("noto-sans-symbols-2", "0.4.1", "NotoSansSymbols2", b), false, /[\u2000-\u2bff\u{1f000}-\u{1fbff}]/u]
  };
  const chain = (st) => { const s = $f.get() === "serif"; return [].concat(st.mono ? "mono" : [], s ? "serif" : "sans", s ? "bnserif" : "bnsans", "hindi", "emoji", "sym", "sym2"); };
  const HIDDEN = /[\u200b-\u200f\u2060\ufe00-\ufe0f\ufeff\u00ad]/;

  /* ---------- fonts and letters. HarfBuzz joins the letters, as a browser does. ---------- */
  let hb = null, cutter = null; const faces = {}, waiting = {};
  const NET = "A part of this tool could not be downloaded. Check your internet connection and try again.";
  async function get(url) { let r; try { r = await fetch(url); } catch (e) { throw new Error(NET); } if (!r.ok) throw new Error(NET); return r.arrayBuffer(); }
  function face(key, bold) {
    const b = bold && FONTS[key][1], id = key + (b ? "-b" : ""); if (faces[id]) return faces[id];
    if (!waiting[id]) waiting[id] = get(FONTS[key][0](b)).then((buf) => {
      const f = new hb.Face(new hb.Blob(buf)), font = new hb.Font(f), v = new DataView(buf), t = {}; for (let i = 0; i < v.getUint16(4); i++) { const o = 12 + i * 16; t[String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3))] = v.getUint32(o + 8); }
      const u = v.getUint16(t.head + 18), k = 1000 / u; faces[id] = { id, buf, font, u, has: new Set(f.collectUnicodes()), box: [36, 38, 40, 42].map((o) => Math.round(v.getInt16(t.head + o) * k)), up: Math.round(v.getInt16(t.hhea + 4) * k), down: Math.round(v.getInt16(t.hhea + 6) * k), n: v.getUint16(t.maxp + 4) };
    }).finally(() => { delete waiting[id]; });
    return waiting[id];
  }
  const loaded = (key, bold) => faces[key + (bold && FONTS[key][1] ? "-b" : "")];
  const cover = (f, g) => { for (const c of g) if (!HIDDEN.test(c) && !f.has.has(c.codePointAt(0))) return false; return true; };
  const pieces = window.Intl && Intl.Segmenter ? ((s) => (t) => Array.from(s.segment(t), (q) => q.segment))(new Intl.Segmenter("bn", { granularity: "grapheme" })) : (t) => t.match(/\P{M}[\p{M}\u200c\u200d]*/gu) || [];

  /* Gets every font that this text needs, and no other */
  async function prepare(runs) {
    if (!hb) try { hb = await import(HB + "index.mjs"); } catch (e) { console.warn(e); throw new Error(NET); }
    const miss = new Set();
    for (const st of [{}, { bold: 1 }, { mono: 1 }]) {
      const t = runs.filter((r) => !!r.st.mono === !!st.mono && (st.mono || !!r.st.bold === !!st.bold)).map((r) => r.t).join(""); if (!t) continue; let need = Array.from(new Set(pieces(t.replace(/\s/g, ""))));
      for (const key of chain(st)) { if (!need.length) break; const re = FONTS[key][2]; if (re && !need.some((g) => re.test(g))) continue; await face(key, st.bold); const f = loaded(key, st.bold); need = need.filter((g) => !cover(f, g)); }
      need.forEach((g) => miss.add(g)); await face(chain(st)[0], st.bold);
    }
    return miss;
  }
  let cache = new Map();
  function shape(t, st) { // -> {w: width for size 1, seg: [{f, g: [{id, a, x, y, t}]}]}
    const key = (st.mono ? "m" : st.bold ? "b" : "r") + t; let r = cache.get(key); if (r) return r; const ch = chain(st).map((k) => loaded(k, st.bold)).filter(Boolean), parts = []; r = { w: 0, seg: [] };
    pieces(t).forEach((g) => { const last = parts[parts.length - 1], f = ch.find((c) => cover(c, g)); if (!f) return; if (last && last.f === f) last.t += g; else parts.push({ f, t: g }); });
    parts.forEach((p) => {
      const b = new hb.Buffer(); b.addText(p.t); b.guessSegmentProperties(); hb.shape(p.f.font, b); const inf = b.getGlyphInfos(), pos = b.getGlyphPositions(), k = 1 / p.f.u, joined = /[\u0900-\u0dff]/.test(p.t), at = (i) => joined ? 0 : i.cluster, starts = Array.from(new Set(inf.map(at))).sort((x, y) => x - y), seen = new Set(), wide = {}; inf.forEach((i, n) => { wide[at(i)] = (wide[at(i)] || 0) + pos[n].xAdvance * k; });
      r.seg.push({ f: p.f, t: p.t, joined, g: inf.map((i, n) => { const s = starts.indexOf(at(i)), first = !seen.has(at(i)); seen.add(at(i)); r.w += pos[n].xAdvance * k; return { id: i.codepoint, a: pos[n].xAdvance * k, x: pos[n].xOffset * k, y: pos[n].yOffset * k, t: first ? p.t.slice(at(i), starts[s + 1]) : "", w: first ? wide[at(i)] : 0 }; }) });
    });
    cache.set(key, r); return r;
  }

  /* ---------- the PDF file ---------- */
  const num = (v) => String(Math.round(v * 1000) / 1000), hex4 = (v) => v.toString(16).padStart(4, "0"), rgb = (c) => [1, 3, 5].map((i) => num(parseInt(c.slice(i, i + 2), 16) / 255)).join(" ");
  /* A number is given to each pair of sign and letters. The same sign can then stand for different letters, so copied text is right.
     In Bangla and Hindi the signs are not in the order of the letters, and PDF readers then copy a mess. There a word is drawn as shapes, with the
     whole word as one invisible sign over it, so it can still be selected, copied and searched. */
  function outline(f, id) { // the shape of a sign as PDF drawing commands, for size 1
    const n = (v) => String(Math.round(v / f.u * 1e5) / 1e5), t = f.font.glyphToPath(id).match(/[MLQCZ]|-?[\d.]+/g) || []; let o = "", i = 0, x = 0, y = 0; const g = () => +t[i++];
    while (i < t.length) {
      const c = t[i++]; if (c === "Z") { o += "h\n"; continue; } const p = Array.from({ length: { Q: 4, C: 6 }[c] || 2 }, g), X = p[p.length - 2], Y = p[p.length - 1];
      o += (c === "Q" ? [x + (p[0] - x) * 2 / 3, y + (p[1] - y) * 2 / 3, X + (p[0] - X) * 2 / 3, Y + (p[1] - Y) * 2 / 3, X, Y] : p).map(n).join(" ") + (c === "Q" ? " c\n" : " " + c.toLowerCase() + "\n"); x = X; y = Y;
    }
    return o && o + "f\n";
  }
  function book() {
    const fonts = new Map(), shapes = new Map();
    const code = (f, g) => { let b = fonts.get(f); if (!b) fonts.set(f, b = { name: "F" + (fonts.size + 1), ids: new Map(), list: [] }); const k = g.id + "|" + g.t + "|" + Math.round(g.w * 1000); let c = b.ids.get(k); if (c === undefined) { c = b.list.length + 1; b.ids.set(k, c); b.list.push({ id: g.id, w: Math.round(g.w * 1000), t: g.t }); } return [b, c]; };
    function text(s, x, y, size, color, slant) { // y from the bottom
      let out = "BT " + rgb(color) + " rg\n", px = x;
      s.seg.forEach((q) => {
        if (q.joined) {
          const w = q.g.reduce((a, g) => a + g.a, 0), [b, c] = code(q.f, { id: 0, t: q.t, w }), at = px; let draw = "ET\n";
          q.g.forEach((g) => { const key = q.f.id + "|" + g.id; let o = shapes.get(key); if (!o) shapes.set(key, o = { name: "G" + (shapes.size + 1), d: outline(q.f, g.id) }); if (o.d) draw += "q " + [size, 0, slant ? size * 0.2 : 0, size, px + g.x * size, y + g.y * size].map(num).join(" ") + " cm /" + o.name + " Do Q\n"; px += g.a * size; });
          out += draw + "BT /" + b.name + " " + num(size) + " Tf 3 Tr 1 0 0 1 " + num(at) + " " + num(y) + " Tm <" + hex4(c) + "> Tj 0 Tr\n"; return;
        }
        let name = "", arr = "", rise = 0, start = true, all = ""; const flush = () => { if (arr) all += "[" + arr + "] TJ\n"; arr = ""; };
        q.g.forEach((g) => { const [b, c] = code(q.f, g), w = b.list[c - 1].w; name = b.name; if (Math.abs(g.y - rise) > 0.0005) { flush(); rise = g.y; all += num(rise * size) + " Ts\n"; } if (Math.abs(g.x) > 0.0005) arr += " " + num(-g.x * 1000); arr += "<" + hex4(c) + ">"; const d = (g.a - g.x) * 1000 - w; if (Math.abs(d) > 0.5) arr += " " + num(-d); start = false; }); flush(); if (start) return;
        out += "/" + name + " " + num(size) + " Tf 1 0 " + (slant ? "0.2" : "0") + " 1 " + num(px) + " " + num(y) + " Tm\n" + all + (rise ? "0 Ts\n" : ""); q.g.forEach((g) => { px += g.a * size; });
      });
      return out + "ET\n";
    }
    /* Only the used signs go in the file. Their numbers in the font stay the same. */
    async function cut(f, ids) {
      if (!cutter) cutter = WebAssembly.instantiate(await get(HB + "harfbuzz-subset.wasm"), {}).then((r) => { const x = r.instance.exports; if (x._initialize) x._initialize(); return x; }); const x = await cutter, mem = () => new Uint8Array(x.memory.buffer), src = new Uint8Array(f.buf);
      const p = x.malloc(src.length); mem().set(src, p); const blob = x.hb_blob_create(p, src.length, 2, 0, 0), fc = x.hb_face_create(blob, 0), inp = x.hb_subset_input_create_or_fail(), set = x.hb_subset_input_glyph_set(inp), drop = x.hb_subset_input_set(inp, 3); ids.forEach((i) => x.hb_set_add(set, i));
      ["GSUB", "GPOS", "GDEF", "cmap", "name", "post", "OS/2", "STAT", "DSIG"].forEach((t) => x.hb_set_add(drop, [0, 1, 2, 3].reduce((v, i) => v * 256 + t.charCodeAt(i), 0))); x.hb_subset_input_set_flags(inp, 0x2 | 0x200);
      const sub = x.hb_subset_or_fail(fc, inp), rb = sub && x.hb_face_reference_blob(sub), len = rb ? x.hb_blob_get_length(rb) : 0, at = rb ? x.hb_blob_get_data(rb, 0) : 0, res = len ? mem().slice(at, at + len) : src; if (rb) { x.hb_blob_destroy(rb); x.hb_face_destroy(sub); } x.hb_subset_input_destroy(inp); x.hb_face_destroy(fc); x.hb_blob_destroy(blob); x.free(p); return res;
    }
    async function embed(c) {
      const res = {}, u16 = (s) => Array.from({ length: s.length }, (_, i) => hex4(s.charCodeAt(i))).join(""); let tag = 0;
      for (const [f, b] of fonts) {
        const data = await cut(f, Array.from(new Set(b.list.map((g) => g.id)))), nm = "AAAAA" + String.fromCharCode(65 + tag++ % 26) + "+" + f.id.replace(/\W/g, ""), map = new Uint8Array(b.list.length * 2 + 2); b.list.forEach((g, i) => { map[i * 2 + 2] = g.id >> 8; map[i * 2 + 3] = g.id & 255; });
        const lines = b.list.map((g, i) => "<" + hex4(i + 1) + "> <" + u16(g.t) + ">"), chunks = []; for (let i = 0; i < lines.length; i += 100) chunks.push(Math.min(100, lines.length - i) + " beginbfchar\n" + lines.slice(i, i + 100).join("\n") + "\nendbfchar");
        const cm = "/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /Adobe-Identity-UCS def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange\n" + chunks.join("\n") + "\nendcmap CMapName currentdict /CMap defineresource pop end end";
        const desc = c.register(c.obj({ Type: "FontDescriptor", FontName: nm, Flags: 4, FontBBox: f.box, ItalicAngle: 0, Ascent: f.up, Descent: f.down, CapHeight: 700, StemV: 80, FontFile2: c.register(c.flateStream(data, { Length1: data.length })) }));
        const cid = c.register(c.obj({ Type: "Font", Subtype: "CIDFontType2", BaseFont: nm, CIDSystemInfo: { Registry: window.PDFLib.PDFString.of("Adobe"), Ordering: window.PDFLib.PDFString.of("Identity"), Supplement: 0 }, FontDescriptor: desc, DW: 0, W: [1, b.list.map((g) => g.w)], CIDToGIDMap: c.register(c.flateStream(map)) }));
        res[b.name] = c.register(c.obj({ Type: "Font", Subtype: "Type0", BaseFont: nm, Encoding: "Identity-H", DescendantFonts: [cid], ToUnicode: c.register(c.flateStream(cm)) }));
      }
      const forms = {}; shapes.forEach((o) => { if (o.d) forms[o.name] = c.register(c.flateStream(o.d, { Type: "XObject", Subtype: "Form", BBox: [-3, -3, 5, 5], Resources: {} })); });
      return { Font: res, XObject: forms };
    }
    return { text, embed };
  }

  /* ---------- text -> blocks. A run is {t: letters, st: {bold, it, mono, link, strike}}, or {br: true} ---------- */
  const un = (s) => { const a = document.createElement("textarea"); a.innerHTML = s.replace(/</g, "&lt;"); return a.value; }, bare = (s) => new DOMParser().parseFromString(s, "text/html").body.textContent;
  function inline(list, st, out) {
    (list || []).forEach((k) => {
      if (k.type === "strong") inline(k.tokens, { ...st, bold: 1 }, out); else if (k.type === "em") inline(k.tokens, { ...st, it: 1 }, out); else if (k.type === "del") inline(k.tokens, { ...st, strike: 1 }, out);
      else if (k.type === "link") inline(k.tokens, { ...st, link: /^(https?:|mailto:|tel:)/i.test(k.href) ? k.href : "" }, out); else if (k.type === "image") out.push({ t: "[" + (un(k.text) || "Picture") + "]", st: { ...st, it: 1 } });
      else if (k.type === "codespan") out.push({ t: un(k.text), st: { ...st, mono: 1 } }); else if (k.type === "br") out.push({ br: true, st, t: "" });
      else if (k.type === "html") { if (/^<br/i.test(k.raw)) out.push({ br: true, st, t: "" }); } else if (k.tokens) inline(k.tokens, st, out); else out.push({ t: k.type === "escape" ? un(k.text) : un(k.raw || k.text), st });
    });
    return out;
  }
  function blocks(list) {
    const out = [];
    list.forEach((k) => {
      if (k.type === "heading") out.push({ k: "h", d: k.depth, r: inline(k.tokens, { bold: 1 }, []) }); else if (k.type === "paragraph" || k.type === "text") out.push({ k: "p", r: inline(k.tokens || [k], {}, []), tight: k.type === "text" });
      else if (k.type === "code") out.push({ k: "code", l: k.text.replace(/\t/g, "    ").split("\n").map((t) => ({ t, st: { mono: 1 } })) }); else if (k.type === "blockquote") out.push({ k: "quote", b: blocks(k.tokens) }); else if (k.type === "hr") out.push({ k: "hr" });
      else if (k.type === "list") out.push({ k: "list", loose: k.loose, i: k.items.map((i, n) => ({ m: { t: k.ordered ? (+k.start || (k.start === 0 ? 0 : 1)) + n + "." : "•", st: {} }, task: i.task ? (i.checked ? 2 : 1) : 0, b: blocks(i.tokens.filter((q) => q.type !== "checkbox")) })) });
      else if (k.type === "table") out.push({ k: "table", al: k.align, rows: [k.header.map((c) => inline(c.tokens, { bold: 1 }, []))].concat(k.rows.map((r) => r.map((c) => inline(c.tokens, {}, [])))) });
      else if (k.type === "html") { const t = bare(k.text).trim(); if (t) out.push({ k: "p", r: [{ t, st: {} }] }); }
    });
    return out;
  }
  const allRuns = (b) => [].concat(...b.map((q) => q.r || q.l || (q.b ? allRuns(q.b) : q.i ? [].concat(...q.i.map((i) => [i.m, ...allRuns(i.b)])) : q.rows ? [].concat(...q.rows.map((r) => [].concat(...r))) : [])));

  /* ---------- blocks -> pages ---------- */
  function lines(runs, width, size, keep) { // -> [{w, p: [{s, st, x, z}]}]. keep: spaces are not joined
    const out = []; let l = { w: 0, p: [] }, word = [], ww = 0, gap = null; const z = (st) => st.mono ? size * 0.9 : size, end = () => { out.push(l); l = { w: 0, p: [] }; gap = null; };
    const put = (s, st) => { l.p.push({ s, st, x: l.w, z: z(st) }); l.w += s.w * z(st); };
    const flush = () => {
      if (!word.length) return; const g = gap ? gap.s.w * z(gap.st) : 0; if (l.p.length && l.w + g + ww > width) end(); else if (gap) { put(gap.s, gap.st); } gap = null;
      if (ww > width) word.forEach((q) => pieces(q.t).forEach((c) => { const s = shape(c, q.st); if (l.p.length && l.w + s.w * z(q.st) > width) end(); put(s, q.st); })); else word.forEach((q) => put(q.s, q.st)); word = []; ww = 0; // a word wider than the page is cut
    };
    runs.forEach((r) => {
      if (r.br) { flush(); end(); return; }
      r.t.split(/(\s+)/).forEach((t) => { if (!t) return; if (/^\s/.test(t)) { flush(); if (l.p.length || keep) gap = { s: shape(keep ? " ".repeat(t.replace(/\t/g, "    ").length) : " ", r.st), st: r.st }; } else { const s = shape(t, r.st); word.push({ t, s, st: r.st }); ww += s.w * z(r.st); } });
    });
    flush(); if (l.p.length || !out.length) out.push(l); return out;
  }
  function layout(bl, o) {
    const B = book(), pages = []; let P = null, y = 0; const top = o.m, bottom = o.h - o.m - (o.nums ? 12 : 0), S = o.size, LH = o.lh; const page = () => { P = { ops: "", links: [] }; pages.push(P); y = top; };
    const room = (h) => { if (y + h > bottom + 0.01 && y > top) { page(); return true; } return false; }, rect = (x, t, w, h, c) => { P.ops += rgb(c) + " rg " + [x, o.h - t - h, w, h].map(num).join(" ") + " re f\n"; };
    const INK = "#1b2233", BLUE = "#1f4bd8", GRAY = "#5a6478";
    function drawLine(l, x, t, size, h, color) { // t: top of the line
      const base = t + h / 2 + size * 0.34;
      l.p.forEach((q) => { const w = q.s.w * q.z, c = q.st.link ? BLUE : color || INK; if (q.st.mono && !q.st.block) rect(x + q.x - 1, base - q.z * 0.95, w + 2, q.z * 1.28, "#eef1f7"); P.ops += B.text(q.s, x + q.x, o.h - base, q.z, c, q.st.it); if (q.st.strike) rect(x + q.x, base - q.z * 0.28, w, q.z * 0.055, c); if (q.st.link) { rect(x + q.x, base + q.z * 0.12, w, 0.5, c); P.links.push([x + q.x, o.h - base - q.z * 0.25, x + q.x + w, o.h - base + q.z * 0.8, q.st.link]); } });
    }
    function para(r, x, w, size, c, keep, bars) { const h = size * LH; lines(r, w, size, keep).forEach((l) => { room(h); (bars || []).forEach((b) => rect(b, y, 2.5, h, "#c3d0ec")); drawLine(l, x, y, size, h, c); y += h; }); }
    const space = (h, bars) => { if (y === top) return; if (y + h <= bottom) (bars || []).forEach((b) => rect(b, y, 2.5, h, "#c3d0ec")); y += h; };
    function flow(list, x, w, c, bars, tight) {
      list.forEach((b, n) => {
        const gap = n ? (b.k === "h" ? S * [0, 1.5, 1.4, 1.2, 1, 1, 1][b.d] : tight ? S * 0.15 : S * 0.7) : 0; if (gap) space(gap, bars);
        if (b.k === "h") { const z = S * [0, 2, 1.6, 1.3, 1.12, 1, 0.95][b.d]; room(z * 1.35 + S * LH * 2); const keepLH = z * 1.35; lines(b.r, w, z).forEach((l) => { room(keepLH); (bars || []).forEach((q) => rect(q, y, 2.5, keepLH, "#c3d0ec")); drawLine(l, x, y, z, keepLH, "#0c1a3a"); y += keepLH; }); if (b.d === 1) { y += 4; rect(x, y, w, 0.8, "#c3d0ec"); y += 1; } }
        else if (b.k === "p") para(b.r, x, w, S, c, false, bars);
        else if (b.k === "line") { if (b.r[0].t.trim()) { const ind = /^\s*/.exec(b.r[0].t)[0].replace(/\t/g, "    ").length * shape(" ", {}).w * S; para([{ t: b.r[0].t.trim(), st: {} }], x + Math.min(ind, w / 2), w - Math.min(ind, w / 2), S, c, true); } else space(S * LH * 0.8); }
        else if (b.k === "hr") { room(8); y += 4; rect(x, y, w, 0.8, "#aeb9d0"); y += 4; }
        else if (b.k === "quote") flow(b.b, x + 14, w - 14, GRAY, (bars || []).concat(x));
        else if (b.k === "code") { const z = S * 0.86, h = z * 1.45, pad = 7; room(h + pad * 2); rect(x, y, w, pad, "#f2f5fb"); y += pad; b.l.forEach((r) => lines([{ t: r.t, st: { mono: 1, block: 1 } }], w - pad * 2, z / 0.9, true).forEach((l) => { room(h); rect(x, y, w, h + 0.3, "#f2f5fb"); drawLine(l, x + pad, y, z, h, INK); y += h; })); rect(x, y, w, Math.min(pad, o.h - y), "#f2f5fb"); y += pad; }
        else if (b.k === "list") {
          const ind = Math.max(S * 1.5, ...b.i.map((i) => shape(i.m.t, i.m.st).w * S + S * 0.5)); b.i.forEach((i, k) => {
            if (k) space(b.loose ? S * 0.5 : S * 0.15, bars); room(S * LH); const h = S * LH, my = y, box = S * 0.78;
            if (i.task) { const bx = x + 1, by = o.h - (my + h / 2) - box / 2; P.ops += rgb(GRAY) + " RG 0.9 w " + [bx, by, box, box].map(num).join(" ") + " re S\n"; if (i.task === 2) P.ops += rgb(BLUE) + " RG 1.4 w " + num(bx + box * 0.2) + " " + num(by + box * 0.5) + " m " + num(bx + box * 0.42) + " " + num(by + box * 0.24) + " l " + num(bx + box * 0.82) + " " + num(by + box * 0.78) + " l S\n"; } else drawLine({ p: [{ s: shape(i.m.t, i.m.st), st: i.m.st, x: 0, z: S }] }, x + (i.m.t === "•" ? S * 0.35 : 0), y, S, h, c);
            if (i.b.length) flow(i.b, x + ind, w - ind, c, bars, !b.loose); else y += h;
          });
        } else if (b.k === "table") table(b, x, w, c);
      });
    }
    function table(b, x, w, c) {
      const n = Math.max(...b.rows.map((r) => r.length)), z = S * 0.92, h = z * Math.min(LH, 1.5), pad = 6, m = (r, f) => Math.max(0, ...f(r)), nat = [], min = [];
      for (let i = 0; i < n; i++) { nat[i] = Math.max(...b.rows.map((r) => Math.max(...lines(r[i] || [], 1e6, z).map((l) => l.w)))) + pad * 2 + 1; min[i] = Math.min(w / n, Math.max(...b.rows.map((r) => m(r[i] || [], (q) => q.map((k) => Math.max(0, ...k.t.split(/\s+/).map((t) => t ? shape(t, k.st).w * z : 0)))))) + pad * 2 + 1); }
      const sum = nat.reduce((a, q) => a + q, 0), smin = min.reduce((a, q) => a + q, 0), cw = nat.map((q, i) => sum <= w ? q + (w - sum) * q / sum : min[i] + (w - smin) * Math.max(0, q - min[i]) / Math.max(1, sum - smin)), cells = b.rows.map((r) => cw.map((q, i) => lines(r[i] || [], q - pad * 2 + 0.01, z)));
      const row = (k) => { // a tall row may go on over the next page
        const cs = cells[k], N = Math.max(...cs.map((q) => q.length)); let a = 0; while (a < N) {
          if (y + h * (N - a) + pad * 2 > bottom && N - a < 6 || y + (k || !cells[1] ? h + pad * 2 : h * N + h + pad * 4) > bottom) if (y > top) { page(); if (k && cells[0].every((q) => q.length < 6)) row(0); }
          const e = Math.max(a + 1, Math.min(N, a + Math.floor((bottom - y - pad * 2) / h + 0.001))), H = h * (e - a) + pad * 2; if (!k) rect(x, y, w, H, "#eef3ff"); let cx = x;
          cs.forEach((ls, i) => { ls.slice(a, e).forEach((l, j) => { const f = b.al[i], dx = f === "right" ? cw[i] - pad * 2 - l.w : f === "center" ? (cw[i] - pad * 2 - l.w) / 2 : 0; drawLine(l, cx + pad + dx, y + pad + j * h, z, h, k ? c : "#0c1a3a"); }); P.ops += rgb("#c3d0ec") + " RG 0.7 w " + [cx, o.h - y - H, cw[i], H].map(num).join(" ") + " re S\n"; cx += cw[i]; }); y += H; a = e;
        }
      };
      cells.forEach((_, k) => row(k));
    }
    page(); flow(bl, o.m, o.w - o.m * 2, INK, [], o.plain);
    if (o.nums) pages.forEach((p, i) => { P = p; const s = shape(i + 1 + " / " + pages.length, {}); drawLine({ p: [{ s, st: {}, x: 0, z: 9 }] }, (o.w - s.w * 9) / 2, o.h - o.m * 0.5 - 9, 9, 12, GRAY); });
    return { B, pages };
  }

  /* ---------- the page ---------- */
  const S = { name: "document", bytes: null, run: 0, seen: null }, src = $("src"), later = PK.debounce(make, 500);
  const mode = PK.seg($("mode"), later), $f = PK.seg($("font"), () => { cache = new Map(); later(); });
  const safe = (u) => { try { return encodeURI(decodeURI(u)); } catch (e) { return encodeURI(u); } };
  async function pdf(text) {
    const md = mode.get() === "md"; let bl, first = ""; text = text.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000e-\u001f\ufeff]/g, "").normalize("NFC");
    if (md) { await PK.loadScript("https://cdnjs.cloudflare.com/ajax/libs/marked/12.0.2/marked.min.js"); bl = blocks(window.marked.lexer(text)); const h = bl.find((b) => b.k === "h"); if (h) first = h.r.map((r) => r.t).join(""); } else bl = text.replace(/\f/g, "\n").split("\n").map((t) => ({ k: "line", r: [{ t, st: {} }] }));
    let [w, h] = $("paper").value.split(",").map(Number); if ($("wide").checked) [w, h] = [h, w]; const L = await PDFK.lib(), miss = await prepare(allRuns(bl).concat({ t: "0 /•", st: {} }));
    const { B, pages } = layout(bl, { w, h, m: +$("margin").value, size: +$("size").value, lh: +$("space").value, nums: $("nums").checked, plain: !md }), d = await L.PDFDocument.create(), c = d.context, res = c.register(c.obj(await B.embed(c)));
    if (first) d.setTitle(first, { showInWindowTitleBar: true }); d.setProducer("workwithtool.com"); d.setCreator("workwithtool.com");
    pages.forEach((p) => { const g = d.addPage([w, h]); g.node.set(L.PDFName.of("Resources"), res); g.node.set(L.PDFName.of("Contents"), c.register(c.flateStream(p.ops))); if (p.links.length) g.node.set(L.PDFName.of("Annots"), c.obj(p.links.map((l) => c.register(c.obj({ Type: "Annot", Subtype: "Link", Rect: l.slice(0, 4), Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: L.PDFString.of(safe(l[4]).replace(/[()\\]/g, (q) => "%" + q.charCodeAt(0).toString(16))) } }))))); });
    return { bytes: await d.save(), miss, n: pages.length };
  }
  async function make() {
    const me = ++S.run, t = src.value; if (!t.trim()) { S.bytes = null; $("run").disabled = true; $("pages").hidden = true; $("cap").textContent = ""; return; } $("cap").textContent = "Making the pages…";
    try {
      const r = await pdf(t); if (me !== S.run) return; const doc = await PDFK.open(r.bytes), box = $("pages"), list = []; for (let i = 1; i <= Math.min(doc.numPages, 15); i++) { const c = await PDFK.render(await doc.getPage(i), 1.6); if (me !== S.run) { doc.destroy(); return; } c.setAttribute("role", "img"); c.setAttribute("aria-label", "Page " + i); list.push(c); }
      doc.destroy(); const at = box.scrollTop; box.replaceChildren(...list); box.hidden = false; box.scrollTop = at; S.bytes = r.bytes; $("run").disabled = false; $("cap").textContent = r.n + (r.n === 1 ? " page" : " pages") + " · " + PK.fmtSize(r.bytes.length) + (r.n > 15 ? ". The first 15 pages are shown." : "");
      if (r.miss.size) PK.msg($("msg"), "These signs are not in our fonts and were left out: " + Array.from(r.miss).slice(0, 12).join(" "), "err"); else PK.msg($("msg"));
    } catch (e) { if (me !== S.run) return; console.warn(e); S.bytes = null; $("run").disabled = true; $("cap").textContent = ""; PK.msg($("msg"), e instanceof TypeError || e instanceof RangeError ? "Something went wrong with this text. Try Plain text." : e.message, "err"); }
  }
  src.addEventListener("input", () => { $("run").disabled = true; later(); }); ["size", "space", "paper", "margin", "wide", "nums"].forEach((i) => $(i).addEventListener("input", later));
  $("run").addEventListener("click", () => { if (S.bytes) PK.download(new Blob([S.bytes], { type: "application/pdf" }), S.name + ".pdf"); });
  $("clear").addEventListener("click", () => { src.value = ""; S.name = "document"; PK.msg($("msg")); make(); src.focus(); });
  $("drop").classList.add("tt-drop");
  PK.picker({ zone: $("drop"), input: $("file"), multiple: false, paste: false, onFiles: async (f) => {
    PK.msg($("msg")); const b = new Uint8Array(await f[0].arrayBuffer()); if (b.length > 3e6 || b.subarray(0, 4000).includes(0) && !(b[0] === 255 && b[1] === 254)) return PK.msg($("msg"), b.length > 3e6 ? "This file is too large. The limit is 3 MB." : "This is not a text file. Choose a TXT or MD file.", "err");
    let t; try { t = b[0] === 255 && b[1] === 254 ? new TextDecoder("utf-16le").decode(b) : new TextDecoder("utf-8", { fatal: true }).decode(b); } catch (e) { t = new TextDecoder("windows-1252").decode(b); } src.value = t; S.name = PK.baseName(f[0].name); mode.set(/\.(md|markdown)$/i.test(f[0].name) ? "md" : "text"); make();
  } });
})();
