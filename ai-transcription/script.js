"use strict";
(function () {
  const { $ } = PK, out = $("out"); let state = {}, segs = [], edited = false, was = "";
  AI.init(); AI.langs($("lang"), "Find the language", "");
  const stat = (t, p) => { $("stat").textContent = (t || "") + (p > 0 ? " (" + Math.round(p * 100) + "%)" : ""); }, word = (t) => { $("go").textContent = t; };
  /* A new paragraph starts after a pause or when one gets long */
  function text() {
    const long = segs.length && segs[segs.length - 1].e >= 3600, time = (s) => { const t = SUB.stamp(s, "."); return long ? t.slice(0, 8) : t.slice(3, 8); }; if ($("times").checked) return segs.map((x) => "[" + time(x.s) + "] " + x.t).join("\n");
    const P = []; let cur = ""; segs.forEach((x, i) => { const gap = i ? x.s - segs[i - 1].e : 0; if (cur && (gap > 2 || (cur.length > 500 && /[.!?।]["'”’)]*$/.test(cur)) || cur.length > 1200)) { P.push(cur); cur = ""; } cur += (cur ? " " : "") + x.t; }); if (cur) P.push(cur); return P.join("\n\n");
  }
  const count = () => { const n = TK.words(out.value).length; $("count").textContent = n ? TK.num(n) + " words" : ""; $("copy").disabled = $("txt").disabled = !n; $("srt").disabled = !segs.length; };
  const show = () => { out.value = text(); edited = false; count(); };
  function reset() { state = {}; segs = []; show(); stat(""); word("Turn into text"); }
  const M = MK.single({ need: "audio", busy: () => job.busy(), clear: reset, show(m) { reset(); $("about").textContent = m.file.name + " · " + MK.about(m); } });
  $("lang").onchange = () => { if (!job.busy() && state.done) { state = {}; word("Turn into text"); } };
  const job = AI.task($("go"), async (j) => {
    const now = AI.company() + "|" + $("lang").value; if (was !== now || (state.cuts && state.done.length === state.cuts.length)) state = {}; was = now;
    try { segs = await AI.listen(M.m, { lang: $("lang").value }, state, j, stat, (s) => { segs = s; show(); }); }
    catch (e) { if (!j.stopped) stat(state.done && state.done.length ? "The finished parts are kept. Press Continue to go on." : ""); throw e; }
    if (!segs.length) throw AI.fail("empty", "The AI heard no speech in this file."); show(); stat("Done. Read it once, AI can mishear names and numbers.");
  }, { can: () => !edited || !segs.length || confirm("Your changes in the text will be replaced. Go on?"), end() { const part = state.done && state.done.length && state.done.length < state.cuts.length; word(part ? "Continue" : "Turn into text"); if (/…/.test($("stat").textContent)) stat(part ? "The finished parts are kept." : ""); } });
  $("times").onchange = () => { if (!segs.length) return; if (edited && !confirm("Your changes in the text will be replaced. Go on?")) { $("times").checked = !$("times").checked; return; } show(); };
  out.addEventListener("input", () => { edited = true; count(); }); count();
  const name = () => M.m ? M.m.name : "text"; $("copy").onclick = async () => { const b = $("copy"); b.textContent = await TK.copy(out.value) ? "Copied" : "Could not copy"; setTimeout(() => { b.textContent = "Copy"; }, 1500); };
  $("txt").onclick = () => TK.save(out.value, name() + ".txt"); $("srt").onclick = () => TK.save(SUB.srt(SUB.split(segs).map((x) => ({ s: x.s, e: x.e, t: SUB.wrap(x.t) }))), name() + ".srt");
})();
