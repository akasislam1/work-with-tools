/* Work With Tools – UTM Builder
   Everything runs in the browser. Nothing is sent to a server (except the site's anonymous usage counter). */
(function () {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* Helpers                                                              */
  /* ------------------------------------------------------------------ */
  var $ = function (id) { return document.getElementById(id); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function debounce(fn, ms) { var t; return function () { var a = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, a); }, ms); }; }
  function safeDecode(s) { try { return decodeURIComponent(String(s).replace(/\+/g, " ")); } catch (e) { return String(s); } }
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };
  var toastTimer;
  function toast(msg) {
    var t = $("toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2200);
  }
  function copyText(s, msg) {
    function fallback() {
      var ta = document.createElement("textarea"); ta.value = s; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand("copy"); } catch (e) { /* ignore */ }
      ta.remove(); toast(ok ? (msg || "Copied") : "Could not copy. Select the text and press Ctrl+C.");
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(s).then(function () { toast(msg || "Copied"); }, fallback);
    else fallback();
  }
  function download(name, data, type) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: type || "text/plain;charset=utf-8" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    hit("dl");
  }
  function fileSafe(s) { return String(s || "").replace(/[^\p{L}\p{N}_-]+/gu, "_").replace(/_+/g, "_").replace(/^_|_$/g, "").slice(0, 60) || "link"; }
  function csvCell(v) { v = v == null ? "" : String(v); return /[",\n\r;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function toCSV(rows) { return "﻿" + rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n"); }
  function today() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

  /* Anonymous usage counter – same rules as the site's own counter (assets/site.js) */
  var lastHit = {};
  function hit(t) {
    try { if (localStorage.getItem("wt_no_track") === "1") return; } catch (e) { /* ignore */ }
    if (navigator.doNotTrack === "1" || location.protocol === "file:") return;
    var n = Date.now(); if (lastHit[t] && n - lastHit[t] < 3000) return; lastHit[t] = n;
    var body = JSON.stringify({ t: t, p: location.pathname, r: "" });
    try { if (navigator.sendBeacon && navigator.sendBeacon("/api/hit", new Blob([body], { type: "application/json" }))) return; } catch (e) { /* fall through */ }
    try { fetch("/api/hit", { method: "POST", body: body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(function () {}); } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------ */
  /* Parameters                                                           */
  /* ------------------------------------------------------------------ */
  var FIELDS = [
    { k: "source", key: "utm_source", cls: "p-source", label: "Source" },
    { k: "medium", key: "utm_medium", cls: "p-medium", label: "Medium" },
    { k: "campaign", key: "utm_campaign", cls: "p-campaign", label: "Campaign" },
    { k: "id", key: "utm_id", cls: "p-id", label: "Campaign ID" },
    { k: "term", key: "utm_term", cls: "p-term", label: "Term" },
    { k: "content", key: "utm_content", cls: "p-content", label: "Content" },
    { k: "source_platform", key: "utm_source_platform", cls: "p-extra", label: "Source platform" },
    { k: "creative_format", key: "utm_creative_format", cls: "p-extra", label: "Creative format" },
    { k: "marketing_tactic", key: "utm_marketing_tactic", cls: "p-extra", label: "Marketing tactic" }
  ];
  var KEY2F = {}; FIELDS.forEach(function (f) { KEY2F[f.key] = f; });
  /* Older / alternative UTM names that GA4 also reads */
  KEY2F.utm_campaign_id = KEY2F.utm_id;

  var CLICK_IDS = ["gclid", "gbraid", "wbraid", "dclid", "gclsrc", "_gl", "fbclid", "msclkid", "ttclid", "li_fat_id", "twclid", "igshid", "igsh", "mc_cid", "mc_eid", "_hsenc", "_hsmi", "hsctatracking", "yclid", "epik", "sccid", "ScCid", "rdt_cid", "srsltid", "mkt_tok", "oly_anon_id", "oly_enc_id", "vero_id", "wickedid", "s_cid", "ref_src", "si"];
  var CLICK_SET = {}; CLICK_IDS.forEach(function (k) { CLICK_SET[k.toLowerCase()] = 1; });

  /* ------------------------------------------------------------------ */
  /* Dynamic ad macros + date tags                                        */
  /* ------------------------------------------------------------------ */
  /* {{campaign.name}}  {keyword}  {keyword:default}  __CAMPAIGN_NAME__  *|CAMPAIGN_UID|*  [yyyy] */
  var MACRO_SRC = "\\{\\{[^{}]{1,80}\\}\\}|\\{[A-Za-z_][A-Za-z0-9_.:\\- ]{0,60}\\}|__[A-Za-z][A-Za-z0-9_]{1,60}__|\\*\\|[A-Za-z0-9_:]{1,60}\\|\\*|\\[[A-Za-z]{1,8}\\]";
  function splitMacros(s) {
    var re = new RegExp(MACRO_SRC, "g"), out = [], last = 0, m;
    s = String(s || "");
    while ((m = re.exec(s))) {
      if (m.index > last) out.push({ t: "text", v: s.slice(last, m.index) });
      out.push({ t: /^\[/.test(m[0]) ? "tok" : "mac", v: m[0] });
      last = m.index + m[0].length;
    }
    if (last < s.length) out.push({ t: "text", v: s.slice(last) });
    return out;
  }
  function hasMacro(s) { return splitMacros(s).some(function (p) { return p.t === "mac"; }); }
  function macroPlatform(s) {
    if (/\{\{(campaign|adset|ad|site_source_name|placement)\.?[a-z_]*\}\}/.test(s)) return "Meta / Snapchat";
    if (/\{\{[A-Z_]+\}\}/.test(s)) return "LinkedIn / Reddit";
    if (/__[A-Z_]+__/.test(s)) return "TikTok";
    if (/\{(campaignid|adgroupid|keyword|matchtype|creative|network|device|placement|lpurl)[^}]*\}/.test(s)) return "Google Ads / Pinterest";
    if (/\{(Campaign|AdGroup|CampaignId|AdGroupId|AdId|MatchType|Network|Device)\}/.test(s)) return "Microsoft Ads";
    if (/\{campaign_name\}|\{adgroupname\}|\{adid\}/.test(s)) return "Pinterest";
    if (/\*\|/.test(s)) return "Mailchimp";
    return "your ad platform";
  }

  var MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  function isoWeek(d) { var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); var day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); var y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - y0) / 86400000 + 1) / 7); }
  function tokenValue(tok, d) {
    var y = String(d.getFullYear()), mm = String(d.getMonth() + 1).padStart(2, "0"), dd = String(d.getDate()).padStart(2, "0");
    switch (tok.toLowerCase()) {
      case "yyyy": return y; case "yy": return y.slice(2); case "mm": return mm; case "dd": return dd;
      case "month": return MONTHS[d.getMonth()]; case "q": return "q" + (Math.floor(d.getMonth() / 3) + 1);
      case "week": return "w" + String(isoWeek(d)).padStart(2, "0"); case "date": return y + mm + dd;
      default: return null;
    }
  }
  function expandTokens(s, d) {
    d = d || new Date();
    return splitMacros(s).map(function (p) {
      if (p.t !== "tok") return p.v;
      var v = tokenValue(p.v.slice(1, -1), d); return v == null ? p.v : v;
    }).join("");
  }
  function unknownTokens(s) { return splitMacros(s).filter(function (p) { return p.t === "tok" && tokenValue(p.v.slice(1, -1), new Date()) == null; }).map(function (p) { return p.v; }); }

  /* ------------------------------------------------------------------ */
  /* Naming rules                                                         */
  /* ------------------------------------------------------------------ */
  var DEFAULT_RULES = { lower: true, space: "_", special: true, collapse: true, autosave: true, reqId: false, allowSource: [], allowMedium: [] };
  var rules = Object.assign({}, DEFAULT_RULES, LS.get("utmb_rules", {}));

  function cleanText(s, r, isFirst, isLast) {
    if (r.lower) s = s.toLowerCase();
    if (r.special) {
      s = s.replace(/['’‘`"´]/g, "").replace(/&/g, " and ").replace(/[^\p{L}\p{N}\s_.\-~]/gu, " ");
    }
    s = s.replace(/\s+/g, " ");
    if (isFirst) s = s.replace(/^\s+/, "");
    if (isLast) s = s.replace(/\s+$/, "");
    if (r.space === "_" || r.space === "-") s = s.replace(/ /g, r.space);
    if (r.collapse) {
      if (r.space === "_" || r.space === "-") s = s.replace(/[_\-]{2,}/g, function (m) { return m.indexOf(r.space) > -1 ? r.space : m[0]; });
      if (isFirst) s = s.replace(/^[_\-.~]+/, "");
      if (isLast) s = s.replace(/[_\-.~]+$/, "");
    }
    return s;
  }
  /* Clean a value but never touch macros or date tags */
  function cleanValue(v, r) {
    r = r || rules;
    var parts = splitMacros(String(v == null ? "" : v));
    return parts.map(function (p, i) {
      return p.t === "text" ? cleanText(p.v, r, i === 0, i === parts.length - 1) : p.v;
    }).join("");
  }
  function encodeValue(v, r) {
    r = r || rules;
    return splitMacros(v).map(function (p) {
      if (p.t !== "text") return p.v;
      var e = encodeURIComponent(p.v);
      return r.space === "+" ? e.replace(/%20/g, "+") : e;
    }).join("");
  }

  /* ------------------------------------------------------------------ */
  /* URL parsing / building                                               */
  /* ------------------------------------------------------------------ */
  function parseUrl(raw) {
    var s = String(raw || "").trim(), added = false;
    if (!s) return { ok: false, empty: true };
    s = s.replace(/^<|>$/g, "");
    if (/\s/.test(s)) s = s.replace(/\s/g, "%20");
    if (!/^[a-z][a-z0-9+.\-]*:/i.test(s)) { s = (/^\/\//.test(s) ? "https:" : "https://") + s; added = true; }
    var u; try { u = new URL(s); } catch (e) { return { ok: false, bad: true, raw: s }; }
    var hi = s.indexOf("#"), hash = hi > -1 ? s.slice(hi) : "", rest = hi > -1 ? s.slice(0, hi) : s;
    var qi = rest.indexOf("?"), base = qi > -1 ? rest.slice(0, qi) : rest, query = qi > -1 ? rest.slice(qi + 1) : "";
    if (/^https?:\/\/[^\/]+$/i.test(base)) base += "/";
    var pairs = query.split("&").filter(Boolean).map(function (p) {
      var i = p.indexOf("="), k = i < 0 ? p : p.slice(0, i), v = i < 0 ? null : p.slice(i + 1);
      return { raw: p, k: k, dk: safeDecode(k), v: v, dv: v == null ? "" : safeDecode(v) };
    });
    var web = /^https?:$/.test(u.protocol);
    if (web && !/\./.test(u.hostname) && u.hostname !== "localhost" && !/^\[/.test(u.hostname)) return { ok: false, bad: true, raw: s };
    return { ok: true, added: added, url: u, web: web, base: base, pairs: pairs, hash: hash, full: s };
  }

  /* state = { url, source, medium, ..., custom:[{k,v}] } */
  function build(state, r, when) {
    r = r || rules;
    var res = { state: state, parsed: parseUrl(state.url), tags: {}, raw: {}, ours: [], url: "", query: "", html: "" };
    FIELDS.forEach(function (f) {
      var raw = String(state[f.k] || "");
      res.raw[f.k] = raw;
      res.tags[f.k] = cleanValue(expandTokens(raw, when), r);
    });
    FIELDS.forEach(function (f) { if (res.tags[f.k]) res.ours.push({ key: f.key, val: res.tags[f.k], cls: f.cls }); });
    var customKeys = {};
    (state.custom || []).forEach(function (c) {
      var k = String(c.k || "").trim(); var v = cleanValue(expandTokens(String(c.v || ""), when), r);
      if (!k || !String(c.v || "").trim()) return;
      customKeys[k.toLowerCase()] = 1;
      res.ours.push({ key: k, val: v, cls: "p-custom", custom: true });
    });
    res.paramStr = res.ours.map(function (p) { return encodeURIComponent(p.key) + "=" + encodeValue(p.val, r); }).join("&");
    var P = res.parsed;
    if (!P.ok) return res;
    var kept = P.pairs.filter(function (p) { var lk = p.dk.toLowerCase(); return !/^utm_/.test(lk) && !customKeys[lk]; });
    var qs = kept.map(function (p) { return p.raw; });
    if (res.paramStr) qs.push(res.paramStr);
    res.kept = kept;
    res.url = P.base + (qs.length ? "?" + qs.join("&") : "") + P.hash;
    /* colored html */
    var h = '<span class="base">' + esc(P.base) + "</span>";
    var bits = kept.map(function (p) { return '<span class="p-keep">' + esc(p.raw) + "</span>"; });
    res.ours.forEach(function (p) {
      var val = splitMacros(encodeValue(p.val, r)).map(function (x) { return x.t === "mac" ? '<span class="mac">' + esc(x.v) + "</span>" : esc(x.v); }).join("");
      bits.push('<span class="' + p.cls + '">' + esc(encodeURIComponent(p.key)) + "=" + val + "</span>");
    });
    if (bits.length) h += '<span class="sep">?</span>' + bits.join('<span class="sep">&amp;</span>');
    if (P.hash) h += '<span class="p-keep">' + esc(P.hash) + "</span>";
    res.html = h;
    return res;
  }

  /* ------------------------------------------------------------------ */
  /* GA4 default channel group prediction                                 */
  /* (follows Google's published rule order for manual traffic)          */
  /* ------------------------------------------------------------------ */
  var SRC = {
    search: ["google", "bing", "yahoo", "baidu", "duckduckgo", "yandex", "ecosia", "naver", "ask", "aol", "brave", "qwant", "seznam", "startpage", "sogou", "so.com", "daum", "msn", "search.yahoo", "yandex.ru", "google.com", "bing.com", "yahoo.com", "duckduckgo.com"],
    social: ["facebook", "fb", "facebook.com", "m.facebook.com", "l.facebook.com", "instagram", "ig", "instagram.com", "linkedin", "linkedin.com", "lnkd.in", "twitter", "twitter.com", "t.co", "tiktok", "tiktok.com", "pinterest", "pinterest.com", "reddit", "reddit.com", "snapchat", "quora", "tumblr", "whatsapp", "messenger", "vk", "vk.com", "weibo", "wechat", "line", "meetup", "discord", "medium", "flickr", "myspace", "yelp", "nextdoor", "tripadvisor", "skype", "slack", "kakao", "naver blog"],
    socialUnsure: ["x", "x.com", "threads", "threads.net", "telegram", "t.me", "bluesky", "bsky", "mastodon"],
    video: ["youtube", "youtube.com", "youtu.be", "vimeo", "twitch", "dailymotion", "wistia", "ted", "youku", "bilibili", "iqiyi", "netflix", "hulu"],
    shopping: ["amazon", "ebay", "etsy", "shopify", "walmart", "aliexpress", "alibaba", "mercadolibre", "rakuten", "target", "shopping", "google shopping", "igshopping", "zalando", "flipkart", "shopzilla", "pricegrabber", "bestbuy", "wayfair"]
  };
  var EMAIL_V = ["email", "e-mail", "e_mail", "e mail"];
  var SOCIAL_M = ["social", "social-network", "social-media", "sm", "social network", "social media"];
  var PAID_RE = /^(.*cp.*|ppc|retargeting|paid.*)$/;
  var SHOP_CAMP_RE = /^(.*(([^a-df-z]|^)shop|shopping).*)$/;
  function srcIn(list, s) {
    if (!s) return false;
    var c = [s, s.replace(/^(https?:\/\/)?(www\.|m\.|l\.|lm\.|mobile\.)?/, "").replace(/\/.*$/, "")];
    c.push(c[1].split(".")[0]);
    return c.some(function (x) { return list.indexOf(x) > -1; });
  }
  var CH_ICON = { "Direct": "➡️", "Cross-network": "🕸️", "Paid Shopping": "🛍️", "Paid Search": "🔎", "Paid Social": "📣", "Paid Video": "🎬", "Display": "🖼️", "Paid Other": "💳", "Organic Shopping": "🛒", "Organic Social": "💬", "Organic Video": "▶️", "Organic Search": "🌐", "Referral": "🔗", "Email": "✉️", "Affiliates": "🤝", "Audio": "🎧", "SMS": "📱", "Mobile Push Notifications": "🔔", "Unassigned": "⚠️" };
  function predict(source, medium, campaign) {
    var s = String(source || "").toLowerCase().trim(), m = String(medium || "").toLowerCase().trim(), c = String(campaign || "").toLowerCase();
    if (!s && !m) return null;
    if (hasMacro(s) && !hasMacro(m) && m) {
      /* e.g. Meta {{site_source_name}} → fb / ig */
      if (/site_source_name/.test(s)) s = "fb";
    }
    var unsure = !srcIn(SRC.social, s) && srcIn(SRC.socialUnsure, s);
    var search = srcIn(SRC.search, s), social = srcIn(SRC.social, s) || unsure, video = srcIn(SRC.video, s);
    var shopS = srcIn(SRC.shopping, s), shopC = SHOP_CAMP_RE.test(c), paid = PAID_RE.test(m);
    var q = function (x) { return '"' + x + '"'; };
    function R(name, why) { return { name: name, icon: CH_ICON[name], why: why, unsure: unsure }; }
    if (s === "(direct)" && (m === "(none)" || m === "(not set)")) return R("Direct", "Source is (direct).");
    if (c.indexOf("cross-network") > -1) return R("Cross-network", "Campaign name contains cross-network.");
    if ((shopS || shopC) && paid) return R("Paid Shopping", (shopS ? "Source " + q(s) + " is a shopping site" : "Campaign name mentions shop/shopping") + " and medium " + q(m) + " counts as paid.");
    if (search && paid) return R("Paid Search", "Source " + q(s) + " is a search engine and medium " + q(m) + " counts as paid.");
    if (social && paid) return R("Paid Social", "Source " + q(s) + " is a social site and medium " + q(m) + " counts as paid.");
    if (video && paid) return R("Paid Video", "Source " + q(s) + " is a video site and medium " + q(m) + " counts as paid.");
    if (["display", "banner", "expandable", "interstitial", "cpm"].indexOf(m) > -1) return R("Display", "Medium " + q(m) + " is a display medium.");
    if (paid) return R("Paid Other", "Medium " + q(m) + " counts as paid, but GA4 does not recognise source " + q(s || "(empty)") + " as a search, social, video or shopping site.");
    if (shopS || shopC) return R("Organic Shopping", shopS ? "Source " + q(s) + " is a shopping site." : "Campaign name mentions shop/shopping.");
    if (social || SOCIAL_M.indexOf(m) > -1) return R("Organic Social", social ? "Source " + q(s) + " is a social site." : "Medium " + q(m) + " is a social medium.");
    if (video || /video/.test(m)) return R("Organic Video", video ? "Source " + q(s) + " is a video site." : "Medium contains video.");
    if (search || m === "organic") return R("Organic Search", search ? "Source " + q(s) + " is a search engine." : "Medium is organic.");
    if (["referral", "app", "link"].indexOf(m) > -1) return R("Referral", "Medium " + q(m) + " is a referral medium.");
    if (EMAIL_V.indexOf(s) > -1 || EMAIL_V.indexOf(m) > -1) return R("Email", "Source or medium is email.");
    if (m === "affiliate") return R("Affiliates", "Medium is affiliate.");
    if (m === "audio") return R("Audio", "Medium is audio.");
    if (s === "sms" || m === "sms") return R("SMS", "Source or medium is sms.");
    if (/push$/.test(m) || /mobile|notification/.test(m) || s === "firebase") return R("Mobile Push Notifications", "Medium ends with push or mentions mobile/notification.");
    var r = R("Unassigned", m ? "GA4 has no rule for medium " + q(m) + (s ? " with source " + q(s) : "") + ", so these visits are not counted in any channel." : "Without a medium, GA4 cannot place this visit in a channel.");
    return r;
  }
  var MEDIUM_FIX = {
    newsletter: "email", mail: "email", emails: "email", "email_marketing": "email", emailmarketing: "email", eblast: "email", "e-blast": "email", edm: "email", mailer: "email", mailchimp: "email",
    paidsocial: "paid_social", "paid social": "paid_social", social_paid: "paid_social", "social-paid": "paid_social", ads: "cpc", ad: "cpc", adwords: "cpc", google_ads: "cpc", ppc_ads: "cpc", sem: "cpc", "facebook_ads": "paid_social", fb_ads: "paid_social", meta_ads: "paid_social",
    influencer: "paid_influencer", influencers: "paid_influencer", ugc: "social",
    post: "social", posts: "social", story: "social", stories: "social", bio: "social", organic_social: "social", "organic-social": "social", socialmedia: "social", social_post: "social", community: "social", group: "social", whatsapp: "social", telegram: "social", messenger: "social",
    web: "referral", website: "referral", blog: "referral", partner: "referral", partners: "referral", pr: "referral", press: "referral", guest_post: "referral", directory: "referral", backlink: "referral", forum: "referral",
    podcast: "audio", radio: "audio", spotify: "audio", text: "sms", "text_message": "sms", seo: "organic", youtube: "video", vlog: "video", notification: "push", "push_notification": "push", web_push: "push",
    banner_ad: "display", programmatic: "display", native: "paid_native", "native_ads": "paid_native"
  };
  function suggestMedium(s, m) {
    m = String(m || "").toLowerCase();
    if (MEDIUM_FIX[m]) return MEDIUM_FIX[m];
    if (srcIn(SRC.social, s) || srcIn(SRC.socialUnsure, s)) return "social";
    if (srcIn(SRC.search, s)) return "cpc";
    if (srcIn(SRC.video, s)) return "video";
    if (/mail|letter|klaviyo|hubspot|sendinblue|brevo|convertkit|substack/.test(String(s))) return "email";
    return "referral";
  }

  /* ------------------------------------------------------------------ */
  /* Link check                                                           */
  /* ------------------------------------------------------------------ */
  var EMAIL_RE = /[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/;
  var PHONE_RE = /(^|[^\d])\+\d[\d\s\-().]{8,}\d/;
  /* opts.inspect = values are final (no cleaning), so flag case/space issues directly */
  function lint(res, opts) {
    opts = opts || {};
    var out = [], t = res.tags, P = res.parsed, raw = res.raw;
    function add(lvl, msg, fix) { out.push({ lvl: lvl, msg: msg, fix: fix }); }

    if (!opts.bulkNoUrl) {
      if (!P.ok && P.empty) add("err", "Add the website URL people should land on.");
      else if (!P.ok) add("err", "This does not look like a valid web address.");
      else {
        if (P.added && !opts.inspect) add("info", "We added https:// to the start of your URL.");
        if (P.url.protocol === "http:") add("warn", "The page uses http://. Use https:// so the link is secure and the referrer is not lost.", opts.inspect ? null : { label: "Use https", run: function () { $("f_url").value = $("f_url").value.replace(/^http:/i, "https:"); update(); } });
        if (P.web && !/\./.test(P.url.hostname) && P.url.hostname !== "localhost") add("err", "\u201c" + safeDecode(P.url.hostname) + "\u201d is not a full web address. It needs an ending like .com.");
        if (!P.web) add("info", "This is an app link (" + P.url.protocol + "). Make sure the app passes UTM tags on to your analytics.");
        var clicks = P.pairs.filter(function (p) { return CLICK_SET[p.dk.toLowerCase()]; });
        if (clicks.length && !opts.inspect) add("warn", "Your URL contains a click ID (" + clicks.map(function (p) { return p.dk; }).join(", ") + ") from an old click. Ad platforms add these themselves, so remove it.", { label: "Remove", run: function () { var p = parseUrl($("f_url").value); if (!p.ok) return; var keep = p.pairs.filter(function (x) { return !CLICK_SET[x.dk.toLowerCase()]; }).map(function (x) { return x.raw; }); $("f_url").value = p.base + (keep.length ? "?" + keep.join("&") : "") + p.hash; update(); } });
        if (P.hash && P.hash.length > 1 && !opts.inspect) add("info", "Your URL has an #anchor. We placed the tags before it, where analytics can read them.");
        if (opts.inspect && P.hash && /utm_/.test(P.hash)) add("err", "UTM tags are after the # sign. Analytics tools cannot read them there. Move them before the #.");
      }
    }
    if (!t.source) add("err", "Add a source (utm_source). Without it GA4 ignores the other tags.");
    if (!t.medium) add("err", "Add a medium (utm_medium). GA4 needs it to choose a channel.");
    if (!t.campaign) add(opts.inspect ? "warn" : "err", "Add a campaign name (utm_campaign) so you can find this traffic in reports.");
    if (rules.reqId && !t.id && !opts.inspect) add("err", "Your naming rules require a Campaign ID (utm_id).");

    var ch = predict(t.source, t.medium, t.campaign);
    if (ch && ch.name === "Unassigned" && t.medium) {
      var sug = suggestMedium(t.source, t.medium), sch = predict(t.source, sug, t.campaign);
      if (sug && sug !== t.medium) add("warn", 'GA4 will put these visits under "Unassigned". Medium "' + sug + '" would show them as ' + (sch ? sch.name : "a known channel") + ".", opts.inspect ? null : { label: "Use " + sug, run: function () { $("f_medium").value = sug; update(); } });
      else add("warn", 'GA4 will put these visits under "Unassigned". That is fine only if you made a custom channel group for this medium.');
    }
    if (ch && ch.unsure && PAID_RE.test(t.medium || "")) add("warn", 'GA4 may not list "' + t.source + '" as a social site, so paid clicks could land in Paid Other. "twitter" is recognised for X; for others, add the source to a custom channel group.');
    if (t.source && t.medium && t.source === t.medium) add("warn", "Source and medium are the same. Source is where (facebook), medium is how (paid_social).");
    if (t.source && /\.[a-z]{2,}(\/|$)/i.test(t.source) && !srcIn(["t.co", "lnkd.in", "so.com", "t.me", "youtu.be", "vk.com"], t.source.toLowerCase())) {
      var short = t.source.toLowerCase().replace(/^(https?:\/\/)?(www\.|m\.|l\.)?/, "").split(/[./]/)[0];
      add("warn", 'Source looks like a web address. Use a short name like "' + short + '" so reports group it correctly.', opts.inspect ? null : { label: "Use " + short, run: function () { $("f_source").value = short; update(); } });
    }
    if (t.medium && srcIn(SRC.search.concat(SRC.social, SRC.video), t.medium.toLowerCase()) && !/^(organic|social|video)$/.test(t.medium)) add("warn", 'Medium "' + t.medium + '" looks like a source. Put the platform in source and the traffic type (cpc, social, email) in medium.');
    if (t.source && t.medium && /^google$/i.test(t.source) && PAID_RE.test(t.medium)) add("info", "For Google Ads, keep auto-tagging (gclid) on. GA4 uses it for richer data; your UTM tags are kept too.");

    var all = FIELDS.map(function (f) { return t[f.k] + " " + (raw[f.k] || ""); }).concat((res.state.custom || []).map(function (c) { return c.v; })).join(" ") + " " + (P.ok ? P.pairs.map(function (p) { return p.dv; }).join(" ") : "");
    if (EMAIL_RE.test(all)) add("err", "An email address is in the link. Google Analytics does not allow personal data in URLs, and it can get your property suspended.");
    else if (PHONE_RE.test(all)) add("err", "A phone number seems to be in the link. Do not send personal data to analytics.");

    FIELDS.forEach(function (f) {
      var v = t[f.k]; if (!v) return;
      if (opts.inspect || !rules.lower) { if (/[A-Z]/.test(splitMacros(v).filter(function (p) { return p.t === "text"; }).map(function (p) { return p.v; }).join(""))) add("warn", f.label + ' "' + v + '" has capital letters. GA4 is case-sensitive, so "' + v + '" and "' + v.toLowerCase() + '" become two rows.'); }
      if (/ /.test(splitMacros(v).filter(function (p) { return p.t === "text"; }).map(function (p) { return p.v; }).join("")) && (opts.inspect || rules.space === "")) add("info", f.label + " has spaces. They work, but _ or - is easier to read in reports and links.");
      if (v.length > 100 && !hasMacro(v)) add("warn", f.label + " is " + v.length + " characters. Long values can be cut off in GA4 reports. Keep it under 100.");
      if (!opts.inspect) { var u = unknownTokens(raw[f.k] || ""); if (u.length) add("warn", f.label + " has an unknown date tag " + u.join(", ") + ". Use [yyyy], [mm], [dd], [month], [q], [week] or [date]."); }
    });
    var macroTxt = res.ours.map(function (p) { return p.val; }).join(" ");
    if (hasMacro(macroTxt)) add("info", "Contains dynamic macros for " + macroPlatform(macroTxt) + ". The platform fills them in on each click. Paste the tags with “Copy tags only” into its URL parameters field, not into a normal post.");

    var seen = {}, dup = [];
    res.ours.forEach(function (p) { var k = p.key.toLowerCase(); if (seen[k]) dup.push(p.key); seen[k] = 1; });
    (res.state.custom || []).forEach(function (c) {
      var k = String(c.k || "").trim();
      if (!k && String(c.v || "").trim()) add("warn", 'A custom parameter has a value "' + c.v + '" but no name.');
      if (k && /\s/.test(k)) add("warn", 'Custom parameter name "' + k + '" has spaces. Use _ instead.');
      if (k && KEY2F[k.toLowerCase()]) add("warn", "Use the " + KEY2F[k.toLowerCase()].label + " field above instead of a custom " + k + ".");
    });
    if (dup.length) add("warn", "Duplicate parameter: " + dup.join(", ") + ".");

    if (rules.allowSource.length && t.source && !hasMacro(t.source) && rules.allowSource.indexOf(t.source) < 0) add("err", 'Source "' + t.source + '" is not in your allowed list (' + rules.allowSource.slice(0, 6).join(", ") + (rules.allowSource.length > 6 ? "…" : "") + ").");
    if (rules.allowMedium.length && t.medium && !hasMacro(t.medium) && rules.allowMedium.indexOf(t.medium) < 0) add("err", 'Medium "' + t.medium + '" is not in your allowed list (' + rules.allowMedium.slice(0, 6).join(", ") + (rules.allowMedium.length > 6 ? "…" : "") + ").");

    if (res.url) {
      if (res.url.length > 2000) add("warn", "The link is " + res.url.length + " characters. Some apps and email programs break links over 2,000 characters. Use a link shortener.");
      else if (res.url.length > 1000) add("info", "GA4 only keeps the first 1,000 characters of a page URL. Your tags still work, but very long links get cut in page reports.");
    }
    return out;
  }
  function scoreOf(issues) {
    var s = 100; issues.forEach(function (i) { if (i.lvl === "err") s -= 25; else if (i.lvl === "warn") s -= 10; });
    return Math.max(0, s);
  }

  /* ------------------------------------------------------------------ */
  /* Presets (built-in)                                                   */
  /* ------------------------------------------------------------------ */
  var GROUPS = [["mine", "My templates"], ["paid", "Paid ads (with dynamic macros)"], ["social", "Organic social"], ["email", "Email, SMS & messaging"], ["other", "Offline, SEO & other"]];
  var META_WHERE = "Meta Ads Manager → your ad → Tracking → URL parameters";
  var PRESETS = [
    { id: "meta_auto", g: "paid", n: "Meta Ads (auto FB/IG)", s: "{{site_source_name}}", m: "paid_social", c: "{{campaign.name}}", i: "{{campaign.id}}", t: "{{adset.name}}", ct: "{{ad.name}}", note: "Meta fills the source with fb, ig, msg or an, so Facebook and Instagram clicks are split for you. GA4 knows fb and ig as social sites; Messenger (msg) and Audience Network (an) clicks show as Paid Other.", where: META_WHERE },
    { id: "facebook_ads", g: "paid", n: "Facebook Ads", s: "facebook", m: "paid_social", c: "{{campaign.name}}", i: "{{campaign.id}}", t: "{{adset.name}}", ct: "{{ad.name}}", where: META_WHERE },
    { id: "instagram_ads", g: "paid", n: "Instagram Ads", s: "instagram", m: "paid_social", c: "{{campaign.name}}", i: "{{campaign.id}}", t: "{{adset.name}}", ct: "{{ad.name}}", where: META_WHERE },
    { id: "google_search", g: "paid", n: "Google Ads – Search", s: "google", m: "cpc", c: "", i: "{campaignid}", t: "{keyword}", ct: "{creative}", sp: "Google Ads", note: "Google Ads has no macro for the campaign name, so type it yourself. Keep auto-tagging on as well: GA4 prefers gclid for Google Ads.", where: "Google Ads → Campaign → Settings → Campaign URL options → Final URL suffix" },
    { id: "google_display", g: "paid", n: "Google Ads – Display", s: "google", m: "display", c: "", i: "{campaignid}", t: "{placement}", ct: "{creative}", sp: "Google Ads", cf: "display", where: "Google Ads → Campaign → Settings → Campaign URL options → Final URL suffix" },
    { id: "google_pmax", g: "paid", n: "Google Ads – Performance Max", s: "google", m: "cpc", c: "", i: "{campaignid}", sp: "Google Ads", note: "With auto-tagging on, GA4 usually reports Performance Max as Cross-network.", where: "Google Ads → Campaign → Settings → Campaign URL options → Final URL suffix" },
    { id: "youtube_ads", g: "paid", n: "YouTube Ads", s: "youtube", m: "cpv", c: "", i: "{campaignid}", ct: "{creative}", sp: "Google Ads", cf: "video", where: "Google Ads → Campaign → Settings → Campaign URL options → Final URL suffix" },
    { id: "microsoft_ads", g: "paid", n: "Microsoft (Bing) Ads", s: "bing", m: "cpc", c: "{Campaign}", i: "{CampaignId}", t: "{keyword}", ct: "{AdGroup}", sp: "Microsoft Ads", where: "Microsoft Advertising → Account settings → Tracking template / Final URL suffix" },
    { id: "linkedin_ads", g: "paid", n: "LinkedIn Ads", s: "linkedin", m: "paid_social", c: "{{CAMPAIGN_NAME}}", i: "{{CAMPAIGN_ID}}", ct: "{{CREATIVE_ID}}", note: "LinkedIn renamed some ad levels in 2025. If a macro shows up as plain text in your landing URL, check the list in Campaign Manager.", where: "LinkedIn Campaign Manager → Account or campaign → URL tracking parameters" },
    { id: "tiktok_ads", g: "paid", n: "TikTok Ads", s: "tiktok", m: "paid_social", c: "__CAMPAIGN_NAME__", i: "__CAMPAIGN_ID__", t: "__AID_NAME__", ct: "__CID_NAME__", where: "TikTok Ads Manager → Ad → Destination → URL parameters" },
    { id: "x_ads", g: "paid", n: "X (Twitter) Ads", s: "twitter", m: "paid_social", c: "", note: "X has no campaign macros for UTMs, so type the names. We use “twitter” as the source because GA4 reliably treats it as a social site." },
    { id: "pinterest_ads", g: "paid", n: "Pinterest Ads", s: "pinterest", m: "paid_social", c: "{campaign_name}", i: "{campaignid}", t: "{adgroupname}", ct: "{adid}", where: "Pinterest Ads Manager → Ad → Destination URL" },
    { id: "snapchat_ads", g: "paid", n: "Snapchat Ads", s: "snapchat", m: "paid_social", c: "{{campaign.name}}", i: "{{campaign.id}}", t: "{{adSet.name}}", ct: "{{creative.name}}", where: "Snapchat Ads Manager → Ad → Build URL parameters" },
    { id: "reddit_ads", g: "paid", n: "Reddit Ads", s: "reddit", m: "paid_social", c: "", i: "{{CAMPAIGN_ID}}", t: "{{ADGROUP_NAME}}", ct: "{{AD_NAME}}", where: "Reddit Ads → Ad → URL parameters (set per ad)" },
    { id: "quora_ads", g: "paid", n: "Quora Ads", s: "quora", m: "paid_social", c: "" },
    { id: "native_ads", g: "paid", n: "Native ads (Taboola, Outbrain)", s: "taboola", m: "paid_native", c: "", cf: "native", note: "Change the source to outbrain, mgid and so on. GA4 shows native ads as Paid Other." },
    { id: "display_network", g: "paid", n: "Display / banner network", s: "", m: "display", c: "", cf: "display", note: "Type the ad network or website name as the source." },
    { id: "affiliate", g: "paid", n: "Affiliate partner", s: "", m: "affiliate", c: "", note: "Type the partner's name as the source and their ID in Content." },
    { id: "influencer", g: "paid", n: "Influencer (paid)", s: "instagram", m: "paid_influencer", c: "", ct: "creator_handle", note: "Replace creator_handle with the creator's name. Change the source to the platform they post on." },
    { id: "podcast_ad", g: "paid", n: "Podcast / audio ad", s: "", m: "audio", c: "", note: "Type the podcast or audio platform as the source. Pair it with a QR code or a short link that is easy to say out loud." },
    { id: "facebook_post", g: "social", n: "Facebook post", s: "facebook", m: "social", c: "" },
    { id: "facebook_group", g: "social", n: "Facebook group", s: "facebook", m: "social", c: "", ct: "group_post" },
    { id: "instagram_bio", g: "social", n: "Instagram bio link", s: "instagram", m: "social", c: "", ct: "bio_link" },
    { id: "instagram_story", g: "social", n: "Instagram story", s: "instagram", m: "social", c: "", ct: "story" },
    { id: "linkedin_post", g: "social", n: "LinkedIn post", s: "linkedin", m: "social", c: "" },
    { id: "x_post", g: "social", n: "X (Twitter) post", s: "twitter", m: "social", c: "" },
    { id: "youtube_desc", g: "social", n: "YouTube description", s: "youtube", m: "video", c: "", ct: "description" },
    { id: "tiktok_bio", g: "social", n: "TikTok bio link", s: "tiktok", m: "social", c: "", ct: "bio_link" },
    { id: "pinterest_pin", g: "social", n: "Pinterest pin", s: "pinterest", m: "social", c: "" },
    { id: "reddit_post", g: "social", n: "Reddit post", s: "reddit", m: "social", c: "" },
    { id: "threads_post", g: "social", n: "Threads post", s: "threads", m: "social", c: "" },
    { id: "quora_answer", g: "social", n: "Quora answer", s: "quora", m: "social", c: "" },
    { id: "whatsapp", g: "social", n: "WhatsApp message", s: "whatsapp", m: "social", c: "" },
    { id: "telegram", g: "social", n: "Telegram channel", s: "telegram", m: "social", c: "" },
    { id: "discord", g: "social", n: "Discord", s: "discord", m: "social", c: "" },
    { id: "newsletter", g: "email", n: "Email newsletter", s: "newsletter", m: "email", c: "" },
    { id: "mailchimp", g: "email", n: "Mailchimp", s: "mailchimp", m: "email", c: "" },
    { id: "klaviyo", g: "email", n: "Klaviyo", s: "klaviyo", m: "email", c: "" },
    { id: "hubspot_email", g: "email", n: "HubSpot email", s: "hubspot", m: "email", c: "" },
    { id: "email_signature", g: "email", n: "Email signature", s: "email_signature", m: "email", c: "signature" },
    { id: "sms", g: "email", n: "SMS / text message", s: "sms", m: "sms", c: "" },
    { id: "push", g: "email", n: "Push notification", s: "onesignal", m: "push", c: "", note: "Change the source to your push provider (firebase, onesignal…)." },
    { id: "qr_print", g: "other", n: "QR code on print", s: "flyer", m: "qr_code", c: "", note: "GA4 has no offline channel, so QR traffic shows as Unassigned unless you add a custom channel group for medium qr_code. Change the source to poster, packaging, business_card and so on." },
    { id: "gbp", g: "other", n: "Google Business Profile", s: "google", m: "organic", c: "gbp_listing", ct: "website_button", note: "Shows up as Organic Search, but you can still see it apart from other Google traffic by its campaign." },
    { id: "referral_partner", g: "other", n: "Partner / guest post", s: "", m: "referral", c: "", note: "Type the partner's site name as the source." },
    { id: "press", g: "other", n: "Press release", s: "press_release", m: "referral", c: "" },
    { id: "product_hunt", g: "other", n: "Product Hunt launch", s: "producthunt", m: "referral", c: "launch" },
    { id: "event", g: "other", n: "Event / webinar slide", s: "webinar", m: "referral", c: "" }
  ];
  var PRESET_MAP = { s: "source", m: "medium", c: "campaign", i: "id", t: "term", ct: "content", sp: "source_platform", cf: "creative_format", mt: "marketing_tactic" };
  var activePreset = null;

  /* ------------------------------------------------------------------ */
  /* State (form)                                                         */
  /* ------------------------------------------------------------------ */
  function readState() {
    var st = { url: $("f_url").value, custom: [] };
    FIELDS.forEach(function (f) { st[f.k] = $("f_" + f.k).value; });
    $$(".custom-row").forEach(function (row) { var i = row.querySelectorAll("input"); st.custom.push({ k: i[0].value, v: i[1].value }); });
    return st;
  }
  function writeState(st, keepUrl) {
    if (!keepUrl) $("f_url").value = st.url || "";
    FIELDS.forEach(function (f) { $("f_" + f.k).value = st[f.k] || ""; });
    $("customList").innerHTML = "";
    (st.custom || []).forEach(function (c) { addCustomRow(c.k, c.v); });
    if ((st.source_platform || st.creative_format || st.marketing_tactic)) $("ga4More").open = true;
    if ((st.custom || []).length) $("customMore").open = true;
    updateCustomCount();
  }
  function addCustomRow(k, v) {
    var row = document.createElement("div"); row.className = "custom-row";
    row.innerHTML = '<input type="text" placeholder="name e.g. ref" aria-label="Parameter name" spellcheck="false"><input type="text" placeholder="value" aria-label="Parameter value" spellcheck="false"><button class="btn small danger" type="button" aria-label="Remove parameter">✕</button>';
    var ins = row.querySelectorAll("input"); ins[0].value = k || ""; ins[1].value = v || "";
    row.querySelector("button").addEventListener("click", function () { row.remove(); updateCustomCount(); update(); });
    $("customList").appendChild(row); updateCustomCount();
    return row;
  }
  function updateCustomCount() { var n = $$(".custom-row").length; $("customCount").textContent = n ? "(" + n + ")" : ""; }

  /* ------------------------------------------------------------------ */
  /* Builder rendering                                                    */
  /* ------------------------------------------------------------------ */
  var current = null;
  function update() {
    var st = readState();
    var res = build(st);
    current = res;
    LS.set("utmb_state", st);

    /* formatting preview under each field */
    FIELDS.forEach(function (f) {
      var el = document.querySelector('[data-clean="' + f.k + '"]');
      var raw = st[f.k] || "", fin = res.tags[f.k];
      if (raw && fin !== raw.trim()) { el.textContent = "Will be used as: " + (fin || "(empty)"); el.style.display = ""; }
      else { el.textContent = ""; el.style.display = "none"; }
    });

    /* output */
    var ready = res.parsed.ok && !!res.url;
    $("outUrl").innerHTML = ready ? res.html : '<span class="empty">' + (res.parsed.bad ? "That URL is not valid yet." : "Enter a website URL and the tags to see your link here.") + "</span>";
    $("outMeta").innerHTML = ready ? "<span>" + res.url.length + " characters</span><span>" + res.ours.length + " tags</span><span>Ctrl+Enter copies</span>" : "";
    ["copyUrl", "moreBtn", "qrPng", "qrSvg", "qrCopy"].forEach(function (id) { $(id).disabled = !ready; });
    $("copyParams").disabled = !res.paramStr;
    $("mbar").classList.toggle("show", ready); if (ready) $("mbarUrl").textContent = res.url;

    /* channel */
    var ch = predict(res.tags.source, res.tags.medium, res.tags.campaign), box = $("channelBox");
    if (!ch) { box.className = "channel"; box.innerHTML = '<div class="ch-ico">📊</div><div><div class="ch-name muted">Add source and medium</div><div class="ch-why">We predict the GA4 default channel group from your tags.</div></div>'; }
    else {
      box.className = "channel" + (ch.name === "Unassigned" ? " unassigned" : "");
      box.innerHTML = '<div class="ch-ico">' + ch.icon + '</div><div><div class="ch-name">' + esc(ch.name) + '</div><div class="ch-why">' + esc(ch.why) + "</div></div>";
    }

    /* check */
    var issues = (st.url || FIELDS.some(function (f) { return st[f.k]; })) ? lint(res) : null, list = $("issues");
    if (!issues) {
      list.innerHTML = '<li class="info"><span class="ic">i</span><span>We check your link for common tracking mistakes as you type.</span></li>';
      $("scoreRing").textContent = "–"; $("scoreRing").style.setProperty("--p", 0);
    } else {
      var sc = scoreOf(issues);
      $("scoreRing").textContent = sc; $("scoreRing").style.setProperty("--p", sc);
      $("scoreRing").style.setProperty("--sc", sc >= 90 ? "var(--ok)" : sc >= 60 ? "#e0a100" : "var(--danger)");
      if (!issues.some(function (i) { return i.lvl === "err" || i.lvl === "warn"; })) issues.unshift({ lvl: "ok", msg: "Looks great. This link is ready to use. Tip: never put UTM links on your own site's internal links." });
      list.innerHTML = "";
      var icon = { err: "!", warn: "!", info: "i", ok: "✓" };
      issues.forEach(function (it) {
        var li = document.createElement("li"); li.className = it.lvl;
        li.innerHTML = '<span class="ic">' + icon[it.lvl] + "</span><span>" + esc(it.msg) + "</span>";
        if (it.fix) { var b = document.createElement("button"); b.type = "button"; b.className = "fix"; b.textContent = it.fix.label; b.addEventListener("click", it.fix.run); li.appendChild(b); }
        list.appendChild(li);
      });
    }
    var needsFix = FIELDS.some(function (f) { var raw = st[f.k] || ""; return raw && cleanValue(raw) !== raw; });
    $("btnFixAll").classList.toggle("hidden", !needsFix);

    renderMediumChips(res.tags.source);
    markActivePreset(st);
    drawQRPreview();
  }
  var updateSoon = debounce(update, 120);

  function renderMediumChips(source) {
    var s = String(source || "").toLowerCase(), opts;
    if (srcIn(SRC.search, s)) opts = ["cpc", "organic", "display"];
    else if (srcIn(SRC.video, s)) opts = ["cpv", "video", "paid_social"];
    else if (srcIn(SRC.social, s) || srcIn(SRC.socialUnsure, s) || /site_source_name/.test(s)) opts = ["paid_social", "social"];
    else if (/mail|letter|klaviyo|hubspot|brevo|substack|convertkit/.test(s)) opts = ["email"];
    else opts = ["cpc", "paid_social", "email", "social", "referral", "display", "affiliate"];
    var cur = $("f_medium").value.trim().toLowerCase();
    $("medChips").innerHTML = opts.map(function (m) {
      var ch = predict(s || "x_unknown", m, ""); var label = ch ? ch.name : "";
      if (!s) label = { cpc: "Paid ads", paid_social: "Paid social", email: "Email", social: "Organic social", referral: "Referral", display: "Display", affiliate: "Affiliates" }[m] || label;
      return '<button type="button" class="chip' + (cur === m ? " on" : "") + '" data-med="' + esc(m) + '">' + esc(m) + " <small>" + esc(label) + "</small></button>";
    }).join("");
  }

  /* ------------------------------------------------------------------ */
  /* Presets UI                                                           */
  /* ------------------------------------------------------------------ */
  var templates = LS.get("utmb_tpls", []);
  function presetToState(p) { var st = {}; Object.keys(PRESET_MAP).forEach(function (k) { if (p[k] != null) st[PRESET_MAP[k]] = p[k]; }); return st; }
  var POPULAR = ["facebook_ads", "instagram_ads", "google_search", "tiktok_ads", "linkedin_ads", "facebook_post", "instagram_bio", "youtube_desc", "newsletter", "whatsapp", "qr_print", "gbp"];
  var presetsOpen = false;
  function renderPresets() {
    var q = $("presetSearch").value.trim().toLowerCase(), html = "";
    if (!q && !presetsOpen) {
      var mine = templates.slice(0, 6).map(function (t) { return '<button type="button" class="chip" data-preset="tpl:' + esc(t.id) + '">☆ ' + esc(t.name) + "</button>"; }).join("");
      $("presetGroups").innerHTML = '<div class="pgroup"><h3>Popular</h3><div class="chips">' + mine + POPULAR.map(function (id) { var p = PRESETS.filter(function (x) { return x.id === id; })[0]; return '<button type="button" class="chip" data-preset="' + p.id + '">' + esc(p.n) + "</button>"; }).join("") +
        '<button type="button" class="chip" id="presetMore" style="border-style:dashed;color:var(--accent)">Show all ' + PRESETS.length + " presets ▾</button></div></div>";
      markActivePreset(readState()); return;
    }
    GROUPS.forEach(function (g) {
      var items = g[0] === "mine" ? templates.map(function (t) { return { id: "tpl:" + t.id, n: t.name, mine: true }; }) : PRESETS.filter(function (p) { return p.g === g[0]; });
      if (q) items = items.filter(function (p) { var hay = (p.n + " " + (p.s || "") + " " + (p.m || "") + " " + g[1]).toLowerCase(); return q.split(/\s+/).every(function (w) { return hay.indexOf(w) > -1; }); });
      if (!items.length) return;
      html += '<div class="pgroup"><h3>' + esc(g[1]) + '</h3><div class="chips">' + items.map(function (p) {
        return '<button type="button" class="chip" data-preset="' + esc(p.id) + '">' + esc(p.n) + "</button>";
      }).join("") + "</div></div>";
    });
    if (!q) html += '<button type="button" class="linkbtn" id="presetLess" style="margin-top:8px">Show fewer ▴</button>';
    $("presetGroups").innerHTML = html || '<p class="small muted">No preset matches. Type the tags yourself below.</p>';
    markActivePreset(readState());
  }
  function applyPreset(id) {
    var st, note = "", where = "", name = "";
    if (id.indexOf("tpl:") === 0) {
      var t = templates.filter(function (x) { return "tpl:" + x.id === id; })[0]; if (!t) return;
      st = t.fields; name = t.name;
    } else {
      var p = PRESETS.filter(function (x) { return x.id === id; })[0]; if (!p) return;
      st = presetToState(p); note = p.note || ""; where = p.where || ""; name = p.n;
    }
    FIELDS.forEach(function (f) {
      var el = $("f_" + f.k), v = st[f.k];
      if (f.k === "source" || f.k === "medium") { el.value = v || ""; return; }
      if (v) el.value = v;
      else if (hasMacro(el.value) || (activePreset && activePreset.vals && el.value === activePreset.vals[f.k])) el.value = "";
    });
    if (st.custom && st.custom.length) { $("customList").innerHTML = ""; st.custom.forEach(function (c) { addCustomRow(c.k, c.v); }); $("customMore").open = true; }
    if (st.source_platform || st.creative_format || st.marketing_tactic) $("ga4More").open = true;
    activePreset = { id: id, vals: Object.assign({}, st) };
    var pn = $("presetNote");
    var parts = ["<b>" + esc(name) + "</b> applied."];
    if (!st.campaign) parts.push("Now type your campaign name.");
    if (note) parts.push(esc(note));
    if (where) parts.push("Paste the tags (“Copy tags only”) in: <b>" + esc(where) + "</b>.");
    pn.innerHTML = parts.join(" "); pn.classList.remove("hidden");
    update();
    if (!st.campaign) $("f_campaign").focus();
  }
  function markActivePreset(st) {
    $$("[data-preset]").forEach(function (b) {
      var on = activePreset && b.getAttribute("data-preset") === activePreset.id && (st.source || "") === (activePreset.vals.source || "") && (st.medium || "") === (activePreset.vals.medium || "");
      b.classList.toggle("on", !!on);
    });
  }

  /* ------------------------------------------------------------------ */
  /* History                                                              */
  /* ------------------------------------------------------------------ */
  var hist = LS.get("utmb_hist", []);
  function saveHist() { if (!LS.set("utmb_hist", hist)) { hist = hist.slice(0, 500); LS.set("utmb_hist", hist); } $("histCount").textContent = hist.length; refreshDatalists(); }
  function addHistory(res, quiet) {
    if (!res || !res.url) return;
    var e = hist.filter(function (h) { return h.url === res.url; })[0];
    if (e) { hist.splice(hist.indexOf(e), 1); e.t = Date.now(); }
    else { e = { id: uid(), t: Date.now(), url: res.url, tags: Object.assign({}, res.tags), state: res.state, note: "", star: false }; }
    hist.unshift(e); if (hist.length > 2000) hist.length = 2000;
    saveHist(); if (!quiet) renderHistory();
  }
  function renderHistory() {
    var q = $("histSearch").value.trim().toLowerCase(), starOnly = $("histStarOnly").checked;
    var items = hist.filter(function (h) {
      if (starOnly && !h.star) return false;
      if (!q) return true;
      return (h.url + " " + h.note + " " + Object.keys(h.tags || {}).map(function (k) { return h.tags[k]; }).join(" ")).toLowerCase().indexOf(q) > -1;
    });
    var ul = $("histList");
    if (!items.length) { ul.innerHTML = '<li class="empty-state" style="border-style:dashed">' + (hist.length ? "No links match your search." : "Links you copy will appear here.") + "</li>"; return; }
    ul.innerHTML = items.slice(0, 300).map(function (h) {
      var tg = h.tags || {}, d = new Date(h.t);
      return '<li data-id="' + h.id + '"><div class="ttl"><button type="button" class="star' + (h.star ? " on" : "") + '" data-hact="star" aria-label="Star">★</button>' +
        esc(tg.campaign || "(no campaign)") + ' <span class="pill">' + esc((tg.source || "?") + " / " + (tg.medium || "?")) + '</span><span class="spacer"></span><span class="small muted">' + esc(d.toLocaleDateString()) + "</span></div>" +
        '<div class="u">' + esc(h.url) + '</div><input type="text" class="note" data-hact="note" placeholder="Add a note (where you used it, who has it…)" value="' + esc(h.note || "") + '">' +
        '<div class="row" style="margin-top:6px"><button class="btn small" type="button" data-hact="copy">Copy</button><button class="btn small" type="button" data-hact="load">Edit in builder</button><button class="btn small danger" type="button" data-hact="del">Delete</button></div></li>';
    }).join("") + (items.length > 300 ? '<li class="small muted">Showing the newest 300. Use search to find older links.</li>' : "");
  }

  /* ------------------------------------------------------------------ */
  /* Templates                                                            */
  /* ------------------------------------------------------------------ */
  function saveTemplates() { LS.set("utmb_tpls", templates); renderTemplates(); renderPresets(); }
  function renderTemplates() {
    var ul = $("tplList");
    if (!templates.length) { ul.innerHTML = '<li class="empty-state" style="border-style:dashed">No templates yet. Fill in the Builder and click “Save as my template”.</li>'; return; }
    ul.innerHTML = templates.map(function (t) {
      var f = t.fields || {};
      var tags = FIELDS.filter(function (x) { return f[x.k]; }).map(function (x) { return x.key + "=" + f[x.k]; }).concat((f.custom || []).filter(function (c) { return c.k; }).map(function (c) { return c.k + "=" + c.v; }));
      return '<li data-id="' + t.id + '"><div class="ttl">' + esc(t.name) + '</div><div class="u">' + esc(tags.join("  ·  ")) + '</div><div class="row"><button class="btn small" type="button" data-tact="use">Use</button><button class="btn small" type="button" data-tact="rename">Rename</button><button class="btn small danger" type="button" data-tact="del">Delete</button></div></li>';
    }).join("");
  }

  /* ------------------------------------------------------------------ */
  /* Datalists                                                            */
  /* ------------------------------------------------------------------ */
  var KNOWN_SOURCES = ["google", "facebook", "instagram", "linkedin", "twitter", "tiktok", "youtube", "pinterest", "reddit", "snapchat", "bing", "quora", "whatsapp", "telegram", "newsletter", "mailchimp", "klaviyo", "hubspot", "sms", "fb", "ig", "threads", "discord", "medium", "producthunt", "taboola", "outbrain", "yahoo", "duckduckgo", "amazon", "ebay", "etsy"];
  var KNOWN_MEDIUMS = [["cpc", "Paid search / ads"], ["paid_social", "Paid social ads"], ["display", "Display / banners"], ["cpm", "Paid per impression"], ["cpv", "Paid video"], ["email", "Email"], ["social", "Organic social posts"], ["organic", "Organic search"], ["referral", "Links from other sites"], ["affiliate", "Affiliate partners"], ["video", "Organic video"], ["sms", "Text messages"], ["push", "Push notifications"], ["audio", "Podcast / audio ads"], ["retargeting", "Retargeting ads"], ["paid_influencer", "Paid influencer"]];
  function refreshDatalists() {
    var srcs = {}, camps = {};
    hist.forEach(function (h) { if (h.tags) { if (h.tags.source) srcs[h.tags.source] = 1; if (h.tags.campaign) camps[h.tags.campaign] = 1; } });
    $("dl_source").innerHTML = Object.keys(srcs).concat(KNOWN_SOURCES.filter(function (s) { return !srcs[s]; })).map(function (s) { return '<option value="' + esc(s) + '">'; }).join("");
    $("dl_medium").innerHTML = KNOWN_MEDIUMS.map(function (m) { return '<option value="' + m[0] + '">' + esc(m[1]) + "</option>"; }).join("");
    $("dl_campaign").innerHTML = Object.keys(camps).slice(0, 80).map(function (s) { return '<option value="' + esc(s) + '">'; }).join("");
  }

  /* ------------------------------------------------------------------ */
  /* QR codes                                                             */
  /* ------------------------------------------------------------------ */
  var qrLogo = null; /* HTMLImageElement */
  var qrOpts = Object.assign({ fg: "#0c1a3a", bg: "#ffffff", style: "square", size: "1024" }, LS.get("utmb_qr", {}));
  function qrMatrix(text) {
    if (typeof window.qrcode !== "function") throw new Error("lib");
    window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs["UTF-8"];
    var qr = window.qrcode(0, qrLogo ? "H" : "M"); qr.addData(text); qr.make();
    var n = qr.getModuleCount(), m = [];
    for (var r = 0; r < n; r++) { m.push([]); for (var c = 0; c < n; c++) m[r].push(qr.isDark(r, c)); }
    return m;
  }
  function inFinder(r, c, n) { return (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7); }
  function logoBox(n) { var s = Math.floor(n * 0.21); if (s % 2 !== n % 2) s++; var o = (n - s) / 2; return { o: o, s: s }; }
  function inLogo(r, c, n) { if (!qrLogo) return false; var b = logoBox(n); return r >= b.o - 0.5 && r < b.o + b.s + 0.5 && c >= b.o - 0.5 && c < b.o + b.s + 0.5; }
  function rr(ctx, x, y, w, h, rad) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, rad); else ctx.rect(x, y, w, h); ctx.fill(); }
  function drawQR(canvas, text, px) {
    var m = qrMatrix(text), n = m.length, q = 4, cell = px / (n + q * 2), ctx = canvas.getContext("2d");
    canvas.width = px; canvas.height = px;
    ctx.fillStyle = qrOpts.bg; ctx.fillRect(0, 0, px, px);
    ctx.fillStyle = qrOpts.fg;
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      if (!m[r][c] || inFinder(r, c, n) || inLogo(r, c, n)) continue;
      var x = (c + q) * cell, y = (r + q) * cell;
      if (qrOpts.style === "dots") { ctx.beginPath(); ctx.arc(x + cell / 2, y + cell / 2, cell * 0.5, 0, Math.PI * 2); ctx.fill(); }
      else if (qrOpts.style === "rounded") rr(ctx, x + cell * 0.04, y + cell * 0.04, cell * 0.92, cell * 0.92, cell * 0.35);
      else ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(cell + 0.5), Math.ceil(cell + 0.5));
    }
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(function (p) {
      var x = (p[1] + q) * cell, y = (p[0] + q) * cell, round = qrOpts.style !== "square";
      ctx.fillStyle = qrOpts.fg; rr(ctx, x, y, 7 * cell, 7 * cell, round ? cell * 1.6 : 0);
      ctx.fillStyle = qrOpts.bg; rr(ctx, x + cell, y + cell, 5 * cell, 5 * cell, round ? cell * 1.1 : 0);
      ctx.fillStyle = qrOpts.fg; rr(ctx, x + 2 * cell, y + 2 * cell, 3 * cell, 3 * cell, round ? cell * 0.8 : 0);
    });
    if (qrLogo) {
      var b = logoBox(n), lx = (b.o + q) * cell, ly = lx, ls = b.s * cell;
      ctx.fillStyle = qrOpts.bg; rr(ctx, lx, ly, ls, ls, cell);
      var pad = cell * 0.6, iw = qrLogo.naturalWidth, ih = qrLogo.naturalHeight, sc = Math.min((ls - pad * 2) / iw, (ls - pad * 2) / ih);
      ctx.drawImage(qrLogo, lx + (ls - iw * sc) / 2, ly + (ls - ih * sc) / 2, iw * sc, ih * sc);
    }
    return n;
  }
  function qrSVG(text) {
    var m = qrMatrix(text), n = m.length, q = 4, W = n + q * 2, body = "";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      if (!m[r][c] || inFinder(r, c, n) || inLogo(r, c, n)) continue;
      var x = c + q, y = r + q;
      if (qrOpts.style === "dots") body += '<circle cx="' + (x + 0.5) + '" cy="' + (y + 0.5) + '" r="0.5"/>';
      else if (qrOpts.style === "rounded") body += '<rect x="' + (x + 0.04) + '" y="' + (y + 0.04) + '" width="0.92" height="0.92" rx="0.35"/>';
      else body += '<rect x="' + x + '" y="' + y + '" width="1.02" height="1.02"/>';
    }
    var round = qrOpts.style !== "square";
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(function (p) {
      var x = p[1] + q, y = p[0] + q;
      body += '<path fill-rule="evenodd" d="' + rrPath(x, y, 7, round ? 1.6 : 0) + rrPath(x + 1, y + 1, 5, round ? 1.1 : 0) + '"/>';
      body += '<rect x="' + (x + 2) + '" y="' + (y + 2) + '" width="3" height="3" rx="' + (round ? 0.8 : 0) + '"/>';
    });
    var logo = "";
    if (qrLogo) {
      var b = logoBox(n), o = b.o + q, s = b.s, pad = 0.6, iw = qrLogo.naturalWidth, ih = qrLogo.naturalHeight, sc = Math.min((s - pad * 2) / iw, (s - pad * 2) / ih);
      var cv = document.createElement("canvas"); cv.width = iw; cv.height = ih; cv.getContext("2d").drawImage(qrLogo, 0, 0);
      logo = '<rect x="' + o + '" y="' + o + '" width="' + s + '" height="' + s + '" rx="1" fill="' + qrOpts.bg + '"/><image x="' + (o + (s - iw * sc) / 2) + '" y="' + (o + (s - ih * sc) / 2) + '" width="' + iw * sc + '" height="' + ih * sc + '" href="' + cv.toDataURL("image/png") + '"/>';
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + W + '" width="1024" height="1024" shape-rendering="' + (qrOpts.style === "square" ? "crispEdges" : "geometricPrecision") + '"><rect width="' + W + '" height="' + W + '" fill="' + qrOpts.bg + '"/><g fill="' + qrOpts.fg + '">' + body + "</g>" + logo + "</svg>";
  }
  function rrPath(x, y, s, r) {
    if (!r) return "M" + x + " " + y + "h" + s + "v" + s + "h-" + s + "z";
    return "M" + (x + r) + " " + y + "h" + (s - 2 * r) + "a" + r + " " + r + " 0 0 1 " + r + " " + r + "v" + (s - 2 * r) + "a" + r + " " + r + " 0 0 1 -" + r + " " + r + "h-" + (s - 2 * r) + "a" + r + " " + r + " 0 0 1 -" + r + " -" + r + "v-" + (s - 2 * r) + "a" + r + " " + r + " 0 0 1 " + r + " -" + r + "z";
  }
  function contrastOK() {
    function lum(h) { h = h.replace("#", ""); var v = [0, 2, 4].map(function (i) { var c = parseInt(h.substr(i, 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }
    var a = lum(qrOpts.fg), b = lum(qrOpts.bg);
    return { ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), inverted: a > b };
  }
  var drawQRPreview = debounce(function () {
    var note = $("qrNote"), cv = $("qrCanvas");
    if (!current || !current.url) { var ctx = cv.getContext("2d"); cv.width = 300; cv.height = 300; ctx.fillStyle = "#f5f6fa"; ctx.fillRect(0, 0, 300, 300); note.classList.add("hidden"); return; }
    try {
      var n = drawQR(cv, current.url, 300), msgs = [];
      var c = contrastOK();
      if (c.ratio < 3) msgs.push("Colors are too close; many phones will not scan this. Use a darker code color.");
      else if (c.inverted) msgs.push("Light code on a dark background: some older scanner apps struggle with this.");
      if (n > 65) msgs.push("This link makes a dense QR code. A shorter link scans more easily from far away.");
      note.textContent = msgs.join(" "); note.classList.toggle("hidden", !msgs.length);
    } catch (e) {
      note.textContent = e.message === "lib" ? "The QR code library could not load. Check your internet connection and refresh." : "This link is too long for a QR code. Shorten it first.";
      note.classList.remove("hidden");
    }
  }, 150);
  function qrName(tags, ext) { return "qr_" + fileSafe([tags.campaign, tags.source, tags.content].filter(Boolean).join("_")) + "." + ext; }
  function qrBlob(text, px) { return new Promise(function (ok, bad) { try { var cv = document.createElement("canvas"); drawQR(cv, text, px); cv.toBlob(function (b) { b ? ok(b) : bad(new Error("blob")); }, "image/png"); } catch (e) { bad(e); } }); }

  /* ------------------------------------------------------------------ */
  /* Local files (read here; they never leave the browser)                */
  /* The site's quota check counts uploads of image/PDF files; text and   */
  /* logo files used by this tool are read locally, so we handle them     */
  /* before that check sees them.                                         */
  /* ------------------------------------------------------------------ */
  window.addEventListener("change", function (e) {
    var el = e.target;
    if (!el || el.type !== "file" || !el.getAttribute || !el.getAttribute("data-local")) return;
    e.stopImmediatePropagation();
    var f = el.files && el.files[0]; el.value === "" || setTimeout(function () { try { el.value = ""; } catch (x) { /* ignore */ } }, 0);
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) { toast("That file is too big (max 20 MB)."); return; }
    if (el.id === "qrLogo") return readLogo(f);
    var rd = new FileReader();
    rd.onload = function () { onLocalText(el.id, String(rd.result || "")); };
    rd.onerror = function () { toast("Could not read the file."); };
    rd.readAsText(f);
  }, true);
  window.addEventListener("dragover", function (e) { if (e.target && e.target.id === "csvText") { e.preventDefault(); } }, true);
  window.addEventListener("drop", function (e) {
    if (!e.target || e.target.id !== "csvText") return;
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (!f) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var rd = new FileReader(); rd.onload = function () { $("csvText").value = String(rd.result || ""); toast("CSV loaded"); }; rd.readAsText(f);
  }, true);
  function readLogo(f) {
    if (!/^image\//.test(f.type)) { toast("Pick an image file for the logo."); return; }
    var rd = new FileReader();
    rd.onload = function () { var img = new Image(); img.onload = function () { qrLogo = img; $("qrLogoClear").classList.remove("hidden"); $("qrLogoBtn").textContent = "Change logo"; drawQRPreview(); }; img.onerror = function () { toast("Could not open that image."); }; img.src = rd.result; };
    rd.readAsDataURL(f);
  }
  function onLocalText(id, text) {
    if (id === "csvFile") { $("csvText").value = text; toast("CSV loaded. Click Generate links."); return; }
    var data; try { data = JSON.parse(text); } catch (e) { toast("That is not a valid backup or template file."); return; }
    if (id === "tplFile") {
      var list = Array.isArray(data) ? data : (data.templates || data.tpls || []);
      var n = importTemplates(list); toast(n ? "Imported " + n + " template" + (n > 1 ? "s" : "") : "No new templates found");
    } else if (id === "bkFile") {
      if (!data || data.app !== "wwt-utm-builder") { toast("That is not a UTM Builder backup file."); return; }
      if (data.rules) { rules = Object.assign({}, DEFAULT_RULES, data.rules); LS.set("utmb_rules", rules); loadRulesUI(); }
      var nt = importTemplates(data.templates || []);
      var known = {}; hist.forEach(function (h) { known[h.url] = 1; });
      var nh = 0; (data.history || []).forEach(function (h) { if (h && h.url && !known[h.url]) { hist.push(h); nh++; } });
      hist.sort(function (a, b) { return (b.t || 0) - (a.t || 0); }); saveHist(); renderHistory();
      toast("Restored: rules, " + nt + " templates, " + nh + " links"); update();
    }
  }
  function importTemplates(list) {
    var names = {}, n = 0; templates.forEach(function (t) { names[t.name] = 1; });
    (list || []).forEach(function (t) { if (t && t.name && t.fields && !names[t.name]) { templates.push({ id: uid(), name: String(t.name).slice(0, 80), fields: t.fields }); names[t.name] = 1; n++; } });
    saveTemplates(); return n;
  }

  /* ------------------------------------------------------------------ */
  /* Bulk                                                                 */
  /* ------------------------------------------------------------------ */
  var bulkMode = "list", bulkRows = [];
  var MX_CHANNELS = [
    ["google", "cpc", "Google Ads"], ["bing", "cpc", "Microsoft Ads"], ["facebook", "paid_social", "Facebook Ads"], ["instagram", "paid_social", "Instagram Ads"],
    ["linkedin", "paid_social", "LinkedIn Ads"], ["tiktok", "paid_social", "TikTok Ads"], ["twitter", "paid_social", "X Ads"], ["pinterest", "paid_social", "Pinterest Ads"],
    ["youtube", "cpv", "YouTube Ads"], ["google", "display", "Google Display"], ["facebook", "social", "Facebook post"], ["instagram", "social", "Instagram post"],
    ["linkedin", "social", "LinkedIn post"], ["twitter", "social", "X post"], ["youtube", "video", "YouTube description"], ["tiktok", "social", "TikTok post"],
    ["newsletter", "email", "Email newsletter"], ["sms", "sms", "SMS"], ["whatsapp", "social", "WhatsApp"], ["telegram", "social", "Telegram"],
    ["partner", "affiliate", "Affiliate"], ["flyer", "qr_code", "QR on print"]
  ];
  function pathSlug(u) { var p = parseUrl(u); if (!p.ok) return ""; var path = decodeURIComponent(p.url.pathname).replace(/^\/+|\/+$/g, "").replace(/\.[a-z0-9]{2,5}$/i, ""); return cleanValue(path.replace(/\//g, " ") || "home", Object.assign({}, rules, { lower: true, special: true, space: rules.space === "-" ? "-" : "_", collapse: true })); }
  function bulkGenerate() {
    var rows = [], st0 = readState(), status = $("bulkStatus");
    if (bulkMode === "list") {
      var urls = $("bulkUrls").value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
      if (!urls.length) { toast("Paste at least one URL"); return; }
      urls.forEach(function (u) { var st = Object.assign({}, st0, { url: u }); if ($("bulkSlug").checked) st.content = pathSlug(u); rows.push(build(st)); });
    } else if (bulkMode === "matrix") {
      var mu = $("mxUrls").value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
      var camp = $("mxCampaign").value.trim(), chs = $$("#mxChannels input:checked").map(function (i) { return MX_CHANNELS[+i.value]; });
      var contents = $("mxContents").value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
      if (!mu.length) { toast("Add a landing page URL"); return; }
      if (!camp) { toast("Add a campaign name"); $("mxCampaign").focus(); return; }
      if (!chs.length) { toast("Pick at least one channel"); return; }
      if (!contents.length) contents = [""];
      mu.forEach(function (u) { chs.forEach(function (c) { contents.forEach(function (ct) { rows.push(build({ url: u, source: c[0], medium: c[1], campaign: camp, id: $("mxId").value, content: ct, custom: [] })); }); }); });
    } else {
      var parsed = parseCSV($("csvText").value);
      if (parsed.length < 2) { toast("Paste a CSV with a header row and at least one data row"); return; }
      var head = parsed[0].map(function (h) { return String(h).trim(); });
      var map = head.map(function (h) {
        var l = h.toLowerCase().replace(/[\s-]+/g, "_");
        if (/^(url|link|website|website_url|destination|destination_url|landing_page|landing_page_url|final_url|page|page_url)$/.test(l)) return { f: "url" };
        var k = l.replace(/^utm_/, ""); if (k === "campaign_id") k = "id"; if (k === "campaign_name") k = "campaign"; if (k === "keyword") k = "term";
        if (FIELDS.some(function (f) { return f.k === k; })) return { f: k };
        return h ? { custom: h } : null;
      });
      if (!map.some(function (m) { return m && m.f === "url"; })) { toast('Your CSV needs a "url" column'); return; }
      parsed.slice(1).forEach(function (r) {
        if (!r.some(function (c) { return String(c).trim(); })) return;
        var st = { custom: [] };
        map.forEach(function (m, i) { if (!m) return; var v = r[i] == null ? "" : String(r[i]); if (m.f) st[m.f] = v; else if (v.trim()) st.custom.push({ k: m.custom, v: v }); });
        rows.push(build(st));
      });
    }
    bulkRows = rows.map(function (res) { var is = lint(res); return { res: res, issues: is, ch: predict(res.tags.source, res.tags.medium, res.tags.campaign) }; });
    renderBulk(); status.textContent = ""; hit("use");
  }
  function parseCSV(text) {
    text = String(text || "").replace(/^﻿/, "");
    var first = text.split(/\r?\n/)[0] || "", d = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? "\t" : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : ",";
    var rows = [], row = [], cell = "", q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === d) { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  function renderBulk() {
    var box = $("bulkResults"); box.classList.remove("hidden");
    var bad = bulkRows.filter(function (r) { return r.issues.some(function (i) { return i.lvl === "err"; }); }).length;
    $("bulkTitle").textContent = bulkRows.length + " link" + (bulkRows.length === 1 ? "" : "s") + (bad ? " · " + bad + " need fixing" : " · all good");
    var html = "<thead><tr><th>#</th><th>Campaign URL</th><th>Source</th><th>Medium</th><th>Campaign</th><th>Content</th><th>GA4 channel</th><th>Check</th><th></th></tr></thead><tbody>";
    bulkRows.slice(0, 2000).forEach(function (r, i) {
      var t = r.res.tags, errs = r.issues.filter(function (x) { return x.lvl === "err"; }), warns = r.issues.filter(function (x) { return x.lvl === "warn"; });
      var pill = errs.length ? '<span class="pill bad" title="' + esc(errs.concat(warns).map(function (x) { return x.msg; }).join("\n")) + '">' + errs.length + " error" + (errs.length > 1 ? "s" : "") + "</span>" : warns.length ? '<span class="pill warn" title="' + esc(warns.map(function (x) { return x.msg; }).join("\n")) + '">' + warns.length + " warning" + (warns.length > 1 ? "s" : "") + "</span>" : '<span class="pill ok">OK</span>';
      html += "<tr><td>" + (i + 1) + '</td><td class="url">' + esc(r.res.url || r.res.state.url || "(invalid URL)") + "</td><td>" + esc(t.source) + "</td><td>" + esc(t.medium) + "</td><td>" + esc(t.campaign) + "</td><td>" + esc(t.content) + "</td><td>" + (r.ch ? '<span class="pill' + (r.ch.name === "Unassigned" ? " bad" : "") + '">' + esc(r.ch.name) + "</span>" : "") + "</td><td>" + pill + '</td><td><button class="btn small" type="button" data-bcopy="' + i + '"' + (r.res.url ? "" : " disabled") + ">Copy</button></td></tr>";
    });
    if (bulkRows.length > 2000) html += '<tr><td colspan="9" class="muted">Showing the first 2,000 rows. Downloads include all ' + bulkRows.length + ".</td></tr>";
    $("bulkTable").innerHTML = html + "</tbody>";
    box.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function bulkCSV() {
    var custom = {}; bulkRows.forEach(function (r) { r.res.ours.forEach(function (p) { if (p.custom) custom[p.key] = 1; }); });
    var ck = Object.keys(custom);
    var rows = [["campaign_url", "landing_page"].concat(FIELDS.map(function (f) { return f.key; }), ck, ["ga4_channel", "check"])];
    bulkRows.forEach(function (r) {
      var t = r.res.tags, cv = {}; r.res.ours.forEach(function (p) { if (p.custom) cv[p.key] = p.val; });
      rows.push([r.res.url, r.res.state.url].concat(FIELDS.map(function (f) { return t[f.k]; }), ck.map(function (k) { return cv[k] || ""; }), [r.ch ? r.ch.name : "", r.issues.filter(function (i) { return i.lvl === "err" || i.lvl === "warn"; }).map(function (i) { return i.msg; }).join(" | ") || "OK"]));
    });
    return toCSV(rows);
  }
  var zipLoading = null;
  function loadZip() {
    if (window.JSZip) return Promise.resolve(window.JSZip);
    if (zipLoading) return zipLoading;
    zipLoading = new Promise(function (ok, bad) { var s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js"; s.onload = function () { ok(window.JSZip); }; s.onerror = function () { zipLoading = null; bad(new Error("zip")); }; document.head.appendChild(s); });
    return zipLoading;
  }

  /* ------------------------------------------------------------------ */
  /* Inspector                                                            */
  /* ------------------------------------------------------------------ */
  var insClean = [];
  function inspect() {
    var lines = $("insInput").value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean), out = $("insOut");
    insClean = [];
    if (!lines.length) { toast("Paste a link first"); return; }
    var stripClicks = $("insClickIds").checked;
    out.innerHTML = lines.slice(0, 200).map(function (line, idx) {
      var P = parseUrl(line);
      if (!P.ok) return '<div class="card insp"><b>' + esc(line) + '</b><ul class="issues"><li class="err"><span class="ic">!</span><span>This is not a valid URL.</span></li></ul></div>';
      var st = { url: line, custom: [] }, tags = {}, clicks = [];
      var hashPairs = [];
      if (/utm_/.test(P.hash)) { var hq = P.hash.indexOf("?") > -1 ? P.hash.slice(P.hash.indexOf("?") + 1) : P.hash.slice(1); hashPairs = hq.split("&").filter(Boolean); }
      P.pairs.forEach(function (p) {
        var lk = p.dk.toLowerCase();
        if (KEY2F[lk]) { st[KEY2F[lk].k] = p.dv; tags[KEY2F[lk].k] = p.dv; }
        else if (CLICK_SET[lk]) clicks.push(p);
      });
      /* lint on the real values: no cleaning */
      var none = { lower: false, space: "", special: false, collapse: false };
      var res = { state: st, parsed: P, tags: {}, raw: {}, ours: [], url: line };
      FIELDS.forEach(function (f) { res.tags[f.k] = (tags[f.k] || "").trim(); res.raw[f.k] = tags[f.k] || ""; if (res.tags[f.k]) res.ours.push({ key: f.key, val: res.tags[f.k] }); });
      var saved = rules; rules = Object.assign({}, rules, none, { allowSource: saved.allowSource, allowMedium: saved.allowMedium, reqId: false });
      var issues = lint(res, { inspect: true }); rules = saved;
      if (clicks.length) issues.push({ lvl: "info", msg: "Has click IDs: " + clicks.map(function (p) { return p.dk; }).join(", ") + ". These belong to one past click; don't reuse them in new links." });
      var ch = predict(res.tags.source, res.tags.medium, res.tags.campaign);
      var keep = P.pairs.filter(function (p) { var lk = p.dk.toLowerCase(); return !/^utm_/.test(lk) && !(stripClicks && CLICK_SET[lk]); }).map(function (p) { return p.raw; });
      var hash = P.hash; if (hashPairs.length) hash = "";
      var clean = P.base + (keep.length ? "?" + keep.join("&") : "") + hash;
      insClean.push(clean);
      var kv = P.pairs.map(function (p) { var lk = p.dk.toLowerCase(), role = KEY2F[lk] ? KEY2F[lk].label : CLICK_SET[lk] ? "Click ID (tracking)" : "Other parameter"; return "<div>" + esc(p.dk) + "</div><div>" + esc(p.dv) + ' <span class="muted small">· ' + esc(role) + "</span></div>"; }).join("");
      if (hashPairs.length) kv += hashPairs.map(function (h) { return "<div>#" + esc(h.split("=")[0]) + "</div><div>" + esc(safeDecode(h.split("=")[1] || "")) + ' <span class="muted small">· after # (not read)</span></div>'; }).join("");
      var icon = { err: "!", warn: "!", info: "i", ok: "✓" };
      if (!issues.some(function (i) { return i.lvl === "err" || i.lvl === "warn"; })) issues.unshift({ lvl: "ok", msg: "No problems found." });
      return '<div class="card insp"><div class="row"><b style="word-break:break-all">' + esc(P.url.hostname + P.url.pathname) + '</b><span class="spacer"></span>' + (ch ? '<span class="pill' + (ch.name === "Unassigned" ? " bad" : "") + '">' + ch.icon + " " + esc(ch.name) + "</span>" : '<span class="pill warn">No UTM tags</span>') + "</div>" +
        (ch ? '<p class="small muted" style="margin:6px 0 0">' + esc(ch.why) + "</p>" : "") +
        (kv ? '<div class="kv">' + kv + "</div>" : '<p class="small muted">This URL has no query parameters.</p>') +
        '<ul class="issues">' + issues.map(function (i) { return '<li class="' + i.lvl + '"><span class="ic">' + icon[i.lvl] + "</span><span>" + esc(i.msg) + "</span></li>"; }).join("") + "</ul>" +
        '<div class="f" style="margin-top:12px"><label>Clean link (no UTM tags' + (stripClicks ? ", no click IDs" : "") + ')</label><div class="out" style="min-height:0;margin:0">' + esc(clean) + "</div></div>" +
        '<div class="row" style="margin-top:10px"><button class="btn small" type="button" data-icopy="' + idx + '">Copy clean link</button><button class="btn small" type="button" data-iedit="' + idx + '">Fix in builder</button></div></div>';
    }).join("");
    $("insCopyClean").classList.toggle("hidden", insClean.length < 2);
    out._lines = lines; hit("use");
  }

  /* ------------------------------------------------------------------ */
  /* Rules UI                                                             */
  /* ------------------------------------------------------------------ */
  function loadRulesUI() {
    $("r_lower").checked = rules.lower; $("r_space").value = rules.space; $("r_special").checked = rules.special; $("r_collapse").checked = rules.collapse;
    $("r_autosave").checked = rules.autosave; $("r_reqid").checked = rules.reqId;
    $("r_allowSource").value = rules.allowSource.join("\n"); $("r_allowMedium").value = rules.allowMedium.join("\n");
  }
  function lines2list(v) { var o = []; v.split(/\r?\n|,/).forEach(function (s) { s = s.trim(); if (s && o.indexOf(s) < 0) o.push(s); }); return o; }
  var rulesSavedT;
  function saveRulesUI() {
    rules = { lower: $("r_lower").checked, space: $("r_space").value, special: $("r_special").checked, collapse: $("r_collapse").checked, autosave: $("r_autosave").checked, reqId: $("r_reqid").checked, allowSource: lines2list($("r_allowSource").value), allowMedium: lines2list($("r_allowMedium").value) };
    LS.set("utmb_rules", rules); $("rulesSaved").textContent = "✓ Saved"; clearTimeout(rulesSavedT); rulesSavedT = setTimeout(function () { $("rulesSaved").textContent = ""; }, 1600);
    update();
  }

  /* ------------------------------------------------------------------ */
  /* Share link (#s=...)                                                  */
  /* ------------------------------------------------------------------ */
  function b64e(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function b64d(s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return decodeURIComponent(escape(atob(s))); }
  function shareLink(st) { var o = {}; Object.keys(st).forEach(function (k) { if (k === "custom") { if (st.custom.length) o.custom = st.custom; } else if (st[k]) o[k] = st[k]; }); return location.origin + location.pathname + "#s=" + b64e(JSON.stringify(o)); }

  /* ------------------------------------------------------------------ */
  /* Copy actions                                                         */
  /* ------------------------------------------------------------------ */
  function afterCopy() {
    hit("use");
    if (rules.autosave) addHistory(current);
    var errs = lint(current).filter(function (i) { return i.lvl === "err"; });
    return errs.length ? " — but check the " + errs.length + " problem" + (errs.length > 1 ? "s" : "") + " in Link check" : "";
  }
  function copyMain() { if (!current || !current.url) return; var extra = afterCopy(); copyText(current.url, "Link copied" + extra); }

  /* ------------------------------------------------------------------ */
  /* Wire up                                                              */
  /* ------------------------------------------------------------------ */
  function selectTab(name, focus) {
    $$('.tabs [role="tab"]').forEach(function (b) {
      var on = b.getAttribute("data-tab") === name;
      b.setAttribute("aria-selected", on ? "true" : "false"); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus();
      $("tab-" + b.getAttribute("data-tab")).classList.toggle("hidden", !on);
    });
    if (name === "bulk") updateBulkUsing();
    if (name === "library") { renderHistory(); renderTemplates(); }
  }
  function updateBulkUsing() {
    var t = current ? current.tags : {};
    var parts = FIELDS.filter(function (f) { return t[f.k]; }).map(function (f) { return "<code>" + esc(f.key) + "=" + esc(t[f.k]) + "</code>"; });
    $("bulkUsing").innerHTML = parts.length ? "Tags from the Builder tab: " + parts.join(" ") + ' <button class="linkbtn" type="button" id="toBuilder">Edit tags</button>' : '<span style="color:var(--danger)">No tags yet.</span> <button class="linkbtn" type="button" id="toBuilder">Add tags in the Builder tab first</button>';
  }

  function init() {
    /* tabs */
    $$('.tabs [role="tab"]').forEach(function (b) { b.addEventListener("click", function () { selectTab(b.getAttribute("data-tab")); }); });
    document.querySelector(".tabs").addEventListener("keydown", function (e) {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      var tabs = $$('.tabs [role="tab"]'), i = tabs.indexOf(document.activeElement); if (i < 0) return;
      i = (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length; selectTab(tabs[i].getAttribute("data-tab"), true); e.preventDefault();
    });
    document.addEventListener("click", function (e) { if (e.target && e.target.id === "toBuilder") selectTab("build"); });

    /* fields */
    FIELDS.forEach(function (f) { $("f_" + f.k).addEventListener("input", updateSoon); });
    var lastFocus = $("f_campaign");
    $$("#tab-build input[type=text]").forEach(function (el) { el.addEventListener("focus", function () { lastFocus = el; }); });
    $("f_url").addEventListener("input", updateSoon);
    function absorbUrl() {
      var P = parseUrl($("f_url").value); if (!P.ok) return;
      var moved = [], kept = [];
      P.pairs.forEach(function (p) {
        var f = KEY2F[p.dk.toLowerCase()]; if (!f || !p.dv) return;
        var el = $("f_" + f.k);
        if (!el.value.trim() || el.value.trim() === p.dv) { el.value = p.dv; moved.push(f.key); } else kept.push(f.key + "=" + p.dv);
      });
      if (!moved.length && !kept.length) { $("urlNotice").classList.add("hidden"); return; }
      var keep = P.pairs.filter(function (p) { return !KEY2F[p.dk.toLowerCase()]; }).map(function (p) { return p.raw; });
      $("f_url").value = P.base + (keep.length ? "?" + keep.join("&") : "") + P.hash;
      if (moved.some(function (k) { return /platform|format|tactic/.test(k); })) $("ga4More").open = true;
      var n = $("urlNotice"), msg = [];
      if (moved.length) msg.push("Moved " + moved.length + " tag" + (moved.length > 1 ? "s" : "") + " from your URL into the fields: " + moved.join(", ") + ".");
      if (kept.length) msg.push("Replaced old tag" + (kept.length > 1 ? "s" : "") + " " + kept.join(", ") + " with what you already typed.");
      n.textContent = msg.join(" "); n.classList.remove("hidden");
      update();
    }
    $("f_url").addEventListener("paste", function () { setTimeout(absorbUrl, 0); });
    $("f_url").addEventListener("change", absorbUrl);
    $("addCustom").addEventListener("click", function () { var r = addCustomRow("", ""); r.querySelector("input").focus(); });
    $("customList").addEventListener("input", updateSoon);
    $("customList").addEventListener("focusin", function (e) { if (e.target.tagName === "INPUT") lastFocus = e.target; });
    $("medChips").addEventListener("click", function (e) { var b = e.target.closest("[data-med]"); if (!b) return; $("f_medium").value = b.getAttribute("data-med"); update(); });
    $("tokens").addEventListener("mousedown", function (e) { if (e.target.closest("[data-tok]")) e.preventDefault(); });
    $("tokens").addEventListener("click", function (e) {
      var b = e.target.closest("[data-tok]"); if (!b) return; var el = lastFocus || $("f_campaign"), tok = b.getAttribute("data-tok");
      var s = el.selectionStart != null ? el.selectionStart : el.value.length, en = el.selectionEnd != null ? el.selectionEnd : s;
      el.value = el.value.slice(0, s) + tok + el.value.slice(en); el.focus(); try { el.setSelectionRange(s + tok.length, s + tok.length); } catch (x) { /* ignore */ } update();
    });
    $("btnClear").addEventListener("click", function () { writeState({ url: $("f_url").value, custom: [] }, true); activePreset = null; $("presetNote").classList.add("hidden"); update(); toast("Tags cleared (URL kept)"); });
    function fixAll() { FIELDS.forEach(function (f) { var el = $("f_" + f.k); el.value = cleanValue(el.value); }); update(); toast("Formatting fixed"); }
    $("btnFixAll").addEventListener("click", fixAll); $("btnFixAll2").addEventListener("click", fixAll);
    $("btnSaveTpl").addEventListener("click", function () {
      var st = readState(); delete st.url;
      if (!FIELDS.some(function (f) { return st[f.k]; })) { toast("Fill in some tags first"); return; }
      var name = prompt("Name this template", [st.source, st.medium].filter(Boolean).join(" / ") || "My template"); if (!name) return;
      templates.unshift({ id: uid(), name: name.trim().slice(0, 80), fields: st }); saveTemplates(); toast("Template saved");
    });

    /* presets */
    renderPresets();
    $("presetSearch").addEventListener("input", renderPresets);
    $("presetGroups").addEventListener("click", function (e) { if (e.target.id === "presetMore" || e.target.id === "presetLess") { presetsOpen = e.target.id === "presetMore"; renderPresets(); return; } var b = e.target.closest("[data-preset]"); if (b) applyPreset(b.getAttribute("data-preset")); });

    /* output */
    $("copyUrl").addEventListener("click", copyMain);
    $("mbarCopy").addEventListener("click", copyMain);
    $("mbarView").addEventListener("click", function () { $("outUrl").scrollIntoView({ behavior: "smooth", block: "center" }); });
    $("copyParams").addEventListener("click", function () { if (!current || !current.paramStr) return; hit("use"); copyText(current.paramStr, "Tags copied – paste them into the URL parameters field"); });
    document.addEventListener("keydown", function (e) { if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !$("tab-build").classList.contains("hidden")) { e.preventDefault(); copyMain(); } });
    var menu = $("moreMenu");
    $("moreBtn").addEventListener("click", function (e) { e.stopPropagation(); var open = menu.classList.toggle("hidden") === false; $("moreBtn").setAttribute("aria-expanded", open ? "true" : "false"); });
    document.addEventListener("click", function (e) { if (!e.target.closest(".menuwrap")) { menu.classList.add("hidden"); $("moreBtn").setAttribute("aria-expanded", "false"); } });
    menu.addEventListener("click", function (e) {
      var b = e.target.closest("[data-act]"); if (!b || !current || !current.url) return; var act = b.getAttribute("data-act"); menu.classList.add("hidden");
      var u = current.url, txt = current.tags.campaign || current.parsed.url.hostname;
      if (act === "open") { if (hasMacro(u)) toast("Note: macros stay unfilled when you open it yourself"); window.open(u, "_blank", "noopener"); if (rules.autosave) addHistory(current); }
      else if (act === "save") { addHistory(current); toast("Saved to history"); }
      else if (act === "html") { afterCopy(); copyText('<a href="' + u.replace(/&/g, "&amp;").replace(/"/g, "&quot;") + '">' + esc(txt) + "</a>", "HTML link copied"); }
      else if (act === "md") { afterCopy(); copyText("[" + txt.replace(/[\[\]]/g, "") + "](" + u.replace(/\)/g, "%29") + ")", "Markdown link copied"); }
      else if (act === "readable") { copyText(safeDecode(u), "Readable URL copied (for notes, not for publishing)"); }
      else if (act === "share") { copyText(shareLink(readState()), "Setup link copied – anyone who opens it gets these fields filled in"); }
    });

    /* QR */
    $("qrFg").value = qrOpts.fg; $("qrBg").value = qrOpts.bg; $("qrStyle").value = qrOpts.style; $("qrSize").value = qrOpts.size;
    ["qrFg", "qrBg", "qrStyle", "qrSize"].forEach(function (id) { $(id).addEventListener("input", function () { qrOpts = { fg: $("qrFg").value, bg: $("qrBg").value, style: $("qrStyle").value, size: $("qrSize").value }; LS.set("utmb_qr", qrOpts); drawQRPreview(); }); });
    $("qrLogoBtn").addEventListener("click", function () { $("qrLogo").click(); });
    $("qrLogoClear").addEventListener("click", function () { qrLogo = null; $("qrLogoClear").classList.add("hidden"); $("qrLogoBtn").textContent = "Add logo"; drawQRPreview(); });
    $("qrPng").addEventListener("click", function () { if (!current || !current.url) return; if (rules.autosave) addHistory(current); qrBlob(current.url, +qrOpts.size).then(function (b) { download(qrName(current.tags, "png"), b); }, function () { toast("Could not make the QR code"); }); });
    $("qrSvg").addEventListener("click", function () { if (!current || !current.url) return; if (rules.autosave) addHistory(current); try { download(qrName(current.tags, "svg"), qrSVG(current.url), "image/svg+xml"); } catch (e) { toast("Could not make the QR code"); } });
    $("qrCopy").addEventListener("click", function () {
      if (!current || !current.url) return;
      if (!navigator.clipboard || !window.ClipboardItem) { toast("Your browser can't copy images. Use Download PNG."); return; }
      navigator.clipboard.write([new window.ClipboardItem({ "image/png": qrBlob(current.url, 1024) })]).then(function () { toast("QR image copied"); hit("use"); }, function () { toast("Could not copy. Use Download PNG."); });
    });

    /* bulk */
    $("mxChannels").innerHTML = MX_CHANNELS.map(function (c, i) { return '<label><input type="checkbox" value="' + i + '"' + (i === 2 || i === 3 || i === 16 ? " checked" : "") + "> " + esc(c[2]) + " <small>" + esc(c[0] + "/" + c[1]) + "</small></label>"; }).join("");
    $("bulkModes").addEventListener("click", function (e) {
      var b = e.target.closest("[data-mode]"); if (!b) return; bulkMode = b.getAttribute("data-mode");
      $$("#bulkModes [data-mode]").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      $$("#tab-bulk [data-pane]").forEach(function (p) { p.classList.toggle("hidden", p.getAttribute("data-pane") !== bulkMode); });
    });
    $("bulkGo").addEventListener("click", bulkGenerate);
    $("csvOpen").addEventListener("click", function () { $("csvFile").click(); });
    $("csvSample").addEventListener("click", function () { download("utm_sample.csv", toCSV([["url", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "ref"], ["https://example.com/sale", "facebook", "paid_social", "summer_sale", "video_1", "", ""], ["https://example.com/sale", "newsletter", "email", "summer_sale", "header_button", "", ""], ["https://example.com/pricing", "partner_blog", "referral", "summer_sale", "review_post", "", "partner42"]]), "text/csv;charset=utf-8"); });
    $("bulkTable").addEventListener("click", function (e) { var b = e.target.closest("[data-bcopy]"); if (!b) return; var r = bulkRows[+b.getAttribute("data-bcopy")]; if (r && r.res.url) copyText(r.res.url); });
    $("bulkCopy").addEventListener("click", function () { var u = bulkRows.map(function (r) { return r.res.url; }).filter(Boolean); copyText(u.join("\n"), u.length + " links copied"); hit("use"); });
    $("bulkCsv").addEventListener("click", function () { download("utm_links_" + today() + ".csv", bulkCSV(), "text/csv;charset=utf-8"); });
    $("bulkTxt").addEventListener("click", function () { download("utm_links_" + today() + ".txt", bulkRows.map(function (r) { return r.res.url; }).filter(Boolean).join("\r\n")); });
    $("bulkSave").addEventListener("click", function () { var n = 0; bulkRows.slice().reverse().forEach(function (r) { if (r.res.url) { addHistory(r.res, true); n++; } }); renderHistory(); toast(n + " links saved to history"); });
    $("bulkQr").addEventListener("click", function () {
      var rows = bulkRows.filter(function (r) { return r.res.url; }); if (!rows.length) return;
      var st = $("bulkStatus"), btn = $("bulkQr"); btn.disabled = true; st.textContent = "Loading…";
      loadZip().then(function (JSZip) {
        var zip = new JSZip(), i = 0, names = {};
        function next() {
          if (i >= rows.length) { st.textContent = "Zipping…"; return zip.generateAsync({ type: "blob" }).then(function (b) { download("utm_qr_codes_" + today() + ".zip", b); st.textContent = ""; btn.disabled = false; }); }
          var r = rows[i], name = String(i + 1).padStart(3, "0") + "_" + fileSafe([r.res.tags.source, r.res.tags.medium, r.res.tags.content].filter(Boolean).join("_")) + ".png";
          if (names[name]) name = name.replace(".png", "_" + i + ".png"); names[name] = 1;
          return qrBlob(r.res.url, +qrOpts.size).then(function (b) { zip.file(name, b); i++; st.textContent = "QR " + i + " of " + rows.length; return next(); }, function () { i++; return next(); });
        }
        return next();
      }).catch(function () { st.textContent = ""; btn.disabled = false; toast("Could not load the zip tool. Check your connection."); });
    });

    /* inspector */
    $("insGo").addEventListener("click", inspect);
    $("insOut").addEventListener("click", function (e) {
      var c = e.target.closest("[data-icopy]"), ed = e.target.closest("[data-iedit]");
      if (c) copyText(insClean[+c.getAttribute("data-icopy")], "Clean link copied");
      if (ed) {
        var line = ($("insOut")._lines || [])[+ed.getAttribute("data-iedit")]; if (!line) return;
        writeState({ url: "", custom: [] }); $("f_url").value = line; absorbUrl();
        /* move other non-utm params as they are; strip click IDs */
        var P = parseUrl($("f_url").value); if (P.ok) { var keep = P.pairs.filter(function (p) { return !CLICK_SET[p.dk.toLowerCase()]; }).map(function (p) { return p.raw; }); $("f_url").value = P.base + (keep.length ? "?" + keep.join("&") : "") + P.hash; }
        selectTab("build"); update(); window.scrollTo({ top: 0, behavior: "smooth" }); toast("Loaded into the builder – formatting rules now apply");
      }
    });
    $("insCopyClean").addEventListener("click", function () { copyText(insClean.join("\n"), insClean.length + " clean links copied"); });

    /* library */
    $("histSearch").addEventListener("input", debounce(renderHistory, 150));
    $("histStarOnly").addEventListener("change", renderHistory);
    $("histList").addEventListener("click", function (e) {
      var b = e.target.closest("[data-hact]"), li = e.target.closest("li[data-id]"); if (!b || !li) return;
      var h = hist.filter(function (x) { return x.id === li.getAttribute("data-id"); })[0]; if (!h) return; var a = b.getAttribute("data-hact");
      if (a === "star") { h.star = !h.star; saveHist(); renderHistory(); }
      else if (a === "copy") { copyText(h.url); }
      else if (a === "del") { hist.splice(hist.indexOf(h), 1); saveHist(); renderHistory(); }
      else if (a === "load") { if (h.state) writeState(h.state); else { writeState({ url: "", custom: [] }); $("f_url").value = h.url; absorbUrl(); } selectTab("build"); update(); window.scrollTo({ top: 0, behavior: "smooth" }); }
    });
    $("histList").addEventListener("change", function (e) { if (e.target.getAttribute("data-hact") !== "note") return; var li = e.target.closest("li[data-id]"); var h = hist.filter(function (x) { return x.id === li.getAttribute("data-id"); })[0]; if (h) { h.note = e.target.value.slice(0, 300); saveHist(); toast("Note saved"); } });
    $("histExport").addEventListener("click", function () {
      if (!hist.length) { toast("History is empty"); return; }
      download("utm_history_" + today() + ".csv", toCSV([["date", "campaign_url"].concat(FIELDS.map(function (f) { return f.key; }), ["note", "starred"])].concat(hist.map(function (h) { var t = h.tags || {}; return [new Date(h.t).toISOString(), h.url].concat(FIELDS.map(function (f) { return t[f.k] || ""; }), [h.note || "", h.star ? "yes" : ""]); }))), "text/csv;charset=utf-8");
    });
    $("histClear").addEventListener("click", function () { if (!hist.length) return; if (!confirm("Delete all " + hist.length + " saved links from this browser? This cannot be undone. (Export them first if you need them.)")) return; hist = []; saveHist(); renderHistory(); });
    $("tplList").addEventListener("click", function (e) {
      var b = e.target.closest("[data-tact]"), li = e.target.closest("li[data-id]"); if (!b || !li) return;
      var t = templates.filter(function (x) { return x.id === li.getAttribute("data-id"); })[0]; if (!t) return; var a = b.getAttribute("data-tact");
      if (a === "use") { selectTab("build"); applyPreset("tpl:" + t.id); window.scrollTo({ top: 0, behavior: "smooth" }); }
      else if (a === "rename") { var n = prompt("New name", t.name); if (n) { t.name = n.trim().slice(0, 80); saveTemplates(); } }
      else if (a === "del") { if (confirm('Delete template "' + t.name + '"?')) { templates.splice(templates.indexOf(t), 1); saveTemplates(); } }
    });
    $("tplExport").addEventListener("click", function () { if (!templates.length) { toast("No templates to export"); return; } download("utm_templates.json", JSON.stringify({ app: "wwt-utm-builder", templates: templates }, null, 2), "application/json"); });
    $("tplImport").addEventListener("click", function () { $("tplFile").click(); });

    /* rules */
    loadRulesUI();
    ["r_lower", "r_space", "r_special", "r_collapse", "r_autosave", "r_reqid"].forEach(function (id) { $(id).addEventListener("change", saveRulesUI); });
    ["r_allowSource", "r_allowMedium"].forEach(function (id) { $(id).addEventListener("input", debounce(saveRulesUI, 400)); });
    $("rulesReset").addEventListener("click", function () { rules = Object.assign({}, DEFAULT_RULES); LS.set("utmb_rules", rules); loadRulesUI(); update(); toast("Rules reset"); });
    $("bkExport").addEventListener("click", function () { download("utm_builder_backup_" + today() + ".json", JSON.stringify({ app: "wwt-utm-builder", v: 1, at: new Date().toISOString(), rules: rules, templates: templates, history: hist }, null, 1), "application/json"); });
    $("bkImport").addEventListener("click", function () { $("bkFile").click(); });

    /* initial state: shared setup link > last session */
    var m = /[#&]s=([A-Za-z0-9_\-]+)/.exec(location.hash), loaded = false;
    if (m) { try { writeState(JSON.parse(b64d(m[1]))); loaded = true; toast("Shared setup loaded"); history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* ignore */ } }
    if (!loaded) { var last = LS.get("utmb_state", null); if (last) writeState(last); }
    $("histCount").textContent = hist.length;
    refreshDatalists();
    update();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();

  /* exposed for tests only */
  window.__utmb = { build: build, predict: predict, cleanValue: cleanValue, parseUrl: parseUrl, lint: lint, splitMacros: splitMacros, expandTokens: expandTokens, parseCSV: parseCSV };
})();
