"use strict";
(function () {
  const { $ } = PK, res = MK.result($("result")), quality = PK.seg($("size")), now = $("now");
  const S = { state: "idle", rec: null, parts: [], tracks: [], ctx: null, cam: null, shown: 0, since: 0, tick: 0, raf: 0, size: 0, note: "" }, title = document.title;
  const canRecord = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia && window.MediaRecorder);
  if (!canRecord) { $("setup").hidden = true; PK.msg($("msg"), "This browser cannot record the screen. Phones and tablets do not allow it. Open this page in Chrome, Edge, Firefox or Safari on a computer.", "err"); }

  const TYPES = ["video/mp4;codecs=avc1.640033,mp4a.40.2", "video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4;codecs=avc1.640033,opus", "video/mp4;codecs=avc1.640028,opus", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/mp4", "video/webm"];
  const type = canRecord ? TYPES.find((t) => MediaRecorder.isTypeSupported(t)) || "" : "";
  const deny = (e) => e && (e.name === "NotAllowedError" || e.name === "SecurityError" || e.name === "AbortError");

  function paint() {
    const s = S.state, live = s === "live" || s === "paused"; $("setup").hidden = !canRecord || s !== "idle"; $("live").hidden = !live && s !== "wait"; $("pause").hidden = $("stop").hidden = !live; $("pause").textContent = s === "paused" ? "Go on" : "Pause";
    $("state").textContent = s === "wait" ? "Get ready…" : s === "paused" ? "Paused" : "Recording"; $("dot").classList.toggle("on", s === "live"); document.title = live ? (s === "paused" ? "❚❚ " : "● ") + MK.time(shown(), 0) + " – " + title : title;
  }
  const shown = () => S.shown + (S.state === "live" ? (performance.now() - S.since) / 1000 : 0);
  function clock() { $("time").textContent = MK.time(shown(), 0); $("info2").textContent = S.size ? PK.fmtSize(S.size) + " so far" : ""; if (S.state === "live") paint(); }

  async function start() {
    res.clear(); PK.msg($("msg"), ""); const side = +quality.get(), wantMic = $("mic").checked, wantCam = $("cam").checked; S.note = ""; S.tracks = [];
    let screen, mic = null, cam = null; $("start").disabled = true;
    try {
      // the screen comes first: browsers only allow the question right after a click
      const video = { frameRate: { ideal: +$("fps").value, max: +$("fps").value } }; if (side) { video.height = { max: side }; video.width = { max: Math.round(side * 16 / 9 / 2) * 2 }; }
      screen = await navigator.mediaDevices.getDisplayMedia({ video, audio: $("sys").checked ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : false, systemAudio: $("sys").checked ? "include" : "exclude", selfBrowserSurface: "include", surfaceSwitching: "include" });
      S.tracks.push(...screen.getTracks());
      if (wantMic) try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); S.tracks.push(...mic.getTracks()); } catch (e) { S.note += deny(e) ? "The microphone was not allowed, so your voice is not recorded. " : "No microphone was found, so your voice is not recorded. "; }
      if (wantCam) try { cam = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 } } }); S.tracks.push(...cam.getTracks()); } catch (e) { S.note += "The camera could not be used. "; }
      const v = screen.getVideoTracks()[0], surf = (v.getSettings() || {}).displaySurface;
      if ($("sys").checked && !screen.getAudioTracks().length) S.note += "The sound of the computer is not recorded, because it was not shared. Choose a tab, or turn on the sound switch in the window where you choose the screen. ";
      if (cam) { showCam(cam); if (surf && surf !== "monitor") S.note += "Your camera is only in the video when you share the entire screen. "; }
      const out = new MediaStream([v]), sounds = [screen, mic].filter((s) => s && s.getAudioTracks().length);
      if (sounds.length) { const C = window.AudioContext || window.webkitAudioContext; S.ctx = new C(); await S.ctx.resume(); const to = S.ctx.createMediaStreamDestination(); sounds.forEach((s) => S.ctx.createMediaStreamSource(new MediaStream(s.getAudioTracks())).connect(to)); out.addTrack(to.stream.getAudioTracks()[0]); if (mic) meter(mic); }
      $("meterbox").hidden = !mic; now.srcObject = new MediaStream([v]); now.play().catch(() => {});
      v.addEventListener("ended", () => { if (S.state === "wait") { done("The screen is no longer shared."); } else stop(); });
      S.state = "wait"; paint(); PK.msg($("msg"), S.note);
      for (let n = +$("delay").value; n > 0; n--) { $("time").textContent = n; await new Promise((r) => setTimeout(r, 1000)); if (S.state !== "wait") return; }
      record(out, v);
    } catch (e) { const no = deny(e) && !screen; done(no ? "Nothing was recorded, because no screen was chosen." : e && e.name === "NotAllowedError" ? "Your computer does not allow this browser to record the screen. On a Mac, turn it on in System Settings, Privacy & Security, Screen Recording." : "The recording could not start. Close other programs that record the screen and try again.", !no); if (!no) console.error(e); }
  }

  function record(stream, v) {
    const q = v.getSettings(), px = (q.width || 1920) * (q.height || 1080), rate = +$("fps").value; S.parts = []; S.size = 0; S.shown = 0;
    const r = S.rec = new MediaRecorder(stream, { mimeType: type || undefined, videoBitsPerSecond: Math.round(PK.clamp(px * (rate > 30 ? 5.5 : 3.6), 2.5e6, 20e6)), audioBitsPerSecond: 160000 });
    r.addEventListener("dataavailable", (e) => { if (e.data.size) { S.parts.push(e.data); S.size += e.data.size; } });
    r.addEventListener("error", (e) => { console.error(e.error || e); S.note = "The recording stopped early because of a problem in the browser. What was recorded until then is here. "; });
    r.addEventListener("stop", finish); r.start(1000); S.since = performance.now(); S.state = "live"; S.tick = setInterval(clock, 500); window.addEventListener("beforeunload", leave); clock(); paint();
  }
  const leave = (e) => e.preventDefault();
  function pause() {
    if (S.state === "live") { S.shown = shown(); S.state = "paused"; S.rec.pause(); } else if (S.state === "paused") { S.since = performance.now(); S.state = "live"; S.rec.resume(); } clock(); paint();
  }
  function stop() { if (S.rec && S.rec.state !== "inactive") { S.shown = shown(); S.state = "paused"; S.rec.stop(); } }
  function free() {
    clearInterval(S.tick); cancelAnimationFrame(S.raf); S.tracks.forEach((t) => t.stop()); S.tracks = []; if (S.ctx) S.ctx.close(); S.ctx = null; now.srcObject = null; if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {}); if (S.cam) S.cam.remove(); S.cam = null; $("float").hidden = true; window.removeEventListener("beforeunload", leave);
  }
  function done(text, bad) { free(); S.state = "idle"; S.rec = null; $("start").disabled = false; paint(); if (text != null) PK.msg($("msg"), text, bad ? "err" : ""); }

  /* What the browser writes has no length in it and is hard to move around in, so it is packed again. Nothing is changed in the picture. Opus sound in MP4 becomes AAC, because many players and phones need that. */
  async function finish() {
    const kind = /mp4/.test(S.rec.mimeType || type) ? "mp4" : "webm", raw = new Blob(S.parts, { type: "video/" + kind }), note = S.note, len = S.shown, d = new Date(), p = (n) => String(n).padStart(2, "0"); S.parts = []; done(note || "");
    if (!raw.size) return PK.msg($("msg"), "Nothing was recorded. The recording was too short.", "err");
    let blob = raw; PK.msg($("msg"), "Finishing the video…");
    if (raw.size < 1.5 * 1073741824) try { const m = await MK.open(new File([raw], "r." + kind, { type: raw.type }), "video"); blob = (await MK.convert(m, kind, kind === "mp4" && m.acodec === "opus" ? { audio: { codec: "aac", forceTranscode: true, quality: new (await MK.lib()).Quality({ bitrate: 160000 }) } } : {}, { tick() {}, check() {} })).blob; m.close(); } catch (e) { console.warn(e); blob = raw; }
    PK.msg($("msg"), note); res.show(blob, "screen-" + d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + "." + kind, "video", MK.time(len, 0) + " long, " + PK.fmtSize(blob.size) + ".");
  }

  /* The camera floats in its own small window, so it is part of the picture when the entire screen is shared */
  function showCam(stream) {
    const v = S.cam = PK.el("video", { muted: true, playsInline: true, autoplay: true }), ask = $("float"); v.className = "sr-cam"; v.srcObject = stream; $("live").append(v); v.play().catch(() => {});
    const open = () => v.requestPictureInPicture ? v.requestPictureInPicture() : Promise.reject(new Error("no floating windows"));
    v.addEventListener("enterpictureinpicture", () => { ask.hidden = true; }); v.addEventListener("leavepictureinpicture", () => { ask.hidden = false; });
    ask.hidden = false; ask.onclick = () => open().catch(() => PK.msg($("msg"), "This browser cannot show the camera in a floating window.", "err"));
    v.addEventListener("loadedmetadata", () => open().catch(() => { /* many browsers want a click first, so the button stays */ }), { once: true });
  }
  function meter(stream) {
    const a = S.ctx.createAnalyser(), d = new Float32Array(a.fftSize = 1024); S.ctx.createMediaStreamSource(stream).connect(a);
    const step = () => { a.getFloatTimeDomainData(d); let t = 0; for (const x of d) t = Math.max(t, Math.abs(x)); $("meter").style.width = Math.min(100, Math.sqrt(t) * 100) + "%"; S.raf = requestAnimationFrame(step); }; step();
  }
  $("start").addEventListener("click", start); $("pause").addEventListener("click", pause); $("stop").addEventListener("click", stop);
  if (/webm/.test(type)) $("kind").textContent = "This browser saves a WebM file.";
  paint();
})();
