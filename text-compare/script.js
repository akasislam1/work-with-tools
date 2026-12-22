"use strict";
(function () {
  const { $, el } = PK, LIB = "https://cdn.jsdelivr.net/npm/diff@9.0.0/dist/diff.min.js", view = PK.seg($("view"), draw), S = { rows: [], a: "", b: "", at: -1, n: 0 };
  const fold = (s) => { let x = s.normalize("NFC"); if ($("space").checked) x = x.replace(/\s+/g, " ").trim(); return $("case").checked ? x.toLowerCase() : x; };
  const TOK = /[\p{L}\p{N}\p{M}\u200c\u200d_'’]+|\s+|[^\p{L}\p{N}\p{M}\s]/gu, tokens = (s) => s.match(TOK) || [];

  /* The changed words inside two lines that belong together. null when they have too little in common. */
  function inside(a, b) {
    const x = tokens(a), y = tokens(b); if (x.length + y.length > 4000) return null; const eq = (p, q) => (/^\s+$/.test(p) && /^\s+$/.test(q) && $("space").checked) || ($("case").checked ? p.normalize("NFC").toLowerCase() === q.normalize("NFC").toLowerCase() : p.normalize("NFC") === q.normalize("NFC"));
    const d = Diff.diffArrays(x, y, { comparator: eq, timeout: 300 }); if (!d) return null; let same = 0, all = 0; const L = [], R = []; let i = 0, j = 0;
    d.forEach((p) => { const n = p.value.length; if (p.added) { R.push([y.slice(j, j + n).join(""), 1]); j += n; } else if (p.removed) { L.push([x.slice(i, i + n).join(""), 1]); i += n; } else { const l = x.slice(i, i + n).join(""), r = y.slice(j, j + n).join(""); same += l.replace(/\s/g, "").length * 2; L.push([l, 0]); R.push([r, 0]); i += n; j += n; } });
    all = (a + b).replace(/\s/g, "").length; return { L, R, near: all ? same / all : 1 };
  }
  /* Lines first. Then, inside a changed block, each old line is put beside the new line that is most like it. */
  function pair(del, add, rows) {
    const score = del.length * add.length <= 400 ? del.map((d) => add.map((a) => inside(d.t, a.t))) : null, n = del.length, m = add.length;
    if (!score) { for (let i = 0; i < Math.max(n, m); i++) { const d = del[i], a = add[i], w = d && a ? inside(d.t, a.t) : null; if (w && w.near > 0.35) rows.push({ k: "mod", l: d, r: a, w }); else { if (d) rows.push({ k: "del", l: d }); if (a) rows.push({ k: "add", r: a }); } } return; }
    const T = Array.from({ length: n + 1 }, () => new Float64Array(m + 1)), v = (i, j) => { const w = score[i][j]; return w && w.near > 0.35 ? w.near : -1; };
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) { const q = v(i, j); T[i][j] = Math.max(T[i + 1][j], T[i][j + 1], q > 0 ? q + T[i + 1][j + 1] : 0); }
    let i = 0, j = 0; while (i < n || j < m) { if (i < n && j < m) { const q = v(i, j); if (q > 0 && T[i][j] === q + T[i + 1][j + 1]) { rows.push({ k: "mod", l: del[i], r: add[j], w: score[i][j] }); i++; j++; continue; } if (T[i][j] === T[i + 1][j]) { rows.push({ k: "del", l: del[i++] }); continue; } rows.push({ k: "add", r: add[j++] }); } else if (i < n) rows.push({ k: "del", l: del[i++] }); else rows.push({ k: "add", r: add[j++] }); }
  }
  async function run() {
    const my = ++S.n, a = $("a").value, b = $("b").value; if (!a && !b) { $("result").hidden = true; return; } PK.msg($("msg"), ""); 
    try { await PK.loadScript(LIB); } catch (e) { return PK.msg($("msg"), e.message, "err"); } if (my !== S.n) return;
    const x = a === "" ? [] : TK.lines(a), y = b === "" ? [] : TK.lines(b), fx = x.map(fold), fy = y.map(fold), skip = $("blank").checked;
    const ix = x.map((_, i) => i).filter((i) => !skip || x[i].trim()), iy = y.map((_, i) => i).filter((i) => !skip || y[i].trim()), d = Diff.diffArrays(ix.map((i) => fx[i]), iy.map((i) => fy[i]), { timeout: 8000 });
    if (!d) return PK.msg($("msg"), "These texts are very long and very different, so the comparison takes too long. Compare smaller parts.", "err");
    const rows = []; let i = 0, j = 0, del = [], add = []; const L = (k) => ({ n: ix[k] + 1, t: x[ix[k]] }), R = (k) => ({ n: iy[k] + 1, t: y[iy[k]] }), flush = () => { if (del.length || add.length) pair(del, add, rows); del = []; add = []; };
    d.forEach((p) => { const n = p.value.length; if (p.removed) for (let k = 0; k < n; k++) del.push(L(i++)); else if (p.added) for (let k = 0; k < n; k++) add.push(R(j++)); else { flush(); for (let k = 0; k < n; k++) rows.push({ k: "same", l: L(i++), r: R(j++) }); } }); flush();
    S.rows = rows; S.a = a; S.b = b; draw();
  }
  function draw() {
    const rows = S.rows, box = $("diff"), side = view.get() === "side", c = { same: 0, del: 0, add: 0, mod: 0 }; rows.forEach((r) => c[r.k]++); $("result").hidden = !rows.length; if (!rows.length) return;
    let near = 0, all = 0; rows.forEach((r) => { const n = ((r.l ? r.l.t : "") + (r.r ? r.r.t : "")).replace(/\s/g, "").length; all += n; near += n * (r.k === "same" ? 1 : r.k === "mod" ? r.w.near : 0); }); const alike = !c.del && !c.add && !c.mod;
    $("sum").textContent = alike ? "The two texts are the same." : "Alike: " + Math.min(99, Math.floor(all ? near / all * 100 : 0)) + "%. Changed lines: " + TK.num(c.mod) + ". Removed: " + TK.num(c.del) + ". Added: " + TK.num(c.add) + "."; $("sum").className = "pk-msg" + (alike ? " ok" : ""); $("jump").hidden = alike; $("get").hidden = alike;
    box.textContent = ""; box.className = "tc-diff " + (side ? "side" : "one"); S.at = -1; const f = document.createDocumentFragment(), text = (p, cls) => { const s = el("span", { className: "tx" }); (p || []).forEach(([t, on]) => s.append(on ? el(cls === "del" ? "del" : "ins", { textContent: t }) : t)); return s; };
    const cell = (x, parts, cls) => el("div", { className: "c " + (x ? cls : "no") }, el("span", { className: "n", textContent: x ? x.n : "" }), x ? text(parts || [[x.t, 0]], cls) : el("span", { className: "tx" })), only = $("only").checked; let gap = 0, block = false, shown = 0;
    const fold = () => { if (gap) f.append(el("div", { className: "gap", textContent: gap + (gap === 1 ? " equal line" : " equal lines") })); gap = 0; };
    rows.forEach((r, i) => {
      if (r.k === "same") { block = false; const by = (k) => rows[k] && rows[k].k !== "same"; if ((only && !(by(i - 1) || by(i + 1) || by(i - 2) || by(i + 2))) || shown > 6000) { gap++; return; } } else if (shown > 6000) { gap++; return; } fold(); shown++; const L = r.w && r.w.L, R = r.w && r.w.R, row = el("div", { className: "r" }); if (r.k !== "same" && !block) { row.dataset.jump = 1; block = true; }
      if (side) row.append(cell(r.l, L, r.k === "same" ? "" : "del"), cell(r.r, R, r.k === "same" ? "" : "ins")); else if (r.k === "same") row.append(cell(r.r, null, "")); else { if (r.l) row.append(cell(r.l, L, "del")); if (r.r) row.append(cell(r.r, R, "ins")); } f.append(row);
    }); if (shown > 6000 && gap) { f.append(el("div", { className: "gap", textContent: "The text is long, so " + TK.num(gap) + " more lines are not shown. Download the changes to see all of them." })); gap = 0; } fold(); box.append(f); $("pos").textContent = box.querySelectorAll("[data-jump]").length + " places";
  }
  function jump(d) { const all = $("diff").querySelectorAll("[data-jump]"); if (!all.length) return; if (all[S.at]) all[S.at].classList.remove("at"); S.at = (S.at + d + all.length) % all.length; if (S.at < 0) S.at = 0; const x = all[S.at], b = $("diff"); x.classList.add("at"); b.scrollTop += x.getBoundingClientRect().top - b.getBoundingClientRect().top - 60; $("pos").textContent = S.at + 1 + " of " + all.length; }
  $("next").addEventListener("click", () => jump(1)); $("prev").addEventListener("click", () => jump(-1));
  $("swap").addEventListener("click", () => { const t = $("a").value; $("a").value = $("b").value; $("b").value = t; run(); }); $("get").addEventListener("click", () => TK.save(Diff.createTwoFilesPatch("first text", "second text", S.a.replace(/\r\n?/g, "\n"), S.b.replace(/\r\n?/g, "\n"), "", "", { context: 3 }), "changes.txt"));
  TK.wire(); const later = PK.debounce(run, 250); $("a").addEventListener("input", later); $("b").addEventListener("input", later); ["case", "space", "blank"].forEach((i) => $(i).addEventListener("change", run)); $("only").addEventListener("change", draw);
})();
