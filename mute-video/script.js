"use strict";
(function () {
  const { $ } = PK, res = MK.result($("result"));
  const mode = PK.seg($("mode"), changed), rng = MK.range($("pick"), { change(k, t) { play.seek(t); changed(); }, seek: (t) => play.seek(t) }), play = MK.player($("med"), rng, $("play"));
  function changed() { const p = mode.get() === "part"; res.clear(); $("pickbox").hidden = !p; $("hint").textContent = p ? "Move the handles over the part that should be silent." : "The new file has no sound at all."; }
  const task = MK.task($("run"), run, { start: () => lock(true), end: () => lock(false), fail: (t) => PK.msg($("msg"), t, "err") });
  const one = MK.single({
    need: "video", busy: task.busy, clear() { task.stop(); res.clear(); $("run").disabled = false; },
    show(m, gone) { $("about").textContent = MK.about(m); rng.set(m.dur, m.dur * 0.4, m.dur * 0.6); changed(); MK.strip(m, rng.canvas, gone); if (!m.a) { PK.msg($("msg"), "This video has no sound already."); $("run").disabled = true; } }
  });
  rng.cut(true);
  function lock(on) { rng.lock(on); $("work").querySelectorAll(".pk-seg button,#clear").forEach((x) => { x.disabled = on; }); }

  async function run(job) {
    const m = one.m, kind = MK.kindOf(m), [a, b] = rng.get(), L = await MK.lib(); $("med").pause(); PK.msg($("msg"), ""); res.clear(); let o = { audio: { discard: true } };
    if (mode.get() === "part") {
      if (!(await m.a.canDecode())) throw new Error("Your browser cannot read the sound of this video (" + MK.nice(m.acodec) + "), so only the whole sound can be removed.");
      o = { audio: { forceTranscode: true, quality: new L.Quality({ bitrate: 192000 }), process(s) {
        if (s.timestamp >= b || s.timestamp + s.duration <= a) return s; const t = s.timestamp, u = s.toAudioBuffer(), r = u.sampleRate, from = Math.max(0, Math.round((a - t) * r)), to = Math.min(u.length, Math.round((b - t) * r));
        for (let c = 0; c < u.numberOfChannels; c++) u.getChannelData(c).fill(0, from, Math.max(from, to)); return L.AudioSample.fromAudioBuffer(u, t);
      } } };
    }
    const r = await MK.convert(m, kind, o, job); if (r.soundLost && mode.get() === "part") throw new Error("Your browser cannot write the sound for this kind of video.");
    res.show(r.blob, m.name + "-muted." + MK.EXT[kind], "video", PK.fmtSize(r.blob.size) + ". " + (mode.get() === "part" ? "Silent from " + MK.time(a) + " to " + MK.time(b) + "." : "The sound is removed."));
  }
  changed();
})();
