/* Shared helpers for the photo tools (resize, passport photo, HEIC, collage, blur) and Protect PDF. Everything runs in the browser. */
window.PK = (function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  const MAX_SIDE = 16000, MAX_AREA = 120e6;

  function fmtSize(b) {
    if (b < 1024) return b + " B";
    if (b < 1048576) return (b / 1024).toFixed(b < 102400 ? 1 : 0) + " KB";
    return (b / 1048576).toFixed(2) + " MB";
  }
  const baseName = (n) => String(n || "image").replace(/\.[^.\/\\]+$/, "") || "image";

  /* A real <a download> click, so the site's download counter sees it too */
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  }

  const loaded = {};
  function loadScript(url) {
    if (!loaded[url]) {
      loaded[url] = new Promise((ok, no) => {
        const s = document.createElement("script");
        s.src = url; s.onload = ok;
        s.onerror = () => { delete loaded[url]; s.remove(); no(new Error("A part of this tool could not be downloaded. Check your internet connection and try again.")); };
        document.head.appendChild(s);
      });
    }
    return loaded[url];
  }

  /* files: [{name, blob}] -> one ZIP. Repeated names get (2), (3)... */
  async function zip(files, name) {
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js");
    const z = new window.JSZip(), used = new Set();
    files.forEach((f) => {
      const dot = f.name.lastIndexOf("."), b = f.name.slice(0, dot), e = f.name.slice(dot);
      let n = f.name, i = 2;
      while (used.has(n.toLowerCase())) n = b + " (" + i++ + ")" + e;
      used.add(n.toLowerCase()); z.file(n, f.blob);
    });
    download(await z.generateAsync({ type: "blob", compression: "STORE" }), name);
  }

  /* Opens a picture the right way up (camera rotation is applied). Returns something drawImage() accepts, with width and height. */
  async function openImage(file) {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch (e) { /* try <img> below */ }
    }
    const url = URL.createObjectURL(file);
    try {
      const im = new Image(); im.src = url; await im.decode();
      const c = canvas(im.naturalWidth, im.naturalHeight); c.getContext("2d").drawImage(im, 0, 0);
      return c;
    } catch (e) {
      throw new Error("This picture could not be opened. It may be damaged or in a format your browser cannot read.");
    } finally { URL.revokeObjectURL(url); }
  }
  /* SVG text -> {w, h, draw(W, H)}. Many SVG files have no size of their own, and some browsers then draw nothing, so the size is always written in. */
  function openSvg(text) {
    const doc = new DOMParser().parseFromString(text, "image/svg+xml"), r = doc.documentElement;
    if (r.nodeName.toLowerCase() !== "svg" || doc.querySelector("parsererror")) throw new Error("This SVG could not be read. The code may be incomplete.");
    const UNIT = { "": 1, px: 1, pt: 4 / 3, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96, em: 16, rem: 16 };
    const px = (n) => { const m = /^\s*([\d.]+(?:e[+-]?\d+)?)\s*([a-z%]*)\s*$/i.exec(r.getAttribute(n) || ""); return m && UNIT[m[2].toLowerCase()] ? m[1] * UNIT[m[2].toLowerCase()] : 0; };
    const vb = (r.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number), good = vb.length === 4 && vb[2] > 0 && vb[3] > 0; let w = px("width"), h = px("height");
    if (good) { if (!w && !h) { w = vb[2]; h = vb[3]; } else if (!w) w = h * vb[2] / vb[3]; else if (!h) h = w * vb[3] / vb[2]; } else { w = w || 300; h = h || 150; r.setAttribute("viewBox", "0 0 " + w + " " + h); }
    return {
      w, h,
      async draw(W, H) {
        r.setAttribute("width", W); r.setAttribute("height", H);
        const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)], { type: "image/svg+xml" }));
        try { const im = new Image(); im.src = url; await im.decode(); const c = canvas(W, H); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); return c; }
        catch (e) { throw new Error("This SVG could not be drawn. The code may have a mistake in it."); } finally { URL.revokeObjectURL(url); }
      }
    };
  }
  function close(img) { if (img && img.close) img.close(); else if (img && img.getContext) img.width = img.height = 0; }

  function canvas(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  }
  const tooBig = (w, h) => w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_AREA;

  /* Like drawImage(img, sx..dh), but shrinks in halves first: one big jump makes thin lines look jagged in some browsers. */
  function draw(ctx, img, sx, sy, sw, sh, dx, dy, dw, dh) {
    let src = img, tmp = null;
    while (sw > dw * 2 && sh > dh * 2 && sw > 2 && sh > 2) {
      const c = canvas(sw / 2, sh / 2), x = c.getContext("2d");
      x.imageSmoothingQuality = "high";
      x.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
      if (tmp) tmp.width = tmp.height = 0;
      src = tmp = c; sx = sy = 0; sw = c.width; sh = c.height;
    }
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
    if (tmp) tmp.width = tmp.height = 0;
  }

  function toBlob(c, type, q) {
    return new Promise((ok, no) => c.toBlob((b) => {
      if (!b) return no(new Error("Your device ran out of memory for a picture this large. Try a smaller size."));
      if (b.type !== type) return no(new Error("Your browser cannot save " + (EXT[type] || type).toUpperCase() + " files. Choose JPG or PNG."));
      ok(b);
    }, type, q));
  }

  /* Highest JPG quality that stays under maxBytes. Returns {blob, q, ok} */
  async function jpgUnder(c, maxBytes) {
    let best = await toBlob(c, "image/jpeg", 0.95);
    if (best.size <= maxBytes) return { blob: best, ok: true };
    let lo = 0.05, hi = 0.95, hit = null;
    for (let i = 0; i < 8; i++) {
      const q = (lo + hi) / 2, b = await toBlob(c, "image/jpeg", q);
      if (b.size <= maxBytes) { hit = b; lo = q; } else { hi = q; best = b; }
    }
    return { blob: hit || best, ok: !!hit };
  }

  /* Choose, drop or paste files. Pasted files go through the input too, so all three take the same road. */
  function picker(o) {
    const zone = o.zone, input = o.input;
    const give = (list) => { const f = Array.from(list || []); if (f.length) o.onFiles(o.multiple === false ? f.slice(0, 1) : f); };
    input.addEventListener("change", () => { const f = Array.from(input.files); input.value = ""; give(f); });
    zone.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
    ["dragenter", "dragover"].forEach((t) => zone.addEventListener(t, (e) => { e.preventDefault(); zone.classList.add("over"); }));
    zone.addEventListener("dragleave", () => zone.classList.remove("over"));
    document.addEventListener("dragend", () => zone.classList.remove("over"));
    // a file dropped beside the box must not replace the page
    document.addEventListener("dragover", (e) => e.preventDefault());
    document.addEventListener("drop", (e) => { e.preventDefault(); zone.classList.remove("over"); give(e.dataTransfer && e.dataTransfer.files); });
    if (o.paste !== false) document.addEventListener("paste", (e) => {
      const f = Array.from((e.clipboardData && e.clipboardData.files) || []);
      if (!f.length) return;
      try {
        const dt = new DataTransfer(); f.forEach((x) => dt.items.add(x));
        input.files = dt.files; input.dispatchEvent(new Event("change", { bubbles: true }));
      } catch (err) { give(f); }
    });
  }

  /* Row of buttons where one is on. <div class="pk-seg" id="x"><button data-v="a">. Returns {get, set} */
  function seg(el, onChange) {
    const btns = Array.from(el.querySelectorAll("button"));
    let v = (btns.find((b) => b.classList.contains("on")) || btns[0]).dataset.v;
    const paint = () => btns.forEach((b) => { const on = b.dataset.v === v; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    btns.forEach((b) => { b.type = "button"; b.addEventListener("click", () => { if (v === b.dataset.v) return; v = b.dataset.v; paint(); onChange && onChange(v); }); });
    paint();
    return { get: () => v, set: (n) => { v = String(n); paint(); } };
  }

  function msg(el, text, kind) {
    el.textContent = text || ""; el.hidden = !text;
    el.className = "pk-msg" + (kind ? " " + kind : "");
  }
  function debounce(fn, ms) { let t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }
  function el(tag, props) {
    const n = document.createElement(tag);
    Object.keys(props || {}).forEach((k) => { if (k in n) n[k] = props[k]; else n.setAttribute(k, props[k]); });
    for (let i = 2; i < arguments.length; i++) if (arguments[i] != null) n.append(arguments[i]);
    return n;
  }
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const breathe = () => new Promise((r) => setTimeout(r, 0));

  /* Finds faces with a small model (MediaPipe) that runs on this device. Boxes are in the pixels of the given canvas. */
  let detector = null;
  async function faces(c) {
    const V = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0";
    if (!detector) {
      const m = await import(V + "/vision_bundle.mjs");
      const files = await m.FilesetResolver.forVisionTasks(V + "/wasm");
      detector = await m.FaceDetector.createFromOptions(files, {
        baseOptions: { modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite", delegate: "CPU" },
        runningMode: "IMAGE", minDetectionConfidence: 0.5
      });
    }
    return detector.detect(c).detections.map((d) => ({
      x: d.boundingBox.originX, y: d.boundingBox.originY, w: d.boundingBox.width, h: d.boundingBox.height,
      score: d.categories[0] ? d.categories[0].score : 0
    }));
  }

  return { $, EXT, fmtSize, baseName, download, loadScript, zip, openImage, openSvg, close, canvas, tooBig, draw, toBlob, jpgUnder, picker, seg, msg, debounce, el, clamp, breathe, faces };
})();
