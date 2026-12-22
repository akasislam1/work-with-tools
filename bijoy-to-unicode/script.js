"use strict";
(function () {
  const { $ } = PK, tr = TK.t, LIB = "https://cdn.jsdelivr.net/npm/@kovapdf/bijoy-unicode@1.0.1/dist/esm/index.js"; // MIT
  const box = $("text"), out = $("out"), dir = PK.seg($("dir"), turn);
  const SAMPLE = { b2u: "Avgvi †mvbvi evsjv, Avwg †Zvgvq fv‡jvevwm|", u2b: "আমার সোনার বাংলা, আমি তোমায় ভালোবাসি।" };
  let lib = null;

  function turn() {
    const b = dir.get() === "b2u"; $("engRow").hidden = !b; $("oldRow").hidden = b;
    document.querySelector('label[for="text"]').textContent = b ? tr("Bijoy text") : tr("Unicode text"); document.querySelector('label[for="out"]').textContent = b ? tr("Unicode text") : tr("Bijoy text");
    box.placeholder = SAMPLE[dir.get()]; box.classList.toggle("bangla", !b); out.classList.toggle("bangla", b); convert();
  }
  async function convert() {
    const t = box.value; if (!t.trim()) { out.value = ""; $("info").textContent = ""; PK.msg($("msg"), ""); return; }
    try { lib = lib || await import(LIB); } catch (e) { PK.msg($("msg"), tr("The converter could not be downloaded. Check your internet connection and try again."), "err"); return; }
    if (t !== box.value) return; // the text changed while the converter was loading, and that change starts its own run
    const b = dir.get() === "b2u", bangla = (t.match(/[\u0985-\u09b9\u09dc-\u09df]/g) || []).length;
    if (b && bangla > 3) PK.msg($("msg"), tr("This text has Unicode Bangla in it already. To change it to Bijoy, choose “Unicode to Bijoy”."));
    else if (!b && !bangla) PK.msg($("msg"), tr("There is no Unicode Bangla in this text. If it is Bijoy text, choose “Bijoy to Unicode”."));
    else PK.msg($("msg"), "");
    const r = lib.convertWithReport(t, b ? "bijoy-to-unicode" : "unicode-to-bijoy", b ? { keepEnglish: $("eng").checked } : { flavour: $("old").checked ? "classic" : "modern" });
    out.value = r.text; const odd = [...new Set(r.unknown || [])];
    $("info").textContent = tr("{0} words", TK.num(TK.words(b ? r.text : t).length)) + (odd.length ? tr(". ") + tr("Not converted:") + " " + odd.slice(0, 8).join(" ") : "");
  }
  TK.wire({ name: "bangla-text.txt" }); box.addEventListener("input", PK.debounce(convert, 120)); $("eng").addEventListener("change", convert); $("old").addEventListener("change", convert);
  $("sample").onclick = () => { box.value = SAMPLE[dir.get()]; convert(); };
  $("swap").onclick = () => { const t = out.value; dir.set(dir.get() === "b2u" ? "u2b" : "b2u"); if (t) box.value = t; turn(); };
})();
