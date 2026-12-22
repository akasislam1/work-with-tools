"use strict";
(function () {
  const { $, el } = PK, res = MK.result($("result")), LIMIT = 10000, synth = window.speechSynthesis;
  const V = [
    { id: "bn", name: "Bangla, woman", lang: "bn", path: "bn/bn_BD/google/medium/bn_BD-google-medium.onnx", bytes: 76782515, speaker: 15 }, { id: "bn", name: "Bangla, man 1", lang: "bn", path: "bn/bn_BD/google/medium/bn_BD-google-medium.onnx", bytes: 76782515, speaker: 1 }, { id: "bn", name: "Bangla, man 2", lang: "bn", path: "bn/bn_BD/google/medium/bn_BD-google-medium.onnx", bytes: 76782515, speaker: 4 },
    { id: "kristin", name: "English (US), woman", lang: "en", path: "en/en_US/kristin/medium/en_US-kristin-medium.onnx", bytes: 63531379 }, { id: "john", name: "English (US), man", lang: "en", path: "en/en_US/john/medium/en_US-john-medium.onnx", bytes: 63531379 }, { id: "cori", name: "English (UK), woman", lang: "en", path: "en/en_GB/cori/medium/en_GB-cori-medium.onnx", bytes: 63221984 }
  ];
  let worker = null, n = 0, live = null, chosen = false, chosenDev = false; const mode = PK.seg($("mode"), changed);
  V.forEach((v, i) => $("voice").append(new Option(v.name, i)));
  const isBn = (t) => (t.match(/[\u0980-\u09ff]/g) || []).length > (t.match(/[a-z]/gi) || []).length;

  function changed() {
    const t = $("text").value, len = Array.from(t).length, bn = isBn(t), file = mode.get() === "file"; if (t.trim() && !chosen) { const w = V.findIndex((v) => v.lang === (bn ? "bn" : "en")); if (V[+$("voice").value].lang !== V[w].lang) $("voice").value = w; }
    $("filebox").hidden = !file; $("devbox").hidden = file; $("run").hidden = !file; $("play").hidden = $("stop").hidden = file; $("info").textContent = TK.num(len) + (file ? " / " + TK.num(LIMIT) : "") + " characters" + (t.trim() ? ", about " + MK.time(TK.words(t).length / 140 * 60 / +$("speed").value, 0) + " of speech" : ""); $("info").style.color = file && len > LIMIT ? "#a32024" : "";
    $("speedv").textContent = $("speed").value + "×"; if (!file) devices(); if (!job.busy()) res.clear();
    const v = V[+$("voice").value]; $("lang").hidden = !file || !t.trim() || (v.lang === "bn") === bn; $("lang").textContent = bn ? "Your text is Bangla, but this voice only knows English. Choose a Bangla voice." : "Your text is English. An English voice will sound better.";
  }

  /* Things that are written in another way than they are spoken */
  function ready(t, lang) {
    t = t.normalize("NFC").replace(/\u09af\u09bc/g, "\u09df").replace(/\u09a1\u09bc/g, "\u09dc").replace(/\u09a2\u09bc/g, "\u09dd").replace(/https?:\/\/(\S+)/g, "$1").replace(/[*_#`~|<>\\^{}[\]]+/g, " ").replace(/[\p{Extended_Pictographic}\ufe0f\u200b]+/gu, " ").replace(/(\d),(?=\d{2,3}\b)/g, "$1").replace(/([০-৯]),(?=[০-৯]{2,3}(?![০-৯]))/g, "$1");
    if (lang === "bn") return t.replace(/৳\s*([\d০-৯.]+)/g, "$1 টাকা").replace(/([\d০-৯])\s*%/g, "$1 শতাংশ").replace(/ডা\./g, "ডাক্তার").replace(/মো\./g, "মোহাম্মদ").replace(/&/g, " এবং ");
    return t.replace(/\$\s*(\d+)\.(\d\d)\b/g, "$1 dollars and $2 cents").replace(/\$\s*(\d[\d.]*)/g, "$1 dollars").replace(/৳\s*(\d[\d.]*)/g, "$1 taka").replace(/\b(Mr|Mrs|Ms|Dr|Prof|St)\./g, "$1").replace(/&/g, " and ");
  }
  /* Short parts sound better and can be stopped sooner. pause: silence after the part, in seconds. */
  function split(t) {
    const out = []; t.split(/\n+/).forEach((para) => {
      TK.sentences(para).forEach((s) => {
        const end = /[?？]["'”’)\]]*$/.test(s) ? "?" : /!["'”’)\]]*$/.test(s) ? "!" : "."; let rest = s.replace(/[.!?…।॥。！？]+(["'”’)\]]*)$/, "$1").trim();
        while (rest.length > 240) { let k = Math.max(rest.lastIndexOf(", ", 220), rest.lastIndexOf("; ", 220), rest.lastIndexOf(": ", 220)); if (k < 60) k = rest.lastIndexOf(" ", 220); if (k < 20) k = 220; out.push({ text: rest.slice(0, k + 1).trim(), end: ",", pause: 0.08 }); rest = rest.slice(k + 1).trim(); } if (rest) out.push({ text: rest, end, pause: 0.28 });
      }); if (out.length) out[out.length - 1].pause = 0.6;
    }); return out;
  }

  const job = MK.task($("run"), make, { start: () => lock(true), end: () => { lock(false); $("load").hidden = true; }, fail: (t) => PK.msg($("msg"), t, "err") });
  function lock(on) { ["voice", "speed", "format", "text"].forEach((i) => { $(i).disabled = on; }); $("mode").querySelectorAll("button").forEach((b) => { b.disabled = on; }); }
  async function make(j) {
    const t = $("text").value, v = V[+$("voice").value]; res.clear(); PK.msg($("msg"), ""); if (!t.trim()) throw new Error("Write or paste some text first."); if (Array.from(t).length > LIMIT) throw new Error("The text is too long. Make it 10,000 characters or shorter, or do it in parts.");
    const parts = split(ready(t, v.lang)); if (!parts.length) throw new Error("There are no words to read in this text."); const id = ++n, waves = [], total = parts.reduce((a, p) => a + p.text.length, 0); let rate = 22050, done = 0; $("load").hidden = false; $("load").textContent = "Getting the voice ready…";
    if (!worker) worker = new Worker("worker.js?v=1");
    await new Promise((ok, no) => {
      const fail = (m) => { worker.terminate(); worker = null; no(new Error(m)); }; j.onStop = () => { if (worker) worker.postMessage({ type: "stop", id }); no(new Error("stopped")); };
      worker.onerror = (e) => { console.error(e); fail("The voice could not be started. Use the newest version of Chrome, Edge, Firefox or Safari."); };
      worker.onmessage = (e) => { const d = e.data; if (d.type === "load") { if (d.p < 1) $("load").textContent = "Downloading the voice: " + Math.round(d.p * 100) + "%. This happens only once."; else $("load").textContent = "Getting the voice ready…"; return; } if (d.id !== id) return; if (d.type === "part") { $("load").hidden = true; waves[d.i] = d.wave; rate = d.rate; done += parts[d.i].text.length; j.tick(done / total * 0.95); } else if (d.type === "done") ok(); else fail(/NET|fetch|import|network/i.test(d.text) ? "The voice could not be downloaded. Check your internet connection and try again." : /memory|alloc/i.test(d.text) ? "Your device does not have enough free memory for this voice." : "The voice could not read this text. Try a shorter part."); };
      worker.postMessage({ type: "say", id, voice: v, speed: +$("speed").value, parts });
    });
    const len = waves.reduce((a, w, i) => a + w.length + Math.round(parts[i].pause * rate), 0), buffer = new AudioBuffer({ length: len, numberOfChannels: 1, sampleRate: rate }), d = buffer.getChannelData(0); let at = 0, top = 0.01; waves.forEach((w, i) => { d.set(w, at); at += w.length + Math.round(parts[i].pause * rate); }); for (const x of d) if (Math.abs(x) > top) top = Math.abs(x); for (let i = 0; i < d.length; i++) d[i] *= 0.92 / top;
    const f = $("format").value, blob = await MK.audio({ buffer, dur: buffer.duration, rate, ch: 1, tags: {} }, { format: f, kbps: 96 }, { check: j.check, tick() {} }), name = Array.from(t.trim().split(/\s+/).slice(0, 5).join("-").replace(/[^\p{L}\p{N}\p{M}-]+/gu, "")).slice(0, 40).join("") || "speech";
    res.show(blob, name + "." + f, "audio", MK.time(buffer.duration, 0) + " long, " + PK.fmtSize(blob.size) + ".");
  }

  /* ---------- the voices that are already on this device: they can read aloud, but give no file ---------- */
  function devices() {
    if (!synth) { $("nodev").hidden = false; $("nodev").textContent = "This browser cannot read aloud. Choose Make a sound file."; $("play").disabled = true; return; } const all = synth.getVoices(), bn = isBn($("text").value), want = bn ? "bn" : (navigator.language || "en").slice(0, 2) === "bn" ? "en" : (navigator.language || "en").slice(0, 2), old = $("dev").value, rank = (v) => (v.lang.slice(0, 2).toLowerCase() === want ? 0 : v.lang.slice(0, 2).toLowerCase() === "en" ? 1 : 2);
    const list = all.slice().sort((a, b) => rank(a) - rank(b) || a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name)); $("dev").textContent = ""; list.forEach((v) => $("dev").append(new Option(v.name + " (" + v.lang + ")", v.voiceURI))); if (chosenDev && list.some((v) => v.voiceURI === old)) $("dev").value = old;
    $("nodev").hidden = !!all.length && !(bn && !all.some((v) => /^bn/i.test(v.lang))); $("nodev").textContent = !all.length ? "This browser has no voices of its own. Choose Make a sound file." : "This device has no Bangla voice of its own. Microsoft Edge has one, or choose Make a sound file."; $("play").disabled = !all.length;
  }
  function stop() { live = null; if (synth) synth.cancel(); $("now").hidden = true; $("play").textContent = "Read aloud"; $("stop").disabled = true; }
  function play() {
    if (live) { if (synth.paused) { synth.resume(); $("play").textContent = "Pause"; } else { synth.pause(); $("play").textContent = "Go on"; } return; }
    const t = $("text").value; if (!t.trim()) return PK.msg($("msg"), "Write or paste some text first.", "err"); PK.msg($("msg"), ""); const v = synth.getVoices().find((x) => x.voiceURI === $("dev").value), parts = split(t), me = live = {}; let i = 0; synth.cancel(); $("play").textContent = "Pause"; $("stop").disabled = false;
    const next = () => { // one sentence at a time, because some browsers stop in the middle of long texts
      if (live !== me) return; const p = parts[i++]; if (!p) return stop(); const s = me.keep = new SpeechSynthesisUtterance(p.text + p.end), said = p.text + p.end; if (v) { s.voice = v; s.lang = v.lang; } s.rate = +$("speed").value;
      s.onend = () => setTimeout(next, p.pause * 400); s.onerror = (e) => { if (live !== me || e.error === "interrupted" || e.error === "canceled") return; stop(); PK.msg($("msg"), "This voice does not work right now. Choose another one.", "err"); };
      const show = (a, b) => { $("now").hidden = false; $("now").textContent = ""; $("now").append(said.slice(0, a), el("mark", { textContent: said.slice(a, b) }), said.slice(b)); }; show(0, 0); s.onboundary = (e) => { if (e.name === "word" || !e.name) { const w = /^\S+/.exec(said.slice(e.charIndex)); show(e.charIndex, e.charIndex + (e.charLength || (w ? w[0].length : 0))); } }; synth.speak(s);
    }; next();
  }
  $("play").addEventListener("click", play); $("stop").addEventListener("click", stop); window.addEventListener("pagehide", () => synth && synth.cancel()); if (synth && synth.addEventListener) synth.addEventListener("voiceschanged", () => { if (mode.get() === "live") devices(); });
  $("text").addEventListener("input", () => { stop(); changed(); }); $("voice").addEventListener("change", () => { chosen = true; changed(); }); $("dev").addEventListener("change", () => { chosenDev = true; stop(); }); $("speed").addEventListener("input", () => { changed(); }); $("format").addEventListener("change", changed); TK.wire(); stop(); changed();
})();
