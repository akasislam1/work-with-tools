"use strict";
(function () {
  const { $, el } = PK, out = $("out");
  const BOTS = [ // [name in robots.txt, owner, what it does], checked in December 2026
    ["GPTBot", "OpenAI (ChatGPT)", "train"], ["ClaudeBot", "Anthropic (Claude)", "train"], ["Google-Extended", "Google (Gemini)", "train"], ["Applebot-Extended", "Apple", "train"], ["meta-externalagent", "Meta (Facebook)", "train"], ["CCBot", "Common Crawl", "train"], ["Bytespider", "ByteDance (TikTok)", "train"], ["Amazonbot", "Amazon", "train"], ["MistralAI-Training", "Mistral", "train"], ["Diffbot", "Diffbot", "train"],
    ["OAI-SearchBot", "OpenAI (ChatGPT)", "search"], ["Claude-SearchBot", "Anthropic (Claude)", "search"], ["PerplexityBot", "Perplexity", "search"], ["meta-webindexer", "Meta AI", "search"], ["Amzn-SearchBot", "Amazon", "search"], ["DuckAssistBot", "DuckDuckGo", "search"], ["MistralAI-Index", "Mistral", "search"],
    ["ChatGPT-User", "OpenAI (ChatGPT)", "user"], ["Claude-User", "Anthropic (Claude)", "user"], ["Perplexity-User", "Perplexity", "user"], ["meta-externalfetcher", "Meta AI", "user"], ["MistralAI-User", "Mistral", "user"]];
  const KIND = { train: "Training AI models", search: "AI search", user: "Opens a page when a person asks" };
  const PRESET = {
    wp: { block: ["/wp-admin/", "/?s=", "/search/"], allow: ["/wp-admin/admin-ajax.php"] },
    woo: { block: ["/wp-admin/", "/?s=", "/search/", "/cart/", "/checkout/", "/my-account/", "/*?add-to-cart=", "/*?orderby="], allow: ["/wp-admin/admin-ajax.php"] },
    blogger: { block: ["/search"], allow: [] }
  };
  const base = PK.seg($("base"), make), ai = PK.seg($("ai"), () => { pick(); make(); });

  Object.keys(KIND).forEach((k) => { const g = el("div", { className: "rb-bots" }); BOTS.filter((b) => b[2] === k).forEach((b) => g.append(el("label", { className: "pk-check" }, el("input", { type: "checkbox", value: b[0] }), el("span", {}, b[0], el("small", { textContent: b[1] }))))); $("botList").append(el("p", { className: "pk-lbl", textContent: KIND[k], style: "margin:14px 0 6px" }), g); });
  const ticks = () => Array.from($("botList").querySelectorAll("input"));
  function pick() {
    const v = ai.get(); $("botList").hidden = v !== "own"; if (v !== "own") ticks().forEach((c) => { const k = BOTS.find((b) => b[0] === c.value)[2]; c.checked = v === "all" || (v === "train" && k === "train"); });
    $("aiNote").textContent = { allow: "AI bots follow the same rules as search engines.", train: "Your pages are not used to build AI models, but AI search can still show and link to your site.", all: "AI answers may stop showing and linking to your site.", own: "Tick the bots you want to block." }[v];
  }

  /* "admin" and "https://site.com/admin/" both become a path that starts with / */
  function path(p) { p = p.trim(); if (!p) return ""; if (/^https?:\/\//i.test(p)) { try { const u = new URL(p); p = p.slice(p.indexOf(u.host) + u.host.length) || "/"; } catch (e) { /* keep it as typed */ } } p = /^[/*]/.test(p) ? p : "/" + p; return p.replace(/#.*$/, "").replace(/\s/g, "%20").replace(/[^\x00-\x7f]+/g, (s) => encodeURI(s)); }
  const paths = (id) => [...new Set(TK.lines($(id).value).map(path).filter(Boolean))];

  function make() {
    const none = base.get() === "none"; $("blockRow").hidden = $("allowRow").hidden = none;
    const block = paths("block"), allow = paths("allow"), bots = ticks().filter((c) => c.checked).map((c) => c.value), L = ["User-agent: *"];
    if (none) L.push("Disallow: /"); else { allow.forEach((p) => L.push("Allow: " + p)); block.forEach((p) => L.push("Disallow: " + p)); if (!block.length) L.push("Disallow:"); }
    if (bots.length && !none) L.push("", ...bots.map((b) => "User-agent: " + b), "Disallow: /");
    let map = $("map").value.trim(); if (map && !/^https?:\/\//i.test(map)) map = "https://" + map; if (map) L.push("", "Sitemap: " + map.replace(/\s/g, "%20"));
    out.value = L.join("\n") + "\n"; test();
  }

  /* The same way Google reads the file: the group that names the bot, then the longest rule */
  function parse(t) {
    const groups = []; let g = null, open = false;
    t.replace(/^\ufeff/, "").split(/\r\n?|\n/).forEach((l) => {
      const m = /^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i.exec(l.replace(/#.*$/, "")); if (!m) return; const k = m[1].toLowerCase();
      if (k === "user-agent") { if (!open) groups.push(g = { who: [], rules: [] }); g.who.push(m[2].toLowerCase()); open = true; }
      else if (k === "allow" || k === "disallow") { open = false; if (g && m[2]) g.rules.push({ ok: k === "allow", p: m[2] }); }
    }); return groups;
  }
  const fits = (rule, p) => new RegExp("^" + rule.replace(/\$$/, "").split("*").map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*") + (rule.endsWith("$") ? "$" : "")).test(p);
  function check(t, bot, p) {
    if (p === "/robots.txt") return { ok: true }; const gs = parse(t), own = gs.filter((g) => g.who.includes(bot.toLowerCase())), use = own.length ? own : gs.filter((g) => g.who.includes("*"));
    const hit = use.flatMap((g) => g.rules).filter((r) => fits(path(r.p), p)).sort((a, b) => b.p.length - a.p.length || b.ok - a.ok)[0]; return hit ? { ok: hit.ok, rule: (hit.ok ? "Allow: " : "Disallow: ") + hit.p } : { ok: true };
  }
  function test() {
    const p = path($("path").value) || "/", r = check(out.value, $("who").value, p);
    PK.msg($("res"), (r.ok ? "Allowed. " : "Blocked. ") + $("who").value + (r.ok ? " may read " : " may not read ") + p + "." + (r.rule ? " Rule: " + r.rule : " No rule blocks it."), r.ok ? "ok" : "err");
    const all = !check(out.value, "Googlebot", "/").ok, css = !all && !check(out.value, "Googlebot", "/wp-content/themes/a/style.css").ok;
    $("warn").textContent = all ? "Careful: this keeps Google away from your home page, so your site can drop out of search results." : css ? "Careful: this blocks your theme files, and Google needs them to see your pages properly." : "";
  }

  ["Googlebot", "Bingbot"].concat(BOTS.map((b) => b[0])).forEach((b) => $("who").append(el("option", { textContent: b })));
  $("preset").onchange = () => { const p = PRESET[$("preset").value] || { block: [], allow: [] }; $("block").value = p.block.join("\n"); $("allow").value = p.allow.join("\n"); base.set("all"); make(); };
  ["block", "allow", "map"].forEach((i) => $(i).addEventListener("input", make)); $("botList").addEventListener("change", make); out.addEventListener("input", test); $("path").addEventListener("input", test); $("who").addEventListener("change", test);
  $("save").onclick = () => PK.download(new Blob([out.value], { type: "text/plain" }), "robots.txt"); // no Unicode sign at the start: some bots would miss the first line
  TK.wire(); pick(); make();
})();
