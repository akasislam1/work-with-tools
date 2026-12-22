"use strict";
(function () {
  const { $ } = PK, takes = [], title = document.title, S = { state: "idle", rec: null, parts: [], stream: null, ctx: null, shown: 0, since: 0, raf: 0, bars: [], n: 0, busy: false };
  const TYPES = ["audio/webm;codecs=opus", "audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"], can = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  if (!can) { $("panel").hidden = true; PK.msg($("msg"), "This browser cannot record sound. Try the newest Chrome, Edge, Firefox or Safari.", "err"); }
  const shown = () => S.shown + (S.state === "live" ? (performance.now() - S.since) / 1000 : 0), leave = (e) => e.preventDefault();

  function paint() {
    const s = S.state, on = s !== "idle"; $("start").hidden = on; $("pause").hidden = $("stop").hidden = !on; $("pause").textContent = s === "paused" ? "Go on" : "Pause"; ["dev", "clean"].forEach((i) => { $(i).disabled = on; });
    $("dot").classList.toggle("on", s === "live"); $("state").textContent = s === "live" ? "Recording" : s === "paused" ? "Paused" : "Ready"; document.title = on ? (s === "live" ? "● " : "❚❚ ") + MK.time(shown(), 0) + " – " + title : title; $("time").textContent = MK.time(shown(), 1);
    if (takes.length || on) window.addEventListener("beforeunload", leave); else window.removeEventListener("beforeunload", leave);
  }
  async function devices() {
    try { const l = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput" && d.label && d.deviceId !== "default" && d.deviceId !== "communications"), v = $("dev").value; $("devbox").hidden = l.length < 2; $("dev").textContent = ""; $("dev").append(new Option("Usual microphone", "")); l.forEach((d) => $("dev").append(new Option(d.label, d.deviceId))); $("dev").value = v; if ($("dev").selectedIndex < 0) $("dev").value = ""; } catch (e) { /* the usual one is used */ }
  }
  async function start() {
    PK.msg($("msg"), ""); $("start").disabled = true; const c = $("clean").checked, audio = { echoCancellation: c, noiseSuppression: c, autoGainControl: c, channelCount: { ideal: c ? 1 : 2 } }; if ($("dev").value) audio.deviceId = { exact: $("dev").value };
    try {
      S.stream = await navigator.mediaDevices.getUserMedia({ audio }); devices(); const C = window.AudioContext || window.webkitAudioContext; S.ctx = new C(); await S.ctx.resume();
      const a = S.ctx.createAnalyser(); a.fftSize = 2048; S.ctx.createMediaStreamSource(S.stream).connect(a); const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t)); S.parts = []; S.bars = []; S.shown = 0;
      const r = S.rec = new MediaRecorder(S.stream, { mimeType: type, audioBitsPerSecond: 256000 }); r.addEventListener("dataavailable", (e) => { if (e.data.size) S.parts.push(e.data); }); r.addEventListener("stop", finish);
      S.stream.getAudioTracks()[0].addEventListener("ended", () => { if (S.state !== "idle") { PK.msg($("msg"), "The microphone was disconnected. The recording until then is saved below.", "err"); stop(); } });
      r.start(1000); S.since = performance.now(); S.state = "live"; paint(); draw(a);
    } catch (e) { free(); console.warn(e); PK.msg($("msg"), e.name === "NotAllowedError" ? "The microphone is blocked. Click the icon at the left of the address bar, allow the microphone and try again." : e.name === "NotFoundError" || e.name === "OverconstrainedError" ? "No microphone was found. Connect one and try again." : "The microphone could not be used. Another program may be using it.", "err"); }
    $("start").disabled = false; paint();
  }
  function draw(a) {
    const cv = $("wave"), x = cv.getContext("2d"), d = new Float32Array(a.fftSize), W = cv.width = 1200, H = cv.height = 150; let top = 0, last = performance.now(), quiet = 0;
    const step = () => {
      a.getFloatTimeDomainData(d); for (const v of d) top = Math.max(top, Math.abs(v)); const t = performance.now();
      if (t - last > 60) { if (S.state === "live") { S.bars.push(top); quiet = top < 0.004 ? quiet + 1 : 0; $("quiet").hidden = quiet < 50; } if (S.bars.length > W / 6) S.bars.shift(); top = 0; last = t; x.clearRect(0, 0, W, H); x.fillStyle = S.state === "live" ? "#1f4bd8" : "#a5b7ef"; S.bars.forEach((v, i) => { const h = Math.max(3, Math.min(1, Math.sqrt(v) * 1.1) * (H - 6)); x.fillRect(W - (S.bars.length - i) * 6, (H - h) / 2, 4, h); }); $("time").textContent = MK.time(shown(), 1); if (S.state === "live") document.title = "● " + MK.time(shown(), 0) + " – " + title; }
      S.raf = requestAnimationFrame(step);
    }; step();
  }
  function pause() { if (S.state === "live") { S.shown = shown(); S.state = "paused"; S.rec.pause(); } else { S.since = performance.now(); S.state = "live"; S.rec.resume(); } paint(); }
  function stop() { if (S.rec && S.rec.state !== "inactive") { S.shown = shown(); S.rec.stop(); } free(); S.state = "idle"; paint(); }
  function free() { cancelAnimationFrame(S.raf); if (S.stream) S.stream.getTracks().forEach((t) => t.stop()); S.stream = null; if (S.ctx) S.ctx.close(); S.ctx = null; $("quiet").hidden = true; }

  async function finish() {
    const raw = new Blob(S.parts, { type: S.rec.mimeType }), len = S.shown; S.parts = []; S.shown = 0; $("wave").width = 1200; paint(); if (!raw.size || len < 0.2) return PK.msg($("msg"), "The recording was too short.", "err");
    const t = { name: "recording-" + ++S.n, raw, len, done: {} }; takes.unshift(t); row(t); $("takesbox").hidden = false; paint();
  }
  function row(t) {
    const name = PK.el("input", { type: "text", value: t.name, maxLength: 80 }), au = PK.el("audio", { controls: true, preload: "metadata", src: t.url = URL.createObjectURL(t.raw) }), get = PK.el("button", { type: "button", className: "pk-btn sm", textContent: "Download" }), del = PK.el("button", { type: "button", className: "pk-btn sm", textContent: "Delete" }), note = PK.el("span", { className: "pk-val", textContent: MK.time(t.len, 0) }); name.setAttribute("aria-label", "Name of the recording");
    name.addEventListener("input", () => { t.name = name.value; });
    get.addEventListener("click", async () => {
      const f = $("format").value, word = get.textContent; get.disabled = true;
      try { if (!t.done[f]) { const m = await MK.open(new File([t.raw], "r." + (/mp4/.test(t.raw.type) ? "m4a" : "webm"), { type: t.raw.type }), "audio"); m.tags = {}; t.done[f] = await MK.audio(m, { format: f, kbps: 192 }, { check() {}, tick(p) { get.textContent = Math.round(p * 100) + "%"; } }); m.close(); } PK.download(t.done[f], (t.name.trim().replace(/[\\/:*?"<>|]+/g, "-") || "recording") + "." + f); note.textContent = MK.time(t.len, 0) + " · " + f.toUpperCase() + ", " + PK.fmtSize(t.done[f].size); PK.msg($("msg"), ""); } catch (e) { console.error(e); PK.msg($("msg"), MK.why(e), "err"); }
      get.disabled = false; get.textContent = word;
    });
    let sure = 0; del.addEventListener("click", () => { if (!sure) { del.textContent = "Delete it?"; sure = setTimeout(() => { sure = 0; del.textContent = "Delete"; }, 3000); return; } clearTimeout(sure); URL.revokeObjectURL(t.url); takes.splice(takes.indexOf(t), 1); li.remove(); $("takesbox").hidden = !takes.length; paint(); });
    const li = PK.el("li", { className: "pk-card vr-take" }, PK.el("div", { className: "pk-row" }, name, note), au, PK.el("div", { className: "pk-row" }, get, del)); $("takes").prepend(li);
  }
  $("start").addEventListener("click", start); $("pause").addEventListener("click", pause); $("stop").addEventListener("click", stop); paint();
})();
