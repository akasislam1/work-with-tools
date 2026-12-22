"use strict";
(function () {
  const { $ } = PK;
  const S = { img: null, svg: null, busy: false }, BASE = 1024;
  const mode = PK.seg($("mode"), (v) => {
    if (v === "text") { $("bgOn").checked = true; $("pad").value = 12; if (shape.get() === "square") shape.set("round"); } else { $("bgOn").checked = false; $("pad").value = 0; shape.set("square"); }
    refresh();
  });
  const shape = PK.seg($("shape"), refresh), text = () => mode.get() === "text";

  /* An SVG may have no size of its own, and some browsers then draw nothing: give it one */
  async function openSvg(file) {
    const raw = await file.text(), doc = new DOMParser().parseFromString(raw, "image/svg+xml"), r = doc.documentElement;
    if (r.nodeName.toLowerCase() !== "svg" || doc.querySelector("parsererror")) throw new Error("This SVG file could not be read.");
    let vb = (r.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number); const px = (n) => /%/.test(r.getAttribute(n) || "") ? 0 : parseFloat(r.getAttribute(n)) || 0;
    if (vb.length !== 4 || !(vb[2] > 0 && vb[3] > 0)) { vb = [0, 0, px("width") || 100, px("height") || 100]; r.setAttribute("viewBox", vb.join(" ")); }
    const k = BASE / Math.max(vb[2], vb[3]); r.setAttribute("width", vb[2] * k); r.setAttribute("height", vb[3] * k);
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)], { type: "image/svg+xml" }));
    try { const im = new Image(); im.src = url; await im.decode(); const c = PK.canvas(vb[2] * k, vb[3] * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); return { c, raw }; }
    catch (e) { throw new Error("This SVG file could not be drawn. Save it as PNG and try again."); } finally { URL.revokeObjectURL(url); }
  }

  /* The icon in any size. o.bg forces a background, o.shape and o.pad replace the chosen ones (phones cut icons to their own shape) */
  function icon(size, o) {
    o = o || {}; const big = PK.canvas(Math.max(size, 512), Math.max(size, 512)), x = big.getContext("2d"), W = big.width, sh = o.shape || shape.get(), pad = W * (o.pad != null ? o.pad : +$("pad").value) / 100, bg = $("bgOn").checked ? $("bg").value : o.bg;
    if (sh !== "square") { const r = sh === "circle" ? W / 2 : W * 0.22; x.beginPath(); x.moveTo(r, 0); x.arcTo(W, 0, W, W, r); x.arcTo(W, W, 0, W, r); x.arcTo(0, W, 0, 0, r); x.arcTo(0, 0, W, 0, r); x.closePath(); x.clip(); }
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, W, W); }
    const room = W - 2 * pad;
    if (text()) {
      const t = $("txt").value.trim(); if (t) {
        x.font = $("font").value; x.textBaseline = "alphabetic"; x.textAlign = "left"; const m = x.measureText(t), w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
        const k = Math.min(room / w, room / h); x.fillStyle = $("ink").value; x.translate(W / 2, W / 2); x.scale(k, k); x.fillText(t, m.actualBoundingBoxLeft - w / 2, m.actualBoundingBoxAscent - h / 2); // centered by what is really drawn, not by the line height
      }
    } else if (S.img) { const k = room / Math.max(S.img.width, S.img.height), w = S.img.width * k, h = S.img.height * k; PK.draw(x, S.img, 0, 0, S.img.width, S.img.height, (W - w) / 2, (W - h) / 2, w, h); }
    if (size === W) return big;
    const c = PK.canvas(size, size); PK.draw(c.getContext("2d"), big, 0, 0, W, W, 0, 0, size, size); return c;
  }

  /* favicon.ico = a short index followed by PNG pictures */
  async function ico(sizes) {
    const png = []; for (const s of sizes) png.push(new Uint8Array(await (await PK.toBlob(icon(s), "image/png")).arrayBuffer()));
    const head = new DataView(new ArrayBuffer(6 + 16 * sizes.length)); head.setUint16(2, 1, true); head.setUint16(4, sizes.length, true); let at = head.byteLength;
    sizes.forEach((s, i) => { const o = 6 + 16 * i; head.setUint8(o, s); head.setUint8(o + 1, s); head.setUint16(o + 4, 1, true); head.setUint16(o + 6, 32, true); head.setUint32(o + 8, png[i].length, true); head.setUint32(o + 12, at, true); at += png[i].length; });
    return new Blob([head.buffer].concat(png), { type: "image/x-icon" });
  }

  const name = () => $("site").value.trim() || "My website";
  const useSvg = () => !text() && S.svg && !$("bgOn").checked && +$("pad").value === 0 && shape.get() === "square";
  const theme = () => $("bgOn").checked ? $("bg").value : solid();
  function solid() { // phone icons always need a background: dark behind light letters, white behind everything else
    const c = parseInt($("ink").value.slice(1), 16); return text() && ((c >> 16) * 0.3 + (c >> 8 & 255) * 0.59 + (c & 255) * 0.11) > 165 ? "#0c1a3a" : "#ffffff";
  }
  function code() {
    return ['<link rel="icon" href="/favicon.ico" sizes="48x48">'].concat(useSvg() ? ['<link rel="icon" href="/favicon.svg" type="image/svg+xml">'] : [], ['<link rel="icon" href="/favicon-32x32.png" sizes="32x32" type="image/png">', '<link rel="icon" href="/favicon-16x16.png" sizes="16x16" type="image/png">', '<link rel="apple-touch-icon" href="/apple-touch-icon.png">', '<link rel="manifest" href="/site.webmanifest">']).join("\n");
  }
  const ready = () => text() ? !!$("txt").value.trim() : !!S.img;
  function refresh() {
    const t = text(); $("drop").hidden = t; $("textBox").hidden = !t; $("work").hidden = !t && !S.img; $("drop").classList.toggle("pk-small", !!S.img);
    $("padOut").textContent = $("pad").value + "%"; $("bg").hidden = !$("bgOn").checked; $("run").disabled = $("ico").disabled = S.busy || !ready();
    if ($("work").hidden) return;
    document.querySelectorAll(".fv-name").forEach((n) => { n.textContent = name(); });
    ["tab1", "tab2"].forEach((i) => { const x = $(i).getContext("2d"); x.clearRect(0, 0, 32, 32); x.drawImage(icon(32), 0, 0); });
    $("sizes").replaceChildren(...[[16, "Tab"], [32, "Tab, sharp screen"], [48, "Google"], [96, "Phone"]].map(([s, l]) => { const c = icon(s * 2); c.style.width = c.style.height = s + "px"; return PK.el("figure", {}, c, s === 96 ? l : s + " px · " + l); }));
    $("code").textContent = code();
    const im = S.img; $("note").textContent = !t && im && !S.svg && Math.max(im.width, im.height) < 512 ? "Your image is only " + im.width + " × " + im.height + " pixels, so the large phone icons will look soft. Use 512 × 512 or more if you have it." : !t && im && Math.abs(im.width / im.height - 1) > 0.05 ? "Your image is not square, so there is empty space on two sides." : "Everything is made in your browser.";
  }

  async function open(files) {
    const f = files[0]; PK.msg($("msg")); const svg = f.type === "image/svg+xml" || /\.svg$/i.test(f.name);
    if (!svg && !PK.EXT[f.type]) return PK.msg($("msg"), "Use a PNG, JPG, WebP or SVG image.", "err");
    try {
      if (svg) { const r = await openSvg(f); S.img = r.c; S.svg = r.raw; }
      else { const im = await PK.openImage(f), k = Math.min(1, BASE / Math.max(im.width, im.height)), c = PK.canvas(im.width * k, im.height * k); PK.draw(c.getContext("2d"), im, 0, 0, im.width, im.height, 0, 0, c.width, c.height); PK.close(im); S.img = c; S.svg = null; }
      if (text()) mode.set("image"); refresh();
    } catch (e) { PK.msg($("msg"), e.message, "err"); }
  }
  const guard = (fn) => async () => { if (S.busy || !ready()) return; S.busy = true; refresh(); PK.msg($("msg")); try { await document.fonts.ready; await fn(); } catch (e) { PK.msg($("msg"), e.message, "err"); } S.busy = false; refresh(); };
  $("ico").addEventListener("click", guard(async () => PK.download(await ico([16, 32, 48]), "favicon.ico")));
  $("run").addEventListener("click", guard(async () => {
    const png = (s, o) => PK.toBlob(icon(s, o), "image/png"), out = [{ name: "favicon.ico", blob: await ico([16, 32, 48]) }];
    for (const s of [16, 32, 48]) out.push({ name: "favicon-" + s + "x" + s + ".png", blob: await png(s) });
    out.push({ name: "apple-touch-icon.png", blob: await png(180, { bg: solid(), shape: "square" }) }); // iPhones round the corners themselves and paint see-through parts black
    for (const s of [192, 512]) out.push({ name: "icon-" + s + "x" + s + ".png", blob: await png(s) });
    out.push({ name: "icon-maskable-512x512.png", blob: await png(512, { bg: solid(), shape: "square", pad: Math.max(20, +$("pad").value) }) }); // Android may cut off the outer 20%
    if (useSvg()) out.push({ name: "favicon.svg", blob: new Blob([S.svg], { type: "image/svg+xml" }) });
    out.push({ name: "site.webmanifest", blob: new Blob([JSON.stringify({ name: name(), short_name: name().slice(0, 12).trim(), icons: [{ src: "/icon-192x192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512x512.png", sizes: "512x512", type: "image/png" }, { src: "/icon-maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }], theme_color: theme(), background_color: theme(), display: "browser" }, null, 2)]) });
    out.push({ name: "code-for-your-site.html", blob: new Blob([code() + "\n"]) });
    await PK.zip(out, "favicon.zip"); PK.msg($("msg"), "Done. Upload the files to the main folder of your site and paste the code.", "ok");
  }));
  $("copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(code()); } catch (e) { const r = document.createRange(); r.selectNodeContents($("code")); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand("copy"); }
    $("copy").textContent = "Copied"; setTimeout(() => { $("copy").textContent = "Copy code"; }, 1500);
  });
  ["txt", "font", "ink", "pad", "bgOn", "bg", "site"].forEach((i) => $(i).addEventListener("input", refresh));
  if (document.fonts && document.fonts.load) Promise.all(["800 100px 'Bricolage Grotesque'", "600 100px 'Instrument Sans'"].map((f) => document.fonts.load(f))).then(refresh, () => {});
  PK.picker({ zone: $("drop"), input: $("file"), multiple: false, onFiles: open });
  refresh();
})();
