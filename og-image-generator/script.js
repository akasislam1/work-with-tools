/* OG Image Generator & Link Preview — Work With Tools
   Everything runs in the browser. /api/og-fetch only reads other websites (CORS) and never sees the Gemini key.
   Sections: data · helpers · text layout · backgrounds · templates · state · page analysis · AI · smart fill ·
             UI · previews · audit · code · export · boot */
(function () {
  'use strict';

  /* =========================================================== data */
  var API = '/api/og-fetch';
  var LSK = { state: 'wt_og_state_v1', kit: 'wt_og_kit_v1', key: 'wt_og_gkey', model: 'wt_og_gmodel' };
  var GAPI = 'https://generativelanguage.googleapis.com/v1beta';

  var FONTS = {
    modern: { name: 'Modern — Bricolage + Inter', head: 'Bricolage Grotesque', hw: 800, body: 'Inter', bw: 500 },
    clean: { name: 'Clean — Inter', head: 'Inter', hw: 800, body: 'Inter', bw: 500 },
    friendly: { name: 'Friendly — Poppins', head: 'Poppins', hw: 700, body: 'Poppins', bw: 500 },
    display: { name: 'Display — Outfit', head: 'Outfit', hw: 800, body: 'Outfit', bw: 500 },
    tech: { name: 'Tech — Space Grotesk', head: 'Space Grotesk', hw: 700, body: 'Space Grotesk', bw: 500 },
    elegant: { name: 'Elegant — Playfair + Inter', head: 'Playfair Display', hw: 800, body: 'Inter', bw: 500 },
    classic: { name: 'Classic — DM Serif + Inter', head: 'DM Serif Display', hw: 400, body: 'Inter', bw: 500 },
    editorial: { name: 'Editorial — Instrument Serif', head: 'Instrument Serif', hw: 400, body: 'Inter', bw: 500 },
    mono: { name: 'Code — JetBrains Mono', head: 'JetBrains Mono', hw: 700, body: 'JetBrains Mono', bw: 500 },
    bangla: { name: 'বাংলা — Hind Siliguri', head: 'Hind Siliguri', hw: 700, body: 'Hind Siliguri', bw: 500, bn: true },
    banglaBold: { name: 'বাংলা — Noto Sans Bengali', head: 'Noto Sans Bengali', hw: 800, body: 'Noto Sans Bengali', bw: 500, bn: true },
    banglaRound: { name: 'বাংলা — Baloo Da 2', head: 'Baloo Da 2', hw: 800, body: 'Hind Siliguri', bw: 500, bn: true },
    banglaSerif: { name: 'বাংলা — Tiro Bangla', head: 'Tiro Bangla', hw: 400, body: 'Hind Siliguri', bw: 500, bn: true }
  };
  var BN_FOR = { modern: 'banglaBold', clean: 'banglaBold', friendly: 'banglaRound', display: 'banglaRound', tech: 'bangla', elegant: 'banglaSerif', classic: 'banglaSerif', editorial: 'banglaSerif', mono: 'bangla' };
  var FALLBACK = '"Hind Siliguri","Noto Sans Bengali",system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji"';
  var EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

  var PALS = {
    ocean: ['#0b1f4d', '#1f4bd8', '#f5a524', '#ffffff', '#c9d3ea'],
    midnight: ['#0a0a14', '#1e1b4b', '#a78bfa', '#ffffff', '#c4c2dc'],
    slate: ['#0f172a', '#1e3a5f', '#38bdf8', '#f8fafc', '#cbd5e1'],
    neon: ['#05060a', '#0b1030', '#22d3ee', '#ecfeff', '#8fb8c4'],
    royal: ['#2e1065', '#7c3aed', '#fde047', '#ffffff', '#ddd6fe'],
    forest: ['#052e1c', '#0f766e', '#a3e635', '#ffffff', '#cde9dc'],
    ember: ['#1c0a00', '#9a3412', '#fb923c', '#fff7ed', '#fed7aa'],
    mono: ['#0b0b0c', '#2a2a2e', '#ffffff', '#ffffff', '#b8b8bd'],
    bangladesh: ['#004d38', '#006a4e', '#f42a41', '#ffffff', '#cfe8de'],
    snow: ['#ffffff', '#eef3ff', '#1f4bd8', '#0c1a3a', '#506080'],
    paper: ['#f8f4ea', '#efe6d2', '#c2410c', '#1c1917', '#57534e'],
    peach: ['#fff1eb', '#dbeafe', '#ef4444', '#1f2937', '#4b5563'],
    mint: ['#ecfdf5', '#cffafe', '#059669', '#064e3b', '#3f6f5f'],
    candy: ['#fdf2f8', '#e0e7ff', '#db2777', '#1e1b4b', '#4c4a6b'],
    lemon: ['#ffe14d', '#ffd000', '#ff3b30', '#111111', '#3a3a3a'],
    sunset: ['#ff6a5b', '#ffb35c', '#3b0d3a', '#2a0a29', '#5a2347']
  };

  var SIZES = {
    og: { w: 1200, h: 630, label: 'Open Graph — Facebook, LinkedIn, WhatsApp, Discord, Slack (1200×630)' },
    x: { w: 1200, h: 675, label: 'X / Twitter post image (1200×675)' },
    li: { w: 1200, h: 627, label: 'LinkedIn shared link (1200×627)' },
    yt: { w: 1280, h: 720, label: 'YouTube thumbnail / blog cover (1280×720)' },
    sq: { w: 1080, h: 1080, label: 'Square — Instagram, Facebook post (1080×1080)' },
    pt: { w: 1080, h: 1350, label: 'Portrait 4:5 — Instagram, Facebook (1080×1350)' },
    pin: { w: 1000, h: 1500, label: 'Pinterest pin (1000×1500)' },
    story: { w: 1080, h: 1920, label: 'Story / Reel cover (1080×1920)' }
  };

  var BGS = { auto: 'Template default', mesh: 'Soft mesh gradient', linear: 'Linear gradient', radial: 'Spotlight', solid: 'Solid colour', dots: 'Dots', grid: 'Grid', waves: 'Waves', image: 'Picture (Images tab)' };

  /* =========================================================== small helpers */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function debounce(fn, ms) { var t; return function () { var a = arguments; clearTimeout(t); t = setTimeout(function () { fn.apply(null, a); }, ms); }; }
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } }
  function isBn(s) { return /[ঀ-৿]/.test(s || ''); }
  function strip(s) { return String(s || '').replace(/\*/g, ''); }
  function shorten(s, n) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    if (s.length <= n) return s;
    var cut = s.slice(0, n - 1), sp = cut.lastIndexOf(' ');
    return (sp > n * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:.–—-]+$/, '') + '…';
  }
  function slugify(s) { return strip(s).toLowerCase().replace(/[^a-z0-9ঀ-৿]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'og-image'; }
  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
  function normUrl(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u.replace(/^\/+/, '');
    try { return new URL(u).href; } catch (e) { return ''; }
  }
  function titleCase(s) { return s && s === s.toLowerCase() && !isBn(s) ? s.replace(/(^|\s)([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }) : s; }
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function fmtBytes(b) { return b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(0) + ' KB' : (b / 1048576).toFixed(2) + ' MB'; }

  /* colours */
  function hexRgb(h) {
    h = String(h || '#000').replace('#', '');
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    var n = parseInt(h.slice(0, 6), 16) || 0;
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function rgbHex(r, g, b) { return '#' + [r, g, b].map(function (v) { return clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0'); }).join(''); }
  function rgba(h, a) { var c = hexRgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function mix(a, b, t) { var x = hexRgb(a), y = hexRgb(b); return rgbHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); }
  function lum(h) { var c = hexRgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function lumRgb(r, g, b) { return lum(rgbHex(r, g, b)); }
  function contrastL(l1, l2) { var a = Math.max(l1, l2), b = Math.min(l1, l2); return (a + 0.05) / (b + 0.05); }
  function contrast(a, b) { return contrastL(lum(a), lum(b)); }
  function onColor(bg) { return contrast(bg, '#ffffff') >= contrast(bg, '#0b1020') ? '#ffffff' : '#0b1020'; }
  function isDark(h) { return lum(h) < 0.22; }
  function rgbHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), h = 0, s = 0, l = (mx + mn) / 2;
    if (mx !== mn) {
      var d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6;
    }
    return [h, s, l];
  }
  function hslHex(h, s, l) {
    function f(n) { var k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }
    return rgbHex(f(0) * 255, f(8) * 255, f(4) * 255);
  }
  function validHex(h) { return /^#[0-9a-f]{6}$/i.test(h || ''); }
  function toHex(css) { // any CSS colour -> #rrggbb
    if (validHex(css)) return css.toLowerCase();
    var c = document.createElement('canvas').getContext('2d');
    c.fillStyle = '#000'; c.fillStyle = css; var v = c.fillStyle;
    if (validHex(v)) return v;
    var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(v); return m ? rgbHex(+m[1], +m[2], +m[3]) : null;
  }

  /* =========================================================== canvas primitives */
  function fnt(fam, w, px, style) { return (style ? style + ' ' : '') + w + ' ' + Math.max(1, Math.round(px)) + 'px "' + fam + '",' + FALLBACK; }
  function rr(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function imgW(i) { return i.naturalWidth || i.width; }
  function imgH(i) { return i.naturalHeight || i.height; }
  function cover(ctx, img, x, y, w, h, ax, ay) {
    var iw = imgW(img), ih = imgH(img), r = w / h, ir = iw / ih, sx, sy, sw, sh;
    ax = ax == null ? 0.5 : ax; ay = ay == null ? 0.5 : ay;
    if (ir > r) { sh = ih; sw = sh * r; sx = (iw - sw) * ax; sy = 0; } else { sw = iw; sh = sw / r; sx = 0; sy = (ih - sh) * ay; }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }
  function contain(ctx, img, x, y, w, h) {
    var iw = imgW(img), ih = imgH(img), k = Math.min(w / iw, h / ih), dw = iw * k, dh = ih * k;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
  var grainTile = null;
  function grain(ctx, W, H, a) {
    if (!grainTile) {
      grainTile = document.createElement('canvas'); grainTile.width = grainTile.height = 160;
      var g = grainTile.getContext('2d'), d = g.createImageData(160, 160), r = rng(42);
      for (var i = 0; i < d.data.length; i += 4) { var v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
      g.putImageData(d, 0, 0);
    }
    ctx.save(); ctx.globalAlpha = a || 0.045; ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = ctx.createPattern(grainTile, 'repeat'); ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  function emoji(ctx, ch, cx, cy, px) {
    ctx.save(); ctx.font = Math.round(px) + 'px ' + EMOJI_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#000'; ctx.fillText(ch, cx, cy + px * 0.06); ctx.restore();
  }

  /* =========================================================== text layout */
  var segmenter = (typeof Intl !== 'undefined' && Intl.Segmenter) ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  function graphemes(s) { return segmenter ? Array.from(segmenter.segment(s), function (x) { return x.segment; }) : Array.from(s); }

  /* "Save *time* today" -> tokens with highlight flags */
  function tokenize(str, upper, allowHl) {
    str = String(str || '').replace(/\s+/g, ' ').trim();
    if (upper) str = str.toLocaleUpperCase();
    var parts = str.split('*');
    if (!allowHl || parts.length % 2 === 0) parts = [str.replace(/\*/g, '')];
    var out = [];
    parts.forEach(function (seg, i) { seg.split(' ').forEach(function (w) { if (w) out.push({ t: w, hl: i % 2 === 1 }); }); });
    return out;
  }
  function wrapTokens(toks, maxW, sp, splitFn) {
    var lines = [], cur = [], w = 0;
    for (var i = 0; i < toks.length; i++) {
      var tk = toks[i];
      if (cur.length && w + sp + tk.w > maxW) { lines.push({ toks: cur, w: w }); cur = []; w = 0; }
      if (!cur.length && tk.w > maxW && splitFn) {
        var parts = splitFn(tk, maxW);
        for (var j = 0; j < parts.length - 1; j++) lines.push({ toks: [parts[j]], w: parts[j].w });
        tk = parts[parts.length - 1];
      }
      w = cur.length ? w + sp + tk.w : tk.w; cur.push(tk);
    }
    if (cur.length) lines.push({ toks: cur, w: w });
    return lines;
  }
  /* Fit text into a box: largest size that fits in maxLines and maxH, then balance the line lengths. */
  function fitText(ctx, toks, fam, wt, maxW, maxH, maxPx, minPx, lh, maxLines, balance) {
    ctx.font = fnt(fam, wt, 100);
    toks.forEach(function (t) { t.w100 = ctx.measureText(t.t).width; });
    var sp100 = ctx.measureText(' ').width;
    function splitter(k) {
      return function (tk, mw) {
        ctx.font = fnt(fam, wt, 100);
        var gs = graphemes(tk.t), out = [], cur = '';
        gs.forEach(function (g) {
          var nxt = cur + g;
          if (cur && ctx.measureText(nxt).width * k > mw) { out.push({ t: cur, hl: tk.hl, w: ctx.measureText(cur).width * k }); cur = g; } else cur = nxt;
        });
        if (cur) out.push({ t: cur, hl: tk.hl, w: ctx.measureText(cur).width * k });
        return out;
      };
    }
    maxPx = Math.max(maxPx, minPx);
    var px = maxPx, lines, k, sc;
    for (;;) {
      k = px / 100;
      sc = toks.map(function (t) { return { t: t.t, hl: t.hl, w: t.w100 * k }; });
      lines = wrapTokens(sc, maxW, sp100 * k, splitter(k));
      if ((lines.length <= maxLines && lines.length * px * lh <= maxH + 0.5) || px <= minPx) break;
      px = Math.max(minPx, px - Math.max(1, px * 0.035));
    }
    var cut = lines.length > maxLines;
    if (cut) { // still too long at the smallest size: cut with an ellipsis
      lines = lines.slice(0, maxLines);
      var last = lines[maxLines - 1], ell = ctx.measureText('…').width * k;
      while (last.toks.length > 1 && last.w + ell > maxW) { var rm = last.toks.pop(); last.w -= rm.w + sp100 * k; }
      var lt = last.toks[last.toks.length - 1]; lt.t += '…'; lt.w += ell; last.w += ell;
    }
    if (!cut && balance !== false && lines.length > 1 && lines.length <= maxLines) {
      var n = lines.length, lo = maxW * 0.4, hi = maxW, best = lines;
      for (var it = 0; it < 12; it++) {
        var mid = (lo + hi) / 2, L2 = wrapTokens(sc.map(function (t) { return { t: t.t, hl: t.hl, w: t.w }; }), mid, sp100 * k, splitter(k));
        if (L2.length <= n) { best = L2; hi = mid; } else lo = mid;
      }
      lines = best;
    }
    return { px: px, lh: lh, lines: lines, h: lines.length * px * lh, sp: sp100 * k, fam: fam, wt: wt };
  }
  /* draw fitted text. hl = {color} or {bg, fg} (marker). fill can be a gradient. */
  function drawText(ctx, t, x, y, w, align, color, hl, fill, style) {
    ctx.save();
    ctx.font = fnt(t.fam, t.wt, t.px, style); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    var minX = Infinity, maxX = -Infinity, endX = x, endCy = y;
    t.lines.forEach(function (ln, i) {
      var cy = y + i * t.px * t.lh + t.px * t.lh / 2 + t.px * 0.03;
      var lx = align === 'center' ? x + (w - ln.w) / 2 : align === 'right' ? x + w - ln.w : x;
      minX = Math.min(minX, lx); maxX = Math.max(maxX, lx + ln.w);
      ln.toks.forEach(function (tk) {
        if (tk.hl && hl) {
          if (hl.bg) {
            var pad = t.px * 0.12; ctx.fillStyle = hl.bg;
            rr(ctx, lx - pad, cy - t.px * 0.5, tk.w + pad * 2, t.px * 1.0, t.px * 0.14); ctx.fill();
            ctx.fillStyle = hl.fg;
          } else ctx.fillStyle = hl.color;
        } else ctx.fillStyle = fill || color;
        ctx.fillText(tk.t, lx, cy);
        lx += tk.w + t.sp;
      });
      endX = lx - t.sp; endCy = cy;
    });
    ctx.restore();
    return { x: minX, y: y, w: Math.max(0, maxX - minX), h: t.h, endX: endX, endCy: endCy };
  }
  function line1(ctx, str, x, y, fontStr, color, align, maxW) {
    ctx.save(); ctx.font = fontStr; ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.textAlign = align || 'left';
    str = String(str || '');
    if (maxW && ctx.measureText(str).width > maxW) { while (str.length > 1 && ctx.measureText(str + '…').width > maxW) str = str.slice(0, -1); str += '…'; }
    ctx.fillText(str, x, y); var w = ctx.measureText(str).width; ctx.restore(); return w;
  }

  /* =========================================================== shared pieces */
  /* logo + brand name; anchor x by align; returns width drawn */
  function brandRow(L, x, y, h, align, color) {
    var ctx = L.ctx, st = L.st, A = L.A;
    var logo = st.showLogo && A.logo, name = st.showBrand ? strip(st.brand).trim() : '';
    if (!logo && !name) return 0;
    var lw = 0;
    if (logo) { var ar = imgW(logo) / imgH(logo); lw = st.logoRound ? h : h * clamp(ar, 0.6, name ? 3.2 : 5); }
    var fs = h * 0.5;
    ctx.save(); ctx.font = fnt(L.F.head, Math.min(L.F.hw, 700) < 500 ? L.F.hw : 700, fs);
    var tw = name ? Math.min(ctx.measureText(name).width, L.W * 0.5) : 0;
    var gap = logo && name ? h * 0.32 : 0, total = lw + gap + tw;
    var x0 = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
    if (logo) {
      if (st.logoRound) { ctx.save(); ctx.beginPath(); ctx.arc(x0 + h / 2, y + h / 2, h / 2, 0, Math.PI * 2); ctx.clip(); cover(ctx, logo, x0, y, h, h); ctx.restore(); }
      else contain(ctx, logo, x0, y, lw, h);
    }
    if (name) line1(ctx, name, x0 + lw + gap, y + h / 2 + fs * 0.03, ctx.font, color || L.c.text, 'left', tw + 1);
    ctx.restore();
    return total;
  }
  /* pill / badge; returns {w,h} */
  function pill(L, text, x, y, h, kind, align, rot) {
    var ctx = L.ctx, c = L.c; text = strip(text).trim(); if (!text) return { w: 0, h: 0 };
    ctx.save();
    var fs = h * 0.44; ctx.font = fnt(L.F.body, 700, fs);
    if ('letterSpacing' in ctx) ctx.letterSpacing = Math.round(fs * 0.06) + 'px';
    var label = isBn(text) ? text : text.toUpperCase();
    var w = ctx.measureText(label).width + h * 1.0;
    var x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    if (rot) { ctx.translate(x0 + w / 2, y + h / 2); ctx.rotate(rot); ctx.translate(-(x0 + w / 2), -(y + h / 2)); }
    var bgc, fg;
    if (kind === 'soft') { bgc = rgba(c.accent, 0.16); fg = L.darkBg ? mix(c.accent, '#ffffff', 0.25) : mix(c.accent, '#000000', 0.15); }
    else if (kind === 'outline') { bgc = null; fg = c.text; }
    else if (kind === 'invert') { bgc = c.text; fg = c.bg1; }
    else if (kind === 'white') { bgc = '#ffffff'; fg = '#111111'; }
    else if (kind === 'sticker') { bgc = c.accent; fg = onColor(c.accent); ctx.fillStyle = c.text; rr(ctx, x0 + h * 0.12, y + h * 0.14, w, h, h / 2); ctx.fill(); }
    else { bgc = c.accent; fg = onColor(c.accent); }
    if (kind === 'text') {
      ctx.fillStyle = c.accent; ctx.textBaseline = 'middle'; ctx.textAlign = align === 'center' ? 'center' : align === 'right' ? 'right' : 'left';
      ctx.fillText(label, align === 'center' ? x : align === 'right' ? x : x, y + h / 2);
      w = ctx.measureText(label).width;
    } else {
      rr(ctx, x0, y, w, h, h / 2);
      if (bgc) { ctx.fillStyle = bgc; ctx.fill(); } else { ctx.lineWidth = Math.max(1.5, h * 0.05); ctx.strokeStyle = rgba(c.text, 0.45); ctx.stroke(); }
      ctx.fillStyle = fg; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      ctx.fillText(label, x0 + w / 2, y + h / 2 + fs * 0.04);
    }
    ctx.restore();
    return { w: w, h: h };
  }
  /* kicker + title + sub-line, fitted into a box */
  function block(L, o) {
    var ctx = L.ctx, st = L.st, s = L.s, F = L.F;
    var big = L.tall ? 1.2 + Math.min(0.55, (L.H / L.W - 1) * 0.7) : 1;
    var hasK = o.kicker && st.showBadge && strip(st.badge).trim();
    var kH = hasK ? Math.round((o.kH || 42) * s * Math.min(big, 1.4)) : 0, kG = hasK ? Math.round(26 * s) : 0;
    var subTxt = st.showSub ? strip(st.sub).trim() : '';
    if (o.subPrefix && subTxt) subTxt = o.subPrefix + subTxt;
    var sub = null, subH = 0;
    if (subTxt) {
      var sMax = (o.subMax || 30) * s * big;
      sub = fitText(ctx, tokenize(subTxt, false, false), F.body, F.bw, o.w * (o.subW || 0.94), o.h * 0.36, sMax, sMax * 0.72, o.subLh || 1.34, o.subLines || (L.tall ? 3 : 2), false);
      subH = sub.h;
    }
    var gap = sub ? Math.round((o.gap || 22) * s) : 0;
    var toks = tokenize(st.title || ' ', st.upper, st.hilite);
    var tH = Math.max(20 * s, o.h - subH - gap - kH - kG);
    var t = fitText(ctx, toks, F.head, F.hw, o.w, tH, (o.tMax || 80) * s * big * st.scale, (o.tMin || 32) * s, o.lh || (st.upper ? 1.04 : 1.1), (o.tLines || 4) + (L.tall ? 2 : 0), o.balance);
    var total = kH + kG + t.h + gap + subH;
    var y = o.valign === 'top' ? o.y : o.valign === 'bottom' ? o.y + o.h - total : o.y + (o.h - total) / 2;
    var y0 = y;
    if (hasK) {
      var kx = o.align === 'center' ? o.x + o.w / 2 : o.x;
      pill(L, st.badge, kx, y, kH, o.kicker, o.align === 'center' ? 'center' : 'left');
      y += kH + kG;
    }
    var hl = st.hilite ? (o.hl || { color: hlColor(L, o.hlOn) }) : null;
    if (o.shadow) drawText(ctx, t, o.x + o.shadow.dx, y + o.shadow.dy, o.w, o.align, o.shadow.color, null, null, o.style);
    var tb = drawText(ctx, t, o.x, y, o.w, o.align, o.color || L.c.text, hl, o.fill ? o.fill(y, t.h) : null, o.style);
    y += t.h + gap;
    if (sub) drawText(ctx, sub, o.x, y, o.w * (o.subW || 0.94) + (o.align === 'center' ? o.w * (1 - (o.subW || 0.94)) : 0), o.align, o.subColor || L.c.muted, null, null);
    L.titleBox = tb; L.titlePx = t.px; L.subPx = sub ? sub.px : 0; L.titleColor = o.color || L.c.text;
    return { top: y0, bottom: y0 + total };
  }
  /* accent colour that stays readable on this background */
  function hlColor(L, bgs) {
    var a = L.c.accent; bgs = bgs || [L.c.bg1, L.c.bg2];
    function w(x) { return Math.min.apply(null, bgs.map(function (b) { return contrast(x, b); })); }
    if (w(a) >= 3) return a;
    var toward = isDark(bgs[0]) ? '#ffffff' : '#000000';
    for (var t = 0.15; t <= 0.9; t += 0.15) { var m = mix(a, toward, t); if (w(m) >= 3) return m; }
    return L.c.text;
  }
  function domainText(L) { return L.st.showDomain ? String(L.st.domain || '').trim() : ''; }
  /* domain at the bottom; returns the height it uses */
  function footDomain(L, align, opts) {
    opts = opts || {};
    var d = domainText(L); if (!d) return 0;
    var s = L.s, fs = (opts.size || 26) * s, y = L.H - L.p - fs / 2, x = align === 'center' ? L.W / 2 : align === 'right' ? L.W - L.p : L.p;
    var ctx = L.ctx;
    ctx.save(); ctx.font = fnt(L.F.body, 600, fs);
    var tw = ctx.measureText(d).width, bar = opts.bar === false ? 0 : 34 * s, gap = bar ? 14 * s : 0, tot = bar + gap + tw;
    var x0 = align === 'center' ? x - tot / 2 : align === 'right' ? x - tot : x;
    if (bar) { ctx.fillStyle = L.c.accent; rr(ctx, x0, y - 3 * s, bar, 6 * s, 3 * s); ctx.fill(); }
    line1(ctx, (opts.prefix || '') + d, x0 + bar + gap, y, ctx.font, opts.color || L.c.muted, 'left');
    ctx.restore();
    return fs + 30 * s;
  }

  /* =========================================================== backgrounds */
  function dots(ctx, W, H, color, alpha, gap, r) {
    if (alpha <= 0.002) return;
    ctx.save(); ctx.fillStyle = rgba(color, alpha);
    for (var y = gap / 2; y < H; y += gap) for (var x = gap / 2; x < W; x += gap) { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); }
    ctx.restore();
  }
  function gridLines(ctx, W, H, color, alpha, gap, fadeX, fadeY) {
    if (alpha <= 0.002) return;
    var c = document.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d');
    g.strokeStyle = rgba(color, alpha); g.lineWidth = Math.max(1, gap / 48);
    g.beginPath();
    for (var x = (W % gap) / 2; x <= W; x += gap) { g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H); }
    for (var y = (H % gap) / 2; y <= H; y += gap) { g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); }
    g.stroke();
    if (fadeX != null) {
      g.globalCompositeOperation = 'destination-in';
      var rg = g.createRadialGradient(fadeX, fadeY, 0, fadeX, fadeY, Math.max(W, H) * 0.75);
      rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(0, 0, W, H);
    }
    ctx.drawImage(c, 0, 0);
  }
  function blob(ctx, x, y, r, color, a) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(color, a)); g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function paintBg(L, def, cx) {
    var ctx = cx || L.ctx, W = L.W, H = L.H, c = L.c, st = L.st, s = L.s, A = L.A;
    var r = rng((st.seed || 1) * 7919 + 13), pat = st.pattern;
    var style = st.bgStyle === 'auto' ? def : st.bgStyle;
    if (style === 'image' && !A.bg) style = def === 'image' ? 'mesh' : (def || 'mesh');
    ctx.save();
    function lin() {
      var a = (0.15 + r() * 0.5) * Math.PI, dx = Math.cos(a) * W / 2, dy = Math.sin(a) * H / 2;
      var g = ctx.createLinearGradient(W / 2 - dx, H / 2 - dy, W / 2 + dx, H / 2 + dy);
      g.addColorStop(0, c.bg1); g.addColorStop(1, c.bg2); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    switch (style) {
      case 'solid': ctx.fillStyle = c.bg1; ctx.fillRect(0, 0, W, H); break;
      case 'linear': lin(); break;
      case 'radial': {
        ctx.fillStyle = c.bg1; ctx.fillRect(0, 0, W, H);
        var gx = W * (0.25 + r() * 0.5), gy = -H * 0.1;
        var g2 = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(W, H) * 1.05);
        g2.addColorStop(0, c.bg2); g2.addColorStop(1, c.bg1); ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);
        break;
      }
      case 'mesh': {
        ctx.fillStyle = c.bg1; ctx.fillRect(0, 0, W, H);
        var cols = [c.bg2, c.accent, mix(c.bg2, c.accent, 0.4), c.bg2, mix(c.bg1, c.bg2, 0.5)];
        for (var i = 0; i < cols.length; i++) {
          var a = i === 1 ? 0.18 + pat * 0.42 : i === 2 ? 0.25 + pat * 0.3 : 0.75;
          blob(ctx, W * (r() * 1.2 - 0.1), H * (r() * 1.2 - 0.1), Math.max(W, H) * (0.35 + r() * 0.45), cols[i], a);
        }
        break;
      }
      case 'dots': ctx.fillStyle = c.bg1; ctx.fillRect(0, 0, W, H); dots(ctx, W, H, isDark(c.bg1) ? '#ffffff' : c.text, 0.05 + pat * 0.2, 30 * s, 2.2 * s); break;
      case 'grid': ctx.fillStyle = c.bg1; ctx.fillRect(0, 0, W, H); gridLines(ctx, W, H, isDark(c.bg1) ? '#ffffff' : c.text, 0.04 + pat * 0.16, 56 * s, W * 0.5, 0); break;
      case 'waves': {
        lin();
        for (var k = 0; k < 4; k++) {
          var base = H * (0.55 + k * 0.12), amp = H * (0.05 + r() * 0.06), ph = r() * 6.28, fr = (1 + r() * 1.5) * Math.PI * 2 / W;
          ctx.beginPath(); ctx.moveTo(0, H);
          for (var x = 0; x <= W; x += 8) ctx.lineTo(x, base + Math.sin(x * fr + ph) * amp);
          ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = rgba(k % 2 ? c.accent : c.bg2, (0.12 + pat * 0.25) * (k % 2 ? 0.6 : 1)); ctx.fill();
        }
        break;
      }
      case 'image': {
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); cover(ctx, A.bg, 0, 0, W, H);
        ctx.fillStyle = 'rgba(0,0,0,' + st.dim + ')'; ctx.fillRect(0, 0, W, H); break;
      }
      default: ctx.fillStyle = c.bg1; ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
    if (st.noise) grain(ctx, W, H, isDark(c.bg1) ? 0.06 : 0.045);
    return style;
  }

  /* =========================================================== templates
     Every template draws for any size (wide, square, tall). L = layout context. */
  function picture(L) { return L.A.bg || L.A.shot || null; }
  function topBrand(L, align, h) {
    h = h || 54 * L.s;
    var x = align === 'center' ? L.W / 2 : L.p;
    var w = brandRow(L, x, L.p, h, align);
    return w ? L.p + h : L.p - 10 * L.s;
  }
  function emojiCorner(L) {
    if (!L.st.showEmoji || !L.st.emoji) return;
    var s = L.s, px = 92 * s; emoji(L.ctx, L.st.emoji, L.W - L.p - px * 0.55, L.p + px * 0.5, px);
  }

  var TPL = {
    aurora: { name: 'Aurora', fonts: 'modern', pal: 'ocean', align: 'left', draw: function (L) {
      paintBg(L, 'mesh');
      var s = L.s, al = L.align, top = topBrand(L, al);
      if (al !== 'center') emojiCorner(L);
      var fh = footDomain(L, al);
      var y = top + 28 * s;
      block(L, { x: L.p, y: y, w: L.W - 2 * L.p - (al === 'center' ? 0 : L.W * 0.05), h: L.H - L.p - fh - y, align: al, kicker: 'pill', tMax: 86, tMin: 34, tLines: 4, subColor: L.c.muted });
    } },
    minimal: { name: 'Minimal', fonts: 'clean', pal: 'snow', align: 'left', draw: function (L) {
      paintBg(L, 'solid');
      var s = L.s, c = L.c, W = L.W, H = L.H;
      dots(L.ctx, W, H, c.text, 0.03 + L.st.pattern * 0.08, 28 * s, 1.8 * s);
      L.ctx.fillStyle = c.accent; L.ctx.fillRect(0, 0, 16 * s, H);
      var al = L.align, ox = 16 * s; L.p += ox * (al === 'center' ? 0 : 1);
      var top = topBrand(L, al);
      if (L.st.showEmoji && L.st.emoji && al !== 'center') emoji(L.ctx, L.st.emoji, W - L.p - 70 * s, H - L.p - 70 * s, 130 * s);
      var fh = footDomain(L, al, { prefix: '→  ', bar: false, color: c.accent });
      var y = top + 30 * s;
      block(L, { x: L.p, y: y, w: W - 2 * L.p - (al === 'center' ? 0 : 150 * s), h: H - L.p - fh - y, align: al, kicker: 'soft', tMax: 80, tMin: 32, tLines: 4 });
    } },
    spotlight: { name: 'Spotlight', fonts: 'tech', pal: 'midnight', align: 'center', fixed: true, draw: function (L) {
      var ctx = L.ctx, s = L.s, c = L.c, W = L.W, H = L.H;
      var bs = paintBg(L, 'solid');
      if (bs === 'solid') {
        gridLines(ctx, W, H, isDark(c.bg1) ? '#ffffff' : c.text, 0.05 + L.st.pattern * 0.12, 60 * s, W / 2, H * 0.1);
        blob(ctx, W / 2, -H * 0.15, W * 0.55, c.accent, 0.35);
        blob(ctx, W * 0.15, H * 1.05, W * 0.4, c.bg2, 0.9);
        blob(ctx, W * 0.9, H * 0.95, W * 0.35, c.bg2, 0.7);
      }
      var bh = 50 * s, bottom = L.H - L.p - bh;
      var bw = brandRow(L, W / 2, bottom, bh, 'center');
      if (!bw) bottom = L.H - L.p - footDomain(L, 'center', { bar: false }) + 10 * s;
      block(L, { x: L.p, y: L.p, w: W - 2 * L.p, h: bottom - L.p - 26 * s, align: 'center', kicker: 'outline', tMax: 84, tMin: 34, tLines: 3,
        fill: function (y, h) { var g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, c.text); g.addColorStop(1, mix(c.text, c.accent, 0.55)); return g; } });
    } },
    split: { name: 'Split', fonts: 'friendly', pal: 'candy', align: 'left', draw: function (L) {
      var ctx = L.ctx, s = L.s, c = L.c, W = L.W, H = L.H, pic = picture(L);
      paintBg(L, 'linear');
      var box;
      if (L.tall) box = { x: L.p, y: L.p, w: W - 2 * L.p, h: H * 0.42 };
      else box = { x: W * 0.56, y: L.p * 0.75, w: W * 0.44 - L.p * 0.75, h: H - L.p * 1.5 };
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 50 * s; ctx.shadowOffsetY = 24 * s;
      rr(ctx, box.x, box.y, box.w, box.h, 28 * s); ctx.fillStyle = c.accent; ctx.fill(); ctx.restore();
      ctx.save(); rr(ctx, box.x, box.y, box.w, box.h, 28 * s); ctx.clip();
      if (pic) cover(ctx, pic, box.x, box.y, box.w, box.h, 0.5, 0.3);
      else {
        var g = ctx.createLinearGradient(box.x, box.y, box.x + box.w, box.y + box.h); g.addColorStop(0, c.accent); g.addColorStop(1, mix(c.accent, c.bg2, 0.55));
        ctx.fillStyle = g; ctx.fillRect(box.x, box.y, box.w, box.h);
        dots(ctx, W, H, '#ffffff', 0.12, 26 * s, 2 * s);
        var big = Math.min(box.w, box.h) * 0.42;
        if (L.st.showEmoji && L.st.emoji) emoji(ctx, L.st.emoji, box.x + box.w / 2, box.y + box.h / 2, big);
        else if (L.A.logo) contain(ctx, L.A.logo, box.x + box.w * 0.25, box.y + box.h * 0.25, box.w * 0.5, box.h * 0.5);
      }
      ctx.restore();
      if (L.tall) {
        var y0 = box.y + box.h + 50 * s, fh = footDomain(L, 'left');
        var bw = brandRow(L, L.p, y0, 48 * s, 'left'); if (bw) y0 += 48 * s + 24 * s;
        block(L, { x: L.p, y: y0, w: W - 2 * L.p, h: H - L.p - fh - y0, align: 'left', kicker: 'pill', tMax: 84, tMin: 32, tLines: 5 });
      } else {
        var tw = box.x - L.p - 48 * s, top = topBrand(L, 'left', 50 * s), fh2 = footDomain(L, 'left');
        var yy = top + 26 * s;
        block(L, { x: L.p, y: yy, w: tw, h: H - L.p - fh2 - yy, align: 'left', kicker: 'pill', tMax: 72, tMin: 28, tLines: 5, subLines: 3, subMax: 27 });
      }
    } },
    browser: { name: 'Website', fonts: 'modern', pal: 'slate', align: 'left', draw: function (L) {
      var ctx = L.ctx, s = L.s, c = L.c, W = L.W, H = L.H, shot = L.A.shot || L.A.bg;
      paintBg(L, 'linear');
      dots(ctx, W, H, isDark(c.bg1) ? '#ffffff' : c.text, 0.03 + L.st.pattern * 0.07, 30 * s, 1.8 * s);
      blob(ctx, W * 0.8, H * 0.6, W * 0.45, c.accent, 0.25 + L.st.pattern * 0.2);
      var win = L.tall ? { x: L.p, y: H * 0.5, w: W - L.p * 1.2, h: H * 0.62 } : { x: W * 0.5, y: H * 0.17, w: W * 0.62, h: H * 0.98 };
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 60 * s; ctx.shadowOffsetY = 20 * s;
      rr(ctx, win.x, win.y, win.w, win.h, 18 * s); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.restore();
      ctx.save(); rr(ctx, win.x, win.y, win.w, win.h, 18 * s); ctx.clip();
      var bar = 44 * s; ctx.fillStyle = '#eef1f5'; ctx.fillRect(win.x, win.y, win.w, bar);
      ['#ff5f57', '#febc2e', '#28c840'].forEach(function (col, i) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(win.x + 24 * s + i * 22 * s, win.y + bar / 2, 6.5 * s, 0, 6.3); ctx.fill(); });
      var ux = win.x + 100 * s, uw = Math.min(win.w - 130 * s, 440 * s);
      ctx.fillStyle = '#ffffff'; rr(ctx, ux, win.y + 9 * s, uw, bar - 18 * s, 8 * s); ctx.fill();
      line1(ctx, '🔒 ' + (L.st.domain || 'your-site.com'), ux + 14 * s, win.y + bar / 2, fnt('Inter', 500, 15 * s), '#4b5563', 'left', uw - 28 * s);
      var iy = win.y + bar, ih = win.h - bar;
      if (shot) cover(ctx, shot, win.x, iy, win.w, ih, 0.5, 0);
      else { // a tidy placeholder page
        ctx.fillStyle = '#f8fafc'; ctx.fillRect(win.x, iy, win.w, ih);
        var hx = win.x + 40 * s, hy = iy + 36 * s;
        var g = ctx.createLinearGradient(hx, hy, hx + win.w, hy); g.addColorStop(0, c.accent); g.addColorStop(1, mix(c.accent, c.bg2, 0.6));
        ctx.fillStyle = g; rr(ctx, hx, hy, win.w - 80 * s, 170 * s, 14 * s); ctx.fill();
        ctx.fillStyle = '#e2e8f0';
        [0.7, 0.55, 0.62, 0.4].forEach(function (k, i) { rr(ctx, hx, hy + 200 * s + i * 30 * s, (win.w - 80 * s) * k, 14 * s, 7 * s); ctx.fill(); });
        for (var i = 0; i < 3; i++) { rr(ctx, hx + i * ((win.w - 80 * s) / 3), hy + 330 * s, (win.w - 80 * s) / 3 - 16 * s, 110 * s, 12 * s); ctx.fillStyle = '#e8edf5'; ctx.fill(); }
      }
      ctx.restore();
      if (L.tall) {
        var top = topBrand(L, 'left', 50 * s), y = top + 30 * s;
        block(L, { x: L.p, y: y, w: W - 2 * L.p, h: win.y - 40 * s - y, align: 'left', kicker: 'pill', tMax: 80, tMin: 30, tLines: 4, subLines: 2 });
      } else {
        var top2 = topBrand(L, 'left', 50 * s), fh = footDomain(L, 'left'), y2 = top2 + 26 * s;
        block(L, { x: L.p, y: y2, w: win.x - L.p - 44 * s, h: H - L.p - fh - y2, align: 'left', kicker: 'pill', tMax: 66, tMin: 28, tLines: 5, subLines: 3, subMax: 25 });
      }
    } },
    editorial: { name: 'Editorial', fonts: 'editorial', pal: 'paper', align: 'left', draw: function (L) {
      var ctx = L.ctx, s = L.s, c = L.c, W = L.W, H = L.H;
      paintBg(L, 'solid');
      var ty = L.p + 22 * s, kh = 44 * s;
      if (L.st.showBadge && strip(L.st.badge).trim()) pill(L, L.st.badge, L.p, ty - kh / 2, kh, 'text', 'left');
      brandRow(L, W - L.p, ty - 20 * s, 40 * s, 'right');
      var ruleY = L.p + 62 * s;
      ctx.fillStyle = c.text; ctx.fillRect(L.p, ruleY, W - 2 * L.p, 3 * s);
      ctx.fillRect(L.p, ruleY + 7 * s, W - 2 * L.p, 1 * s);
      var by = H - L.p - 10 * s, fs = 24 * s;
      ctx.fillStyle = rgba(c.text, 0.25); ctx.fillRect(L.p, by - 34 * s, W - 2 * L.p, 1.2 * s);
      var who = strip(L.st.author || '').trim();
      if (who) line1(ctx, who, L.p, by - 4 * s, fnt(L.F.body, 600, fs), c.text, 'left', W * 0.6);
      var d = domainText(L); if (d) line1(ctx, d, W - L.p, by - 4 * s, fnt(L.F.body, 500, fs), c.muted, 'right');
      var y = ruleY + 34 * s;
      block(L, { x: L.p, y: y, w: W - 2 * L.p - W * 0.04, h: by - 60 * s - y, align: 'left', valign: 'center', tMax: 96, tMin: 36, lh: 1.04, tLines: 4, hl: { color: c.accent }, subMax: 29 });
    } },
    bold: { name: 'Bold', fonts: 'display', pal: 'lemon', align: 'left', draw: function (L) {
      var ctx = L.ctx, s = L.s, c = L.c, W = L.W, H = L.H;
      paintBg(L, 'solid');
      dots(ctx, W, H, c.text, 0.04 + L.st.pattern * 0.1, 24 * s, 2 * s);
      var ins = 30 * s;
      ctx.lineWidth = 6 * s; ctx.strokeStyle = c.text; rr(ctx, ins, ins, W - 2 * ins, H - 2 * ins, 18 * s); ctx.stroke();
      if (L.st.showBadge && strip(L.st.badge).trim()) pill(L, L.st.badge, W - L.p - 10 * s, L.p - 6 * s, 54 * s, 'sticker', 'right', -0.07);
      var top = topBrand(L, 'left', 50 * s), fh = footDomain(L, 'left', { color: c.text });
      var y = top + 30 * s;
      block(L, { x: L.p, y: y, w: W - 2 * L.p - 30 * s, h: H - L.p - fh - y, align: L.align, tMax: 92, tMin: 34, lh: 1.02, tLines: 4,
        hl: { bg: c.accent, fg: onColor(c.accent) }, shadow: { dx: 5 * s, dy: 5 * s, color: rgba(c.accent, 0.9) }, subColor: c.muted });
    } },
    photo: { name: 'Photo', fonts: 'modern', pal: 'mono', align: 'left', draw: function (L) {
      var ctx = L.ctx, s = L.s, c = L.c, W = L.W, H = L.H, pic = picture(L);
      if (pic && L.st.bgStyle === 'auto') { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); cover(ctx, pic, 0, 0, W, H); if (L.st.noise) grain(ctx, W, H, 0.05); }
      else paintBg(L, 'mesh');
      var d = L.st.dim, g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(0,0,0,' + (d * 0.45) + ')'); g.addColorStop(0.4, 'rgba(0,0,0,' + (d * 0.45) + ')'); g.addColorStop(0.75, 'rgba(0,0,0,' + Math.min(0.9, d + 0.25) + ')'); g.addColorStop(1, 'rgba(0,0,0,' + Math.min(0.95, d + 0.45) + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      var light = isDark(c.text) ? '#ffffff' : c.text;
      L.darkBg = true;
      if (L.st.showBadge && strip(L.st.badge).trim()) pill(L, L.st.badge, L.p, L.p, 44 * s, 'pill', 'left');
      brandRow(L, W - L.p, L.p - 3 * s, 50 * s, 'right', light);
      var fh = footDomain(L, 'left', { color: 'rgba(255,255,255,.8)' });
      block(L, { x: L.p, y: H * (L.tall ? 0.42 : 0.3), w: W - 2 * L.p - W * 0.06, h: H * (L.tall ? 0.58 : 0.7) - L.p - fh, align: L.align, valign: 'bottom', tMax: 80, tMin: 32, tLines: 4,
        color: light, subColor: 'rgba(255,255,255,.82)', hlOn: ['#111111', '#2a2a2a'] });
    } },
    glass: { name: 'Glass', fonts: 'display', pal: 'royal', align: 'center', fixed: true, draw: function (L) {
      var ctx = L.ctx, s = L.s, c = L.c, W = L.W, H = L.H;
      var off = document.createElement('canvas'); off.width = ctx.canvas.width; off.height = ctx.canvas.height;
      var oc = off.getContext('2d'); oc.setTransform(ctx.getTransform());
      var style = paintBg(L, 'mesh', oc);
      if (style !== 'image') { var r = rng(L.st.seed * 31 + 5); for (var i = 0; i < 3; i++) blob(oc, W * r(), H * r(), W * (0.2 + r() * 0.2), i === 1 ? c.accent : c.bg2, 0.6 + L.st.pattern * 0.35); }
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(off, 0, 0); ctx.restore();
      var m = L.tall ? L.p * 0.8 : L.p * 0.85, cw = W - 2 * m, ch = H - 2 * m;
      ctx.save(); rr(ctx, m, m, cw, ch, 32 * s); ctx.clip();
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.filter = 'blur(' + Math.round(28 * s * (ctx.canvas.width / W)) + 'px)'; ctx.drawImage(off, 0, 0); ctx.filter = 'none'; ctx.restore();
      ctx.fillStyle = isDark(c.bg1) ? 'rgba(255,255,255,.10)' : 'rgba(255,255,255,.45)'; ctx.fillRect(m, m, cw, ch);
      ctx.restore();
      ctx.save(); rr(ctx, m, m, cw, ch, 32 * s); ctx.lineWidth = 1.6 * s; ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.stroke(); ctx.restore();
      var ip = m + 50 * s, bh = 46 * s, by = m + 40 * s;
      var bw = brandRow(L, W / 2, by, bh, 'center');
      var top = bw ? by + bh + 20 * s : m + 30 * s;
      L.p = m + 40 * s; var fh = footDomain(L, 'center', { bar: false });
      block(L, { x: ip, y: top, w: W - 2 * ip, h: H - m - 34 * s - (fh ? fh - 10 * s : 0) - top, align: 'center', kicker: 'pill', tMax: 78, tMin: 30, tLines: 3, hlOn: [c.bg1, c.bg2, mix(c.bg2, c.accent, 0.5)] });
    } },
    terminal: { name: 'Terminal', fonts: 'tech', pal: 'neon', align: 'left', draw: function (L) {
      var ctx = L.ctx, s = L.s, c = L.c, W = L.W, H = L.H;
      paintBg(L, 'solid');
      gridLines(ctx, W, H, '#ffffff', 0.03 + L.st.pattern * 0.06, 40 * s, W * 0.8, H);
      blob(ctx, W * 0.85, H * 0.9, W * 0.4, c.accent, 0.18 + L.st.pattern * 0.15);
      var m = L.p * 0.55, wx = m, wy = m, ww = W - 2 * m, wh = H - 2 * m, bar = 46 * s;
      ctx.save(); rr(ctx, wx, wy, ww, wh, 18 * s); ctx.fillStyle = rgba(mix(c.bg1, '#ffffff', 0.05), 0.92); ctx.fill();
      ctx.lineWidth = 1.5 * s; ctx.strokeStyle = rgba(c.text, 0.14); ctx.stroke(); ctx.clip();
      ctx.fillStyle = rgba(c.text, 0.05); ctx.fillRect(wx, wy, ww, bar); ctx.restore();
      ['#ff5f57', '#febc2e', '#28c840'].forEach(function (col, i) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(wx + 26 * s + i * 22 * s, wy + bar / 2, 6.5 * s, 0, 6.3); ctx.fill(); });
      var mono = 'JetBrains Mono';
      line1(ctx, '~/' + (L.st.domain || 'project'), W / 2, wy + bar / 2, fnt(mono, 500, 16 * s), c.muted, 'center', ww * 0.5);
      var ix = wx + 50 * s, iy = wy + bar + 44 * s;
      var cmd = 'cat ' + (slugify(L.st.badge || 'readme').slice(0, 24) || 'readme') + '.md';
      ctx.save(); ctx.font = fnt(mono, 700, 24 * s); var pw = ctx.measureText('$ ').width; ctx.restore();
      line1(ctx, '$ ', ix, iy, fnt(mono, 700, 24 * s), c.accent, 'left');
      line1(ctx, cmd, ix + pw, iy, fnt(mono, 500, 24 * s), c.muted, 'left', ww - 120 * s);
      var by = wy + wh - 50 * s;
      var bw = brandRow(L, ix, by - 22 * s, 44 * s, 'left');
      var d = domainText(L); if (d) line1(ctx, '● ' + d, wx + ww - 50 * s, by, fnt(mono, 500, 20 * s), c.accent, 'right');
      var y = iy + 34 * s;
      var r = block(L, { x: ix, y: y, w: ww - 100 * s, h: by - 40 * s - y, align: 'left', tMax: 74, tMin: 28, tLines: 4, subPrefix: '// ', subMax: 25 });
      if (r && L.titleBox && L.titleBox.w) { var tb = L.titleBox; ctx.fillStyle = c.accent; ctx.globalAlpha = 0.9; ctx.fillRect(tb.endX + 12 * s, tb.endCy - L.titlePx * 0.42, L.titlePx * 0.45, L.titlePx * 0.84); ctx.globalAlpha = 1; }
    } },
    launch: { name: 'Launch', fonts: 'friendly', pal: 'sunset', align: 'center', fixed: true, draw: function (L) {
      var ctx = L.ctx, s = L.s, c = L.c, W = L.W, H = L.H;
      var style = paintBg(L, 'radial');
      if (style === 'radial') {
        ctx.save(); ctx.translate(W / 2, -H * 0.25); ctx.fillStyle = rgba(isDark(c.bg1) ? '#ffffff' : c.text, 0.025 + L.st.pattern * 0.05);
        for (var i = 0; i < 18; i++) { ctx.rotate(Math.PI / 9); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 2, -W * 0.09); ctx.lineTo(W * 2, W * 0.09); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      }
      var y = L.p * 0.9, ic = (L.tall ? 150 : 108) * s, showIcon = (L.st.showEmoji && L.st.emoji) || (L.st.showLogo && L.A.logo);
      if (showIcon) {
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 30 * s; ctx.shadowOffsetY = 10 * s;
        rr(ctx, W / 2 - ic / 2, y, ic, ic, ic * 0.28); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.restore();
        if (L.st.showEmoji && L.st.emoji) emoji(ctx, L.st.emoji, W / 2, y + ic / 2, ic * 0.58);
        else contain(ctx, L.A.logo, W / 2 - ic * 0.32, y + ic * 0.18, ic * 0.64, ic * 0.64);
        y += ic + 26 * s;
      }
      var fh = footDomain(L, 'center', { bar: false, color: c.text });
      block(L, { x: L.p, y: y, w: W - 2 * L.p, h: H - L.p - fh - y + 6 * s, align: 'center', kicker: 'invert', tMax: 78, tMin: 30, tLines: 3 });
    } },
    quote: { name: 'Quote', fonts: 'elegant', pal: 'forest', align: 'left', draw: function (L) {
      var ctx = L.ctx, s = L.s, c = L.c, W = L.W, H = L.H;
      paintBg(L, 'linear');
      ctx.save(); ctx.font = fnt('Playfair Display', 800, 300 * s); ctx.fillStyle = rgba(c.accent, 0.95); ctx.textBaseline = 'alphabetic';
      ctx.fillText('“', L.p - 14 * s, L.p + 210 * s); ctx.restore();
      var by = H - L.p - 22 * s, ah = 50 * s, x = L.p;
      var who = strip(L.st.author || '').trim() || (L.st.showBrand ? strip(L.st.brand).trim() : '');
      if (L.st.showLogo && L.A.logo) { ctx.save(); ctx.beginPath(); ctx.arc(x + ah / 2, by, ah / 2, 0, 6.3); ctx.fillStyle = '#fff'; ctx.fill(); ctx.clip(); contain(ctx, L.A.logo, x + ah * 0.15, by - ah * 0.35, ah * 0.7, ah * 0.7); ctx.restore(); x += ah + 16 * s; }
      if (who) line1(ctx, '— ' + who, x, by, fnt(L.F.body, 600, 25 * s), c.text, 'left', W * 0.55);
      var d = domainText(L); if (d) line1(ctx, d, W - L.p, by, fnt(L.F.body, 500, 23 * s), c.muted, 'right');
      var y = L.p + 120 * s;
      block(L, { x: L.p + 6 * s, y: y, w: W - 2 * L.p - 40 * s, h: by - 50 * s - y, align: 'left', tMax: 70, tMin: 28, lh: 1.15, tLines: 5, subMax: 26 });
    } },
    card: { name: 'Card', fonts: 'clean', pal: 'peach', align: 'left', draw: function (L) {
      var ctx = L.ctx, s = L.s, c = L.c, W = L.W, H = L.H;
      var st0 = Object.assign({}, L.c); L.c = Object.assign({}, c, { bg1: c.bg2 });
      paintBg(L, 'dots'); L.c = st0; c = L.c;
      var m = L.p * 0.7, cw = W - 2 * m, ch = H - 2 * m, cardBg = isDark(c.bg1) ? mix(c.bg1, '#ffffff', 0.06) : c.bg1;
      ctx.save(); ctx.shadowColor = 'rgba(15,23,42,.22)'; ctx.shadowBlur = 50 * s; ctx.shadowOffsetY = 22 * s;
      rr(ctx, m, m, cw, ch, 28 * s); ctx.fillStyle = cardBg; ctx.fill(); ctx.restore();
      ctx.save(); rr(ctx, m, m, cw, ch, 28 * s); ctx.clip(); ctx.fillStyle = c.accent; ctx.fillRect(m, m, cw, 12 * s); ctx.restore();
      var ip = m + 56 * s; L.p = ip;
      var top = topBrand(L, 'left', 46 * s);
      if (L.st.showEmoji && L.st.emoji) emoji(ctx, L.st.emoji, W - ip - 40 * s, ip + 30 * s, 70 * s);
      var by = H - ip + 6 * s;
      var who = strip(L.st.author || '').trim(); if (who) line1(ctx, who, ip, by, fnt(L.F.body, 500, 23 * s), c.muted, 'left', cw * 0.55);
      var d = domainText(L); if (d) line1(ctx, d + '  →', W - ip, by, fnt(L.F.body, 700, 23 * s), c.accent, 'right');
      var y = top + 26 * s;
      block(L, { x: ip, y: y, w: W - 2 * ip, h: by - 40 * s - y, align: L.align, kicker: 'soft', tMax: 72, tMin: 28, tLines: 4 });
    } },
    sidebar: { name: 'Sidebar', fonts: 'modern', pal: 'bangladesh', align: 'left', draw: function (L) {
      var ctx = L.ctx, s = L.s, c = L.c, W = L.W, H = L.H;
      paintBg(L, 'solid');
      var pan = L.tall ? { x: 0, y: 0, w: W, h: H * 0.34 } : { x: 0, y: 0, w: W * 0.36, h: H };
      var g = ctx.createLinearGradient(0, 0, pan.w, pan.h); g.addColorStop(0, c.accent); g.addColorStop(1, mix(c.accent, '#000000', 0.25));
      ctx.fillStyle = g; ctx.fillRect(pan.x, pan.y, pan.w, pan.h);
      dots(ctx, pan.w, pan.h, '#ffffff', 0.08 + L.st.pattern * 0.1, 26 * s, 2 * s);
      var big = Math.min(pan.w, pan.h) * 0.44, cx = pan.w / 2, cy = pan.h / 2 - (L.st.showBadge && L.st.badge ? 30 * s : 0);
      if (L.st.showEmoji && L.st.emoji) emoji(ctx, L.st.emoji, cx, cy, big);
      else if (L.st.showLogo && L.A.logo) { ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, big * 0.62, 0, 6.3); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore(); contain(ctx, L.A.logo, cx - big * 0.4, cy - big * 0.4, big * 0.8, big * 0.8); }
      if (L.st.showBadge && strip(L.st.badge).trim()) pill(L, L.st.badge, cx, cy + big * 0.68 + 10 * s, 42 * s, 'white', 'center');
      if (L.tall) {
        var y0 = pan.h + 50 * s; L.p = L.p;
        var bw = brandRow(L, L.p, y0, 46 * s, 'left'); if (bw) y0 += 46 * s + 24 * s;
        var fh = footDomain(L, 'left');
        block(L, { x: L.p, y: y0, w: W - 2 * L.p, h: H - L.p - fh - y0, align: 'left', tMax: 86, tMin: 32, tLines: 5 });
      } else {
        var x = pan.w + 60 * s, saveP = L.p;
        var bw2 = brandRow(L, x, L.p, 48 * s, 'left');
        var top = bw2 ? L.p + 48 * s + 28 * s : L.p;
        var d = domainText(L), fs = 24 * s;
        if (d) line1(ctx, d, x, H - saveP - fs / 2, fnt(L.F.body, 600, fs), c.muted, 'left');
        block(L, { x: x, y: top, w: W - x - saveP, h: H - saveP - (d ? fs + 30 * s : 0) - top, align: 'left', tMax: 72, tMin: 28, tLines: 5, subLines: 3, subMax: 26 });
      }
    } }
  };
  var TPL_ORDER = ['aurora', 'browser', 'split', 'minimal', 'spotlight', 'editorial', 'bold', 'photo', 'glass', 'card', 'sidebar', 'launch', 'terminal', 'quote'];

  /* render the state into a context of W×H (the context may already be scaled) */
  function renderTo(ctx, W, H, st, A) {
    var T = TPL[st.template] || TPL.aurora;
    var F = FONTS[st.fontPair] || FONTS.modern;
    var c = { bg1: st.colors[0], bg2: st.colors[1], accent: st.colors[2], text: st.colors[3], muted: st.colors[4] };
    var s = Math.min(W / 1200, H / 630), tall = H > W * 0.95;
    var L = { ctx: ctx, W: W, H: H, s: s, tall: tall, p: Math.round((tall ? W * 0.075 : 72 * s)), st: st, A: A || {}, F: F, c: c, darkBg: isDark(c.bg1),
      align: T.fixed ? T.align : (st.align || T.align), titleBox: null, titlePx: 0, subPx: 0 };
    ctx.save(); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    try { T.draw(L); } catch (e) { console.error(e); }
    ctx.restore();
    return L;
  }

  /* =========================================================== state */
  var DEFAULT = {
    title: 'Make your links *impossible* to scroll past', sub: 'Free OG image generator with live previews for Facebook, X, LinkedIn and WhatsApp.',
    badge: 'Free tool', emoji: '🚀', brand: 'Work With Tools', domain: 'workwithtool.com', author: '',
    showSub: true, showBadge: true, showLogo: true, showBrand: true, showDomain: true, showEmoji: true,
    scale: 1, align: 'left', upper: false, hilite: true,
    template: 'aurora', palKey: 'ocean', colors: PALS.ocean.slice(), fontPair: 'modern', bgStyle: 'auto', pattern: 0.5, dim: 0.45, noise: false, logoRound: false,
    seed: 7, size: 'og', fmt: 'jpeg', xScale: '1', q: 0.92, lang: 'auto',
    ideas: [], ideasSrc: '',
    meta: { title: '', desc: '', url: '', img: '', site: '', tw: '', type: 'website', locale: 'en_US', alt: '' }
  };
  var st = JSON.parse(JSON.stringify(DEFAULT));
  var A = { logo: null, bg: null, shot: null, fav: null, ogimg: null };
  var page = null;           // the analysed page
  var brandPal = null;       // {dark:[...], light:[...]} from the site's colours
  var API_OK = null;         // does /api/og-fetch exist here?
  var gModels = null;        // ranked Gemini models for this key

  var saved = lsGet(LSK.state);
  if (saved && typeof saved === 'object') {
    Object.keys(DEFAULT).forEach(function (k) { if (k in saved) st[k] = saved[k]; });
    st.meta = Object.assign({}, DEFAULT.meta, saved.meta || {});
    if (!Array.isArray(st.colors) || st.colors.length !== 5 || !st.colors.every(validHex)) st.colors = PALS.ocean.slice();
    if (!TPL[st.template]) st.template = 'aurora';
    if (!FONTS[st.fontPair]) st.fontPair = 'modern';
    if (!SIZES[st.size]) st.size = 'og';
  }
  if (saved && saved.brandPal) brandPal = saved.brandPal;
  var saveState = debounce(function () { var o = JSON.parse(JSON.stringify(st)); o.brandPal = brandPal; lsSet(LSK.state, o); }, 500);

  /* undo / redo (text and design, not pictures) */
  var undoS = [], redoS = [], lastSnap = JSON.stringify(st);
  var snap = debounce(function () {
    var now = JSON.stringify(st);
    if (now === lastSnap) return;
    undoS.push(lastSnap); if (undoS.length > 60) undoS.shift();
    redoS = []; lastSnap = now; updUndo();
  }, 450);
  function updUndo() { $('#undoBtn').disabled = !undoS.length; $('#redoBtn').disabled = !redoS.length; }
  function restore(json) { var o = JSON.parse(json); Object.keys(o).forEach(function (k) { st[k] = o[k]; }); lastSnap = json; syncUI(); changed(true); }
  function undo() { if (!undoS.length) return; redoS.push(JSON.stringify(st)); restore(undoS.pop()); updUndo(); }
  function redo() { if (!redoS.length) return; undoS.push(JSON.stringify(st)); restore(redoS.pop()); updUndo(); }

  /* =========================================================== fonts */
  var loadedFonts = {};
  function ensureFonts(pair, sample) {
    var F = FONTS[pair] || FONTS.modern, list = [[F.head, F.hw], [F.body, F.bw], [F.body, 700], [F.body, 600], ['Hind Siliguri', 600], ['Hind Siliguri', 700], ['JetBrains Mono', 500], ['JetBrains Mono', 700], ['Inter', 500], ['Playfair Display', 800]];
    var txt = (sample || '') + ' AaBb অআ“';
    return Promise.all(list.map(function (f) {
      var key = f[0] + f[1] + (isBn(txt) ? 'bn' : '');
      if (loadedFonts[key]) return null;
      return document.fonts.load(f[1] + ' 40px "' + f[0] + '"', txt).then(function () { loadedFonts[key] = 1; }).catch(function () { /* offline */ });
    }));
  }

  /* =========================================================== rendering the stage */
  var canvas = $('#canvas'), lastL = null;
  var raf = 0;
  function requestRender() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; renderStage(); }); }
  function renderStage() {
    var z = SIZES[st.size] || SIZES.og;
    if (canvas.width !== z.w || canvas.height !== z.h) { canvas.width = z.w; canvas.height = z.h; }
    var ctx = canvas.getContext('2d');
    lastL = renderTo(ctx, z.w, z.h, st, A);
    $('#sizeNote').textContent = z.w + ' × ' + z.h;
    drawGuides(z);
    laterStuff();
  }
  var laterStuff = debounce(function () { designChecks(); updatePreviews(); measureFile(); renderCode(); if (activeTab === 'design') renderTplThumbs(); }, 350);

  function changed(noSnap) {
    requestRender(); saveState(); if (!noSnap) snap();
    counts();
  }

  /* =========================================================== page analysis */
  function apiJson(qs) {
    return fetch(API + '?' + qs).then(function (r) {
      var ct = r.headers.get('content-type') || '';
      if (!/json/.test(ct)) { var e = new Error('noapi'); e.noapi = true; throw e; }
      return r.json().then(function (j) { return { r: r, j: j }; });
    });
  }
  function fetchPage(url) {
    var viaApi = API_OK === false ? Promise.reject({ noapi: true }) : apiJson('url=' + encodeURIComponent(url)).then(function (x) {
      API_OK = true; if (!x.j.ok) throw new Error(x.j.error || 'Could not read the page.'); return x.j;
    });
    return viaApi.catch(function (e) {
      if (API_OK && !e.noapi) throw e;
      API_OK = false;
      // fallback when the page is opened outside the site (no /api): public CORS proxies
      return fetch('https://api.allorigins.win/get?url=' + encodeURIComponent(url)).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.contents) throw new Error('empty');
        return { ok: true, finalUrl: (j.status && j.status.url) || url, status: (j.status && j.status.http_code) || 200, html: j.contents };
      }).catch(function () {
        return fetch('https://corsproxy.io/?url=' + encodeURIComponent(url)).then(function (r) {
          if (!r.ok) throw new Error('x'); return r.text().then(function (t) { return { ok: true, finalUrl: url, status: r.status, html: t }; });
        });
      }).catch(function () { throw new Error('Could not open that page. Check the address — some sites also block automatic readers.'); });
    });
  }
  function proxied(u) { return API_OK === false ? ['https://corsproxy.io/?url=' + encodeURIComponent(u)] : [API + '?img=' + encodeURIComponent(u), 'https://corsproxy.io/?url=' + encodeURIComponent(u)]; }
  /* any image (blob) -> a canvas we can draw and export (max 1800 px) */
  function blobToCanvas(blob) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () {
        var w = img.naturalWidth || 512, h = img.naturalHeight || 512, k = Math.min(1, 1800 / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.origW = w; c.origH = h; c.bytes = blob.size; c.mime = blob.type;
        res(c); setTimeout(function () { URL.revokeObjectURL(url); }, 100);
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Not an image')); };
      img.src = url;
    });
  }
  function loadRemote(u) {
    var list = proxied(u), i = 0;
    function next() {
      if (i >= list.length) return Promise.resolve(null);
      var x = list[i++];
      return fetch(x).then(function (r) {
        var ct = r.headers.get('content-type') || '';
        if (!r.ok || !/^image\//.test(ct)) return next();
        return r.blob().then(blobToCanvas).then(function (c) { c.src = u; return c; });
      }).catch(next);
    }
    return next();
  }
  function parsePage(html, finalUrl) {
    var doc = new DOMParser().parseFromString(html || '', 'text/html');
    function abs(u) { try { return u ? new URL(u, finalUrl).href : ''; } catch (e) { return ''; } }
    var meta = {};
    $$('meta', doc).forEach(function (m) {
      var k = (m.getAttribute('property') || m.getAttribute('name') || m.getAttribute('itemprop') || m.getAttribute('http-equiv') || '').trim().toLowerCase();
      var v = m.getAttribute('content');
      if (k && v != null && !(k in meta)) meta[k] = v.trim();
      if (m.getAttribute('charset')) meta.charset = m.getAttribute('charset');
    });
    var icons = $$('link[rel]', doc).filter(function (l) { return /icon/i.test(l.getAttribute('rel')); }).map(function (l) {
      var sz = parseInt((l.getAttribute('sizes') || '').split('x')[0], 10) || (/apple/i.test(l.getAttribute('rel')) ? 180 : /\.svg/i.test(l.getAttribute('href') || '') ? 512 : 32);
      return { href: abs(l.getAttribute('href')), size: sz, rel: l.getAttribute('rel') };
    }).filter(function (i) { return i.href; }).sort(function (a, b) { return b.size - a.size; });
    var ld = [];
    $$('script[type="application/ld+json"]', doc).forEach(function (sc) { try { var j = JSON.parse(sc.textContent); (Array.isArray(j) ? j : (j['@graph'] || [j])).forEach(function (x) { ld.push(x); }); } catch (e) { /* bad JSON-LD */ } });
    var ldLogo = '', ldName = '', ldAuthor = '', ldType = '';
    ld.forEach(function (x) {
      if (!x || typeof x !== 'object') return;
      var t = [].concat(x['@type'] || '').join(',');
      if (!ldType && /Article|Product|Organization|WebSite|SoftwareApplication|Recipe|Event|Course/i.test(t)) ldType = t;
      var lg = x.logo || (x.publisher && x.publisher.logo);
      if (lg && !ldLogo) ldLogo = abs(typeof lg === 'string' ? lg : lg.url || '');
      if (!ldName && /Organization|WebSite/i.test(t) && x.name) ldName = String(x.name);
      if (!ldAuthor && x.author) ldAuthor = String((Array.isArray(x.author) ? x.author[0] : x.author).name || '');
    });
    function txt(el) { return (el.textContent || '').replace(/\s+/g, ' ').trim(); }
    var h1 = $$('h1', doc).map(txt).filter(Boolean), h2 = $$('h2', doc).map(txt).filter(Boolean).slice(0, 8);
    var paras = $$('main p, article p, p, li', doc).map(txt).filter(function (t) { return t.length > 40; });
    var seen = {}, body = [];
    paras.forEach(function (p) { if (!seen[p]) { seen[p] = 1; body.push(p); } });
    var text = body.join('\n').slice(0, 4000);
    var canonical = abs((doc.querySelector('link[rel="canonical"]') || {}).getAttribute ? doc.querySelector('link[rel="canonical"]').getAttribute('href') : '');
    return {
      url: finalUrl, host: hostOf(finalUrl), origin: (function () { try { return new URL(finalUrl).origin; } catch (e) { return ''; } })(),
      title: txt(doc.querySelector('title') || { textContent: '' }), meta: meta, icons: icons, ldLogo: ldLogo, ldName: ldName, ldAuthor: ldAuthor, ldType: ldType,
      h1: h1, h2: h2, text: text, words: (doc.body ? txt(doc.body).split(' ').length : 0),
      lang: (doc.documentElement.getAttribute('lang') || '').trim(), canonical: canonical,
      ogImage: abs(meta['og:image'] || meta['og:image:url'] || meta['og:image:secure_url'] || ''),
      twImage: abs(meta['twitter:image'] || meta['twitter:image:src'] || ''),
      themeColor: meta['theme-color'] || meta['msapplication-tilecolor'] || '',
      manifest: !!doc.querySelector('link[rel="manifest"]'), https: /^https:/i.test(finalUrl)
    };
  }

  /* dominant colours of a picture (ignores near-white / near-black / transparent) */
  function dominant(img) {
    var c = document.createElement('canvas'); c.width = c.height = 48;
    var g = c.getContext('2d'); g.drawImage(img, 0, 0, 48, 48);
    var d; try { d = g.getImageData(0, 0, 48, 48).data; } catch (e) { return []; }
    var buckets = {};
    for (var i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 140) continue;
      var hsl = rgbHsl(d[i], d[i + 1], d[i + 2]);
      if (hsl[2] > 0.94 || hsl[2] < 0.06) continue;
      var key = (d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4);
      var b = buckets[key] || (buckets[key] = { r: 0, g: 0, b: 0, n: 0, w: 0 });
      b.r += d[i]; b.g += d[i + 1]; b.b += d[i + 2]; b.n++; b.w += 0.25 + hsl[1];
    }
    var arr = Object.keys(buckets).map(function (k) { var b = buckets[k]; return { hex: rgbHex(b.r / b.n, b.g / b.n, b.b / b.n), w: b.w }; }).sort(function (a, b) { return b.w - a.w; });
    var out = [];
    arr.forEach(function (x) {
      if (out.length >= 4) return;
      var ok = out.every(function (o) { var p = hexRgb(o), q = hexRgb(x.hex); return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > 90; });
      if (ok) out.push(x.hex);
    });
    return out;
  }
  function makeBrandPal(accent) {
    var rgb = hexRgb(accent), hsl = rgbHsl(rgb[0], rgb[1], rgb[2]), h = hsl[0], s = hsl[1], l = hsl[2];
    if (s < 0.12) { s = 0.15; }
    var darkAcc = l < 0.5 ? hslHex(h, Math.max(s, 0.6), 0.6) : accent;
    if (contrast(darkAcc, hslHex(h, Math.min(s, 0.55), 0.09)) < 3) darkAcc = hslHex(h, Math.max(s, 0.6), 0.68);
    var lightAcc = l > 0.55 ? hslHex(h, Math.max(s, 0.55), 0.42) : accent;
    return {
      src: accent,
      dark: [hslHex(h, Math.min(s, 0.6) * 0.9, 0.09), hslHex(h, Math.min(s, 0.7), 0.26), darkAcc, '#ffffff', hslHex(h, 0.25, 0.82)],
      light: [hslHex(h, Math.min(s, 0.5) * 0.5, 0.975), hslHex(h, Math.min(s, 0.6) * 0.7, 0.9), lightAcc, hslHex(h, Math.min(s, 0.5), 0.12), hslHex(h, 0.15, 0.38)]
    };
  }

  /* =========================================================== Gemini (AI) */
  function getKey() { return ($('#inKey').value || '').trim(); }
  function rankModels(list, kind) {
    return list.filter(function (m) {
      var n = m.name.replace('models/', ''), meth = m.supportedGenerationMethods || [];
      if (meth.indexOf('generateContent') < 0) return false;
      if (kind === 'image') return /image/i.test(n) && !/imagen|veo/i.test(n);
      return /gemini/i.test(n) && !/embed|aqa|tts|audio|live|image|imagen|veo|robotics|computer|native|thinking-exp|learnlm|gemma|nano/i.test(n);
    }).map(function (m) {
      var n = m.name.replace('models/', ''), v = parseFloat((/gemini-(\d+(?:\.\d+)?)/.exec(n) || [0, 0])[1]) || 0;
      var sc = v * 100;
      if (/latest/.test(n)) sc += /flash/.test(n) && !/lite/.test(n) ? 99999 : 500;
      if (/flash/.test(n) && !/lite/.test(n)) sc += 40; else if (/flash-lite/.test(n)) sc += 25; else if (/pro/.test(n)) sc += 10;
      if (/preview|exp/.test(n)) sc -= 8;
      if (/-\d{3}$/.test(n)) sc -= 1;
      return { id: n, label: m.displayName || n, sc: sc };
    }).sort(function (a, b) { return b.sc - a.sc; });
  }
  function listModels(force) {
    var key = getKey();
    if (!key) return Promise.reject(new Error('Add your Gemini API key first.'));
    if (gModels && gModels.key === key && !force) return Promise.resolve(gModels);
    return fetch(GAPI + '/models?pageSize=200', { headers: { 'x-goog-api-key': key } }).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) throw new Error((j.error && j.error.message) || ('Google said HTTP ' + r.status));
        gModels = { key: key, text: rankModels(j.models || [], 'text'), image: rankModels(j.models || [], 'image') };
        return gModels;
      });
    });
  }
  function modelsFor(kind) {
    return listModels().then(function (m) {
      var arr = m[kind].map(function (x) { return x.id; });
      var pick = kind === 'text' ? $('#inModel').value : '';
      if (pick) arr = [pick].concat(arr.filter(function (x) { return x !== pick; }));
      if (!arr.length && kind === 'text') arr = ['gemini-flash-latest', 'gemini-2.5-flash'];
      return arr;
    }).catch(function (e) { if (/key|API|permission|403|400/i.test(e.message)) throw e; return kind === 'text' ? ['gemini-flash-latest', 'gemini-2.5-flash'] : []; });
  }
  function gemini(body, kind) {
    var key = getKey();
    if (!key) return Promise.reject(Object.assign(new Error('Add your free Gemini API key to use AI.'), { needKey: true }));
    return modelsFor(kind || 'text').then(function (models) {
      if (!models.length) throw new Error(kind === 'image' ? 'Your key has no image model available. Try again later or use the built-in backgrounds.' : 'No Gemini model is available for this key.');
      var i = 0, last = null, schemaTried = false;
      function attempt() {
        if (i >= Math.min(models.length, 4)) return Promise.reject(last || new Error('AI is not available right now.'));
        var m = models[i];
        return fetch(GAPI + '/models/' + m + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) })
          .then(function (r) {
            return r.json().catch(function () { return {}; }).then(function (j) {
              if (r.ok) return { j: j, model: m };
              var msg = (j.error && j.error.message) || ('HTTP ' + r.status);
              last = new Error(msg); last.status = r.status;
              if (r.status === 400 && /api key|API_KEY/i.test(msg)) { last.message = 'Google says this API key is not valid.'; throw last; }
              if (r.status === 400 && !schemaTried && body.generationConfig && (body.generationConfig.responseSchema || body.generationConfig.imageConfig)) {
                schemaTried = true; delete body.generationConfig.responseSchema; delete body.generationConfig.imageConfig; return attempt();
              }
              if (r.status === 429) last.message = 'You have hit your free Gemini limit for now (rate limit). Wait a minute and try again.';
              i++; schemaTried = false; return attempt();
            });
          }, function () { last = new Error('Could not reach Google. Check your connection.'); i++; return attempt(); });
      }
      return attempt();
    });
  }
  function geminiText(out) {
    var c = out.j.candidates && out.j.candidates[0];
    if (!c) { var fb = out.j.promptFeedback && out.j.promptFeedback.blockReason; throw new Error(fb ? 'Google blocked this request (' + fb + ').' : 'AI returned no answer.'); }
    var t = ((c.content && c.content.parts) || []).map(function (p) { return p.thought ? '' : (p.text || ''); }).join('');
    t = t.replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim();
    var a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b < a) throw new Error('AI answer was not in the expected format. Try again.');
    return JSON.parse(t.slice(a, b + 1));
  }
  function S(type, extra) { return Object.assign({ type: type }, extra || {}); }
  var SCHEMA_WRITE = S('OBJECT', { properties: {
    language: S('STRING', { enum: ['en', 'bn', 'other'] }),
    headlines: S('ARRAY', { items: S('OBJECT', { properties: { text: S('STRING'), angle: S('STRING') }, required: ['text', 'angle'] }) }),
    best: S('INTEGER'),
    subline: S('STRING'), badge: S('STRING'), emoji: S('STRING'), brand: S('STRING'),
    og_title: S('STRING'), og_description: S('STRING'), image_alt: S('STRING'), og_type: S('STRING', { enum: ['website', 'article', 'product', 'profile'] }),
    template: S('STRING', { enum: TPL_ORDER }),
    font_pair: S('STRING', { enum: Object.keys(FONTS) }),
    palette: S('OBJECT', { properties: { bg1: S('STRING'), bg2: S('STRING'), accent: S('STRING'), text: S('STRING'), muted: S('STRING') }, required: ['bg1', 'bg2', 'accent', 'text', 'muted'] }),
    why: S('STRING')
  }, required: ['language', 'headlines', 'best', 'subline', 'badge', 'emoji', 'og_title', 'og_description', 'image_alt', 'template', 'font_pair', 'palette'] });

  function pageContext() {
    var topic = $('#inTopic').value.trim(), lines = [];
    if (topic) lines.push('Topic from the user: ' + topic);
    if (page) {
      lines.push('Page URL: ' + page.url);
      if (page.title) lines.push('HTML title: ' + page.title);
      ['og:title', 'og:description', 'description', 'og:site_name', 'og:type', 'keywords'].forEach(function (k) { if (page.meta[k]) lines.push(k + ': ' + page.meta[k]); });
      if (page.h1.length) lines.push('H1: ' + page.h1.slice(0, 2).join(' / '));
      if (page.h2.length) lines.push('H2s: ' + page.h2.slice(0, 8).join(' / '));
      if (page.text) lines.push('Page text (start):\n' + page.text.slice(0, 2600));
    } else if (st.domain) lines.push('Website: ' + st.domain);
    if (st.brand) lines.push('Brand name: ' + st.brand);
    return lines.join('\n');
  }
  function langRule() {
    var l = st.lang;
    if (l === 'bn') return 'Write ALL user-facing text in natural, modern Bangla (Bengali script). Brand names may stay in English.';
    if (l === 'en') return 'Write all user-facing text in English.';
    return 'Write in the language of the topic/page (Bangla if it is in Bangla, otherwise the page language; default English).';
  }
  function aiWrite() {
    var tplDesc = TPL_ORDER.map(function (k) { return k + ' (' + TPL[k].name + ')'; }).join(', ');
    var prompt = [
      'You are a senior social-media designer and conversion copywriter. Create the copy and art direction for an Open Graph (link preview) image, 1200x630, that maximises clicks when the link is shared on Facebook, X, LinkedIn, WhatsApp and Discord.',
      langRule(),
      'Rules:',
      '- headlines: 6 different options, each max 60 characters (ideal 30–50), specific and benefit-driven, no clickbait lies, no hashtags, no quotation marks. Use different angles (benefit, number/list, how-to, question, curiosity, bold claim). Wrap the 1–2 most important words in *asterisks* so the design can colour them.',
      '- best: index (0-5) of the strongest headline.',
      '- subline: max 90 characters, adds a concrete detail or promise.',
      '- badge: 1–2 words category label (e.g. Guide, Free tool, New, Case study). emoji: one emoji that fits.',
      '- og_title: 40–60 characters, for the link title (no asterisks). og_description: 110–155 characters, persuasive, includes the main keyword. image_alt: describes the image for screen readers.',
      '- template: pick the layout that suits the content: ' + tplDesc + '. Use "browser" for websites/apps/SaaS/tools, "editorial" or "quote" for articles and opinion, "photo" only if a photo fits, "launch" for announcements, "terminal" for developer content, "bold" for loud promos.',
      '- font_pair: choose one that supports the language (the ones starting with "bangla" for Bangla text).',
      '- palette: hex colours (#rrggbb). bg1/bg2 = background, accent = highlight, text = headline colour with strong contrast on bg1 and bg2 (WCAG ≥ 4.5), muted = sub-line colour with contrast ≥ 3. ' + (brandPal ? 'Stay close to the brand colour ' + brandPal.src + '.' : 'Pick colours that suit the topic.'),
      '- brand: the brand/site name. why: one short sentence on the design idea.',
      '', 'Content:', pageContext()
    ].join('\n');
    return gemini({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.9, responseMimeType: 'application/json', responseSchema: SCHEMA_WRITE } }, 'text')
      .then(function (out) { var d = geminiText(out); d._model = out.model; return d; });
  }
  function applyAi(d) {
    var hs = (d.headlines || []).filter(function (h) { return h && h.text; }).slice(0, 8);
    if (!hs.length) throw new Error('AI did not return headlines. Try again.');
    var best = hs[clamp(d.best | 0, 0, hs.length - 1)];
    st.title = best.text.trim();
    st.sub = (d.subline || st.sub || '').trim();
    if (d.badge) st.badge = d.badge.trim();
    if (d.emoji) st.emoji = Array.from(d.emoji.trim()).slice(0, 4).join('');
    if (d.brand) st.brand = d.brand.trim();
    st.ideas = hs.map(function (h) { return { text: h.text.trim(), angle: h.angle || '' }; });
    st.ideasSrc = 'AI · ' + (d._model || 'Gemini');
    var bn = d.language === 'bn' || isBn(st.title);
    var lock = $('#lockStyle').checked;
    if (!lock && TPL[d.template]) st.template = d.template;
    if (!lock) {
      var fp = FONTS[d.font_pair] ? d.font_pair : (TPL[st.template].fonts);
      if (bn && !FONTS[fp].bn) fp = BN_FOR[fp] || 'bangla';
      st.fontPair = fp;
      var p = d.palette || {}, cols = [p.bg1, p.bg2, p.accent, p.text, p.muted].map(function (x) { return toHex(x || ''); });
      if (cols.every(validHex)) { st.colors = cols; st.palKey = 'ai'; fixContrast(true); }
    }
    st.meta.title = shorten(strip(d.og_title || st.meta.title || st.title), 70);
    st.meta.desc = shorten(d.og_description || st.meta.desc || st.sub, 200);
    st.meta.alt = d.image_alt || strip(st.title);
    if (d.og_type) st.meta.type = d.og_type;
    if (bn) st.meta.locale = 'bn_BD';
    return d.why || '';
  }

  /* =========================================================== smart fill (no AI) */
  var STOP = 'a an and are as at be by for from has have how i in is it its of on or our that the this to was we what when where which who why will with you your vs via into than then them they their about more most new best free online tool tools page home'.split(' ');
  var EMO = [[/pdf|document|docs?\b/i, '📄'], [/image|photo|picture|png|jpg|webp/i, '🖼️'], [/\bai\b|gpt|gemini|machine learning|chatbot/i, '🤖'], [/money|finance|invest|loan|bank|crypto|price/i, '💰'],
    [/health|doctor|medical|fitness/i, '🩺'], [/food|recipe|cook|restaurant/i, '🍳'], [/travel|flight|hotel|trip|tour/i, '✈️'], [/code|developer|api|javascript|python|github|programming/i, '💻'],
    [/design|ui|ux|color|font/i, '🎨'], [/video|youtube|film|movie/i, '🎬'], [/music|song|audio|podcast/i, '🎵'], [/shop|store|sale|deal|discount|buy/i, '🛍️'],
    [/learn|course|school|education|study|exam|tutorial/i, '📚'], [/news|update|report/i, '📰'], [/secur|privacy|password|safe/i, '🔒'], [/fast|speed|quick|instant/i, '⚡'],
    [/seo|marketing|growth|traffic|sales/i, '📈'], [/game|gaming|play/i, '🎮'], [/job|career|hire|resume/i, '💼'], [/launch|startup|product/i, '🚀'], [/বাংলা|বাংলাদেশ/, '🇧🇩']];
  function cleanTitle(t, brand, host) {
    var segs = String(t || '').split(/\s+[|–—·•»]\s+|\s+[-:]\s+/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (segs.length < 2) return String(t || '').trim();
    var b = (brand || '').toLowerCase(), h = (host || '').split('.')[0].toLowerCase();
    var keep = segs.filter(function (x) { var l = x.toLowerCase(); return l !== b && l.replace(/\s/g, '') !== h && !(b && l.indexOf(b) >= 0 && l.length < b.length + 4); });
    keep = keep.length ? keep : segs;
    return keep.sort(function (a, b2) { return b2.length - a.length; })[0];
  }
  function keywords(txt, n) {
    var cnt = {};
    String(txt || '').toLowerCase().replace(/[^a-z0-9ঀ-৿\s-]/g, ' ').split(/\s+/).forEach(function (w) {
      if (w.length < 3 || STOP.indexOf(w) >= 0 || /^\d+$/.test(w)) return; cnt[w] = (cnt[w] || 0) + 1;
    });
    return Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; }).slice(0, n || 6);
  }
  function smartFill() {
    var topic = $('#inTopic').value.trim(), m = (page && page.meta) || {};
    var host = page ? page.host : st.domain;
    var brand = (m['og:site_name'] || (page && page.ldName) || '').trim();
    var segs = page ? String(page.title || '').split(/\s+[|–—·•»]\s+|\s+-\s+/).map(function (x) { return x.trim(); }).filter(Boolean) : [];
    if (!brand && segs.length > 1) brand = segs[segs.length - 1].length <= 32 ? segs[segs.length - 1] : '';
    if (!brand && host) brand = titleCase(host.split('.')[0].replace(/[-_]/g, ' '));
    var ct = cleanTitle(m['og:title'] || (page && page.title) || '', brand, host);
    var h1 = page && page.h1[0] ? page.h1[0] : '';
    var desc = m['description'] || m['og:description'] || (page && page.text ? page.text.split('\n')[0] : '');
    var firstSentence = ((desc.match(/^[\s\S]*?[.!?।](?=\s|$)/) || [desc])[0] || '').trim();
    var bn = st.lang === 'bn' || isBn(topic + ct + h1);
    var main = titleCase(topic) || ct || h1 || brand || 'Your headline here';
    var kws = keywords([topic, ct, h1, desc, page ? page.h2.join(' ') : ''].join(' '), 6);
    var ideas = [];
    function add(t, a) { t = String(t || '').replace(/\s+/g, ' ').trim(); if (t.length < 4 || t.length > 110) return; if (ideas.some(function (x) { return strip(x.text).toLowerCase() === t.toLowerCase(); })) return; ideas.push({ text: t, angle: a }); }
    add(topic ? titleCase(topic) : '', 'Your topic');
    add(ct, 'Page title');
    add(h1, 'Main heading');
    if (firstSentence && firstSentence.length <= 80) add(firstSentence.replace(/[.!?।]$/, ''), 'From your description');
    var base = topic || ct || h1;
    if (base && !bn && base.length < 48) {
      var b0 = strip(base).replace(/[.!?]$/, '');
      if (!/^how /i.test(b0)) add('How to ' + b0.charAt(0).toLowerCase() + b0.slice(1), 'How-to angle');
      add(b0 + ': the *complete* guide', 'Guide angle');
      add('*' + b0 + '*, made simple', 'Benefit angle');
      if (kws[0]) add('Everything about *' + kws[0] + '* in one place', 'Keyword angle');
    }
    if (base && bn) { add(strip(base) + ' — *সম্পূর্ণ* গাইড', 'গাইড'); add('*' + strip(base) + '* এখন আরও সহজ', 'সুবিধা'); }
    // highlight a keyword in the main headline when the user did not mark one
    if (main.indexOf('*') < 0 && kws.length) {
      var re = new RegExp('(^|[^\\wঀ-৿])(' + kws[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?=$|[^\\wঀ-৿])', 'i');
      if (re.test(main)) main = main.replace(re, function (mm, a, b) { return a + '*' + b + '*'; });
    }
    st.title = main;
    st.sub = shorten(desc && strip(desc) !== strip(main) ? desc : (h1 && h1 !== main ? h1 : ''), 115);
    var path = page ? (function () { try { return new URL(page.url).pathname.split('/').filter(Boolean)[0] || ''; } catch (e) { return ''; } })() : '';
    var badge = '';
    var map = { blog: 'Blog', blogs: 'Blog', news: 'News', docs: 'Docs', doc: 'Docs', guide: 'Guide', guides: 'Guide', tools: 'Free tool', tool: 'Free tool', product: 'Product', products: 'Product', shop: 'Shop', store: 'Shop', course: 'Course', courses: 'Course', events: 'Event', event: 'Event', jobs: 'Jobs', careers: 'Careers', pricing: 'Pricing', case: 'Case study' };
    if (map[path.toLowerCase()]) badge = map[path.toLowerCase()];
    else if (/article/i.test(m['og:type'] || page && page.ldType || '')) badge = bn ? 'আর্টিকেল' : 'Article';
    else if (/\bfree\b/i.test(main + ' ' + ct)) badge = 'Free';
    else if (/how to|guide|tutorial/i.test(main)) badge = 'Guide';
    else if (/^(new|introducing|launch)/i.test(main)) badge = 'New';
    st.badge = badge;
    var all = [topic, ct, h1, desc].join(' '), em = '✨';
    for (var i = 0; i < EMO.length; i++) if (EMO[i][0].test(all)) { em = EMO[i][1]; break; }
    st.emoji = em;
    if (brand) st.brand = brand;
    if (host) st.domain = host;
    if (page && page.ldAuthor) st.author = 'By ' + page.ldAuthor;
    st.ideas = ideas.slice(0, 8); st.ideasSrc = 'Smart fill (no AI)';
    // link meta
    var mt = m['og:title'] || ct || strip(main);
    st.meta.title = shorten(mt.length < 30 && brand && mt.indexOf(brand) < 0 ? mt + ' | ' + brand : mt, 70);
    var d2 = m['og:description'] || m['description'] || (page && page.text) || st.sub;
    st.meta.desc = shorten(d2, 158);
    st.meta.alt = strip(main) + (brand ? ' — ' + brand : '');
    if (bn) { st.meta.locale = 'bn_BD'; if (!FONTS[st.fontPair].bn && !$('#lockStyle').checked) st.fontPair = BN_FOR[st.fontPair] || 'bangla'; }
    return kws;
  }
  function suggestTemplate() {
    var m = (page && page.meta) || {}, p = page ? page.url : '';
    if (/article/i.test(m['og:type'] || '') || /\/(blog|news|posts?|articles?)\//i.test(p)) return 'editorial';
    if (/\/(docs?|developer|api)\b/i.test(p) || /github|npm|developer|api|sdk|cli/i.test(page ? page.title : '')) return 'terminal';
    if (page) return 'browser';
    return 'aurora';
  }

  /* =========================================================== apply template / palette */
  function applyTemplate(key, keepStyle) {
    var T = TPL[key]; if (!T) return;
    st.template = key;
    if (!keepStyle && !$('#lockStyle').checked) {
      var bn = isBn(st.title + st.sub) || st.lang === 'bn';
      st.fontPair = bn ? (BN_FOR[T.fonts] || 'bangla') : T.fonts;
      var wantDark = isDark(PALS[T.pal][0]);
      if (brandPal) { st.colors = (wantDark ? brandPal.dark : brandPal.light).slice(); st.palKey = wantDark ? 'brandDark' : 'brandLight'; }
      else { st.colors = PALS[T.pal].slice(); st.palKey = T.pal; }
      st.bgStyle = 'auto';
      if (!T.fixed) st.align = T.align;
    }
  }
  function fixContrast(silent) {
    var c = st.colors, bgs = [c[0], c[1]];
    function worst(col) { return Math.min(contrast(col, bgs[0]), contrast(col, bgs[1])); }
    var changedAny = false;
    if (worst(c[3]) < 4.5) { var w = worst('#ffffff') >= worst('#0b1020') ? '#ffffff' : '#0b1020'; c[3] = w; changedAny = true; }
    if (worst(c[4]) < 3) { c[4] = isDark(c[3]) ? mix(c[3], c[0], 0.35) : mix(c[3], c[0], 0.3); if (worst(c[4]) < 3) c[4] = c[3]; changedAny = true; }
    if (!silent) toast(changedAny ? 'Text colours adjusted for contrast.' : 'Contrast already looks good.');
    return changedAny;
  }

  /* =========================================================== UI wiring */
  function toast(msg, ms) {
    var t = $('.toast'); if (t) t.remove();
    t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg; document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, ms || 2600);
  }
  function msg(text, kind) { var el = $('#startMsg'); if (!text) { el.hidden = true; return; } el.hidden = false; el.className = 'msg ' + (kind || 'info'); el.textContent = text; }
  var Steps = {
    set: function (list) { var el = $('#steps'); el.hidden = false; el.innerHTML = list.map(function (x) { return '<li data-s="' + x[0] + '">' + esc(x[1]) + '</li>'; }).join(''); },
    mark: function (id, cls, label) { var li = $('#steps [data-s="' + id + '"]'); if (li) { li.className = cls; if (label) li.textContent = label; } }
  };
  function busy(btn, on) { if (!btn) return; btn.classList.toggle('busy', !!on); btn.disabled = !!on; }

  function fillSelects() {
    $('#dFont').innerHTML = Object.keys(FONTS).map(function (k) { return '<option value="' + k + '">' + esc(FONTS[k].name) + '</option>'; }).join('');
    $('#dBg').innerHTML = Object.keys(BGS).map(function (k) { return '<option value="' + k + '">' + esc(BGS[k]) + '</option>'; }).join('');
    $('#eSize').innerHTML = Object.keys(SIZES).map(function (k) { return '<option value="' + k + '">' + esc(SIZES[k].label) + '</option>'; }).join('');
  }
  function syncUI() {
    $$('[data-k]').forEach(function (el) {
      var k = el.getAttribute('data-k'), v = st[k];
      if (el.type === 'checkbox') el.checked = !!v; else if (el.value !== String(v == null ? '' : v)) el.value = v == null ? '' : v;
    });
    $$('[data-m]').forEach(function (el) { var v = st.meta[el.getAttribute('data-m')] || ''; if (el.value !== v) el.value = v; });
    $$('[data-c]').forEach(function (el) { var i = ['bg1', 'bg2', 'accent', 'text', 'muted'].indexOf(el.getAttribute('data-c')); el.value = st.colors[i]; });
    $$('#alignSeg button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === st.align)); });
    $$('#langSeg button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === st.lang)); });
    $('#alignSeg').style.opacity = TPL[st.template].fixed ? 0.45 : 1;
    $('#tScaleV').textContent = Math.round(st.scale * 100) + '%';
    $('#eQv').textContent = Math.round(st.q * 100) + '%';
    $('#eQ').disabled = st.fmt === 'png';
    renderPals(); markTpl(); renderIdeas(); counts();
  }
  function counts() {
    function c(id, n, good, ok) { var el = $(id); if (!el) return; el.textContent = n + ' chars'; el.className = 'count' + (n > ok ? ' bad' : n > good ? ' warn' : ''); }
    c('#tTitleN', strip(st.title).length, 60, 90); c('#tSubN', strip(st.sub).length, 110, 160);
    c('#mTitleN', (st.meta.title || '').length, 60, 90); c('#mDescN', (st.meta.desc || '').length, 160, 200);
  }
  function renderIdeas() {
    var w = $('#ideasWrap');
    if (!st.ideas || !st.ideas.length) { w.hidden = true; return; }
    w.hidden = false; $('#ideasSrc').textContent = st.ideasSrc || '';
    $('#ideas').innerHTML = st.ideas.map(function (h, i) {
      return '<button type="button" class="idea' + (h.text === st.title ? ' on' : '') + '" data-i="' + i + '">' + (h.angle ? '<small>' + esc(h.angle) + '</small>' : '') + esc(strip(h.text)) + '</button>';
    }).join('');
  }
  function renderPals() {
    var keys = Object.keys(PALS), html = '';
    if (brandPal) {
      html += '<button type="button" class="pal brand" data-p="brandDark" title="Your brand (dark)" aria-pressed="' + (st.palKey === 'brandDark') + '" style="background:linear-gradient(135deg,' + brandPal.dark[0] + ',' + brandPal.dark[1] + ')"><i style="background:' + brandPal.dark[2] + '"></i></button>';
      html += '<button type="button" class="pal brand" data-p="brandLight" title="Your brand (light)" aria-pressed="' + (st.palKey === 'brandLight') + '" style="background:linear-gradient(135deg,' + brandPal.light[0] + ',' + brandPal.light[1] + ')"><i style="background:' + brandPal.light[2] + '"></i></button>';
    }
    html += keys.map(function (k) { var p = PALS[k]; return '<button type="button" class="pal" data-p="' + k + '" title="' + k + '" aria-pressed="' + (st.palKey === k) + '" style="background:linear-gradient(135deg,' + p[0] + ',' + p[1] + ')"><i style="background:' + p[2] + '"></i></button>'; }).join('');
    $('#pals').innerHTML = html;
  }
  function renderTplButtons() {
    $('#tpls').innerHTML = TPL_ORDER.map(function (k) { return '<button type="button" class="tpl" data-t="' + k + '" aria-pressed="false"><canvas width="300" height="158"></canvas><span>' + esc(TPL[k].name) + '</span></button>'; }).join('');
    markTpl();
  }
  function markTpl() { $$('#tpls .tpl').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.t === st.template)); }); }
  function renderTplThumbs() {
    $$('#tpls .tpl').forEach(function (b) {
      var k = b.dataset.t, c = b.querySelector('canvas'), x = c.getContext('2d');
      var s2 = JSON.parse(JSON.stringify(st)); s2.template = k;
      if (!$('#lockStyle').checked) {
        var T = TPL[k], wantDark = isDark(PALS[T.pal][0]);
        s2.colors = brandPal ? (wantDark ? brandPal.dark : brandPal.light).slice() : PALS[T.pal].slice();
        s2.fontPair = isBn(st.title) ? (BN_FOR[T.fonts] || 'bangla') : T.fonts; s2.bgStyle = 'auto'; if (!T.fixed) s2.align = T.align;
      }
      x.setTransform(300 / 1200, 0, 0, 300 / 1200, 0, 0); renderTo(x, 1200, 630, s2, A);
    });
  }
  function drawGuides(z) {
    var g = $('#guides');
    if ($('#guideBtn').getAttribute('aria-pressed') !== 'true') { g.hidden = true; return; }
    g.hidden = false;
    var html = '';
    if (z.w > z.h) {
      var sq = z.h / z.w * 100;
      html += '<i style="left:' + (50 - sq / 2) + '%;top:0;width:' + sq + '%;height:100%"><span>Square crop (WhatsApp small, iMessage icons)</span></i>';
      var h2 = Math.min(100, (z.w / 2) / z.h * 100);
      html += '<i style="left:0;top:' + (50 - h2 / 2) + '%;width:100%;height:' + h2 + '%;border-color:rgba(255,214,10,.9)"><span style="top:auto;bottom:4px">2:1 crop</span></i>';
      html += '<i style="left:6%;top:8%;width:88%;height:84%;border-style:dotted;border-color:rgba(120,255,170,.9)"><span style="left:auto;right:6px">Safe area</span></i>';
    } else {
      html += '<i style="left:7%;top:10%;width:86%;height:80%;border-style:dotted;border-color:rgba(120,255,170,.9)"><span>Safe area (keep text inside)</span></i>';
    }
    g.innerHTML = html;
  }

  /* tabs */
  var activeTab = 'text';
  $$('.tabs button').forEach(function (b) {
    b.addEventListener('click', function () {
      activeTab = b.dataset.tab;
      $$('.tabs button').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); });
      $$('.tabp').forEach(function (p) { p.hidden = p.dataset.panel !== activeTab; });
      if (activeTab === 'design') renderTplThumbs();
      if (activeTab === 'export') measureFile();
    });
  });

  /* inputs */
  document.addEventListener('input', function (e) {
    var el = e.target, k = el.getAttribute && el.getAttribute('data-k');
    if (k) {
      if (el.type === 'checkbox') st[k] = el.checked;
      else if (el.type === 'range') st[k] = parseFloat(el.value);
      else st[k] = el.value;
      if (k === 'scale') $('#tScaleV').textContent = Math.round(st.scale * 100) + '%';
      if (k === 'q') $('#eQv').textContent = Math.round(st.q * 100) + '%';
      if (k === 'fmt') $('#eQ').disabled = st.fmt === 'png';
      if (k === 'fontPair') { ensureFonts(st.fontPair, st.title + st.sub).then(requestRender); }
      if (k === 'title') { renderIdeas(); ensureFonts(st.fontPair, st.title).then(requestRender); }
      changed();
      return;
    }
    var m = el.getAttribute && el.getAttribute('data-m');
    if (m) { st.meta[m] = el.value; changed(); return; }
    var c = el.getAttribute && el.getAttribute('data-c');
    if (c) { st.colors[['bg1', 'bg2', 'accent', 'text', 'muted'].indexOf(c)] = el.value; st.palKey = 'custom'; renderPals(); changed(); }
  });
  document.addEventListener('change', function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-k'); if (k && e.target.tagName === 'SELECT') { st[k] = e.target.value; changed(); } });

  $('#alignSeg').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; st.align = b.dataset.v; syncUI(); changed(); });
  $('#langSeg').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; st.lang = b.dataset.v; syncUI(); saveState();
    if (st.lang === 'bn' && !FONTS[st.fontPair].bn && !$('#lockStyle').checked) { st.fontPair = BN_FOR[st.fontPair] || 'bangla'; syncUI(); ensureFonts(st.fontPair, 'অআ').then(requestRender); changed(); }
  });
  $('#ideas').addEventListener('click', function (e) { var b = e.target.closest('.idea'); if (!b) return; st.title = st.ideas[+b.dataset.i].text; syncUI(); ensureFonts(st.fontPair, st.title).then(requestRender); changed(); });
  $('#tpls').addEventListener('click', function (e) { var b = e.target.closest('.tpl'); if (!b) return; applyTemplate(b.dataset.t); ensureFonts(st.fontPair, st.title + st.sub).then(function () { syncUI(); changed(); }); });
  $('#pals').addEventListener('click', function (e) {
    var b = e.target.closest('.pal'); if (!b) return; var k = b.dataset.p;
    st.colors = (k === 'brandDark' ? brandPal.dark : k === 'brandLight' ? brandPal.light : PALS[k]).slice(); st.palKey = k; syncUI(); changed();
  });
  $('#fixContrast').addEventListener('click', function () { fixContrast(false); syncUI(); changed(); });
  $('#shuffleBtn').addEventListener('click', function () { st.seed = (Math.random() * 1e9) | 0; changed(); });
  $('#guideBtn').addEventListener('click', function () { var b = $('#guideBtn'); b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); drawGuides(SIZES[st.size]); });
  $('#undoBtn').addEventListener('click', undo); $('#redoBtn').addEventListener('click', redo);
  document.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey)) return;
    var tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea') return;
    if (e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
  });

  /* key box */
  (function () {
    var k = lsGet(LSK.key);
    if (k) { $('#inKey').value = k; $('#keyRemember').checked = true; }
    var mdl = lsGet(LSK.model); if (mdl) { var o = document.createElement('option'); o.value = mdl; o.textContent = mdl; $('#inModel').appendChild(o); $('#inModel').value = mdl; }
    aiPill();
  })();
  function aiPill(state, text) {
    var p = $('#aiPill');
    if (state) { p.className = 'pill ' + state; p.textContent = text; return; }
    if (getKey()) { p.className = 'pill on'; p.textContent = 'Key added'; } else { p.className = 'pill off'; p.textContent = 'Off'; }
  }
  $('#keyEye').addEventListener('click', function () { var i = $('#inKey'); i.type = i.type === 'password' ? 'text' : 'password'; this.textContent = i.type === 'password' ? 'Show' : 'Hide'; });
  $('#inKey').addEventListener('input', function () { gModels = null; aiPill(); if ($('#keyRemember').checked) lsSet(LSK.key, getKey() || null); });
  $('#keyRemember').addEventListener('change', function () { lsSet(LSK.key, this.checked && getKey() ? getKey() : null); });
  $('#inModel').addEventListener('change', function () { lsSet(LSK.model, this.value || null); });
  $('#keyTest').addEventListener('click', function () {
    var b = this; busy(b, true);
    listModels(true).then(function (m) {
      var sel = $('#inModel'), cur = sel.value;
      sel.innerHTML = '<option value="">Auto (' + esc(m.text[0] ? m.text[0].id : 'best') + ')</option>' + m.text.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.label) + '</option>'; }).join('');
      if (cur && m.text.some(function (x) { return x.id === cur; })) sel.value = cur;
      aiPill('on', 'Ready · ' + m.text.length + ' models' + (m.image.length ? ' + image' : ''));
      toast('Key works. AI is ready.');
    }).catch(function (e) { aiPill('bad', 'Key problem'); toast(e.message, 4500); }).then(function () { busy(b, false); });
  });
  function needKey() {
    $('#aiBox').open = true; $('#inKey').focus();
    $('#aiBox').scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast('Add your free Gemini key to use AI. "Smart fill" works without it.', 4000);
  }

  /* ---------- Generate ---------- */
  $('#startForm').addEventListener('submit', function (e) { e.preventDefault(); generate(); });
  function generate() {
    var url = normUrl($('#inUrl').value), topic = $('#inTopic').value.trim(), btn = $('#goBtn');
    if (!url && !topic) { msg('Add your website link, a topic, or both.', 'err'); $('#inUrl').focus(); return; }
    if ($('#inUrl').value.trim() && !url) { msg('That link does not look right. Example: https://example.com/page', 'err'); return; }
    msg(''); busy(btn, true);
    var useAi = !!getKey();
    var list = [];
    if (url) list.push(['read', 'Reading your page'], ['brand', 'Logo & colours']);
    list.push(['write', useAi ? 'AI writing headlines' : 'Writing headlines'], ['design', 'Designing']);
    Steps.set(list);
    var p = Promise.resolve();
    if (url) {
      p = p.then(function () { Steps.mark('read', 'run'); return fetchPage(url); }).then(function (res) {
        page = parsePage(res.html, res.finalUrl || url); page.status = res.status;
        Steps.mark('read', 'done', 'Read ' + page.host);
        st.meta.url = page.canonical || page.url; st.domain = page.host;
        st.meta.site = page.meta['og:site_name'] || st.meta.site;
        st.meta.type = /article/i.test(page.meta['og:type'] || '') ? 'article' : 'website';
        if (page.meta['twitter:site']) st.meta.tw = page.meta['twitter:site'];
        var lg = page.lang.toLowerCase();
        if (/^bn/.test(lg)) st.meta.locale = 'bn_BD'; else if (/^en-gb/.test(lg)) st.meta.locale = 'en_GB';
        st.meta.img = (page.origin || '') + '/og/' + slugify(topic || cleanTitle(page.title, '', page.host) || 'og-image') + '.png';
        $('#pvSrc [data-v="live"]').disabled = false;
        Steps.mark('brand', 'run');
        return analyseBrand().then(function () { Steps.mark('brand', 'done'); });
      }, function (err) { Steps.mark('read', 'fail', 'Could not read page'); page = null; msg(err.message + (topic ? ' We continued with your topic.' : ''), 'err'); if (!topic) throw err; });
    }
    p.then(function () {
      Steps.mark('write', 'run');
      if (useAi) {
        return aiWrite().then(function (d) {
          var why = applyAi(d); Steps.mark('write', 'done', 'AI wrote ' + st.ideas.length + ' headlines');
          if (why) msg('✨ ' + why, 'ok');
        }).catch(function (e) {
          smartFill(); applyTemplate(suggestTemplate());
          Steps.mark('write', 'fail', 'AI failed — used smart fill');
          msg('AI: ' + e.message + ' We used the free smart fill instead.', 'err');
        });
      }
      smartFill(); applyTemplate(suggestTemplate());
      Steps.mark('write', 'done');
    }).then(function () {
      Steps.mark('design', 'run');
      if (!st.meta.site) st.meta.site = st.brand;
      if (!st.meta.alt) st.meta.alt = strip(st.title);
      if (url && !A.shot) grabShot(url, true);
      return ensureFonts(st.fontPair, st.title + st.sub);
    }).then(function () {
      syncUI(); changed(); renderAudit(); makeVariations();
      Steps.mark('design', 'done');
      $('#editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }).catch(function () { /* message already shown */ }).then(function () { busy(btn, false); });
  }
  function analyseBrand() {
    var tasks = [];
    // logo / icon
    var cands = [];
    if (page.ldLogo) cands.push(page.ldLogo);
    page.icons.forEach(function (i) { if (i.size >= 48) cands.push(i.href); });
    if (page.host) cands.push('https://www.google.com/s2/favicons?domain=' + encodeURIComponent(page.host) + '&sz=128');
    page.icons.forEach(function (i) { if (i.size < 48) cands.push(i.href); });
    var seen = {};
    cands = cands.filter(function (u) { if (seen[u]) return false; seen[u] = 1; return true; }).slice(0, 5);
    tasks.push((function tryNext(i) {
      if (i >= cands.length) return Promise.resolve(null);
      return loadRemote(cands[i]).then(function (c) { return c && c.width >= 24 ? c : tryNext(i + 1); });
    })(0).then(function (c) {
      A.fav = c;
      $('#logoFav').disabled = !c;
      if (c && !A.logoUser) { A.logo = c; setThumb('#logoThumb', c); }
    }));
    // current og:image (for the audit, the "live" previews and as a background option)
    var og = page.ogImage || page.twImage;
    page.ogInfo = null;
    if (og) tasks.push(loadRemote(og).then(function (c) {
      page.ogInfo = c ? { w: c.origW, h: c.origH, bytes: c.bytes, type: c.mime, ok: true } : { ok: false };
      A.ogimg = c; $('#ogImgBtn').disabled = !c;
      if (c) page.ogPreview = c.toDataURL('image/jpeg', 0.85);
    }));
    return Promise.all(tasks).then(function () {
      var tc = toHex(page.themeColor || '');
      var base = null;
      if (tc && (function () { var r = hexRgb(tc), h = rgbHsl(r[0], r[1], r[2]); return h[1] > 0.15 && h[2] > 0.12 && h[2] < 0.9; })()) base = tc;
      if (!base && A.logo) { var d = dominant(A.logo); if (d.length) base = d[0]; }
      if (!base && A.ogimg) { var d2 = dominant(A.ogimg); if (d2.length) base = d2[0]; }
      if (base) brandPal = makeBrandPal(base);
    });
  }
  function grabShot(url, silent) {
    var b = $('#shotBtn'); busy(b, true);
    var tries = 0;
    function viaApi() {
      return fetch(API + '?shot=' + encodeURIComponent(url) + '&w=1280&h=800').then(function (r) {
        var ct = r.headers.get('content-type') || '';
        if (r.status === 202) { if (++tries > 9) throw new Error('slow'); return sleep(3000).then(viaApi); }
        if (r.ok && /^image\//.test(ct)) return r.blob().then(blobToCanvas);
        throw new Error('no');
      });
    }
    function viaProxy() {
      var u = 'https://s.wordpress.com/mshots/v1/' + encodeURIComponent(url) + '?w=1280&h=800';
      return loadRemote(u).then(function (c) { if (!c || c.bytes < 6000) { if (++tries > 9) throw new Error('slow'); return sleep(3000).then(viaProxy); } return c; });
    }
    return (API_OK === false ? viaProxy() : viaApi().catch(function (e) { if (API_OK === false || e.message === 'no') return viaProxy(); throw e; }))
      .then(function (c) {
        A.shot = c;
        if (!A.bgUser) { A.bg = c; setThumb('#bgThumb', c, true); }
        changed(true); makeVariationsSoft();
        if (!silent) toast('Screenshot added.');
      }).catch(function () { if (!silent) toast('The screenshot is not ready yet. Try again in a minute.', 3800); })
      .then(function () { busy(b, false); b.disabled = !page; });
  }

  /* ---------- AI buttons ---------- */
  $('#aiWriteBtn').addEventListener('click', function () {
    if (!getKey()) return needKey();
    var b = this; busy(b, true);
    aiWrite().then(function (d) { var why = applyAi(d); return ensureFonts(st.fontPair, st.title + st.sub).then(function () { syncUI(); changed(); makeVariations(); toast(why ? '✨ ' + why : 'AI wrote new headlines.', 4000); }); })
      .catch(function (e) { toast('AI: ' + e.message, 5000); }).then(function () { busy(b, false); });
  });
  $('#smartBtn').addEventListener('click', function () {
    if (!page && !$('#inTopic').value.trim()) { toast('Add a link or topic at the top first.'); $('#inUrl').focus(); return; }
    smartFill(); ensureFonts(st.fontPair, st.title + st.sub).then(function () { syncUI(); changed(); makeVariations(); toast('Filled from your page.'); });
  });
  $('#aiBgBtn').addEventListener('click', function () {
    if (!getKey()) return needKey();
    var b = this; busy(b, true);
    var topic = strip(st.title) + (st.sub ? ' — ' + strip(st.sub) : '');
    var prompt = 'Create a wide 16:9 background image for a social media link preview card about: "' + topic + '". ' +
      'Style: modern, premium, soft cinematic lighting, depth, subtle texture. Colour palette: ' + st.colors.slice(0, 3).join(', ') + '. ' +
      'Leave calm empty space on the left half for a headline. ABSOLUTELY NO text, letters, numbers, logos, watermarks or UI.';
    gemini({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '16:9' } } }, 'image')
      .then(function (out) {
        var parts = (out.j.candidates && out.j.candidates[0] && out.j.candidates[0].content && out.j.candidates[0].content.parts) || [];
        var im = parts.filter(function (p) { return p.inlineData || p.inline_data; })[0];
        if (!im) throw new Error('The model did not return a picture. Try again.');
        var d = im.inlineData || im.inline_data, bin = atob(d.data), arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return blobToCanvas(new Blob([arr], { type: d.mimeType || d.mime_type || 'image/png' }));
      }).then(function (c) {
        A.bg = c; A.bgUser = true; setThumb('#bgThumb', c, true);
        if (['photo', 'split', 'glass'].indexOf(st.template) < 0) { applyTemplate('photo', true); st.colors[3] = '#ffffff'; }
        syncUI(); changed(); toast('AI background added.');
      }).catch(function (e) { toast('AI background: ' + e.message, 5000); }).then(function () { busy(b, false); });
  });
  $('#reviewBtn').addEventListener('click', function () {
    if (!getKey()) return needKey();
    var b = this; busy(b, true);
    var c = document.createElement('canvas'); c.width = 1200; c.height = 630; renderTo(c.getContext('2d'), 1200, 630, st, A);
    var data = c.toDataURL('image/jpeg', 0.85).split(',')[1];
    var prompt = 'You are a strict senior designer reviewing an Open Graph link-preview image (1200x630). It will be seen small (about 500px wide) in Facebook, X, LinkedIn, WhatsApp and Discord feeds. ' +
      'Judge: readability at small size, hierarchy, contrast, focus, brand presence, cropping risk, and how likely people are to click. ' + langRule() + '\n' +
      'Return JSON: score (0-100), summary (1 sentence), strengths (max 3 short items), issues (max 5, each with problem and a concrete fix), better_headline (a stronger headline, max 60 chars, key words in *asterisks*).\nContext:\n' + pageContext();
    gemini({ contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/jpeg', data: data } }, { text: prompt }] }],
      generationConfig: { temperature: 0.4, responseMimeType: 'application/json', responseSchema: S('OBJECT', { properties: { score: S('INTEGER'), summary: S('STRING'), strengths: S('ARRAY', { items: S('STRING') }), issues: S('ARRAY', { items: S('OBJECT', { properties: { problem: S('STRING'), fix: S('STRING') }, required: ['problem', 'fix'] }) }), better_headline: S('STRING') }, required: ['score', 'summary', 'issues'] }) } }, 'text')
      .then(function (out) {
        var r = geminiText(out), el = $('#review');
        el.hidden = false;
        el.innerHTML = '<div class="score" style="margin:6px 0 0"><div class="ring" style="--v:' + clamp(r.score | 0, 0, 100) + ';--c:' + (r.score >= 80 ? 'var(--ok)' : r.score >= 60 ? 'var(--warn)' : 'var(--bad)') + '"><b>' + (r.score | 0) + '</b></div><div><b>AI review</b><p class="hint">' + esc(r.summary || '') + '</p></div></div>' +
          (r.strengths || []).map(function (x) { return '<div class="issue">👍 ' + esc(x) + '</div>'; }).join('') +
          (r.issues || []).map(function (x) { return '<div class="issue"><b>⚠ ' + esc(x.problem) + '</b>' + esc(x.fix) + '</div>'; }).join('') +
          (r.better_headline ? '<div class="issue"><b>Suggested headline</b>' + esc(strip(r.better_headline)) + ' <button class="btn btn-s" type="button" id="useBetter">Use it</button></div>' : '');
        var ub = $('#useBetter'); if (ub) ub.addEventListener('click', function () { st.title = r.better_headline; st.ideas.unshift({ text: r.better_headline, angle: 'AI review' }); syncUI(); changed(); });
      }).catch(function (e) { toast('AI review: ' + e.message, 5000); }).then(function () { busy(b, false); });
  });

  /* ---------- images ---------- */
  function setThumb(sel, c, wide) {
    var el = $(sel);
    if (!c) { el.style.backgroundImage = ''; el.textContent = 'none'; return; }
    var t = document.createElement('canvas'), k = Math.min(1, 200 / Math.max(c.width, c.height)); t.width = Math.max(1, c.width * k); t.height = Math.max(1, c.height * k);
    t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
    el.textContent = ''; el.style.backgroundImage = 'url(' + t.toDataURL() + ')';
  }
  function pickFile(input, cb) {
    input.addEventListener('change', function () {
      var f = input.files && input.files[0]; if (!f) return;
      if (!/^image\//.test(f.type)) { toast('Please choose an image file.'); return; }
      blobToCanvas(f).then(cb).catch(function () { toast('Could not open that image.'); }).then(function () { input.value = ''; });
    });
  }
  $('#logoUp').addEventListener('click', function () { $('#logoFile').click(); });
  pickFile($('#logoFile'), function (c) { A.logo = c; A.logoUser = true; st.showLogo = true; setThumb('#logoThumb', c); var d = dominant(c); if (d.length && !page) { brandPal = makeBrandPal(d[0]); renderPals(); } syncUI(); changed(); });
  $('#logoFav').addEventListener('click', function () { if (A.fav) { A.logo = A.fav; A.logoUser = false; setThumb('#logoThumb', A.fav); changed(true); } });
  $('#logoDel').addEventListener('click', function () { A.logo = null; A.logoUser = true; setThumb('#logoThumb', null); changed(true); });
  $('#bgUp').addEventListener('click', function () { $('#bgFile').click(); });
  pickFile($('#bgFile'), function (c) { A.bg = c; A.bgUser = true; setThumb('#bgThumb', c, true); if (['photo', 'split', 'glass', 'browser'].indexOf(st.template) < 0) applyTemplate('photo', true); syncUI(); changed(); });
  $('#bgDel').addEventListener('click', function () { A.bg = null; A.shot = null; A.bgUser = true; setThumb('#bgThumb', null); changed(true); });
  $('#shotBtn').addEventListener('click', function () { if (page) { A.bgUser = false; grabShot(page.url, false); } });
  $('#ogImgBtn').addEventListener('click', function () { if (A.ogimg) { A.bg = A.ogimg; A.bgUser = true; setThumb('#bgThumb', A.ogimg, true); if (['photo', 'split', 'glass'].indexOf(st.template) < 0) applyTemplate('photo', true); syncUI(); changed(); } });

  /* brand kit */
  $('#kitSave').addEventListener('click', function () {
    var kit = { colors: st.colors, palKey: st.palKey, fontPair: st.fontPair, template: st.template, brand: st.brand, domain: st.domain, logoRound: st.logoRound, brandPal: brandPal, tw: st.meta.tw, site: st.meta.site };
    if (A.logo) { var c = document.createElement('canvas'), k = Math.min(1, 512 / Math.max(A.logo.width, A.logo.height)); c.width = A.logo.width * k; c.height = A.logo.height * k; c.getContext('2d').drawImage(A.logo, 0, 0, c.width, c.height); kit.logo = c.toDataURL('image/png'); }
    lsSet(LSK.kit, kit); toast(lsGet(LSK.kit) ? 'Brand kit saved in this browser.' : 'Could not save (browser storage is full or blocked).');
  });
  function loadKit(quiet, logoOnly) {
    var kit = lsGet(LSK.kit); if (!kit) { if (!quiet) toast('No brand kit saved yet.'); return Promise.resolve(false); }
    if (!logoOnly) ['colors', 'palKey', 'fontPair', 'template', 'brand', 'domain', 'logoRound'].forEach(function (k) { if (kit[k] != null) st[k] = kit[k]; });
    if (!logoOnly) { if (kit.tw) st.meta.tw = kit.tw; if (kit.site) st.meta.site = kit.site; }
    if (kit.brandPal && (!logoOnly || !brandPal)) brandPal = kit.brandPal;
    var p = Promise.resolve();
    if (kit.logo) p = fetch(kit.logo).then(function (r) { return r.blob(); }).then(blobToCanvas).then(function (c) { A.logo = c; A.logoUser = true; setThumb('#logoThumb', c); }).catch(function () { /* ignore */ });
    return p.then(function () { syncUI(); changed(); if (!quiet) toast('Brand kit loaded.'); return true; });
  }
  $('#kitLoad').addEventListener('click', function () { loadKit(false); });
  $('#kitClear').addEventListener('click', function () { lsSet(LSK.kit, null); toast('Brand kit removed from this browser.'); });

  /* =========================================================== variations */
  var varList = [];
  function makeVariations() {
    var heads = (st.ideas && st.ideas.length ? st.ideas.map(function (x) { return x.text; }) : [st.title]);
    var r = rng((Math.random() * 1e9) | 0);
    var order = TPL_ORDER.filter(function (k) { return k !== st.template; }).sort(function () { return r() - 0.5; });
    if (A.shot || A.bg) order = ['browser', 'photo', 'split'].filter(function (k) { return k !== st.template; }).concat(order.filter(function (k) { return ['browser', 'photo', 'split'].indexOf(k) < 0; }));
    order = order.slice(0, 8);
    var palKeys = Object.keys(PALS);
    varList = order.map(function (k, i) {
      var s2 = JSON.parse(JSON.stringify(st)), T = TPL[k];
      s2.template = k; s2.seed = (r() * 1e9) | 0; s2.bgStyle = 'auto'; if (!T.fixed) s2.align = T.align;
      s2.title = heads[i % heads.length];
      var bn = isBn(s2.title) || st.lang === 'bn';
      s2.fontPair = bn ? (BN_FOR[T.fonts] || 'bangla') : T.fonts;
      var wantDark = isDark(PALS[T.pal][0]);
      if (brandPal && i % 3 !== 2) { s2.colors = (wantDark ? brandPal.dark : brandPal.light).slice(); s2.palKey = wantDark ? 'brandDark' : 'brandLight'; }
      else if (i % 3 === 2) { var pk = palKeys[(r() * palKeys.length) | 0]; s2.colors = PALS[pk].slice(); s2.palKey = pk; }
      else { s2.colors = PALS[T.pal].slice(); s2.palKey = T.pal; }
      return s2;
    });
    drawVariations();
  }
  function drawVariations() {
    var box = $('#vars');
    box.innerHTML = varList.map(function (v, i) { return '<button type="button" class="var" data-i="' + i + '"><canvas width="480" height="252"></canvas><span>' + esc(TPL[v.template].name) + ' · ' + esc(strip(v.title)) + '</span></button>'; }).join('');
    var fontsNeeded = {}; varList.forEach(function (v) { fontsNeeded[v.fontPair] = 1; });
    Promise.all(Object.keys(fontsNeeded).map(function (f) { return ensureFonts(f, st.title + st.sub); })).then(function () {
      $$('.var', box).forEach(function (b, i) { var c = b.querySelector('canvas'), x = c.getContext('2d'); x.setTransform(0.4, 0, 0, 0.4, 0, 0); renderTo(x, 1200, 630, varList[i], A); });
    });
  }
  var makeVariationsSoft = debounce(function () { if (varList.length) drawVariations(); }, 300);
  $('#vars').addEventListener('click', function (e) {
    var b = e.target.closest('.var'); if (!b) return; var v = varList[+b.dataset.i];
    ['template', 'seed', 'bgStyle', 'align', 'title', 'fontPair', 'colors', 'palKey'].forEach(function (k) { st[k] = JSON.parse(JSON.stringify(v[k])); });
    syncUI(); changed(); $('#editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('#varBtn').addEventListener('click', makeVariations);

  /* =========================================================== design checks */
  function checkLi(kind, title, detail) { return '<li class="' + kind + '">' + '<div>' + title + (detail ? '<small>' + detail + '</small>' : '') + '</div></li>'; }
  function designChecks() {
    if (!lastL) return;
    var out = [], L = lastL, z = SIZES[st.size], ctx = canvas.getContext('2d');
    // contrast measured on the real pixels behind the headline
    if (L.titleBox && L.titleBox.w > 0) {
      var tb = L.titleBox, x = clamp(tb.x | 0, 0, z.w - 1), y = clamp(tb.y | 0, 0, z.h - 1), w = clamp(tb.w | 0, 1, z.w - x), h = clamp(tb.h | 0, 1, z.h - y);
      try {
        var d = ctx.getImageData(x, y, w, h).data, step = Math.max(4, Math.floor(d.length / 4 / 4000)) * 4, ls = [];
        for (var i = 0; i < d.length; i += step) ls.push(lumRgb(d[i], d[i + 1], d[i + 2]));
        var tl = lum(toHex(L.titleColor) || st.colors[3]);
        // the background is the set of pixels least like the text colour
        ls.sort(function (a, b) { return Math.abs(b - tl) - Math.abs(a - tl); });
        var bgPart = ls.slice(0, Math.max(1, Math.floor(ls.length * 0.6)));
        var worstC = Infinity; bgPart.forEach(function (l) { worstC = Math.min(worstC, contrastL(l, tl)); });
        var avg = bgPart.reduce(function (a, b) { return a + b; }, 0) / bgPart.length, cAvg = contrastL(avg, tl);
        var cr = Math.min(cAvg, worstC * 1.4);
        out.push(cr >= 4.5 ? checkLi('ok', 'Headline contrast is strong (' + cr.toFixed(1) + ':1)') : cr >= 3 ? checkLi('warn', 'Headline contrast is so-so (' + cr.toFixed(1) + ':1)', 'Aim for 4.5:1. Try "Auto-fix text contrast" in Design.') : checkLi('bad', 'Headline is hard to read (' + cr.toFixed(1) + ':1)', 'Darken the background or press "Auto-fix text contrast".'));
      } catch (e) { /* tainted canvas */ }
      var phone = L.titlePx * (500 / z.w);
      out.push(phone >= 17 ? checkLi('ok', 'Readable on phones', 'Headline is ~' + Math.round(phone) + 'px tall in a phone feed.') : phone >= 13 ? checkLi('warn', 'Headline gets small on phones (~' + Math.round(phone) + 'px)', 'Shorten the headline so it can be bigger.') : checkLi('bad', 'Headline too small on phones (~' + Math.round(phone) + 'px)', 'Use fewer words — aim for under 8 words.'));
      var edge = Math.min(tb.x, z.w - tb.x - tb.w) / z.w;
      if (edge < 0.035) out.push(checkLi('warn', 'Text is very close to the edge', 'Some apps crop a few pixels — keep text inside the safe area (turn on Crop guides).'));
      if (z.w > z.h && (tb.x < (z.w - z.h) / 2 || tb.x + tb.w > (z.w + z.h) / 2)) out.push(checkLi('info', 'Square thumbnails will cut the sides', 'Small WhatsApp/iMessage thumbnails show only the centre. Fine for the big card.'));
    }
    var words = strip(st.title).split(/\s+/).filter(Boolean).length, chars = strip(st.title).length;
    out.push(chars <= 60 && words <= 10 ? checkLi('ok', 'Headline length is good (' + words + ' words)') : chars <= 90 ? checkLi('warn', 'Headline is long (' + words + ' words)', 'Images with 4–9 words get read; the rest goes into og:title.') : checkLi('bad', 'Headline is too long (' + chars + ' characters)', 'Move details into the sub-line or og:description.'));
    var brandOn = (st.showLogo && A.logo) || (st.showBrand && st.brand) || (st.showDomain && st.domain);
    out.push(brandOn ? checkLi('ok', 'Your brand is visible') : checkLi('warn', 'No logo, name or domain on the image', 'People trust links they recognise. Add at least the domain.'));
    if (st.template === 'browser' && !(A.shot || A.bg)) out.push(checkLi('info', 'Website template is showing a placeholder', 'Add your link and press "📸 Screenshot my site" in Images.'));
    if (!st.meta.img || !/^https:\/\//.test(st.meta.img)) out.push(checkLi('warn', 'Set the full https:// address of the image', 'Social apps need an absolute URL in og:image (see Meta tags below).'));
    $('#dChecks').innerHTML = out.join('');
  }

  /* =========================================================== previews */
  var pvSrc = 'new', pvUrl = '';
  var updatePreviews = debounce(function () {
    var c = document.createElement('canvas'); c.width = 1200; c.height = 630; renderTo(c.getContext('2d'), 1200, 630, st, A);
    pvUrl = c.toDataURL('image/jpeg', 0.88); drawPreviews();
  }, 250);
  function drawPreviews() {
    var live = pvSrc === 'live' && page, m = live ? page.meta : null;
    var title = live ? (m['og:title'] || m['twitter:title'] || page.title || '') : (st.meta.title || strip(st.title));
    var desc = live ? (m['og:description'] || m['twitter:description'] || m['description'] || '') : (st.meta.desc || strip(st.sub));
    var url = live ? page.url : (st.meta.url || ('https://' + (st.domain || 'example.com')));
    var host = hostOf(url) || st.domain || 'example.com', site = live ? (m['og:site_name'] || host) : (st.meta.site || st.brand || host);
    var img = live ? (page.ogPreview || '') : pvUrl;
    var color = live ? (toHex(page.themeColor || '') || '#1f4bd8') : st.colors[2];
    var fav = A.fav ? A.fav.toDataURL('image/png') : '';
    function I(cls) { return img ? '<img class="' + (cls || '') + '" src="' + img + '" alt="">' : '<div class="pv-none ' + (cls || '') + '">No og:image — no picture is shown</div>'; }
    var T = esc(title || 'Untitled'), D = esc(desc), H = esc(host), U = esc(url), Sn = esc(site);
    var html = [
      '<div class="pv"><h4>Facebook</h4><div class="fb">' + I() + '<div class="t"><div class="d1">' + H + '</div><div class="d2 cl c2">' + T + '</div><div class="d3 cl c1">' + D + '</div></div></div></div>',
      '<div class="pv"><h4>X (Twitter)</h4><div class="xc">' + I() + '<div class="lab">' + T + '</div></div><div class="xc-from">From ' + H + '</div></div>',
      '<div class="pv"><h4>LinkedIn</h4><div class="li">' + I() + '<div class="t"><div class="d2 cl c2">' + T + '</div><div class="d1">' + H + '</div></div></div></div>',
      '<div class="pv"><h4>WhatsApp</h4><div class="wa-bg"><div class="wa"><div class="in">' + I() + '<div class="t"><div class="d2 cl c2">' + T + '</div><div class="d3 cl c2">' + D + '</div><div class="d1">' + H + '</div></div></div><div class="u">' + U + '</div><div class="tm">10:42 ✓✓</div></div></div></div>',
      '<div class="pv"><h4>Discord</h4><div class="dc" style="border-left-color:' + esc(color) + '"><div class="d1">' + Sn + '</div><div class="d2">' + T + '</div><div class="d3 cl c3">' + D + '</div>' + I() + '</div></div>',
      '<div class="pv"><h4>Slack</h4><div class="sl"><div class="d1">' + (fav ? '<img src="' + fav + '" alt="">' : '') + Sn + '</div><div class="d2">' + T + '</div><div class="d3 cl c2">' + D + '</div>' + I('big') + '</div></div>',
      '<div class="pv"><h4>Telegram</h4><div class="tg-bg"><div class="tg"><div class="u">' + U + '</div><div class="q"><div class="d1">' + Sn + '</div><div class="d2">' + T + '</div><div class="d3 cl c3">' + D + '</div>' + I() + '</div></div></div></div>',
      '<div class="pv"><h4>iMessage</h4><div class="im">' + I() + '<div class="t"><div class="d2 cl c2">' + T + '</div><div class="d1">' + H + '</div></div></div></div>',
      '<div class="pv"><h4>Google search</h4><div class="gg"><div class="top"><div class="fav">' + (fav ? '<img src="' + fav + '" alt="">' : '') + '</div><div><div class="nm">' + Sn + '</div><div class="ul">' + U + '</div></div></div><div class="d2 cl c1">' + esc(live ? (page.title || title) : title) + '</div><div class="d3 cl c2">' + esc(live ? (m['description'] || desc) : desc) + '</div></div></div>'
    ];
    $('#pvs').innerHTML = html.join('');
  }
  $('#pvSrc').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b || b.disabled) return; pvSrc = b.dataset.v; $$('#pvSrc button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); drawPreviews(); });
  $('#pvMode').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; $$('#pvMode button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); $('#pvWrap').classList.toggle('dark', b.dataset.v === 'dark'); });

  /* =========================================================== audit of the live page */
  function renderAudit() {
    if (!page) { $('#audit').hidden = true; $('#auditEmpty').hidden = false; return; }
    $('#audit').hidden = false; $('#auditEmpty').hidden = true; $('#auditCard').open = true;
    var m = page.meta, items = [], score = 0, max = 0;
    function add(w, kind, t, d) { max += w; score += kind === 'ok' ? w : kind === 'warn' ? w * 0.5 : kind === 'info' ? w : 0; items.push(checkLi(kind, t, d)); }
    function code(s) { return '<code>' + esc(s) + '</code>'; }
    var ogt = m['og:title'] || '', ogd = m['og:description'] || '';
    add(12, ogt ? (ogt.length <= 90 ? 'ok' : 'warn') : 'bad', ogt ? 'og:title found (' + ogt.length + ' chars)' : 'og:title is missing', ogt ? code(shorten(ogt, 90)) : 'Apps will guess a title from the page. Add it (code below).');
    add(10, ogd ? (ogd.length >= 50 && ogd.length <= 200 ? 'ok' : 'warn') : 'bad', ogd ? 'og:description found (' + ogd.length + ' chars)' : 'og:description is missing', ogd ? (ogd.length < 50 ? 'Quite short — 110–155 characters works best.' : ogd.length > 200 ? 'Long — apps cut it off after ~155 characters.' : code(shorten(ogd, 120))) : 'Add 110–155 characters that make people want to click.');
    var oi = page.ogImage;
    if (!oi) add(22, 'bad', 'og:image is missing', 'Your link shows no picture — that is the biggest problem. Download the image above and add it.');
    else if (page.ogInfo && !page.ogInfo.ok) add(22, 'bad', 'og:image does not load', code(shorten(oi, 100)) + ' The address is broken or blocked.');
    else if (page.ogInfo) {
      var w = page.ogInfo.w, h = page.ogInfo.h, r = w / h, kb = page.ogInfo.bytes;
      var big = w >= 1200 && h >= 600, okR = Math.abs(r - 1.91) < 0.12;
      add(14, big ? 'ok' : w >= 600 ? 'warn' : 'bad', 'og:image is ' + w + '×' + h + (big ? '' : ' (small)'), big ? 'Sharp on every platform.' : 'Use 1200×630 so it is not blurry or shown as a tiny thumbnail.');
      add(6, okR ? 'ok' : 'warn', okR ? 'Image shape is right (1.91:1)' : 'Image shape is ' + r.toFixed(2) + ':1', okR ? '' : 'Apps will crop it. 1200×630 avoids that.');
      add(6, kb <= 300 * 1024 ? 'ok' : kb <= 5 * 1048576 ? 'warn' : 'bad', 'Image file is ' + fmtBytes(kb), kb <= 300 * 1024 ? 'Loads fast and works in WhatsApp.' : 'Under 300 KB is best — WhatsApp can skip large images.');
      if (!/^https:/i.test(oi)) add(4, 'warn', 'og:image uses http://', 'Use an https:// address.');
    }
    add(4, m['og:image:width'] && m['og:image:height'] ? 'ok' : 'warn', m['og:image:width'] ? 'og:image:width / height set' : 'og:image:width / height missing', 'Helps Facebook show the image on the very first share.');
    add(3, m['og:image:alt'] ? 'ok' : 'warn', m['og:image:alt'] ? 'Image alt text set' : 'og:image:alt missing', 'Describes the image for screen readers.');
    add(6, m['og:url'] ? 'ok' : 'warn', m['og:url'] ? 'og:url set' : 'og:url missing', m['og:url'] ? code(m['og:url']) : 'Tells apps the main address of this page (shares get counted together).');
    add(3, m['og:type'] ? 'ok' : 'warn', m['og:type'] ? 'og:type is "' + esc(m['og:type']) + '"' : 'og:type missing', m['og:type'] ? '' : 'Use "website" or "article".');
    add(3, m['og:site_name'] ? 'ok' : 'warn', m['og:site_name'] ? 'og:site_name is "' + esc(m['og:site_name']) + '"' : 'og:site_name missing', '');
    var tc = m['twitter:card'];
    add(7, tc === 'summary_large_image' ? 'ok' : tc ? 'warn' : 'bad', tc ? 'twitter:card is "' + esc(tc) + '"' : 'twitter:card is missing', tc === 'summary_large_image' ? 'X shows the big image.' : 'Use summary_large_image so X shows a big picture instead of a tiny one.');
    var t = page.title || '';
    add(6, t ? (t.length >= 20 && t.length <= 65 ? 'ok' : 'warn') : 'bad', t ? '<title> is ' + t.length + ' characters' : '<title> is missing', t ? (t.length > 65 ? 'Google cuts titles after ~60 characters.' : t.length < 20 ? 'Short — add a keyword.' : code(shorten(t, 80))) : '');
    var md = m['description'] || '';
    add(6, md ? (md.length >= 70 && md.length <= 165 ? 'ok' : 'warn') : 'bad', md ? 'Meta description: ' + md.length + ' characters' : 'Meta description is missing', md ? (md.length > 165 ? 'Google cuts it around 155–160 characters.' : md.length < 70 ? 'Short — 120–155 characters works best.' : '') : 'Google will pick random text from the page.');
    add(4, page.canonical ? 'ok' : 'warn', page.canonical ? 'Canonical link set' : 'Canonical link missing', page.canonical ? code(page.canonical) : 'Prevents duplicate pages in Google.');
    add(3, page.icons.length ? 'ok' : 'warn', page.icons.length ? 'Site icon found' : 'No favicon found', page.icons.some(function (i) { return /apple/i.test(i.rel); }) ? 'Apple touch icon too.' : 'Add a 180×180 apple-touch-icon for iMessage and bookmarks.');
    add(2, page.themeColor ? 'ok' : 'info', page.themeColor ? 'theme-color is ' + esc(page.themeColor) : 'No theme-color', 'Discord uses it for the side line of your link.');
    add(2, page.lang ? 'ok' : 'warn', page.lang ? 'Page language: ' + esc(page.lang) : '<html lang> missing', '');
    add(4, page.https ? 'ok' : 'bad', page.https ? 'Served over HTTPS' : 'Page is not HTTPS', '');
    if (/noindex/i.test(m['robots'] || '')) add(5, 'bad', 'This page has robots "noindex"', 'Google will not show it in search.');
    if (page.status >= 400) add(10, 'bad', 'The page answered HTTP ' + page.status, 'Social apps cannot read a page that returns an error.');
    var pct = Math.round(score / max * 100);
    $('#ring').style.setProperty('--v', pct); $('#ring').style.setProperty('--c', pct >= 80 ? 'var(--ok)' : pct >= 55 ? 'var(--warn)' : 'var(--bad)');
    $('#ringN').textContent = pct;
    $('#auditTitle').textContent = pct >= 80 ? 'Great — only small fixes left' : pct >= 55 ? 'Good start, a few things to fix' : 'Your link preview needs work';
    $('#auditUrl').textContent = page.url;
    $('#aChecks').innerHTML = items.join('');
  }

  /* =========================================================== meta tag code */
  var codeKind = 'html';
  function renderCode() {
    var M = st.meta, z = SIZES.og, a = function (s) { return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); };
    var title = M.title || strip(st.title), desc = M.desc || strip(st.sub), url = M.url || '', img = M.img || '', site = M.site || st.brand, alt = M.alt || strip(st.title);
    var tw = (M.tw || '').trim(); if (tw && tw[0] !== '@') tw = '@' + tw;
    var mime = st.fmt === 'jpeg' ? 'image/jpeg' : st.fmt === 'webp' ? 'image/webp' : 'image/png';
    var out = '';
    if (codeKind === 'html') {
      out = '<!-- Primary -->\n<title>' + a(title) + '</title>\n<meta name="description" content="' + a(desc) + '">\n' + (url ? '<link rel="canonical" href="' + a(url) + '">\n' : '') +
        '\n<!-- Open Graph (Facebook, LinkedIn, WhatsApp, Discord, Slack…) -->\n<meta property="og:type" content="' + a(M.type) + '">\n' + (url ? '<meta property="og:url" content="' + a(url) + '">\n' : '') +
        (site ? '<meta property="og:site_name" content="' + a(site) + '">\n' : '') + '<meta property="og:title" content="' + a(title) + '">\n<meta property="og:description" content="' + a(desc) + '">\n' +
        '<meta property="og:image" content="' + a(img) + '">\n<meta property="og:image:type" content="' + mime + '">\n<meta property="og:image:width" content="' + z.w + '">\n<meta property="og:image:height" content="' + z.h + '">\n<meta property="og:image:alt" content="' + a(alt) + '">\n<meta property="og:locale" content="' + a(M.locale) + '">\n' +
        '\n<!-- X (Twitter) -->\n<meta name="twitter:card" content="summary_large_image">\n' + (tw ? '<meta name="twitter:site" content="' + a(tw) + '">\n' : '') + '<meta name="twitter:title" content="' + a(title) + '">\n<meta name="twitter:description" content="' + a(desc) + '">\n<meta name="twitter:image" content="' + a(img) + '">\n<meta name="twitter:image:alt" content="' + a(alt) + '">\n' +
        '\n<!-- Colour used by Discord and mobile browsers -->\n<meta name="theme-color" content="' + st.colors[2] + '">';
    } else if (codeKind === 'next') {
      var J = function (v) { return JSON.stringify(v); };
      var origin = ''; try { origin = new URL(url || img).origin; } catch (e) { /* none */ }
      out = '// app/…/page.tsx  (Next.js App Router)\nimport type { Metadata } from "next";\n\nexport const metadata: Metadata = {\n' + (origin ? '  metadataBase: new URL(' + J(origin) + '),\n' : '') +
        '  title: ' + J(title) + ',\n  description: ' + J(desc) + ',\n' + (url ? '  alternates: { canonical: ' + J(url) + ' },\n' : '') +
        '  openGraph: {\n    type: ' + J(M.type === 'article' ? 'article' : 'website') + ',\n' + (url ? '    url: ' + J(url) + ',\n' : '') + (site ? '    siteName: ' + J(site) + ',\n' : '') + '    title: ' + J(title) + ',\n    description: ' + J(desc) + ',\n    locale: ' + J(M.locale) + ',\n' +
        '    images: [{ url: ' + J(img) + ', width: ' + z.w + ', height: ' + z.h + ', alt: ' + J(alt) + ' }],\n  },\n  twitter: {\n    card: "summary_large_image",\n' + (tw ? '    site: ' + J(tw) + ',\n' : '') + '    title: ' + J(title) + ',\n    description: ' + J(desc) + ',\n    images: [' + J(img) + '],\n  },\n};';
    } else if (codeKind === 'nuxt') {
      var Jn = function (v) { return JSON.stringify(v); };
      out = '<script setup>\nuseSeoMeta({\n  title: ' + Jn(title) + ',\n  description: ' + Jn(desc) + ',\n  ogType: ' + Jn(M.type) + ',\n' + (url ? '  ogUrl: ' + Jn(url) + ',\n' : '') + (site ? '  ogSiteName: ' + Jn(site) + ',\n' : '') +
        '  ogTitle: ' + Jn(title) + ',\n  ogDescription: ' + Jn(desc) + ',\n  ogImage: ' + Jn(img) + ',\n  ogImageWidth: ' + z.w + ',\n  ogImageHeight: ' + z.h + ',\n  ogImageAlt: ' + Jn(alt) + ',\n  ogLocale: ' + Jn(M.locale) + ',\n' +
        '  twitterCard: "summary_large_image",\n' + (tw ? '  twitterSite: ' + Jn(tw) + ',\n' : '') + '  twitterTitle: ' + Jn(title) + ',\n  twitterDescription: ' + Jn(desc) + ',\n  twitterImage: ' + Jn(img) + ',\n})\n</' + 'script>';
    } else {
      out = 'import { Helmet } from "react-helmet-async";\n\n<Helmet>\n  <title>' + a(title) + '</title>\n  <meta name="description" content="' + a(desc) + '" />\n' + (url ? '  <link rel="canonical" href="' + a(url) + '" />\n  <meta property="og:url" content="' + a(url) + '" />\n' : '') +
        '  <meta property="og:type" content="' + a(M.type) + '" />\n  <meta property="og:title" content="' + a(title) + '" />\n  <meta property="og:description" content="' + a(desc) + '" />\n  <meta property="og:image" content="' + a(img) + '" />\n  <meta property="og:image:width" content="' + z.w + '" />\n  <meta property="og:image:height" content="' + z.h + '" />\n  <meta property="og:image:alt" content="' + a(alt) + '" />\n' +
        '  <meta name="twitter:card" content="summary_large_image" />\n' + (tw ? '  <meta name="twitter:site" content="' + a(tw) + '" />\n' : '') + '  <meta name="twitter:image" content="' + a(img) + '" />\n</Helmet>\n\n// Note: social apps do not run JavaScript. Use server rendering or pre-rendering so these tags are in the HTML.';
    }
    $('#code').textContent = out;
  }
  $('#codeSeg').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; codeKind = b.dataset.v; $$('#codeSeg button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); renderCode(); });
  $('#copyCode').addEventListener('click', function () { copyText($('#code').textContent).then(function () { toast('Code copied.'); }); });
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).catch(fallback);
    return fallback();
    function fallback() { var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) { /* ignore */ } ta.remove(); return Promise.resolve(); }
  }

  /* =========================================================== export */
  function renderCanvas(sizeKey, scale, state) {
    var z = SIZES[sizeKey] || SIZES.og, c = document.createElement('canvas');
    c.width = z.w * scale; c.height = z.h * scale;
    var x = c.getContext('2d'); x.setTransform(scale, 0, 0, scale, 0, 0);
    renderTo(x, z.w, z.h, state || st, A);
    return c;
  }
  function toBlob(c, fmt, q) {
    return new Promise(function (res) { c.toBlob(function (b) { res(b); }, 'image/' + fmt, fmt === 'png' ? undefined : q); });
  }
  function fileName(ext, extra) {
    var base = ($('#eName').value || '').trim() || slugify(st.title);
    return base.replace(/\.(png|jpe?g|webp)$/i, '') + (extra ? '-' + extra : '') + '.' + ext;
  }
  function extOf(blob, fmt) { var t = (blob && blob.type) || ''; return /png/.test(t) ? 'png' : /webp/.test(t) ? 'webp' : /jpe?g/.test(t) ? 'jpg' : (fmt === 'jpeg' ? 'jpg' : fmt); }
  function save(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  function download(btn) {
    busy(btn, true);
    var c = renderCanvas(st.size, +st.xScale || 1);
    return toBlob(c, st.fmt, st.q).then(function (b) {
      if (!b) throw new Error('Your browser could not create the image.');
      var ext = extOf(b, st.fmt); if (st.fmt === 'webp' && ext !== 'webp') toast('Your browser cannot make WEBP — saved as PNG.');
      save(b, fileName(ext)); toast('Saved ' + fmtBytes(b.size) + '.');
    }).catch(function (e) { toast(e.message); }).then(function () { busy(btn, false); });
  }
  $('#dlBtn').addEventListener('click', function () { download(this); });
  $('#quickDl').addEventListener('click', function () {
    download(this);
  });
  $('#copyBtn').addEventListener('click', function () {
    var b = this;
    if (!window.ClipboardItem || !navigator.clipboard || !navigator.clipboard.write) { toast('Your browser cannot copy images. Use Download.'); return; }
    busy(b, true);
    var c = renderCanvas(st.size, +st.xScale || 1);
    navigator.clipboard.write([new ClipboardItem({ 'image/png': toBlob(c, 'png') })]).then(function () { toast('Image copied — paste it anywhere.'); }, function () { toast('Copy was blocked by the browser. Use Download.'); }).then(function () { busy(b, false); });
  });
  function needZip() { if (window.JSZip) return true; toast('ZIP helper is still loading — try again in a second.'); return false; }
  $('#zipBtn').addEventListener('click', function () {
    if (!needZip()) return; var b = this; busy(b, true);
    var zip = new window.JSZip(), keys = Object.keys(SIZES), fonts = {};
    Promise.resolve().then(function () {
      return keys.reduce(function (p, k) {
        return p.then(function () { return toBlob(renderCanvas(k, +st.xScale || 1), st.fmt, st.q).then(function (bl) { zip.file(fileName(extOf(bl, st.fmt), SIZES[k].w + 'x' + SIZES[k].h), bl); }); });
      }, Promise.resolve());
    }).then(function () { zip.file('meta-tags.html', $('#code').textContent); return zip.generateAsync({ type: 'blob' }); })
      .then(function (z) { save(z, slugify(st.title) + '-all-sizes.zip'); toast('ZIP with ' + keys.length + ' sizes saved.'); })
      .catch(function (e) { toast('ZIP failed: ' + e.message); }).then(function () { busy(b, false); void fonts; });
  });
  $('#batchBtn').addEventListener('click', function () {
    var lines = $('#batchIn').value.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    if (!lines.length) { toast('Write one headline per line first.'); $('#batchIn').focus(); return; }
    if (lines.length > 100) { toast('Up to 100 lines at a time.'); return; }
    if (!needZip()) return; var b = this; busy(b, true);
    var zip = new window.JSZip(), names = {};
    ensureFonts(st.fontPair, lines.join(' ')).then(function () {
      return lines.reduce(function (p, ln) {
        return p.then(function () {
          var parts = ln.split('|').map(function (x) { return x.trim(); }), s2 = JSON.parse(JSON.stringify(st));
          s2.title = parts[0]; if (parts[1] != null) s2.sub = parts[1]; if (parts[2] != null) s2.badge = parts[2];
          return toBlob(renderCanvas(st.size, +st.xScale || 1, s2), st.fmt, st.q).then(function (bl) {
            var n = slugify(parts[0]); if (names[n]) n += '-' + (++names[n]); else names[n] = 1;
            zip.file(n + '.' + extOf(bl, st.fmt), bl);
          });
        });
      }, Promise.resolve());
    }).then(function () { return zip.generateAsync({ type: 'blob' }); })
      .then(function (z) { save(z, 'og-images-batch.zip'); toast(lines.length + ' images saved in a ZIP.'); })
      .catch(function (e) { toast('Batch failed: ' + e.message); }).then(function () { busy(b, false); });
  });
  var measureFile = debounce(function () {
    if (activeTab !== 'export' && $('#dChecks')) { /* still measure for the checks list */ }
    var c = renderCanvas(st.size, +st.xScale || 1);
    toBlob(c, st.fmt, st.q).then(function (b) {
      if (!b) return;
      $('#eBytes').textContent = fmtBytes(b.size);
      var n = $('#eBytesNote');
      if (b.size <= 300 * 1024) { n.textContent = '✓ great for every app'; n.style.color = 'var(--ok)'; }
      else if (b.size <= 5 * 1048576) { n.textContent = st.fmt === 'png' ? '— over 300 KB. Try JPG/WEBP at ~85% for WhatsApp.' : '— over 300 KB. Lower the quality a little for WhatsApp.'; n.style.color = 'var(--warn)'; }
      else { n.textContent = '— too big for X (5 MB). Use JPG.'; n.style.color = 'var(--bad)'; }
      var li = document.createElement('div');
      li.innerHTML = b.size <= 300 * 1024 ? checkLi('ok', 'File size ' + fmtBytes(b.size) + ' (' + st.fmt.toUpperCase() + ')') : b.size <= 5 * 1048576 ? checkLi('warn', 'File size ' + fmtBytes(b.size) + ' (' + st.fmt.toUpperCase() + ')', 'Under 300 KB loads faster and always shows in WhatsApp. Switch to JPG or WEBP in Export.') : checkLi('bad', 'File is ' + fmtBytes(b.size), 'Too large for X. Export as JPG.');
      var old = $('#dChecks .fsize'); if (old) old.remove();
      var node = li.firstChild; node.classList.add('fsize'); $('#dChecks').appendChild(node);
    });
  }, 700);

  /* =========================================================== boot */
  fillSelects(); renderTplButtons(); syncUI();
  var params = new URLSearchParams(location.search);
  if (params.get('url')) $('#inUrl').value = params.get('url');
  if (params.get('topic')) $('#inTopic').value = params.get('topic');
  ensureFonts(st.fontPair, st.title + st.sub).then(function () {
    return lsGet(LSK.kit) ? loadKit(true, !!saved) : null;
  }).then(function () { renderStage(); makeVariations(); drawPreviews(); updatePreviews(); renderCode(); });
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () { requestRender(); makeVariationsSoft(); });
  if (params.get('url') || params.get('topic')) setTimeout(generate, 300);
})();
