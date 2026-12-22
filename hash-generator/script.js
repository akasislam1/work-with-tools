"use strict";
(function () {
  const { $, el } = PK, { num } = TK, LIB = "https://cdn.jsdelivr.net/npm/hash-wasm@4.13.0/dist/index.umd.min.js"; // MIT
  const KINDS = [["MD5", "createMD5", 32], ["SHA-1", "createSHA1", 40], ["SHA-256", "createSHA256", 64], ["SHA-384", "createSHA384", 96], ["SHA-512", "createSHA512", 128]], MORE = [["SHA3-256", "createSHA3", 64, 256], ["SHA3-512", "createSHA3", 128, 512], ["BLAKE3", "createBLAKE3", 64], ["CRC32", "createCRC32", 8]];
  let files = [], done = [], turn = 0;

  async function hashers() {
    await PK.loadScript(LIB); const H = window.hashwasm, key = new TextEncoder().encode($("key").value), list = $("more").checked ? KINDS.concat(MORE) : KINDS, out = [];
    for (const [name, fn, , bits] of list) { if (key.length && (name === "CRC32" || name === "BLAKE3")) continue; const h = key.length ? await H.createHMAC(bits ? H[fn](bits) : H[fn](), key) : await (bits ? H[fn](bits) : H[fn]()); h.init(); out.push([name, h]); } return out;
  }
  async function run() {
    const me = ++turn, bar = $("bar"); PK.msg($("msg"), ""); bar.hidden = true;
    try {
      const jobs = files.length ? files : [null], all = [], total = files.reduce((a, f) => a + f.size, 0) || 1; let past = 0; const t0 = performance.now();
      for (const f of jobs) {
        const hs = await hashers(); if (me !== turn) return;
        if (!f) hs.forEach(([, h]) => h.update(new TextEncoder().encode($("text").value))); else for (let i = 0; i < f.size; i += 4194304) { const b = new Uint8Array(await f.slice(i, i + 4194304).arrayBuffer()); if (me !== turn) return; hs.forEach(([, h]) => h.update(b)); past += b.length; if (performance.now() - t0 > 300) { bar.hidden = false; bar.firstChild.style.width = past / total * 100 + "%"; } }
        all.push({ file: f, rows: hs.map(([n, h]) => [n, h.digest("hex")]) });
      } if (me !== turn) return; done = all; bar.hidden = true; paint();
    } catch (e) { if (me !== turn) return; bar.hidden = true; PK.msg($("msg"), /could not be downloaded/.test(e.message) ? e.message : "This file could not be read. It may have been moved or changed.", "err"); }
  }
  /* "ABCD  file.zip" and "sha256:abcd" are read too */
  const wanted = () => { const m = $("want").value.trim().toLowerCase().replace(/^(?:md5|sha\d?-?\d*|crc32|blake3)\s*[:=]\s*/, "").replace(/^((?:[\da-f]{2}[\s:-]){3,}[\da-f]{2})$/, (x) => x.replace(/[\s:-]/g, "")).split(/\s+/)[0]; return m || ""; };
  function paint() {
    const list = $("list"), up = $("up").checked, want = wanted(), hmac = $("key").value !== ""; list.textContent = ""; let hit = "";
    done.forEach((d) => { if (done.length > 1) list.append(el("p", { className: "pk-lbl", textContent: d.file.name, style: "margin:6px 0 0;overflow-wrap:anywhere" })); d.rows.forEach(([n, h]) => { const ok = want && want === h; if (ok) hit = n + (d.file ? " of " + d.file.name : ""); const b = el("button", { type: "button", className: "pk-btn sm", textContent: "Copy", ariaLabel: "Copy " + n, onclick: async () => { b.textContent = await TK.copy(up ? h.toUpperCase() : h) ? "Copied" : "Could not copy"; setTimeout(() => { b.textContent = "Copy"; }, 1400); } }); list.append(el("div", { className: "hg-r" + (ok ? " hit" : "") }, el("b", { textContent: (hmac ? "HMAC-" : "") + n }), el("code", { textContent: up ? h.toUpperCase() : h }), b)); }); });
    const s = $("same"); if (!want) PK.msg(s, ""); else if (hit) PK.msg(s, "They match: " + hit + ".", "ok"); else { const kind = KINDS.concat(MORE).filter((k) => k[2] === want.length), shown = done[0] && done[0].rows.map((r) => r[0]); PK.msg(s, /[^\da-f]/.test(want) ? "This is not a hash. It should have only digits and the letters A to F." : !kind.length ? "This hash is not complete, or it is a kind we do not make. It has " + want.length + " characters." : shown && !kind.some((k) => shown.includes(k[0])) ? "This may be " + kind[0][0] + ". Turn on “Show more kinds”." : "They do not match. The " + (files.length ? "file" : "text") + " is not the same as the original.", "err"); }
    $("info").textContent = files.length ? "" : $("text").value ? num(new TextEncoder().encode($("text").value).length) + " bytes. A space or new line at the end counts too." : "These are the hashes of an empty text.";
  }
  function show() { $("from").hidden = !files.length; $("text").hidden = files.length > 0; if (files.length) $("from").querySelector("p").textContent = files.length === 1 ? files[0].name + ", " + PK.fmtSize(files[0].size) : num(files.length) + " files, " + PK.fmtSize(files.reduce((a, f) => a + f.size, 0)); list0(); run(); }
  const list0 = () => { if (files.length) $("list").textContent = "Working…"; };
  $("pick").onclick = () => $("file").click(); $("file").addEventListener("change", () => { if (!$("file").files.length) return; files = Array.from($("file").files).slice(0, 100); $("file").value = ""; show(); });
  const z = $("zone"); z.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }); z.addEventListener("drop", (e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); files = Array.from(e.dataTransfer.files).slice(0, 100); show(); });
  $("drop").onclick = () => { files = []; show(); }; $("clear").addEventListener("click", () => { if (files.length) { files = []; show(); } });
  TK.wire(); const soon = PK.debounce(run, 120); $("text").addEventListener("input", soon); $("key").addEventListener("input", soon); $("more").addEventListener("change", run); $("up").addEventListener("change", paint); $("want").addEventListener("input", paint); run();
})();
