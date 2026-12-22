"use strict";
(function () {
  const { $ } = PK, res = MK.result($("result")); let peaks = null;
  const mode = PK.seg($("mode"), changed), cutting = () => mode.get() === "cut", rng = MK.range($("pick"), { change(k, t) { play.seek(t); changed(); }, seek: (t) => play.seek(t) }), play = MK.player($("med"), rng, $("play"), { skip: cutting });
  ["fin", "fout", "vol", "loud", "format", "kbps"].forEach((i) => $(i).addEventListener("input", changed));
  const task = MK.task($("run"), run, { start: () => lock(true), end: () => { lock(false); changed(true); }, fail: (t) => PK.msg($("msg"), t, "err") });
  const one = MK.single({
    need: "audio", busy: task.busy, clear() { task.stop(); res.clear(); peaks = null; },
    async show(m, gone) {
      $("about").textContent = MK.about(m); rng.set(m.dur); $("loud").checked = false; changed();
      try { const p = await MK.peaks(m, 3000, (x) => { if (!gone()) MK.wave(rng.canvas, x); }, gone); if (p) { peaks = p; changed(true); } } catch (e) { console.warn(e); }
    }
  });
  function lock(on) { rng.lock(on); $("work").querySelectorAll(".pk-side select,.pk-side input,.pk-seg button,#clear").forEach((x) => { x.disabled = on; }); if (!on) $("vol").disabled = $("loud").checked; }

  function ranges() { const [a, b] = rng.get(), d = one.m.dur; return cutting() ? [[0, a], [b, d]].filter((r) => r[1] - r[0] > 0.005) : [[a, b]]; }
  const length = () => ranges().reduce((t, r) => t + r[1] - r[0], 0);
  function changed(keep) {
    if (keep !== true) res.clear(); rng.cut(cutting()); $("volv").textContent = $("loud").checked ? "Automatic" : $("vol").value + "%"; const f = $("format").value; $("qbox").hidden = f === "wav" || f === "flac"; if (!one.m) return;
    if (!task.busy()) { $("loud").disabled = !peaks; $("vol").disabled = $("loud").checked; $("run").disabled = !ranges().length; } const n = length();
    $("hint").textContent = !ranges().length ? "Everything is selected. Move a handle, so that something is left." : "New length: " + MK.time(n) + "." + (f === "m4r" && n > 30.05 ? " An iPhone ringtone should be 30 seconds or shorter." : "");
  }
  function loudest() { // of the parts that are kept
    let top = 0; const k = peaks.length / one.m.dur; ranges().forEach(([a, b]) => { for (let i = Math.floor(a * k); i < Math.min(peaks.length, Math.ceil(b * k)); i++) top = Math.max(top, peaks[i]); }); return top;
  }

  async function run(job) {
    const m = one.m, f = $("format").value, fin = +$("fin").value, fout = +$("fout").value, top = $("loud").checked && peaks ? loudest() : 0, vol = $("loud").checked ? (top > 0.0001 ? Math.min(50, 0.97 / top) : 1) : $("vol").value / 100;
    $("med").pause(); PK.msg($("msg"), ""); res.clear();
    const gain = fin || fout || vol !== 1 ? (t, total) => vol * (fin ? Math.min(1, t / Math.min(fin, total / 2)) : 1) * (fout ? Math.max(0, Math.min(1, (total - t) / Math.min(fout, total / 2))) : 1) : null;
    const blob = await MK.audio(m, { format: f === "m4r" ? "m4a" : f, kbps: +$("kbps").value, ranges: ranges(), gain }, job);
    res.show(blob, m.name + "-cut." + f, "audio", MK.time(length()) + " long, " + PK.fmtSize(blob.size) + ".");
  }
  changed();
})();
