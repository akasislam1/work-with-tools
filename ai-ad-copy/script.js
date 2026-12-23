"use strict";
(function () {
  const { $ } = PK, W = WRITE, v = (id) => $(id).value.trim(); AI.init(); W.langs($("lang"), "Bangla"); W.remember("wt_ad", ["net", "lang", "tone"]);
  /* Google Ads limits and the lengths that Meta advises, checked in December 2026 */
  const NET = {
    google: { say: "Google search ads (responsive search ads). No exclamation marks in headlines, no words all in capitals, and every headline works alone", parts: [["headlines", "Headlines", 15, 30], ["descriptions", "Descriptions", 4, 90]] },
    meta: { say: "Facebook and Instagram ads. Do not speak about personal traits of the reader, such as health, money problems, religion or age, because Meta rejects that", parts: [["texts", "Main texts", 4, 150], ["headlines", "Headlines", 6, 27], ["descriptions", "Descriptions under the headline", 3, 30]] }
  };
  AI.task($("go"), async (j) => {
    const g = $("net").value === "google", N = NET[$("net").value], tell = (t) => W.stat(t || "Writing…"); tell();
    const system = "You write advertising texts in " + W.lang($("lang").value) + ". " + W.TRUE + " No false urgency and no claims such as best or number one unless the user says so. Tone: " + { clear: "clear and direct", friendly: "friendly", bold: "bold and short", premium: "elegant" }[$("tone").value] + ".";
    const d = await AI.ask({ json: true, system, text: ["What is advertised: " + v("what"), v("offer") ? "Offer: " + v("offer") : "", v("who") ? "For: " + v("who") : "", v("keys") ? "Search words to use: " + v("keys") : "", "Write texts for " + N.say + ". Each text says something different: use, price or offer if given, trust, and what to do next.", "Answer with one JSON object:", ...N.parts.map(([k, , n, max]) => '"' + k + '": ' + n + " texts, each at most " + max + " letters with spaces. Count them.")].filter(Boolean).join("\n\n") }, j, tell);
    const got = N.parts.map(([k, , n]) => W.list(d[k]).map((t) => g && k === "headlines" ? t.replace(/\s*!+/g, "") : t).slice(0, n)); if (!got[0].length) throw W.bad();
    /* AI counts letters badly, so texts that are too long are sent back once */
    const long = []; got.forEach((L, a) => L.forEach((t, b) => { if (W.letters(t) > N.parts[a][3]) long.push([a, b]); }));
    if (long.length) { tell("Making long texts shorter…"); const q = {}; long.forEach(([a, b], i) => { q[i + 1] = { text: got[a][b], letters: Math.floor(N.parts[a][3] * 0.85) }; }); try { const r = await AI.ask({ json: true, system, text: 'Make each text shorter, so that it has at most the given number of letters with spaces. Drop words rather than cutting them. Answer with one JSON object with the same numbers as keys and the new text as value.\n\n' + JSON.stringify(q) }, j, (t) => tell(t || "Making long texts shorter…")); long.forEach(([a, b], i) => { const t = r[i + 1], s = W.clean(t && typeof t === "object" ? t.text : t); if (s && W.letters(s) < W.letters(got[a][b])) got[a][b] = s; }); } catch (e) { if (j.stopped) throw e; } }
    const C = N.parts.map(([, label, , max], i) => got[i].length ? W.rows({ label, items: got[i], max }) : null), over = got.flatMap((L, a) => L.filter((t) => W.letters(t) > N.parts[a][3])).length, first = C.find(Boolean);
    first.firstChild.append(W.button("CSV", () => { const R = [["Type", "Text", "Letters"]]; C.forEach((c, i) => { if (c) c.all().forEach((t) => R.push([N.parts[i][1], t, W.letters(t)])); }); W.csv(R, "ad-texts.csv"); })); W.put(C, over ? "Done. The red " + (over > 1 ? "ones are" : "one is") + " still too long. Shorten " + (over > 1 ? "them" : "it") + " by hand." : "Done. Check that every promise is true.");
  }, { can: () => W.need("what", "Write what you want to advertise first."), end: W.idle });
})();
