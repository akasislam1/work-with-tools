"use strict";
(function () {
  const { $, EXT } = PK;
  /* What was done to a photo: first an optional mirror, then quarter turns to the right, then a free angle in degrees */
  const fresh = () => ({ flip: false, turn: 0, ang: 0 });
  const S = { items: [], cur: null, busy: false };
  const corner = PK.seg($("corner"), refresh);

  function act(o, what) { // every button changes what you see now, whatever was done before
    if (what === "left" || what === "right") o.turn = (o.turn + (what === "right" ? 1 : 3)) % 4;
    else { o.flip = !o.flip; o.turn = ((what === "h" ? 4 : 6) - o.turn) % 4; o.ang = -o.ang || 0; }
  }
  const changed = (o) => o.flip || o.turn || o.ang;
  const outType = (it) => $("fmt").value === "same" ? it.file.type : $("fmt").value;

  /* Size of the result for a photo of w × h */
  function size(o, w, h) {
    if (o.turn % 2) [w, h] = [h, w];
    if (!o.ang) return [w, h];
    const a = Math.abs(o.ang) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    if (corner.get() === "crop") { const k = 1 / Math.max(c + h / w * s, c + w / h * s); return [w * k, h * k]; } // largest part with the same shape and no empty corner
    return [w * c + h * s, w * s + h * c];
  }
  function render(img, o, type) {
    const [w, h] = size(o, img.width, img.height), c = PK.canvas(w, h), x = c.getContext("2d");
    if (corner.get() === "color" && o.ang) { x.fillStyle = $("fill").value; x.fillRect(0, 0, c.width, c.height); }
    else if (type === "image/jpeg") { x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); }
    x.translate(c.width / 2, c.height / 2); x.rotate(o.ang * Math.PI / 180 + o.turn * Math.PI / 2); if (o.flip) x.scale(-1, 1);
    x.imageSmoothingQuality = "high"; x.drawImage(img, -img.width / 2, -img.height / 2); return c;
  }

  let raf = 0;
  const draw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; const it = S.cur; if (!it) return; const c = render(it.small, it.o, outType(it)), v = $("view"); v.width = c.width; v.height = c.height; v.getContext("2d").drawImage(c, 0, 0); }); };
  const text = (it) => { const [w, h] = size(it.o, it.w, it.h).map(Math.round); return w + " × " + h + " px"; };
  function refresh() {
    const n = S.items.length, it = S.cur; $("work").hidden = !n; if (!it) return;
    $("ang").value = it.o.ang; $("angOut").textContent = it.o.ang + "°"; $("allBox").hidden = n < 2;
    $("cornerBox").hidden = !S.items.some((i) => i.o.ang); $("fill").hidden = corner.get() !== "color";
    $("cap").replaceChildren(PK.el("b", { textContent: text(it) }), changed(it.o) ? "" : " · not changed yet");
    $("run").textContent = n > 1 ? "Download " + n + " photos (ZIP)" : "Download photo"; $("run").disabled = S.busy;
    S.items.forEach((i) => {
      i.mt.textContent = text(i) + (changed(i.o) ? " · changed" : ""); i.li.classList.toggle("on", n > 1 && i === it);
      i.th.style.transform = "rotate(" + (i.o.turn * 90 + i.o.ang) + "deg)" + (i.o.flip ? " scaleX(-1)" : "");
    });
    draw();
  }
  const targets = () => $("all").checked ? S.items : [S.cur];
  document.querySelectorAll("[data-do]").forEach((b) => b.addEventListener("click", () => { targets().forEach((i) => act(i.o, b.dataset.do)); refresh(); }));
  $("ang").addEventListener("input", () => { targets().forEach((i) => { i.o.ang = +$("ang").value; }); refresh(); });
  $("reset").addEventListener("click", () => { targets().forEach((i) => { i.o = fresh(); }); refresh(); });
  ["fmt", "fill"].forEach((i) => $(i).addEventListener("input", refresh));

  async function add(files) {
    if (S.busy) return; let bad = 0; PK.msg($("msg"));
    for (const file of files) {
      if (!EXT[file.type]) { bad++; continue; }
      let img; try { img = await PK.openImage(file); } catch (e) { bad++; continue; }
      const f = Math.min(1, 1000 / Math.max(img.width, img.height)), small = PK.canvas(img.width * f, img.height * f), t = PK.canvas(108, 108), s = Math.min(img.width, img.height);
      PK.draw(small.getContext("2d"), img, 0, 0, img.width, img.height, 0, 0, small.width, small.height);
      PK.draw(t.getContext("2d"), img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 108, 108);
      const it = { file, w: img.width, h: img.height, small, o: fresh(), mt: PK.el("div", { className: "mt" }) }; PK.close(img);
      it.th = PK.el("button", { type: "button", className: "th", ariaLabel: "Preview " + file.name, onclick: () => { S.cur = it; refresh(); } }); it.th.style.backgroundImage = "url(" + t.toDataURL() + ")";
      it.li = PK.el("li", { className: "pk-item" }, it.th, PK.el("div", { className: "tx" }, PK.el("div", { className: "nm", textContent: file.name, title: file.name }), it.mt),
        PK.el("button", { type: "button", className: "pk-x", textContent: "×", ariaLabel: "Remove " + file.name, onclick: () => { if (S.busy) return; S.items = S.items.filter((x) => x !== it); it.li.remove(); if (S.cur === it) S.cur = S.items[0] || null; refresh(); } }));
      $("list").append(it.li); S.items.push(it); if (!S.cur) S.cur = it; refresh(); await PK.breathe();
    }
    if (bad) PK.msg($("msg"), bad + (bad === 1 ? " file was" : " files were") + " skipped. Use JPG, PNG or WebP photos. For iPhone HEIC photos, use HEIC to JPG first.", "err");
  }
  $("run").addEventListener("click", async () => {
    if (S.busy || !S.items.length) return; S.busy = true; $("run").disabled = true; PK.msg($("msg"));
    const bar = $("bar"), out = [], errs = []; bar.hidden = S.items.length < 2; bar.firstChild.style.width = "0";
    for (let i = 0; i < S.items.length; i++) {
      const it = S.items[i];
      try {
        const img = await PK.openImage(it.file), type = outType(it), c = render(img, it.o, type); PK.close(img);
        out.push({ name: PK.baseName(it.file.name) + "-rotated." + EXT[type], blob: await PK.toBlob(c, type, 0.95) }); c.width = c.height = 0;
      } catch (e) { errs.push(it.file.name + ": " + e.message); }
      bar.firstChild.style.width = (i + 1) / S.items.length * 100 + "%"; await PK.breathe();
    }
    try { if (out.length === 1) PK.download(out[0].blob, out[0].name); else if (out.length) await PK.zip(out, "rotated-photos.zip"); } catch (e) { errs.push(e.message); }
    if (errs.length) PK.msg($("msg"), errs.join(" "), "err");
    S.busy = false; bar.hidden = true; refresh();
  });
  $("clear").addEventListener("click", () => { if (S.busy) return; S.items = []; S.cur = null; $("list").replaceChildren(); PK.msg($("msg")); refresh(); });
  PK.picker({ zone: $("drop"), input: $("file"), onFiles: add });
})();
