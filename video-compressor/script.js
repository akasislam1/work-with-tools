"use strict";
(function () {
  const { $ } = PK, res = MK.result($("result")), mode = PK.seg($("mode"), changed), STEPS = [2160, 1440, 1080, 720, 480, 360, 240];
  ["level", "mb", "res", "fps", "mute"].forEach((i) => $(i).addEventListener("input", changed));
  document.querySelectorAll("[data-mb]").forEach((b) => b.addEventListener("click", () => { $("mb").value = b.dataset.mb; changed(); }));
  const task = MK.task($("run"), run, { start: () => lock(true), end: () => { lock(false); changed(true); }, fail: (t) => PK.msg($("msg"), t, "err") });
  let fps = 30;
  const one = MK.single({
    need: "video", busy: task.busy, clear() { task.stop(); res.clear(); },
    async show(m, gone) { $("about").textContent = MK.about(m); $("mute").checked = false; $("mute").parentNode.hidden = !m.a; fps = 30; changed(); try { const s = await m.v.computePacketStats(200); if (!gone() && s.averagePacketRate > 0) { fps = s.averagePacketRate; changed(); } } catch (e) { /* 30 is a fair guess */ } }
  });
  function lock(on) { $("work").querySelectorAll(".pk-side select,.pk-side input,.pk-seg button,[data-mb],#clear").forEach((x) => { x.disabled = on; }); }

  /* How many bits each second gets, and how large the picture is */
  function plan() {
    const m = one.m, all = m.size * 8 / m.dur, short = Math.min(m.w, m.h), pick = $("res").value, f = Math.min(fps, +$("fps").value || fps), sound = !!m.a && !$("mute").checked;
    const need = (side) => { const k = side / short; return m.w * m.h * k * k * Math.pow(Math.max(f, 10) / 30, 0.6) * 30; }; let bits, aud = 0, side = pick === "auto" || pick === "0" ? short : Math.min(short, +pick);
    if (mode.get() === "size") {
      const mb = +$("mb").value; if (!(mb >= 0.1)) return { err: "Write a size in MB." }; if (mb * 1048576 >= m.size) return { err: "The video is already smaller than that (" + PK.fmtSize(m.size) + ")." };
      const total = mb * 1048576 * 8 * 0.95 / m.dur; if (sound) aud = total > 1200000 ? 128000 : total > 400000 ? 96000 : total > 160000 ? 64000 : 32000; bits = total - aud - 4000;
      if (bits < 40000) return { err: "That is too small for a video of " + MK.time(m.dur, 0) + ". Choose at least " + Math.ceil((44000 + aud) * m.dur / 8 / 1048576 / 0.95 * 10) / 10 + " MB, or trim the video first." };
      if (pick === "auto") for (const s of STEPS) { if (s >= side) continue; if (bits / need(side) >= 0.03) break; side = s; }
    } else {
      const q = +$("level").value; if (sound) aud = q > 0.5 ? 128000 : 96000; if (pick === "auto") side = Math.min(short, q > 0.5 ? 1440 : q > 0.3 ? 1080 : 720);
      bits = Math.max(60000, Math.min(all * q - aud, need(side) * (q > 0.5 ? 0.16 : q > 0.3 ? 0.09 : 0.055)));
    }
    const k = side / short, even = (v) => Math.max(2, Math.round(v * k / 2) * 2); return { bits, aud, sound, w: even(m.w), h: even(m.h), fps: f < fps - 0.5 ? f : 0, size: (bits + aud) * m.dur / 8 };
  }
  function changed(keep) {
    if (!one.m) return; if (keep !== true) res.clear(); const s = mode.get() === "size"; $("levelbox").hidden = s; $("sizebox").hidden = !s; const p = plan(); $("run").disabled = !!p.err;
    $("guess").textContent = p.err || "New video: about " + PK.fmtSize(p.size) + ", " + p.w + " × " + p.h + ". Now: " + PK.fmtSize(one.m.size) + ".";
  }

  async function run(job) {
    const m = one.m, L = await MK.lib(), p = plan(); if (p.err) throw new Error(p.err); $("med").pause(); PK.msg($("msg"), ""); res.clear();
    let bits = p.bits, r = null, w = p.w, h = p.h; const limit = mode.get() === "size" ? +$("mb").value * 1048576 : 0;
    const codec = await L.getFirstEncodableVideoCodec(["avc", "vp9", "av1", "hevc"], { width: p.w, height: p.h, quality: new L.Quality({ bitrate: Math.round(bits) }) }); if (!codec) throw new Error("Your browser cannot write videos. Try the newest Chrome or Edge on a computer.");
    for (let i = 0; i < 4; i++) { // some encoders use more than they were given, so a size limit is checked and tried again
      const video = { codec, width: w, height: h, fit: "fill", forceTranscode: true, quality: new L.Quality({ bitrate: Math.round(bits), bitrateMode: "variable" }), keyFrameInterval: 4 }; if (p.fps) video.frameRate = p.fps;
      if (i) PK.msg($("msg"), "The file was a little too large, so it is made once more."); r = await MK.convert(m, "mp4", { video, audio: p.sound ? { codec: "aac", quality: new L.Quality({ bitrate: p.aud }), numberOfChannels: Math.min(m.ch, p.aud < 64000 ? 1 : 2), forceTranscode: true } : { discard: true } }, job);
      if (!limit || r.blob.size <= limit) break; const over = limit / r.blob.size; bits = Math.max(30000, bits * over * 0.93);
      if (i && $("res").value === "auto") { const k = Math.min(0.85, Math.sqrt(over) * 0.95), even = (v) => Math.max(2, Math.round(v * k / 2) * 2); w = even(w); h = even(h); } // asking for fewer bits was not enough, so the picture gets smaller
    }
    const n = r.blob.size, less = Math.round((1 - n / m.size) * 100); PK.msg($("msg"), n >= m.size ? "The new file is not smaller, because this video was already compressed well. Choose a lower quality or a smaller picture." : limit && n > limit ? "This is as small as it gets with these settings. Choose a smaller picture or trim the video." : "", "err");
    res.show(r.blob, m.name + "-small.mp4", "video", PK.fmtSize(m.size) + " → " + PK.fmtSize(n) + (less > 0 ? ", " + less + "% smaller" : "") + ". " + w + " × " + h + "." + (r.soundLost ? " The sound (" + r.soundLost + ") could not be kept." : ""));
  }
})();
