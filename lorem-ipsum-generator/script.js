"use strict";
(function () {
  const { $ } = PK, unit = PK.seg($("unit"), changed), lang = PK.seg($("lang"), changed), DEF = { para: 3, sent: 5, word: 50, list: 6 }, MAX = { para: 100, sent: 500, word: 10000, list: 200 };
  const LATIN = "ad adipiscing aliqua aliquam aliquet amet ante arcu at auctor augue bibendum blandit commodo condimentum congue consectetur consequat convallis cras cum curabitur cursus dapibus diam dictum dignissim dolor donec dui duis egestas eget eleifend elementum elit enim erat eros est et etiam eu euismod facilisis fames faucibus felis fermentum feugiat fringilla fusce gravida habitant iaculis id imperdiet in integer interdum ipsum justo lacinia lacus laoreet lectus leo libero ligula lobortis lorem luctus maecenas magna malesuada massa mattis mauris metus mi molestie mollis morbi nam nec neque nibh nisi nisl non nulla nunc odio orci ornare pellentesque pharetra placerat porta porttitor posuere praesent pretium primis proin pulvinar purus quam quis quisque rhoncus risus rutrum sagittis sapien scelerisque sed sem semper senectus sit sodales sollicitudin suscipit tellus tempor tempus tincidunt tortor tristique turpis ullamcorper ultrices urna ut varius vehicula vel velit venenatis vestibulum vitae vivamus viverra volutpat vulputate".split(" ");
  /* Bangla and English are put together from parts that fit, so each sentence reads like a real one */
  const BN = {
    when: ["সকালে", "বিকেলে", "সন্ধ্যায়", "প্রতিদিন", "ছুটির দিনে", "বৃষ্টির পরে", "শীতের সকালে", "কাজ শেষে", "মাঝে মাঝে", "গত সপ্তাহে", "ভোরবেলা", "দুপুরের আগে"], who: ["ছেলেটি", "মেয়েটি", "গ্রামের মানুষ", "আমার বন্ধু", "শিক্ষক", "দোকানদার", "ছোট বোন", "প্রতিবেশী", "একজন পথিক", "লেখক", "মাঝি", "কৃষক"],
    where: ["নদীর ধারে", "বাজারের পাশে", "পুরোনো বাড়িতে", "বড় গাছের নিচে", "শহরের মাঝখানে", "স্কুলের মাঠে", "খোলা ছাদে", "রাস্তার মোড়ে", "ছোট ঘরটিতে", "পুকুর পাড়ে"], what: ["গল্প করে", "বই পড়ে", "গান শোনে", "চা খায়", "ছবি আঁকে", "হেঁটে বেড়ায়", "কাজ করে", "সবার সঙ্গে কথা বলে", "আকাশের দিকে তাকিয়ে থাকে", "নতুন কিছু শেখে", "চুপচাপ বসে থাকে", "ফুলের যত্ন নেয়"],
    also: ["আকাশে তখন সাদা মেঘ ভেসে যায়", "চারদিকে নরম আলো ছড়িয়ে পড়ে", "দূর থেকে পাখির ডাক শোনা যায়", "হালকা বাতাস বইতে থাকে", "পথের দুই পাশে সবুজ গাছ দেখা যায়", "সময় যেন ধীরে ধীরে চলে", "ঘরের জানালা দিয়ে রোদ আসে", "মাটির গন্ধ চারদিকে ভেসে আসে", "ছোট ছোট নৌকা ঘাটে বাঁধা থাকে", "সবাই নিজের মতো করে দিন কাটায়"]
  };
  const EN = {
    when: ["In the morning", "Every evening", "After the rain", "On quiet days", "Before lunch", "Late at night", "Once a week", "During the summer", "From time to time", "At the end of the day"], who: ["the teacher", "a young artist", "my neighbor", "the shop owner", "a tired traveler", "the gardener", "an old friend", "the writer", "a small group", "the baker"],
    what: ["walks along the river", "reads a long book", "drinks tea by the window", "plans the next trip", "listens to soft music", "paints the old door", "talks about the weather", "writes a few short notes", "looks for a better idea", "takes care of the flowers", "waits for the first train", "opens the wooden gate"], where: ["near the market", "in the old town", "behind the school", "under a tall tree", "at the corner", "close to the station", "in a small room", "on the wide terrace"],
    also: ["The sky is clear and the streets are calm", "A light wind moves the leaves", "The room fills with warm light", "Birds call from far away", "The road is lined with green trees", "Time seems to move slowly", "The table is covered with paper", "Small boats rest at the shore", "Nobody is in a hurry", "The smell of fresh bread is in the air"]
  };
  const pick = (a) => a[Math.floor(Math.random() * a.length)], between = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), up = (s) => s.charAt(0).toUpperCase() + s.slice(1); let last = "";
  const fresh = (f) => { let s = f(); for (let i = 0; i < 6 && s === last; i++) s = f(); last = s; return s; };
  function latin() { const n = between(6, 15), w = []; while (w.length < n) { const x = pick(LATIN); if (x !== w[w.length - 1]) w.push(x); } if (n > 8) w[between(2, n - 4)] += ","; return up(w.join(" ")) + "."; }
  const sentence = () => fresh(() => {
    if (lang.get() === "la") return latin(); const r = Math.random();
    if (lang.get() === "bn") return r < 0.3 ? pick(BN.also) + "।" : r < 0.75 ? [pick(BN.when), pick(BN.who), pick(BN.where), pick(BN.what)].join(" ") + "।" : [pick(BN.who), pick(BN.where), pick(BN.what)].join(" ") + ", আর " + pick(BN.also) + "।";
    return r < 0.3 ? pick(EN.also) + "." : r < 0.75 ? pick(EN.when) + ", " + pick(EN.who) + " " + pick(EN.what) + " " + pick(EN.where) + "." : up(pick(EN.who)) + " " + pick(EN.what) + ", and " + pick(EN.also).replace(/^(The|A|Nobody|Time|Small|Birds)\b/, (x) => x.toLowerCase()) + ".";
  });
  const FIRST = "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.", LEN = { s: [2, 3], m: [4, 6], l: [7, 10] };

  function make() {
    const u = unit.get(), n = PK.clamp(Math.round(+$("count").value) || 1, 1, MAX[u]), classic = lang.get() === "la" && $("first").checked, para = () => { const [a, b] = LEN[$("len").value]; return Array.from({ length: between(a, b) }, sentence); }; let out = []; last = "";
    if (u === "para") { out = Array.from({ length: n }, para); if (classic) out[0][0] = FIRST; out = out.map((p) => p.join(" ")); }
    else if (u === "sent") { const s = Array.from({ length: n }, sentence); if (classic) s[0] = FIRST; out = [s.join(" ")]; }
    else if (u === "word") { let w = classic ? FIRST.split(" ") : []; while (w.length < n) w = w.concat(sentence().split(" ")); w = w.slice(0, n); const end = lang.get() === "bn" ? "।" : "."; w[n - 1] = w[n - 1].replace(/[.,।]+$/, "") + end; out = [w.join(" ")]; }
    else { out = Array.from({ length: n }, () => sentence().replace(/[.।]$/, "")); if (classic) out[0] = "Lorem ipsum dolor sit amet"; }
    const html = $("html").checked, t = html ? (u === "list" ? "<ul>\n" + out.map((l) => "  <li>" + l + "</li>").join("\n") + "\n</ul>" : out.map((p) => "<p>" + p + "</p>").join("\n")) : out.join(u === "list" ? "\n" : "\n\n");
    $("out").value = t; $("out").scrollTop = 0; const plain = out.join(" "); $("info").textContent = TK.num(TK.words(plain).length) + " words, " + TK.num(Array.from(plain).length) + " characters";
  }
  let was = unit.get();
  function changed() { const u = unit.get(); if (u !== was) { $("count").value = DEF[u]; was = u; } $("count").max = MAX[u]; $("lenbox").hidden = u !== "para"; $("firstbox").hidden = lang.get() !== "la"; make(); }
  TK.wire({ name: "lorem-ipsum.txt" }); $("count").addEventListener("input", make); ["len", "html", "first"].forEach((i) => $(i).addEventListener("change", make)); $("run").addEventListener("click", make); changed();
})();
