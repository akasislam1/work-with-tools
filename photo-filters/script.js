"use strict";
(function () {
  const { $, EXT } = PK;
  const KEYS = ["light", "contrast", "sat", "warm", "high", "shadow", "sharp", "vig"];
  /* A filter is a set of slider values plus a few things without a slider: tint (green - / pink +), fade (soft blacks), sepia */
  const FILTERS = [
    ["Original", {}],
    ["Vivid", { contrast: 18, sat: 28, sharp: 15 }],
    ["Warm", { warm: 38, sat: 10, light: 5 }],
    ["Cool", { warm: -36, contrast: 8 }],
    ["Bright", { light: 22, shadow: 25, sat: 8 }],
    ["Soft", { contrast: -18, light: 10, fade: 18, sat: -8 }],
    ["Vintage", { sepia: 35, fade: 28, contrast: -5, warm: 15, vig: 30 }],
    ["Film", { fade: 22, contrast: 14, sat: -14, tint: -10, warm: 8 }],
    ["Sepia", { sepia: 100, contrast: 5 }],
    ["B & W", { sat: -100, contrast: 10 }],
    ["Noir", { sat: -100, contrast: 48, vig: 40 }],
    ["Drama", { contrast: 38, sat: -22, high: -30, shadow: 20, sharp: 35, vig: 28 }],
    ["Sunset", { warm: 55, tint: 22, sat: 18, vig: 15 }],
    ["Forest", { tint: -28, warm: -6, sat: 12, contrast: 10 }]
  ];
  const S = { items: [], cur: null, f: 0, busy: false, before: false };

  /* Filter (by its strength) + sliders */
  function params() {
    const f = FILTERS[S.f][1], k = $("amt").value / 100, o = {};
    KEYS.concat("tint", "fade", "sepia").forEach((n) => { o[n] = (f[n] || 0) * k + ($(n) ? +$(n).value : 0); });
    KEYS.forEach((n) => { o[n] = PK.clamp(o[n], -100, 100); });
    return o;
  }
  const idle = (o) => Object.keys(o).every((k) => !o[k]);

  /* One table per color channel holds everything that depends on a single value */
  function tables(o) {
    const c = o.contrast >= 0 ? 1 + o.contrast / 70 : 1 + o.contrast / 140, g = Math.pow(2, -o.light / 75), w = o.warm / 100, t = o.tint / 100, fade = o.fade / 100;
    const gain = [1 + w * 0.2 + t * 0.08, 1 + w * 0.02 - t * 0.12, 1 - w * 0.24 + t * 0.08];
    return gain.map((m) => {
      const l = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        let v = Math.pow(i / 255, g);
        v += o.shadow / 100 * 0.9 * v * Math.pow(1 - v, 3) * (o.shadow > 0 ? 1.6 : 1);
        v += o.high / 100 * 0.9 * (1 - v) * Math.pow(v, 3) * 1.6;
        v = PK.clamp(v, 0, 1);
        if (c > 1) { const s = 1 / (1 + Math.exp(-(v - 0.5) * 4 * c)), a = 1 / (1 + Math.exp(2 * c)); const curve = (s - a) / (1 - 2 * a), k = Math.min(1, (c - 1) * 1.6); v = v * (1 - k) + curve * k; } // an S curve keeps bright and dark detail
        else v = 0.5 + (v - 0.5) * c;
        v = fade * 0.32 + v * (1 - fade * 0.4);
        l[i] = v * m * 255;
      }
      return l;
    });
  }
  /* Works through the photo in strips, so a 50 megapixel photo does not need all its pixels in memory twice */
  function apply(c, o) {
    if (idle(o)) return c;
    const x = c.getContext("2d", { willReadFrequently: true }), W = c.width, H = c.height, [R, G, B] = tables(o), sat = 1 + o.sat / 100 * (o.sat > 0 ? 1.1 : 1), sep = o.sepia / 100, vig = Math.max(0, o.vig) / 100;
    const reach = Math.max(1, Math.round(Math.max(W, H) / 1400)), amt = Math.max(0, o.sharp) / 100 * 0.45, rows = Math.max(16, Math.floor(2e6 / W)); // sharpening looks the same in the small preview and in the full photo
    let keep = null; // original rows above the strip, needed for sharpening
    for (let y0 = 0; y0 < H; y0 += rows) {
      const h = Math.min(rows, H - y0), below = Math.min(reach, H - y0 - h), im = x.getImageData(0, y0, W, h), p = im.data;
      let src = p, up = 0;
      if (amt) {
        const low = below ? x.getImageData(0, y0 + h, W, below).data : null; up = keep ? keep.length / 4 / W : 0;
        src = new Uint8ClampedArray((up + h + below) * W * 4); if (keep) src.set(keep); src.set(p, up * W * 4); if (low) src.set(low, (up + h) * W * 4);
        const from = Math.max(0, up + h - reach); keep = src.slice(from * W * 4, (up + h) * W * 4);
      }
      const n = up + h + below;
      for (let y = 0; y < h; y++) {
        const dy = (y0 + y + 0.5) / H * 2 - 1, r0 = up + y, u = Math.max(0, r0 - reach) * W, d = Math.min(n - 1, r0 + reach) * W, m = r0 * W;
        for (let q = 0; q < W; q++) {
          const i = (y * W + q) * 4, j = (m + q) * 4; let r = src[j], g = src[j + 1], b = src[j + 2];
          if (amt) {
            const a1 = (u + q) * 4, a2 = (d + q) * 4, a3 = (m + (q < reach ? 0 : q - reach)) * 4, a4 = (m + (q + reach >= W ? W - 1 : q + reach)) * 4;
            const e = ((r * 2 + g * 5 + b) * 4 - (src[a1] + src[a2] + src[a3] + src[a4]) * 2 - (src[a1 + 1] + src[a2 + 1] + src[a3 + 1] + src[a4 + 1]) * 5 - (src[a1 + 2] + src[a2 + 2] + src[a3 + 2] + src[a4 + 2])) / 8 * amt;
            r = r + e < 0 ? 0 : r + e > 255 ? 255 : r + e | 0; g = g + e < 0 ? 0 : g + e > 255 ? 255 : g + e | 0; b = b + e < 0 ? 0 : b + e > 255 ? 255 : b + e | 0;
          }
          r = R[r]; g = G[g]; b = B[b];
          if (sat !== 1) { const l = r * 0.299 + g * 0.587 + b * 0.114; r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat; }
          if (sep) { const l = r * 0.299 + g * 0.587 + b * 0.114; r += (l * 1.12 + 14 - r) * sep; g += (l * 0.96 + 4 - g) * sep; b += (l * 0.74 - b) * sep; }
          if (vig) { const dx = (q + 0.5) / W * 2 - 1, z = (dx * dx + dy * dy) / 2, k = 1 - vig * 0.85 * z * z * (3 - 2 * z); r *= k; g *= k; b *= k; }
          p[i] = r; p[i + 1] = g; p[i + 2] = b;
        }
      }
      x.putImageData(im, 0, y0);
    }
    return c;
  }
  const copy = (s) => { const c = PK.canvas(s.width, s.height); c.getContext("2d", { willReadFrequently: true }).drawImage(s, 0, 0); return c; };

  /* ---------- screen ---------- */
  let raf = 0;
  const draw = () => { if (!raf) raf = requestAnimationFrame(() => {
    raf = 0; const it = S.cur; if (!it) return; const c = copy(it.small); if (!S.before) apply(c, params());
    const v = $("view"); v.width = c.width; v.height = c.height; v.getContext("2d").drawImage(c, 0, 0);
  }); };
  function thumbs() { // every filter shown on the photo itself
    const it = S.cur; if (!it) return;
    $("set").replaceChildren(...FILTERS.map(([name, f], i) => {
      const c = copy(it.tiny), o = {}; KEYS.concat("tint", "fade", "sepia").forEach((k) => { o[k] = f[k] || 0; }); apply(c, o);
      const b = PK.el("button", { type: "button", onclick: () => { S.f = i; $("amt").value = 100; refresh(); } }, c, name); return b;
    })); mark();
  }
  const mark = () => Array.from($("set").children).forEach((b, i) => { b.classList.toggle("on", i === S.f); b.setAttribute("aria-pressed", i === S.f); });
  function refresh() {
    const n = S.items.length; $("work").hidden = !n; if (!n) return;
    KEYS.forEach((k) => { $(k + "Out").textContent = $(k).value; }); $("amtOut").textContent = $("amt").value + "%"; $("amtBox").hidden = !S.f;
    $("run").textContent = n > 1 ? "Download " + n + " photos (ZIP)" : "Download photo"; $("run").disabled = S.busy;
    $("list").hidden = n < 2; S.items.forEach((i) => i.li.classList.toggle("on", i === S.cur)); mark(); draw();
  }
  function pick(it) { S.cur = it; thumbs(); refresh(); }
  function zero() { KEYS.forEach((k) => { $(k).value = 0; }); S.f = 0; $("amt").value = 100; }

  /* Improve: looks at how the light is spread and stretches it, with limits so that a night photo stays a night photo */
  function improve() {
    const c = S.cur.small, d = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, h = new Uint32Array(256); let n = 0, col = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; const r = d[i], g = d[i + 1], b = d[i + 2]; h[Math.round(r * 0.299 + g * 0.587 + b * 0.114)]++; col += Math.max(r, g, b) - Math.min(r, g, b); n++; }
    if (!n) return; const at = (p) => { let s = 0; for (let i = 0; i < 256; i++) { s += h[i]; if (s >= n * p) return i; } return 255; }, lo = at(0.01), mid = at(0.5), hi = at(0.99); col /= n;
    zero();
    $("light").value = Math.round(PK.clamp((118 - mid) * 0.5, -20, 38)); $("contrast").value = Math.round(PK.clamp((215 - (hi - lo)) * 0.45, 4, 40));
    $("shadow").value = Math.round(PK.clamp((70 - at(0.2)) * 0.5, 0, 30)); $("sat").value = Math.round(PK.clamp((60 - col) * 0.35, 0, 18)); if (col < 4) $("sat").value = 0; $("sharp").value = 12; refresh();
  }

  async function add(files) {
    if (S.busy) return; let bad = 0; PK.msg($("msg"));
    for (const file of files) {
      if (!EXT[file.type]) { bad++; continue; }
      let img; try { img = await PK.openImage(file); } catch (e) { bad++; continue; }
      const f = Math.min(1, 1000 / Math.max(img.width, img.height)), small = PK.canvas(img.width * f, img.height * f), tiny = PK.canvas(120, 120), s = Math.min(img.width, img.height);
      PK.draw(small.getContext("2d", { willReadFrequently: true }), img, 0, 0, img.width, img.height, 0, 0, small.width, small.height); PK.draw(tiny.getContext("2d"), img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 120, 120);
      const it = { file, small, tiny }, th = PK.el("button", { type: "button", className: "th", ariaLabel: "Preview " + file.name, onclick: () => pick(it) }); th.style.backgroundImage = "url(" + tiny.toDataURL() + ")";
      it.li = PK.el("li", { className: "pk-item" }, th, PK.el("div", { className: "tx" }, PK.el("div", { className: "nm", textContent: file.name, title: file.name }), PK.el("div", { className: "mt", textContent: img.width + " × " + img.height + " · " + PK.fmtSize(file.size) })),
        PK.el("button", { type: "button", className: "pk-x", textContent: "×", ariaLabel: "Remove " + file.name, onclick: () => { if (S.busy) return; S.items = S.items.filter((x) => x !== it); it.li.remove(); if (S.cur === it) S.cur = S.items[0] || null; if (S.cur) thumbs(); refresh(); } }));
      PK.close(img); $("list").append(it.li); S.items.push(it); if (!S.cur) pick(it); else refresh(); await PK.breathe();
    }
    if (bad) PK.msg($("msg"), bad + (bad === 1 ? " file was" : " files were") + " skipped. Use JPG, PNG or WebP photos. For iPhone HEIC photos, use HEIC to JPG first.", "err");
  }
  KEYS.concat("amt").forEach((k) => $(k).addEventListener("input", refresh));
  $("auto").addEventListener("click", improve); $("reset").addEventListener("click", () => { zero(); refresh(); });
  $("before").addEventListener("click", () => { S.before = !S.before; $("before").textContent = S.before ? "Show filter" : "Show original"; $("before").setAttribute("aria-pressed", S.before); draw(); });
  $("run").addEventListener("click", async () => {
    if (S.busy || !S.items.length) return; S.busy = true; $("run").disabled = true; PK.msg($("msg")); await PK.breathe();
    const bar = $("bar"), out = [], errs = [], o = params(); bar.hidden = S.items.length < 2; bar.firstChild.style.width = "0";
    for (let i = 0; i < S.items.length; i++) {
      const it = S.items[i];
      try {
        const img = await PK.openImage(it.file), type = $("fmt").value === "same" ? it.file.type : $("fmt").value, c = PK.canvas(img.width, img.height), x = c.getContext("2d", { willReadFrequently: true });
        if (type === "image/jpeg") { x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); }
        x.drawImage(img, 0, 0); PK.close(img); apply(c, o);
        out.push({ name: PK.baseName(it.file.name) + "-edited." + EXT[type], blob: await PK.toBlob(c, type, 0.94) }); c.width = c.height = 0;
      } catch (e) { errs.push(it.file.name + ": " + e.message); }
      bar.firstChild.style.width = (i + 1) / S.items.length * 100 + "%"; await PK.breathe();
    }
    try { if (out.length === 1) PK.download(out[0].blob, out[0].name); else if (out.length) await PK.zip(out, "edited-photos.zip"); } catch (e) { errs.push(e.message); }
    if (errs.length) PK.msg($("msg"), errs.join(" "), "err");
    S.busy = false; bar.hidden = true; refresh();
  });
  $("clear").addEventListener("click", () => { if (S.busy) return; S.items = []; S.cur = null; zero(); $("list").replaceChildren(); PK.msg($("msg")); refresh(); });
  PK.picker({ zone: $("drop"), input: $("file"), onFiles: add });
})();
