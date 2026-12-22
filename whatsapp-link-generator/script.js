"use strict";
(function () {
  const { $, el } = PK, LIB = "https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/dist/qrcode.js"; // MIT
  /* [country, code, digits after the code: fewest, most]. The first 0 is dropped, except in Italy, where it belongs to the number. */
  const LAND = [["Bangladesh", "880", 10, 10], ["India", "91", 10, 10], ["Pakistan", "92", 10, 10], ["Nepal", "977", 10, 10], ["Sri Lanka", "94", 9, 9], ["Saudi Arabia", "966", 9, 9], ["United Arab Emirates", "971", 9, 9], ["Qatar", "974", 8, 8], ["Kuwait", "965", 8, 8], ["Oman", "968", 8, 8], ["Bahrain", "973", 8, 8], ["Malaysia", "60", 9, 10], ["Singapore", "65", 8, 8], ["Indonesia", "62", 9, 12], ["United Kingdom", "44", 10, 10], ["United States / Canada", "1", 10, 10], ["Australia", "61", 9, 9], ["Italy", "39", 9, 11], ["Germany", "49", 10, 11], ["France", "33", 9, 9], ["Spain", "34", 9, 9], ["Turkey", "90", 10, 10], ["Egypt", "20", 10, 10], ["Nigeria", "234", 10, 10], ["South Africa", "27", 9, 9], ["Brazil", "55", 10, 11], ["Mexico", "52", 10, 10], ["Philippines", "63", 10, 10], ["Other: type the full number", "", 7, 15]];
  const READY = [["Ask about a product", "Hello! I want to know about this product: "], ["Order", "Hello! I want to order.\nName: \nAddress: \nProduct: "], ["Book a time", "Hello! I want to book a time.\nDay: \nTime: "], ["Ask the price", "Hello! What is the price of "], ["পণ্য সম্পর্কে জানতে চাই", "আসসালামু আলাইকুম। আমি এই পণ্য সম্পর্কে জানতে চাই: "], ["অর্ডার করতে চাই", "আসসালামু আলাইকুম। আমি অর্ডার করতে চাই।\nনাম: \nঠিকানা: \nপণ্য: "]];
  let url = "", qr = null;

  /* "01712-345678", "+880 1712..." and "00880..." all give the same number */
  function number() {
    const raw = $("phone").value.replace(/[০-৯]/g, (c) => c.charCodeAt(0) - 0x9e6).trim(), [name, code, min, max] = LAND[$("land").value]; let d = raw.replace(/\D/g, ""); if (!d) return { n: "", bad: raw ? "Type the number with digits." : "" };
    const abroad = /^\+/.test(raw) || /^00/.test(d); if (/^00/.test(d)) d = d.slice(2);
    if (abroad && code && !d.startsWith(code)) { const hit = LAND.findIndex((l) => l[1] && d.startsWith(l[1])); return d.length >= 8 && d.length <= 15 ? { n: d, note: hit < 0 ? "" : LAND[hit][0] } : { n: "", bad: "This number does not look complete." }; }
    if (!code) return d.length >= min && d.length <= max && d[0] !== "0" ? { n: d } : { n: "", bad: "Type the full number with its country code, such as 8801712345678." };
    let rest = d.startsWith(code) && (abroad || d.length >= code.length + min) ? d.slice(code.length) : d; if (code !== "39") rest = rest.replace(/^0+/, "");
    if (rest.length < min || rest.length > max) return { n: "", bad: "A number in " + name + " has " + (min === max ? min : min + " to " + max) + " digits after +" + code + ". This one has " + rest.length + "." }; return { n: code + rest };
  }
  /* WhatsApp's own marks: *bold*, _italic_, ~strike~ and ```code``` */
  function show(host, t) { host.textContent = ""; const re = /(```[\s\S]+?```|(?<![\p{L}\p{N}])(?:\*[^*\n]*[^*\s]\*|_[^_\n]*[^_\s]_|~[^~\n]*[^~\s]~)(?![\p{L}\p{N}]))/u; t.split(re).forEach((p, i) => { if (i % 2 === 0) return host.append(p); if (p.startsWith("```")) return host.append(el("code", { textContent: p.slice(3, -3) })); if (/^.\s/.test(p)) return host.append(p); const n = el({ "*": "b", _: "i", "~": "s" }[p[0]]); show(n, p.slice(1, -1)); host.append(n); }); }
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  function make() {
    const p = number(), t = $("msgText").value.trimEnd(); $("full").textContent = p.bad || (p.n ? "+" + p.n + (p.note ? " (" + p.note + ")" : "") : ""); $("full").style.color = p.bad ? "#a32024" : "";
    show($("chat"), t || "(no message)"); url = p.bad || (!p.n && !t) ? "" : "https://wa.me/" + p.n + (t ? "?text=" + encodeURIComponent(t) : "");
    $("link").textContent = url || (p.bad ? "Correct the number first." : "Type your number to get the link."); $("copy").disabled = !url; $("try").hidden = !url; $("btnBox").hidden = $("qrBox").hidden = !url; if (!url) return; $("try").href = url;
    const label = $("btnText").value.trim() || "Chat on WhatsApp"; $("btnCode").value = '<a href="' + esc(url) + '" target="_blank" rel="noopener" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#128c4a;color:#fff;font:600 16px Arial,sans-serif;text-decoration:none">' + esc(label) + "</a>"; $("btnShow").innerHTML = $("btnCode").value; draw();
  }
  const draw = PK.debounce(async () => {
    try { await PK.loadScript(LIB); } catch (e) { $("qrBox").hidden = true; return; } if (!url) return;
    try { qr = window.qrcode(0, url.length > 600 ? "L" : "M"); qr.addData(url, "Byte"); qr.make(); } catch (e) { qr = null; $("qrBox").hidden = true; return; } paint($("qr"), 6);
  }, 150);
  function paint(c, k) { const n = qr.getModuleCount(), x = c.getContext("2d"); c.width = c.height = (n + 8) * k; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.fillStyle = "#000"; for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) if (qr.isDark(r, q)) x.fillRect((q + 4) * k, (r + 4) * k, k, k); return c; }

  LAND.forEach((l, i) => $("land").append(el("option", { value: i, textContent: l[0] + (l[1] ? " +" + l[1] : "") }))); READY.forEach((r, i) => $("ready").append(el("option", { value: i, textContent: r[0] })));
  $("ready").onchange = () => { const r = READY[$("ready").value]; $("ready").value = ""; if (r) { $("msgText").value = r[1]; $("msgText").focus(); make(); } };
  document.querySelectorAll("[data-wrap]").forEach((b) => b.addEventListener("click", () => { const t = $("msgText"), m = b.dataset.wrap, a = t.selectionStart, z = t.selectionEnd, s = t.value.slice(a, z), core = s.trim(); if (!core) { t.focus(); return; } const at = a + s.indexOf(core); t.setRangeText(m + core + m, at, at + core.length, "select"); t.focus(); make(); }));
  $("copy").onclick = async () => { const ok = await TK.copy(url); $("copy").textContent = ok ? "Copied" : "Could not copy"; setTimeout(() => { $("copy").textContent = "Copy link"; }, 1600); };
  $("png").onclick = async () => { if (qr) PK.download(await PK.toBlob(paint(document.createElement("canvas"), Math.ceil(1000 / (qr.getModuleCount() + 8))), "image/png"), "whatsapp-qr.png"); };
  $("svg").onclick = () => { if (!qr) return; const n = qr.getModuleCount(); let d = ""; for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) if (qr.isDark(r, q)) d += "M" + (q + 4) + " " + (r + 4) + "h1v1h-1z"; PK.download(new Blob(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + (n + 8) + " " + (n + 8) + '" width="1000" height="1000" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h' + (n + 8) + "v" + (n + 8) + 'H0z"/><path d="' + d + '"/></svg>'], { type: "image/svg+xml" }), "whatsapp-qr.svg"); };
  TK.wire(); ["phone", "msgText", "btnText"].forEach((i) => $(i).addEventListener("input", make)); $("land").addEventListener("change", make); make();
})();
