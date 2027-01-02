/* Job Photo & Signature Resizer. Two boxes work the same way: pick a picture, move it in the frame, save a JPG with exact pixels under a size limit.
   The Bangla page (/bn/job-photo-resizer/) uses this file too, with its words in window.WT_LANG. */
(function () {
  "use strict";
  const { $, openImage, close, canvas, draw, jpgUnder, download, clamp, debounce, msg } = window.PK;
  const L = window.WT_LANG || {};
  function t(s) { const a = arguments, r = (L[s] || s).replace(/\{(\d)\}/g, (_, i) => a[+i + 1]); return L.digits ? r.replace(/\d/g, (d) => L.digits[d]) : r; }
  const kb = (b) => (b / 1024).toFixed(1);

  /* Makes uneven paper white and keeps the ink. Every pixel is compared with the paper around it, so a shadow on one side does no harm. */
  function cleanPaper(c) {
    const x = c.getContext("2d"), W = c.width, H = c.height, n = Math.max(3, Math.round(W / 24)), m = Math.max(2, Math.round(H / 24));
    const s = canvas(n, m), b = canvas(W, H), bx = b.getContext("2d");
    draw(s.getContext("2d"), c, 0, 0, W, H, 0, 0, n, m);
    bx.imageSmoothingEnabled = true; bx.drawImage(s, 0, 0, W, H);
    const im = x.getImageData(0, 0, W, H), d = im.data, g = bx.getImageData(0, 0, W, H).data;
    const lum = (p, i) => p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114;
    for (let i = 0; i < d.length; i += 4) {
      const a = clamp((0.88 - lum(d, i) / Math.max(40, lum(g, i))) / 0.33, 0, 1);
      for (let k = 0; k < 3; k++) d[i + k] = Math.round(255 * (1 - a) + d[i + k] * 0.75 * a);
    }
    x.putImageData(im, 0, 0);
  }
  /* A black and white picture has almost the same red, green and blue everywhere */
  function isGray(c) {
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let sum = 0, n = 0;
    for (let i = 0; i < d.length; i += 16) { sum += Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]); n++; }
    return sum / n < 4;
  }

  function box(p, sign) {
    const id = (s) => $(p + "-" + s), view = id("view"), stage = id("stage"), input = id("file"), drop = id("drop");
    let img = null, cx = 0, cy = 0, job = 0;
    const size = () => ({ W: clamp(Math.round(+id("w").value) || 0, 20, 3000), H: clamp(Math.round(+id("ht").value) || 0, 20, 3000), KB: clamp(+id("kb").value || 0, 5, 5000) });
    /* Output pixels for one picture pixel. A photo always fills the frame; a signature may be smaller, with white around it. */
    function scale() {
      const { W, H } = size(), fill = Math.max(W / img.width, H / img.height), fit = Math.min(W / img.width, H / img.height);
      const lo = sign ? fit : fill, hi = Math.max(fill * 6, lo * 2);
      return lo * Math.pow(hi / lo, +id("zoom").value / 1000);
    }
    function hold(k) { // keep the picture inside the frame
      const { W, H } = size(), hw = W / k / 2, hh = H / k / 2;
      cx = img.width > hw * 2 ? clamp(cx, hw, img.width - hw) : img.width / 2;
      cy = img.height > hh * 2 ? clamp(cy, hh, img.height - hh) : img.height / 2;
    }
    function paint() {
      const { W, H } = size(), k = scale(), c = canvas(W, H), x = c.getContext("2d");
      hold(k); x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
      const sx = Math.max(0, cx - W / k / 2), sy = Math.max(0, cy - H / k / 2), sw = Math.min(img.width - sx, W / k), sh = Math.min(img.height - sy, H / k);
      draw(x, img, sx, sy, sw, sh, (sx - cx) * k + W / 2, (sy - cy) * k + H / 2, sw * k, sh * k);
      if (sign && id("clean").checked) cleanPaper(c);
      return c;
    }
    async function check() {
      const my = ++job, c = paint(), { W, H, KB } = size(), r = await jpgUnder(c, KB * 1024);
      if (my !== job) return r.ok ? r.blob : null; // a newer check writes the message
      let text = t("{0} × {1} pixels · {2} KB (limit {3} KB)", W, H, kb(r.blob.size), KB), kind = "ok";
      if (!r.ok) { text += ". " + t("It does not fit under the limit. Use a higher KB limit or fewer pixels."); kind = "err"; }
      else if (!sign && isGray(c)) { text += ". " + t("This looks like a black and white photo. Many forms only take a color photo."); kind = ""; }
      else if (scale() > 1.5) { text += ". " + t("The picture is small, so it may look blurry. Use a larger original if you have one."); kind = ""; }
      msg(id("out"), text, kind);
      return r.ok ? r.blob : null;
    }
    const later = debounce(() => { if (img) check().catch(fail); }, 250);
    function show() {
      if (!img) return;
      const c = paint(); view.width = c.width; view.height = c.height; view.getContext("2d").drawImage(c, 0, 0);
      later();
    }
    function fail(e) { msg(id("out"), t(e.message), "err"); }
    async function open(f) {
      if (!f) return;
      if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return msg(id("msg"), t("Choose a JPG, PNG or WebP picture."), "err");
      try {
        const next = await openImage(f); close(img); img = next;
        cx = img.width / 2; cy = sign ? img.height / 2 : img.height * 0.42; id("zoom").value = 0;
        msg(id("msg"), ""); id("work").hidden = false; drop.classList.add("pk-small"); drop.querySelector(".tp-t").textContent = t("Choose another picture");
        show();
      } catch (e) { msg(id("msg"), t(e.message), "err"); }
    }

    input.addEventListener("change", () => { const f = input.files[0]; input.value = ""; open(f); });
    drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
    ["dragenter", "dragover"].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.add("over"); }));
    drop.addEventListener("dragleave", () => drop.classList.remove("over"));
    drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); open(e.dataTransfer && e.dataTransfer.files[0]); });

    const move = (dx, dy) => { const k = scale(); cx -= dx / k; cy -= dy / k; show(); };
    let at = null;
    stage.addEventListener("pointerdown", (e) => { if (!img) return; at = [e.clientX, e.clientY]; stage.setPointerCapture(e.pointerId); });
    stage.addEventListener("pointermove", (e) => {
      if (!at) return;
      const r = size().W / view.getBoundingClientRect().width; move((e.clientX - at[0]) * r, (e.clientY - at[1]) * r); at = [e.clientX, e.clientY];
    });
    ["pointerup", "pointercancel"].forEach((n) => stage.addEventListener(n, () => { at = null; }));
    stage.addEventListener("keydown", (e) => {
      const m = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key];
      if (m && img) { e.preventDefault(); move(m[0], m[1]); }
    });
    id("zoom").addEventListener("input", show);
    ["w", "ht", "kb"].forEach((n) => id(n).addEventListener("change", () => { const s = size(); id("w").value = s.W; id("ht").value = s.H; id("kb").value = s.KB; show(); }));
    if (sign) id("clean").addEventListener("change", show);
    id("turn").addEventListener("click", () => {
      const c = canvas(img.height, img.width), x = c.getContext("2d");
      x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(img, 0, 0); close(img); img = c; cx = c.width / 2; cy = c.height / 2; show();
    });
    id("save").addEventListener("click", async () => {
      try { const b = await check(), s = size(); if (b) download(b, (sign ? "signature-" : "photo-") + s.W + "x" + s.H + ".jpg"); } catch (e) { fail(e); }
    });
  }
  box("p", false); box("s", true);
  // a file dropped beside the boxes must not replace the page
  ["dragover", "drop"].forEach((n) => document.addEventListener(n, (e) => e.preventDefault()));
})();
