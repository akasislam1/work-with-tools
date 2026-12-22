/* Reading and writing subtitle files. Used by AI Transcription and AI Subtitle Generator. A line is {s: start, e: end (seconds), t: text}. */
window.SUB = (function () {
  "use strict";
  const two = (n) => String(n).padStart(2, "0");
  function stamp(t, dot) { const ms = Math.max(0, Math.round(t * 1000)); return two(Math.floor(ms / 3600000)) + ":" + two(Math.floor(ms / 60000) % 60) + ":" + two(Math.floor(ms / 1000) % 60) + dot + String(ms % 1000).padStart(3, "0"); }
  const secs = (v) => { const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/.exec(v.trim()); return m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + (m[4] ? +("0." + m[4]) : 0) : NaN; };
  function read(text) { // SRT and VTT. Colours and other marks inside the lines are left out.
    const out = []; text.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n").split(/\n[ \t]*\n+/).forEach((b) => {
      const L = b.split("\n"), i = L.findIndex((x) => x.includes("-->")); if (i < 0 || /^NOTE\b/.test(L[0])) return; const p = L[i].split("-->"), s = secs(p[0]), e = secs(p[1].trim().split(/\s+/)[0]), t = L.slice(i + 1).join("\n").replace(/<[^<>]*>|\{\\[^}]*\}/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim(); if (s >= 0 && e > s && t) out.push({ s, e, t });
    }); return out.sort((a, b) => a.s - b.s);
  }
  /* A long line is shown in two rows of about the same length */
  function wrap(t, max) {
    max = max || 42; if (t.includes("\n") || t.length <= max) return t; const mid = t.length / 2; let best = -1; for (let i = t.indexOf(" "); i >= 0; i = t.indexOf(" ", i + 1)) if (best < 0 || Math.abs(i - mid) < Math.abs(best - mid)) best = i; return best < 0 ? t : t.slice(0, best) + "\n" + t.slice(best + 1);
  }
  const srt = (L) => L.map((x, i) => (i + 1) + "\n" + stamp(x.s, ",") + " --> " + stamp(x.e, ",") + "\n" + x.t.replace(/\n{2,}/g, "\n") + "\n").join("\n");
  const vtt = (L) => "WEBVTT\n\n" + L.map((x) => stamp(x.s, ".") + " --> " + stamp(x.e, ".") + "\n" + x.t.replace(/\n{2,}/g, "\n").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") + "\n").join("\n");
  /* Splits what the AI heard into lines that can be read in time: at most two rows and 6 seconds */
  function split(L, max) {
    max = max || 84; return L.flatMap((x) => {
      const n = Math.max(Math.ceil(x.t.length / max), Math.ceil((x.e - x.s) / 7)), w = x.t.split(" "); if (n < 2 || w.length < n) return [x]; const aim = x.t.length / n, parts = []; let cur = "";
      w.forEach((k, i) => { const left = n - parts.length; cur += (cur ? " " : "") + k; if (left > 1 && (cur.length >= aim || (cur.length > aim * 0.65 && /[.!?,;:।]$/.test(k))) && w.length - i - 1 >= left - 1) { parts.push(cur); cur = ""; } }); if (cur) parts.push(cur);
      const all = parts.reduce((a, p) => a + p.length, 0); let at = x.s; return parts.map((p) => { const e = at + (x.e - x.s) * p.length / all, r = { s: at, e, t: p }; at = e; return r; });
    });
  }
  return { stamp, secs, read, wrap, srt, vtt, split };
})();
