"use strict";
(function () {
  const { $, EXT } = PK;
  const LIB = "https://cdn.jsdelivr.net/npm/heic-to@1.6.7/dist/iife/heic-to.js";
  const S = { items: [], round: 0, running: false };
  const fmt = PK.seg($("fmt"), again);

  async function isHeic(f) { // the first bytes tell the truth, the file name may not
    const b = new Uint8Array(await f.slice(0, 32).arrayBuffer()), s = String.fromCharCode(...b);
    return s.slice(4, 8) === "ftyp" && /hei[cxms]|hev[cxms]|mif1|msf1/.test(s.slice(8));
  }

  function paint() {
    const done = S.items.filter((i) => i.out), left = S.items.filter((i) => !i.out && !i.err), n = S.items.length;
    $("work").hidden = !n;
    $("all").disabled = !done.length || left.length > 0;
    $("all").textContent = left.length ? "Converting " + (n - left.length + 1) + " of " + n + "…" : done.length > 1 ? "Download all " + done.length + " (ZIP)" : "Download " + EXT[fmt.get()].toUpperCase();
    $("bar").hidden = !left.length || n < 2; $("bar").firstChild.style.width = (n - left.length) / Math.max(1, n) * 100 + "%";
    $("qBox").hidden = fmt.get() === "image/png"; $("qOut").textContent = $("q").value + "%";
  }
  function line(it) {
    it.mt.className = "mt" + (it.err ? " err" : it.out ? " ok" : "");
    it.mt.textContent = it.err || (it.out ? it.w + " × " + it.h + " · " + PK.fmtSize(it.out.size) + " (was " + PK.fmtSize(it.file.size) + ")" : it.now ? "Converting…" : "Waiting");
    it.dl.hidden = !it.out;
  }
  const outName = (it) => PK.baseName(it.file.name) + "." + EXT[it.out.type];

  async function convert(it) {
    const bmp = await window.HeicTo({ blob: it.file, type: "bitmap" }), max = +$("max").value;
    try {
      const f = max ? Math.min(1, max / Math.max(bmp.width, bmp.height)) : 1, c = PK.canvas(bmp.width * f, bmp.height * f), x = c.getContext("2d");
      if (fmt.get() === "image/jpeg") { x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); }
      PK.draw(x, bmp, 0, 0, bmp.width, bmp.height, 0, 0, c.width, c.height);
      if (!it.seen) {
        const t = PK.canvas(108, 108), s = Math.min(c.width, c.height);
        PK.draw(t.getContext("2d"), c, (c.width - s) / 2, (c.height - s) / 2, s, s, 0, 0, 108, 108);
        it.th.style.backgroundImage = "url(" + t.toDataURL("image/jpeg", 0.8) + ")"; it.seen = true;
      }
      const blob = await PK.toBlob(c, fmt.get(), +$("q").value / 100), r = { blob, w: c.width, h: c.height };
      c.width = c.height = 0; return r;
    } finally { PK.close(bmp); }
  }

  /* One photo at a time: each is about 50 MB of pixels while it is open */
  async function work() {
    if (S.running) return; S.running = true;
    try {
      let it;
      while ((it = S.items.find((i) => !i.out && !i.err))) {
        const round = S.round; it.now = true; line(it); paint();
        try {
          await PK.loadScript(LIB);
          const r = await convert(it);
          if (round === S.round) { it.out = r.blob; it.w = r.w; it.h = r.h; }
        } catch (e) {
          console.warn(e);
          if (round === S.round) it.err = !window.HeicTo ? e.message : /memory|browser/.test((e && e.message) || "") ? e.message : "This photo could not be read. The file may be damaged.";
        }
        it.now = false; line(it); paint(); await PK.breathe();
      }
    } finally { S.running = false; paint(); }
  }
  function again() { // a setting changed: make every file again
    S.round++; S.items.forEach((i) => { i.out = null; i.err = ""; line(i); }); paint(); work();
  }

  async function add(files) {
    let bad = 0; PK.msg($("msg"));
    for (const file of files) {
      if (!(await isHeic(file))) { bad++; continue; }
      const it = { file, out: null, err: "", mt: PK.el("div"), th: PK.el("span", { className: "th" }) };
      it.dl = PK.el("button", { type: "button", className: "pk-btn sm", textContent: "Download", ariaLabel: "Download " + file.name, onclick: () => PK.download(it.out, outName(it)) });
      it.li = PK.el("li", { className: "pk-item" }, it.th,
        PK.el("div", { className: "tx" }, PK.el("div", { className: "nm", textContent: file.name, title: file.name }), it.mt), it.dl,
        PK.el("button", { type: "button", className: "pk-x", textContent: "×", ariaLabel: "Remove " + file.name, onclick: () => { S.items = S.items.filter((x) => x !== it); it.li.remove(); paint(); } }));
      $("list").append(it.li); S.items.push(it); line(it);
    }
    if (bad) PK.msg($("msg"), bad + (bad === 1 ? " file is" : " files are") + " not HEIC and " + (bad === 1 ? "was" : "were") + " skipped. For other photos use Convert to JPG / PNG / WEBP.", "err");
    paint(); work();
  }

  $("all").addEventListener("click", async () => {
    const d = S.items.filter((i) => i.out); if (!d.length) return;
    try { if (d.length === 1) PK.download(d[0].out, outName(d[0])); else await PK.zip(d.map((i) => ({ name: outName(i), blob: i.out })), "photos-" + EXT[fmt.get()] + ".zip"); }
    catch (e) { PK.msg($("msg"), e.message, "err"); }
  });
  $("q").addEventListener("input", () => { $("qOut").textContent = $("q").value + "%"; });
  $("q").addEventListener("change", again); $("max").addEventListener("change", again);
  $("clear").addEventListener("click", () => { S.round++; S.items = []; $("list").replaceChildren(); PK.msg($("msg")); paint(); });
  PK.picker({ zone: $("drop"), input: $("file"), onFiles: add });
})();
