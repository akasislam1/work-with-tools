/* Shared helpers for the text tools. Loaded after photo-kit.js. */
window.TK = (function () {
  "use strict";
  const { $ } = PK;

  /* Words on the page. A translated page sets window.WT_LANG = { "English text": "translation", digits: "০১২৩৪৫৬৭৮৯" } before this file. {0}, {1} are filled in. */
  function t(s) { const L = window.WT_LANG || {}, a = arguments, r = (L[s] || s).replace(/\{(\d)\}/g, (_, i) => a[+i + 1]); return L.digits ? r.replace(/\d/g, (d) => L.digits[d]) : r; }

  /* Buttons above a text box: <button data-do="paste|open|copy|save|clear" data-for="id of the box"> */
  function wire(o) {
    const say = (b, w) => { b.dataset.word = b.dataset.word || b.textContent; b.textContent = w; clearTimeout(b.timer); b.timer = setTimeout(() => { b.textContent = b.dataset.word; }, 1600); };
    const changed = (box) => box.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelectorAll("[data-do]").forEach((b) => b.addEventListener("click", async () => {
      const box = $(b.dataset.for);
      switch (b.dataset.do) {
        case "paste": try { const got = await navigator.clipboard.readText(); if (!got) return say(b, t("Nothing copied")); box.value = got; changed(box); } catch (e) { box.focus(); say(b, t("Press Ctrl+V")); } break;
        case "copy": if (!box.value) return say(b, t("Nothing to copy")); say(b, await copy(box.value) ? t("Copied") : t("Could not copy")); break;
        case "save": if (box.value) save(box.value, o && o.name || "text.txt"); else say(b, t("Nothing to save")); break;
        case "clear": box.value = ""; changed(box); box.focus(); break;
        case "open": {
          const f = $("file"); f.onchange = async () => { const x = f.files[0]; f.value = ""; if (!x) return; try { box.value = await read(x); changed(box); PK.msg($("msg"), ""); } catch (e) { PK.msg($("msg"), e.message, "err"); } }; f.click();
        }
      }
    }));
  }
  async function copy(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* older browsers */ }
    const a = PK.el("textarea", { value: t }); a.style.position = "fixed"; a.style.opacity = 0; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e) { /* no */ } a.remove(); return ok;
  }
  /* The sign at the start tells Windows programs that the file is Unicode, so Bangla opens correctly */
  const save = (t, name) => PK.download(new Blob(["\ufeff", t.replace(/\r?\n/g, "\r\n")], { type: "text/plain" }), name);

  async function read(f) {
    if (f.size > 20 * 1048576) throw new Error(t("This file is larger than 20 MB.")); const b = new Uint8Array(await f.arrayBuffer());
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b); if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
    if (b.subarray(0, 4000).includes(0)) throw new Error(t("This is not a text file. Open TXT, CSV or a similar file. For Word and PDF files, copy the text and paste it here."));
    try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch (e) { return new TextDecoder("windows-1252").decode(b); }
  }

  /* ---------- counting ---------- */
  const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu; // written without spaces, so each sign counts as one word
  const words = (t) => t.replace(CJK, " $& ").split(/[\s\u2013\u2014]+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  const bare = (w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}\p{M}]+$/gu, "");
  const SHORT = /(?:^|[\s(])(?:mr|mrs|ms|dr|prof|sr|jr|st|vs|etc|no|e\.g|i\.e|a\.m|p\.m|[a-z]|ডা|মো|মোঃ|ড|নং)\.$/i;
  function sentences(t) {
    const out = [];
    t.split(/\n+/).forEach((line) => {
      let cur = ""; const parts = line.split(/((?:[.!?…।॥]+["'”’)\]]*(?=\s|$))|[。！？]+)/);
      for (let i = 0; i < parts.length; i += 2) { cur += parts[i] + (parts[i + 1] || ""); if (parts[i + 1] && parts[i + 1] === "." && SHORT.test(cur) && parts[i + 2] && parts[i + 2].trim()) continue; if (/[\p{L}\p{N}]/u.test(cur)) out.push(cur.trim()); else if (out.length && cur.trim()) out[out.length - 1] += cur; cur = ""; }
    });
    return out;
  }
  const num = (n) => n.toLocaleString(window.WT_LANG ? "en-IN" : "en-US"); // the Bangla pages write 1,00,000
  const lines = (t) => t.replace(/\r\n?/g, "\n").split("\n");

  return { t, wire, copy, save, read, words, bare, sentences, num, lines };
})();
