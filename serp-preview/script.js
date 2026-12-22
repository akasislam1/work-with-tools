"use strict";
(function () {
  const { $, el } = PK, view = PK.seg($("view"), draw), pen = document.createElement("canvas").getContext("2d"), FONT = 'Arial,"Noto Sans Bengali","Nirmala UI",Vrinda,sans-serif';
  const LIMIT = { d: { t: 600, d: 920 }, m: { t: 640, d: 680 } }; // pixels, the usual widths in December 2026. On a phone the title has two lines.
  const wide = (s, px) => { pen.font = px + "px " + FONT; return pen.measureText(s).width; };
  const flat = (s) => s.replace(/\s+/g, " ").trim();
  const parts = window.Intl && Intl.Segmenter ? (s) => Array.from(new Intl.Segmenter("bn", { granularity: "grapheme" }).segment(s), (x) => x.segment) : (s) => Array.from(s);

  /* Cuts between words, as Google does */
  function cut(s, px, max) {
    if (wide(s, px) <= max) return s; const w = s.split(" "); let t = ""; for (const x of w) { const n = t ? t + " " + x : x; if (wide(n + " ...", px) > max) break; t = n; }
    if (!t) for (const c of parts(s)) { if (wide(t + c + "...", px) > max) break; t += c; } return t.replace(/[\s,;:|–-]+$/, "") + " ...";
  }
  function bar(box, w, max, n) { const b = $(box); b.classList.toggle("over", w > max); b.querySelector("i").style.width = Math.min(100, w / max * 100) + "%"; b.querySelector(".pk-val").textContent = Math.round(w) + " of " + max + " px, " + n + (n === 1 ? " letter" : " letters"); }
  const words = () => TK.words($("key").value).map((w) => TK.bare(w).normalize("NFC").toLowerCase()).filter(Boolean);
  function bold(host, text, keys) { host.textContent = ""; text.split(/(\s+)/).forEach((w) => { const k = TK.bare(w).normalize("NFC").toLowerCase(); host.append(k && keys.includes(k) ? el("b", { textContent: w }) : w); }); }

  function draw() {
    const v = view.get(), lim = LIMIT[v], t = flat($("title").value), d = flat($("desc").value), keys = words(), day = $("date").checked ? new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) + " — " : "";
    let u = null; try { const s = $("url").value.trim(); u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + (s || "example.com")); } catch (e) { u = new URL("https://example.com"); }
    const host = u.hostname.replace(/^www\./, ""), read = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } }, path = u.pathname.split("/").filter(Boolean).map(read), name = $("site").value.trim() || host;
    $("g").classList.toggle("m", v === "m"); $("gi").textContent = parts(name)[0].toUpperCase(); $("gn").textContent = name; $("gu").textContent = u.protocol + "//" + u.host + path.map((p) => " › " + p).join("");
    const tw = wide(t, 20), dw = wide(day + d, 14); bar("tBox", tw, lim.t, parts(t).length); bar("dBox", dw, lim.d, parts(d).length);
    $("gt").textContent = t ? cut(t, 20, lim.t) : "Your page title"; bold($("gd"), day + (d ? cut(day + d, 14, lim.d).slice(day.length) : "Your description shows here. If you leave it empty, Google takes some text from the page."), keys);
    const tips = [], has = (s) => { const a = TK.words(s).map((w) => TK.bare(w).normalize("NFC").toLowerCase()); return keys.every((k) => a.includes(k)); };
    if (t && tw > lim.t) tips.push("The title is too long and is cut off."); else if (t && tw < 200) tips.push("The title is short. There is room to say more."); if (d && dw > lim.d) tips.push("The description is cut off" + (v === "m" ? " on phones." : ".")); else if (d && dw < 400) tips.push("The description is short. There is room to say more.");
    if (t && d && t.toLowerCase() === d.toLowerCase()) tips.push("The title and the description are the same."); if (t && keys.length && !has(t)) tips.push("Not all search words are in the title."); if (d && keys.length && !has(d)) tips.push("Not all search words are in the description."); if (t && t.length > 8 && t === t.toUpperCase() && t !== t.toLowerCase()) tips.push("The title is all in capitals. Google may change it.");
    if (t && d && !tips.length) tips.push("The title and the description both fit."); $("tips").textContent = ""; tips.forEach((x) => $("tips").append(el("li", { textContent: x })));
  }
  function code() {
    const s = $("code").value; if (!s.trim()) return; const p = new DOMParser().parseFromString(s, "text/html"), meta = (q) => { const m = p.querySelector(q); return m ? m.getAttribute("content") || m.getAttribute("href") || "" : ""; }, title = p.querySelector("head title") ? p.title : "", desc = meta('meta[name="description" i]');
    if (!title && !desc) return PK.msg($("msg"), "There is no title or description in this code. Copy the whole page code.", "err");
    $("title").value = title; $("desc").value = desc; const u = meta('link[rel="canonical" i]') || meta('meta[property="og:url"]'); if (u) $("url").value = u; const n = meta('meta[property="og:site_name"]'); if (n) $("site").value = n; $("code").value = ""; $("codeBox").hidden = true; PK.msg($("msg"), "Filled in from your page.", "ok"); draw();
  }
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  $("fill").onclick = () => { const b = $("codeBox"); b.hidden = !b.hidden; PK.msg($("msg"), ""); if (!b.hidden) $("code").focus(); };
  $("tags").onclick = async () => { const b = $("tags"), t = flat($("title").value), d = flat($("desc").value), ok = (t || d) && await TK.copy([t && "<title>" + esc(t) + "</title>", d && '<meta name="description" content="' + esc(d) + '">'].filter(Boolean).join("\n")); b.textContent = ok ? "Copied" : t || d ? "Could not copy" : "Nothing to copy"; setTimeout(() => { b.textContent = "Copy HTML tags"; }, 1600); };
  $("code").addEventListener("input", PK.debounce(code, 150)); ["title", "desc", "url", "site", "key"].forEach((i) => $(i).addEventListener("input", draw)); $("date").addEventListener("change", draw); draw();
})();
