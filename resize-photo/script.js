"use strict";
(function () {
  const { $, EXT } = PK;
  const SOCIAL = [
    ["Instagram", [["Square post", 1080, 1080], ["Portrait post", 1080, 1350], ["Story or Reel", 1080, 1920]]],
    ["Facebook", [["Post", 1200, 630], ["Square post", 1080, 1080], ["Page cover", 851, 315], ["Group cover", 1640, 856], ["Story", 1080, 1920]]],
    ["YouTube", [["Thumbnail", 1280, 720], ["Channel banner", 2560, 1440]]],
    ["TikTok", [["Video cover", 1080, 1920]]],
    ["X (Twitter)", [["Post", 1600, 900], ["Header", 1500, 500]]],
    ["LinkedIn", [["Square post", 1080, 1080], ["Profile banner", 1584, 396], ["Company cover", 1128, 191]]],
    ["Pinterest", [["Pin", 1000, 1500]]],
    ["WhatsApp", [["Profile photo", 640, 640]]]
  ];
  $("soc").append(...SOCIAL.map(([g, list]) => {
    const o = PK.el("optgroup", { label: g });
    list.forEach(([n, w, h]) => o.append(PK.el("option", { value: w + "x" + h, textContent: g + " " + n.toLowerCase() + " · " + w + " × " + h })));
    return o;
  }));

  const S = { items: [], cur: null, busy: false, last: "w", seq: 0 };
  const mode = PK.seg($("mode"), refresh), fit = PK.seg($("fit"), refresh), pad = PK.seg($("pad"), refresh);
  const soon = PK.debounce(preview, 180);

  /* The new size for one photo, or an error text */
  function target(it) {
    const m = mode.get(); let w, h;
    if (m === "pct") { const k = +$("pct").value / 100; w = it.w * k; h = it.h * k; }
    else if (m === "social") { [w, h] = $("soc").value.split("x").map(Number); }
    else {
      w = Math.floor(+$("w").value); h = Math.floor(+$("h").value);
      if ($("lock").checked) {
        if (S.last === "w") { if (!(w > 0)) return { err: "Type a width." }; h = it.h * w / it.w; }
        else { if (!(h > 0)) return { err: "Type a height." }; w = it.w * h / it.h; }
      } else if (!(w > 0 && h > 0)) return { err: "Type a width and a height." };
    }
    if ($("noUp").checked && (w > it.w || h > it.h)) {
      const k = Math.min(1, it.w / w, it.h / h); w *= k; h *= k;
    }
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    if (PK.tooBig(w, h)) return { err: "That is too large for a browser. Stay under 16,000 pixels per side." };
    return { w, h };
  }
  const outType = (it) => $("fmt").value === "same" ? it.file.type : $("fmt").value;

  function render(img, w, h, type) {
    const c = PK.canvas(w, h), x = c.getContext("2d"), iw = img.width, ih = img.height, f = fit.get();
    if (type === "image/jpeg") { x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); } // JPG has no transparency
    const same = Math.abs(iw / ih - w / h) < 0.004 || mode.get() === "pct" || (mode.get() === "px" && $("lock").checked);
    if (same || f === "fill") { PK.draw(x, img, 0, 0, iw, ih, 0, 0, w, h); return c; }
    const cover = () => { const k = Math.max(w / iw, h / ih), sw = w / k, sh = h / k; return [(iw - sw) / 2, (ih - sh) / 2, sw, sh]; };
    if (f === "cover") { PK.draw(x, img, ...cover(), 0, 0, w, h); return c; }
    if (pad.get() === "color") { x.fillStyle = $("padColor").value; x.fillRect(0, 0, w, h); }
    else { // shrink to a tiny picture and stretch it back: a soft blur that works in every browser
      let t = PK.canvas(Math.max(8, w / 40), Math.max(8, h / 40));
      PK.draw(t.getContext("2d"), img, ...cover(), 0, 0, t.width, t.height);
      while (t.width * 2 < w) { const n = PK.canvas(t.width * 2, t.height * 2), nx = n.getContext("2d"); nx.imageSmoothingQuality = "high"; nx.drawImage(t, 0, 0, n.width, n.height); t = n; }
      x.imageSmoothingQuality = "high"; x.drawImage(t, 0, 0, w, h);
      x.fillStyle = "rgba(12,26,58,.12)"; x.fillRect(0, 0, w, h);
    }
    const k = Math.min(w / iw, h / ih), dw = iw * k, dh = ih * k;
    PK.draw(x, img, 0, 0, iw, ih, (w - dw) / 2, (h - dh) / 2, dw, dh);
    return c;
  }
  async function make(it) {
    const t = target(it); if (t.err) throw new Error(t.err);
    const type = outType(it), img = await PK.openImage(it.file);
    try {
      const c = render(img, t.w, t.h, type), blob = await PK.toBlob(c, type, +$("q").value / 100);
      c.width = c.height = 0;
      return { blob, w: t.w, h: t.h, name: PK.baseName(it.file.name) + "-" + t.w + "x" + t.h + "." + EXT[type] };
    } finally { PK.close(img); }
  }

  let prevRun = 0, prevUrl = "";
  async function preview() {
    const it = S.cur, run = ++prevRun; if (!it) return;
    const t = target(it);
    if (t.err) { $("cap").textContent = t.err; return; }
    try {
      const r = await make(it); if (run !== prevRun) return;
      const url = URL.createObjectURL(r.blob); $("prev").src = url;
      if (prevUrl) URL.revokeObjectURL(prevUrl); prevUrl = url;
      $("cap").replaceChildren(PK.el("b", { textContent: r.w + " × " + r.h + " px" }), " · " + PK.fmtSize(r.blob.size) + " (was " + it.w + " × " + it.h + ", " + PK.fmtSize(it.file.size) + ")");
    } catch (e) { if (run === prevRun) $("cap").textContent = e.message; }
  }

  function refresh() {
    const m = mode.get(), lock = $("lock").checked;
    $("pxBox").hidden = m !== "px"; $("pctBox").hidden = m !== "pct"; $("socBox").hidden = m !== "social";
    $("fitBox").hidden = m === "pct" || (m === "px" && lock);
    $("padBox").hidden = fit.get() !== "contain"; $("padColor").hidden = pad.get() !== "color";
    $("pctOut").textContent = $("pct").value + "%"; $("qOut").textContent = $("q").value + "%";
    $("qBox").hidden = S.items.length > 0 && S.items.every((i) => outType(i) === "image/png");
    if (m === "px" && lock && S.cur) { // fill in the other side
      if (S.last === "w") { const w = +$("w").value; $("h").value = w > 0 ? Math.max(1, Math.round(S.cur.h * w / S.cur.w)) : ""; }
      else { const h = +$("h").value; $("w").value = h > 0 ? Math.max(1, Math.round(S.cur.w * h / S.cur.h)) : ""; }
    }
    const many = S.items.length > 1;
    $("lockNote").hidden = !(many && lock); $("lockNote").textContent = many ? "Every photo gets this " + (S.last === "w" ? "width" : "height") + " and keeps its own shape." : "";
    $("run").textContent = many ? "Resize " + S.items.length + " photos (ZIP)" : "Resize and download";
    S.items.forEach((it) => {
      const t = target(it);
      it.mt.className = "mt" + (t.err ? " err" : "");
      it.mt.textContent = t.err || it.w + " × " + it.h + " → " + t.w + " × " + t.h;
      it.li.classList.toggle("on", many && it === S.cur);
    });
    $("work").hidden = !S.items.length;
    soon();
  }
  function select(it) { S.cur = it; refresh(); }
  function remove(it) {
    if (S.busy) return;
    S.items = S.items.filter((x) => x !== it); it.li.remove();
    if (S.cur === it) S.cur = S.items[0] || null;
    refresh();
  }

  async function add(files) {
    if (S.busy) return;
    let bad = 0; PK.msg($("msg"));
    for (const file of files) {
      if (!EXT[file.type]) { bad++; continue; }
      let img; try { img = await PK.openImage(file); } catch (e) { bad++; continue; }
      const it = { file, w: img.width, h: img.height };
      const k = 108 / Math.min(it.w, it.h), th = PK.canvas(108, 108), sw = 108 / k;
      PK.draw(th.getContext("2d"), img, (it.w - sw) / 2, (it.h - sw) / 2, sw, sw, 0, 0, 108, 108);
      PK.close(img);
      it.mt = PK.el("div", { className: "mt" });
      const b = PK.el("button", { type: "button", className: "th", ariaLabel: "Preview " + file.name, onclick: () => select(it) });
      b.style.backgroundImage = "url(" + th.toDataURL("image/png") + ")";
      it.li = PK.el("li", { className: "pk-item" }, b,
        PK.el("div", { className: "tx" }, PK.el("div", { className: "nm", textContent: file.name, title: file.name }), it.mt),
        PK.el("button", { type: "button", className: "pk-x", textContent: "×", ariaLabel: "Remove " + file.name, onclick: () => remove(it) }));
      $("list").append(it.li); S.items.push(it);
      if (!S.cur) { S.cur = it; if (!$("w").value) { $("w").value = it.w; S.last = "w"; } }
      refresh(); await PK.breathe();
    }
    if (bad) PK.msg($("msg"), bad + (bad === 1 ? " file was" : " files were") + " skipped. Use JPG, PNG or WebP photos. For iPhone HEIC photos, use HEIC to JPG first.", "err");
  }

  async function run() {
    if (S.busy || !S.items.length) return;
    S.busy = true; $("run").disabled = true; PK.msg($("msg"));
    const bar = $("bar"), out = [], errs = []; bar.hidden = S.items.length < 2; bar.firstChild.style.width = "0";
    for (let i = 0; i < S.items.length; i++) {
      try { out.push(await make(S.items[i])); } catch (e) { errs.push(S.items[i].file.name + ": " + e.message); }
      bar.firstChild.style.width = (i + 1) / S.items.length * 100 + "%"; await PK.breathe();
    }
    try {
      if (out.length === 1) PK.download(out[0].blob, out[0].name);
      else if (out.length) await PK.zip(out, "resized-photos.zip");
    } catch (e) { errs.push(e.message); }
    if (errs.length) PK.msg($("msg"), errs.join(" "), "err");
    S.busy = false; $("run").disabled = false; bar.hidden = true;
  }

  $("w").addEventListener("input", () => { S.last = "w"; refresh(); });
  $("h").addEventListener("input", () => { S.last = "h"; refresh(); });
  ["lock", "noUp", "soc", "fmt"].forEach((i) => $(i).addEventListener("change", refresh));
  ["pct", "q", "padColor"].forEach((i) => $(i).addEventListener("input", refresh));
  document.querySelectorAll("[data-pct]").forEach((b) => b.addEventListener("click", () => { $("pct").value = b.dataset.pct; refresh(); }));
  $("run").addEventListener("click", run);
  $("clear").addEventListener("click", () => { if (S.busy) return; S.items = []; S.cur = null; $("list").replaceChildren(); $("w").value = $("h").value = ""; PK.msg($("msg")); refresh(); });
  PK.picker({ zone: $("drop"), input: $("file"), onFiles: add });
})();
