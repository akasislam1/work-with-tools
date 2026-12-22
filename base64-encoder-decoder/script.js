"use strict";
(function () {
  const { $ } = PK, box = $("text"), out = $("out"), dir = PK.seg($("dir"), turn), SHOW = 300000;
  /* First bytes of common files */
  const KIND = [["89504e47", "image/png", "png"], ["ffd8ff", "image/jpeg", "jpg"], ["47494638", "image/gif", "gif"], ["52494646........57454250", "image/webp", "webp"], ["25504446", "application/pdf", "pdf"], ["504b0304", "application/zip", "zip"], ["1f8b", "application/gzip", "gz"], ["494433", "audio/mpeg", "mp3"], ["........66747970", "video/mp4", "mp4"], ["774f4632", "font/woff2", "woff2"], ["00000100", "image/x-icon", "ico"], ["424d", "image/bmp", "bmp"]];
  let file = null, full = "", bytes = null, name = "", mime = "", link = "", turnNo = 0;

  function encode(b) { let s = ""; for (let i = 0; i < b.length; i += 32766) s += btoa(String.fromCharCode.apply(null, b.subarray(i, i + 32766))); return s; }
  function decode(s) { const t = s.replace(/[\s"']/g, "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, ""), bad = /[^A-Za-z0-9+/]/.exec(t); if (bad) throw new Error("This is not Base64. The sign " + bad[0] + " does not belong in it."); if (t.length % 4 === 1) throw new Error("This Base64 is not complete. Some of it is missing at the end."); const r = atob(t), b = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) b[i] = r.charCodeAt(i); return b; }
  const sniff = (b) => { const h = Array.from(b.subarray(0, 12), (x) => x.toString(16).padStart(2, "0")).join(""); return KIND.find((k) => new RegExp("^" + k[0]).test(h)); };
  const put = (t) => { full = t; out.value = t.length > SHOW ? t.slice(0, SHOW) + "…" : t; };

  function run() {
    PK.msg($("msg"), ""); $("info").textContent = ""; $("got").hidden = true; bytes = null; put(""); const t = box.value;
    if (dir.get() === "enc") {
      const b = file ? file.b : new TextEncoder().encode(t); if (!b.length) return; let s = encode(b); if ($("safe").checked && !(file && $("uri").checked)) s = s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); if (file && $("uri").checked) s = "data:" + (file.type || "application/octet-stream") + ";base64," + s; else if ($("wrap").checked) s = s.replace(/.{76}(?=.)/g, "$&\n");
      put(s); $("info").textContent = PK.fmtSize(b.length) + " to " + PK.fmtSize(s.length) + (s.length > SHOW ? ". Only the start is shown. Copy and Save give all of it." : ""); return;
    }
    if (!t.trim()) return; const m = /^\s*(?:url\(\s*)?["']?data:([^;,]*)((?:;[^;,]*)*),([\s\S]*?)["']?\s*\)?\s*$/i.exec(t);
    try { bytes = m && !/;base64/i.test(m[2]) ? new TextEncoder().encode(decodeURIComponent(m[3])) : decode(m ? m[3] : t); } catch (e) { return PK.msg($("msg"), e instanceof URIError ? "This data link could not be read." : e.message, "err"); } if (!bytes.length) return;
    const k = sniff(bytes); let text = null; try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch (e) { /* a file, not text */ } if (text !== null && /[\x00-\x08\x0e-\x1a]/.test(text)) text = null;
    const svg = text !== null && /^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)?<svg[\s>]/i.test(text); mime = svg ? "image/svg+xml" : k && text === null ? k[1] : text !== null ? "text/plain" : (m && m[1]) || "application/octet-stream"; name = "decoded." + (svg ? "svg" : k && text === null ? k[2] : text !== null ? "txt" : "bin");
    if (text !== null) put(text); $("info").textContent = PK.fmtSize(bytes.length); if (text !== null && !svg) return;
    $("got").hidden = false; $("got").querySelector("p").textContent = svg || k ? name.split(".").pop().toUpperCase() + " file, " + PK.fmtSize(bytes.length) : "This is a file, not text. We do not know its kind."; const im = $("img"); if (link) URL.revokeObjectURL(link); im.hidden = !/^image\//.test(mime); if (!im.hidden) { im.onerror = () => { im.hidden = true; }; im.src = link = URL.createObjectURL(new Blob([bytes], { type: mime })); }
  }
  function turn() { const e = dir.get() === "enc"; document.querySelectorAll(".enc").forEach((n) => { n.hidden = !e; }); $("uriRow").hidden = !e || !file; document.querySelector('label[for="text"]').textContent = e ? "Text" : "Base64"; document.querySelector('label[for="out"]').textContent = e ? "Base64" : "Text"; box.placeholder = e ? "Type or paste your text here" : "4Kas4Ka+4KaC4Kay4Ka+"; box.classList.toggle("mono", !e); out.classList.toggle("mono", e); if (!e && file) return unload(); run(); }
  function unload() { file = null; $("from").hidden = true; box.hidden = false; $("uriRow").hidden = true; run(); }
  $("pick").onclick = () => $("file").click(); $("drop").onclick = unload;
  $("file").onchange = async () => {
    const f = $("file").files[0], me = ++turnNo; $("file").value = ""; if (!f) return; if (f.size > 20 * 1048576) return PK.msg($("msg"), "This file is larger than 20 MB.", "err"); if (!f.size) return PK.msg($("msg"), "This file is empty.", "err");
    if (dir.get() === "dec") { try { box.value = (await TK.read(f)).trim(); } catch (e) { return PK.msg($("msg"), "To decode, choose a text file that holds Base64. To encode this file, press Encode first.", "err"); } return run(); }
    const b = new Uint8Array(await f.arrayBuffer()); if (me !== turnNo) return; file = { b, type: f.type }; $("from").querySelector("p").textContent = f.name + ", " + PK.fmtSize(f.size); $("from").hidden = false; box.hidden = true; $("uriRow").hidden = false; run();
  };
  $("save").onclick = () => { if (full) PK.download(new Blob([full], { type: "text/plain" }), dir.get() === "enc" ? "base64.txt" : "decoded.txt"); }; $("saveFile").onclick = () => { if (bytes) PK.download(new Blob([bytes], { type: mime }), name); };
  $("swap").onclick = () => { const t = full; dir.set(dir.get() === "enc" ? "dec" : "enc"); file = null; $("from").hidden = true; box.hidden = false; if (t) box.value = t; turn(); };
  document.querySelector('[data-do="copy"]').addEventListener("click", (e) => { if (full.length <= SHOW) return; e.stopImmediatePropagation(); const b = e.currentTarget; TK.copy(full).then((ok) => { b.textContent = ok ? "Copied" : "Could not copy"; setTimeout(() => { b.textContent = "Copy"; }, 1600); }); });
  document.querySelector('[data-do="clear"]').addEventListener("click", () => { if (file) unload(); });
  TK.wire(); box.addEventListener("input", PK.debounce(run, 120)); ["safe", "wrap", "uri"].forEach((i) => $(i).addEventListener("change", run)); turn();
})();
