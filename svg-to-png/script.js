"use strict";
(function () {
  const { $, EXT } = PK, MAX = 8000;
  const S = { items: [], cur: null, busy: false, n: 0 };
  const how = PK.seg($("how"), refresh), fmt = PK.seg($("fmt"), refresh);
  const mode = PK.seg($("mode"), (v) => { $("drop").hidden = v === "code"; $("paste").hidden = v !== "code"; if (v === "code") $("code").focus(); });

  function size(it) {
    const m = how.get(), v = it.svg; let k;
    if (m === "w" || m === "h") { const p = Math.floor(+$("px").value); if (!(p > 0)) return { err: "Type a size in pixels." }; k = p / (m === "w" ? v.w : v.h); } else k = +m;
    const w = Math.max(1, Math.round(v.w * k)), h = Math.max(1, Math.round(v.h * k));
    return w > MAX || h > MAX ? { err: w + " × " + h + " is too large. Stay under 8000 px per side." } : { w, h };
  }
  async function make(it, w, h) {
    const p = await it.svg.draw(w, h), bg = $("bgOn").checked ? $("bg").value : fmt.get() === "image/jpeg" ? "#ffffff" : ""; if (!bg) return p;
    const c = PK.canvas(w, h), x = c.getContext("2d"); x.fillStyle = bg; x.fillRect(0, 0, w, h); x.drawImage(p, 0, 0); p.width = p.height = 0; return c;
  }
  let run = 0;
  const preview = PK.debounce(async () => {
    const it = S.cur, me = ++run; if (!it) return; const s = size(it);
    if (s.err) { $("cap").textContent = s.err; return; }
    try {
      const k = Math.min(1, 1000 / Math.max(s.w, s.h)), c = await make(it, Math.max(1, s.w * k), Math.max(1, s.h * k)); if (me !== run) return;
      const v = $("view"); v.width = c.width; v.height = c.height; v.getContext("2d").drawImage(c, 0, 0);
      $("cap").replaceChildren(PK.el("b", { textContent: s.w + " × " + s.h + " px" }), " · " + EXT[fmt.get()].toUpperCase());
    } catch (e) { if (me === run) $("cap").textContent = e.message; }
  }, 120);
  function refresh() {
    const n = S.items.length, m = how.get(), px = m === "w" || m === "h"; $("work").hidden = !n; if (!n) return;
    $("pxBox").hidden = !px; $("pxLbl").textContent = m === "h" ? "Height (px)" : "Width (px)"; $("bg").hidden = !$("bgOn").checked;
    const ok = S.items.filter((i) => !size(i).err).length, e = EXT[fmt.get()].toUpperCase(); $("run").disabled = S.busy || !ok; $("run").textContent = n > 1 ? "Download " + ok + " pictures (ZIP)" : "Download " + e;
    S.items.forEach((i) => { const s = size(i); i.li.classList.toggle("on", n > 1 && i === S.cur); i.mt.className = "mt" + (s.err ? " err" : ""); i.mt.textContent = s.err || s.w + " × " + s.h + " px"; });
    preview();
  }
  async function put(name, text) {
    const svg = PK.openSvg(text), k = 108 / Math.max(svg.w, svg.h), t = await svg.draw(Math.max(1, svg.w * k), Math.max(1, svg.h * k)); // also shows whether the browser can draw it
    const it = { name, svg, mt: PK.el("div") }, th = PK.el("button", { type: "button", className: "th", ariaLabel: "Preview " + name, onclick: () => { S.cur = it; refresh(); } }); th.style.background = "#eef3ff url(" + t.toDataURL() + ") center/contain no-repeat";
    it.li = PK.el("li", { className: "pk-item" }, th, PK.el("div", { className: "tx" }, PK.el("div", { className: "nm", textContent: name, title: name }), it.mt),
      PK.el("button", { type: "button", className: "pk-x", textContent: "×", ariaLabel: "Remove " + name, onclick: () => { if (S.busy) return; S.items = S.items.filter((x) => x !== it); it.li.remove(); if (S.cur === it) S.cur = S.items[0] || null; refresh(); } }));
    $("list").append(it.li); S.items.push(it); return it;
  }
  async function add(files) {
    if (S.busy) return; PK.msg($("msg")); const bad = [];
    for (const f of files) {
      if (f.type !== "image/svg+xml" && !/\.svg$/i.test(f.name)) { bad.push(f.name + " is not an SVG file."); continue; }
      try { const it = await put(f.name, await f.text()); if (!S.cur) S.cur = it; } catch (e) { bad.push(f.name + ": " + e.message); }
    }
    refresh(); if (bad.length) PK.msg($("msg"), bad.slice(0, 3).join(" ") + (bad.length > 3 ? " And " + (bad.length - 3) + " more." : ""), "err");
  }
  $("useCode").addEventListener("click", async () => {
    PK.msg($("msg")); let t = $("code").value.trim(); if (!t) return PK.msg($("msg"), "Paste the SVG code first.", "err");
    const a = t.search(/<svg[\s>]/i), z = t.toLowerCase().lastIndexOf("</svg>"); if (a >= 0) t = t.slice(a, z > a ? z + 6 : undefined);
    if (!/xmlns\s*=/.test(t.slice(0, t.indexOf(">")))) t = t.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"'); // code copied from a web page often lacks this
    if (/xlink:/.test(t) && !/xmlns:xlink/.test(t)) t = t.replace(/<svg/i, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
    try { S.cur = await put("picture" + (++S.n > 1 ? "-" + S.n : "") + ".svg", t); refresh(); } catch (e) { PK.msg($("msg"), e.message, "err"); }
  });
  $("run").addEventListener("click", async () => {
    if (S.busy) return; S.busy = true; $("run").disabled = true; PK.msg($("msg")); const out = [], errs = [], t = fmt.get();
    for (const it of S.items) {
      const s = size(it); if (s.err) continue;
      try { const c = await make(it, s.w, s.h); out.push({ name: PK.baseName(it.name) + "." + EXT[t], blob: await PK.toBlob(c, t, 0.94) }); c.width = c.height = 0; } catch (e) { errs.push(it.name + ": " + e.message); }
      await PK.breathe();
    }
    try { if (out.length === 1) PK.download(out[0].blob, out[0].name); else if (out.length) await PK.zip(out, "pictures.zip"); } catch (e) { errs.push(e.message); }
    if (errs.length) PK.msg($("msg"), errs.join(" "), "err"); S.busy = false; refresh();
  });
  ["px", "bg", "bgOn"].forEach((i) => $(i).addEventListener("input", refresh));
  $("clear").addEventListener("click", () => { if (S.busy) return; S.items = []; S.cur = null; $("list").replaceChildren(); PK.msg($("msg")); refresh(); });
  PK.picker({ zone: $("drop"), input: $("file"), paste: false, onFiles: add });
})();
