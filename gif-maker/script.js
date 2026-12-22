"use strict";
(function () {
  const { $ } = PK, KEEP = 1000, MAX_PHOTOS = 60, MAX_CLIP = 30, MAX_FRAMES = 400, FADE = 5, FADE_MS = 60;
  const LIB = "https://cdn.jsdelivr.net/npm/gifenc@1.0.3/dist/gifenc.esm.js";
  const S = { mode: "", ph: [], name: "", url: "", busy: false, stop: false, out: null, n: 0 };
  const vid = $("vid"), segs = {};
  ["fit", "fps", "speed"].forEach((i) => { segs[i] = PK.seg($(i), changed); });

  /* ---------- the plan: a list of pictures, each with the time it shows ---------- */
  function outSize() {
    const L = +$("width").value; let r;
    if (S.mode === "video") r = vid.videoWidth / vid.videoHeight; else r = $("shape").value === "first" ? S.ph[0].c.width / S.ph[0].c.height : +$("shape").value;
    return r >= 1 ? [L, Math.max(1, Math.round(L / r))] : [Math.max(1, Math.round(L * r)), L];
  }
  function clip() {
    const a = +$("from").value, b = +$("to").value, d = vid.duration;
    if (!$("from").value || !$("to").value || !(a >= 0) || !(b > a)) return { err: "The end must come after the start." };
    if (a >= d) return { err: "The video is only " + d.toFixed(1) + " seconds long." };
    const e = Math.min(b, d); return e - a > MAX_CLIP + 0.001 ? { err: "Choose a part of " + MAX_CLIP + " seconds or less." } : { a, b: e };
  }
  function there(list, fb) { // backward leaves out both ends, so no picture shows twice in a row
    const d = $("dir").value; return d === "b" ? list.slice().reverse() : d === "fb" ? list.concat(list.slice(fb, -fb || undefined).reverse()) : list;
  }
  function plan() {
    if (S.mode === "video") {
      const c = clip(); if (c.err) return c; const fps = +segs.fps.get(), sp = +segs.speed.get(), n = Math.max(1, Math.round((c.b - c.a) / sp * fps)), t = [];
      for (let i = 0; i < n; i++) t.push(c.a + (i + 0.5) * (c.b - c.a) / n);
      const l = there(t, 1); return l.length > MAX_FRAMES ? { err: "This makes " + l.length + " pictures, and the limit is " + MAX_FRAMES + ". Choose a shorter part or fewer pictures per second." } : { list: l.map((x, i) => ({ t: x, ms: 10 * (Math.round((i + 1) * 100 / fps) - Math.round(i * 100 / fps)) })) };
    }
    if (S.ph.length < 2) return { err: "Add at least 2 photos." };
    const each = Math.round(+$("each").value * 100) * 10, seq = there(S.ph, 1), out = [], loop = $("loop").checked;
    seq.forEach((p, i) => {
      out.push({ p, ms: each }); const q = seq[i + 1] || (loop ? seq[0] : null);
      if ($("fade").checked && q && q !== p) for (let k = 1; k < FADE; k++) out.push({ p, q, k: k / FADE, ms: FADE_MS });
    });
    return out.length > MAX_FRAMES ? { err: "That is too many pictures. Turn off the fade or remove some photos." } : { list: out };
  }

  function place(x, c, W, H, alpha) {
    const fill = segs.fit.get() === "fill", k = Math[fill ? "max" : "min"](W / c.width, H / c.height), w = c.width * k, h = c.height * k; x.globalAlpha = alpha;
    if (!fill) { x.fillStyle = $("bg").value; x.fillRect(0, 0, W, H); }
    if (fill) PK.draw(x, c, (c.width - W / k) / 2, (c.height - H / k) / 2, W / k, H / k, 0, 0, W, H); else PK.draw(x, c, 0, 0, c.width, c.height, (W - w) / 2, (H - h) / 2, w, h);
    x.globalAlpha = 1;
  }
  function paint(x, f, W, H) { x.fillStyle = $("bg").value; x.fillRect(0, 0, W, H); place(x, f.p.c, W, H, 1); if (f.q) place(x, f.q.c, W, H, f.k); }

  /* ---------- preview ---------- */
  let timer = 0;
  function animate() {
    clearTimeout(timer); if (S.mode !== "photo" || S.busy || S.out || !S.ph.length) return;
    const [W, H] = outSize(), v = $("view"), p = plan(), list = p.list || [{ p: S.ph[0], ms: 1000 }]; let i = 0; v.width = W; v.height = H; const x = v.getContext("2d");
    const step = () => { paint(x, list[i], W, H); const ms = list[i].ms; i++; if (i >= list.length) { if (!$("loop").checked || list.length < 2) return; i = 0; } timer = setTimeout(step, ms); };
    step();
  }
  vid.addEventListener("timeupdate", () => { if (S.busy || vid.paused) return; const c = clip(); if (!c.err && (vid.currentTime >= c.b || vid.currentTime < c.a - 0.3)) vid.currentTime = c.a; });
  vid.addEventListener("ended", () => { if (S.busy) return; const c = clip(); if (!c.err) { vid.currentTime = c.a; vid.play().catch(() => {}); } });
  ["play", "pause"].forEach((e) => vid.addEventListener(e, () => { $("play").textContent = vid.paused ? "Play" : "Pause"; }));

  function refresh() {
    const on = !!S.mode, done = !!S.out; $("work").hidden = !on; if (!on) { clearTimeout(timer); return; }
    document.querySelectorAll("#set [data-for]").forEach((e) => { e.hidden = e.dataset.for !== S.mode; }); $("bgBox").hidden = S.mode !== "photo" || segs.fit.get() !== "fit";
    $("view").hidden = done || S.mode !== "photo"; $("vid").hidden = done || S.mode !== "video"; $("out").hidden = !done; $("set").hidden = done; $("list").hidden = done || S.mode !== "photo";
    $("eachV").textContent = (+$("each").value).toFixed(1) + " sec"; $("prog").hidden = !S.busy; $("again").hidden = !done; $("clear").hidden = S.busy;
    $("run").textContent = S.busy ? "Stop" : done ? "Download GIF" : "Make GIF"; const p = plan(); $("run").disabled = !S.busy && !done && !!p.err;
    $("set").inert = S.busy; $("list").inert = S.busy; $("drop").hidden = S.busy || done;
    const [W, H] = outSize();
    if (done) $("cap").replaceChildren(PK.el("b", { textContent: PK.fmtSize(S.out.size) }), " · " + W + " × " + H + " px"); else if (S.busy) $("cap").textContent = ""; else $("cap").textContent = p.err || W + " × " + H + " px";
    $("info").textContent = done || S.busy || p.err ? "Your files stay on this device." : p.list.length + " pictures, " + (p.list.reduce((a, f) => a + f.ms, 0) / 1000).toFixed(1) + " seconds. Your files stay on this device.";
    S.ph.forEach((q, i) => { q.up.disabled = !i; q.dn.disabled = i === S.ph.length - 1; q.no.textContent = "Photo " + (i + 1) + " of " + S.ph.length; });
  }
  function changed() { vid.playbackRate = +segs.speed.get(); if (S.busy || !S.mode) return; PK.msg($("msg")); refresh(); animate(); }

  /* ---------- adding files ---------- */
  function reset() {
    clearTimeout(timer); S.ph.forEach((p) => PK.close(p.c)); S.ph = []; $("list").replaceChildren(); vid.pause(); vid.removeAttribute("src"); vid.load(); if (S.url) URL.revokeObjectURL(S.url); S.url = ""; S.mode = ""; drop();
  }
  function drop() { if (S.out) URL.revokeObjectURL($("out").src); S.out = null; $("out").removeAttribute("src"); }
  function move(p, d) { const i = S.ph.indexOf(p), j = i + d; if (j < 0 || j >= S.ph.length) return; S.ph.splice(i, 1); S.ph.splice(j, 0, p); $("list").replaceChildren(...S.ph.map((q) => q.li)); changed(); (d < 0 ? p.up : p.dn).focus(); }
  async function addPhoto(f) {
    const im = await PK.openImage(f), k = Math.min(1, KEEP / Math.max(im.width, im.height)), c = PK.canvas(im.width * k, im.height * k), w0 = im.width, h0 = im.height; PK.draw(c.getContext("2d"), im, 0, 0, w0, h0, 0, 0, c.width, c.height); PK.close(im);
    const t = PK.canvas(108, 108), s = Math.min(c.width, c.height); PK.draw(t.getContext("2d"), c, (c.width - s) / 2, (c.height - s) / 2, s, s, 0, 0, 108, 108);
    const p = { c, no: PK.el("div", { className: "mt" }), up: PK.el("button", { type: "button", textContent: "↑", ariaLabel: "Move " + f.name + " up", onclick: () => move(p, -1) }), dn: PK.el("button", { type: "button", textContent: "↓", ariaLabel: "Move " + f.name + " down", onclick: () => move(p, 1) }) }, th = PK.el("div", { className: "th" }); th.style.cursor = "default"; th.style.backgroundImage = "url(" + t.toDataURL("image/jpeg", 0.8) + ")";
    p.li = PK.el("li", { className: "pk-item" }, th, PK.el("div", { className: "tx" }, PK.el("div", { className: "nm", textContent: f.name, title: f.name }), p.no), PK.el("div", { className: "gm-ord" }, p.up, p.dn),
      PK.el("button", { type: "button", className: "pk-x", textContent: "×", ariaLabel: "Remove " + f.name, onclick: () => { S.ph = S.ph.filter((q) => q !== p); p.li.remove(); PK.close(p.c); if (!S.ph.length) { S.mode = ""; refresh(); } else changed(); } }));
    if (!S.ph.length) S.name = PK.baseName(f.name); S.ph.push(p); $("list").append(p.li);
  }
  const once = (el, ok, ms) => new Promise((y, n) => {
    const end = (fn, a) => () => { clearTimeout(t); el.removeEventListener(ok, good); el.removeEventListener("error", bad); fn(a); }, good = end(y), bad = end(n, new Error("media")), t = setTimeout(bad, ms); el.addEventListener(ok, good); el.addEventListener("error", bad);
  });
  async function openVideo(f) {
    reset(); S.url = URL.createObjectURL(f); S.name = PK.baseName(f.name);
    try {
      const ready = once(vid, "loadeddata", 20000); vid.src = S.url; vid.play().catch(() => {}); await ready; if (!vid.videoWidth) throw new Error("no picture");
      if (!isFinite(vid.duration)) { const d = once(vid, "seeked", 10000); vid.currentTime = 1e7; await d; if (!isFinite(vid.duration)) throw new Error("no length"); vid.currentTime = 0; } // recordings made in a browser do not state their length
    } catch (e) { reset(); throw new Error("Your browser cannot play this video. Save it as MP4 (H.264) and try again."); }
    S.mode = "video"; $("from").value = 0; $("to").value = Math.floor(Math.min(5, vid.duration) * 10) / 10 || vid.duration.toFixed(2); vid.play().catch(() => {});
  }
  async function add(files) {
    if (S.busy) return; PK.msg($("msg")); const v = files.find((f) => /^video\//.test(f.type) || /\.(mp4|m4v|mov|webm|mkv)$/i.test(f.name)), bad = []; S.busy = true;
    try {
      if (v) { PK.msg($("msg"), "Opening the video…"); await openVideo(v); PK.msg($("msg")); if (files.length > 1) bad.push("One video is used at a time, so the other files were left out."); } else {
        if (S.mode === "video") reset();
        for (const f of files) {
          if (S.ph.length >= MAX_PHOTOS) { bad.push("Only " + MAX_PHOTOS + " photos fit in one GIF."); break; }
          try { await addPhoto(f); S.mode = "photo"; } catch (e) { bad.push(f.name + " could not be opened."); }
          await PK.breathe();
        }
      }
    } catch (e) { bad.push(e.message); }
    S.busy = false; drop(); refresh(); animate(); if (bad.length) PK.msg($("msg"), bad.slice(0, 3).join(" "), "err");
  }

  /* ---------- making the GIF ---------- */
  async function seek(t) { if (Math.abs(vid.currentTime - t) < 0.001 && !vid.seeking) return; const w = once(vid, "seeked", 15000); vid.currentTime = t; await w; }
  async function make() {
    const p = plan(); if (p.err) return; S.busy = true; S.stop = false; clearTimeout(timer); vid.pause(); PK.msg($("msg")); $("bar").style.width = "0"; refresh();
    try {
      let lib; try { lib = await import(LIB); } catch (e) { throw new Error("A part of this tool could not be downloaded. Check your internet connection and try again."); }
      const [W, H] = outSize(), c = PK.canvas(W, H), x = c.getContext("2d", { willReadFrequently: true }), gif = lib.GIFEncoder(), shown = new Uint8Array(W * H * 3);
      for (let i = 0; i < p.list.length; i++) {
        const f = p.list[i]; if (S.stop) return;
        if (S.mode === "video") { await seek(f.t); x.drawImage(vid, 0, 0, W, H); } else paint(x, f, W, H);
        const d = x.getImageData(0, 0, W, H).data, pal = lib.quantize(d, 255), idx = lib.applyPalette(d, pal), T = pal.length; let kept = false;
        for (let a = 0, b = 0, o = 0; a < idx.length; a++, b += 4, o += 3) { // a pixel that hardly changed is left see-through: this makes the file much smaller
          if (i && Math.abs(d[b] - shown[o]) < 7 && Math.abs(d[b + 1] - shown[o + 1]) < 7 && Math.abs(d[b + 2] - shown[o + 2]) < 7) { idx[a] = T; kept = true; } else { const q = pal[idx[a]]; shown[o] = q[0]; shown[o + 1] = q[1]; shown[o + 2] = q[2]; }
        }
        if (kept) pal.push([0, 0, 0]);
        gif.writeFrame(idx, W, H, { palette: pal, delay: f.ms, repeat: $("loop").checked ? 0 : -1, transparent: kept, transparentIndex: kept ? T : 0, dispose: 1 });
        $("bar").style.width = (i + 1) / p.list.length * 100 + "%"; await PK.breathe();
      }
      gif.finish(); S.out = new Blob([gif.bytes()], { type: "image/gif" }); $("out").src = URL.createObjectURL(S.out);
    } catch (e) { PK.msg($("msg"), e.message === "media" ? "The video stopped loading. Try a shorter part or save it as MP4 first." : e.message, "err"); }
    finally { S.busy = false; refresh(); animate(); if (S.mode === "video" && !S.out) vid.play().catch(() => {}); }
  }
  $("run").addEventListener("click", () => { if (S.busy) S.stop = true; else if (S.out) PK.download(S.out, S.name + ".gif"); else make(); });
  $("again").addEventListener("click", () => { drop(); changed(); if (S.mode === "video") vid.play().catch(() => {}); });
  $("clear").addEventListener("click", () => { reset(); PK.msg($("msg")); refresh(); });
  ["each", "fade", "shape", "bg", "from", "to", "width", "dir", "loop"].forEach((i) => $(i).addEventListener("input", changed));
  const mark = (id) => { vid.pause(); $(id).value = vid.currentTime.toFixed(1); changed(); };
  $("setFrom").addEventListener("click", () => mark("from")); $("setTo").addEventListener("click", () => mark("to"));
  $("play").addEventListener("click", () => { if (vid.paused) vid.play().catch(() => {}); else vid.pause(); });
  PK.picker({ zone: $("drop"), input: $("file"), onFiles: add });
})();
