/* Sign & Fill PDF – Work With Tools
   Everything runs in the browser: pdf.js shows the pages, pdf-lib writes the signed PDF.
   Positions are kept in PDF points in the page's *visible* orientation (top-left origin),
   so what you see on screen is exactly what is written to the file. */
(function () {
  "use strict";

  const PDFJS_VER = "3.11.174";
  const PDFJS_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/" + PDFJS_VER + "/";
  if (!window.pdfjsLib || !window.PDFLib) {
    document.getElementById("errors").innerHTML = "<li>The PDF engine could not load. Please check your internet connection and reload the page.</li>";
    return;
  }
  pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_CDN + "pdf.worker.min.js";
  const { PDFDocument, StandardFonts, rgb, BlendMode, pushGraphicsState, popGraphicsState, concatTransformationMatrix,
    PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFOptionList, PDFName, PDFBool, PDFRef } = PDFLib;

  /* ================= helpers ================= */
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const r2 = (v) => Math.round(v * 100) / 100;
  const uid = () => Math.random().toString(36).slice(2, 10);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const isTyping = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  function h(tag, attrs, html) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) { if (k === "class") e.className = attrs[k]; else if (k === "style") e.style.cssText = attrs[k]; else e.setAttribute(k, attrs[k]); }
    if (html != null) e.innerHTML = html;
    return e;
  }
  function hexToRgb01(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || "") ; const n = m ? parseInt(m[1], 16) : 0;
    return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  }
  const ls = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  };
  let toastT = null;
  function toast(msg, err, ms) {
    const t = $("toast"); t.textContent = msg; t.className = "toast on" + (err ? " err" : "");
    clearTimeout(toastT); toastT = setTimeout(() => { t.className = "toast" + (err ? " err" : ""); }, ms || (err ? 5200 : 2600));
  }
  let busyEl = null;
  function busy(msg) {
    if (msg == null) { if (busyEl) busyEl.remove(); busyEl = null; return; }
    if (!busyEl) { busyEl = h("div", { class: "busy", role: "alert" }, "<div><i></i><span></span></div>"); document.body.appendChild(busyEl); }
    busyEl.querySelector("span").textContent = msg;
  }
  // 2D affine matrices [a b c d e f]: x' = a x + c y + e ; y' = b x + d y + f
  const mApply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const mMul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  function mInv(m) { const d = m[0] * m[3] - m[1] * m[2]; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; }

  /* ================= fonts ================= */
  const FONTS = {
    sans: { label: "Sans (Helvetica)", css: 'Helvetica, Arial, "Liberation Sans", "Noto Sans Bengali", sans-serif', std: [StandardFonts.Helvetica, StandardFonts.HelveticaBold] },
    serif: { label: "Serif (Times)", css: '"Times New Roman", Times, "Liberation Serif", "Noto Sans Bengali", serif', std: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold] },
    mono: { label: "Mono (Courier)", css: '"Courier New", Courier, "Liberation Mono", "Noto Sans Bengali", monospace', std: [StandardFonts.Courier, StandardFonts.CourierBold] },
    hand: { label: "Handwriting", css: 'Caveat, "Noto Sans Bengali", cursive', std: null },
  };
  const SIG_FONTS = ["Great Vibes", "Dancing Script", "Sacramento", "Allura", "Homemade Apple", "Mrs Saint Delafield", "Satisfy", "Caveat"];
  const INK = ["#000000", "#1a3fb0", "#0b2a6f", "#c62828", "#1b7f3b"];
  const HL = ["#ffe14d", "#8ef0a8", "#ffa6d5", "#9fdcff", "#ffc078"];
  const baseCache = {};
  function baseRatio(key, bold) {
    const k = key + (bold ? "b" : "");
    if (baseCache[k]) return baseCache[k];
    const d = h("div", { style: "position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;line-height:1.2;font-size:100px;padding:0;margin:0;border:0;font-weight:" + (bold ? 700 : 400) + ";font-family:" + FONTS[key].css }, 'Hg<span style="display:inline-block;width:1px;height:0;vertical-align:baseline"></span>');
    document.body.appendChild(d);
    const r = d.lastChild.offsetTop / 100; d.remove();
    if (r > 0.5 && r < 1.2) baseCache[k] = r;
    return r > 0.5 && r < 1.2 ? r : 0.93;
  }
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", () => { for (const k in baseCache) delete baseCache[k]; });

  /* ================= state ================= */
  const prefs = Object.assign({ dateFmt: /^en-US/i.test(navigator.language || "") ? "MM/DD/YYYY" : "DD/MM/YYYY", flatten: true, hot: true, ink: "#000000" }, ls.get("wt_sign_prefs", {}));
  const savePrefs = () => ls.set("wt_sign_prefs", prefs);
  const S = {
    name: "", bytes: null, pdf: null, password: null, raster: false,
    pages: [], objs: [], form: {}, fields: new Map(), fieldEls: new Map(),
    zoom: 1, tool: "select", sel: null, editing: null, armed: null, armedText: null,
    undo: [], redo: [], cur: null, dirty: false,
    style: { font: "sans", size: 12, color: "#000000", bold: false, ink: prefs.ink, inkW: 1.6, mark: "#000000", markSize: 14, hl: HL[0], box: "#c62828", boxW: 1.5 },
  };
  const pagesEl = $("pages"), scroller = $("scroller"), editorEl = $("editor");

  /* ================= opening a file ================= */
  const errorsEl = $("errors");
  function showError(msg) {
    const li = h("li", null, "<span></span><button type='button' aria-label='Dismiss'>×</button>");
    li.firstChild.textContent = msg; li.lastChild.onclick = () => li.remove();
    errorsEl.appendChild(li);
  }
  $("fileInput").addEventListener("change", (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) openFile(f); });
  const drop = $("drop");
  ["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((t) => drop.addEventListener(t, () => drop.classList.remove("over")));
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => {
    e.preventDefault();
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f && !S.pdf) openFile(f);
  });

  async function openFile(file) {
    errorsEl.innerHTML = "";
    if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) { showError("“" + file.name + "” isn’t a PDF file. Please choose a .pdf file."); return; }
    busy("Opening your PDF…");
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      S.password = null;
      const task = pdfjsLib.getDocument({ data: bytes.slice(), cMapUrl: PDFJS_CDN + "cmaps/", cMapPacked: true, standardFontDataUrl: PDFJS_CDN + "standard_fonts/", isEvalSupported: false });
      task.onPassword = (update, reason) => {
        busy();
        askPassword(reason === 2).then((pw) => {
          if (pw == null) { task.destroy(); return; }
          S.password = pw; busy("Opening your PDF…"); update(pw);
        });
      };
      const pdf = await task.promise;
      S.bytes = bytes; S.name = file.name.replace(/\.pdf$/i, "") || "document";
      await startEditor(pdf);
    } catch (err) {
      console.error(err);
      if (err && err.name === "PasswordException") showError("That PDF needs a password to open.");
      else if (err && /Invalid PDF|InvalidPDF/i.test(err.name + err.message)) showError("“" + file.name + "” looks damaged or isn’t a valid PDF. Try downloading or exporting it again.");
      else if (err && /destroyed|Worker was terminated/i.test(err.message || "")) { /* user cancelled the password */ }
      else showError("Couldn’t open “" + file.name + "”. " + (err && err.message ? err.message : ""));
    } finally { busy(); }
  }

  function askPassword(wrong) {
    return new Promise((res) => {
      const m = modal("Password needed", `<div class="mbody"><p style="margin:0 0 10px">This PDF is protected. Type its password to open it.</p>
        <input class="tin" type="password" id="pwIn" autocomplete="off" aria-label="Password">
        ${wrong ? '<p style="color:var(--danger);margin:8px 0 0;font-weight:600">That password isn’t right. Please try again.</p>' : ""}</div>
        <div class="mfoot"><span></span><span><button type="button" class="btn" data-x>Cancel</button> <button type="button" class="btn pri" id="pwOk">Open</button></span></div>`, () => res(null));
      const inp = m.box.querySelector("#pwIn");
      const ok = () => { const v = inp.value; m.close(true); res(v); };
      m.box.querySelector("#pwOk").onclick = ok;
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") ok(); });
      setTimeout(() => inp.focus(), 30);
    });
  }

  async function startEditor(pdf) {
    S.pdf = pdf; S.raster = !!S.password; S.pages = []; S.objs = []; S.form = {}; S.fields = new Map(); S.fieldEls = new Map();
    S.undo = []; S.redo = []; S.sel = null; S.editing = null; S.dirty = false; S.armed = null; S.armedText = null;
    const n = pdf.numPages;
    for (let i = 0; i < n; i += 16) {
      const batch = [];
      for (let j = i; j < Math.min(n, i + 16); j++) batch.push(pdf.getPage(j + 1));
      (await Promise.all(batch)).forEach((proxy, k) => {
        const vp = proxy.getViewport({ scale: 1 });
        S.pages.push({ i: i + k, proxy, W: vp.width, H: vp.height, T: vp.transform.slice(), el: null, canvas: null, rz: 0, rendering: null, annotsDone: false, hots: [], visible: false });
      });
    }
    $("landing").hidden = true; editorEl.hidden = false;
    $("fileName").textContent = S.name + ".pdf"; $("fileName").title = S.name + ".pdf";
    document.title = "Signing " + S.name + ".pdf – Sign & Fill PDF";
    buildPages(); buildThumbs();
    fitWidth(true);
    S.cur = snap(); updUndo();
    setTool("select");
    if (S.raster) notice("This PDF is password-protected. Your signed copy will be saved as high-quality page images (its text won’t be selectable).");
    else if (pdf.isPureXfa) notice("This PDF uses an XFA form, which browsers can’t show as fields. Use Text to type on the page instead.");
    // count form fields in the background for a helpful hint
    countFields().then((c) => { if (c > 0 && !S.raster) notice("This PDF has " + c + " fillable field" + (c === 1 ? "" : "s") + ". Click a blue box to type in it."); });
    scroller.scrollTop = 0;
  }
  async function countFields() {
    try { const f = await S.pdf.getFieldObjects(); return f ? Object.keys(f).filter((k) => f[k].some((w) => w.type && w.type !== "button")).length : 0; } catch (e) { return 0; }
  }
  function notice(msg) { $("noticeText").textContent = msg; $("notice").hidden = false; }
  $("noticeX").onclick = () => { $("notice").hidden = true; };

  $("closeBtn").onclick = () => {
    if (S.dirty && !confirm("Close this file? Changes you haven’t downloaded will be lost.")) return;
    closeDoc();
  };
  function closeDoc() {
    closePop();
    if (S.pdf) S.pdf.destroy();
    S.pdf = null; S.pages = []; S.objs = []; S.dirty = false; pagesEl.innerHTML = ""; $("side").innerHTML = "";
    editorEl.hidden = true; $("landing").hidden = false; $("notice").hidden = true;
    document.title = "Sign PDF & Fill PDF Forms Online Free – No Sign-up | Work With Tools";
    window.scrollTo(0, 0);
  }

  /* ================= pages, zoom, rendering ================= */
  let pageIO = null;
  function buildPages() {
    pagesEl.innerHTML = "";
    if (pageIO) pageIO.disconnect();
    pageIO = new IntersectionObserver((ents) => {
      ents.forEach((en) => { const p = S.pages[+en.target.dataset.i]; p.visible = en.isIntersecting; if (en.isIntersecting) queueRender(p); });
      freeFarPages();
    }, { root: scroller, rootMargin: "800px 0px" });
    S.pages.forEach((p) => {
      const el = h("div", { class: "pg", "data-i": p.i });
      el.innerHTML = '<div class="spin">Loading page ' + (p.i + 1) + '…</div><div class="layer hotL"></div><div class="layer ffL"></div><div class="layer obL"></div><svg class="liveink"></svg><div class="pn">' + (p.i + 1) + " / " + S.pages.length + "</div>";
      p.el = el; p.hotL = el.querySelector(".hotL"); p.ffL = el.querySelector(".ffL"); p.obL = el.querySelector(".obL"); p.live = el.querySelector(".liveink");
      p.canvas = null; p.rz = 0;
      pagesEl.appendChild(el); pageIO.observe(el);
    });
    pagesEl.classList.toggle("nohot", !prefs.hot);
    applyZoom();
  }
  function applyZoom() {
    pagesEl.style.setProperty("--z", S.zoom);
    S.pages.forEach((p) => { p.el.style.width = p.W * S.zoom + "px"; p.el.style.height = p.H * S.zoom + "px"; });
    $("zoomVal").textContent = Math.round(S.zoom * 100) + "%";
    clearTimeout(applyZoom.t);
    applyZoom.t = setTimeout(() => S.pages.forEach((p) => { if (p.visible) queueRender(p); }), 140);
    S.objs.forEach((o) => { if (o.type === "text") measureText(o); });
  }
  function setZoom(z, keepCenter) {
    z = clamp(z, 0.25, 5);
    const oldZ = S.zoom; if (Math.abs(z - oldZ) < 1e-4) return;
    const cx = (scroller.scrollLeft + scroller.clientWidth / 2) / oldZ, cy = (scroller.scrollTop + scroller.clientHeight / 2) / oldZ;
    S.zoom = z; applyZoom();
    if (keepCenter !== false) { scroller.scrollLeft = cx * z - scroller.clientWidth / 2; scroller.scrollTop = cy * z - scroller.clientHeight / 2; }
  }
  function fitWidth(initial) {
    const maxW = Math.max.apply(null, S.pages.map((p) => p.W));
    let z = (scroller.clientWidth - 36) / maxW;
    if (initial) { S.zoom = clamp(Math.min(z, 1.6), 0.25, 3); applyZoom(); }
    else setZoom(clamp(z, 0.25, 3));
  }
  const ZSTEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];
  $("zoomIn").onclick = () => setZoom(ZSTEPS.find((s) => s > S.zoom + 0.01) || 5);
  $("zoomOut").onclick = () => setZoom([...ZSTEPS].reverse().find((s) => s < S.zoom - 0.01) || 0.25);
  $("zoomVal").onclick = () => fitWidth(false);
  scroller.addEventListener("wheel", (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    setZoom(S.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
  }, { passive: false });
  window.addEventListener("resize", () => { clearTimeout(window.__rz); window.__rz = setTimeout(() => S.pages.forEach((p) => p.visible && queueRender(p)), 200); });

  const rq = []; let active = 0;
  function queueRender(p) { if (!rq.includes(p)) rq.push(p); pump(); }
  function pump() {
    while (active < 2 && rq.length) {
      // render the pages nearest the middle of the screen first
      const mid = scroller.scrollTop + scroller.clientHeight / 2;
      rq.sort((a, b) => Math.abs(a.el.offsetTop + a.el.offsetHeight / 2 - mid) - Math.abs(b.el.offsetTop + b.el.offsetHeight / 2 - mid));
      const p = rq.shift(); active++;
      renderPage(p).catch((e) => console.warn(e)).finally(() => { active--; pump(); });
    }
  }
  async function renderPage(p) {
    if (!S.pdf || !p.visible) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    let s = S.zoom * dpr;
    s = Math.min(s, Math.sqrt(16e6 / (p.W * p.H)));
    if (p.canvas && Math.abs(p.rz - s) < 0.01) return;
    const c = document.createElement("canvas");
    c.className = "pc"; c.width = Math.floor(p.W * s); c.height = Math.floor(p.H * s);
    const vp = p.proxy.getViewport({ scale: s });
    const task = p.proxy.render({ canvasContext: c.getContext("2d", { alpha: false }), viewport: vp, annotationMode: pdfjsLib.AnnotationMode.ENABLE_FORMS });
    await task.promise;
    if (!p.el.isConnected) return;
    if (p.canvas) p.canvas.replaceWith(c); else { const sp = p.el.querySelector(".spin"); if (sp) sp.remove(); p.el.insertBefore(c, p.el.firstChild); }
    p.canvas = c; p.rz = s;
    if (!p.annotsDone) { p.annotsDone = true; loadAnnots(p); }
  }
  function freeFarPages() {
    if (S.pages.length <= 10) return;
    S.pages.forEach((p) => {
      if (!p.visible && p.canvas) { p.canvas.width = p.canvas.height = 0; p.canvas.remove(); p.canvas = null; p.rz = 0; }
    });
  }
  function curPage() {
    const mid = scroller.getBoundingClientRect().top + scroller.clientHeight / 2;
    let best = S.pages[0], bd = 1e9;
    S.pages.forEach((p) => { const r = p.el.getBoundingClientRect(); const d = mid < r.top ? r.top - mid : mid > r.bottom ? mid - r.bottom : 0; if (d < bd) { bd = d; best = p; } });
    return best;
  }

  /* thumbnails */
  let thumbIO = null;
  function buildThumbs() {
    const side = $("side"); side.innerHTML = "";
    if (thumbIO) thumbIO.disconnect();
    if (getComputedStyle(side).display === "none") return;
    thumbIO = new IntersectionObserver((ents) => ents.forEach((en) => {
      if (!en.isIntersecting) return;
      const b = en.target, p = S.pages[+b.dataset.i];
      thumbIO.unobserve(b);
      const c = b.querySelector("canvas"), s = 120 / p.W;
      c.width = Math.round(p.W * s); c.height = Math.round(p.H * s);
      p.proxy.render({ canvasContext: c.getContext("2d"), viewport: p.proxy.getViewport({ scale: s }) }).promise.catch(() => {});
    }), { root: side, rootMargin: "300px 0px" });
    S.pages.forEach((p) => {
      const b = h("button", { type: "button", class: "thumb", "data-i": p.i, "aria-label": "Go to page " + (p.i + 1) }, '<canvas class="tc" style="aspect-ratio:' + p.W + "/" + p.H + '"></canvas>' + (p.i + 1));
      b.onclick = () => scroller.scrollTo({ top: p.el.offsetTop - 12, behavior: "smooth" });
      side.appendChild(b); thumbIO.observe(b);
    });
    markThumbs();
  }
  function markThumbs() {
    const used = new Set(S.objs.map((o) => o.page));
    document.querySelectorAll(".thumb").forEach((b) => {
      const has = used.has(+b.dataset.i), d = b.querySelector(".dot");
      if (has && !d) b.appendChild(h("span", { class: "dot", title: "Edited" })); else if (!has && d) d.remove();
    });
  }
  scroller.addEventListener("scroll", () => {
    if (scroller.__raf) return;
    scroller.__raf = requestAnimationFrame(() => {
      scroller.__raf = 0;
      const p = curPage(); if (!p) return;
      document.querySelectorAll(".thumb").forEach((b) => b.classList.toggle("on", +b.dataset.i === p.i));
      const on = document.querySelector(".thumb.on"), side = $("side");
      if (on && (on.offsetTop < side.scrollTop || on.offsetTop + on.offsetHeight > side.scrollTop + side.clientHeight)) side.scrollTop = on.offsetTop - 40;
    });
  }, { passive: true });

  /* ================= form fields + detected blank lines ================= */
  async function loadAnnots(p) {
    let annots = [];
    try { annots = await p.proxy.getAnnotations({ intent: "display" }); } catch (e) { annots = []; }
    const rects = [];
    annots.forEach((a) => {
      if (a.subtype !== "Widget" || !a.fieldName || a.hidden) return;
      const [x1, y1] = mApply(p.T, a.rect[0], a.rect[1]), [x2, y2] = mApply(p.T, a.rect[2], a.rect[3]);
      const m = { name: a.fieldName, page: p.i, x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1), ro: !!a.readOnly };
      if (m.w < 2 || m.h < 2) return;
      const fs = a.defaultAppearanceData && a.defaultAppearanceData.fontSize;
      if (a.fieldType === "Tx") {
        Object.assign(m, { type: "text", multi: !!a.multiLine, maxLen: a.maxLen || 0, align: a.textAlignment || 0, init: typeof a.fieldValue === "string" ? a.fieldValue : "", pw: !!a.password });
        // pdf.js reports the size used by the field's look; keep it readable and inside the box
        m.fs = m.multi ? (fs > 0 ? Math.min(fs, 12) : 10) : fs > 0 ? Math.min(fs, m.h * 0.72) : clamp(m.h * 0.62, 6, 12);
      } else if (a.fieldType === "Btn" && a.checkBox) {
        Object.assign(m, { type: "check", exp: a.exportValue, init: !!a.fieldValue && a.fieldValue !== "Off" && (a.fieldValue === a.exportValue || !a.exportValue) });
      } else if (a.fieldType === "Btn" && a.radioButton) {
        Object.assign(m, { type: "radio", bv: a.buttonValue, init: a.fieldValue && a.fieldValue !== "Off" ? a.fieldValue : null });
      } else if (a.fieldType === "Ch") {
        const v = Array.isArray(a.fieldValue) ? a.fieldValue[0] : a.fieldValue;
        Object.assign(m, { type: "choice", opts: (a.options || []).map((o) => ({ v: o.exportValue, t: o.displayValue })), init: v || "", combo: !!a.combo, fs: fs > 0 ? Math.min(fs, m.h * 0.72) : clamp(m.h * 0.6, 6, 12) });
      } else if (a.fieldType === "Sig") {
        m.type = "sig";
      } else return;
      if (!S.fields.has(m.name)) S.fields.set(m.name, []);
      S.fields.get(m.name).push(m);
      rects.push(m);
      p.ffL.appendChild(fieldEl(m));
    });
    await findBlanks(p, rects);
  }
  const fieldVal = (m) => (Object.prototype.hasOwnProperty.call(S.form, m.name) ? S.form[m.name] : m.init);
  const CHECK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg>';
  function fieldEl(m) {
    let el;
    const pos = "--x:" + m.x + ";--y:" + m.y + ";--w:" + m.w + ";--h:" + m.h + ";";
    if (m.type === "text") {
      el = h("div", { class: "ff", style: pos + "--fs:" + m.fs });
      const inp = document.createElement(m.multi ? "textarea" : "input");
      if (!m.multi) inp.type = m.pw ? "password" : "text";
      if (m.maxLen) inp.maxLength = m.maxLen;
      inp.style.textAlign = ["left", "center", "right"][m.align] || "left";
      inp.setAttribute("aria-label", m.name); inp.spellcheck = false; inp.autocomplete = "off";
      inp.value = fieldVal(m) || "";
      inp.addEventListener("input", () => { S.form[m.name] = inp.value; syncField(m.name, inp); S.dirty = true; });
      inp.addEventListener("change", () => commit());
      if (m.ro) { inp.readOnly = true; el.classList.add("ro"); }
      el.appendChild(inp);
    } else if (m.type === "check" || m.type === "radio") {
      el = h("div", { class: "ff " + (m.type === "check" ? "cb" : "rb"), style: pos, role: m.type === "check" ? "checkbox" : "radio", tabindex: "0", "aria-label": m.name },
        m.type === "check" ? CHECK_SVG : '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6" fill="#000"/></svg>');
      const toggle = () => {
        if (m.ro) return;
        if (m.type === "check") S.form[m.name] = !fieldVal(m);
        else S.form[m.name] = fieldVal(m) === m.bv ? null : m.bv;
        syncField(m.name); commit();
      };
      el.addEventListener("click", toggle);
      el.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(); } });
    } else if (m.type === "choice") {
      el = h("div", { class: "ff", style: pos + "--fs:" + m.fs });
      const sel = h("select", { "aria-label": m.name });
      sel.innerHTML = '<option value=""></option>' + m.opts.map((o) => '<option value="' + esc(o.v) + '">' + esc(o.t) + "</option>").join("");
      sel.value = fieldVal(m) || "";
      sel.addEventListener("change", () => { S.form[m.name] = sel.value; syncField(m.name, sel); commit(); });
      el.appendChild(sel);
    } else {
      el = h("div", { class: "ff sigf", style: pos, role: "button", tabindex: "0", title: "Click to sign here" }, "✍ Sign here");
      el.addEventListener("click", () => signIntoRect(m.page, m, el));
    }
    if (m.ro) el.classList.add("ro");
    el._m = m;
    if (!S.fieldEls.has(m.name)) S.fieldEls.set(m.name, []);
    S.fieldEls.get(m.name).push(el);
    paintField(el);
    return el;
  }
  function paintField(el) {
    const m = el._m, v = fieldVal(m);
    if (m.type === "check") { el.classList.toggle("on", !!v); el.setAttribute("aria-checked", !!v); }
    else if (m.type === "radio") { el.classList.toggle("on", v === m.bv); el.setAttribute("aria-checked", v === m.bv); }
    else if (m.type === "text" || m.type === "choice") { el.classList.toggle("filled", !!v); }
  }
  function syncField(name, from) {
    (S.fieldEls.get(name) || []).forEach((el) => {
      const inp = el.querySelector("input,textarea,select");
      if (inp && inp !== from) inp.value = fieldVal(el._m) || "";
      paintField(el);
    });
  }
  function repaintAllFields() { S.fieldEls.forEach((list) => list.forEach((el) => { const inp = el.querySelector("input,textarea,select"); if (inp) inp.value = fieldVal(el._m) || ""; paintField(el); })); }

  const mctx = document.createElement("canvas").getContext("2d");
  async function findBlanks(p, fieldRects) {
    let tc; try { tc = await p.proxy.getTextContent(); } catch (e) { return; }
    mctx.font = "100px Helvetica, Arial, sans-serif";
    const RE = /_{4,}|\.{8,}|…{3,}|-{8,}|[☐□❑◻▢]/g;
    tc.items.forEach((it) => {
      if (!it.str || !RE.test(it.str)) return;
      RE.lastIndex = 0;
      const [a, b, c, d, e, f] = it.transform, len = Math.hypot(a, b) || 1, fh = Math.hypot(c, d);
      const s = mApply(p.T, e, f), t = mApply(p.T, e + (a / len) * it.width, f + (b / len) * it.width);
      if (Math.abs(s[1] - t[1]) > 1.5 || t[0] <= s[0]) return; // only left-to-right horizontal text
      const total = mctx.measureText(it.str).width || 1;
      let m;
      while ((m = RE.exec(it.str))) {
        const f0 = mctx.measureText(it.str.slice(0, m.index)).width / total, f1 = mctx.measureText(it.str.slice(0, m.index + m[0].length)).width / total;
        const x0 = s[0] + (t[0] - s[0]) * f0, x1 = s[0] + (t[0] - s[0]) * f1, base = s[1];
        const box = /[☐□❑◻▢]/.test(m[0]);
        const hot = box ? { kind: "box", x: x0, y: base - fh * 0.85, w: Math.max(fh * 0.85, x1 - x0), h: fh * 0.9, fs: fh }
          : { kind: "line", x: x0, y: base - fh * 1.25, w: x1 - x0, h: fh * 1.25 + 2, base, fs: fh };
        if (!box && hot.w < 22) continue;
        if (fieldRects.some((r) => hot.x < r.x + r.w && hot.x + hot.w > r.x && hot.y < r.y + r.h && hot.y + hot.h > r.y)) continue;
        p.hots.push(hot);
        const el = h("div", { class: "hot", style: "--x:" + hot.x + ";--y:" + hot.y + ";--w:" + hot.w + ";--h:" + hot.h, title: box ? "Click to tick" : "Click to type" });
        el.addEventListener("click", (ev) => { ev.stopPropagation(); useHot(p, hot, el); });
        p.hotL.appendChild(el);
      }
    });
  }
  function useHot(p, hot, el) {
    if (hot.kind === "box") {
      const sz = hot.h * 0.95;
      addObj(markObj("check", p.i, hot.x + hot.w / 2 - sz / 2, hot.y + hot.h / 2 - sz / 2, sz, S.style.mark)); commit();
      el.remove(); return;
    }
    const size = clamp(Math.round(hot.fs * 0.95 * 2) / 2, 7, 14);
    const o = textObj(p.i, hot.x + 3, 0, S.armedText || "");
    o.size = size;
    o.y = hot.base - 2.5 - baseRatio(o.font, o.bold) * size;
    S.armedText = null;
    addObj(o); select(o.id); if (!o.text) startEdit(o); else commit();
  }

  /* ================= objects ================= */
  // Every object: { id, page, type, x, y, w, h, ... } in PDF points, visible orientation, top-left origin.
  function textObj(page, x, y, text) {
    return { id: uid(), page, type: "text", x, y, w: 10, h: 14, text: text || "", font: S.style.font, size: S.style.size, color: S.style.color, bold: S.style.bold };
  }
  function pathObj(page, x, y, w, ast, role) {
    const hgt = w * (ast.vh / ast.vw);
    return { id: uid(), page, type: "path", role: role || "ink", x, y, w, h: hgt, d: ast.d, vw: ast.vw, vh: ast.vh, color: ast.color || "#000000" };
  }
  function imgObj(page, x, y, w, ast, role) {
    return { id: uid(), page, type: "image", role: role || "image", x, y, w, h: w * (ast.nh / ast.nw), src: ast.src, nw: ast.nw, nh: ast.nh };
  }
  const MARKS = {};
  function markObj(kind, page, x, y, size, color) {
    if (!MARKS[kind]) {
      const strokes = kind === "check" ? [[[3.5, 12.8], [9.3, 18.3], [20.5, 5.8]]] : kind === "cross" ? [[[5.5, 5.5], [18.5, 18.5]], [[18.5, 5.5], [5.5, 18.5]]] : null;
      MARKS[kind] = strokes ? inkPath(strokes.map((s) => s.map(([x, y]) => ({ x, y }))), 2.9, { smooth: false, variable: false, box: [0, 0, 24, 24] })
        : { d: circlePath(12, 12, 6), vw: 24, vh: 24 };
    }
    return Object.assign(pathObj(page, x, y, size, MARKS[kind], "mark"), { color, mark: kind });
  }
  const objById = (id) => S.objs.find((o) => o.id === id);
  const pageOf = (o) => S.pages[o.page];
  function addObj(o) { S.objs.push(o); renderObj(o); markThumbs(); return o; }
  function removeObj(o) { S.objs = S.objs.filter((x) => x !== o); const el = elOf(o); if (el) el.remove(); if (S.sel === o.id) S.sel = null; markThumbs(); renderProps(); }
  const elOf = (o) => pagesEl.querySelector('.ob[data-id="' + o.id + '"]');

  function renderObj(o) {
    const p = pageOf(o); if (!p) return;
    let el = elOf(o);
    if (!el || el.parentNode !== p.obL) {
      if (el) el.remove();
      el = h("div", { class: "ob", "data-id": o.id });
      p.obL.appendChild(el);
    }
    el.className = "ob " + o.type + (o.type === "rect" ? " " + o.kind : "") + (o.type !== "text" ? " fixed" : "") + (S.sel === o.id ? " sel" : "") + (S.editing === o.id ? " editing" : "");
    el.style.setProperty("--x", o.x); el.style.setProperty("--y", o.y); el.style.setProperty("--w", o.w); el.style.setProperty("--h", o.h);
    if (o.type === "text") {
      let tx = el.querySelector(".tx");
      if (!tx) { tx = h("div", { class: "tx", "data-ph": "Type here", spellcheck: "false" }); el.insertBefore(tx, el.firstChild); }
      tx.style.fontFamily = FONTS[o.font].css; tx.style.fontWeight = o.bold ? 700 : 400; tx.style.color = o.color;
      el.style.setProperty("--fs", o.size);
      if (S.editing !== o.id && tx.textContent !== o.text) tx.textContent = o.text;
      measureText(o, el);
    } else if (o.type === "image") {
      let img = el.querySelector("img");
      if (!img) { img = h("img", { alt: "", draggable: "false" }); el.insertBefore(img, el.firstChild); }
      if (img.getAttribute("src") !== o.src) img.src = o.src;
    } else if (o.type === "path") {
      let svg = el.querySelector("svg.art");
      if (!svg) { el.insertAdjacentHTML("afterbegin", '<svg class="art" preserveAspectRatio="none"><path/></svg>'); svg = el.querySelector("svg.art"); }
      svg.setAttribute("viewBox", "0 0 " + o.vw + " " + o.vh);
      const path = svg.firstChild; if (path.getAttribute("d") !== o.d) path.setAttribute("d", o.d); path.setAttribute("fill", o.color);
    } else if (o.type === "rect") {
      el.style.background = o.kind === "white" ? "#fff" : o.kind === "hl" ? o.color : "transparent";
      el.style.mixBlendMode = o.kind === "hl" ? "multiply" : "";
      el.style.border = o.kind === "box" ? "calc(" + o.bw + "px * var(--z)) solid " + o.color : "";
      el.style.boxSizing = "border-box";
    }
    decorate(o, el);
    return el;
  }
  function measureText(o, el) {
    el = el || elOf(o); if (!el) return;
    const z = S.zoom;
    o.w = Math.max(4, el.offsetWidth / z); o.h = Math.max(o.size * 1.2, el.offsetHeight / z);
  }
  const QA_ICONS = {
    edit: '<path d="M15 4l5 5L9 20H4v-5z"/>', dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    del: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  };
  function decorate(o, el) {
    el.querySelectorAll(".hd,.qa").forEach((n) => n.remove());
    if (S.sel !== o.id || S.editing === o.id) return;
    ["nw", "ne", "sw", "se"].forEach((c) => el.appendChild(h("div", { class: "hd " + c, "data-c": c })));
    const qa = h("div", { class: "qa" + (o.y * S.zoom < 50 ? " below" : "") });
    const btn = (k, title) => '<button type="button" data-qa="' + k + '" title="' + title + '" aria-label="' + title + '"><svg viewBox="0 0 24 24">' + QA_ICONS[k] + "</svg></button>";
    qa.innerHTML = (o.type === "text" ? btn("edit", "Edit text") : "") + btn("dup", "Duplicate") + btn("del", "Delete");
    el.appendChild(qa);
  }
  function select(id) {
    if (S.editing && S.editing !== id) endEdit();
    const prev = S.sel; S.sel = id;
    if (prev && prev !== id) { const po = objById(prev); if (po) renderObj(po); }
    if (id) { const o = objById(id); if (o) renderObj(o); }
    renderProps();
  }
  function startEdit(o) {
    S.editing = o.id; S.sel = o.id; renderObj(o);
    const tx = elOf(o).querySelector(".tx");
    try { tx.contentEditable = "plaintext-only"; } catch (e) { tx.contentEditable = "true"; }
    if (tx.contentEditable !== "plaintext-only") tx.contentEditable = "true";
    tx.focus();
    const r = document.createRange(); r.selectNodeContents(tx); r.collapse(false);
    const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    o._before = o.text;
    renderProps();
  }
  function endEdit() {
    const o = objById(S.editing); S.editing = null;
    if (!o) return;
    const el = elOf(o), tx = el && el.querySelector(".tx");
    if (tx) { o.text = readTx(tx); tx.contentEditable = "false"; }
    if (!o.text.trim()) { removeObj(o); if (o._before) commit(); return; }
    renderObj(o);
    if (o.text !== o._before) commit();
    renderProps();
  }
  const readTx = (tx) => (tx.innerText || "").replace(/\r/g, "").replace(/\n$/, "").replace(/\t/g, "    ");
  pagesEl.addEventListener("input", (e) => {
    const tx = e.target.closest && e.target.closest(".tx"); if (!tx) return;
    const o = objById(tx.parentNode.dataset.id); if (!o) return;
    o.text = readTx(tx); measureText(o); S.dirty = true;
  });
  pagesEl.addEventListener("paste", (e) => {
    const tx = e.target.closest && e.target.closest(".tx"); if (!tx) return;
    e.preventDefault();
    const t = (e.clipboardData || window.clipboardData).getData("text/plain");
    document.execCommand("insertText", false, t);
  });
  pagesEl.addEventListener("focusout", (e) => {
    const tx = e.target.closest && e.target.closest(".tx");
    if (tx && S.editing === tx.parentNode.dataset.id) setTimeout(() => { if (S.editing === tx.parentNode.dataset.id && document.activeElement !== tx) endEdit(); }, 0);
  });
  pagesEl.addEventListener("dblclick", (e) => {
    const el = e.target.closest(".ob"); if (!el) return;
    const o = objById(el.dataset.id); if (o && o.type === "text") startEdit(o);
  });
  pagesEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-qa]"); if (!b) return;
    e.stopPropagation();
    const o = objById(b.closest(".ob").dataset.id); if (!o) return;
    const k = b.dataset.qa;
    if (k === "edit") startEdit(o);
    else if (k === "dup") duplicate(o);
    else if (k === "del") { removeObj(o); commit(); }
  });
  function duplicate(o) {
    const c = Object.assign({}, o, { id: uid(), x: o.x + 12, y: o.y + 12 });
    delete c._fresh; addObj(c); select(c.id); commit();
  }
  function copyToAllPages(o) {
    const src = pageOf(o); let n = 0;
    S.pages.forEach((p) => {
      if (p.i === o.page) return;
      const c = Object.assign({}, o, { id: uid(), page: p.i });
      c.x = clamp((o.x / src.W) * p.W, 0, Math.max(0, p.W - o.w)); c.y = clamp((o.y / src.H) * p.H, 0, Math.max(0, p.H - o.h));
      delete c._fresh; addObj(c); n++;
    });
    commit(); toast(n ? "Added to " + n + " more page" + (n === 1 ? "" : "s") : "This PDF has only one page");
  }

  /* ================= pointer interaction on pages ================= */
  let drag = null;
  const PLACE_TOOLS = ["text", "date", "check", "cross", "dot", "sig", "ini", "image"];
  function ptIn(p, e) { const r = p.el.getBoundingClientRect(); return { x: (e.clientX - r.left) / S.zoom, y: (e.clientY - r.top) / S.zoom }; }

  pagesEl.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    const pgEl = e.target.closest(".pg"); if (!pgEl) return;
    const p = S.pages[+pgEl.dataset.i];
    if (e.target.closest(".qa")) return;
    const hd = e.target.closest(".hd"), obEl = e.target.closest(".ob");
    if (hd || obEl) {
      const o = objById(obEl.dataset.id); if (!o) return;
      if (S.editing === o.id && !hd) return; // let the caret move while typing
      e.preventDefault();
      const wasSel = S.sel === o.id;
      if (!wasSel || S.editing) select(o.id);
      drag = { mode: hd ? "resize" : "move", c: hd && hd.dataset.c, o, sx: e.clientX, sy: e.clientY, o0: { x: o.x, y: o.y, w: o.w, h: o.h, size: o.size }, moved: false, wasSel, pid: e.pointerId };
      try { (hd || obEl).setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
      return;
    }
    if (e.target.closest(".ff,.hot")) return;
    // empty page area
    if (S.editing) { endEdit(); if (S.tool === "text" && !S.armedText) { select(null); return; } }
    if (S.tool === "select") { select(null); return; }
    if (S.tool === "draw") { e.preventDefault(); startInk(p, e); return; }
    if (S.tool === "hl" || S.tool === "white" || S.tool === "box") { e.preventDefault(); startRect(p, e); return; }
    if (PLACE_TOOLS.includes(S.tool)) drag = { mode: "tap", p, sx: e.clientX, sy: e.clientY, pid: e.pointerId };
  });
  window.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.pid) return;
    const dx = (e.clientX - drag.sx) / S.zoom, dy = (e.clientY - drag.sy) / S.zoom;
    if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 4) drag.moved = true;
    if (drag.mode === "tap") return;
    if (drag.mode === "ink") return moveInk(e);
    if (drag.mode === "rect") return moveRect(e);
    if (!drag.moved) return;
    const o = drag.o, o0 = drag.o0, p = pageOf(o);
    if (drag.mode === "move") {
      o.x = clamp(o0.x + dx, -o.w * 0.6, p.W - o.w * 0.4); o.y = clamp(o0.y + dy, -o.h * 0.6, p.H - o.h * 0.4);
      const el = elOf(o); el.style.setProperty("--x", o.x); el.style.setProperty("--y", o.y);
      delete o._fresh;
      return;
    }
    // resize
    const c = drag.c, free = o.type === "rect";
    let w = o0.w + (c === "se" || c === "ne" ? dx : -dx);
    if (free) {
      let hh = o0.h + (c === "se" || c === "sw" ? dy : -dy);
      w = Math.max(4, w); hh = Math.max(3, hh);
      o.w = w; o.h = hh;
      o.x = c === "nw" || c === "sw" ? o0.x + o0.w - w : o0.x;
      o.y = c === "nw" || c === "ne" ? o0.y + o0.h - hh : o0.y;
      renderObj(o); return;
    }
    w = Math.max(o.type === "text" ? 6 : 8, w);
    if (o.type === "text") {
      o.size = clamp(Math.round(o0.size * (w / o0.w) * 4) / 4, 4, 300);
      renderObj(o);
    } else { o.w = w; o.h = w * (o0.h / o0.w); }
    o.x = c === "nw" || c === "sw" ? o0.x + o0.w - o.w : o0.x;
    o.y = c === "nw" || c === "ne" ? o0.y + o0.h - o.h : o0.y;
    delete o._fresh;
    renderObj(o);
  });
  function endPointer(e, cancelled) {
    if (!drag || e.pointerId !== drag.pid) return;
    const d = drag; drag = null;
    if (d.mode === "ink") return endInk(d, cancelled);
    if (d.mode === "rect") return endRect(d, cancelled);
    if (d.mode === "tap") { if (!cancelled && !d.moved) placeAt(d.p, ptIn(d.p, e)); return; }
    const o = d.o;
    if (!d.moved) {
      if (d.mode === "move" && d.wasSel && o.type === "text") startEdit(o);
      return;
    }
    if (d.mode === "move") moveAcrossPages(o, e);
    if (o.type === "text") renderProps();
    commit();
  }
  window.addEventListener("pointerup", (e) => endPointer(e, false));
  window.addEventListener("pointercancel", (e) => endPointer(e, true));

  function moveAcrossPages(o, e) {
    const target = document.elementsFromPoint(e.clientX, e.clientY).map((n) => n.closest && n.closest(".pg")).find(Boolean);
    if (!target || +target.dataset.i === o.page) return;
    const el = elOf(o), r = el.getBoundingClientRect(), tr = target.getBoundingClientRect(), np = S.pages[+target.dataset.i];
    o.page = np.i; o.x = clamp((r.left - tr.left) / S.zoom, 0, Math.max(0, np.W - o.w)); o.y = clamp((r.top - tr.top) / S.zoom, 0, Math.max(0, np.H - o.h));
    renderObj(o); markThumbs();
  }

  function placeAt(p, pt) {
    const t = S.tool;
    if (t === "text") {
      const o = textObj(p.i, pt.x, 0, S.armedText || "");
      o.y = pt.y - o.size * 0.62;
      const hadPreset = !!S.armedText; S.armedText = null;
      addObj(o); select(o.id);
      if (hadPreset) { commit(); setTool("select"); } else startEdit(o);
      return;
    }
    if (t === "date") {
      const o = textObj(p.i, pt.x, 0, fmtDate(new Date(), prefs.dateFmt)); o.isDate = true; o.date = Date.now();
      o.y = pt.y - o.size * 0.62;
      addObj(o); select(o.id); commit(); setTool("select");
      return;
    }
    if (t === "check" || t === "cross" || t === "dot") {
      const sz = t === "dot" ? S.style.markSize * 0.7 : S.style.markSize;
      const o = markObj(t, p.i, pt.x - sz / 2, pt.y - sz / 2, sz, S.style.mark);
      addObj(o); commit(); return;
    }
    if ((t === "sig" || t === "ini" || t === "image") && S.armed) {
      const a = S.armed, w0 = t === "sig" ? 150 : t === "ini" ? 56 : Math.min(200, p.W * 0.4);
      let w = w0, hh = w * ((a.vh || a.nh) / (a.vw || a.nw));
      const maxH = t === "image" ? p.H * 0.5 : t === "sig" ? 60 : 34;
      if (hh > maxH) { w *= maxH / hh; hh = maxH; }
      const o = a.kind === "path" ? pathObj(p.i, pt.x - w / 2, pt.y - hh / 2, w, a, t === "image" ? "image" : t) : imgObj(p.i, pt.x - w / 2, pt.y - hh / 2, w, a, t === "image" ? "image" : t);
      addObj(o); select(o.id); commit();
      setTool("select");
    }
  }
  function signIntoRect(pageIdx, r, anchor) {
    const go = (a) => {
      const box = { w: r.w - 4, h: r.h - 4 };
      const ar = (a.vw || a.nw) / (a.vh || a.nh);
      let w = box.w, hh = w / ar; if (hh > box.h) { hh = box.h; w = hh * ar; }
      const x = r.x + 2, y = r.y + (r.h - hh) / 2;
      const o = a.kind === "path" ? pathObj(pageIdx, x, y, w, a, "sig") : imgObj(pageIdx, x, y, w, a, "sig");
      addObj(o); select(o.id); commit(); setTool("select");
    };
    if (S.armed && S.tool === "sig") return go(S.armed);
    chooseAsset("sig", anchor || null, go);
  }

  /* --- freehand drawing on the page --- */
  function startInk(p, e) {
    drag = { mode: "ink", p, pid: e.pointerId, pts: [ptT(p, e)], sx: e.clientX, sy: e.clientY };
    try { p.el.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
    p.live.innerHTML = '<polyline fill="none" stroke="' + S.style.ink + '" stroke-width="' + S.style.inkW * S.zoom + '" stroke-linecap="round" stroke-linejoin="round"/>';
    p.live.setAttribute("width", p.W * S.zoom); p.live.setAttribute("height", p.H * S.zoom);
  }
  function ptT(p, e) { const q = ptIn(p, e); return { x: q.x, y: q.y, t: e.timeStamp, p: e.pointerType === "pen" ? e.pressure : 0.5 }; }
  function moveInk(e) {
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    (evs.length ? evs : [e]).forEach((ev) => drag.pts.push(ptT(drag.p, ev)));
    drag.p.live.firstChild.setAttribute("points", drag.pts.map((q) => r2(q.x * S.zoom) + "," + r2(q.y * S.zoom)).join(" "));
  }
  function endInk(d, cancelled) {
    const p = d.p, pts = d.pts;
    p.live.innerHTML = "";
    if (cancelled || !pts || !pts.length) return;
    const now = Date.now();
    const prev = S.objs[S.objs.length - 1];
    // strokes drawn quickly one after another become one drawing (e.g. a handwritten signature)
    if (prev && prev.type === "path" && prev.role === "ink" && prev.page === p.i && prev._fresh && now - prev._fresh < 1600 && prev.color === S.style.ink) {
      prev.raw = prev.raw.concat([pts]); prev._fresh = now;
      Object.assign(prev, inkFromRaw(prev.raw, prev.inkW));
      renderObj(prev); commit(); return;
    }
    const o = Object.assign({ id: uid(), page: p.i, type: "path", role: "ink", color: S.style.ink, raw: [pts], inkW: S.style.inkW, _fresh: now }, inkFromRaw([pts], S.style.inkW));
    addObj(o); commit();
  }
  function inkFromRaw(raw, wpt) {
    const r = inkPath(raw, wpt, { variable: true, pad: 0 });
    return { x: r.x0, y: r.y0, w: Math.max(1, r.vw), h: Math.max(1, r.vh), d: r.d, vw: Math.max(1, r.vw), vh: Math.max(1, r.vh) };
  }

  /* --- rectangles: highlight, white-out, box --- */
  function startRect(p, e) {
    const s = ptIn(p, e);
    const rb = h("div", { class: "rubber" }); p.el.appendChild(rb);
    drag = { mode: "rect", p, pid: e.pointerId, s, rb, sx: e.clientX, sy: e.clientY };
    try { p.el.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
  }
  function moveRect(e) {
    const q = ptIn(drag.p, e), s = drag.s;
    drag.q = q;
    Object.assign(drag.rb.style, { left: Math.min(s.x, q.x) * S.zoom + "px", top: Math.min(s.y, q.y) * S.zoom + "px", width: Math.abs(q.x - s.x) * S.zoom + "px", height: Math.abs(q.y - s.y) * S.zoom + "px" });
  }
  function endRect(d, cancelled) {
    d.rb.remove();
    if (cancelled) return;
    const s = d.s, q = d.q || s, kind = S.tool;
    let x = Math.min(s.x, q.x), y = Math.min(s.y, q.y), w = Math.abs(q.x - s.x), hh = Math.abs(q.y - s.y);
    if (w < 4 && hh < 4) { w = kind === "box" ? 120 : 110; hh = kind === "box" ? 60 : kind === "hl" ? 14 : 16; x = s.x - w / 2; y = s.y - hh / 2; }
    else if (kind !== "box" && hh < 8) { const cy = y + hh / 2; hh = 14; y = cy - hh / 2; } // a quick sideways swipe covers one line of text
    const o = { id: uid(), page: d.p.i, type: "rect", kind, x, y, w: Math.max(3, w), h: Math.max(3, hh), color: kind === "hl" ? S.style.hl : kind === "box" ? S.style.box : "#ffffff", bw: S.style.boxW };
    addObj(o); select(o.id); commit();
  }

  /* --- ghost preview of what will be placed --- */
  const ghost = h("div", { class: "ghost", hidden: "" }); document.body.appendChild(ghost);
  pagesEl.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || drag || !S.armed || !["sig", "ini", "image"].includes(S.tool)) { ghost.hidden = true; return; }
    const a = S.armed, w0 = (S.tool === "sig" ? 150 : S.tool === "ini" ? 56 : 200) * S.zoom;
    const hh = w0 * ((a.vh || a.nh) / (a.vw || a.nw));
    if (ghost._a !== a) { ghost._a = a; ghost.innerHTML = assetHTML(a); }
    Object.assign(ghost.style, { left: e.clientX - w0 / 2 + "px", top: e.clientY - hh / 2 + "px", width: w0 + "px", height: hh + "px" });
    ghost.hidden = !e.target.closest(".pg");
  });
  pagesEl.addEventListener("pointerleave", () => { ghost.hidden = true; });
  function assetHTML(a) {
    return a.kind === "path" ? '<svg viewBox="0 0 ' + a.vw + " " + a.vh + '" preserveAspectRatio="none"><path fill="' + esc(a.color) + '" d="' + a.d + '"/></svg>' : '<img alt="" src="' + a.src + '">';
  }

  /* ================= ink → vector outline ================= */
  // Turns pointer strokes into one filled SVG path made of round "capsules". Filled shapes with the same winding
  // join cleanly with the non-zero rule, so the result looks like real pen ink and stays vector in the PDF.
  function circlePath(cx, cy, r) {
    const k = 0.5523 * r, f = r2;
    return "M" + f(cx + r) + " " + f(cy) + "C" + f(cx + r) + " " + f(cy + k) + " " + f(cx + k) + " " + f(cy + r) + " " + f(cx) + " " + f(cy + r) +
      "C" + f(cx - k) + " " + f(cy + r) + " " + f(cx - r) + " " + f(cy + k) + " " + f(cx - r) + " " + f(cy) +
      "C" + f(cx - r) + " " + f(cy - k) + " " + f(cx - k) + " " + f(cy - r) + " " + f(cx) + " " + f(cy - r) +
      "C" + f(cx + k) + " " + f(cy - r) + " " + f(cx + r) + " " + f(cy - k) + " " + f(cx + r) + " " + f(cy) + "Z";
  }
  function inkPath(strokes, baseW, opt) {
    opt = opt || {};
    const shapes = [];
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    strokes.forEach((raw) => {
      let pts = raw.filter((q, i) => i === 0 || Math.hypot(q.x - raw[i - 1].x, q.y - raw[i - 1].y) > baseW * 0.12);
      if (!pts.length) return;
      if (opt.smooth !== false && pts.length > 2) pts = catmull(pts, Math.max(0.6, baseW * 0.45));
      const n = pts.length, hasP = pts.some((q) => q.p && Math.abs(q.p - 0.5) > 0.01);
      let w = baseW;
      const ws = pts.map((q, i) => {
        if (opt.variable) {
          let target;
          if (hasP) target = baseW * (0.35 + 1.1 * (q.p || 0.5));
          else {
            const pr = pts[Math.max(0, i - 1)], dt = Math.max(1, (q.t || 0) - (pr.t || 0)), v = Math.hypot(q.x - pr.x, q.y - pr.y) / dt / baseW;
            target = baseW * clamp(1.3 - v * 0.55, 0.5, 1.3);
          }
          w = i === 0 ? target : w + (target - w) * 0.22;
        }
        let r = w;
        if (opt.variable && n > 6) { if (i < 4) r *= 0.65 + 0.0875 * i; if (i > n - 7) r *= 0.45 + 0.09 * (n - 1 - i); }
        return Math.max(baseW * 0.18, r) / 2;
      });
      for (let i = 0; i < n; i++) {
        const q = pts[i], r = ws[i];
        x0 = Math.min(x0, q.x - r); y0 = Math.min(y0, q.y - r); x1 = Math.max(x1, q.x + r); y1 = Math.max(y1, q.y + r);
        let sharp = i === 0 || i === n - 1;
        if (!sharp) {
          const a = pts[i - 1], b = pts[i + 1], ang = Math.abs(Math.atan2(b.y - q.y, b.x - q.x) - Math.atan2(q.y - a.y, q.x - a.x));
          sharp = Math.min(ang, Math.PI * 2 - ang) > 0.22 || i % 6 === 0;
        }
        if (sharp || n === 1) shapes.push({ c: [q.x, q.y, r] });
        if (i < n - 1) {
          const b = pts[i + 1], rb = ws[i + 1], L = Math.hypot(b.x - q.x, b.y - q.y);
          if (L < 1e-6) continue;
          const nx = -(b.y - q.y) / L, ny = (b.x - q.x) / L;
          let quad = [[q.x + nx * r, q.y + ny * r], [b.x + nx * rb, b.y + ny * rb], [b.x - nx * rb, b.y - ny * rb], [q.x - nx * r, q.y - ny * r]];
          let area = 0; for (let k = 0; k < 4; k++) { const A = quad[k], B = quad[(k + 1) % 4]; area += A[0] * B[1] - B[0] * A[1]; }
          if (area < 0) quad = [quad[0], quad[3], quad[2], quad[1]];
          shapes.push({ q: quad });
        }
      }
    });
    if (opt.box) { x0 = opt.box[0]; y0 = opt.box[1]; x1 = opt.box[2]; y1 = opt.box[3]; }
    const pad = opt.pad || 0; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    const ox = opt.box ? 0 : x0, oy = opt.box ? 0 : y0;
    let d = "";
    shapes.forEach((s) => {
      if (s.c) d += circlePath(s.c[0] - ox, s.c[1] - oy, s.c[2]);
      else d += "M" + s.q.map((p) => r2(p[0] - ox) + " " + r2(p[1] - oy)).join("L") + "Z";
    });
    return { d, vw: r2(x1 - x0), vh: r2(y1 - y0), x0, y0 };
  }
  function catmull(p, step) {
    const out = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
      const n = Math.max(1, Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / step));
      for (let k = 1; k <= n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        out.push({
          x: 0.5 * (2 * b.x + (-a.x + c.x) * t + (2 * a.x - 5 * b.x + 4 * c.x - d.x) * t2 + (-a.x + 3 * b.x - 3 * c.x + d.x) * t3),
          y: 0.5 * (2 * b.y + (-a.y + c.y) * t + (2 * a.y - 5 * b.y + 4 * c.y - d.y) * t2 + (-a.y + 3 * b.y - 3 * c.y + d.y) * t3),
          t: (b.t || 0) + ((c.t || 0) - (b.t || 0)) * t, p: (b.p || 0.5) + ((c.p || 0.5) - (b.p || 0.5)) * t,
        });
      }
    }
    return out;
  }

  /* ================= tools & properties bar ================= */
  const TOOL_HINT = {
    select: "<b>Select:</b> click anything you added to move, resize or change it. Click a blue field or a blank line to type.",
    text: "<b>Text:</b> click on the page where you want to type. Tip: click a blank line ____ to type right on it.",
    date: "<b>Date:</b> click on the page to add today’s date.",
    check: "<b>Check:</b> click to add a ✓. Click again to add more. Press Esc when done.",
    cross: "<b>Cross:</b> click to add a ✗. Press Esc when done.",
    dot: "<b>Dot:</b> click to add a dot. Press Esc when done.",
    draw: "<b>Draw:</b> draw on the page with your mouse, finger or pen.",
    hl: "<b>Highlight:</b> drag over text to highlight it.",
    white: "<b>White-out:</b> drag over anything you want to hide, then type on top.",
    box: "<b>Box:</b> drag to draw a rectangle.",
    sig: "<b>Sign:</b> click on the page where your signature goes.",
    ini: "<b>Initials:</b> click on the page where your initials go.",
    image: "<b>Image:</b> click on the page where the image goes.",
  };
  function setTool(t) {
    if (S.editing) endEdit();
    S.tool = t;
    if (!["sig", "ini", "image"].includes(t)) S.armed = null;
    if (t !== "text") S.armedText = null;
    document.querySelectorAll("[data-tool]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.tool === t));
    editorEl.classList.remove("t-place", "t-draw", "t-rect", "t-text");
    if (t === "draw") editorEl.classList.add("t-draw");
    else if (t === "hl" || t === "white" || t === "box") editorEl.classList.add("t-rect");
    else if (t === "text") editorEl.classList.add("t-text");
    else if (t !== "select") editorEl.classList.add("t-place");
    if (t !== "select") select(null); else renderProps();
    ghost.hidden = true;
  }
  $("toolGroup").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tool]"); if (!b) return;
    const t = b.dataset.tool;
    if (t === "sig" || t === "ini") return chooseAsset(t, b, (a) => { setTool(t); S.armed = a; renderProps(); toast(t === "sig" ? "Now click where your signature goes" : "Now click where your initials go"); });
    if (t === "image") return pickImage((a) => { setTool("image"); S.armed = a; renderProps(); toast("Now click where the image goes"); });
    setTool(S.tool === t && t !== "select" ? "select" : t);
  });

  const swatch = (list, cur, key) => '<span class="sw">' + list.map((c) => '<button type="button" data-' + key + '="' + c + '" style="background:' + c + '" aria-label="Colour ' + c + '" aria-pressed="' + (c.toLowerCase() === (cur || "").toLowerCase()) + '"></button>').join("") +
    '<input type="color" data-' + key + '-custom value="' + (cur || "#000000") + '" aria-label="Custom colour"></span>';
  const ICON = (p) => '<svg viewBox="0 0 24 24">' + p + "</svg>";
  function renderProps() {
    const pb = $("props"), o = S.sel && objById(S.sel);
    let html = "";
    const actions = (o) => '<span class="div"></span>' +
      '<button type="button" class="pbtn" data-act="dup">' + ICON(QA_ICONS.dup) + "Duplicate</button>" +
      '<button type="button" class="pbtn" data-act="all" title="Put a copy on every page">' + ICON('<rect x="4" y="3" width="12" height="15" rx="1"/><path d="M8 21h11a1 1 0 0 0 1-1V7"/>') + "All pages</button>" +
      '<button type="button" class="pbtn" data-act="front" title="Bring to front">' + ICON('<rect x="8" y="8" width="12" height="12" rx="1"/><path d="M4 16V5a1 1 0 0 1 1-1h11"/>') + "Front</button>" +
      '<button type="button" class="pbtn" data-act="back" title="Send to back">' + ICON('<rect x="4" y="4" width="12" height="12" rx="1"/><path d="M20 8v11a1 1 0 0 1-1 1H8"/>') + "Back</button>" +
      '<button type="button" class="pbtn danger" data-act="del">' + ICON(QA_ICONS.del) + "Delete</button>";
    const textCtl = (t) => '<label>Font <select data-prop="font">' + Object.keys(FONTS).map((k) => '<option value="' + k + '"' + (t.font === k ? " selected" : "") + ">" + FONTS[k].label + "</option>").join("") + "</select></label>" +
      '<label>Size <input type="number" data-prop="size" min="4" max="300" step="0.5" value="' + t.size + '"></label>' +
      '<button type="button" class="pbtn" data-prop="bold" aria-pressed="' + !!t.bold + '" title="Bold" style="font-weight:800">B</button>' +
      swatch(INK, t.color, "color");
    if (o) {
      if (o.type === "text") {
        html = textCtl(o) + (o.isDate ? '<label>Format <select data-prop="fmt">' + DATE_FMTS.map((f) => '<option value="' + f + '"' + (prefs.dateFmt === f ? " selected" : "") + ">" + fmtDate(new Date(), f) + "</option>").join("") + "</select></label>" : "") + actions(o);
      } else if (o.type === "path") html = '<span class="hint"><b>' + ({ sig: "Signature", ini: "Initials", mark: "Mark", ink: "Drawing", image: "Image" }[o.role] || "Item") + "</b></span>" + swatch(INK, o.color, "color") + actions(o);
      else if (o.type === "image") html = '<span class="hint"><b>' + ({ sig: "Signature", ini: "Initials" }[o.role] || "Image") + "</b> Drag a corner to resize.</span>" + actions(o);
      else if (o.type === "rect") {
        html = '<span class="hint"><b>' + { hl: "Highlight", white: "White-out", box: "Box" }[o.kind] + "</b></span>" +
          (o.kind === "hl" ? swatch(HL, o.color, "color") : o.kind === "box" ? swatch(INK, o.color, "color") + '<label>Line <input type="number" data-prop="bw" min="0.5" max="12" step="0.5" value="' + o.bw + '"></label>' : "") + actions(o);
      }
    } else {
      const t = S.tool;
      html = '<span class="hint">' + (TOOL_HINT[t] || "") + "</span>";
      if (t === "text") {
        html = textCtl(S.style) + '<span class="div"></span>' + html;
        const me = ls.get("wt_sign_me", {}), chips = ME_FIELDS.filter((f) => me[f.k]).map((f) => '<button type="button" class="chip" data-chip="' + f.k + '" title="Insert your ' + f.l.toLowerCase() + '">' + esc(me[f.k]) + "</button>").join("");
        if (chips) html += '<span class="div"></span>' + chips;
      } else if (t === "date") html = '<label>Format <select data-prop="fmt">' + DATE_FMTS.map((f) => '<option value="' + f + '"' + (prefs.dateFmt === f ? " selected" : "") + ">" + fmtDate(new Date(), f) + "</option>").join("") + "</select></label>" + '<span class="div"></span>' + html;
      else if (t === "draw") html = swatch(INK, S.style.ink, "ink") + '<label>Width <input type="range" data-prop="inkW" min="0.6" max="6" step="0.2" value="' + S.style.inkW + '"></label><span class="div"></span>' + html;
      else if (t === "check" || t === "cross" || t === "dot") html = swatch(INK, S.style.mark, "mark") + '<label>Size <input type="number" data-prop="markSize" min="6" max="60" step="1" value="' + S.style.markSize + '"></label><span class="div"></span>' + html;
      else if (t === "hl") html = swatch(HL, S.style.hl, "hl") + '<span class="div"></span>' + html;
      else if (t === "box") html = swatch(INK, S.style.box, "box") + '<label>Line <input type="number" data-prop="boxW" min="0.5" max="12" step="0.5" value="' + S.style.boxW + '"></label><span class="div"></span>' + html;
      else if (t === "select") html += '<span class="div"></span><label><input type="checkbox" data-prop="hot"' + (prefs.hot ? " checked" : "") + "> Show blank lines</label>";
    }
    pb.innerHTML = html;
  }
  const props = $("props");
  props.addEventListener("click", (e) => {
    const o = S.sel && objById(S.sel);
    const sw = e.target.closest("[data-color],[data-ink],[data-mark],[data-hl],[data-box]");
    if (sw && sw.tagName === "BUTTON") return setColor(sw);
    const chip = e.target.closest("[data-chip]");
    if (chip) { S.armedText = ls.get("wt_sign_me", {})[chip.dataset.chip]; toast("Now click where it should go"); return; }
    const b = e.target.closest("[data-prop='bold']");
    if (b) { if (o) { o.bold = !o.bold; renderObj(o); commit(); } else S.style.bold = !S.style.bold; renderProps(); return; }
    const a = e.target.closest("[data-act]"); if (!a || !o) return;
    const k = a.dataset.act;
    if (k === "dup") duplicate(o);
    else if (k === "all") copyToAllPages(o);
    else if (k === "del") { removeObj(o); commit(); }
    else if (k === "front" || k === "back") {
      S.objs = S.objs.filter((x) => x !== o); if (k === "front") S.objs.push(o); else S.objs.unshift(o);
      const el = elOf(o), L = el.parentNode; if (k === "front") L.appendChild(el); else L.insertBefore(el, L.firstChild);
      commit();
    }
  });
  function setColor(btn, val) {
    const key = ["color", "ink", "mark", "hl", "box"].find((k) => btn.hasAttribute("data-" + k) || btn.hasAttribute("data-" + k + "-custom"));
    const c = val || btn.getAttribute("data-" + key);
    const o = S.sel && objById(S.sel);
    if (o && key === "color") { o.color = c; renderObj(o); commit(); }
    else if (key === "color") S.style.color = c;
    else if (key === "ink") { S.style.ink = c; prefs.ink = c; savePrefs(); }
    else S.style[key] = c;
    renderProps();
  }
  props.addEventListener("input", (e) => {
    const t = e.target;
    if (t.matches("input[type=color]")) { clearTimeout(t._t); t._t = setTimeout(() => setColor(t, t.value), 120); return; }
    if (t.dataset.prop === "inkW") S.style.inkW = +t.value;
  });
  props.addEventListener("change", (e) => {
    const t = e.target, k = t.dataset.prop, o = S.sel && objById(S.sel);
    if (!k) return;
    if (k === "hot") { prefs.hot = t.checked; savePrefs(); pagesEl.classList.toggle("nohot", !prefs.hot); return; }
    if (k === "fmt") {
      prefs.dateFmt = t.value; savePrefs();
      if (o && o.isDate) { o.text = fmtDate(o.date ? new Date(o.date) : new Date(), t.value); renderObj(o); commit(); }
      return;
    }
    const num = parseFloat(t.value);
    if (k === "font") { if (o) { o.font = t.value; renderObj(o); commit(); } else S.style.font = t.value; return; }
    if (!isFinite(num)) return;
    if (k === "size") { const v = clamp(num, 4, 300); if (o) { o.size = v; renderObj(o); commit(); } else S.style.size = v; }
    else if (k === "bw") { if (o) { o.bw = clamp(num, 0.5, 12); renderObj(o); commit(); } }
    else if (k === "boxW") S.style.boxW = clamp(num, 0.5, 12);
    else if (k === "markSize") S.style.markSize = clamp(num, 6, 60);
  });

  /* dates */
  const DATE_FMTS = ["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD", "DD.MM.YYYY", "D MMM YYYY", "MMMM D, YYYY", "D MMMM YYYY"];
  const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function fmtDate(d, f) {
    const p2 = (n) => String(n).padStart(2, "0"), D = d.getDate(), M = d.getMonth(), Y = d.getFullYear();
    return f.replace(/YYYY|MMMM|MMM|MM|DD|D/g, (t) => ({ YYYY: Y, MMMM: MON[M], MMM: MON[M].slice(0, 3), MM: p2(M + 1), DD: p2(D), D: D }[t]));
  }

  /* ================= popovers & modals ================= */
  let popEl = null;
  function closePop() { if (popEl) { popEl.remove(); popEl = null; } }
  function openPop(anchor, html) {
    closePop();
    popEl = h("div", { class: "pop", role: "dialog" }, html);
    document.body.appendChild(popEl);
    const r = anchor.getBoundingClientRect(), pw = popEl.offsetWidth, ph = popEl.offsetHeight;
    popEl.style.left = clamp(r.left, 8, window.innerWidth - pw - 8) + "px";
    popEl.style.top = (r.bottom + 6 + ph > window.innerHeight ? Math.max(8, r.top - ph - 6) : r.bottom + 6) + "px";
    return popEl;
  }
  document.addEventListener("pointerdown", (e) => { if (popEl && !popEl.contains(e.target) && !e.target.closest("#meBtn,#dlMore,[data-tool='sig'],[data-tool='ini']")) closePop(); });

  function modal(title, inner, onCancel) {
    const wrap = h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": title });
    const box = h("div", { class: "mbox" }, '<div class="mhead"><h2></h2><button type="button" class="mclose" data-x aria-label="Close">×</button></div>' + inner);
    box.querySelector("h2").textContent = title;
    wrap.appendChild(box); document.body.appendChild(wrap);
    let done = false;
    const close = (ok) => { if (done) return; done = true; wrap.remove(); document.removeEventListener("keydown", kd, true); if (!ok && onCancel) onCancel(); };
    const kd = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(false); } };
    document.addEventListener("keydown", kd, true);
    wrap.addEventListener("pointerdown", (e) => { if (e.target === wrap) close(false); });
    box.addEventListener("click", (e) => { if (e.target.closest("[data-x]")) close(false); });
    return { wrap, box, close };
  }

  /* --- saved signatures --- */
  const loadAssets = () => ls.get("wt_sign_assets", []);
  function saveAsset(a) {
    let list = loadAssets().filter((x) => x.id !== a.id);
    list.unshift(a);
    const keep = []; let s = 0, iN = 0;
    list.forEach((x) => { if (x.role === "ini" ? iN++ < 6 : s++ < 6) keep.push(x); });
    while (keep.length && !ls.set("wt_sign_assets", keep)) keep.pop(); // stay within browser storage limits
  }
  function chooseAsset(role, anchor, cb) {
    const list = loadAssets().filter((a) => a.role === role);
    if (!list.length) return openSigModal(role, cb);
    anchor = anchor || document.querySelector("[data-tool='" + role + "']");
    const pop = openPop(anchor, "<h4>" + (role === "sig" ? "Your signatures" : "Your initials") + "</h4>" +
      list.map((a) => '<div class="sigitem"><button type="button" class="use" data-id="' + a.id + '" aria-label="Use this">' + assetHTML(a) + '</button><button type="button" class="x" data-del="' + a.id + '" title="Delete from this device" aria-label="Delete">×</button></div>').join("") +
      '<button type="button" class="new">+ New ' + (role === "sig" ? "signature" : "initials") + "</button>" +
      '<p class="note">Saved only in this browser on this device.</p>');
    pop.addEventListener("click", (e) => {
      const u = e.target.closest(".use"), d = e.target.closest("[data-del]");
      if (u) { closePop(); cb(loadAssets().find((a) => a.id === u.dataset.id)); }
      else if (d) { ls.set("wt_sign_assets", loadAssets().filter((a) => a.id !== d.dataset.del)); d.closest(".sigitem").remove(); if (!pop.querySelector(".sigitem")) { closePop(); openSigModal(role, cb); } }
      else if (e.target.closest(".new")) { closePop(); openSigModal(role, cb); }
    });
  }

  function openSigModal(role, cb) {
    const ini = role === "ini", me = ls.get("wt_sign_me", {});
    const defName = ini ? (me.name || "").split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase()).join("").slice(0, 4) : me.name || "";
    const m = modal(ini ? "Create your initials" : "Create your signature",
      `<div class="tabs" role="tablist"><button type="button" role="tab" data-tab="draw" aria-selected="true">Draw</button><button type="button" role="tab" data-tab="type" aria-selected="false">Type</button><button type="button" role="tab" data-tab="upload" aria-selected="false">Upload</button></div>
      <div class="mbody">
        <div data-pane="draw">
          <div class="pad"><canvas></canvas><div class="base"></div><div class="ph">${ini ? "Draw your initials here" : "Sign here with your mouse, finger or pen"}</div></div>
          <div class="mrow"><span class="lbl">Colour</span>${swatch(INK, prefs.ink, "pc")}<span class="lbl">Pen</span><input type="range" min="1" max="7" step="0.2" value="3.2" data-pw aria-label="Pen width"><span style="flex:1"></span><button type="button" class="linkb" data-undo>Undo</button><button type="button" class="linkb" data-clear>Clear</button></div>
        </div>
        <div data-pane="type" hidden>
          <input class="tin" type="text" maxlength="60" placeholder="${ini ? "Your initials" : "Type your full name"}" value="${esc(defName)}" data-name aria-label="Name">
          <div class="fonts">${SIG_FONTS.map((f, i) => '<button type="button" data-font="' + f + '" aria-pressed="' + (i === 0) + '" style="font-family:\'' + f + '\', Galada, cursive"></button>').join("")}</div>
          <div class="mrow"><span class="lbl">Colour</span>${swatch(INK, prefs.ink, "tc")}</div>
        </div>
        <div data-pane="upload" hidden>
          <div class="up" data-up tabindex="0" role="button"><span><b>Choose an image</b> of your ${ini ? "initials" : "signature"}<br><small>A photo of it on white paper works well</small></span></div>
          <div class="mrow"><label><input type="checkbox" data-bg checked> Remove paper background</label><span class="lbl">Ink</span><select data-ucol><option value="">Keep original</option><option value="#000000">Black</option><option value="#1a3fb0">Blue</option><option value="#0b2a6f">Dark blue</option></select></div>
        </div>
      </div>
      <div class="mfoot"><label><input type="checkbox" data-save checked> Save on this device for next time</label><span><button type="button" class="btn" data-x>Cancel</button> <button type="button" class="btn pri" data-ok disabled>${ini ? "Use initials" : "Use signature"}</button></span></div>`);
    const B = m.box, okBtn = B.querySelector("[data-ok]");
    let tab = "draw";
    B.querySelector(".tabs").addEventListener("click", (e) => {
      const t = e.target.closest("[data-tab]"); if (!t) return;
      tab = t.dataset.tab;
      B.querySelectorAll("[data-tab]").forEach((x) => x.setAttribute("aria-selected", x === t));
      B.querySelectorAll("[data-pane]").forEach((p) => { p.hidden = p.dataset.pane !== tab; });
      if (tab === "type") { refreshFonts(); B.querySelector("[data-name]").focus(); }
      if (tab === "draw") sizePad();
      if (tab === "upload" && !up.src) pickUp();
      updOk();
    });
    // draw
    const pad = B.querySelector(".pad"), cv = pad.querySelector("canvas"), cx = cv.getContext("2d");
    let strokes = [], cur = null, penColor = prefs.ink, penW = 3.2;
    function sizePad() {
      const r = pad.getBoundingClientRect(), dpr = Math.min(3, window.devicePixelRatio || 1);
      if (!r.width) return;
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); cx.setTransform(dpr, 0, 0, dpr, 0, 0); redraw();
    }
    function strokePath(list) { return inkPath(list, penW, { variable: true, pad: 0, box: [0, 0, 1e5, 1e5] }).d; }
    function redraw() {
      cx.clearRect(0, 0, cv.width, cv.height);
      const all = cur ? strokes.concat([cur]) : strokes;
      if (all.length) { cx.fillStyle = penColor; cx.fill(new Path2D(strokePath(all))); }
      pad.querySelector(".ph").hidden = !!all.length;
    }
    setTimeout(sizePad, 20);
    let raf = 0;
    cv.addEventListener("pointerdown", (e) => {
      e.preventDefault(); cv.setPointerCapture(e.pointerId);
      const r = cv.getBoundingClientRect();
      cur = [{ x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp, p: e.pointerType === "pen" ? e.pressure : 0.5 }];
      redraw();
    });
    cv.addEventListener("pointermove", (e) => {
      if (!cur) return;
      const r = cv.getBoundingClientRect();
      (e.getCoalescedEvents ? e.getCoalescedEvents() : [e]).forEach((ev) => cur.push({ x: ev.clientX - r.left, y: ev.clientY - r.top, t: ev.timeStamp, p: ev.pointerType === "pen" ? ev.pressure : 0.5 }));
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; redraw(); });
    });
    const upP = () => { if (!cur) return; strokes.push(cur); cur = null; redraw(); updOk(); };
    cv.addEventListener("pointerup", upP); cv.addEventListener("pointercancel", upP);
    B.querySelector("[data-clear]").onclick = () => { strokes = []; redraw(); updOk(); };
    B.querySelector("[data-undo]").onclick = () => { strokes.pop(); redraw(); updOk(); };
    B.querySelector("[data-pw]").oninput = (e) => { penW = +e.target.value; redraw(); };
    // type
    const nameIn = B.querySelector("[data-name]");
    let font = SIG_FONTS[0], typeColor = prefs.ink;
    function refreshFonts() {
      const v = nameIn.value || (ini ? "AB" : "Your Name");
      B.querySelectorAll("[data-font]").forEach((b) => { b.textContent = v; b.style.color = typeColor; });
    }
    nameIn.addEventListener("input", () => { refreshFonts(); updOk(); });
    B.querySelector(".fonts").addEventListener("click", (e) => { const b = e.target.closest("[data-font]"); if (!b) return; font = b.dataset.font; B.querySelectorAll("[data-font]").forEach((x) => x.setAttribute("aria-pressed", x === b)); });
    // colours (draw + type share the palette markup)
    B.addEventListener("click", (e) => {
      const b = e.target.closest("[data-pc],[data-tc]"); if (!b || b.tagName !== "BUTTON") return;
      const isP = b.hasAttribute("data-pc"), c = b.getAttribute(isP ? "data-pc" : "data-tc");
      b.parentNode.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
      if (isP) { penColor = c; redraw(); } else { typeColor = c; refreshFonts(); }
    });
    B.addEventListener("input", (e) => {
      if (e.target.matches("[data-pc-custom]")) { penColor = e.target.value; redraw(); }
      if (e.target.matches("[data-tc-custom]")) { typeColor = e.target.value; refreshFonts(); }
    });
    // upload
    const up = { src: null, img: null };
    const upBox = B.querySelector("[data-up]");
    const pickUp = () => pickFile("image/*", (f) => loadImageFile(f).then((img) => { up.img = img; processUp(); }).catch(() => toast("That image couldn’t be opened. Try a JPG or PNG.", true)));
    upBox.addEventListener("click", pickUp);
    upBox.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickUp(); } });
    B.querySelector("[data-bg]").onchange = () => processUp();
    B.querySelector("[data-ucol]").onchange = () => processUp();
    function processUp() {
      if (!up.img) return;
      const res = cleanSignatureImage(up.img, B.querySelector("[data-bg]").checked, B.querySelector("[data-ucol]").value);
      up.src = res.src; up.nw = res.w; up.nh = res.h;
      upBox.innerHTML = '<img class="prev" alt="Preview" src="' + res.src + '"><small>Click to choose a different image</small>';
      updOk();
    }
    function updOk() {
      okBtn.disabled = tab === "draw" ? !strokes.length : tab === "type" ? !nameIn.value.trim() : !up.src;
    }
    refreshFonts();
    okBtn.onclick = async () => {
      let a;
      if (tab === "draw") {
        const r = inkPath(strokes, penW, { variable: true, pad: penW });
        a = { kind: "path", d: r.d, vw: r.vw, vh: r.vh, color: penColor };
      } else if (tab === "type") {
        try { await document.fonts.load("80px '" + font + "'", nameIn.value); } catch (e) { /* use fallback */ }
        const res = typedSignature(nameIn.value.trim(), font, typeColor);
        a = { kind: "image", src: res.src, nw: res.w, nh: res.h };
      } else a = { kind: "image", src: up.src, nw: up.nw, nh: up.nh };
      a.id = uid(); a.role = role;
      if (tab === "draw") { prefs.ink = penColor; savePrefs(); }
      if (B.querySelector("[data-save]").checked) saveAsset(a);
      m.close(true); cb(a);
    };
  }

  function typedSignature(text, font, color) {
    const c = document.createElement("canvas"), x = c.getContext("2d"), fs = 160;
    x.font = fs + "px '" + font + "', Galada, cursive";
    const w = Math.ceil(x.measureText(text).width + fs * 1.2);
    c.width = Math.min(4000, w); c.height = Math.round(fs * 1.9);
    x.font = fs + "px '" + font + "', Galada, cursive"; x.fillStyle = color; x.textBaseline = "alphabetic";
    x.fillText(text, fs * 0.5, fs * 1.25);
    return trimCanvas(c, 8);
  }
  function trimCanvas(c, pad) {
    const x = c.getContext("2d"), { width: W, height: H } = c, d = x.getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) if (d[(y * W + xx) * 4 + 3] > 8) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) { x0 = 0; y0 = 0; x1 = W - 1; y1 = H - 1; }
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
    const o = document.createElement("canvas"); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
    o.getContext("2d").drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
    return { src: o.toDataURL("image/png"), w: o.width, h: o.height };
  }
  // Removes the paper from a photo of a signature, even with uneven light, and crops it tight.
  function cleanSignatureImage(img, removeBg, inkHex) {
    const maxD = 1600, s = Math.min(1, maxD / Math.max(img.naturalWidth, img.naturalHeight));
    const W = Math.max(1, Math.round(img.naturalWidth * s)), H = Math.max(1, Math.round(img.naturalHeight * s));
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d"); x.drawImage(img, 0, 0, W, H);
    if (!removeBg && !inkHex) return trimCanvas(c, 0);
    const id = x.getImageData(0, 0, W, H), d = id.data;
    let ink = null; if (inkHex) { const n = parseInt(inkHex.slice(1), 16); ink = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
    if (removeBg) {
      // local paper brightness: a heavily blurred, downscaled copy (the thin ink barely affects it)
      const bw = Math.max(4, Math.round(W / 24)), bh = Math.max(4, Math.round(H / 24));
      const b = document.createElement("canvas"); b.width = bw; b.height = bh;
      const bx = b.getContext("2d"); bx.filter = "blur(2px)"; bx.drawImage(img, 0, 0, bw, bh);
      const big = document.createElement("canvas"); big.width = W; big.height = H;
      const gx = big.getContext("2d"); gx.imageSmoothingQuality = "high"; gx.drawImage(b, 0, 0, W, H);
      const bg = gx.getImageData(0, 0, W, H).data;
      for (let i = 0; i < d.length; i += 4) {
        const L = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const PB = Math.max(60, 0.299 * bg[i] + 0.587 * bg[i + 1] + 0.114 * bg[i + 2] + 6);
        const a = clamp(((PB - L) / PB - 0.12) / 0.33, 0, 1) * (d[i + 3] / 255);
        if (ink) { d[i] = ink[0]; d[i + 1] = ink[1]; d[i + 2] = ink[2]; }
        else { const k = a > 0 ? Math.min(1, 0.75) : 1; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; }
        d[i + 3] = Math.round(a * 255);
      }
    } else if (ink) { for (let i = 0; i < d.length; i += 4) { d[i] = ink[0]; d[i + 1] = ink[1]; d[i + 2] = ink[2]; } }
    x.putImageData(id, 0, 0);
    return trimCanvas(c, 6);
  }

  /* --- files that are NOT counted as a tool use (signature / image pickers) --- */
  function pickFile(accept, cb) {
    const inp = document.createElement("input"); // deliberately not added to the page
    inp.type = "file"; inp.accept = accept;
    inp.onchange = () => { const f = inp.files && inp.files[0]; if (f) cb(f); };
    inp.click();
  }
  function loadImageFile(f) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(f), img = new Image();
      img.onload = () => res(img); img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("bad image")); };
      img.src = url;
    });
  }
  function pickImage(cb) {
    pickFile("image/png,image/jpeg,image/webp,image/gif,image/svg+xml", (f) => loadImageFile(f).then((img) => {
      const maxD = 2400, s = Math.min(1, maxD / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const c = document.createElement("canvas"); c.width = Math.max(1, Math.round((img.naturalWidth || 300) * s)); c.height = Math.max(1, Math.round((img.naturalHeight || 150) * s));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const jpg = /jpe?g/i.test(f.type);
      cb({ kind: "image", src: jpg ? c.toDataURL("image/jpeg", 0.92) : c.toDataURL("image/png"), nw: c.width, nh: c.height });
    }).catch(() => toast("That image couldn’t be opened. Try a JPG or PNG.", true)));
  }

  /* --- My info --- */
  const ME_FIELDS = [{ k: "name", l: "Name", t: "text" }, { k: "email", l: "Email", t: "email" }, { k: "phone", l: "Phone", t: "tel" }, { k: "company", l: "Company", t: "text" }, { k: "address", l: "Address", t: "text" }, { k: "city", l: "City", t: "text" }];
  $("meBtn").onclick = (e) => {
    if (popEl) return closePop();
    const me = ls.get("wt_sign_me", {});
    const pop = openPop(e.currentTarget, "<h4>My info</h4>" + ME_FIELDS.map((f) => '<div class="row"><label for="me_' + f.k + '">' + f.l + '</label><input id="me_' + f.k + '" type="' + f.t + '" data-k="' + f.k + '" value="' + esc(me[f.k] || "") + '"><button type="button" class="ins" data-ins="' + f.k + '">Insert</button></div>').join("") +
      '<p class="note">Saved only in this browser. Click Insert, then click on the page.</p>');
    pop.addEventListener("input", (ev) => { const k = ev.target.dataset.k; if (!k) return; const v = ls.get("wt_sign_me", {}); v[k] = ev.target.value; ls.set("wt_sign_me", v); });
    pop.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-ins]"); if (!b) return;
      const v = (ls.get("wt_sign_me", {})[b.dataset.ins] || "").trim();
      if (!v) { toast("Type it in first"); return; }
      closePop(); setTool("text"); S.armedText = v; toast("Now click where it should go");
    });
  };

  /* ================= history ================= */
  function snap() { return { objs: S.objs.map((o) => Object.assign({}, o)), form: Object.assign({}, S.form) }; }
  function commit() {
    if (S.cur) S.undo.push(S.cur);
    if (S.undo.length > 150) S.undo.shift();
    S.cur = snap(); S.redo = []; S.dirty = true; updUndo(); markThumbs();
  }
  function restore(st) {
    S.editing = null;
    S.objs = st.objs.map((o) => Object.assign({}, o)); S.form = Object.assign({}, st.form);
    if (S.sel && !objById(S.sel)) S.sel = null;
    S.pages.forEach((p) => { p.obL.innerHTML = ""; });
    S.objs.forEach(renderObj); repaintAllFields(); markThumbs(); renderProps(); updUndo();
  }
  function undo() { if (S.editing) endEdit(); if (!S.undo.length) return; S.redo.push(S.cur); S.cur = S.undo.pop(); restore(S.cur); S.dirty = true; }
  function redo() { if (!S.redo.length) return; S.undo.push(S.cur); S.cur = S.redo.pop(); restore(S.cur); S.dirty = true; }
  function updUndo() { $("undoBtn").disabled = !S.undo.length; $("redoBtn").disabled = !S.redo.length; }
  $("undoBtn").onclick = undo; $("redoBtn").onclick = redo;

  /* ================= keyboard ================= */
  document.addEventListener("keydown", (e) => {
    if (editorEl.hidden || document.querySelector(".modal")) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === "s") { e.preventDefault(); download(); return; }
    if (S.editing) { if (e.key === "Escape") { e.preventDefault(); const o = objById(S.editing); endEdit(); if (o && objById(o.id)) select(o.id); } return; }
    if (isTyping(document.activeElement)) return;
    if (mod && k === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && k === "y") { e.preventDefault(); redo(); return; }
    const o = S.sel && objById(S.sel);
    if (mod && k === "d" && o) { e.preventDefault(); duplicate(o); return; }
    if ((e.key === "Delete" || e.key === "Backspace") && o) { e.preventDefault(); removeObj(o); commit(); return; }
    if (e.key === "Escape") { closePop(); if (o) select(null); else setTool("select"); return; }
    if (o && e.key.startsWith("Arrow")) {
      e.preventDefault();
      const st = e.shiftKey ? 10 : 1;
      if (e.key === "ArrowLeft") o.x -= st; if (e.key === "ArrowRight") o.x += st; if (e.key === "ArrowUp") o.y -= st; if (e.key === "ArrowDown") o.y += st;
      renderObj(o); clearTimeout(o._kt); o._kt = setTimeout(commit, 400); return;
    }
    if (o && o.type === "text" && e.key === "Enter") { e.preventDefault(); startEdit(o); return; }
    if (mod || e.altKey) return;
    const map = { v: "select", t: "text", d: "date", c: "check", x: "cross", p: "draw", h: "hl" };
    if (map[k]) { setTool(map[k]); return; }
    if (k === "s") document.querySelector("[data-tool='sig']").click();
    if (k === "+" || k === "=") setZoom(S.zoom * 1.15);
    if (k === "-") setZoom(S.zoom / 1.15);
  });
  window.addEventListener("beforeunload", (e) => { if (S.pdf && S.dirty) { e.preventDefault(); e.returnValue = ""; } });

  /* ================= export ================= */
  $("dlBtn").onclick = () => download();
  $("dlMore").onclick = (e) => {
    if (popEl) return closePop();
    const pop = openPop(e.currentTarget, "<h4>Download options</h4>" +
      '<label class="chk"><input type="checkbox" data-flat' + (prefs.flatten ? " checked" : "") + '><span>Lock form fields<small>Recommended. Your answers become part of the page and can’t be changed by accident. Untick to keep fields editable.</small></span></label>' +
      '<div class="row"><label for="fnIn">File name</label><input id="fnIn" type="text" value="' + esc(S.name + "-signed") + '"></div>' +
      '<div class="row"><button type="button" class="btn pri" style="width:100%" data-go>Download PDF</button></div>');
    pop.querySelector("[data-flat]").onchange = (ev) => { prefs.flatten = ev.target.checked; savePrefs(); };
    pop.querySelector("[data-go]").onclick = () => { const n = pop.querySelector("#fnIn").value.trim().replace(/\.pdf$/i, ""); closePop(); download(n); };
  };

  let exporting = false;
  async function download(fileName) {
    if (exporting || !S.pdf) return;
    if (S.editing) endEdit();
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
    exporting = true; $("dlBtn").disabled = true; busy("Preparing your PDF…");
    try {
      await ensureAllFields();
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      let bytes = null;
      if (!S.raster) {
        try { bytes = await buildPdf(prefs.flatten ? "native" : "keep"); }
        catch (err) {
          if (err && /encrypt/i.test(err.message || err.name || "")) { S.raster = true; }
          else {
            console.warn("Native export failed, retrying with drawn fields", err);
            try { bytes = await buildPdf("manual"); } catch (err2) { console.warn(err2); S.raster = true; }
          }
        }
      }
      if (!bytes) bytes = await buildRasterPdf();
      const name = (fileName || S.name + "-signed").replace(/[\\/:*?"<>|]+/g, "_") + ".pdf";
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      const a = h("a", { href: url, download: name, style: "display:none" }); document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 30000);
      S.dirty = false;
      toast("Done! " + name + " is downloading.");
    } catch (err) {
      console.error(err);
      toast("Sorry, the PDF couldn’t be saved. " + (err && err.message ? err.message : ""), true);
    } finally { busy(); exporting = false; $("dlBtn").disabled = false; }
  }
  async function ensureAllFields() {
    for (const p of S.pages) if (!p.annotsDone) { p.annotsDone = true; await loadAnnots(p); }
  }

  // mode: "native" (fill + flatten with pdf-lib), "keep" (fill, keep fields editable), "manual" (draw answers ourselves, remove fields)
  async function buildPdf(mode) {
    const doc = await PDFDocument.load(S.bytes, { updateMetadata: false });
    const ctx = await makeDrawCtx(doc);
    const extra = {}; // page index -> [field draw jobs]
    const addJob = (m, v) => { (extra[m.page] = extra[m.page] || []).push({ m, v }); };
    let form = null;
    try { form = doc.getForm(); } catch (e) { form = null; }
    const changed = Object.keys(S.form);
    if (form && (changed.length || mode !== "keep")) {
      if (mode === "manual") {
        S.fields.forEach((list) => list.forEach((m) => { const v = fieldVal(m); if (v) addJob(m, v); }));
        form.getFields().forEach((f) => { try { form.removeField(f); } catch (e) { /* ignore */ } });
      } else {
        const removeLater = [];
        for (const name of changed) {
          let f; try { f = form.getField(name); } catch (e) { continue; }
          const v = S.form[name], metas = S.fields.get(name) || [];
          if (f instanceof PDFTextField) {
            const s = v || "";
            if (!s || canEncode(ctx.helv, s)) {
              try { f.setText(s); if (metas[0] && metas[0].fs) f.setFontSize(r2(metas[0].fs)); }
              catch (e) { metas.forEach((m) => addJob(m, s)); removeLater.push(f); }
            }
            else { metas.forEach((m) => addJob(m, s)); removeLater.push(f); }
          } else if (f instanceof PDFCheckBox) { if (v) f.check(); else f.uncheck(); }
          else if (f instanceof PDFRadioGroup) {
            if (!v) { try { f.clear(); } catch (e) { /* ignore */ } }
            else {
              try { f.select(v); }
              catch (e) {
                const opts = f.getOptions(), opt = opts.find((o) => o.toLowerCase() === String(v).toLowerCase()) || (/^\d+$/.test(v) ? opts[+v] : null);
                try { if (!opt) throw e; f.select(opt); } catch (e2) { metas.filter((m) => m.bv === v).forEach((m) => addJob(m, v)); removeLater.push(f); }
              }
            }
          } else if (f instanceof PDFDropdown || f instanceof PDFOptionList) {
            const meta = metas[0], opt = meta && meta.opts.find((o) => o.v === v);
            const cands = [v, opt && opt.t].filter(Boolean);
            let ok = !v; if (!v) { try { f.clear(); } catch (e) { /* ignore */ } }
            for (const c of cands) { if (ok) break; try { f.select(c); ok = true; } catch (e) { /* next */ } }
            if (!ok) { metas.forEach((m) => addJob(m, opt ? opt.t : v)); removeLater.push(f); }
          }
        }
        removeLater.forEach((f) => { try { form.removeField(f); } catch (e) { /* ignore */ } });
        if (mode === "native") form.flatten({ updateFieldAppearances: true });
        else {
          try { form.updateFieldAppearances(ctx.helv); }
          catch (e) { try { form.acroForm.dict.set(PDFName.of("NeedAppearances"), PDFBool.True); } catch (e2) { /* ignore */ } }
        }
      }
    }
    const pages = doc.getPages();
    for (const p of S.pages) {
      const objs = S.objs.filter((o) => o.page === p.i), jobs = extra[p.i] || [];
      if (!objs.length && !jobs.length) continue;
      const page = pages[p.i];
      isolateExisting(page);
      const M = mMul(mInv(p.T), [1, 0, 0, -1, 0, p.H]); // visible (y-up) -> PDF user space
      page.pushOperators(pushGraphicsState(), concatTransformationMatrix(M[0], M[1], M[2], M[3], M[4], M[5]));
      for (const j of jobs) await drawFieldValue(ctx, page, p, j.m, j.v);
      for (const o of objs) await drawObj(ctx, page, p, o);
      page.pushOperators(popGraphicsState());
    }
    dropDeadAnnots(doc);
    return doc.save();
  }
  // pdf-lib can leave links to removed form widgets in a page's /Annots; some PDF readers complain about those.
  function dropDeadAnnots(doc) {
    doc.getPages().forEach((pg) => {
      try {
        const an = pg.node.Annots(); if (!an) return;
        for (let i = an.size() - 1; i >= 0; i--) { const r = an.get(i); if (r instanceof PDFRef && !doc.context.lookup(r)) an.remove(i); }
      } catch (e) { /* leave as is */ }
    });
  }
  // Wrap the page's original drawing in q…Q so its leftover state can't shift what we add.
  function isolateExisting(page) {
    try {
      page.node.normalize();
      const start = page.doc.context.register(page.createContentStream(pushGraphicsState()));
      const end = page.doc.context.register(page.createContentStream(popGraphicsState()));
      page.node.wrapContentStreams(start, end);
    } catch (e) { /* older pdf-lib: draw without wrapping */ }
  }
  async function makeDrawCtx(doc) {
    const fonts = {};
    const ctx = {
      doc, imgs: new Map(),
      async font(key, bold) { const k = key + (bold ? "b" : ""); if (!fonts[k]) fonts[k] = await doc.embedFont(FONTS[key].std[bold ? 1 : 0]); return fonts[k]; },
    };
    ctx.helv = await ctx.font("sans", false);
    return ctx;
  }
  function canEncode(font, s) { try { font.encodeText(s.replace(/\n/g, "")); return true; } catch (e) { return false; } }
  async function embedSrc(ctx, src) {
    if (ctx.imgs.has(src)) return ctx.imgs.get(src);
    const bytes = await (await fetch(src)).arrayBuffer();
    const im = /^data:image\/jpe?g/i.test(src) ? await ctx.doc.embedJpg(bytes) : await ctx.doc.embedPng(bytes);
    ctx.imgs.set(src, im); return im;
  }
  async function drawObj(ctx, page, p, o) {
    const H = p.H;
    if (o.type === "text") return drawText(ctx, page, p, o);
    if (o.type === "image") { const im = await embedSrc(ctx, o.src); page.drawImage(im, { x: o.x, y: H - o.y - o.h, width: o.w, height: o.h }); return; }
    if (o.type === "path") { page.drawSvgPath(o.d, { x: o.x, y: H - o.y, scale: o.w / o.vw, color: hexToRgb01(o.color), borderWidth: 0 }); return; }
    if (o.type === "rect") {
      if (o.kind === "box") { const b = o.bw; page.drawRectangle({ x: o.x + b / 2, y: H - o.y - o.h + b / 2, width: Math.max(0.1, o.w - b), height: Math.max(0.1, o.h - b), borderColor: hexToRgb01(o.color), borderWidth: b }); }
      else page.drawRectangle({ x: o.x, y: H - o.y - o.h, width: o.w, height: o.h, color: hexToRgb01(o.color), blendMode: o.kind === "hl" ? BlendMode.Multiply : undefined });
    }
  }
  async function drawText(ctx, page, p, o) {
    const lines = o.text.split("\n"), lh = o.size * 1.2, br = baseRatio(o.font, o.bold);
    const std = FONTS[o.font].std;
    const font = std ? await ctx.font(o.font, o.bold) : null;
    if (font && lines.every((l) => canEncode(font, l))) {
      const color = hexToRgb01(o.color);
      lines.forEach((l, i) => { if (l) page.drawText(l, { x: o.x, y: p.H - (o.y + br * o.size + i * lh), size: o.size, font, color }); });
      return;
    }
    // Any script (বাংলা, Arabic, emoji…): draw it exactly like the screen shows it, at high resolution.
    const pad = o.size * 0.35, W = o.w + pad * 2, Hh = o.h + pad * 2, sc = Math.min(8, 6000 / Math.max(W, Hh));
    const c = document.createElement("canvas"); c.width = Math.ceil(W * sc); c.height = Math.ceil(Hh * sc);
    const x = c.getContext("2d"); x.scale(sc, sc);
    x.font = (o.bold ? "700 " : "400 ") + o.size + "px " + FONTS[o.font].css; x.fillStyle = o.color; x.textBaseline = "alphabetic";
    lines.forEach((l, i) => x.fillText(l, pad, pad + br * o.size + i * lh));
    const im = await ctx.doc.embedPng(await new Promise((r) => c.toBlob((b) => b.arrayBuffer().then(r), "image/png")));
    page.drawImage(im, { x: o.x - pad, y: p.H - (o.y - pad) - Hh, width: W, height: Hh });
  }
  async function drawFieldValue(ctx, page, p, m, v) {
    if (m.type === "check" || m.type === "radio") {
      if (m.type === "check" && !v) return;
      if (m.type === "radio" && v !== m.bv) return;
      const sz = Math.min(m.w, m.h) * 0.8;
      const o = markObj(m.type === "check" ? "check" : "dot", p.i, m.x + (m.w - sz) / 2, m.y + (m.h - sz) / 2, sz, "#000000");
      return drawObj(ctx, page, p, o);
    }
    if (m.type === "sig") return;
    let text = String(v);
    if (m.type === "choice") { const opt = m.opts.find((o) => o.v === v); if (opt) text = opt.t; }
    const size = m.fs || 10;
    const o = { type: "text", text, font: "sans", bold: false, color: "#000000", size };
    const br = baseRatio("sans", false);
    if (m.multi) { o.y = m.y + 2; o.x = m.x + 2; }
    else { o.y = m.y + m.h / 2 + size * 0.36 - br * size; o.x = m.x + 2; }
    const lines = text.split("\n");
    mctx.font = size + "px " + FONTS.sans.css;
    o.w = Math.max(4, Math.max.apply(null, lines.map((l) => mctx.measureText(l).width)));
    o.h = lines.length * size * 1.2;
    if (m.align === 1) o.x = m.x + (m.w - o.w) / 2; else if (m.align === 2) o.x = m.x + m.w - o.w - 2;
    return drawText(ctx, page, p, o);
  }
  // Used for password-protected PDFs: pages become images, then everything is drawn on top.
  async function buildRasterPdf() {
    const doc = await PDFDocument.create();
    const ctx = await makeDrawCtx(doc);
    for (const p of S.pages) {
      busy("Preparing page " + (p.i + 1) + " of " + S.pages.length + "…");
      const s = Math.min(2.8, Math.sqrt(24e6 / (p.W * p.H)));
      const c = document.createElement("canvas"); c.width = Math.round(p.W * s); c.height = Math.round(p.H * s);
      await p.proxy.render({ canvasContext: c.getContext("2d", { alpha: false }), viewport: p.proxy.getViewport({ scale: s }), annotationMode: pdfjsLib.AnnotationMode.ENABLE_FORMS }).promise;
      const jpg = await new Promise((r) => c.toBlob((b) => b.arrayBuffer().then(r), "image/jpeg", 0.9));
      c.width = c.height = 0;
      const page = doc.addPage([p.W, p.H]);
      page.drawImage(await doc.embedJpg(jpg), { x: 0, y: 0, width: p.W, height: p.H });
      for (const list of S.fields.values()) for (const m of list) if (m.page === p.i) { const v = fieldVal(m); if (v) await drawFieldValue(ctx, page, p, m, v); }
      for (const o of S.objs.filter((x) => x.page === p.i)) await drawObj(ctx, page, p, o);
    }
    return doc.save();
  }

  // Exposed for automated tests only.
  window.__wtSign = { S, buildPdf, inkPath };
})();
