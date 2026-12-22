/* Shared helpers for the video and audio tools. Loaded after photo-kit.js. Files are read and written on this device with Mediabunny, which uses the browser's own video and audio parts. */
window.MK = (function () {
  "use strict";
  const { $, el } = PK, V = "1.66.8", MAX = 2 * 1024 * 1024 * 1024;
  const NET = "A part of this tool could not be downloaded. Check your internet connection and try again.";

  /* ---------- library ---------- */
  let L = null;
  const mods = {};
  const get = (name, url) => mods[name] || (mods[name] = import(url).catch((e) => { delete mods[name]; console.error(e); throw new Error(NET); }));
  async function lib() { return L || (L = await get("main", "mediabunny")); } // the page's import map says where it is
  async function encoder(codec) { // small extra parts for the sound types that browsers do not write themselves
    await lib();
    const X = { mp3: "registerMp3Encoder", aac: "registerAacEncoder", flac: "registerFlacEncoder" };
    if (X[codec] && !mods["on-" + codec] && !(await L.canEncodeAudio(codec))) {
      const m = await get(codec, "https://cdn.jsdelivr.net/npm/@mediabunny/" + codec + "-encoder@" + V + "/dist/bundles/mediabunny-" + codec + "-encoder.min.mjs");
      m[X[codec]](); mods["on-" + codec] = true;
    }
  }

  /* ---------- time ---------- */
  function time(t, digits) { // 65.5 -> 1:05.50
    const d = digits == null ? 2 : digits, k = Math.pow(10, d); let n = Math.max(0, Math.round(t * k)) / k; const h = Math.floor(n / 3600); n -= h * 3600; const m = Math.floor(n / 60), s = (n - m * 60).toFixed(d);
    return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + (s.split(".")[0].length < 2 ? "0" : "") + s;
  }
  function parse(s) { // "1:05.5", "65" or "0:01:05"
    const p = String(s).trim().replace(",", ".").split(":"); if (!p.length || p.length > 3 || p.some((x) => !/^\d+(\.\d*)?$|^\.\d+$/.test(x))) return NaN;
    return p.reduce((a, x) => a * 60 + +x, 0);
  }

  /* ---------- open a file ---------- */
  const CODEC = { avc: "H.264", hevc: "H.265 (HEVC)", vp8: "VP8", vp9: "VP9", av1: "AV1", prores: "ProRes", aac: "AAC", mp3: "MP3", opus: "Opus", vorbis: "Vorbis", flac: "FLAC", ac3: "Dolby AC-3", eac3: "Dolby E-AC-3", dts: "DTS", truehd: "Dolby TrueHD" };
  const nice = (c) => CODEC[c] || (c ? (/^pcm|law$/.test(c) ? "WAV sound" : c) : "an unknown type");

  async function open(file, need) {
    if (file.size > MAX) throw new Error("This file is " + PK.fmtSize(file.size) + ". The limit is 2 GB, because the work is done in your browser's memory.");
    if (!file.size) throw new Error("This file is empty.");
    await lib();
    const m = { file, name: PK.baseName(file.name), size: file.size, input: null, v: null, a: null, dur: 0, w: 0, h: 0, rate: 0, ch: 0, vcodec: null, acodec: null, tags: {}, buffer: null, close() { if (m.input) m.input.dispose(); m.input = m.buffer = null; } };
    try {
      m.input = new L.Input({ source: new L.BlobSource(file), formats: L.ALL_FORMATS });
      m.format = (await m.input.getFormat()).name;
      m.v = await m.input.getPrimaryVideoTrack(); m.a = await m.input.getPrimaryAudioTrack();
      if (need === "audio" && m.a) m.dur = await m.a.computeDuration(); else m.dur = await m.input.computeDuration();
      if (m.v) { m.w = await m.v.getDisplayWidth(); m.h = await m.v.getDisplayHeight(); m.vcodec = await m.v.getCodec(); }
      if (m.a) { m.rate = await m.a.getSampleRate(); m.ch = await m.a.getNumberOfChannels(); m.acodec = await m.a.getCodec(); }
      try { m.tags = await m.input.getMetadataTags(); } catch (e) { /* names and covers are a bonus */ }
    } catch (e) {
      console.warn(e); m.close(); m.v = m.a = null;
      if (need === "audio" && await whole(m)) return m;
      throw new Error("This file could not be read. It may be damaged or in a format this tool does not know (AVI, WMV and WMA do not work).");
    }
    if (need === "video" && !m.v) { m.close(); throw new Error("There is no video in this file."); }
    if (need === "audio") {
      if (!m.a) { m.close(); throw new Error("There is no sound in this file."); }
      if (!(await m.a.canDecode()) && !(await whole(m))) { const c = nice(m.acodec); m.close(); throw new Error("Your browser cannot read the sound in this file (" + c + "). Try the newest Chrome or Edge on a computer."); }
    }
    if (!(m.dur > 0)) { m.close(); throw new Error("This file has nothing to play in it."); }
    return m;
  }
  /* Older Safari versions, and a few sound types, only work when the browser opens the whole file at once */
  async function whole(m) {
    if (m.size > 300 * 1048576) return false;
    try {
      const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, b = await new O(1, 1, 48000).decodeAudioData(await m.file.arrayBuffer());
      m.buffer = b; m.dur = b.duration; m.rate = b.sampleRate; m.ch = b.numberOfChannels; return true;
    } catch (e) { return false; }
  }

  /* The sound between a and b, piece by piece */
  function part(b, from, to) {
    if (from <= 0 && to >= b.length) return b; const o = new AudioBuffer({ length: to - from, numberOfChannels: b.numberOfChannels, sampleRate: b.sampleRate });
    for (let c = 0; c < b.numberOfChannels; c++) o.copyToChannel(b.getChannelData(c).subarray(from, to), c); return o;
  }
  async function* sound(m, a, b) {
    if (m.buffer) { const r = m.buffer.sampleRate, end = Math.min(m.buffer.length, Math.round(b * r)); for (let i = Math.round(a * r); i < end; i += r) { yield { buffer: part(m.buffer, i, Math.min(end, i + r)), timestamp: i / r }; await PK.breathe(); } return; }
    for await (const w of new L.AudioBufferSink(m.a).buffers(a, b)) {
      const r = w.buffer.sampleRate, from = Math.max(0, Math.round((a - w.timestamp) * r)), to = Math.min(w.buffer.length, Math.round((b - w.timestamp) * r));
      if (to > from) yield { buffer: part(w.buffer, from, to), timestamp: w.timestamp + from / r };
    }
  }

  /* Loudest point of each of n equal parts, for drawing the sound wave */
  async function peaks(m, n, onPart, stopped) {
    const out = new Float32Array(n); let shown = performance.now();
    for await (const w of sound(m, 0, m.dur)) {
      if (stopped && stopped()) return null; const r = w.buffer.sampleRate, k = n / (m.dur * r), at = w.timestamp * r;
      for (let c = 0; c < w.buffer.numberOfChannels; c++) { const d = w.buffer.getChannelData(c); for (let i = 0; i < d.length; i++) { const p = Math.min(n - 1, Math.max(0, Math.floor((at + i) * k))), v = Math.abs(d[i]); if (v > out[p]) out[p] = v; } }
      if (performance.now() - shown > 150) { onPart(out); await PK.breathe(); shown = performance.now(); }
    }
    onPart(out); return out;
  }

  /* ---------- write sound ---------- */
  const MP3 = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];
  const FMT = {
    mp3: { ext: "mp3", codec: "mp3", make: () => new L.Mp3OutputFormat(), rates: MP3 },
    m4a: { ext: "m4a", codec: "aac", make: () => new L.Mp4OutputFormat({ fastStart: "in-memory" }), rates: MP3, type: "audio/mp4" },
    wav: { ext: "wav", codec: "pcm-s16", make: () => new L.WavOutputFormat(), raw: true },
    ogg: { ext: "ogg", codec: "opus", make: () => new L.OggOutputFormat(), rates: [48000], type: "audio/ogg" },
    flac: { ext: "flac", codec: "flac", make: () => new L.FlacOutputFormat(), raw: true }
  };
  const near = (rates, r) => !rates || rates.includes(r) ? r : rates.find((x) => x >= r) || rates[rates.length - 1];
  /* MP3 allows less at low sample rates */
  const kbps = (f, k, rate) => f !== "mp3" ? k : rate < 16000 ? Math.min(k, 64) : rate < 32000 ? Math.min(k, 160) : k;

  /* o: {format, kbps, channels, rate, ranges: [[from, to]], gain: (seconds in the new file, its length) => volume} */
  async function audio(m, o, job) {
    const f = FMT[o.format]; await lib(); await encoder(f.codec);
    const rate = near(f.rates, o.rate || m.rate), ch = Math.min(2, o.channels || m.ch), ranges = o.ranges || [[0, m.dur]], total = ranges.reduce((t, r) => t + r[1] - r[0], 0), quality = f.raw ? undefined : new L.Quality({ bitrate: kbps(o.format, o.kbps || 192, rate) * 1000 });
    if (!f.codec.startsWith("pcm") && !(await L.canEncodeAudio(f.codec, { numberOfChannels: ch, sampleRate: rate, quality }))) throw new Error("Your browser cannot write " + f.ext.toUpperCase() + " files with these settings. Choose MP3 or WAV.");
    if (o.format === "wav" && total * rate * ch * 2 > MAX) throw new Error("The WAV file would be larger than 2 GB. Choose MP3 or a shorter part.");
    const target = new L.BufferTarget(), out = new L.Output({ format: f.make(), target }), src = new L.AudioBufferSource({ codec: f.codec, quality, transform: { numberOfChannels: ch, sampleRate: rate } });
    out.addAudioTrack(src); if (o.tags !== false && m.tags) { const t = Object.assign({}, m.tags); delete t.raw; out.setMetadataTags(t); }
    try {
      await out.start(); let done = 0;
      for (const [a, b] of ranges) for await (const w of sound(m, a, b)) {
        job.check(); const s = w.buffer;
        if (o.gain) for (let c = 0; c < s.numberOfChannels; c++) { const d = s.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = Math.max(-1, Math.min(1, d[i] * o.gain(done + i / s.sampleRate, total))); }
        await src.add(s); done += s.duration; job.tick(done / total);
      }
      if (!done) throw new Error("There is no sound in this part.");
      await out.finalize();
    } catch (e) { if (out.state !== "finalized") await out.cancel().catch(() => {}); throw e; }
    return new Blob([target.buffer], { type: f.type || out.format.mimeType });
  }

  /* ---------- write video ---------- */
  const EXT = { mp4: "mp4", mov: "mov", webm: "webm", mkv: "mkv" };
  /* Keeps the kind of file where possible */
  function kindOf(m) { return /quicktime/i.test(m.format) ? "mov" : /webm/i.test(m.format) ? "webm" : /matroska/i.test(m.format) ? "mkv" : "mp4"; }
  /* Bits per second that keep a video looking like the original when it is made again */
  async function goodRate(m) {
    let r = 0; try { r = (await m.v.computePacketStats(300)).averageBitrate; } catch (e) { /* the size of the picture decides */ }
    return Math.round(PK.clamp(r * 1.3, m.w * m.h * 3, Math.max(m.w * m.h * 14, 2e6)));
  }
  async function convert(m, kind, o, job) {
    await lib();
    const make = { mp4: () => new L.Mp4OutputFormat({ fastStart: "in-memory" }), mov: () => new L.MovOutputFormat({ fastStart: "in-memory" }), webm: () => new L.WebMOutputFormat(), mkv: () => new L.MkvOutputFormat() };
    if (m.a && !(o.audio && o.audio.discard)) await encoder(kind === "webm" ? "opus" : "aac");
    const target = new L.BufferTarget(), output = new L.Output({ format: make[kind](), target }), c = await L.Conversion.init(Object.assign({ input: m.input, output, tracks: "primary", showWarnings: false }, o));
    const lost = c.discardedTracks.filter((d) => d.reason !== "discarded_by_user"), lv = lost.find((d) => d.track.type === "video"), la = lost.find((d) => d.track.type === "audio");
    if (!c.isValid || lv) throw new Error(lv && lv.reason === "undecodable_source_codec" ? "Your browser cannot read this kind of video (" + nice(m.vcodec) + "). Try the newest Chrome or Edge on a computer." : "Your browser cannot write this video. Try the newest Chrome or Edge on a computer.");
    c.onProgress = (p) => job.tick(p); job.onStop = () => c.cancel(); job.check();
    await c.execute(); job.check();
    return { blob: new Blob([target.buffer], { type: { mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", mkv: "video/x-matroska" }[kind] }), soundLost: la ? nice(m.acodec) : "" };
  }

  /* ---------- long jobs: one button that starts and stops, and a bar ---------- */
  const STOP = "stopped";
  function task(btn, fn, o) {
    const label = btn.textContent, bar = el("i"), box = el("div", { className: "pk-bar", hidden: true, role: "progressbar" }, bar); btn.before(box); box.setAttribute("aria-label", "Progress");
    let job = null;
    const leave = (e) => { e.preventDefault(); };
    btn.addEventListener("click", async () => {
      if (job) { job.stopped = true; if (job.onStop) job.onStop(); btn.disabled = true; return; }
      const start = performance.now(); let p = 0, wake = null;
      const mine = job = {
        stopped: false, check() { if (mine.stopped) throw new Error(STOP); },
        tick(x) { p = Math.max(0, Math.min(1, x)); bar.style.width = (p * 100).toFixed(1) + "%"; box.setAttribute("aria-valuenow", Math.round(p * 100)); const s = (performance.now() - start) / 1000, left = s / p - s; btn.textContent = "Stop (" + Math.round(p * 100) + "%" + (s > 4 && p > 0.02 && p < 1 ? ", about " + (left > 90 ? Math.round(left / 60) + " min" : Math.max(1, Math.round(left)) + " s") + " left" : "") + ")"; }
      };
      box.hidden = false; bar.style.width = "0"; btn.textContent = "Stop"; if (o && o.start) o.start(); window.addEventListener("beforeunload", leave);
      try { if (navigator.wakeLock) wake = await navigator.wakeLock.request("screen"); } catch (e) { /* the screen may turn off */ }
      try { await fn(mine); } catch (e) { if (!mine.stopped) { console.error(e); (o && o.fail || (() => {}))(why(e)); } }
      job = null; window.removeEventListener("beforeunload", leave); if (wake) wake.release().catch(() => {}); box.hidden = true; btn.textContent = label; btn.disabled = false; if (o && o.end) o.end(mine.stopped);
    });
    return { busy: () => !!job, stop: () => { if (job && !job.stopped) btn.click(); } };
  }
  function why(e) {
    const t = String((e && e.message) || e); if (e instanceof RangeError || /allocation|out of memory/i.test(t)) return "Your device ran out of memory. Try a smaller file or a shorter part.";
    return e && e.constructor === Error && /^[A-Z][^{}<>]{10,220}\.$/.test(t) && !/`|\w\.\w+\(|codec string/i.test(t) ? t : "Something went wrong with this file. It may be damaged, or your browser may not support it.";
  }

  /* ---------- choose a part: two handles over a picture of the file ---------- */
  function range(host, o) {
    const S = { a: 0, b: 1, dur: 1, at: 0 }, cv = el("canvas"), l = el("div", { className: "mk-off" }), r = el("div", { className: "mk-off" }), sel = el("div", { className: "mk-sel" }), head = el("i", { className: "mk-head" });
    const grip = (n) => { const g = el("div", { className: "mk-grip", tabIndex: 0, role: "slider" }); g.setAttribute("aria-label", n); return g; };
    const ga = grip("Start"), gb = grip("End"), track = el("div", { className: "mk-track" }, cv, l, r, sel, head, ga, gb), MIN = 0.05;
    const ia = el("input", { type: "text", id: "from", autocomplete: "off" }), ib = el("input", { type: "text", id: "to", autocomplete: "off" }), len = el("span", { className: "pk-val", role: "status" });
    const lab = (t, i, b) => { const x = el("label", { textContent: t }); x.htmlFor = i.id; return el("div", { className: "pk-f" }, x, i, b); }, here = (t) => el("button", { type: "button", className: "pk-btn sm", textContent: t });
    const ha = here("Start here"), hb = here("End here"); host.append(track, el("div", { className: "mk-times" }, lab("Start", ia, ha), lab("End", ib, hb)), len);
    function paint() {
      const p = (t) => (t / S.dur * 100) + "%"; l.style.left = 0; l.style.width = p(S.a); r.style.left = p(S.b); r.style.right = 0; sel.style.left = p(S.a); sel.style.width = p(S.b - S.a); ga.style.left = p(S.a); gb.style.left = p(S.b); head.style.left = p(S.at);
      if (document.activeElement !== ia) ia.value = time(S.a); if (document.activeElement !== ib) ib.value = time(S.b); len.textContent = "Selected: " + time(S.b - S.a) + " of " + time(S.dur);
      [[ga, S.a], [gb, S.b]].forEach(([g, v]) => { g.setAttribute("aria-valuemin", 0); g.setAttribute("aria-valuemax", S.dur.toFixed(2)); g.setAttribute("aria-valuenow", v.toFixed(2)); g.setAttribute("aria-valuetext", time(v)); });
    }
    function put(which, t, quiet) { if (which === "a") S.a = PK.clamp(t, 0, S.b - Math.min(MIN, S.dur)); else S.b = PK.clamp(t, S.a + Math.min(MIN, S.dur), S.dur); paint(); if (!quiet) o.change(which, S[which]); }
    const tOf = (e) => { const q = track.getBoundingClientRect(); return PK.clamp((e.clientX - q.left) / q.width, 0, 1) * S.dur; };
    [[ga, "a"], [gb, "b"]].forEach(([g, k]) => {
      let off = 0;
      g.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); g.focus(); g.setPointerCapture(e.pointerId); off = S[k] - tOf(e); });
      g.addEventListener("pointermove", (e) => { if (g.hasPointerCapture(e.pointerId)) put(k, tOf(e) + off); });
      g.addEventListener("keydown", (e) => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (d) { e.preventDefault(); put(k, S[k] + d * (e.shiftKey ? 1 : 0.05)); } });
    });
    track.addEventListener("pointerdown", (e) => { track.setPointerCapture(e.pointerId); o.seek(tOf(e)); }); track.addEventListener("pointermove", (e) => { if (track.hasPointerCapture(e.pointerId)) o.seek(tOf(e)); });
    [[ia, "a"], [ib, "b"]].forEach(([i, k]) => { const go = () => { const t = parse(i.value); if (t >= 0) put(k, t); i.value = time(S[k]); }; i.addEventListener("change", go); i.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); }); });
    ha.addEventListener("click", () => { if (S.at >= S.b) S.b = S.dur; put("a", S.at); }); hb.addEventListener("click", () => { if (S.at <= S.a) S.a = 0; put("b", S.at); });
    return {
      canvas: cv, get: () => [S.a, S.b], all: () => S.a < 0.005 && S.b > S.dur - 0.005,
      set(dur, a, b) { S.dur = dur; S.a = a || 0; S.b = b == null ? dur : b; S.at = 0; cv.width = cv.width; paint(); },
      at(t) { S.at = PK.clamp(t, 0, S.dur); head.style.left = (S.at / S.dur * 100) + "%"; },
      lock(on) { host.classList.toggle("mk-lock", on); [ia, ib, ha, hb].forEach((x) => { x.disabled = on; }); },
      cut(on) { host.classList.toggle("mk-cut", on); }
    };
  }

  /* Small pictures from the video, along the track */
  async function strip(m, cv, stopped) {
    const W = cv.width = 1200, H = cv.height = 84, x = cv.getContext("2d"); x.fillStyle = "#dfe7f8"; x.fillRect(0, 0, W, H);
    try {
      if (!m.v || !(await m.v.canDecode())) return; const w = Math.max(40, H * m.w / m.h), n = Math.ceil(W / w), ts = Array.from({ length: n }, (_, i) => (i + 0.5) * Math.min(w * m.dur / W, m.dur / n)); let i = 0;
      for await (const f of new L.CanvasSink(m.v, { height: H, poolSize: 2 }).canvasesAtTimestamps(ts)) { if (stopped()) return; if (f) x.drawImage(f.canvas, i * w, 0, w, H); i++; }
    } catch (e) { console.warn(e); }
  }
  function wave(cv, p) {
    const W = cv.width = 1200, H = cv.height = 120, x = cv.getContext("2d"), n = p.length; let top = 0.05; for (const v of p) if (v > top) top = v;
    x.fillStyle = "#1f4bd8"; for (let i = 0; i < W; i += 3) { let v = 0; for (let k = Math.floor(i * n / W); k < Math.max(Math.floor(i * n / W) + 1, (i + 3) * n / W) && k < n; k++) v = Math.max(v, p[k]); const h = Math.max(2, v / top * (H - 12)); x.fillRect(i, (H - h) / 2, 2, h); }
  }

  /* Ties a player to the handles: the line follows the player, and "Play the selection" stops at the end */
  function player(med, rng, btn, o) {
    let only = false, raf = 0; const skip = () => o && o.skip && o.skip();
    const tick = () => {
      const [a, b] = rng.get(), t = med.currentTime; rng.at(t);
      if (only && !skip() && t >= b - 0.01) { med.pause(); med.currentTime = a; } else if (only && skip() && !med.paused && t >= a && t < b - 0.01) med.currentTime = b;
      if (!med.paused) raf = requestAnimationFrame(tick);
    };
    med.addEventListener("play", () => { btn.textContent = "Pause"; cancelAnimationFrame(raf); tick(); }); med.addEventListener("pause", () => { btn.textContent = o && o.label || "Play the selection"; only = false; }); med.addEventListener("timeupdate", () => { if (med.paused) rng.at(med.currentTime); }); med.addEventListener("seeked", () => rng.at(med.currentTime));
    btn.addEventListener("click", () => { if (!med.paused) return med.pause(); const [a, b] = rng.get(); if (skip()) med.currentTime = Math.max(0, a - 2); else if (med.currentTime < a || med.currentTime >= b - 0.05) med.currentTime = a; only = true; med.play().catch(() => { only = false; }); });
    return { seek(t) { only = false; if (isFinite(med.duration) || med.readyState) med.currentTime = t; rng.at(t); } };
  }

  /* ---------- the finished file ---------- */
  function result(box) {
    let url = "", blob = null, name = "";
    return {
      show(b, n, kind, text) {
        this.clear(); blob = b; name = n; url = URL.createObjectURL(b); const med = el(kind, { controls: true, src: url, preload: "metadata" }); if (kind === "video") med.playsInline = true;
        const no = el("p", { className: "pk-note", hidden: true, textContent: "Your browser cannot play this kind of file here, but the download works." }); med.addEventListener("error", () => { med.hidden = true; no.hidden = false; });
        const save = el("button", { type: "button", className: "pk-main", id: "save", textContent: "Download " + n.split(".").pop().toUpperCase() }); save.addEventListener("click", () => PK.download(blob, name));
        box.append(el("h2", { textContent: "Your file is ready" }), med, no, el("p", { className: "pk-note", id: "info", textContent: text }), save); box.hidden = false; box.scrollIntoView({ block: "nearest", behavior: "smooth" });
      },
      clear() { box.textContent = ""; box.hidden = true; if (url) URL.revokeObjectURL(url); url = ""; blob = null; }
    };
  }

  /* ---------- a list of files that all become sound files (Video to MP3, Audio Converter) ---------- */
  function batch(o) {
    const items = [], list = $("list"), msg = $("msg"), MANY = 30; let busy = false, adding = Promise.resolve();
    const run = $("run"), all = $("all"), word = run.textContent;
    const job = task(run, work, { start() { busy = true; paint(); }, end(stopped) { busy = false; items.forEach((it) => { if (it.state === "work") { it.state = ""; paintItem(it); } }); paint(); if (stopped) PK.msg(msg, "Stopped. Files that were finished are still here."); }, fail: (t) => PK.msg(msg, t, "err") });
    PK.picker({ zone: $("drop"), input: $("file"), multiple: true, onFiles(fs) { adding = adding.then(() => add(fs)); } });

    async function add(fs) {
      PK.msg(msg, "Opening…"); const bad = [];
      for (const f of fs) {
        if (items.length >= MANY) { bad.push("You can add " + MANY + " files at a time."); break; }
        try { const m = await open(f, "audio"); const it = { m, state: "", blob: null }; row(it); items.push(it); } catch (e) { bad.push((fs.length > 1 ? f.name + ": " : "") + why(e)); }
        paint();
      }
      PK.msg(msg, bad.slice(0, 3).join(" ") + (bad.length > 3 ? " And " + (bad.length - 3) + " more." : ""), bad.length ? "err" : "");
    }
    function row(it) {
      it.st = el("div", { className: "mt" }); it.dl = el("button", { type: "button", className: "pk-btn sm", textContent: "Download", hidden: true }); it.dl.addEventListener("click", () => PK.download(it.blob, it.name));
      it.x = el("button", { type: "button", className: "pk-x", textContent: "×" }); it.x.setAttribute("aria-label", "Remove " + it.m.file.name); it.x.addEventListener("click", () => { if (busy) return; it.m.close(); it.li.remove(); items.splice(items.indexOf(it), 1); paint(); });
      it.li = el("li", { className: "pk-item" }, el("div", { className: "tx" }, el("div", { className: "nm", textContent: it.m.file.name }), it.st), it.dl, it.x); list.append(it.li); paintItem(it);
    }
    function paintItem(it) {
      const m = it.m; it.dl.hidden = !it.blob; it.st.className = "mt" + (it.err ? " err" : it.blob ? " ok" : "");
      it.st.textContent = it.err || (it.blob ? "Ready: " + it.blob.name0 + ", " + PK.fmtSize(it.blob.size) : it.state === "work" ? "Working…" : time(m.dur, 0) + " · " + PK.fmtSize(m.size) + (m.acodec ? " · " + nice(m.acodec) : ""));
    }
    function paint() {
      const n = items.length, left = items.filter((i) => !i.blob).length, done = n - left; $("work").hidden = !n; $("drop").classList.toggle("pk-small", n > 0);
      if (!busy) { run.disabled = !left; run.textContent = !left && n ? "All done" : left > 1 ? word + " " + left + " files" : word; } all.hidden = done < 2 || busy; $("clear").disabled = busy; $("work").querySelectorAll("select,.pk-seg button,input").forEach((x) => { x.disabled = busy; }); if (o.paint) o.paint(items, busy);
    }
    async function work(j) {
      PK.msg(msg, ""); const todo = items.filter((i) => !i.blob), total = todo.reduce((t, i) => t + i.m.dur, 0), set = o.settings(); let before = 0, bad = 0;
      for (const it of todo) {
        j.check(); it.state = "work"; it.err = ""; paintItem(it);
        try { const b = await audio(it.m, set, { check: j.check, tick: (p) => j.tick((before + p * it.m.dur) / total) }); it.name = it.m.name + "." + FMT[set.format].ext; b.name0 = FMT[set.format].ext.toUpperCase(); it.blob = b; }
        catch (e) { if (j.stopped) throw e; console.error(e); it.err = why(e); bad++; }
        it.state = ""; before += it.m.dur; paintItem(it);
      }
      const ok = todo.length - bad; if (ok === 1 && items.length === 1) PK.download(items[0].blob, items[0].name); else if (ok) PK.msg(msg, ok + (ok === 1 ? " file is" : " files are") + " ready." + (bad ? " " + bad + " did not work." : ""), "ok");
    }
    all.addEventListener("click", async () => { all.disabled = true; try { await PK.zip(items.filter((i) => i.blob).map((i) => ({ name: i.name, blob: i.blob })), o.zip); } catch (e) { PK.msg(msg, why(e), "err"); } all.disabled = false; });
    $("clear").addEventListener("click", () => { items.forEach((i) => i.m.close()); items.length = 0; list.textContent = ""; PK.msg(msg, ""); paint(); });
    return { items, reset() { items.forEach((i) => { i.blob = null; i.err = ""; paintItem(i); }); paint(); }, busy: job.busy };
  }

  /* ---------- tools that work on one file ---------- */
  function single(o) {
    const S = { m: null, url: "", n: 0 }, med = $("med"), msg = $("msg");
    function clear() { S.n++; if (S.m) S.m.close(); S.m = null; med.pause(); med.removeAttribute("src"); med.load(); if (S.url) URL.revokeObjectURL(S.url); S.url = ""; $("work").hidden = true; $("drop").classList.remove("pk-small"); PK.msg(msg, ""); o.clear(); }
    PK.picker({
      zone: $("drop"), input: $("file"), multiple: false,
      async onFiles(fs) {
        if (o.busy()) return PK.msg(msg, "Press Stop first, then choose another file.", "err");
        clear(); const n = S.n; PK.msg(msg, "Opening…");
        try {
          const m = await open(fs[0], o.need); if (n !== S.n) return m.close();
          S.m = m; S.url = URL.createObjectURL(m.file); $("noplay").hidden = true; med.hidden = false; med.src = S.url; $("work").hidden = false; $("drop").classList.add("pk-small"); PK.msg(msg, ""); o.show(m, () => n !== S.n);
        } catch (e) { if (n === S.n) PK.msg(msg, why(e), "err"); }
      }
    });
    med.addEventListener("error", () => { if (S.url) { med.hidden = true; $("noplay").hidden = false; } });
    $("clear").addEventListener("click", clear);
    return { get m() { return S.m; }, med };
  }
  const about = (m) => [time(m.dur, 0), m.v && m.w + " × " + m.h, PK.fmtSize(m.size), m.v ? m.vcodec && nice(m.vcodec) : m.acodec && nice(m.acodec), m.v && !m.a && "no sound"].filter(Boolean).join(" · ");

  return { single, about, goodRate, lib, open, time, parse, sound, peaks, audio, convert, kindOf, EXT, FMT, near, kbps, nice, task, why, range, strip, wave, player, result, batch };
})();
