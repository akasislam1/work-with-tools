"use strict";
(function () {
  const { $, el } = PK, { num } = TK, SHAPE = /^[\da-f]{8}-?[\da-f]{4}-?[\da-f]{4}-?[\da-f]{4}-?[\da-f]{12}$/i;
  const ABOUT = { 4: "The usual choice.", 7: "Good for database keys.", 5: "Made from a name, not random.", 0: "Used to say “no ID”." };
  let one = "", turn = 0, lastMs = 0, seq = 0;
  const dash = (h) => h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20), hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(""), bytes = (u) => Uint8Array.from(u.replace(/-/g, "").match(/../g), (x) => parseInt(x, 16));
  const mark = (b, v) => { b[6] = (b[6] & 15) | (v << 4); b[8] = (b[8] & 63) | 128; return dash(hex(b.subarray(0, 16))); };
  const v4 = () => mark(crypto.getRandomValues(new Uint8Array(16)), 4);
  /* Several made in the same millisecond count up in the 12 bits after the time, so they stay in order (RFC 9562) */
  function v7() { const b = crypto.getRandomValues(new Uint8Array(16)); let t = Date.now(); if (t > lastMs) { lastMs = t; seq = ((b[6] & 7) << 8) | b[7]; } else if (++seq > 4095) { lastMs++; seq = 0; } t = lastMs; for (let i = 5; i >= 0; i--) { b[i] = t % 256; t = Math.floor(t / 256); } b[6] = seq >> 8; b[7] = seq & 255; return mark(b, 7); }
  async function v5(space, name) { const n = new TextEncoder().encode(name), a = new Uint8Array(16 + n.length); a.set(bytes(space)); a.set(n, 16); return mark(new Uint8Array(await crypto.subtle.digest("SHA-1", a)).slice(0, 16), 5); }
  function dress(u, solo) { if ($("bare").checked) u = u.replace(/-/g, ""); if ($("up").checked) u = u.toUpperCase(); const w = $("wrap").value; return solo || !w ? u : w[0] + u + w.slice(1); }
  const fix = (l) => /,$/.test($("wrap").value) && l.length ? l.join("\n").replace(/,$/, "") : l.join("\n");

  let list = [];
  function paint() { $("one").textContent = one ? dress(one, true) : "—"; $("copyOne").disabled = !one; $("out").value = fix(list.map((u) => dress(u))); }
  async function make() {
    const v = $("ver").value, me = ++turn; $("about").textContent = ABOUT[v]; $("v5").hidden = v !== "5"; $("manyRow").hidden = v === "5" || v === "0"; $("again").hidden = v === "5" || v === "0"; $("own").hidden = $("space").value !== "own"; PK.msg($("msg"), "");
    if (v === "0") { list = [dash("0".repeat(32))]; one = list[0]; return paint(); }
    if (v === "5") { const s = $("space").value === "own" ? $("own").value.trim().replace(/[{}]/g, "") : $("space").value; if (!SHAPE.test(s)) { one = ""; list = []; paint(); if (s) PK.msg($("msg"), "Your own UUID is not complete.", "err"); return; } const names = TK.lines($("names").value).map((x) => x.trim()).filter(Boolean).slice(0, 10000), r = await Promise.all(names.map((n) => v5(s, n))); if (me !== turn) return; list = r; one = r[0] || ""; return paint(); }
    const f = v === "7" ? v7 : v4, n = PK.clamp(Math.round(+$("many").value) || 1, 1, 10000); one = f(); list = Array.from({ length: n }, f); paint();
  }
  const WHAT = { 1: "time and computer", 2: "DCE security", 3: "from a name (MD5)", 4: "random", 5: "from a name (SHA-1)", 6: "time, in order", 7: "time in order, and random", 8: "made in its own way" };
  function check() {
    const t = $("test").value.trim().replace(/^urn:uuid:/i, "").replace(/^[{"'(]+|[}"',)]+$/g, ""), body = $("facts"), r = $("res"); body.textContent = ""; if (!t) return PK.msg(r, ""); const add = (k, v) => body.append(el("tr", {}, el("td", { textContent: k }), el("td", { textContent: v })));
    if (!SHAPE.test(t)) { const odd = /[^\da-f-]/i.exec(t), n = t.replace(/-/g, "").length; return PK.msg(r, "Not a UUID. " + (odd ? "The sign " + odd[0] + " cannot be in one." : n !== 32 ? "It has " + n + " letters and digits, and it needs 32." : "The hyphens are in the wrong places."), "err"); }
    const h = t.replace(/-/g, "").toLowerCase(), v = parseInt(h[12], 16), std = /[89ab]/.test(h[16]); if (/^0+$/.test(h)) return PK.msg(r, "This is the nil UUID, which means “no ID”.", "ok"); if (/^f+$/.test(h)) return PK.msg(r, "This is the max UUID, the highest one there is.", "ok");
    if (!std || !WHAT[v]) { PK.msg(r, "It has the right shape, but no known version. Some programs still accept it."); return add("Usual form", dash(h)); } PK.msg(r, "This is a valid UUID.", "ok"); add("Version", v + " (" + WHAT[v] + ")"); let ms = null; if (v === 7) ms = parseInt(h.slice(0, 12), 16); if (v === 1) ms = Number((BigInt("0x" + h.slice(13, 16) + h.slice(8, 12) + h.slice(0, 8)) - 122192928000000000n) / 10000n); if (v === 6) ms = Number((BigInt("0x" + h.slice(0, 12) + h.slice(13, 16)) - 122192928000000000n) / 10000n);
    if (ms !== null) { const d = new Date(ms); add("Made on", isNaN(d) ? "not a real time" : d.toLocaleString("en-GB", { dateStyle: "long", timeStyle: "medium" })); } add("Usual form", dash(h));
  }
  $("copyOne").onclick = async () => { const b = $("copyOne"); b.textContent = await TK.copy($("one").textContent) ? "Copied" : "Could not copy"; setTimeout(() => { b.textContent = "Copy"; }, 1400); }; $("again").onclick = make;
  TK.wire({ name: "uuid-list.txt" }); ["ver", "space", "many"].forEach((i) => $(i).addEventListener("change", make)); ["own", "names", "many"].forEach((i) => $(i).addEventListener("input", PK.debounce(make, 200))); ["up", "bare", "wrap"].forEach((i) => $(i).addEventListener("change", paint)); $("test").addEventListener("input", check); make();
})();
