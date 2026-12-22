"use strict";
(function () {
  const { $ } = PK; let list = null;
  const format = PK.seg($("format"), changed);
  function changed() { $("qbox").hidden = format.get() === "wav"; if (list) list.reset(); }
  ["kbps", "ch", "from", "to"].forEach((i) => $(i).addEventListener("change", changed));

  function part() { // start and end only make sense for one video
    if (list.items.length !== 1) return null; const d = list.items[0].m.dur, f = $("from").value.trim(), t = $("to").value.trim(); if (!f && !t) return null;
    const a = f ? MK.parse(f) : 0, b = t ? Math.min(d, MK.parse(t)) : d;
    if (!(a >= 0) || !(b >= 0)) throw new Error("Write the time as minutes and seconds, such as 1:30."); if (a >= d) throw new Error("The start is after the end of the video, which is " + MK.time(d, 0) + " long."); if (b <= a) throw new Error("The end must come after the start.");
    return [[a, b]];
  }
  list = MK.batch({
    zip: "video-sound.zip",
    settings: () => ({ format: format.get(), kbps: +$("kbps").value, channels: +$("ch").value, ranges: part() }),
    paint(items) { $("part").hidden = items.length !== 1; }
  });
  changed();
})();
