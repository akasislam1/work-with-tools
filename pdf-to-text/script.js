"use strict";
(function () {
  const { $ } = PK, S = { items: [], cur: null, busy: false };
  const mode = PK.seg($("mode"), refresh);

  /* ---------- reading ---------- */
  const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1] || 0; };
  /* Text pieces -> lines. Pieces come in the order they were written, so columns stay apart. */
  function toLines(items, layout) {
    let list = items.filter((i) => i.s.trim()); if (layout) list = list.slice().sort((a, b) => b.y - a.y || a.x - b.x); const lines = []; let l = null;
    list.forEach((i) => {
      const same = l && Math.abs(l.y - i.y) < Math.max(2, Math.min(l.h, i.h) * 0.5) && (layout || i.x > l.x1 - i.h * 1.5);
      if (!same) { l = { y: i.y, h: i.h, x: i.x, x1: i.x, it: [] }; lines.push(l); } l.it.push(i); l.h = Math.max(l.h, i.h); l.x = Math.min(l.x, i.x); l.x1 = Math.max(l.x1, i.x + i.w);
    });
    if (layout) lines.forEach((q) => q.it.sort((a, b) => a.x - b.x)); return lines;
  }
  function plain(l) { let s = "", e = null; l.it.forEach((i) => { if (e !== null && i.x - e > i.h * 0.17 && !/\s$/.test(s) && !/^\s/.test(i.s)) s += i.x - e > i.h * 3 ? "   " : " "; s += i.s; e = i.x + i.w; }); return s.replace(/\s+$/, ""); }
  function flow(items, join) {
    const ls = toLines(items, false); if (!ls.length) return ""; const h = med(ls.map((l) => l.h)), gaps = ls.slice(1).map((l, i) => ls[i].y - l.y).filter((g) => g > 0 && g < h * 4), gap = med(gaps) || h * 1.2, wide = Math.max(...ls.map((l) => l.x1)) - Math.min(...ls.map((l) => l.x)), right = (p) => Math.max(...ls.filter((l) => Math.abs(l.x - p.x) < h * 2.5).map((l) => l.x1)); let out = "";
    ls.forEach((l, i) => {
      const t = plain(l), p = ls[i - 1]; if (!p) { out = t; return; } const d = p.y - l.y, prev = plain(p), apart = d > gap * 1.35 || d < -h || Math.abs(p.h - l.h) > h * 0.25;
      const wrapped = join && !apart && right(p) - p.x > Math.max(h * 10, wide * 0.3) && p.x1 - p.x > (right(p) - p.x) * 0.72 && !/^\s*([•▪◦‣–\-*]|\(?[\d০-৯]{1,3}[.)]|[a-z][.)])\s/.test(t) && p.it.length && l.x - p.x < h * 1.5; // the line before is nearly full, so this one goes on
      if (wrapped) out = /[a-z]-$/.test(prev) && /^[a-z]/.test(t) ? out.slice(0, -1) + t : out + " " + t; else out += (apart ? "\n\n" : "\n") + t;
    });
    return out;
  }
  function layout(items) { // one character of space for each average letter width
    const ls = toLines(items, true); if (!ls.length) return ""; const cw = med([].concat(...ls.map((l) => l.it.filter((i) => i.s.length > 2 && i.w).map((i) => i.w / i.s.length)))) || 5, x0 = Math.min(...ls.map((l) => l.x)), gap = med(ls.slice(1).map((l, i) => ls[i].y - l.y).filter((g) => g > 0)) || 12;
    return ls.map((l, k) => { let s = "", e = null; l.it.forEach((i) => { const col = Math.round((i.x - x0) / cw); if (e === null || i.x - e > i.h * 0.17) s = s.padEnd(Math.max(col, s.length + (s ? 1 : 0))); s += i.s; e = i.x + i.w; }); return "\n".repeat(k ? PK.clamp(Math.round((ls[k - 1].y - l.y) / gap), 1, 3) : 0) + s.replace(/\s+$/, ""); }).join("");
  }
  async function read(it, tell) { it.pages = await PDFK.readText(new Uint8Array(await it.file.arrayBuffer()), tell, () => it.gone); }
  function text(it) {
    const want = PDFK.pages($("range").value, it.pages.length); if (!want) return null; const L = mode.get() === "layout", M = $("marks").checked;
    return want.map((n) => (M ? "--- Page " + n + " ---\n" : "") + (L ? layout(it.pages[n - 1]) : flow(it.pages[n - 1], $("join").checked))).join("\n\n").trim();
  }

  /* ---------- the page ---------- */
  const good = () => S.items.filter((i) => i.pages);
  function refresh() {
    const n = S.items.length, it = S.cur; $("work").hidden = !n; if (!n) return; $("joinBox").hidden = mode.get() === "layout"; $("text").classList.toggle("mono", mode.get() === "layout"); $("list").hidden = n < 2 && !(it && it.err);
    S.items.forEach((i) => { i.li.classList.toggle("on", n > 1 && i === it); i.mt.className = "mt" + (i.err ? " err" : ""); i.mt.textContent = i.err || (i.pages && !i.now ? i.pages.length + (i.pages.length === 1 ? " page" : " pages") : i.now || "Waiting…"); });
    const t = it && it.pages && !it.now ? text(it) : ""; $("text").value = t || ""; const g = good().filter((i) => !i.now).length; $("run").textContent = g > 1 ? "Download " + g + " TXT files (ZIP)" : "Download TXT"; $("run").disabled = S.busy || !g || t === null; $("copy").disabled = !t;
    $("cap").textContent = t === null ? "Type pages like 1-3, 5. This PDF has " + it.pages.length + "." : it && it.now ? "Reading… " + it.now : it && it.err ? it.err : t ? t.split(/\s+/).filter(Boolean).length.toLocaleString("en") + " words · " + t.length.toLocaleString("en") + " letters and signs" : it && it.pages ? "No text was found. The pages are probably pictures. Use Image to Text for a scan." : "";
  }
  async function add(files) {
    PK.msg($("msg")); const ok = files.filter(PDFK.isPdf); if (ok.length < files.length) PK.msg($("msg"), "Only PDF files can be used here.", "err");
    ok.forEach((file) => {
      const it = { file, now: "Waiting…", mt: PK.el("div") }; it.li = PK.el("li", { className: "pk-item" }, PK.el("div", { className: "tx" }, PK.el("div", { className: "nm", textContent: file.name, title: file.name }), it.mt), PK.el("button", { type: "button", className: "pk-btn sm", textContent: "Show", ariaLabel: "Show the text of " + file.name, onclick: () => { S.cur = it; refresh(); } }),
        PK.el("button", { type: "button", className: "pk-x", textContent: "×", ariaLabel: "Remove " + file.name, onclick: () => { it.gone = true; S.items = S.items.filter((q) => q !== it); it.li.remove(); if (S.cur === it) S.cur = S.items[0] || null; refresh(); } }));
      $("list").append(it.li); S.items.push(it); if (!S.cur || ok.length === 1) S.cur = it;
    });
    refresh(); if (S.busy) return; S.busy = true;
    for (let it; (it = S.items.find((i) => i.now === "Waiting…"));) { it.now = "Reading…"; refresh(); try { await read(it, (t) => { it.now = t; if (S.cur === it) refresh(); }); } catch (e) { it.err = e.message; it.pages = null; } it.now = ""; refresh(); }
    S.busy = false; refresh();
  }
  $("copy").addEventListener("click", async () => {
    const t = $("text"); try { await navigator.clipboard.writeText(t.value); } catch (e) { t.focus(); t.select(); if (!document.execCommand("copy")) return PK.msg($("msg"), "The text could not be copied. Select it and copy it by hand.", "err"); }
    $("copy").textContent = "Copied"; setTimeout(() => { $("copy").textContent = "Copy text"; }, 1500);
  });
  $("run").addEventListener("click", async () => {
    const g = good(), one = g.length === 1 || !S.cur || !S.cur.pages, B = (t) => new Blob(["\ufeff" + t.replace(/\r?\n/g, "\r\n")], { type: "text/plain" }); PK.msg($("msg")); // the mark at the start tells Notepad that this is Unicode
    try { if (g.length === 1 && one) PK.download(B($("text").value), PK.baseName(g[0].file.name) + ".txt"); else await PK.zip(g.map((i) => ({ name: PK.baseName(i.file.name) + ".txt", blob: B(i === S.cur ? $("text").value : text(i) || "") })), "text-files.zip"); } catch (e) { PK.msg($("msg"), e.message, "err"); }
  });
  ["join", "marks", "range"].forEach((i) => $(i).addEventListener("input", refresh));
  $("clear").addEventListener("click", () => { S.items.forEach((i) => { i.gone = true; }); S.items = []; S.cur = null; $("list").replaceChildren(); $("range").value = ""; PK.msg($("msg")); refresh(); });
  PK.picker({ zone: $("drop"), input: $("file"), paste: false, onFiles: add });
})();
