/* Work With Tools – Table Extractor engine.
 * Pure JavaScript, no DOM. Runs in the browser and in Node (for tests).
 * Everything works in one coordinate space per page: pixels, origin top-left, y down.
 *
 *  words    : [{x0,y0,x1,y1,t,conf}]    text pieces (from the PDF text layer or from OCR)
 *  segments : {h:[{y,x0,x1}], v:[{x,y0,y1}]}  ruling lines (from PDF drawing ops or image analysis)
 *
 *  analyzePage() turns words + segments into tables:
 *   - "lattice" tables: built from ruling lines (keeps merged cells)
 *   - "stream" tables : built from text alignment (borderless tables)
 */
(function (root) {
  'use strict';
  var E = {};

  /* ======================= small helpers ======================= */
  function median(a) {
    if (!a.length) return 0;
    var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  function pct(a, p) {
    if (!a.length) return 0;
    var s = a.slice().sort(function (x, y) { return x - y; });
    return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
  }
  function overlap(a0, a1, b0, b1) { return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  E.median = median;

  /* ======================= image processing ======================= */

  /** RGBA → gray (luma). Transparent pixels count as white. */
  E.toGray = function (rgba, w, h) {
    var g = new Uint8Array(w * h);
    for (var i = 0, j = 0; i < g.length; i++, j += 4) {
      var a = rgba[j + 3] / 255;
      var l = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
      g[i] = a * l + (1 - a) * 255;
    }
    return g;
  };

  /** Sauvola binarisation (local threshold) using a down-sampled statistics grid, so memory stays small
   *  even for 16-megapixel photos. Returns Uint8Array, 1 = ink. Handles shadows and uneven light. */
  E.binarize = function (gray, w, h, opts) {
    opts = opts || {};
    var win = opts.win || clamp(Math.round(Math.min(w, h) / 30), 15, 81);
    var k = opts.k == null ? 0.22 : opts.k;
    var ds = Math.max(1, Math.round(win / 6));
    var sw = Math.ceil(w / ds), sh = Math.ceil(h / ds);
    var small = new Float64Array(sw * sh), small2 = new Float64Array(sw * sh), cnt = new Float64Array(sw * sh);
    for (var y = 0; y < h; y++) {
      var sy = (y / ds) | 0, row = y * w;
      for (var x = 0; x < w; x++) {
        var si = sy * sw + ((x / ds) | 0), v = gray[row + x];
        small[si] += v; small2[si] += v * v; cnt[si]++;
      }
    }
    // integral images over the small grid
    var W1 = sw + 1, I = new Float64Array(W1 * (sh + 1)), I2 = new Float64Array(W1 * (sh + 1)), IC = new Float64Array(W1 * (sh + 1));
    for (var yy = 0; yy < sh; yy++) {
      var a = 0, b = 0, c = 0;
      for (var xx = 0; xx < sw; xx++) {
        var q = yy * sw + xx;
        a += small[q]; b += small2[q]; c += cnt[q];
        var o = (yy + 1) * W1 + xx + 1;
        I[o] = I[o - W1] + a; I2[o] = I2[o - W1] + b; IC[o] = IC[o - W1] + c;
      }
    }
    var r = Math.max(1, Math.round(win / ds / 2));
    var T = new Float32Array(sw * sh);
    for (yy = 0; yy < sh; yy++) {
      var y0 = Math.max(0, yy - r), y1 = Math.min(sh, yy + r + 1);
      for (xx = 0; xx < sw; xx++) {
        var x0 = Math.max(0, xx - r), x1 = Math.min(sw, xx + r + 1);
        var A = y0 * W1 + x0, B = y0 * W1 + x1, C = y1 * W1 + x0, D = y1 * W1 + x1;
        var n = IC[D] - IC[B] - IC[C] + IC[A];
        var m = (I[D] - I[B] - I[C] + I[A]) / n;
        var vv = (I2[D] - I2[B] - I2[C] + I2[A]) / n - m * m;
        var s = Math.sqrt(Math.max(0, vv));
        T[yy * sw + xx] = m * (1 + k * (s / 128 - 1));
      }
    }
    var out = new Uint8Array(w * h);
    var maxInk = opts.maxInk || 235; // very light pixels are never ink (paper texture, light shading)
    for (y = 0; y < h; y++) {
      var fy = y / ds - 0.5, ty0 = clamp(Math.floor(fy), 0, sh - 1), ty1 = Math.min(sh - 1, ty0 + 1), wy = clamp(fy - ty0, 0, 1);
      for (x = 0; x < w; x++) {
        var fx = x / ds - 0.5, tx0 = clamp(Math.floor(fx), 0, sw - 1), tx1 = Math.min(sw - 1, tx0 + 1), wx = clamp(fx - tx0, 0, 1);
        var t = (T[ty0 * sw + tx0] * (1 - wx) + T[ty0 * sw + tx1] * wx) * (1 - wy) + (T[ty1 * sw + tx0] * (1 - wx) + T[ty1 * sw + tx1] * wx) * wy;
        var g = gray[y * w + x];
        out[y * w + x] = g < t && g < maxInk ? 1 : 0;
      }
    }
    return out;
  };

  /** Connected-component statistics (4-connected) on a binary image. Used to estimate text size. */
  E.componentHeights = function (bin, w, h, maxComps) {
    var labels = new Int32Array(w * h), next = 1, heights = [], stack = [];
    maxComps = maxComps || 4000;
    for (var i = 0; i < bin.length && heights.length < maxComps; i++) {
      if (!bin[i] || labels[i]) continue;
      var minY = 1e9, maxY = -1, minX = 1e9, maxX = -1, size = 0;
      stack.length = 0; stack.push(i); labels[i] = next;
      while (stack.length) {
        var p = stack.pop(), py = (p / w) | 0, px = p - py * w; size++;
        if (py < minY) minY = py; if (py > maxY) maxY = py; if (px < minX) minX = px; if (px > maxX) maxX = px;
        if (px > 0 && bin[p - 1] && !labels[p - 1]) { labels[p - 1] = next; stack.push(p - 1); }
        if (px < w - 1 && bin[p + 1] && !labels[p + 1]) { labels[p + 1] = next; stack.push(p + 1); }
        if (py > 0 && bin[p - w] && !labels[p - w]) { labels[p - w] = next; stack.push(p - w); }
        if (py < h - 1 && bin[p + w] && !labels[p + w]) { labels[p + w] = next; stack.push(p + w); }
      }
      next++;
      var ch = maxY - minY + 1, cw = maxX - minX + 1;
      if (ch >= 4 && ch < h / 8 && cw < w / 8 && cw < ch * 4 && size >= 6) heights.push(ch);
    }
    return heights;
  };

  /** Typical character height (px). Used to pick the OCR scale and the line-detection lengths. */
  E.estimateTextHeight = function (bin, w, h) {
    var hs = E.componentHeights(bin, w, h, 6000);
    if (hs.length < 10) return 0;
    // letters cluster tightly; take the median of the middle band
    var lo = pct(hs, 0.25), hi = pct(hs, 0.9);
    return median(hs.filter(function (x) { return x >= lo && x <= hi; }));
  };

  /** Skew angle in degrees (positive = text lines go down to the right). Projection-profile search. */
  E.estimateSkew = function (bin, w, h, maxDeg) {
    maxDeg = maxDeg || 6;
    // sample ink pixels with an odd stride over the flat array (no row aliasing)
    var stride = Math.max(1, Math.round(w * h / 400000)) | 1;
    var xs = [], ys = [];
    for (var i0 = 0; i0 < bin.length; i0 += stride) if (bin[i0]) { var yy0 = (i0 / w) | 0; ys.push(yy0); xs.push(i0 - yy0 * w); }
    if (xs.length < 200) return 0;
    var bins = new Float64Array(Math.ceil(h + w) + 2);
    function score(deg) {
      var t = Math.tan(deg * Math.PI / 180), off = Math.ceil(w * Math.abs(t)) + 1;
      bins.fill(0);
      for (var i = 0; i < xs.length; i++) {
        var b = Math.round(ys[i] - xs[i] * t) + off;
        if (b >= 0 && b < bins.length) bins[b]++;
      }
      var s = 0; for (var j = 0; j < bins.length; j++) s += bins[j] * bins[j];
      return s;
    }
    var best = 0, bestS = -1, d;
    for (d = -maxDeg; d <= maxDeg + 1e-9; d += 0.25) { var sc = score(d); if (sc > bestS) { bestS = sc; best = d; } }
    var c = best;
    for (d = c - 0.25; d <= c + 0.25 + 1e-9; d += 0.03) { sc = score(d); if (sc > bestS) { bestS = sc; best = d; } }
    return Math.abs(best) < 0.08 ? 0 : best;
  };

  /** Find horizontal and vertical ruling lines in a binary image.
   *  Returns segments plus thick dark "blocks" (e.g. a dark header bar with white text). */
  E.detectLines = function (bin, w, h, textH) {
    textH = textH || 20;
    var minLenH = Math.max(30, Math.round(textH * 3.2));
    var minLenV = Math.max(24, Math.round(textH * 1.6));
    var maxThick = Math.max(6, Math.round(textH * 0.45));

    function runs(get, outer, inner, minLen) {
      // returns runs [pos, a, b] of "ink" along `inner` axis for every `outer` index; tolerates 1px gaps
      var res = [];
      for (var o = 0; o < outer; o++) {
        var start = -1, gap = 0, last = -1;
        for (var i = 0; i <= inner; i++) {
          var on = i < inner && (get(o, i) || (o > 0 && get(o - 1, i) && get(o + 1 < outer ? o + 1 : o, i)));
          if (on) { if (start < 0) start = i; last = i; gap = 0; }
          else if (start >= 0) {
            gap++;
            if (gap > 1 || i === inner) {
              if (last - start + 1 >= minLen) res.push([o, start, last]);
              start = -1; gap = 0;
            }
          }
        }
      }
      return res;
    }
    function group(rs, kind) {
      // join runs on neighbouring rows/cols into segments
      rs.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
      var segs = [], active = [];
      for (var i = 0; i < rs.length; i++) {
        var r = rs[i], hit = null;
        for (var j = active.length - 1; j >= 0; j--) {
          var s = active[j];
          if (r[0] - s.p1 > 2) { active.splice(j, 1); continue; }
          if (overlap(r[1], r[2], s.a, s.b) > 0.5 * Math.min(r[2] - r[1], s.b - s.a)) { hit = s; break; }
        }
        if (hit) {
          hit.p1 = r[0]; hit.a = Math.min(hit.a, r[1]); hit.b = Math.max(hit.b, r[2]);
          hit.sum += r[0] * (r[2] - r[1]); hit.wt += r[2] - r[1];
        } else {
          var ns = { p0: r[0], p1: r[0], a: r[1], b: r[2], sum: r[0] * (r[2] - r[1]), wt: r[2] - r[1], kind: kind };
          segs.push(ns); active.push(ns);
        }
      }
      return segs;
    }
    var H = group(runs(function (y, x) { return bin[y * w + x]; }, h, w, minLenH), 'h');
    var V = group(runs(function (x, y) { return bin[y * w + x]; }, w, h, minLenV), 'v');

    var out = { h: [], v: [], blocks: [] };
    // check that a horizontal candidate is not a line of text (text has ink just above and below)
    function cleanH(s) {
      var above = 0, below = 0, n = 0;
      var ya = s.p0 - 3, yb = s.p1 + 3;
      for (var x = s.a; x <= s.b; x += 2) {
        n++;
        if (ya >= 0 && bin[ya * w + x]) above++;
        if (yb < h && bin[yb * w + x]) below++;
      }
      return Math.max(above, below) / n < 0.45;
    }
    function cleanV(s) {
      var l = 0, r = 0, n = 0, xa = s.p0 - 3, xb = s.p1 + 3;
      for (var y = s.a; y <= s.b; y += 2) {
        n++;
        if (xa >= 0 && bin[y * w + xa]) l++;
        if (xb < w && bin[y * w + xb]) r++;
      }
      return Math.max(l, r) / n < 0.45;
    }
    H.forEach(function (s) {
      var thick = s.p1 - s.p0 + 1;
      if (thick > maxThick) {
        if (s.b - s.a > minLenH && thick > textH * 0.8) out.blocks.push({ x0: s.a, y0: s.p0, x1: s.b, y1: s.p1 });
        return;
      }
      if (cleanH(s)) out.h.push({ y: s.sum / s.wt, x0: s.a, x1: s.b, t: thick, y0: s.p0, y1: s.p1 });
    });
    V.forEach(function (s) {
      var thick = s.p1 - s.p0 + 1;
      if (thick > maxThick) return;
      if (s.b - s.a < minLenV) return;
      if (cleanV(s)) out.v.push({ x: s.sum / s.wt, y0: s.a, y1: s.b, t: thick, x0: s.p0, x1: s.p1 });
    });
    // dark blocks: their edges are row/column boundaries
    out.blocks.forEach(function (b) {
      out.h.push({ y: b.y0, x0: b.x0, x1: b.x1, t: 1, y0: b.y0, y1: b.y0, edge: true });
      out.h.push({ y: b.y1, x0: b.x0, x1: b.x1, t: 1, y0: b.y1, y1: b.y1, edge: true });
    });
    return out;
  };

  /** Prepare the image that goes to OCR: erase ruling lines, invert dark header bars. Modifies `bin`. */
  E.cleanForOcr = function (bin, w, h, lines) {
    var pad = 1;
    lines.h.forEach(function (s) {
      if (s.edge) return;
      for (var y = Math.max(0, s.y0 - pad); y <= Math.min(h - 1, s.y1 + pad); y++)
        for (var x = Math.max(0, s.x0 - 1); x <= Math.min(w - 1, s.x1 + 1); x++) bin[y * w + x] = 0;
    });
    lines.v.forEach(function (s) {
      for (var x = Math.max(0, s.x0 - pad); x <= Math.min(w - 1, s.x1 + pad); x++)
        for (var y = Math.max(0, s.y0 - 1); y <= Math.min(h - 1, s.y1 + 1); y++) bin[y * w + x] = 0;
    });
    lines.blocks.forEach(function (b) {
      var ink = 0, n = 0, x, y;
      for (y = b.y0; y <= b.y1; y++) for (x = b.x0; x <= b.x1; x++) { n++; ink += bin[y * w + x]; }
      if (ink / n > 0.5) for (y = b.y0; y <= b.y1; y++) for (x = b.x0; x <= b.x1; x++) bin[y * w + x] ^= 1;
    });
    // remove isolated specks (salt noise) – single pixels with no ink neighbours
    for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) {
      var i = y * w + x;
      if (bin[i] && !bin[i - 1] && !bin[i + 1] && !bin[i - w] && !bin[i + w] && !bin[i - w - 1] && !bin[i - w + 1] && !bin[i + w - 1] && !bin[i + w + 1]) bin[i] = 0;
    }
    return bin;
  };

  /** Bilinear resize of a gray image */
  E.resizeGray = function (g, w, h, nw, nh) {
    var out = new Uint8Array(nw * nh), sx = w / nw, sy = h / nh;
    for (var y = 0; y < nh; y++) {
      var fy = (y + 0.5) * sy - 0.5, y0 = clamp(Math.floor(fy), 0, h - 1), y1 = Math.min(h - 1, y0 + 1), wy = clamp(fy - y0, 0, 1);
      for (var x = 0; x < nw; x++) {
        var fx = (x + 0.5) * sx - 0.5, x0 = clamp(Math.floor(fx), 0, w - 1), x1 = Math.min(w - 1, x0 + 1), wx = clamp(fx - x0, 0, 1);
        out[y * nw + x] = (g[y0 * w + x0] * (1 - wx) + g[y0 * w + x1] * wx) * (1 - wy) + (g[y1 * w + x0] * (1 - wx) + g[y1 * w + x1] * wx) * wy;
      }
    }
    return out;
  };
  /** Rotate a gray image by `deg` degrees around its centre (same size, white fill) */
  E.rotateGray = function (g, w, h, deg) {
    var out = new Uint8Array(w * h), a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cx = w / 2, cy = h / 2;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var dx = x - cx, dy = y - cy;
      var sx = ca * dx - sa * dy + cx, sy = sa * dx + ca * dy + cy;
      var x0 = Math.floor(sx), y0 = Math.floor(sy);
      if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) { out[y * w + x] = 255; continue; }
      var fx = sx - x0, fy = sy - y0, i = y0 * w + x0;
      out[y * w + x] = (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + w] * (1 - fx) + g[i + w + 1] * fx) * fy;
    }
    return out;
  };

  /** Full image preparation: scale to a good OCR size, straighten, binarise, find lines.
   *  Returns {gray, bin, w, h, scale, skew, textH, lines, ocrBin} */
  E.prepareImage = function (gray, w, h, opts) {
    opts = opts || {};
    var scale = 1, bin = E.binarize(gray, w, h), textH = E.estimateTextHeight(bin, w, h);
    var target = opts.targetTextH || 30, maxPx = opts.maxPixels || 14e6;
    if (textH > 0 && (textH < target * 0.75 || textH > target * 2.2)) {
      scale = clamp(target / textH, 0.35, 4);
      if (w * h * scale * scale > maxPx) scale = Math.sqrt(maxPx / (w * h));
      if (Math.abs(scale - 1) > 0.08) {
        var nw = Math.round(w * scale), nh = Math.round(h * scale);
        gray = E.resizeGray(gray, w, h, nw, nh); w = nw; h = nh;
        bin = E.binarize(gray, w, h); textH = E.estimateTextHeight(bin, w, h);
      } else scale = 1;
    }
    var skew = opts.deskew === false ? 0 : E.estimateSkew(bin, w, h);
    if (Math.abs(skew) >= 0.1) {
      gray = E.rotateGray(gray, w, h, skew);
      bin = E.binarize(gray, w, h);
    }
    var lines = E.detectLines(bin, w, h, textH || 20);
    var ocrBin = E.cleanForOcr(bin.slice(), w, h, lines);
    var flat = E.flatten(gray, w, h, (textH || 20) * 2);
    var ocrGray = E.cleanGray(flat, bin, w, h, lines);
    return { gray: gray, bin: bin, w: w, h: h, scale: scale, skew: skew, textH: textH || 20, lines: lines, ocrBin: ocrBin, ocrGray: ocrGray };
  };

  /** Remove uneven lighting: divide by the local paper brightness (coarse max filter, then bilinear). */
  E.flatten = function (gray, w, h, blk) {
    blk = Math.max(8, Math.round(blk || 48));
    var sw = Math.ceil(w / blk), sh = Math.ceil(h / blk), mx = new Float32Array(sw * sh), x, y;
    // 90th percentile-ish: max of block after ignoring the darkest pixels -> use plain max of a 2x2-subsampled block
    for (y = 0; y < h; y += 2) for (x = 0; x < w; x += 2) { var si = ((y / blk) | 0) * sw + ((x / blk) | 0), v = gray[y * w + x]; if (v > mx[si]) mx[si] = v; }
    // smooth: take the max of neighbours (text-heavy blocks), then a 3x3 mean
    var m2 = new Float32Array(sw * sh), m3 = new Float32Array(sw * sh);
    for (y = 0; y < sh; y++) for (x = 0; x < sw; x++) { var b = 0; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { var yy = y + dy, xx = x + dx; if (yy >= 0 && yy < sh && xx >= 0 && xx < sw && mx[yy * sw + xx] > b) b = mx[yy * sw + xx]; } m2[y * sw + x] = b; }
    for (y = 0; y < sh; y++) for (x = 0; x < sw; x++) { var sum = 0, n = 0; for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++) { yy = y + dy; xx = x + dx; if (yy >= 0 && yy < sh && xx >= 0 && xx < sw) { sum += m2[yy * sw + xx]; n++; } } m3[y * sw + x] = Math.max(40, sum / n); }
    var out = new Uint8Array(w * h);
    for (y = 0; y < h; y++) {
      var fy = y / blk - 0.5, y0 = clamp(Math.floor(fy), 0, sh - 1), y1 = Math.min(sh - 1, y0 + 1), wy = clamp(fy - y0, 0, 1);
      for (x = 0; x < w; x++) {
        var fx = x / blk - 0.5, x0 = clamp(Math.floor(fx), 0, sw - 1), x1 = Math.min(sw - 1, x0 + 1), wx = clamp(fx - x0, 0, 1);
        var bg = (m3[y0 * sw + x0] * (1 - wx) + m3[y0 * sw + x1] * wx) * (1 - wy) + (m3[y1 * sw + x0] * (1 - wx) + m3[y1 * sw + x1] * wx) * wy;
        var vv = gray[y * w + x] * 255 / bg;
        out[y * w + x] = vv > 255 ? 255 : vv;
      }
    }
    return out;
  };

  /** Gray image with ruling lines painted white (dark header bars inverted) – a second OCR source */
  E.cleanGray = function (gray, bin, w, h, lines) {
    var g = gray.slice(), pad = 1;
    // local paper colour: use 255 (lines are thin, so a white stripe is invisible to OCR)
    lines.h.forEach(function (s) {
      if (s.edge) return;
      for (var y = Math.max(0, s.y0 - pad - 1); y <= Math.min(h - 1, s.y1 + pad + 1); y++)
        for (var x = Math.max(0, s.x0 - 1); x <= Math.min(w - 1, s.x1 + 1); x++) g[y * w + x] = 255;
    });
    lines.v.forEach(function (s) {
      for (var x = Math.max(0, s.x0 - pad - 1); x <= Math.min(w - 1, s.x1 + pad + 1); x++)
        for (var y = Math.max(0, s.y0 - 1); y <= Math.min(h - 1, s.y1 + 1); y++) g[y * w + x] = 255;
    });
    lines.blocks.forEach(function (b) {
      for (var y = b.y0; y <= b.y1; y++) for (var x = b.x0; x <= b.x1; x++) g[y * w + x] = 255 - g[y * w + x];
    });
    return g;
  };

  /** Binary (1 = ink) → RGBA (black on white) for drawing on a canvas / sending to OCR */
  E.binToRgba = function (bin, w, h) {
    var out = new Uint8ClampedArray(w * h * 4);
    for (var i = 0, j = 0; i < bin.length; i++, j += 4) {
      var v = bin[i] ? 0 : 255; out[j] = out[j + 1] = out[j + 2] = v; out[j + 3] = 255;
    }
    return out;
  };

  /** Tight bounding box of the ink inside a box (null if blank) */
  E.inkBBox = function (bin, w, h, b, inset) {
    inset = inset || 0;
    var x0 = Math.max(0, Math.round(b.x0 + inset)), x1 = Math.min(w - 1, Math.round(b.x1 - inset));
    var y0 = Math.max(0, Math.round(b.y0 + inset)), y1 = Math.min(h - 1, Math.round(b.y1 - inset));
    var mx0 = 1e9, my0 = 1e9, mx1 = -1, my1 = -1;
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) if (bin[y * w + x]) {
      if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y;
    }
    return mx1 < 0 ? null : { x0: mx0, y0: my0, x1: mx1 + 1, y1: my1 + 1 };
  };

  /** Cut a box out of the prepared page for a second OCR try. src 'gray' (flattened) or 'bin'; up = upscale. */
  E.cropForOcr = function (P, b, src, up) {
    up = up || 1;
    var pad = Math.round(P.textH * 0.6), m = 3;
    var x0 = Math.max(0, Math.floor(b.x0) - m), y0 = Math.max(0, Math.floor(b.y0) - m), x1 = Math.min(P.w, Math.ceil(b.x1) + m), y1 = Math.min(P.h, Math.ceil(b.y1) + m);
    var cw = x1 - x0 + 2 * pad, ch = y1 - y0 + 2 * pad, g = new Uint8Array(cw * ch).fill(255);
    for (var y = y0; y < y1; y++) for (var x = x0; x < x1; x++) {
      g[(y - y0 + pad) * cw + x - x0 + pad] = src === 'bin' ? (P.ocrBin[y * P.w + x] ? 0 : 255) : P.ocrGray[y * P.w + x];
    }
    if (up > 1) { g = E.resizeGray(g, cw, ch, cw * up, ch * up); cw *= up; ch *= up; }
    return { gray: g, w: cw, h: ch };
  };

  /** Ink ratio inside a box (used to decide whether an empty cell should be OCR'd again) */
  E.inkRatio = function (bin, w, h, b, pad) {
    pad = pad || 0;
    var x0 = Math.max(0, Math.round(b.x0 + pad)), x1 = Math.min(w - 1, Math.round(b.x1 - pad));
    var y0 = Math.max(0, Math.round(b.y0 + pad)), y1 = Math.min(h - 1, Math.round(b.y1 - pad));
    if (x1 <= x0 || y1 <= y0) return 0;
    var ink = 0, n = 0;
    for (var y = y0; y <= y1; y += 1) for (var x = x0; x <= x1; x += 1) { n++; ink += bin[y * w + x]; }
    return ink / n;
  };

  /* ======================= PDF input ======================= */

  /** Read a pdf.js page: words (text layer) + ruling lines (vector drawing). `pdfjs` = the pdfjsLib object. */
  E.readPdfPage = async function (page, scale, pdfjs) {
    var vp = page.getViewport({ scale: scale });
    var Util = pdfjs.Util, OPS = pdfjs.OPS;
    var tc = await page.getTextContent({ disableCombineTextItems: false });
    var words = [], chars = 0, weird = 0;
    tc.items.forEach(function (it) {
      if (!it.str || !it.str.trim()) return;
      var tx = Util.transform(vp.transform, it.transform);
      var fh = Math.hypot(tx[2], tx[3]);
      if (fh < 1) return;
      if (Math.abs(tx[1]) > Math.abs(tx[0]) * 0.05 || tx[0] < 0) return; // rotated text: skip
      var width = it.width * vp.scale;
      if (!(width > 0)) width = fh * 0.5 * it.str.length;
      var x = tx[4], base = tx[5];
      var y0 = base - fh * 0.82, y1 = base + fh * 0.2;
      // split item into words, distributing width by character count
      var str = it.str.replace(/\s/g, ' '), n = str.length, unit = width / Math.max(1, n);
      var re = /\S+/g, m;
      while ((m = re.exec(str))) {
        var t = m[0];
        chars += t.length;
        for (var q = 0; q < t.length; q++) { var cc = t.charCodeAt(q); if (cc === 0xfffd || (cc < 32)) weird++; }
        words.push({ x0: x + m.index * unit, x1: x + (m.index + t.length) * unit, y0: y0, y1: y1, t: t, conf: 100, fs: fh });
      }
    });
    words = E.mergeGlyphWords(words);

    // --- vector graphics → ruling lines ---
    var ol = await page.getOperatorList();
    var segs = { h: [], v: [], blocks: [] };
    var ctm = [1, 0, 0, 1, 0, 0], stack = [], path = [], lineWidth = 1, fill = [0, 0, 0], stroke = [0, 0, 0];
    var pageArea = vp.width * vp.height;
    function mul(m, n) { return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]; }
    function pt(x, y) { var m = mul(vp.transform, ctm); return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
    function color(a) {
      if (typeof a[0] === 'string') { var hx = a[0].replace('#', ''); return [parseInt(hx.substr(0, 2), 16), parseInt(hx.substr(2, 2), 16), parseInt(hx.substr(4, 2), 16)]; }
      return [a[0], a[1], a[2]];
    }
    function isWhite(c) { return c[0] > 245 && c[1] > 245 && c[2] > 245; }
    function addLine(p, q, wpx) {
      var dx = Math.abs(p[0] - q[0]), dy = Math.abs(p[1] - q[1]);
      if (dy <= Math.max(1, 0.02 * dx) && dx > 2) segs.h.push({ y: (p[1] + q[1]) / 2, x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]), t: wpx });
      else if (dx <= Math.max(1, 0.02 * dy) && dy > 2) segs.v.push({ x: (p[0] + q[0]) / 2, y0: Math.min(p[1], q[1]), y1: Math.max(p[1], q[1]), t: wpx });
    }
    function addRect(r, filled) {
      // r = [x0,y0,x1,y1] in px
      var w = r[2] - r[0], h = r[3] - r[1], thin = Math.max(2.5, scale * 2.2);
      if (w * h > pageArea * 0.5) return;
      if (h <= thin && w > h) { segs.h.push({ y: (r[1] + r[3]) / 2, x0: r[0], x1: r[2], t: h }); return; }
      if (w <= thin && h > w) { segs.v.push({ x: (r[0] + r[2]) / 2, y0: r[1], y1: r[3], t: w }); return; }
      // a filled/stroked box: its four edges are boundaries
      segs.h.push({ y: r[1], x0: r[0], x1: r[2], t: 1, box: filled ? 'fill' : 'stroke' });
      segs.h.push({ y: r[3], x0: r[0], x1: r[2], t: 1, box: filled ? 'fill' : 'stroke' });
      segs.v.push({ x: r[0], y0: r[1], y1: r[3], t: 1, box: filled ? 'fill' : 'stroke' });
      segs.v.push({ x: r[2], y0: r[1], y1: r[3], t: 1, box: filled ? 'fill' : 'stroke' });
    }
    function commit(kind) {
      var doFill = kind === 'fill' || kind === 'both', doStroke = kind === 'stroke' || kind === 'both';
      if (doFill && isWhite(fill) && !doStroke) { path = []; return; }
      if (doStroke && !doFill && isWhite(stroke)) { path = []; return; }
      var m = mul(vp.transform, ctm), lw = lineWidth * Math.hypot(m[0], m[1]);
      path.forEach(function (sp) {
        if (sp.rect) {
          var a = pt(sp.rect[0], sp.rect[1]), b = pt(sp.rect[0] + sp.rect[2], sp.rect[1] + sp.rect[3]);
          var r = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
          if (doStroke && !doFill) {
            addLine([r[0], r[1]], [r[2], r[1]], lw); addLine([r[0], r[3]], [r[2], r[3]], lw);
            addLine([r[0], r[1]], [r[0], r[3]], lw); addLine([r[2], r[1]], [r[2], r[3]], lw);
          } else addRect(r, true);
        } else if (sp.pts.length >= 2) {
          var P = sp.pts.map(function (q) { return pt(q[0], q[1]); });
          if (doStroke) for (var i = 1; i < P.length; i++) addLine(P[i - 1], P[i], lw);
          else if (doFill && P.length >= 4) {
            // filled polygon that is an axis-aligned rectangle
            var xs = P.map(function (q) { return q[0]; }), ys = P.map(function (q) { return q[1]; });
            var r2 = [Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys)];
            var axis = P.every(function (q) { return (Math.abs(q[0] - r2[0]) < 1 || Math.abs(q[0] - r2[2]) < 1) && (Math.abs(q[1] - r2[1]) < 1 || Math.abs(q[1] - r2[3]) < 1); });
            if (axis) addRect(r2, true);
          }
        }
      });
      path = [];
    }
    var fa = ol.fnArray, aa = ol.argsArray;
    for (var i = 0; i < fa.length; i++) {
      var fn = fa[i], args = aa[i];
      switch (fn) {
        case OPS.save: stack.push([ctm, lineWidth, fill, stroke]); break;
        case OPS.restore: if (stack.length) { var st = stack.pop(); ctm = st[0]; lineWidth = st[1]; fill = st[2]; stroke = st[3]; } break;
        case OPS.transform: ctm = mul(ctm, args); break;
        case OPS.setLineWidth: lineWidth = args[0]; break;
        case OPS.setFillRGBColor: fill = color(args); break;
        case OPS.setStrokeRGBColor: stroke = color(args); break;
        case OPS.paintFormXObjectBegin:
          stack.push([ctm, lineWidth, fill, stroke]);
          if (args && args[0]) ctm = mul(ctm, args[0]);
          break;
        case OPS.paintFormXObjectEnd: if (stack.length) { st = stack.pop(); ctm = st[0]; lineWidth = st[1]; fill = st[2]; stroke = st[3]; } break;
        case OPS.constructPath: {
          var ops = args[0], co = args[1], k = 0, cur = null;
          for (var j = 0; j < ops.length; j++) {
            var op = ops[j];
            if (op === OPS.rectangle) { path.push({ rect: [co[k], co[k + 1], co[k + 2], co[k + 3]] }); k += 4; cur = null; }
            else if (op === OPS.moveTo) { cur = { pts: [[co[k], co[k + 1]]] }; path.push(cur); k += 2; }
            else if (op === OPS.lineTo) { if (!cur) { cur = { pts: [] }; path.push(cur); } cur.pts.push([co[k], co[k + 1]]); k += 2; }
            else if (op === OPS.curveTo) { k += 6; cur = null; }
            else if (op === OPS.curveTo2 || op === OPS.curveTo3) { k += 4; cur = null; }
            else if (op === OPS.closePath) { if (cur && cur.pts.length) cur.pts.push(cur.pts[0].slice()); }
          }
          break;
        }
        case OPS.stroke: case OPS.closeStroke: commit('stroke'); break;
        case OPS.fill: case OPS.eoFill: commit('fill'); break;
        case OPS.fillStroke: case OPS.eoFillStroke: case OPS.closeFillStroke: case OPS.closeEOFillStroke: commit('both'); break;
        case OPS.endPath: path = []; break;
      }
    }
    var garbled = chars > 20 && weird / chars > 0.15;
    return { words: words, segments: segs, width: vp.width, height: vp.height, chars: chars, garbled: garbled };
  };

  /** Some PDFs place every glyph as its own text item. Join pieces that touch into words. */
  E.mergeGlyphWords = function (words) {
    if (words.length < 2) return words;
    var sorted = words.slice().sort(function (a, b) { return (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2 || a.x0 - b.x0; });
    var out = [], cur = null;
    sorted.forEach(function (w) {
      if (cur) {
        var hh = Math.min(cur.y1 - cur.y0, w.y1 - w.y0);
        var sameLine = overlap(cur.y0, cur.y1, w.y0, w.y1) > 0.6 * hh;
        var gap = w.x0 - cur.x1;
        if (sameLine && gap > -0.3 * hh && gap < 0.08 * hh) {
          cur.t += w.t; cur.x1 = Math.max(cur.x1, w.x1); cur.y0 = Math.min(cur.y0, w.y0); cur.y1 = Math.max(cur.y1, w.y1);
          return;
        }
      }
      cur = { x0: w.x0, x1: w.x1, y0: w.y0, y1: w.y1, t: w.t, conf: w.conf, fs: w.fs };
      out.push(cur);
    });
    return out;
  };

  /* ======================= OCR input ======================= */

  /** tesseract.js result → words (scaled back to page coordinates) */
  E.wordsFromTesseract = function (data, sx, sy, ox, oy) {
    sx = sx || 1; sy = sy || sx; ox = ox || 0; oy = oy || 0;
    var out = [];
    (data.words || []).forEach(function (w) {
      var t = (w.text || '').trim();
      if (!t) return;
      var b = w.bbox;
      // drop noise: tiny low-confidence specks and runs of punctuation
      if (w.confidence < 25 && /^[^\p{L}\p{N}]+$/u.test(t)) return;
      if (w.confidence < 10) return;
      out.push({ x0: b.x0 * sx + ox, x1: b.x1 * sx + ox, y0: b.y0 * sy + oy, y1: b.y1 * sy + oy, t: t, conf: w.confidence });
    });
    return out;
  };

  /* ======================= table model ======================= */
  /* A table is { rows, cols, cells: [anchor] } where anchor = {r,c,rs,cs,t,conf,box}
     The grid view (E.grid) gives a 2-D array with covered positions pointing to their anchor. */

  E.rebuild = function (tb) {
    var R = tb.rows, C = tb.cols, g = [], r, c;
    for (r = 0; r < R; r++) { g.push(new Array(C).fill(null)); }
    var keep = [];
    tb.cells.sort(function (a, b) { return a.r - b.r || a.c - b.c; });
    tb.cells.forEach(function (a) {
      if (a.r < 0 || a.c < 0 || a.r >= R || a.c >= C) return;
      a.rs = Math.max(1, Math.min(a.rs || 1, R - a.r)); a.cs = Math.max(1, Math.min(a.cs || 1, C - a.c));
      for (var i = a.r; i < a.r + a.rs; i++) for (var j = a.c; j < a.c + a.cs; j++) if (g[i][j]) {
        // overlap → shrink to 1x1 if the origin is free, else drop the anchor (keep its text)
        if (g[a.r][a.c]) { var o = g[a.r][a.c]; if (a.t) o.t = o.t ? o.t + ' ' + a.t : a.t; return; }
        a.rs = 1; a.cs = 1; i = R; break;
      }
      for (i = a.r; i < a.r + a.rs; i++) for (j = a.c; j < a.c + a.cs; j++) g[i][j] = a;
      keep.push(a);
    });
    for (r = 0; r < R; r++) for (c = 0; c < C; c++) if (!g[r][c]) {
      var n = { r: r, c: c, rs: 1, cs: 1, t: '' }; g[r][c] = n; keep.push(n);
    }
    keep.sort(function (a, b) { return a.r - b.r || a.c - b.c; });
    tb.cells = keep;
    tb._g = g;
    return tb;
  };
  E.grid = function (tb) { if (!tb._g) E.rebuild(tb); return tb._g; };
  E.anchorAt = function (tb, r, c) { return E.grid(tb)[r][c]; };

  E.deleteRow = function (tb, r) {
    if (tb.rows <= 1) return tb;
    var cells = [];
    tb.cells.forEach(function (a) {
      if (a.r === r && a.rs === 1) return;
      if (a.r <= r && a.r + a.rs > r) { a.rs--; }
      else if (a.r > r) a.r--;
      cells.push(a);
    });
    tb.cells = cells; tb.rows--; tb._g = null; return E.rebuild(tb);
  };
  E.deleteCol = function (tb, c) {
    if (tb.cols <= 1) return tb;
    var cells = [];
    tb.cells.forEach(function (a) {
      if (a.c === c && a.cs === 1) return;
      if (a.c <= c && a.c + a.cs > c) { a.cs--; }
      else if (a.c > c) a.c--;
      cells.push(a);
    });
    tb.cells = cells; tb.cols--; tb._g = null; return E.rebuild(tb);
  };
  E.insertRow = function (tb, at) {
    tb.cells.forEach(function (a) {
      if (a.r >= at) a.r++;
      else if (a.r + a.rs > at) a.rs++;
    });
    tb.rows++; tb._g = null; return E.rebuild(tb);
  };
  E.insertCol = function (tb, at) {
    tb.cells.forEach(function (a) {
      if (a.c >= at) a.c++;
      else if (a.c + a.cs > at) a.cs++;
    });
    tb.cols++; tb._g = null; return E.rebuild(tb);
  };
  /** move the text of row r into row r-1 (column by column) and delete row r */
  E.mergeRowUp = function (tb, r) {
    if (r <= 0) return tb;
    var g = E.grid(tb);
    for (var c = 0; c < tb.cols; c++) {
      var a = g[r][c];
      if (a.r !== r || a.c !== c || !a.t) continue;
      var up = g[r - 1][c];
      if (up === a) continue;
      up.t = up.t ? up.t + (tb.lineBreaks ? '\n' : ' ') + a.t : a.t;
      a.t = '';
    }
    return E.deleteRow(tb, r);
  };
  E.unmerge = function (tb, a) {
    var t = E.grid(tb)[a.r][a.c];
    if (t) { t.rs = 1; t.cs = 1; }
    tb._g = null; return E.rebuild(tb);
  };
  E.mergeCells = function (tb, r0, c0, r1, c1) {
    var g = E.grid(tb), texts = [], cells = [];
    var R0 = Math.min(r0, r1), R1 = Math.max(r0, r1), C0 = Math.min(c0, c1), C1 = Math.max(c0, c1);
    // grow the rectangle so no merged cell is cut
    var changed = true;
    while (changed) {
      changed = false;
      for (var r = R0; r <= R1; r++) for (var c = C0; c <= C1; c++) {
        var a = g[r][c];
        if (a.r < R0) { R0 = a.r; changed = true; } if (a.c < C0) { C0 = a.c; changed = true; }
        if (a.r + a.rs - 1 > R1) { R1 = a.r + a.rs - 1; changed = true; } if (a.c + a.cs - 1 > C1) { C1 = a.c + a.cs - 1; changed = true; }
      }
    }
    var seen = new Set();
    for (r = R0; r <= R1; r++) for (c = C0; c <= C1; c++) { var b = g[r][c]; if (!seen.has(b)) { seen.add(b); if (b.t) texts.push(b.t); } }
    tb.cells.forEach(function (x) { if (!seen.has(x)) cells.push(x); });
    cells.push({ r: R0, c: C0, rs: R1 - R0 + 1, cs: C1 - C0 + 1, t: texts.join(' ') });
    tb.cells = cells; tb._g = null; return E.rebuild(tb);
  };

  /** drop rows / columns in which no cell starts with text */
  E.dropEmpty = function (tb) {
    var g, r, c, any, a;
    for (r = tb.rows - 1; r >= 0 && tb.rows > 1; r--) {
      g = E.grid(tb); any = false;
      for (c = 0; c < tb.cols; c++) { a = g[r][c]; if (a.t && a.r === r) any = true; }
      if (!any) E.deleteRow(tb, r);
    }
    for (c = tb.cols - 1; c >= 0 && tb.cols > 1; c--) {
      g = E.grid(tb); any = false;
      for (r = 0; r < tb.rows; r++) { a = g[r][c]; if (a.t && a.c === c) any = true; }
      if (!any) E.deleteCol(tb, c);
    }
    return tb;
  };

  /* ======================= segments & lattice ======================= */

  function mergeSegs(list, keyPos, keyA, keyB, tol, gapTol) {
    var s = list.map(function (q) { var o = {}; o[keyPos] = q[keyPos]; o[keyA] = q[keyA]; o[keyB] = q[keyB]; o.t = q.t || 1; o.box = q.box; return o; })
      .sort(function (a, b) { return a[keyPos] - b[keyPos]; });
    var groups = [];
    s.forEach(function (q) {
      var g = groups.length && Math.abs(groups[groups.length - 1].pos - q[keyPos]) <= tol ? groups[groups.length - 1] : null;
      if (!g) { g = { pos: q[keyPos], items: [], sum: 0 }; groups.push(g); }
      g.items.push(q); g.sum += q[keyPos]; g.pos = g.sum / g.items.length;
    });
    var out = [];
    groups.forEach(function (g) {
      g.items.sort(function (a, b) { return a[keyA] - b[keyA]; });
      var cur = null;
      g.items.forEach(function (q) {
        if (cur && q[keyA] <= cur[keyB] + gapTol) { cur[keyB] = Math.max(cur[keyB], q[keyB]); cur.n++; if (!q.box) cur.real = true; }
        else { cur = {}; cur[keyPos] = g.pos; cur[keyA] = q[keyA]; cur[keyB] = q[keyB]; cur.n = 1; cur.real = !q.box; out.push(cur); }
      });
    });
    return out;
  }
  E.mergeSegments = function (segs, tol) {
    return {
      h: mergeSegs(segs.h, 'y', 'x0', 'x1', tol, tol * 1.5),
      v: mergeSegs(segs.v, 'x', 'y0', 'y1', tol, tol * 1.5)
    };
  };

  function clusterPositions(vals, tol) {
    vals = vals.slice().sort(function (a, b) { return a - b; });
    var out = [];
    vals.forEach(function (v) {
      if (out.length && v - out[out.length - 1].last <= tol) { var g = out[out.length - 1]; g.sum += v; g.n++; g.last = v; }
      else out.push({ sum: v, n: 1, last: v });
    });
    return out.map(function (g) { return g.sum / g.n; });
  }

  /** Find lattice (ruled) tables. Returns [{xs, ys, hs, vs, box}] */
  E.findLattices = function (segs, tol, minW, minH) {
    var H = segs.h, V = segs.v;
    // union-find over intersections
    var n = H.length + V.length, par = new Int32Array(n);
    for (var i = 0; i < n; i++) par[i] = i;
    function f(x) { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; }
    var hits = new Int32Array(n);
    for (i = 0; i < H.length; i++) for (var j = 0; j < V.length; j++) {
      var h = H[i], v = V[j];
      if (v.x >= h.x0 - tol && v.x <= h.x1 + tol && h.y >= v.y0 - tol && h.y <= v.y1 + tol) {
        par[f(i)] = f(H.length + j); hits[i]++; hits[H.length + j]++;
      }
    }
    var comps = {};
    for (i = 0; i < n; i++) {
      if (!hits[i]) continue;
      var r = f(i); (comps[r] = comps[r] || { hs: [], vs: [] });
      if (i < H.length) comps[r].hs.push(H[i]); else comps[r].vs.push(V[i - H.length]);
    }
    var out = [];
    Object.keys(comps).forEach(function (k) {
      var c = comps[k];
      if (c.hs.length < 2 || c.vs.length < 2) return;
      var x0 = Math.min.apply(null, c.hs.map(function (q) { return q.x0; }).concat(c.vs.map(function (q) { return q.x; })));
      var x1 = Math.max.apply(null, c.hs.map(function (q) { return q.x1; }).concat(c.vs.map(function (q) { return q.x; })));
      var y0 = Math.min.apply(null, c.vs.map(function (q) { return q.y0; }).concat(c.hs.map(function (q) { return q.y; })));
      var y1 = Math.max.apply(null, c.vs.map(function (q) { return q.y1; }).concat(c.hs.map(function (q) { return q.y; })));
      if (x1 - x0 < minW || y1 - y0 < minH) return;
      var xs = clusterPositions(c.vs.map(function (q) { return q.x; }).concat([x0, x1]), tol);
      var ys = clusterPositions(c.hs.map(function (q) { return q.y; }).concat([y0, y1]), tol);
      // drop slivers (double lines drawn close together)
      xs = xs.filter(function (x, idx) { return idx === 0 || x - xs[idx - 1] > tol * 2; });
      ys = ys.filter(function (y, idx) { return idx === 0 || y - ys[idx - 1] > tol * 2; });
      if (xs.length < 2 || ys.length < 2) return;
      out.push({ xs: xs, ys: ys, hs: c.hs, vs: c.vs, box: { x0: x0, y0: y0, x1: x1, y1: y1 } });
    });
    return out;
  };

  function coverage(list, posKey, aKey, bKey, pos, a, b, tol) {
    // fraction of [a,b] covered by segments lying at `pos`
    var iv = [];
    list.forEach(function (s) {
      if (Math.abs(s[posKey] - pos) <= tol) { var o0 = Math.max(a, s[aKey] - tol), o1 = Math.min(b, s[bKey] + tol); if (o1 > o0) iv.push([o0, o1]); }
    });
    if (!iv.length) return 0;
    iv.sort(function (p, q) { return p[0] - q[0]; });
    var tot = 0, cs = iv[0][0], ce = iv[0][1];
    for (var i = 1; i < iv.length; i++) { if (iv[i][0] <= ce) ce = Math.max(ce, iv[i][1]); else { tot += ce - cs; cs = iv[i][0]; ce = iv[i][1]; } }
    tot += ce - cs;
    return tot / Math.max(1e-6, b - a);
  }

  function wordsToText(ws, lineBreaks) {
    if (!ws.length) return '';
    var lines = groupLines(ws);
    return lines.map(function (L) {
      return L.words.sort(function (a, b) { return a.x0 - b.x0; }).map(function (w) { return w.t; }).join(' ');
    }).join(lineBreaks ? '\n' : ' ');
  }

  /** Build a table from a lattice grid + words. Merged cells come from missing inner lines. */
  E.buildLattice = function (L, words, tol, opts) {
    var xs = L.xs, ys = L.ys, R = ys.length - 1, C = xs.length - 1;
    var segsH = L.hs, segsV = L.vs;
    var vb = [], hb = [], r, c;
    // vb[r][c] = is there a vertical line between (r,c) and (r,c+1)? hb[r][c] = horizontal line between (r,c) and (r+1,c)?
    for (r = 0; r < R; r++) { vb.push([]); for (c = 0; c < C - 1; c++) vb[r].push(coverage(segsV, 'x', 'y0', 'y1', xs[c + 1], ys[r], ys[r + 1], tol) > 0.55); }
    for (r = 0; r < R - 1; r++) { hb.push([]); for (c = 0; c < C; c++) hb[r].push(coverage(segsH, 'y', 'x0', 'x1', ys[r + 1], xs[c], xs[c + 1], tol) > 0.55); }
    // union cells that are not separated by lines
    var par = new Int32Array(R * C);
    for (var i = 0; i < par.length; i++) par[i] = i;
    function f(x) { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; }
    for (r = 0; r < R; r++) for (c = 0; c < C; c++) {
      if (c < C - 1 && !vb[r][c]) par[f(r * C + c)] = f(r * C + c + 1);
      if (r < R - 1 && !hb[r][c]) par[f(r * C + c)] = f((r + 1) * C + c);
    }
    var groups = {};
    for (r = 0; r < R; r++) for (c = 0; c < C; c++) {
      var g = f(r * C + c); var G = groups[g] || (groups[g] = { r0: r, c0: c, r1: r, c1: c, n: 0 });
      G.r0 = Math.min(G.r0, r); G.c0 = Math.min(G.c0, c); G.r1 = Math.max(G.r1, r); G.c1 = Math.max(G.c1, c); G.n++;
    }
    var cells = [], owner = [];
    for (r = 0; r < R; r++) owner.push(new Array(C).fill(null));
    Object.keys(groups).forEach(function (k) {
      var G = groups[k], rect = (G.r1 - G.r0 + 1) * (G.c1 - G.c0 + 1) === G.n;
      if (rect) {
        var a = { r: G.r0, c: G.c0, rs: G.r1 - G.r0 + 1, cs: G.c1 - G.c0 + 1, t: '', ws: [], box: { x0: xs[G.c0], y0: ys[G.r0], x1: xs[G.c1 + 1], y1: ys[G.r1 + 1] } };
        cells.push(a);
        for (var rr = G.r0; rr <= G.r1; rr++) for (var cc = G.c0; cc <= G.c1; cc++) owner[rr][cc] = a;
      }
    });
    for (r = 0; r < R; r++) for (c = 0; c < C; c++) if (!owner[r][c]) {
      var b = { r: r, c: c, rs: 1, cs: 1, t: '', ws: [], box: { x0: xs[c], y0: ys[r], x1: xs[c + 1], y1: ys[r + 1] } };
      owner[r][c] = b; cells.push(b);
    }
    function find(arr, v) { var lo = 0, hi = arr.length - 2; if (v < arr[0] || v > arr[arr.length - 1]) return -1; while (lo < hi) { var m = (lo + hi + 1) >> 1; if (arr[m] <= v) lo = m; else hi = m - 1; } return lo; }
    var used = [];
    words.forEach(function (w) {
      var cx = (w.x0 + w.x1) / 2, cy = (w.y0 + w.y1) / 2;
      var cc = find(xs, cx), rr = find(ys, cy);
      if (cc < 0 || rr < 0) return;
      owner[rr][cc].ws.push(w); used.push(w);
    });
    cells.forEach(function (a) {
      a.t = cleanText(wordsToText(a.ws, opts.lineBreaks));
      if (a.ws.length) a.wbox = { x0: Math.min.apply(null, a.ws.map(function (w) { return w.x0; })), y0: Math.min.apply(null, a.ws.map(function (w) { return w.y0; })), x1: Math.max.apply(null, a.ws.map(function (w) { return w.x1; })), y1: Math.max.apply(null, a.ws.map(function (w) { return w.y1; })) };
      a.conf = a.ws.length ? Math.min.apply(null, a.ws.map(function (w) { return w.conf == null ? 100 : w.conf; })) : 100;
      delete a.ws;
    });
    var tb = { rows: R, cols: C, cells: cells, box: L.box, mode: 'lattice', xs: xs, ys: ys, lineBreaks: !!opts.lineBreaks };
    E.rebuild(tb);
    return { table: tb, used: used };
  };

  /* ======================= stream (borderless) ======================= */

  function groupLines(words) {
    var ws = words.slice().sort(function (a, b) { return (a.y0 + a.y1) - (b.y0 + b.y1); });
    var lines = [];
    ws.forEach(function (w) {
      var h = w.y1 - w.y0, cy = (w.y0 + w.y1) / 2, best = null, bestO = 0;
      for (var i = lines.length - 1; i >= 0 && i >= lines.length - 4; i--) {
        var L = lines[i];
        var o = overlap(w.y0, w.y1, L.cy - L.h / 2, L.cy + L.h / 2) / Math.min(h, L.h);
        if (o > bestO) { bestO = o; best = L; }
      }
      if (best && bestO >= 0.45) {
        best.words.push(w); best.hs.push(h); best.cys.push(cy);
        best.h = median(best.hs); best.cy = median(best.cys);
        best.y0 = Math.min(best.y0, w.y0); best.y1 = Math.max(best.y1, w.y1);
      } else lines.push({ words: [w], hs: [h], cys: [cy], h: h, cy: cy, y0: w.y0, y1: w.y1 });
    });
    lines.sort(function (a, b) { return a.cy - b.cy; });
    return lines;
  }
  E.groupLines = groupLines;

  function makeChunks(line, theta, H) {
    var ws = line.words.sort(function (a, b) { return a.x0 - b.x0; });
    if (H && line.h > H * 1.15) theta = theta * line.h / H; // bigger text (titles) has wider word spaces
    var chunks = [], cur = null;
    ws.forEach(function (w) {
      if (cur && w.x0 - cur.x1 <= theta) { cur.words.push(w); cur.x1 = Math.max(cur.x1, w.x1); }
      else { cur = { x0: w.x0, x1: w.x1, words: [w] }; chunks.push(cur); }
    });
    return chunks;
  }

  /** column separators from whitespace that runs through (almost) all rows */
  function findColumns(lines, x0, x1, H) {
    var res = 2, n = Math.ceil((x1 - x0) / res) + 1, cov = new Int32Array(n);
    var tab = lines.filter(function (L) { return L.chunks.length >= 2; });
    if (tab.length < 1) return null;
    tab.forEach(function (L) {
      L.chunks.forEach(function (ch) {
        for (var i = Math.max(0, Math.floor((ch.x0 - x0) / res)); i <= Math.min(n - 1, Math.ceil((ch.x1 - x0) / res)); i++) cov[i]++;
      });
    });
    var allow = Math.floor(tab.length * 0.07);
    var minGap = Math.max(2, H * 0.3);
    var seps = [], start = -1;
    for (var i = 0; i <= n; i++) {
      var empty = i < n && cov[i] <= allow;
      if (empty && start < 0) start = i;
      if (!empty && start >= 0) {
        var a = x0 + start * res, b = x0 + (i - 1) * res;
        if (start > 0 && i < n && b - a >= minGap) seps.push((a + b) / 2);
        start = -1;
      }
    }
    var bounds = [x0 - 1].concat(seps).concat([x1 + 1]);
    var cols = [];
    for (i = 0; i < bounds.length - 1; i++) cols.push({ a: bounds[i], b: bounds[i + 1] });
    return cols;
  }

  function isNumericText(t) {
    var s = toAsciiDigits(t).replace(/[\s,]/g, '');
    return /^[(\-+−]?[$€£¥₹৳]?[(\-+−]?\d+(\.\d+)?%?\)?$/.test(s) || /^\d{1,4}[\/\-.]\d{1,2}[\/\-.]\d{2,4}$/.test(s);
  }

  /** Build a borderless table from lines of words. `rules` = horizontal lines that may separate rows. */
  E.buildStream = function (lines, H, theta, opts, rules) {
    if (!lines.length) return null;
    var x0 = Infinity, x1 = -Infinity;
    lines.forEach(function (L) { L.chunks = L.chunks || makeChunks(L, theta, H); L.chunks.forEach(function (c) { x0 = Math.min(x0, c.x0); x1 = Math.max(x1, c.x1); }); });
    var cols = findColumns(lines, x0, x1, H);
    if (!cols || cols.length < 2) return null;
    var C = cols.length;
    // rows: one per text line, optionally grouped by horizontal rules
    var rowsOf = [];
    // rules that have text lines both above and below them; they separate rows only if most rows are ruled
    if (rules) rules = rules.filter(function (q) { return lines.some(function (L) { return L.cy < q.y; }) && lines.some(function (L) { return L.cy > q.y; }); });
    var useRules = rules && rules.length >= 2 && rules.length >= 0.5 * (lines.length - 1);
    if (useRules) {
      var ry = rules.map(function (q) { return q.y; }).sort(function (a, b) { return a - b; });
      lines.forEach(function (L) {
        var k = 0; while (k < ry.length && ry[k] < L.cy) k++;
        var last = rowsOf[rowsOf.length - 1];
        if (last && last.k === k) last.lines.push(L); else rowsOf.push({ k: k, lines: [L] });
      });
    } else lines.forEach(function (L) { rowsOf.push({ lines: [L] }); });

    var cells = [], R = rowsOf.length;
    var grid = [];
    rowsOf.forEach(function (row, r) {
      var slots = new Array(C).fill(null).map(function () { return { ws: [], span: 1 }; });
      row.lines.forEach(function (L) {
        L.chunks.forEach(function (ch) {
          // which columns does this chunk touch?
          var hit = [];
          cols.forEach(function (col, ci) {
            var o = overlap(ch.x0, ch.x1, col.a, col.b);
            if (o > 0.5 || (ch.x0 >= col.a && ch.x1 <= col.b)) hit.push({ ci: ci, o: o });
          });
          if (!hit.length) {
            var cx = (ch.x0 + ch.x1) / 2, bi = 0, bd = 1e9;
            cols.forEach(function (col, ci) { var d = Math.abs((col.a + col.b) / 2 - cx); if (d < bd) { bd = d; bi = ci; } });
            hit = [{ ci: bi, o: 1 }];
          }
          if (hit.length === 1) { slots[hit[0].ci].ws = slots[hit[0].ci].ws.concat(ch.words); return; }
          // spans several columns: split the chunk's words by column if words fit columns, otherwise make a merged cell
          var perWord = ch.words.map(function (w) {
            var bi = -1; cols.forEach(function (col, ci) { if (overlap(w.x0, w.x1, col.a, col.b) > 0.6 * (w.x1 - w.x0)) bi = ci; });
            return bi;
          });
          if (perWord.every(function (v) { return v >= 0; }) && new Set(perWord).size > 1) {
            ch.words.forEach(function (w, wi) { slots[perWord[wi]].ws.push(w); });
          } else {
            var first = hit[0].ci, lastc = hit[hit.length - 1].ci;
            slots[first].ws = slots[first].ws.concat(ch.words);
            slots[first].span = Math.max(slots[first].span, lastc - first + 1);
          }
        });
      });
      grid.push(slots);
    });
    // turn slots into anchors
    var cellsOut = [];
    grid.forEach(function (slots, r) {
      for (var c = 0; c < C; c++) {
        var s = slots[c];
        var span = s.span;
        // span only over columns that are empty in this row
        if (span > 1) { var k2 = 1; while (k2 < span && c + k2 < C && !slots[c + k2].ws.length) k2++; span = k2; }
        var ys = s.ws.map(function (w) { return w.y0; }), ye = s.ws.map(function (w) { return w.y1; });
        var a = {
          r: r, c: c, rs: 1, cs: span, t: cleanText(wordsToText(s.ws, opts.lineBreaks)),
          conf: s.ws.length ? Math.min.apply(null, s.ws.map(function (w) { return w.conf == null ? 100 : w.conf; })) : 100,
          box: s.ws.length ? { x0: Math.min.apply(null, s.ws.map(function (w) { return w.x0; })), x1: Math.max.apply(null, s.ws.map(function (w) { return w.x1; })), y0: Math.min.apply(null, ys), y1: Math.max.apply(null, ye) } : null
        };
        cellsOut.push(a);
        c += span - 1;
      }
    });
    var y0 = Math.min.apply(null, lines.map(function (L) { return L.y0; })), y1 = Math.max.apply(null, lines.map(function (L) { return L.y1; }));
    var tb = { rows: R, cols: C, cells: cellsOut, box: { x0: x0, y0: y0, x1: x1, y1: y1 }, mode: 'stream', colBounds: cols, rowYs: rowsOf.map(function (rw) { return rw.lines[0].y0; }), lineBreaks: !!opts.lineBreaks };
    E.rebuild(tb);
    if (opts.joinWrapped !== false && !useRules) joinWrapped(tb);
    E.dropEmpty(tb);
    return tb;
  };

  /** Rows that only continue the text of the row above (wrapped descriptions) get joined into it. */
  function joinWrapped(tb) {
    var g = E.grid(tb);
    // which columns hold numbers in most rows? (amount columns)
    var numCols = [];
    for (var c = 0; c < tb.cols; c++) {
      var n = 0, filled = 0;
      for (var r = 0; r < tb.rows; r++) { var a = g[r][c]; if (a.r === r && a.c === c && a.t) { filled++; if (isNumericText(a.t)) n++; } }
      numCols.push(filled >= 2 && n / filled > 0.6);
    }
    // the key column = the first column that is filled in most rows
    var key = 0;
    for (c = 0; c < tb.cols; c++) {
      var f = 0; for (r = 0; r < tb.rows; r++) if (g[r][c].r === r && g[r][c].t) f++;
      if (f >= tb.rows * 0.6) { key = c; break; }
    }
    for (r = tb.rows - 1; r >= 2; r--) {
      g = E.grid(tb);
      var keyEmpty = !g[r][key].t || g[r][key].r !== r;
      if (!keyEmpty) continue;
      var filledN = 0, hasNum = false, spans = false;
      for (c = 0; c < tb.cols; c++) {
        var b = g[r][c];
        if (b.r !== r || b.c !== c) continue;
        if (b.cs > 1) spans = true;
        if (b.t) { filledN++; if (numCols[c] || isNumericText(b.t)) hasNum = true; }
      }
      if (!filledN || hasNum || spans || filledN > Math.ceil(tb.cols / 2)) continue;
      // the row above must be a real data row (has the key column)
      var up = g[r - 1][key];
      if (!up.t) {
        // allow chains: walk up to the first row that has the key
        var k = r - 1; while (k > 0 && !g[k][key].t) k--;
        if (k === 0 && !g[0][key].t) continue;
      }
      E.mergeRowUp(tb, r);
    }
  }

  /** Split leftover lines into table blocks (auto mode). */
  function findBlocks(lines, H, theta) {
    lines.forEach(function (L) { L.chunks = makeChunks(L, theta, H); });
    var pitches = [];
    for (var i = 1; i < lines.length; i++) pitches.push(lines[i].cy - lines[i - 1].cy);
    var pitch = median(pitches.filter(function (p) { return p > H * 0.6; })) || H * 1.5;
    var blocks = [], cur = null;
    for (i = 0; i < lines.length; i++) {
      var L = lines[i], tab = L.chunks.length >= 2;
      if (L.h > H * 1.6) { cur = null; continue; } // headings / titles end a table
      var gapOk = cur && L.cy - cur.lines[cur.lines.length - 1].cy <= Math.max(pitch * 2.3, H * 2.6);
      if (tab) {
        if (cur && gapOk) cur.lines.push(L); else { cur = { lines: [L] }; blocks.push(cur); }
      } else if (cur && gapOk) {
        // single-chunk line inside a table (wrapped text, section label) – keep if narrow and followed by a table line
        var bw = Math.max.apply(null, cur.lines.map(function (q) { return q.chunks[q.chunks.length - 1].x1; })) - Math.min.apply(null, cur.lines.map(function (q) { return q.chunks[0].x0; }));
        var next = lines[i + 1], next2 = lines[i + 2];
        var w = L.chunks[0].x1 - L.chunks[0].x0;
        var nextTab = (next && next.chunks && next.chunks.length >= 2) || (next && makeChunks(next, theta, H).length >= 2) || (next2 && makeChunks(next2, theta, H).length >= 2);
        if (w < bw * 0.65 && nextTab) cur.lines.push(L);
        else if (w < bw * 0.65 && i === lines.length - 1) cur.lines.push(L);
        else cur = null;
      } else cur = null;
    }
    blocks = blocks.filter(function (b) { return b.lines.filter(function (q) { return q.chunks.length >= 2; }).length >= 2; });
    // trim edge lines that do not fit the columns of the rest (e.g. "Account: 123   Period: Nov" above a table)
    blocks.forEach(function (b) {
      for (var side = 0; side < 2; side++) {
        for (var tries = 0; tries < 3 && b.lines.length > 3; tries++) {
          var edge = side === 0 ? b.lines[0] : b.lines[b.lines.length - 1];
          var rest = side === 0 ? b.lines.slice(1) : b.lines.slice(0, -1);
          var nb = side === 0 ? rest[0] : rest[rest.length - 1];
          var gap = Math.abs(nb.cy - edge.cy);
          var xa = Math.min.apply(null, rest.map(function (q) { return q.chunks[0].x0; })), xb = Math.max.apply(null, rest.map(function (q) { return q.chunks[q.chunks.length - 1].x1; }));
          var cols = findColumns(rest, xa, xb, H);
          if (!cols) break;
          var cross = 0;
          edge.chunks.forEach(function (ch) {
            var touched = cols.filter(function (cl) { return overlap(ch.x0, ch.x1, cl.a, cl.b) > H * 0.3; }).length;
            if (touched > 1) cross++;
          });
          var outside = edge.chunks.some(function (ch) { return ch.x1 > xb + H * 2 || ch.x0 < xa - H * 2; });
          if ((cross && (gap > pitch * 1.25 || cross / edge.chunks.length >= 0.5)) || (outside && gap > pitch * 1.25) || edge.chunks.length === 1) {
            if (side === 0) b.lines.shift(); else b.lines.pop();
          } else break;
        }
      }
    });
    return blocks;
  }

  /* ======================= text clean-up & numbers ======================= */
  var BN = '০১২৩৪৫৬৭৮৯', AR = '٠١٢٣٤٥٦٧٨٩', FA = '۰۱۲۳۴۵۶۷۸۹', DV = '०१२३४५६७८९';
  function toAsciiDigits(s) {
    return String(s).replace(/[০-৯٠-٩۰-۹०-९]/g, function (ch) {
      var i = BN.indexOf(ch); if (i < 0) i = AR.indexOf(ch); if (i < 0) i = FA.indexOf(ch); if (i < 0) i = DV.indexOf(ch); return String(i);
    });
  }
  E.toAsciiDigits = toAsciiDigits;

  function cleanText(t) {
    return String(t || '').replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/[​﻿]/g, '').trim();
  }
  E.cleanText = cleanText;

  /** Fix typical OCR mistakes inside numbers: O→0, l/I/|→1, and spaces inside numbers */
  E.fixOcrNumber = function (t) {
    var s = String(t);
    if (!/\d/.test(s)) return s;
    var letters = (s.match(/[A-Za-z]/g) || []).length, digits = (s.match(/\d/g) || []).length;
    if (letters > 2 || digits < 2 || letters >= digits) return s;
    if (!/^[\s\d.,:\/\-+()%$€£₹৳OoIl|SB]+$/.test(s)) return s;
    s = s.replace(/(?<=[\d.,])[Oo]|[Oo](?=[\d.,])/g, '0').replace(/(?<=[\d.,])[Il|]|[Il|](?=[\d.,])/g, '1');
    s = s.replace(/(\d) (?=\d{3}\b)/g, '$1,').replace(/(\d)\s+([.,])\s*(\d)/g, '$1$2$3');
    return s;
  };

  /** Parse a cell as a number for Excel. Returns {v, fmt} or null. Long ids / leading zeros stay text. */
  E.parseNumber = function (t) {
    var s = toAsciiDigits(String(t).trim()).replace(/−/g, '-');
    if (!s || s.length > 30) return null;
    var neg = false, pctv = false, cur = '';
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1).trim(); }
    if (/^-/.test(s)) { neg = !neg; s = s.slice(1).trim(); } else if (/^\+/.test(s)) s = s.slice(1).trim();
    var m = s.match(/^([$€£¥₹৳]|Tk\.?|BDT|USD|Rs\.?)\s?/i);
    if (m) { cur = m[1]; s = s.slice(m[0].length); }
    if (/^-/.test(s)) { neg = !neg; s = s.slice(1); }
    m = s.match(/\s?([$€£¥₹৳]|Tk\.?|BDT)$/i);
    if (m && !cur) { cur = m[1]; s = s.slice(0, s.length - m[0].length); }
    if (/%$/.test(s)) { pctv = true; s = s.slice(0, -1).trim(); }
    if (/-$/.test(s) && !neg) { neg = true; s = s.slice(0, -1); }
    if (/\s(Dr|DR)$/.test(s)) { s = s.replace(/\s(Dr|DR)$/, ''); }
    if (!/^(\d{1,3}(,\d{3})+|\d{1,3}(,\d{2})+,\d{3}|\d+)(\.\d+)?$/.test(s)) {
      // European style 1.234,56
      if (/^\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
      else return null;
    }
    var intPart = s.split('.')[0].replace(/,/g, '');
    if (intPart.length > 1 && intPart[0] === '0') return null;          // leading zero: ids, phone numbers
    if (intPart.replace(/^0+/, '').length > 15) return null;              // too long for Excel precision
    if (!/[.,]/.test(s) && intPart.length >= 9 && !cur) return null;      // long plain digit strings are usually ids
    var v = parseFloat(s.replace(/,/g, ''));
    if (!isFinite(v)) return null;
    if (neg) v = -v;
    var dec = (s.split('.')[1] || '').length, thousands = /,/.test(s);
    var base = (thousands ? '#,##0' : '0') + (dec ? '.' + '0'.repeat(dec) : '');
    var fmt;
    if (pctv) { v = v / 100; fmt = base + '%'; }
    else if (cur && /^[$€£¥₹৳]$/.test(cur)) fmt = '"' + cur + '"' + base;
    else if (cur) fmt = '"' + cur + ' "' + base;
    else fmt = base;
    if (/^\(.*\)$/.test(String(t).trim()) && !pctv) fmt = fmt + ';(' + fmt + ')';
    return { v: v, fmt: fmt };
  };

  /* ======================= page analysis ======================= */

  /**
   * @param p {words, segments, width, height, textH, isOcr, region}
   * @param opts {detect:'auto'|'page', joinWrapped, lineBreaks, fixNumbers}
   */
  E.analyzePage = function (p, opts) {
    opts = opts || {};
    var words = p.words.slice();
    var region = p.region;
    var segs = p.segments || { h: [], v: [] };
    if (region) {
      words = words.filter(function (w) { var cx = (w.x0 + w.x1) / 2, cy = (w.y0 + w.y1) / 2; return cx >= region.x0 && cx <= region.x1 && cy >= region.y0 && cy <= region.y1; });
      segs = {
        h: segs.h.filter(function (s) { return s.y >= region.y0 - 2 && s.y <= region.y1 + 2 && s.x1 > region.x0 && s.x0 < region.x1; })
          .map(function (s) { return Object.assign({}, s, { x0: Math.max(s.x0, region.x0), x1: Math.min(s.x1, region.x1) }); }),
        v: segs.v.filter(function (s) { return s.x >= region.x0 - 2 && s.x <= region.x1 + 2 && s.y1 > region.y0 && s.y0 < region.y1; })
          .map(function (s) { return Object.assign({}, s, { y0: Math.max(s.y0, region.y0), y1: Math.min(s.y1, region.y1) }); })
      };
    }
    if (opts.fixNumbers !== false && p.isOcr) words.forEach(function (w) { w.t = E.fixOcrNumber(w.t); });
    var H = median(words.map(function (w) { return w.y1 - w.y0; })) || p.textH || 12;
    var tol = Math.max(2, (p.textH || H) * 0.25);
    var merged = E.mergeSegments(segs, tol);
    var tables = [];
    var lat = E.findLattices(merged, tol, H * 3, H * 1.2);
    var usedSet = new Set();
    lat.forEach(function (L) {
      if (L.xs.length < 3) return; // a single column box (zebra rows, frame) – let the stream logic handle it
      var inside = words.filter(function (w) { var cx = (w.x0 + w.x1) / 2, cy = (w.y0 + w.y1) / 2; return cx >= L.box.x0 && cx <= L.box.x1 && cy >= L.box.y0 && cy <= L.box.y1; });
      if (!inside.length) return;
      // sanity: text must not be cut by inner verticals too often (that would be a chart or a form, not a table)
      var cut = 0;
      inside.forEach(function (w) { for (var i = 1; i < L.xs.length - 1; i++) if (w.x0 < L.xs[i] - tol && w.x1 > L.xs[i] + tol) { cut++; break; } });
      if (cut > inside.length * 0.25) return;
      var res = E.buildLattice(L, inside, tol, opts);
      if (res.table.rows * res.table.cols < 2) return;
      E.dropEmpty(res.table);
      if (res.table.rows < 1 || res.table.cols < 1) return;
      res.used.forEach(function (w) { usedSet.add(w); });
      tables.push(res.table);
    });
    if (opts.detect === 'page' && tables.length) {
      return finish(tables);
    }
    var rest = words.filter(function (w) {
      if (usedSet.has(w)) return false;
      var cx = (w.x0 + w.x1) / 2, cy = (w.y0 + w.y1) / 2;
      return !tables.some(function (t) { return cx >= t.box.x0 && cx <= t.box.x1 && cy >= t.box.y0 && cy <= t.box.y1; });
    });
    var theta = (p.isOcr ? 0.7 : 0.5) * H;
    var lines = groupLines(rest);
    var blocks;
    if (opts.detect === 'page' || region) {
      lines.forEach(function (L) { L.chunks = makeChunks(L, theta, H); });
      blocks = lines.length ? [{ lines: lines }] : [];
    } else blocks = findBlocks(lines, H, theta);
    blocks.forEach(function (b) {
      var bx0 = Math.min.apply(null, b.lines.map(function (q) { return q.chunks[0].x0; })), bx1 = Math.max.apply(null, b.lines.map(function (q) { return q.chunks[q.chunks.length - 1].x1; }));
      var by0 = b.lines[0].y0, by1 = b.lines[b.lines.length - 1].y1;
      var rules = merged.h.filter(function (s) {
        return s.y > by0 - H * 0.5 && s.y < by1 + H * 0.5 && overlap(s.x0, s.x1, bx0, bx1) > 0.6 * (bx1 - bx0);
      });
      // only rules that fall between text lines are row separators
      rules = rules.filter(function (s) { return !b.lines.some(function (L) { return s.y > L.cy - L.h * 0.3 && s.y < L.cy + L.h * 0.3; }); });
      var tb = E.buildStream(b.lines, H, theta, opts, rules);
      if (tb && tb.cols >= 2 && tb.rows >= 2) tables.push(tb);
      else if (tb && (opts.detect === 'page' || region) && tb.rows >= 1) tables.push(tb);
    });
    if (!tables.length && (opts.detect === 'page' || region) && lines.length) {
      // nothing table-like: one column, one row per line
      var cells = lines.map(function (L, i) { return { r: i, c: 0, rs: 1, cs: 1, t: cleanText(wordsToText(L.words, false)) }; });
      var one = { rows: lines.length, cols: 1, cells: cells, box: region || { x0: 0, y0: 0, x1: p.width, y1: p.height }, mode: 'text' };
      E.rebuild(one); tables.push(one);
    }
    return finish(tables);
  };
  function finish(tables) {
    tables.sort(function (a, b) { return a.box.y0 - b.box.y0 || a.box.x0 - b.box.x0; });
    tables.forEach(function (t) {
      t.cells.forEach(function (a) { a.t = cleanText(a.t); });
      if (t.mode === 'stream') E.dropNoiseRows(t);
      t.lowConf = t.cells.filter(function (a) { return a.t && a.conf != null && a.conf < 70; }).length;
    });
    return tables;
  }

  /** Boxes for every grid position (also empty ones) so missing text can be OCR'd again. */
  E.cellBoxes = function (tb) {
    var g = E.grid(tb), R = tb.rows, C = tb.cols, r, c;
    if (tb.mode === 'lattice' && tb.xs && tb.ys) return null; // lattice cells carry their own box
    var cx0 = [], cx1 = [], ry0 = [], ry1 = [];
    for (c = 0; c < C; c++) { cx0.push(Infinity); cx1.push(-Infinity); }
    for (r = 0; r < R; r++) { ry0.push(Infinity); ry1.push(-Infinity); }
    tb.cells.forEach(function (a) {
      if (!a.box) return;
      if (a.cs === 1) { cx0[a.c] = Math.min(cx0[a.c], a.box.x0); cx1[a.c] = Math.max(cx1[a.c], a.box.x1); }
      ry0[a.r] = Math.min(ry0[a.r], a.box.y0); ry1[a.r + a.rs - 1] = Math.max(ry1[a.r + a.rs - 1], a.box.y1);
    });
    for (c = 0; c < C; c++) if (!isFinite(cx0[c])) return null;
    for (r = 0; r < R; r++) if (!isFinite(ry0[r])) return null;
    // widen columns into the gaps between them
    var X0 = [], X1 = [];
    for (c = 0; c < C; c++) {
      X0.push(c === 0 ? cx0[c] - 4 : (cx1[c - 1] + cx0[c]) / 2);
      X1.push(c === C - 1 ? cx1[c] + 4 : (cx1[c] + cx0[c + 1]) / 2);
    }
    var out = [];
    for (r = 0; r < R; r++) { out.push([]); for (c = 0; c < C; c++) out[r].push({ x0: X0[c], x1: X1[c], y0: ry0[r] - 3, y1: ry1[r] + 3 }); }
    return out;
  };

  /**
   * Second OCR pass: read again every cell that is empty but has ink, or whose confidence is low.
   * recognize(img, psm) must resolve to {text, conf}; img = {gray, w, h} (8-bit gray), psm = Tesseract page-seg mode.
   */
  E.refineTables = async function (tables, P, recognize, opts) {
    opts = opts || {};
    var jobs = [], limit = opts.limit || 250;
    tables.forEach(function (tb) {
      var g = E.grid(tb), boxes = E.cellBoxes(tb);
      tb.cells.forEach(function (a) {
        var box = a.box && tb.mode === 'lattice' ? a.box : (boxes ? (function () {
          var b0 = boxes[a.r][a.c], b1 = boxes[a.r + a.rs - 1][a.c + a.cs - 1];
          return { x0: b0.x0, y0: b0.y0, x1: b1.x1, y1: b1.y1 };
        })() : a.box);
        if (!box) return;
        var inset = tb.mode === 'lattice' ? 3 : 0;
        var empty = !a.t;
        if (empty) {
          var ink = E.inkRatio(P.ocrBin, P.w, P.h, box, inset);
          if (ink < 0.004) return;
          jobs.push({ a: a, tb: tb, box: box, why: 'empty', prio: 0 });
        } else if (tb.mode === 'lattice' && a.wbox && (function () {
          // text found, but there is more ink in the cell than the words cover (a word was missed)
          var ib = E.inkBBox(P.ocrBin, P.w, P.h, box, inset);
          return ib && (ib.x0 < a.wbox.x0 - P.textH * 1.2 || ib.x1 > a.wbox.x1 + P.textH * 1.2 || ib.y0 < a.wbox.y0 - P.textH * 0.9 || ib.y1 > a.wbox.y1 + P.textH * 0.9);
        })()) {
          jobs.push({ a: a, tb: tb, box: box, why: 'partial', prio: 0.5 });
        } else if (a.conf != null && a.conf < (opts.minConf || 72)) {
          jobs.push({ a: a, tb: tb, box: a.box && tb.mode !== 'lattice' ? a.box : box, why: 'low', prio: 1 + a.conf / 100 });
        }
      });
    });
    jobs.sort(function (p, q) { return p.prio - q.prio; });
    jobs = jobs.slice(0, limit);
    var fixed = 0;
    for (var i = 0; i < jobs.length; i++) {
      var j = jobs[i];
      if (opts.onProgress) opts.onProgress(i + 1, jobs.length);
      var inset = j.tb.mode === 'lattice' ? 3 : 0;
      var b = E.inkBBox(P.ocrBin, P.w, P.h, j.box, inset);
      if (!b || (b.x1 - b.x0) * (b.y1 - b.y0) < 12) continue;
      var hgt = b.y1 - b.y0;
      var mode = hgt > P.textH * 1.9 ? 'block' : 'line';
      var res = null, psm = mode === 'block' ? '6' : '7';
      try {
        res = await recognize(E.cropForOcr(P, b, 'gray', 1), psm);
        if (!res || res.conf < 80) {
          var alt = await recognize(E.cropForOcr(P, b, 'bin', 2), psm);
          if (alt && alt.text && alt.text.trim() && (!res || alt.conf > res.conf)) res = alt;
        }
      } catch (e) { continue; }
      if (!res) continue;
      var t = cleanText((res.text || '').replace(/\n+/g, j.tb.lineBreaks ? '\n' : ' '));
      if (opts.fixNumbers !== false) t = t.split(' ').map(E.fixOcrNumber).join(' ');
      if (!t || (/^[^\p{L}\p{N}]{1,2}$/u.test(t) && res.conf < 50)) continue;
      if (j.why === 'empty' && res.conf >= 30) { j.a.t = t; j.a.conf = res.conf; fixed++; }
      else if (j.why === 'low' && res.conf > j.a.conf + 8) { j.a.t = t; j.a.conf = res.conf; fixed++; }
      else if (j.why === 'partial' && res.conf >= 55 && t.replace(/\s/g, '').length > j.a.t.replace(/\s/g, '').length) { j.a.t = t; j.a.conf = Math.min(j.a.conf, res.conf); fixed++; }
    }
    tables.forEach(E.harmonizeDigits);
    tables.forEach(function (tb) { tb.lowConf = tb.cells.filter(function (a) { return a.t && a.conf != null && a.conf < 70; }).length; });
    return fixed;
  };

  /** In a column written with Bangla digits, OCR sometimes reads ৪ as 8 or ০ as 0: make the column consistent. */
  E.harmonizeDigits = function (tb) {
    var g = E.grid(tb);
    for (var c = 0; c < tb.cols; c++) {
      var bn = 0, ascii = 0, list = [];
      for (var r = 0; r < tb.rows; r++) {
        var a = g[r][c]; if (a.r !== r || a.c !== c || !a.t) continue;
        if (/[০-৯]/.test(a.t)) bn++; else if (/^[\d.,\s\-()%]+$/.test(a.t)) { ascii++; list.push(a); }
      }
      if (bn >= 2 && bn >= ascii * 2) list.forEach(function (a) { a.t = a.t.replace(/\d/g, function (d) { return d === '8' ? '৪' : BN[+d]; }); }); // ৪ looks like 8
    }
    return tb;
  };

  /** Drop rows that are only OCR noise (one or two stray characters with low confidence). */
  E.dropNoiseRows = function (tb) {
    var g;
    for (var r = tb.rows - 1; r >= 0 && tb.rows > 1; r--) {
      g = E.grid(tb);
      var txt = '', low = true, own = 0;
      for (var c = 0; c < tb.cols; c++) { var a = g[r][c]; if (a.r === r && a.c === c && a.t) { txt += a.t; own++; if (a.conf == null || a.conf >= 60) low = false; } }
      if (own && txt.replace(/\s/g, '').length <= 2 && low) E.deleteRow(tb, r);
    }
    return tb;
  };

  /** Join tables that continue on the next page (same column count; repeated header removed) */
  E.joinTables = function (list) {
    if (!list.length) return [];
    var out = [];
    list.forEach(function (t) {
      var prev = out[out.length - 1];
      if (prev && prev.cols === t.cols) {
        var pg = E.grid(prev), tg = E.grid(t);
        var headerSame = true;
        for (var c = 0; c < t.cols; c++) if ((pg[0][c].t || '').toLowerCase() !== (tg[0][c].t || '').toLowerCase()) { headerSame = false; break; }
        var start = headerSame ? 1 : 0, off = prev.rows - start;
        t.cells.forEach(function (a) {
          if (a.r < start) return;
          prev.cells.push({ r: a.r + off, c: a.c, rs: a.rs, cs: a.cs, t: a.t, conf: a.conf });
        });
        prev.rows += t.rows - start; prev._g = null; E.rebuild(prev);
        prev.pages = (prev.pages || [prev.page]).concat([t.page]);
      } else {
        var copy = JSON.parse(JSON.stringify({ rows: t.rows, cols: t.cols, cells: t.cells.map(function (a) { return { r: a.r, c: a.c, rs: a.rs, cs: a.cs, t: a.t, conf: a.conf }; }), page: t.page, mode: t.mode }));
        E.rebuild(copy); out.push(copy);
      }
    });
    return out;
  };

  /** 2-D array of strings (merged cells: text in the top-left, others empty) */
  E.toMatrix = function (tb) {
    var g = E.grid(tb), m = [];
    for (var r = 0; r < tb.rows; r++) { var row = []; for (var c = 0; c < tb.cols; c++) { var a = g[r][c]; row.push(a.r === r && a.c === c ? a.t : ''); } m.push(row); }
    return m;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = E;
  else root.TableEngine = E;
})(typeof self !== 'undefined' ? self : this);
