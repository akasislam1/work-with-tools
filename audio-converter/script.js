"use strict";
(function () {
  const { $ } = PK, ABOUT = { mp3: "Plays on every phone, computer and car.", m4a: "Good sound in a small file. Plays on almost everything.", wav: "No loss, but very large. Good for editing.", ogg: "Opus sound: very small, for websites, games and apps.", flac: "No loss, and smaller than WAV." };
  let list = null;
  const format = PK.seg($("format"), changed);
  function changed() {
    const f = format.get(); $("qbox").hidden = f === "wav" || f === "flac"; $("about").textContent = ABOUT[f]; $("rate").parentNode.hidden = f === "ogg"; // Opus always uses 48,000 Hz
    if (list) list.reset();
  }
  ["kbps", "ch", "rate"].forEach((i) => $(i).addEventListener("change", changed));
  list = MK.batch({ zip: "converted-audio.zip", settings: () => ({ format: format.get(), kbps: +$("kbps").value, channels: +$("ch").value, rate: format.get() === "ogg" ? 0 : +$("rate").value }) });
  changed();
})();
