"use strict";
(function () {
  const { $, el } = PK, { num } = TK, box = $("text"), out = $("out"), dir = PK.seg($("dir"), turn);
  const TRACK = /^(utm_\w+|fbclid|gclid|gbraid|wbraid|dclid|msclkid|ttclid|twclid|yclid|igshid|igsh|mc_cid|mc_eid|_hsenc|_hsmi|srsltid)$/i;
  let base = "", tail = "", items = [];

  /* Decodes what it can, and leaves a broken code such as %E0%A as it is */
  function decode(s) { let bad = 0; if ($("plus").checked) s = plus(s); const r = s.replace(/(?:%[\da-f]{2})+/gi, (m) => { try { return decodeURIComponent(m); } catch (e) { let o = "", i = 0; const p = m.match(/%../g); while (i < p.length) { const b = parseInt(p[i].slice(1), 16), n = b < 0x80 ? 1 : b >= 0xf0 ? 4 : b >= 0xe0 ? 3 : b >= 0xc0 ? 2 : 1; try { o += decodeURIComponent(p.slice(i, i + n).join("")); i += n; } catch (x) { o += p[i++]; bad++; } } return o; } }); bad += (r.match(/%(?=E[\da-f]?$)/gi) || []).length; return { r, bad }; }
  /* In a link, + is a space only after the question mark */
  const plus = (s) => /^[a-z][a-z\d+.-]*:\/\//i.test(s.trim()) ? s.replace(/\?[^#]*/, (q) => q.replace(/\+/g, " ")) : s.replace(/\+/g, " ");
  const strict = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  /* A lone half of an emoji cannot be encoded */
  const whole = (s) => s.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "\ufffd");
  /* Codes that are in the link already are kept, so %20 does not become %2520 */
  const link = (s) => encodeURI(s).replace(/%25([\da-f]{2})/gi, "%$1").replace(/%5B/gi, "[").replace(/%5D/gi, "]");

  function run() {
    const t = box.value, dec = dir.get() === "dec"; let bad = 0; PK.msg($("msg"), "");
    out.value = TK.lines(t).map((l) => { if (dec) { const d = decode(l); bad += d.bad; return d.r; } l = whole(l); if ($("how").value === "all") return link(l); const e = strict(l); return $("plus").checked ? e.replace(/%20/g, "+") : e; }).join("\n");
    $("info").textContent = t ? num(t.length) + " to " + num(out.value.length) + " characters" : ""; if (bad) PK.msg($("msg"), num(bad) + (bad === 1 ? " code is" : " codes are") + " broken and " + (bad === 1 ? "was" : "were") + " left as " + (bad === 1 ? "it is" : "they are") + ". The link may have been cut off."); split(dec || $("how").value === "all" ? t.trim() : "");
  }
  const one = (s) => { try { return decodeURIComponent(s.replace(/\+/g, " ")); } catch (e) { return s; } };
  function split(t) { const m = !/\s/.test(t) && /^((?:[a-z][a-z\d+.-]*:\/\/|\/|[\w-]+\.[\w.-]+)[^?#]*)\?([^#]*)(#.*)?$/i.exec(t); $("partsBox").hidden = !m || !m[2]; if ($("partsBox").hidden) return; base = m[1]; tail = m[3] || ""; items = m[2].split("&").filter(Boolean).map((p) => { const i = p.indexOf("="); return { k: one(i < 0 ? p : p.slice(0, i)), v: i < 0 ? null : one(p.slice(i + 1)) }; }); $("base").textContent = "Page: " + decode(base).r + (tail ? "   Place on the page: " + decode(tail).r : ""); table(); }
  function table() {
    const b = $("parts"); b.textContent = ""; items.forEach((p, i) => { const put = (key, name) => { const n = el("input", { type: "text", value: p[key] === null ? "" : p[key], ariaLabel: name, autocomplete: "off" }); n.oninput = () => { p[key] = n.value; make(); }; return n; }; b.append(el("tr", {}, el("td", {}, put("k", "Name " + (i + 1))), el("td", {}, put("v", "Value of " + p.k)), el("td", {}, el("button", { type: "button", className: "pk-x", textContent: "×", ariaLabel: "Remove " + p.k, onclick: () => { items.splice(i, 1); table(); } })))); }); make();
  }
  function make() { $("made").value = base + (items.length ? "?" + items.map((p) => strict(whole(p.k)) + (p.v === null ? "" : "=" + strict(whole(p.v)))).join("&") : "") + tail; $("clean").hidden = !items.some((p) => TRACK.test(p.k)); }
  function turn() { const d = dir.get() === "dec"; document.querySelector(".enc").hidden = d; document.querySelector('label[for="text"]').textContent = d ? "Encoded" : "Text or link"; document.querySelector('label[for="out"]').textContent = d ? "Decoded" : "Encoded"; $("plusT").textContent = d ? "Read + as a space" : "Write a space as +"; $("plus").checked = d; box.placeholder = d ? "https://bn.wikipedia.org/wiki/%E0%A6%A2%E0%A6%BE%E0%A6%95%E0%A6%BE" : "ঢাকা শহর"; how(); run(); }
  function how() { $("plus").parentNode.hidden = dir.get() === "enc" && $("how").value === "all"; }
  $("clean").onclick = () => { items = items.filter((p) => !TRACK.test(p.k)); table(); }; $("how").onchange = () => { how(); run(); }; $("plus").onchange = run;
  $("swap").onclick = () => { const t = out.value, d = dir.get() === "dec"; if (d) $("how").value = /^[a-z][a-z\d+.-]*:\/\//i.test(t) ? "all" : "part"; dir.set(d ? "enc" : "dec"); if (t) box.value = t; turn(); };
  TK.wire({ name: "links.txt" }); box.addEventListener("input", PK.debounce(run, 100)); turn();
})();
