"use strict";
(function () {
  const { $ } = PK, res = MK.result($("result")), HINT = { fast: "Full quality in seconds. It may start a little early.", exact: "Starts at the exact picture. Takes longer, because the video is made again." };
  const mode = PK.seg($("mode"), changed), rng = MK.range($("pick"), { change(k, t) { play.seek(t); changed(); }, seek: (t) => play.seek(t) }), play = MK.player($("med"), rng, $("play"));
  $("mute").addEventListener("change", changed);
  function changed() { res.clear(); $("hint").textContent = HINT[mode.get()]; if (one.m) $("mute").parentNode.hidden = !one.m.a; }
  const task = MK.task($("run"), run, { start: () => lock(true), end: () => lock(false), fail: (t) => PK.msg($("msg"), t, "err") });
  const one = MK.single({ need: "video", busy: task.busy, clear() { task.stop(); res.clear(); }, show(m, gone) { $("about").textContent = MK.about(m); rng.set(m.dur); $("mute").checked = false; changed(); MK.strip(m, rng.canvas, gone); } });
  function lock(on) { rng.lock(on); $("work").querySelectorAll(".pk-seg button,#mute,#clear").forEach((x) => { x.disabled = on; }); }

  async function run(job) {
    const m = one.m, [a, b] = rng.get(), exact = mode.get() === "exact", kind = MK.kindOf(m); $("med").pause(); PK.msg($("msg"), ""); res.clear();
    const o = { trim: { start: a, end: b }, audio: { discard: $("mute").checked } }; if (rng.all() && !$("mute").checked) throw new Error("Move a handle first. The whole video is selected.");
    if (exact) { const L = await MK.lib(); Object.assign(o, { copy: false, video: { quality: new L.Quality({ bitrate: await MK.goodRate(m) }) } }); if (m.a) o.audio.quality = new L.Quality({ bitrate: 192000 }); } else o.copy = { shiftTolerance: Infinity }; // WebM and MKV can only be copied from an earlier picture on
    const r = await MK.convert(m, kind, o, job);
    res.show(r.blob, m.name + "-trimmed." + MK.EXT[kind], "video", PK.fmtSize(r.blob.size) + ", " + (exact ? "" : "about ") + MK.time(b - a) + " long." + (r.soundLost ? " The sound (" + r.soundLost + ") could not be kept." : ""));
  }
  changed();
})();
