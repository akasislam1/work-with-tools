/* Shared footer + "paused" screen for every page. Reads tools.js (managed by /admin/). */
(function () {
  var tools = window.TOOLS || [], cats = window.TOOL_CATS || [], site = window.SITE || {};
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /* Paused tool: cover the page with a friendly message (tool pages live at /<slug>/) */
  var parts = location.pathname.split("/").filter(Boolean), bn = parts[0] === "bn"; // Bangla pages live at /bn/<slug>/
  var slug = parts[bn ? 1 : 0];
  var me = tools.filter(function (t) { return t.slug === slug; })[0];
  if (me && me.status === "paused") {
    var o = document.createElement("div");
    o.className = "wt-pause";
    o.setAttribute("role", "alert");
    o.innerHTML = '<div class="wt-pause-box"><a class="wt-logo" href="/"><span class="wt-mark"><img src="/assets/logo-mark.png" alt="" width="26" height="26" loading="lazy"></span>Work With Tools</a>' +
      '<h1>' + esc(me.name) + ' is paused</h1>' +
      '<p>' + esc(me.pauseNote || "This tool is temporarily unavailable. Please check back soon.") + '</p>' +
      '<a class="wt-btn" href="/">Browse other tools</a></div>';
    document.body.appendChild(o);
    document.documentElement.style.overflow = "hidden";
  }

  /* Ads: configured in /admin/ (window.ADS). Nothing is shown unless ads are switched on there. */
  var ADS = window.ADS || {};
  var noAds = !!(me && me.status === "paused") || !!document.querySelector(".wt-404");
  function okUrl(u) { return /^(https:\/\/[^\s]+|\/[^\s]*)$/.test(u || ""); }
  function adNode(key) {
    var a = ADS.slots && ADS.slots[key];
    if (noAds || !ADS.enabled || !a || !a.on) return null;
    var box = document.createElement("aside");
    box.className = "wt-ad";
    box.setAttribute("aria-label", "Advertisement");
    var label = document.createElement("span");
    label.className = "wt-ad-label";
    label.textContent = "Advertisement";
    var body = document.createElement("div");
    body.className = "wt-ad-body";
    if (a.type === "banner") {
      if (!okUrl(a.img) || !okUrl(a.link)) return null;
      var link = document.createElement("a");
      link.href = a.link; link.target = "_blank"; link.rel = "sponsored noopener";
      var img = document.createElement("img");
      img.src = a.img; img.alt = a.alt || ""; img.loading = "lazy";
      link.appendChild(img); body.appendChild(link);
    } else {
      if (!a.code) return null;
      var r = document.createRange();
      r.selectNodeContents(body);
      body.appendChild(r.createContextualFragment(a.code)); // runs the ad network's script
    }
    box.append(label, body);
    return box;
  }
  if (!noAds && ADS.enabled && /^ca-pub-\d{10,20}$/.test(ADS.adsenseClient || "")) {
    var ga = document.createElement("script");
    ga.async = true; ga.crossOrigin = "anonymous";
    ga.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + ADS.adsenseClient;
    document.head.appendChild(ga);
  }
  var sections = document.getElementById("sections");
  if (sections) { // home page
    var homeMain = document.getElementById("tools"), top = adNode("homeTop"), mid = adNode("homeMiddle");
    if (top && homeMain) homeMain.parentNode.insertBefore(top, homeMain);
    var firstSec = sections.querySelector(".wt-sec");
    if (mid && firstSec && sections.querySelectorAll(".wt-sec").length > 1) firstSec.parentNode.insertBefore(mid, firstSec.nextSibling);
  } else if (document.querySelector(".wt-bar")) { // tool pages
    var tt = adNode("toolTop"), tb = adNode("toolBottom");
    if (tt) { var bar = document.querySelector(".wt-bar"); bar.parentNode.insertBefore(tt, bar.nextSibling); }
    if (tb) document.body.appendChild(tb);
  }

  /* Premium: free-plan limits and the Premium / Account link. The limits are set in /admin/ > Premium and only apply while they are switched on there.
     This runs before the visit counting below so that a blocked selection is not counted as a use. */
  (function () {
    if (document.querySelector(".wt-404") || (me && me.status === "paused")) return;
    /* A page can count its own credits (one per finished job, not per chosen file): it sets window.WT_OWN_LIMIT to the tool whose
       allowance it uses and calls window.WT_LIMIT.reserve(n). The automatic check of file selections is then off on that page. */
    var own = window.WT_OWN_LIMIT || "", quotaSlug = own || slug;
    var onTool = !!me, avail = false, premium = false, gate = true; // gate = ask the server before tools get the files
    function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
    function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
    var known = lsGet("wt_plan"); // only used to draw the header quickly; it is never trusted for the limits

    var css = document.createElement("style");
    css.textContent = ".wt-lim{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:20px;background:rgba(12,26,58,.55);font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}" +
      ".wt-lim-box{max-width:420px;width:100%;background:#fff;color:#0c1a3a;border-radius:16px;padding:22px;box-shadow:0 30px 60px -20px rgba(0,0,0,.5)}" +
      ".wt-lim-box h2{margin:0 0 8px;font-size:1.25rem}.wt-lim-box p{margin:0 0 16px;line-height:1.5}.wt-lim-act{display:flex;gap:10px;flex-wrap:wrap}" +
      ".wt-lim-act a,.wt-lim-act button{border:0;border-radius:10px;padding:10px 16px;font:inherit;font-weight:700;cursor:pointer;text-decoration:none}" +
      ".wt-lim-go{background:#1f4bd8;color:#fff}.wt-lim-alt{background:#f5a524;color:#0c1a3a}.wt-lim-x{background:#eef3ff;color:#0c1a3a}" +
      ".wt-quota{position:fixed;left:12px;bottom:12px;z-index:2147482000;max-width:calc(100vw - 24px);padding:7px 12px;border-radius:999px;background:#0c1a3a;color:#fff;font:600 13px/1.3 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 8px 20px -8px rgba(0,0,0,.5)}" +
      ".wt-quota a{color:#f5a524;text-decoration:none;margin-left:6px}.wt-quota a:hover{text-decoration:underline}";
    document.head.appendChild(css);

    function dest(path) { var cur = location.pathname + location.search; return path + (path.indexOf("?") > -1 ? "&" : "?") + "next=" + encodeURIComponent(cur); }
    function showLimit(d) {
      var old = document.querySelector(".wt-lim"); if (old) old.remove();
      var guest = d.reason === "guest", net = d.reason === "net";
      var o = document.createElement("div"); o.className = "wt-lim"; o.setAttribute("role", "alertdialog"); o.setAttribute("aria-modal", "true");
      var box = document.createElement("div"); box.className = "wt-lim-box";
      var t = document.createElement("h2");
      t.textContent = d.tier === "premium" ? "Daily limit reached" : guest ? "Create a free account to continue" : net ? "Connection problem" : d.reason === "day" ? "Daily free limit reached" : "Free plan limit";
      var p = document.createElement("p"); p.textContent = d.message || "Limit reached.";
      var act = document.createElement("div"); act.className = "wt-lim-act";
      function link(cls, href, text) { var a = document.createElement("a"); a.className = cls; a.href = href; a.textContent = text; act.appendChild(a); }
      if (guest) { link("wt-lim-go", dest("/login/?mode=signup"), "Sign up free"); link("wt-lim-x", dest("/login/"), "Log in"); }
      else if (!net && d.tier !== "premium") link("wt-lim-alt", "/premium/", "Go Premium");
      var x = document.createElement("button"); x.type = "button"; x.className = "wt-lim-x"; x.textContent = "Close";
      x.addEventListener("click", function () { o.remove(); });
      act.appendChild(x); box.append(t, p, act); o.appendChild(box); document.body.appendChild(o); x.focus();
    }

    /* small pill that shows how many free files are left (also tells you at a glance that the limits are switched on) */
    function badge(q) {
      var el = document.querySelector(".wt-quota");
      if (!q || !onTool) { if (el) el.remove(); return; }
      if (!el) { el = document.createElement("div"); el.className = "wt-quota"; el.setAttribute("role", "status"); document.body.appendChild(el); }
      el.textContent = (q.tier === "guest" ? "Guest" : q.tier === "premium" ? "Premium" : "Free account") + ": " + q.left + " of " + q.limit + " files left today";
      if (q.tier === "guest" && q.accountLimit > q.limit) {
        var a = document.createElement("a"); a.href = dest("/login/?mode=signup"); a.textContent = "Sign up free for " + q.accountLimit + "/day"; el.appendChild(a);
      }
    }

    /* Every file selection is checked with the server BEFORE the tool sees it. If the server says yes, the very same files are handed to the tool. */
    var toastTimer = null;
    function toast(on) {
      var el = document.querySelector(".wt-quota"); if (!el) return;
      if (on) { el.dataset.old = el.dataset.old || el.textContent; el.textContent = "Checking your free limit…"; }
      else if (el.dataset.old) { el.textContent = el.dataset.old; delete el.dataset.old; }
    }
    function check(files, allowed, denied) {
      toastTimer = setTimeout(function () { toast(true); }, 500);
      fetch("/api/acct?action=reserve", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-WT": "1" },
        body: JSON.stringify({ slug: slug, did: lsGet("wt_did") || "", sizes: files.map(function (f) { return f.size; }) }) })
        .then(function (r) { return r.status >= 500 || r.status === 404 ? { ok: true, skipped: true } : r.json(); }) // a problem on OUR side never blocks visitors
        .then(function (d) {
          clearTimeout(toastTimer); toast(false);
          if (d && d.did) lsSet("wt_did", d.did); // remembers this browser for the guest limit
          if (d && d.ok) { if (typeof d.left === "number") badge({ tier: d.tier, limit: d.limit, left: d.left, accountLimit: d.accountLimit }); allowed(); }
          else { if (denied) denied(); showLimit(d || { message: "Limit reached." }); if (d && typeof d.left === "number") badge({ tier: d.tier, limit: d.limit, left: d.left, accountLimit: d.accountLimit }); }
        })
        .catch(function () { clearTimeout(toastTimer); toast(false); if (denied) denied(); showLimit({ reason: "net", message: "We could not check your free limit. Please check your internet connection and try again." }); });
    }
    window.WT_LIMIT = {
      reserve: function (n) {
        return fetch("/api/acct?action=reserve", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-WT": "1" },
          body: JSON.stringify({ slug: quotaSlug, did: lsGet("wt_did") || "", n: n }) })
          .then(function (r) { return r.status >= 500 || r.status === 404 ? { ok: true, skipped: true } : r.json(); }) // same rule as above: our own problems never block visitors
          .then(function (d) {
            if (d.did) lsSet("wt_did", d.did);
            if (typeof d.left === "number") badge({ tier: d.tier, limit: d.limit, left: d.left, accountLimit: d.accountLimit });
            if (!d.ok && !document.querySelector(".wt-lim")) showLimit(d);
            return d;
          })
          .catch(function () { return { ok: false, reason: "net", message: "We could not check your credits. Please check your internet connection and try again." }; });
      }
    };
    var canReplayDrop = (function () { try { var dt = new DataTransfer(), ev = new DragEvent("drop", { dataTransfer: dt }); return ev.dataTransfer === dt; } catch (e) { return false; } })();
    document.addEventListener("change", function (e) {
      var el = e.target;
      if (!onTool || own || !gate || e.__wtPass || !el || el.type !== "file" || !el.files || !el.files.length) return;
      var files = Array.prototype.slice.call(el.files);
      e.stopImmediatePropagation(); e.stopPropagation();
      check(files, function () { var ev = new Event("change", { bubbles: true }); ev.__wtPass = true; el.dispatchEvent(ev); },
        function () { try { el.value = ""; } catch (err) { /* ignore */ } });
    }, true);
    document.addEventListener("drop", function (e) {
      var list = e.dataTransfer && e.dataTransfer.files;
      if (!onTool || own || !gate || e.__wtPass || !list || !list.length) return;
      var files = Array.prototype.slice.call(list), target = e.target;
      if (!canReplayDrop) { check(files, function () { /* old browser: cannot hold the drop back */ }, null); return; }
      e.stopImmediatePropagation(); e.stopPropagation(); e.preventDefault();
      check(files, function () {
        var dt = new DataTransfer(); files.forEach(function (f) { dt.items.add(f); });
        var ev = new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt, clientX: e.clientX, clientY: e.clientY });
        ev.__wtPass = true; target.dispatchEvent(ev);
      }, null);
    }, true);

    /* ----- header: Log in / Sign up / Get Premium (or the member's account menu) ----- */
    var enabled = false, userInfo = null, allLink = null, navCss = null;
    function nextParam() { var cur = location.pathname + location.search; if (cur.indexOf("/login") === 0) cur = "/"; return "?next=" + encodeURIComponent(cur); }
    function closeMenu() { var m = document.querySelector(".wt-menu"); if (m) m.remove(); var b = document.querySelector(".wt-nav [aria-expanded]"); if (b) b.setAttribute("aria-expanded", "false"); }
    function openMenu(btn, items) {
      var was = !!document.querySelector(".wt-menu"); closeMenu(); if (was) return;
      var m = document.createElement("div"); m.className = "wt-menu"; m.setAttribute("role", "menu");
      items.forEach(function (it) {
        var el;
        if (it.href) { el = document.createElement("a"); el.href = it.href; }
        else if (it.onclick) { el = document.createElement("button"); el.type = "button"; el.addEventListener("click", it.onclick); }
        else { el = document.createElement("div"); el.className = "wt-m-email"; }
        el.textContent = it.text; m.appendChild(el);
      });
      document.querySelector(".wt-bar").appendChild(m); btn.setAttribute("aria-expanded", "true");
    }
    function signOut() {
      try { fetch("/api/acct?action=logout", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-WT": "1" }, body: "{}" })
        .then(function () { lsSet("wt_plan", null); location.reload(); }).catch(function () { location.reload(); }); } catch (e) { location.reload(); }
    }
    function buildNav() {
      var bar = document.querySelector(".wt-bar");
      if (!bar || !enabled || location.pathname.indexOf("/login") === 0) return;
      if (!allLink) allLink = bar.querySelector(".wt-all");
      if (!allLink) return;
      if (!navCss) {
        navCss = document.createElement("style");
        navCss.textContent = ".wt-nav{display:flex;gap:8px;align-items:center}" +
          ".wt-nav a,.wt-nav button{font:inherit;font-size:14px;font-weight:600;border:0;border-radius:8px;padding:7px 12px;cursor:pointer;text-decoration:none;line-height:1.2;color:#fff;background:rgba(255,255,255,.14)}" +
          ".wt-nav a:hover,.wt-nav button:hover{background:rgba(255,255,255,.26)}" +
          ".wt-nav .wt-n-up{background:#fff;color:#0c1a3a}.wt-nav .wt-n-up:hover{background:#eef3ff}" +
          ".wt-nav .wt-n-prem{background:#f5a524;color:#0c1a3a}.wt-nav .wt-n-prem:hover{background:#ffb93d}" +
          ".wt-nav .wt-n-av{width:34px;height:34px;padding:0;border-radius:50%;background:#fff;color:#1f4bd8;font-weight:800}" +
          ".wt-menu{position:absolute;right:12px;top:calc(100% + 6px);min-width:210px;background:#fff;color:#0c1a3a;border-radius:12px;box-shadow:0 18px 40px -12px rgba(0,0,0,.35);padding:6px;z-index:70;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}" +
          ".wt-menu a,.wt-menu button,.wt-menu div{display:block;width:100%;box-sizing:border-box;text-align:left;border:0;background:none;color:#0c1a3a;font:inherit;font-size:14px;padding:9px 12px;border-radius:8px;text-decoration:none;cursor:pointer}" +
          ".wt-menu a:hover,.wt-menu button:hover{background:#eef3ff}.wt-menu .wt-m-email{color:#506080;font-size:13px;cursor:default;overflow-wrap:anywhere}" +
          "@media (max-width:640px){.wt-nav .wt-hide-sm{display:none}.wt-nav a,.wt-nav button{padding:6px 10px;font-size:13px}}" +
          "@media (min-width:641px){.wt-nav .wt-show-sm{display:none}}";
        document.head.appendChild(navCss);
        document.addEventListener("click", function (e) { if (!e.target.closest(".wt-menu") && !e.target.closest(".wt-nav [aria-expanded]")) closeMenu(); });
        document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeMenu(); });
      }
      var nav = bar.querySelector(".wt-nav");
      if (nav) nav.replaceChildren(); else { nav = document.createElement("div"); nav.className = "wt-nav"; allLink.parentNode.insertBefore(nav, allLink); }
      allLink.classList.add("wt-hide-sm"); nav.appendChild(allLink);
      function a(cls, href, text) { var el = document.createElement("a"); el.className = cls; el.href = href; el.textContent = text; return el; }
      var prem = a("wt-n-prem", "/premium/", userInfo && userInfo.premium ? "\u2605 Premium" : "Get Premium");
      if (userInfo) {
        var av = document.createElement("button"); av.type = "button"; av.className = "wt-n-av"; av.setAttribute("aria-label", "Account menu"); av.setAttribute("aria-haspopup", "true"); av.setAttribute("aria-expanded", "false");
        av.textContent = String(userInfo.email || "?").charAt(0).toUpperCase();
        av.addEventListener("click", function () {
          openMenu(av, [{ text: userInfo.email }, { text: userInfo.premium ? "My plan (Premium)" : "My plan", href: "/premium/" }, { text: "All tools", href: "/" }, { text: "Sign out", onclick: signOut }]);
        });
        nav.append(prem, av);
      } else {
        var menu = document.createElement("button"); menu.type = "button"; menu.className = "wt-show-sm"; menu.setAttribute("aria-haspopup", "true"); menu.setAttribute("aria-expanded", "false"); menu.textContent = "Menu \u25BE";
        menu.addEventListener("click", function () {
          openMenu(menu, [{ text: "Log in", href: "/login/" + nextParam() }, { text: "Sign up", href: "/login/" + nextParam() + "&mode=signup" }, { text: "All tools", href: "/" }]);
        });
        var login = a("wt-hide-sm", "/login/" + nextParam(), "Log in"), signup = a("wt-n-up wt-hide-sm", "/login/" + nextParam() + "&mode=signup", "Sign up");
        nav.append(login, signup, prem, menu);
      }
    }
    function banner(text) {
      if (document.querySelector(".wt-banner")) return;
      var b = document.createElement("div"); b.className = "wt-banner"; b.setAttribute("role", "status");
      var t = document.createElement("span"); t.textContent = text;
      var x = document.createElement("button"); x.type = "button"; x.setAttribute("aria-label", "Dismiss"); x.textContent = "\u00d7"; x.addEventListener("click", function () { b.remove(); });
      b.append(t, x);
      var bar = document.querySelector(".wt-bar");
      if (bar && bar.parentNode) bar.parentNode.insertBefore(b, bar.nextSibling); else document.body.prepend(b);
    }
    try { var note0 = sessionStorage.getItem("wt_notice"); if (note0) { sessionStorage.removeItem("wt_notice"); banner(note0); } } catch (e) { /* ignore */ }
    function apply(d) {
      if (d.notice) { banner(d.notice); try { localStorage.removeItem("wt_plan"); } catch (e) { /* ignore */ } }
      avail = !!d.available; premium = !!(d.user && d.user.premium);
      gate = !(premium && !d.quota); // Premium members are only checked when you gave Premium a daily limit
      enabled = true; userInfo = d.user || null;
      badge(d.quota || null);
      lsSet("wt_plan", { t: Date.now(), avail: avail, enabled: enabled, premium: premium, email: userInfo ? userInfo.email : "" });
      if (premium) document.querySelectorAll(".wt-ad").forEach(function (n) { n.remove(); });
      closeMenu(); buildNav();
    }
    // draw the header straight away from what we knew last time, then correct it when the server answers
    enabled = true; // Log in / Sign up / Get Premium are always shown
    if (known && known.email && Date.now() - known.t < 7 * 86400000) userInfo = { email: known.email, premium: !!known.premium };
    buildNav();
    // Only signed-in visitors (they carry the wt_in marker) ask the server who they are. Everyone else gets the page with no extra request,
    // which keeps the server calm when thousands of visitors arrive. A guest's allowance is shown after the first files are added.
    if (/(?:^|;\s*)wt_in=1(?:;|$)/.test(document.cookie)) {
      try {
        fetch("/api/acct?action=me&slug=" + encodeURIComponent(onTool ? quotaSlug : "") + "&did=" + encodeURIComponent(lsGet("wt_did") || ""), { credentials: "same-origin", cache: "no-store" })
          .then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
            if (!d) return;
            if (!d.user) document.cookie = "wt_in=; Path=/; Max-Age=0; SameSite=Lax"; // that sign-in has ended
            apply(d);
          }).catch(function () { /* offline: keep what we knew */ });
      } catch (e) { /* ignore */ }
    }
  })();

  /* Visit counting: anonymous, no cookies. Skipped for the owner (set when signing in to /admin/) and for "Do Not Track" browsers. */
  (function () {
    var skip = false;
    try { skip = localStorage.getItem("wt_no_track") === "1"; } catch (e) { /* ignore */ }
    if (skip || navigator.doNotTrack === "1" || document.querySelector(".wt-404")) return;
    function send(t) {
      var body = JSON.stringify({ t: t, p: location.pathname, r: t === "pv" ? document.referrer : "" });
      try { if (navigator.sendBeacon && navigator.sendBeacon("/api/hit", new Blob([body], { type: "application/json" }))) return; } catch (e) { /* fall through */ }
      try { fetch("/api/hit", { method: "POST", body: body, headers: { "Content-Type": "application/json" }, keepalive: true }); } catch (e) { /* ignore */ }
    }
    send("pv");
    if (document.getElementById("sections")) return; // home page: page view only
    var last = {};
    function once(t) { var n = Date.now(); if (last[t] && n - last[t] < 3000) return; last[t] = n; send(t); }
    document.addEventListener("change", function (e) { var el = e.target; if (el && el.type === "file" && el.files && el.files.length) once("use"); }, true);
    document.addEventListener("drop", function (e) { var f = e.dataTransfer && e.dataTransfer.files; if (f && f.length) once("use"); }, true);
    document.addEventListener("click", function (e) { var a = e.target && e.target.closest && e.target.closest("a[download]"); if (a) once("dl"); }, true);
  })();

  /* Related tools: other live tools that share the category or some search words with this one */
  (function () {
    if (!me || bn || me.status !== "live") return;
    var SKIP = { free: 1, online: 1, tool: 1, maker: 1, image: 1, images: 1, photo: 1, pdf: 1, file: 1, text: 1, generator: 1, to: 1, "in": 1, of: 1, and: 1, the: 1, "for": 1, from: 1 };
    function words(t) { var o = {}; (t.name + " " + (t.kw || "")).toLowerCase().split(/[^a-z0-9]+/).forEach(function (w) { if (w.length > 2 && !SKIP[w]) o[w] = 1; }); return o; }
    var mine = words(me), at = tools.indexOf(me);
    var list = tools.filter(function (t) { return t !== me && t.status === "live"; }).map(function (t) {
      var n = 0, w = words(t); Object.keys(w).forEach(function (k) { if (mine[k]) n++; });
      return { t: t, n: (t.cat === me.cat ? 4 : 0) + Math.min(n, 4), far: Math.abs(tools.indexOf(t) - at) };
    }).sort(function (a, b) { return b.n - a.n || a.far - b.far; }).slice(0, 6);
    if (!list.length) return;
    var sec = document.createElement("section");
    sec.className = "wt-rel"; sec.setAttribute("aria-label", "Related tools");
    sec.innerHTML = "<h2>Related tools</h2><div class=\"wt-rel-in\">" + list.map(function (x) {
      var c = cats.filter(function (k) { return k.id === x.t.cat; })[0];
      return '<a class="c-' + esc(c && c.color || "blue") + '" href="/' + esc(x.t.slug) + '/"><span class="wt-ico"><svg viewBox="0 0 24 24" aria-hidden="true">' + (x.t.icon || "") + "</svg></span><span><b>" + esc(x.t.name) + "</b><small>" + esc(x.t.desc || "") + "</small></span></a>";
    }).join("") + "</div>";
    document.body.appendChild(sec);
  })();

  /* Footer: only live tools are listed. The home page lists them all already. */
  function col(cat) {
    var live = tools.filter(function (t) { return t.cat === cat.id && t.status === "live"; });
    if (!live.length) return "";
    return '<div><h3>' + esc(cat.title) + '</h3><ul>' + live.map(function (t) {
      return '<li><a href="/' + esc(t.slug) + '/">' + esc(t.name) + '</a></li>';
    }).join("") + '</ul></div>';
  }
  var blurb = site.footerText || "Free image and PDF tools that run in your browser. Your files stay on your device.";
  var f = document.createElement("footer");
  f.className = "wt-foot";
  f.innerHTML =
    '<div class="wt-foot-in">' +
      '<div class="wt-foot-brand"><a class="wt-logo" href="/"><span class="wt-mark"><img src="/assets/logo-mark.png" alt="" width="26" height="26" loading="lazy"></span>Work With Tools</a><p>' + esc(blurb) + '</p></div>' +
      (sections ? "" : cats.map(col).join("")) +
      '<div><h3>Account</h3><ul><li><a href="/premium/">Premium</a></li><li><a href="/login/">Log in</a></li><li><a href="/login/?mode=signup">Sign up</a></li></ul></div>' +
    '</div><div class="wt-foot-base">© ' + new Date().getFullYear() + ' Work With Tools · <a href="/about/">About</a> · <a href="/contact/">Contact</a> · <a href="/bn/" lang="bn">বাংলা</a> · <a href="/privacy/">Privacy</a> · <a href="/terms/">Terms</a></div>';
  document.body.appendChild(f);
})();
