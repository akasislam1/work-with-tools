"use strict";
(function () {
  const { $ } = PK, { num } = TK, box = $("text"), out = $("out"), dir = PK.seg($("dir"), turn), NAME = { ",": "commas", ";": "semicolons", "\t": "tabs", "|": "lines" };
  const SAMPLE = { c2j: 'name,phone,city,orders,paid\nরহিম,01712345678,Dhaka,12,true\n"Karim, Jr.",01812345678,"Khulna\nSadar",3,false', j2c: '[\n  {"name": "রহিম", "phone": "01712345678", "address": {"city": "Dhaka", "zip": 1207}, "tags": ["new", "vip"]},\n  {"name": "Karim", "phone": "01812345678", "address": {"city": "Khulna"}}\n]' };
  let kind = "";

  /* Reads quoted cells with commas, line breaks and "" inside */
  function read(t, sep) {
    const rows = []; let row = [], i = 0, open = 0; const n = t.length; if (t[0] === "\ufeff") i = 1;
    for (;;) {
      let s = ""; if (t[i] === '"') { const at = i; i++; for (;;) { const q = t.indexOf('"', i); if (q < 0) { open = open || t.slice(0, at).split("\n").length; s += t.slice(i); i = n; break; } s += t.slice(i, q); if (t[q + 1] === '"') { s += '"'; i = q + 2; } else { i = q + 1; break; } } }
      let z = i; while (z < n && t[z] !== sep && t[z] !== "\n" && t[z] !== "\r") z++; s += t.slice(i, z); i = z; row.push(s);
      if (i < n && t[i] === sep) { i++; continue; } rows.push(row); row = []; if (t[i] === "\r" && t[i + 1] === "\n") i++; i++; if (i >= n) break;
    } return { rows: rows.filter((r) => r.length > 1 || r[0].trim() !== ""), open };
  }
  /* The sign that gives the same number of columns in most rows */
  function guess(t) { let best = ",", top = 0; for (const s of ["\t", ",", ";", "|"]) { const r = read(t.slice(0, 20000), s).rows.slice(0, 50), w = r[0] ? r[0].length : 1; if (w < 2) continue; const score = r.filter((x) => x.length === w).length / r.length * 100 + Math.min(w, 20) / 10; if (score > top) { top = score; best = s; } } return best; }
  /* 007, +880 and numbers too long to be exact stay text */
  function type(s) { if (!$("types").checked) return s; const t = s.trim(); if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(t) && t.replace(/\D/g, "").length <= 15) return Number(t); if (/^true$/i.test(t)) return true; if (/^false$/i.test(t)) return false; return s; }

  function toJson(t) {
    const sep = $("sep").value === "auto" ? guess(t) : $("sep").value, r = read(t, sep), rows = r.rows, first = $("first").checked, shape = $("shape").value, wide = rows.reduce((a, x) => Math.max(a, x.length), 0); if (!rows.length) return { text: "", info: "" }; const warn = [];
    if (r.open) warn.push("A quote that starts on line " + num(r.open) + " is never closed, so the rows after it may be wrong."); const odd = rows.findIndex((x) => x.length !== rows[0].length); if (odd > 0) warn.push("Row " + num(odd + 1) + " has " + num(rows[odd].length) + (rows[odd].length === 1 ? " column" : " columns") + ", but the first row has " + num(rows[0].length) + ".");
    let data, count = rows.length; if (shape === "arr") data = rows.map((x, i) => x.map((c) => first && !i ? c : type(c))); else {
      const used = new Set(), again = [], keys = Array.from({ length: wide }, (_, i) => { let k = first ? (rows[0][i] || "").trim() : ""; const base = k = k || "column" + (i + 1); let n = 2; while (used.has(k)) k = base + "_" + n++; if (k !== base) again.push(base); used.add(k); return k; }); if (again.length) warn.push("The name " + again[0] + " is used for more than one column, so a number was added.");
      const body = first ? rows.slice(1) : rows; count = body.length; data = body.map((x) => { const o = Object.create(null); keys.forEach((k, i) => { o[k] = x[i] === undefined ? "" : type(x[i]); }); return o; }); if (keys.some((k) => /^(?:0|[1-9]\d*)$/.test(k))) warn.push("Column names that are numbers come first in each object.");
    } return { text: shape === "nl" ? data.map((x) => JSON.stringify(x)).join("\n") : shape === "arr" ? "[\n" + data.map((x) => "  " + JSON.stringify(x)).join(",\n") + "\n]" : JSON.stringify(data, null, 2), info: num(count) + (count === 1 ? " row, " : " rows, ") + num(wide) + (wide === 1 ? " column" : " columns") + ($("sep").value === "auto" && wide > 1 ? ". Columns are separated by " + NAME[sep] : ""), warn };
  }
  function toCsv(t) {
    let safe = false, d; t = t.replace(/^\ufeff/, ""); /* long numbers are read as text, so no digit changes */ const src = t.replace(/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, (m) => m[0] !== '"' && m.replace(/\D/g, "").length > 15 ? (safe = true, '"' + m + '"') : m);
    try { JSON.parse(t); d = JSON.parse(safe ? src : t); } catch (e) { const l = t.trim().split(/\r?\n/).filter((x) => x.trim()); try { if (l.length < 2) throw e; d = l.map((x) => JSON.parse(x)); } catch (x) { throw new Error("This is not valid JSON."); } }
    if (d && !Array.isArray(d) && typeof d === "object") { const lists = Object.keys(d).filter((k) => Array.isArray(d[k]) && d[k].length && d[k].every((x) => x && typeof x === "object")); if (lists.length === 1) d = d[lists[0]]; else d = [d]; } if (!Array.isArray(d)) d = [d]; if (!d.length) return { text: "", info: "The list is empty." };
    const flat = (o, p, r) => { Object.keys(o).forEach((k) => { const v = o[k], n = p ? p + "." + k : k; if (v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length) flat(v, n, r); else r.set(n, Array.isArray(v) ? v.every((x) => x === null || typeof x !== "object") ? v.join(", ") : JSON.stringify(v) : v && typeof v === "object" ? "" : v); }); return r; };
    const sep = $("sep").value === "auto" ? "," : $("sep").value, cell = (v) => { const s = v === null || v === undefined ? "" : String(v); return s.includes(sep) || /["\r\n]|^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; let rows, cols;
    if (d.every(Array.isArray)) { rows = d.map((r) => r.map((v) => cell(v && typeof v === "object" ? JSON.stringify(v) : v)).join(sep)); cols = d.reduce((a, r) => Math.max(a, r.length), 0); return { text: rows.join("\n"), info: num(rows.length) + " rows, " + num(cols) + " columns" }; }
    const list = d.map((x) => x && typeof x === "object" && !Array.isArray(x) ? flat(x, "", new Map()) : new Map([["value", Array.isArray(x) ? JSON.stringify(x) : x]])), keys = [...new Set(list.flatMap((m) => [...m.keys()]))]; return { text: [keys.map(cell).join(sep)].concat(list.map((m) => keys.map((k) => cell(m.get(k))).join(sep))).join("\n"), info: num(list.length) + (list.length === 1 ? " row, " : " rows, ") + num(keys.length) + (keys.length === 1 ? " column" : " columns") };
  }
  function run() {
    const t = box.value; out.value = ""; $("info").textContent = ""; PK.msg($("msg"), ""); if (!t.trim()) return; const c = dir.get() === "c2j"; kind = c ? ($("shape").value === "nl" ? "jsonl" : "json") : "csv";
    if (c && /^\s*[[{]\s*["{[\]}]/.test(t)) { try { JSON.parse(t); return PK.msg($("msg"), "This is JSON already. To make a CSV from it, choose “JSON to CSV”."); } catch (e) { /* only looks like JSON */ } }
    try { const r = c ? toJson(t) : toCsv(t); out.value = r.text; $("info").textContent = r.info; if (r.warn && r.warn.length) PK.msg($("msg"), r.warn.join(" ")); } catch (e) { PK.msg($("msg"), e.message, "err"); if (!c) $("msg").append(" ", PK.el("a", { href: "/json-formatter/", textContent: "Find the mistake with JSON Formatter" })); }
  }
  function turn() { const c = dir.get() === "c2j"; document.querySelectorAll(".c2j").forEach((n) => { n.hidden = !c; }); document.querySelector('label[for="text"]').textContent = c ? "CSV" : "JSON"; document.querySelector('label[for="out"]').textContent = c ? "JSON" : "CSV"; $("sep").options[0].textContent = c ? "Find it for me" : "Usual (comma)"; box.placeholder = SAMPLE[dir.get()]; run(); }
  $("sample").onclick = () => { box.value = SAMPLE[dir.get()]; run(); };
  $("save").onclick = () => { if (!out.value) return; if (kind === "csv") PK.download(new Blob(["\ufeff", out.value.replace(/\r?\n/g, "\r\n")], { type: "text/csv" }), "data.csv"); else PK.download(new Blob([out.value], { type: "application/json" }), "data." + kind); };
  TK.wire(); box.addEventListener("input", PK.debounce(run, 200)); ["sep", "shape", "first", "types"].forEach((i) => $(i).addEventListener("change", run)); turn();
})();
