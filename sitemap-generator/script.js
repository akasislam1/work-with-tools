"use strict";
(function () {
  const { $, el } = PK, { num } = TK, MAX = 50000, HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n', NS = ' xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/'/g, "&apos;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  let files = [];

  /* Any list becomes [link, date]. An old sitemap is read by its tags. */
  function rows(t) {
    if (/<(?:urlset|sitemapindex|url|loc)\b/i.test(t)) { const un = (s) => s.replace(/<!\[CDATA\[(.*?)\]\]>/gs, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, "&").trim(), one = (s, tag) => { const m = new RegExp("<" + tag + "\\b[^>]*>([\\s\\S]*?)</" + tag + ">", "i").exec(s); return m ? un(m[1]) : ""; }; return (t.match(/<(url|sitemap)\b[^>]*>[\s\S]*?<\/\1>/gi) || t.match(/<loc\b[^>]*>[\s\S]*?<\/loc>/gi) || []).map((u) => [one(u, "loc"), one(u, "lastmod")]); }
    return TK.lines(t).map((l) => {
      l = l.trim(); if (!l) return null; const d = /[,;\t ]\s*"?(\d{4}-\d{2}-\d{2}(?:T[\d:.]+(?:Z|[+-]\d\d:\d\d))?)"?\s*(?=[,;\t]|$)/.exec(l), q = /^(["'])(.*?)\1/.exec(l);
      let u = q ? q[2] : (d ? l.slice(0, d.index) : l).split("\t")[0]; if (/\s/.test(u.trim())) u = u.replace(/[,;].*$/, ""); // the other columns of a spreadsheet
      return [u.trim(), d ? d[1] : ""];
    }).filter(Boolean);
  }
  const good = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(d); if (!m) return false; const x = new Date(Date.UTC(m[1], m[2] - 1, m[3])); return x.getUTCMonth() === m[2] - 1 && x.getUTCDate() === +m[3] && (d.length === 10 || !isNaN(Date.parse(d))); };

  function make() {
    const list = rows($("text").value), mode = $("mod").value, seen = new Set(), bad = [], hosts = new Map(), all = []; let twice = 0, odd = 0, later = 0; $("day").hidden = mode !== "one";
    let site = $("site").value.trim(); if (site && !/^https?:\/\//i.test(site)) site = "https://" + site; let root = null; try { root = site ? new URL(site) : null; } catch (e) { /* not an address yet */ }
    const now = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    for (const [raw, date] of list) {
      let u = null; try { u = /^https?:\/\//i.test(raw) ? new URL(raw) : /^[a-z][a-z\d+.-]*:(?!\d)/i.test(raw) ? null : /^(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}(?:[:/?]|$)/u.test(raw) && !/^[^/]+\.(?:html?|php|aspx?)$/i.test(raw) ? new URL("https://" + raw) : root ? new URL(raw, root) : null; } catch (e) { /* reported below */ }
      if (!u || /\s/.test(raw.trim()) || !(u.hostname.includes(".") || u.hostname === "localhost")) { bad.push(raw); continue; }
      u.hash = ""; const href = u.href; if (href.length > 2048) { bad.push(raw); continue; } if (seen.has(href)) { twice++; continue; } seen.add(href); hosts.set(u.origin, (hosts.get(u.origin) || 0) + 1);
      let d = mode === "one" ? $("day").value : mode === "list" ? date : ""; if (d && !good(d)) { odd++; d = ""; } if (d && d.slice(0, 10) > now) later++; all.push([href, d]);
    }
    if ($("sort").checked) all.sort((a, b) => a[0] < b[0] ? -1 : 1);
    const main = [...hosts].sort((a, b) => b[1] - a[1])[0], parts = []; for (let i = 0; i < all.length; i += MAX) parts.push(HEAD + "<urlset" + NS + ">\n" + all.slice(i, i + MAX).map(([u, d]) => "  <url>\n    <loc>" + esc(u) + "</loc>\n" + (d ? "    <lastmod>" + d + "</lastmod>\n" : "") + "  </url>\n").join("") + "</urlset>\n");
    files = parts.length < 2 ? parts.map((x) => ({ name: "sitemap.xml", text: x })) : [{ name: "sitemap.xml", text: HEAD + "<sitemapindex" + NS + ">\n" + parts.map((x, i) => "  <sitemap>\n    <loc>" + esc(main[0] + "/sitemap-" + (i + 1) + ".xml") + "</loc>\n  </sitemap>\n").join("") + "</sitemapindex>\n" }].concat(parts.map((x, i) => ({ name: "sitemap-" + (i + 1) + ".xml", text: x })));
    const f = files[0] ? files[0].text : "", cut = f.length > 200000; $("out").value = cut ? f.slice(0, 200000) + "\n... The file goes on. Download it to get all of it." : f; $("copy").hidden = cut || parts.length > 1;
    $("save").disabled = !all.length; $("save").textContent = parts.length > 1 ? "Download ZIP (" + files.length + " files)" : "Download sitemap.xml";
    const note = []; if (all.length) note.push(num(all.length) + (all.length === 1 ? " link in the sitemap." : " links in the sitemap.")); if (twice) note.push(num(twice) + " repeated " + (twice === 1 ? "link was" : "links were") + " taken out."); if (odd) note.push(num(odd) + (odd === 1 ? " date is" : " dates are") + " not real and " + (odd === 1 ? "was" : "were") + " left out."); if (later) note.push(num(later) + (later === 1 ? " date is" : " dates are") + " in the future.");
    if (hosts.size > 1) note.push("Careful: your list has " + num(hosts.size) + " different websites (" + [...hosts.keys()].slice(0, 3).join(", ") + (hosts.size > 3 ? "…" : "") + "). A sitemap should have only one. http and https, and www and no www, count as different.");
    $("info").textContent = note.join(" "); $("badBox").hidden = !bad.length; $("bad").textContent = ""; bad.slice(0, 8).forEach((b) => $("bad").append(el("li", { textContent: b.slice(0, 120) }))); if (bad.length > 8) $("bad").append(el("li", { textContent: "and " + num(bad.length - 8) + " more" }));
    if (bad.some((b) => /^[\w./-]*\/?[\w-]+/.test(b)) && !root) $("bad").append(el("li", { textContent: "For short links, fill in your website address above." }));
  }
  $("save").onclick = async () => { const b = files.map((f) => ({ name: f.name, blob: new Blob([f.text], { type: "application/xml" }) })); try { if (b.length === 1) PK.download(b[0].blob, b[0].name); else await PK.zip(b, "sitemaps.zip"); } catch (e) { PK.msg($("msg"), e.message, "err"); } };
  $("day").value = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  TK.wire(); $("text").addEventListener("input", PK.debounce(make, 200)); $("site").addEventListener("input", PK.debounce(make, 200)); ["mod", "day", "sort"].forEach((i) => $(i).addEventListener("change", make)); make();
})();
