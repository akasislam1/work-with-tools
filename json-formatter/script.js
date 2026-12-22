"use strict";
(function () {
  const { $, el } = PK, { num } = TK, box = $("text"), out = $("out"), mode = PK.seg($("mode"), run);
  const SAMPLE = '{"order":90071992547409931,"customer":{"name":"রহিম","city":"Dhaka"},"items":[{"name":"Shirt","price":850.00,"size":["M","L"]},{"name":"Cap","price":250,"size":[]}],"paid":true,"note":null}';
  const SHOW = 300000; // more than this is slow to draw, so only the start is shown
  let result = "", root = null;

  /* Reads JSON into {t:"o"|"a"|"s"|"n"|"w", v}. Numbers and text are kept as they were written, so long numbers do not change. With loose on, common mistakes are accepted. */
  function parse(src, loose) {
    let i = 0; const fixes = new Set(), twice = []; const END = src.length, fail = (m, at) => { const e = new Error(m); e.at = at === undefined ? i : at; throw e; };
    const WORD = { true: "true", false: "false", null: "null" }, PY = { True: "true", False: "false", None: "null", undefined: "null", NaN: "null", TRUE: "true", FALSE: "false", NULL: "null" }, OPEN = { '"': /"/, "'": /'/, "“": /[”“]/, "”": /[”“]/, "‘": /[’‘]/, "`": /`/ };
    function gap() {
      for (;;) { const c = src[i]; if (c === " " || c === "\n" || c === "\r" || c === "\t") i++; else if (c === "\ufeff" && !i) i++; else if (loose && /\s/.test(c || "")) i++;
        else if (loose && (c === "#" || (c === "/" && src[i + 1] === "/"))) { while (i < END && src[i] !== "\n") i++; fixes.add("comments"); } else if (loose && c === "/" && src[i + 1] === "*") { const z = src.indexOf("*/", i + 2); if (z < 0) fail("This comment does not end."); i = z + 2; fixes.add("comments"); } else return; }
    }
    function text() {
      const q = src[i], start = i; if (q !== '"' && !(loose && OPEN[q])) fail("Text must start with a double quote."); if (q !== '"') fixes.add("quotes"); const close = OPEN[q]; let s = '"'; i++;
      for (;;) {
        if (i >= END) fail("This text has no closing quote.", start); const c = src[i];
        if (close.test(c)) { i++; return s + '"'; }
        if (c === "\\") { const n = src[i + 1]; if (n === "u") { if (!/^[\da-f]{4}$/i.test(src.substr(i + 2, 4))) fail("\\u needs four letters or digits from 0 to 9 and A to F."); s += src.substr(i, 6); i += 6; } else if (n !== undefined && '"\\/bfnrt'.includes(n)) { s += c + n; i += 2; } else if (loose) { s += n === "'" || n === "`" ? n : "\\\\"; i += n === "'" || n === "`" ? 2 : 1; fixes.add("backslashes"); } else fail("A \\ inside text must be written as \\\\."); continue; }
        if (c < " ") { if (!loose) fail(c === "\n" || c === "\r" ? "This text has no closing quote on its line. A new line inside text is written as \\n." : "A tab inside text must be written as \\t.", c === "\t" ? i : start); s += JSON.stringify(c).slice(1, -1); fixes.add("line breaks in text"); i++; continue; }
        s += c === '"' ? '\\"' : c; i++;
      }
    }
    function value(depth) {
      if (depth > 2000) fail("There are too many levels inside each other."); gap(); if (i >= END) fail("The JSON ends too early. A value is missing."); const c = src[i];
      if (c === "{" || c === "[") {
        const list = [], obj = c === "{", start = i, seen = obj && new Set(), shut = obj ? "}" : "]"; i++; gap(); if (src[i] === shut) { i++; return { t: obj ? "o" : "a", v: list }; }
        for (;;) {
          gap(); if (i >= END) fail("This " + c + " is never closed with " + shut + ".", start);
          if (src[i] === shut) { if (!loose) fail("There is a comma before " + shut + " with nothing after it."); fixes.add("commas"); i++; break; } if (src[i] === "," && loose) { i++; fixes.add("commas"); continue; }
          if (obj) {
            let k; const at = i; if (src[i] === '"' || (loose && OPEN[src[i]])) k = text(); else { const m = /^[\p{L}\p{N}_$][\p{L}\p{M}\p{N}_$-]*/u.exec(src.slice(i, i + 300)); if (!loose || !m) fail(m ? "The name " + m[0].slice(0, 30) + " needs double quotes." : src[i] === "'" ? "Use double quotes, not single quotes." : "A name in double quotes should be here."); k = JSON.stringify(m[0]); i += m[0].length; fixes.add("names without quotes"); }
            if (seen.has(k)) twice.push([k, at]); seen.add(k); gap(); if (src[i] !== ":") fail("A : is missing after " + k.slice(0, 40) + "."); i++; list.push([k, value(depth + 1)]);
          } else list.push(value(depth + 1));
          gap(); if (src[i] === ",") { i++; continue; } if (src[i] === shut) { i++; break; } if (i >= END) fail("This " + c + " is never closed with " + shut + ".", start); if (loose && /["'“‘{[\p{L}\p{N}_$-]/u.test(src[i])) { fixes.add("commas"); continue; } fail(src[i] === "}" || src[i] === "]" ? "This " + src[i] + " should be " + shut + "." : "A comma or " + shut + " is missing here.");
        } return { t: obj ? "o" : "a", v: list };
      }
      if (c === '"' || (loose && OPEN[c])) return { t: "s", v: text() };
      const n = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?(?![\w.])/.exec(src.slice(i, i + 5000)); if (n) { i += n[0].length; return { t: "n", v: n[0] }; }
      const w = /^[-+\w.$]+/.exec(src.slice(i, i + 300)); if (w && WORD[w[0]]) { i += w[0].length; return { t: "w", v: w[0] }; }
      if (loose && w && PY[w[0]]) { i += w[0].length; fixes.add("True, False and None"); return { t: "w", v: PY[w[0]] }; } if (loose && w) { const f = w[0].replace(/^\+/, "").replace(/^(-?)0+(?=\d)/, "$1").replace(/^(-?)\./, "$10.").replace(/\.(?=$|e)/i, ""); if (/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(f)) { i += w[0].length; fixes.add("numbers"); return { t: "n", v: f }; } i += w[0].length; fixes.add("text without quotes"); return { t: "s", v: JSON.stringify(w[0]) }; }
      fail(c === "'" ? "Use double quotes, not single quotes." : c === "/" || c === "#" ? "JSON cannot hold comments." : w && /^[-+.\d]/.test(w[0]) ? "The number " + w[0].slice(0, 30) + " is not written in a way JSON allows." : w ? "The word " + w[0].slice(0, 30) + " needs double quotes. Only true, false and null go without." : c === "," || c === "}" || c === "]" ? "A value is missing before " + c + "." : "A value should be here.");
    }
    const v = value(0); gap(); if (loose && src[i] === ";") { i++; gap(); } if (i < END) fail("The JSON is already complete, but there is more text after it."); return { v, fixes: [...fixes], twice };
  }
  const order = (l) => $("sort").checked ? l.slice().sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0) : l;
  function write(n, step) {
    const o = [], nl = step === null ? "" : "\n", co = step === null ? ":" : ": ";
    (function go(x, pad) { if (x.t !== "o" && x.t !== "a") return o.push(x.v); const obj = x.t === "o", l = obj ? order(x.v) : x.v; if (!l.length) return o.push(obj ? "{}" : "[]"); const p = step === null ? "" : pad + step; o.push((obj ? "{" : "[") + nl); l.forEach((e, k) => { o.push(p); if (obj) { o.push(e[0] + co); go(e[1], p); } else go(e, p); o.push((k < l.length - 1 ? "," : "") + nl); }); o.push((step === null ? "" : pad) + (obj ? "}" : "]")); })(n, ""); return o.join("");
  }
  function count(n) { let keys = 0, deep = 0; const st = [[n, 1]]; while (st.length) { const [x, d] = st.pop(); if (d > deep) deep = d; if (x.t === "o") { keys += x.v.length; x.v.forEach((e) => st.push([e[1], d + 1])); } else if (x.t === "a") x.v.forEach((e) => st.push([e, d + 1])); } return { keys, deep }; }

  /* The tree is filled in only where it is opened, so large files stay quick */
  function branch(key, n, open) {
    const name = key === null ? "" : el("span", { className: "k", textContent: key }); if (n.t !== "o" && n.t !== "a") return el("div", {}, name, key === null ? "" : ": ", el("span", { className: n.t === "s" ? "s" : "n", textContent: n.v }));
    const obj = n.t === "o", l = obj ? order(n.v) : n.v, d = el("details", {}, el("summary", {}, name, key === null ? "" : ": ", el("span", { className: "c", textContent: obj ? "{ " + num(l.length) + (l.length === 1 ? " key }" : " keys }") : "[ " + num(l.length) + (l.length === 1 ? " item ]" : " items ]") }))); let at = 0;
    const more = () => { l.slice(at, at + 200).forEach((e, i) => d.append(obj ? branch(e[0], e[1]) : branch(String(at + i), e))); at += 200; if (at < l.length) { const b = el("button", { type: "button", className: "pk-btn sm", textContent: "Show more (" + num(l.length - at) + " left)", onclick: () => { b.remove(); more(); } }); d.append(b); } };
    const fill = () => { if (d.open && !at) more(); }; d.addEventListener("toggle", fill); if (open) { d.open = true; fill(); } return d;
  }
  function run() {
    const t = box.value, m = $("msg"); $("fix").hidden = true; result = ""; root = null; $("tree").hidden = mode.get() !== "tree"; out.hidden = !$("tree").hidden; $("tree").textContent = ""; if (!t.trim()) { out.value = ""; $("info").textContent = ""; return PK.msg(m, ""); }
    let r; try { r = parse(t, false); } catch (e) {
      out.value = ""; $("info").textContent = ""; const at = e.at === undefined ? 0 : Math.min(e.at, t.length), before = t.slice(0, at).split("\n"), line = before.length, col = before[line - 1].length + 1, full = t.split("\n")[line - 1].replace(/\r$/, "").replace(/\t/g, " "), from = Math.max(0, col - 40);
      PK.msg(m, "Line " + num(line) + ", character " + num(col) + ": " + (e.at === undefined ? "This JSON could not be read." : e.message), "err"); m.append(el("div", { className: "jf-err", textContent: full.slice(from, from + 90) + "\n" + " ".repeat(col - 1 - from) + "^" })); try { parse(t, true); $("fix").hidden = false; } catch (x) { /* not one of the common mistakes */ } return;
    }
    root = r.v; const step = mode.get() === "min" ? null : $("tab").value === "t" ? "\t" : " ".repeat(+$("tab").value); result = write(root, step); if (mode.get() === "tree") $("tree").append(branch(null, root, true)); out.value = result.length > SHOW ? result.slice(0, SHOW) + "\n…" : result;
    const c = count(root), size = (s) => PK.fmtSize(new Blob([s]).size); $("info").textContent = num(c.keys) + (c.keys === 1 ? " key, " : " keys, ") + num(c.deep) + (c.deep === 1 ? " level, " : " levels, ") + size(t) + " to " + size(result) + (result.length > SHOW && mode.get() !== "tree" ? ". Only the start is shown. Copy and Save give all of it." : "");
    if (r.twice.length) PK.msg(m, "The JSON is valid, but the name " + r.twice[0][0].slice(0, 40) + " is used twice in one place (line " + num(t.slice(0, r.twice[0][1]).split("\n").length) + "). Most programs keep only the last one."); else PK.msg(m, "The JSON is valid.", "ok");
  }
  $("fix").onclick = () => { const r = parse(box.value, true); box.value = write(r.v, "  "); run(); PK.msg($("msg"), "Repaired: " + (r.fixes.join(", ") || "small mistakes") + ". Check that the data is still right.", "ok"); };
  $("sample").onclick = () => { box.value = SAMPLE; run(); };
  $("save").onclick = () => { if (result) PK.download(new Blob([result], { type: "application/json" }), "data.json"); };
  document.querySelector('[data-do="copy"]').addEventListener("click", (e) => { if (result.length <= SHOW) return; e.stopImmediatePropagation(); const b = e.currentTarget; TK.copy(result).then((ok) => { b.textContent = ok ? "Copied" : "Could not copy"; setTimeout(() => { b.textContent = "Copy"; }, 1600); }); });
  TK.wire(); box.addEventListener("input", PK.debounce(run, 200)); $("tab").addEventListener("change", run); $("sort").addEventListener("change", run);
})();
