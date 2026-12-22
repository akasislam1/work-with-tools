"use strict";
(function () {
  const { $, el } = PK, LIST = "https://cdn.jsdelivr.net/npm/bip39@3.1.0/src/wordlists/english.json", ALIKE = /[Il1|O0o]/g; let words = null, waiting = null, all = [], turn = 0;
  const RANGE = { mix: [8, 64, 16], words: [3, 10, 5], pin: [4, 12, 6] }, own = {}, kind = PK.seg($("kind"), () => { limits(); run(); });

  /* A fair random number from 0 to n - 1. Numbers from the uneven end are thrown away, so no letter comes more often than another. */
  const pool = new Uint32Array(256); let at = pool.length;
  function pick(n) { const top = Math.floor(4294967296 / n) * n; let v; do { if (at === pool.length) { crypto.getRandomValues(pool); at = 0; } v = pool[at]; pool[at++] = 0; } while (v >= top); return v % n; }

  function groups() { const g = []; if ($("up").checked) g.push("ABCDEFGHIJKLMNOPQRSTUVWXYZ"); if ($("low").checked) g.push("abcdefghijklmnopqrstuvwxyz"); if ($("dig").checked) g.push("0123456789"); if ($("sym").checked) g.push(Array.from(new Set($("set").value.replace(/[A-Za-z0-9\s]/g, ""))).join("")); return g.map((s) => Array.from($("clearer").checked ? s.replace(ALIKE, "") : s)).filter((s) => s.length); }
  /* The whole password is made again until each kind of letter is in it. This keeps every allowed password equally likely. */
  function mix(len, g) { const a = g.flat(); let p; do p = Array.from({ length: len }, () => a[pick(a.length)]); while (!g.every((s) => p.some((c) => s.includes(c)))); return p.join(""); }
  /* How many passwords are possible, as a power of 2. Those without one of the kinds are taken off. */
  function bitsOf(len, g) { const n = g.map((s) => s.length), a = n.reduce((x, y) => x + y, 0); let part = 0; for (let m = 0; m < 1 << n.length; m++) { let left = a, sign = 1; n.forEach((s, i) => { if (m >> i & 1) { left -= s; sign = -sign; } }); part += sign * Math.pow(left / a, len); } return len * Math.log2(a) + Math.log2(part); }
  function phrase(n) { const w = Array.from({ length: n }, () => words[pick(words.length)]).map((x) => $("cap").checked ? x[0].toUpperCase() + x.slice(1) : x); if ($("num").checked) w[pick(n)] += pick(10); return w.join($("sep").value); }

  function took(bits) { const s = Math.pow(2, bits - 1) / 1e10, u = [[60, "seconds", 1], [3600, "minutes", 60], [86400, "hours", 3600], [31557600, "days", 86400], [31557600e3, "years", 31557600], [31557600e6, "thousand years", 31557600e3], [31557600e9, "million years", 31557600e6]]; if (s < 1) return "less than a second"; const f = u.find((x) => s < x[0]); return f ? "about " + TK.num(Math.max(1, Math.round(s / f[2]))) + " " + (Math.round(s / f[2]) <= 1 ? f[1].replace(/s$/, "") : f[1]) : "more than a billion years"; }
  function limits() { const k = kind.get(), r = RANGE[k], l = $("len"); l.min = r[0]; l.max = r[1]; l.value = own[k] || r[2]; $("p-mix").hidden = k !== "mix"; $("p-words").hidden = k !== "words"; $("len-l").textContent = k === "words" ? "Words" : k === "pin" ? "Digits" : "Length"; }
  function paint(t) { $("out").textContent = ""; if (kind.get() !== "mix") { $("out").textContent = t; return; } (t.match(/[A-Za-z]+|[0-9]+|[^A-Za-z0-9]+/g) || []).forEach((p) => $("out").append(el("span", { className: /\d/.test(p) ? "d" : /[A-Za-z]/.test(p) ? "" : "s", textContent: p }))); }
  function none(t) { all = []; $("out").textContent = ""; $("list").textContent = ""; $("p-many").hidden = true; $("how").textContent = $("bits").textContent = $("time").textContent = ""; $("bar").style.width = "0"; PK.msg($("msg"), t, "err"); }

  async function run() {
    const my = ++turn, k = kind.get(), n = +$("len").value, many = +$("many").value; $("len-v").textContent = n; PK.msg($("msg"), ""); let bits, make;
    if (k === "mix") { const g = groups(); if (!g.length) return none("Choose at least one kind of letter."); make = () => mix(n, g); bits = bitsOf(n, g); }
    else if (k === "pin") { make = () => mix(n, [Array.from("0123456789")]); bits = n * Math.log2(10); }
    else { if (!words) { $("out").textContent = "Loading the words…"; try { waiting = waiting || fetch(LIST).then((r) => { if (!r.ok) throw 0; return r.json(); }); const w = await waiting; if (!Array.isArray(w) || w.length !== 2048) throw 0; words = w; } catch (e) { waiting = null; if (my === turn) none("The word list could not be downloaded. Check your internet connection and try again."); return; } if (my !== turn) return; } make = () => phrase(n); bits = n * 11 + ($("num").checked ? Math.log2(10 * n) : 0); }
    all = Array.from({ length: many }, make); paint(all[0]); $("p-many").hidden = many === 1; $("list").textContent = ""; if (many > 1) all.forEach((p) => { const b = el("button", { type: "button", textContent: p, title: "Click to copy" }); b.onclick = async () => { b.textContent = await TK.copy(p) ? "Copied" : "Could not copy"; setTimeout(() => { b.textContent = p; }, 1000); }; $("list").append(el("li", {}, b)); });
    const lv = k === "pin" ? ["Only for phones, cards and locks", "#ea8a3c"] : bits < 45 ? ["Weak", "#d92d20"] : bits < 60 ? ["Fair", "#ea8a3c"] : bits < 80 ? ["Strong", "#2fa36b"] : ["Very strong", "#14803f"]; $("how").textContent = lv[0]; $("bits").textContent = Math.floor(bits) + " bits"; $("bar").style.cssText = "width:" + Math.min(100, bits) + "%;background:" + lv[1]; $("time").textContent = "Time to guess with a very fast computer: " + took(bits) + ".";
  }
  $("len").addEventListener("input", () => { own[kind.get()] = $("len").value; run(); }); ["up", "low", "dig", "sym", "clearer", "sep", "cap", "num", "many"].forEach((i) => $(i).addEventListener("change", run)); $("set").addEventListener("input", run); $("again").onclick = run;
  CA.copier($("copy"), () => all[0]); CA.copier($("all"), () => all.join("\n")); $("save").onclick = () => TK.save(all.join("\n"), "passwords.txt"); limits(); run();
})();
