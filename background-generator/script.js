/* Background Generator. Everything happens in the browser.
   A design is built once as a "scene" (a list of paths with fills or strokes, in output pixels). The same scene is then drawn on a canvas
   (preview, JPG, PNG) or written as SVG or EPS, so all formats match.
   Patterns and stripes always fit a whole number of repeats, so the picture can be tiled without a visible edge. */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ colours */
  const PALETTES = ['0f172a 1e3a8a 3b82f6 93c5fd eff6ff', '2d1b69 6d28d9 a78bfa f0abfc fdf4ff', '7c2d12 ea580c fb923c fed7aa fff7ed', '064e3b 059669 6ee7b7 d1fae5 fefce8', '831843 db2777 f9a8d4 fce7f3 fff1f2',
    '264653 2a9d8f e9c46a f4a261 e76f51', '003049 d62828 f77f00 fcbf49 eae2b7', 'cdb4db ffc8dd ffafcc bde0fe a2d2ff', 'ccd5ae e9edc9 fefae0 faedcd d4a373', '606c38 283618 fefae0 dda15e bc6c25',
    '8ecae6 219ebc 023047 ffb703 fb8500', 'f4f1de e07a5f 3d405b 81b29a f2cc8f', '0d1b2a 1b263b 415a77 778da9 e0e1dd', 'ff99c8 fcf6bd d0f4de a9def9 e4c1f9', '335c67 fff3b0 e09f3e 9e2a2b 540b0e',
    '10002b 3c096c 7b2cbf c77dff e0aaff', '22223b 4a4e69 9a8c98 c9ada7 f2e9e4', '006d77 83c5be edf6f9 ffddd2 e29578', 'f72585 7209b7 3a0ca3 4361ee 4cc9f0', '132a13 31572c 4f772d 90a955 ecf39e',
    'fff8f0 f3d9b1 c29979 a22522 2b2118', '1a1a2e 16213e 0f3460 e94560 f5f5f5', 'e8f1f2 b3efb2 7a9e7e 31493c 001a23', 'fafafa e5e5e5 a3a3a3 404040 171717'].map((s) => s.split(' ').map((c) => '#' + c));
  const hex = (h, s, l) => { // hsl to #rrggbb
    const f = (n) => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
    return '#' + f(0) + f(8) + f(4);
  };
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  function rng(seed) { // small repeatable random numbers (mulberry32)
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const pick = (list, r) => list[Math.floor(r() * list.length)];
  function randomColors(n, r) {
    let c;
    if (r() < 0.65) c = pick(PALETTES, r).slice();
    else {
      const h = r() * 360, step = pick([18, 28, 40, 150], r), dark = r() < 0.4;
      c = [0, 1, 2, 3, 4].map((i) => hex((h + step * (i % 3)) % 360, 0.5 + r() * 0.4, dark ? 0.12 + i * 0.13 : 0.92 - i * 0.12));
    }
    if (r() < 0.5) c.reverse();
    const at = Math.floor(r() * (c.length - n + 1));
    return c.slice(at, at + n);
  }

  /* ------------------------------------------------------------------ path helpers: a path is a list of ['M',x,y] ['L',x,y] ['C',x1,y1,x2,y2,x,y] ['Z'] */
  const poly = (...p) => p.map((q, i) => [i ? 'L' : 'M', q[0], q[1]]).concat([['Z']]);
  const rect = (x, y, w, h) => poly([x, y], [x + w, y], [x + w, y + h], [x, y + h]);
  const K = 0.5522847498;
  const oval = (x, y, a, b) => [['M', x + a, y], ['C', x + a, y + b * K, x + a * K, y + b, x, y + b], ['C', x - a * K, y + b, x - a, y + b * K, x - a, y], ['C', x - a, y - b * K, x - a * K, y - b, x, y - b], ['C', x + a * K, y - b, x + a, y - b * K, x + a, y], ['Z']];

  /* ------------------------------------------------------------------ designs */
  const PATTERNS = {
    dots: 'Dots', checks: 'Checks', grid: 'Grid', waves: 'Waves', zigzag: 'Zigzag', triangles: 'Triangles', diamonds: 'Diamonds', plus: 'Plus signs', rings: 'Rings', scales: 'Scales', petals: 'Petals', shapes: 'Mixed shapes'
  };
  function tiles(w, h, n) { // whole repeats both ways, with tiles as close to square as possible
    let best = null;
    for (let nx = Math.max(1, Math.round(n * 0.8)); nx <= Math.ceil(n * 1.25); nx++) {
      const ny = Math.max(1, Math.round((h * nx) / w)), off = Math.abs(Math.log((w / nx) / (h / ny))) + Math.abs(nx - n) * 0.004;
      if (!best || off < best.off) best = { nx, ny, off };
    }
    return { nx: best.nx, ny: best.ny, tx: w / best.nx, ty: h / best.ny };
  }
  function patternShapes(o, r) {
    const { w, h, colors } = o, out = [], c = colors.length > 1 ? colors.slice(1) : colors, t = tiles(w, h, o.count), { nx, ny, tx, ty } = t, s = o.size;
    const fill = (path, i) => out.push({ path, fill: { c: c[((i % c.length) + c.length) % c.length] } });
    const each = (f, pad) => { for (let j = -pad; j < ny + pad; j++) for (let i = -pad; i < nx + pad; i++) f(i * tx, j * ty, i, j); };
    const at = (i, j) => (((i % nx) + nx) % nx) + (((j % ny) + ny) % ny); // colour number that repeats with the picture
    switch (o.pattern) {
      case 'checks': each((x, y, i, j) => { fill(rect(x, y, tx / 2, ty / 2), at(i, j)); fill(rect(x + tx / 2, y + ty / 2, tx / 2, ty / 2), at(i, j)); }, 0); break;
      case 'grid': {
        const b = Math.max(1, tx * 0.3 * s);
        for (let i = 0; i <= nx; i++) fill(rect(i * tx - b / 2, 0, b, h), 0);
        for (let j = 0; j <= ny; j++) fill(rect(0, j * ty - b / 2, w, b), 1);
        break;
      }
      case 'waves': case 'zigzag':
        for (let j = -1; j <= ny * 2; j++) {
          const y = (j * ty) / 2 + ty / 4, a = ty * 0.17, p = [['M', -tx, y]];
          for (let i = -1; i <= nx; i++) {
            const x = i * tx;
            if (o.pattern === 'waves') p.push(['C', x + tx * 0.18, y - a * 1.7, x + tx * 0.32, y - a * 1.7, x + tx / 2, y], ['C', x + tx * 0.68, y + a * 1.7, x + tx * 0.82, y + a * 1.7, x + tx, y]);
            else p.push(['L', x + tx / 4, y - a], ['L', x + tx * 0.75, y + a], ['L', x + tx, y]);
          }
          out.push({ path: p, stroke: c[(((j % (ny * 2)) + ny * 2) % (ny * 2)) % c.length], width: ty * 0.42 * s });
        }
        break;
      case 'triangles': each((x, y, i, j) => { const k = 0.2 + s * 0.8, m = (1 - k) / 2; fill(poly([x + tx * m, y + ty * (1 - m)], [x + tx * (1 - m), y + ty * (1 - m)], [x + tx / 2, y + ty * m]), at(i, j)); }, 0); break;
      case 'diamonds': each((x, y, i, j) => { const k = (0.25 + s * 0.75) / 2, cx = x + tx / 2, cy = y + ty / 2; fill(poly([cx, cy - ty * k], [cx + tx * k, cy], [cx, cy + ty * k], [cx - tx * k, cy]), at(i, j)); }, 0); break;
      case 'plus': each((x, y, i, j) => [[0.25, 0.25], [0.75, 0.75]].forEach((q, n) => {
        const cx = x + tx * q[0], cy = y + ty * q[1], a = 0.08 + s * 0.15, b = a * 0.32, X = (v) => cx + v * tx, Y = (v) => cy + v * ty;
        fill(poly([X(-b), Y(-a)], [X(b), Y(-a)], [X(b), Y(-b)], [X(a), Y(-b)], [X(a), Y(b)], [X(b), Y(b)], [X(b), Y(a)], [X(-b), Y(a)], [X(-b), Y(b)], [X(-a), Y(b)], [X(-a), Y(-b)], [X(-b), Y(-b)]), at(i, j) + n);
      }), 0); break;
      case 'rings': each((x, y) => [0.48, 0.36, 0.24, 0.12].forEach((q, n) => out.push({ path: oval(x + tx / 2, y + ty / 2, tx * q, ty * q), stroke: c[n % c.length], width: tx * 0.09 * s })), 0); break;
      case 'scales':
        for (let j = -2; j <= ny * 2; j++) for (let i = -1; i <= nx; i++) {
          const x = i * tx + (((j % 2) + 2) % 2 ? tx / 2 : 0) + tx / 2, y = (j * ty) / 2;
          [0.5, 0.5 - 0.17 * s, 0.5 - 0.34 * s, 0.5 - 0.48 * s].forEach((q, n) => out.push({ path: oval(x, y, tx * q, ty * q), fill: { c: colors[n % colors.length] } }));
        }
        break;
      case 'petals': each((x, y, i, j) => {
        const k = 0.12 + s * 0.22, leaf = (ax, ay, bx, by, px, py) => [['M', ax, ay], ['C', ax + (bx - ax) * 0.25 + px, ay + (by - ay) * 0.25 + py, ax + (bx - ax) * 0.75 + px, ay + (by - ay) * 0.75 + py, bx, by], ['C', ax + (bx - ax) * 0.75 - px, ay + (by - ay) * 0.75 - py, ax + (bx - ax) * 0.25 - px, ay + (by - ay) * 0.25 - py, ax, ay], ['Z']];
        fill(leaf(x, y, x + tx, y, 0, ty * k), at(i, j)); fill(leaf(x, y, x, y + ty, tx * k, 0), at(i, j) + 1);
        if (j === ny - 1) fill(leaf(x, y + ty, x + tx, y + ty, 0, ty * k), at(i, 0)); // the half that belongs to the next repeat
        if (i === nx - 1) fill(leaf(x + tx, y, x + tx, y + ty, tx * k, 0), at(0, j) + 1);
      }, 0); break;
      case 'shapes': each((x, y) => {
        const kind = Math.floor(r() * 5), n = Math.floor(r() * c.length), turn = Math.floor(r() * 4);
        if (c.length > 1 && r() < 0.6) fill(rect(x, y, tx, ty), n + 1);
        const P = (u, v) => { for (let q = 0; q < turn; q++) [u, v] = [1 - v, u]; return [x + u * tx, y + v * ty]; }, C = (a, b, d) => ['C', ...a, ...b, ...d];
        if (kind === 0) fill(oval(x + tx / 2, y + ty / 2, tx * 0.5 * s, ty * 0.5 * s), n);
        else if (kind === 1) fill([['M', ...P(0, 0)], ['L', ...P(1, 0)], C(P(1, K), P(K, 1), P(0, 1)), ['Z']], n);
        else if (kind === 2) fill([['M', ...P(0, 0)], C(P(0, 0.5 * 1.3333), P(1, 0.5 * 1.3333), P(1, 0)), ['Z']], n);
        else if (kind === 3) fill(poly(P(0, 0), P(1, 0), P(0, 1)), n);
        else fill(poly(P(0, 0), P(0.5, 0), P(0.5, 1), P(0, 1)), n);
      }, 0); break;
      default: each((x, y, i, j) => { fill(oval(x + tx * 0.25, y + ty * 0.25, tx * 0.24 * s, ty * 0.24 * s), at(i, j)); fill(oval(x + tx * 0.75, y + ty * 0.75, tx * 0.24 * s, ty * 0.24 * s), at(i, j) + 1); }, 0);
    }
    return out;
  }
  function stripeShapes(o, r) {
    const { w, h, colors } = o, out = [], n = colors.length, dir = o.direction;
    const cuts = []; let sum = 0; // where each colour starts inside one repeat (0 to 1)
    const wide = colors.map(() => (o.uneven ? 0.25 + r() * 1.5 : 1)), all = wide.reduce((a, b) => a + b, 0);
    wide.forEach((v) => { cuts.push(sum / all); sum += v; });
    const nx = dir === 'h' ? 0 : Math.max(1, o.count), t = tiles(w, h, Math.max(1, o.count)), ny = dir === 'v' ? 0 : dir === 'h' ? Math.max(1, Math.round((o.count * h) / Math.max(w, h))) : t.ny, NX = nx && ny ? t.nx : nx;
    // The first colour is the canvas. Every other colour is painted from its own start to the end of the repeat, so no hairline shows between neighbours.
    for (let k = -ny - 1; k <= NX + ny + 1; k++) for (let i = 1; i < n; i++) {
      const a = k + cuts[i], b = k + 1, col = { c: colors[i] };
      if (!ny) { if (k >= 0 && k < NX) out.push({ path: rect((a * w) / NX, 0, ((b - a) * w) / NX, h), fill: col }); }
      else if (!NX) { if (k >= 0 && k < ny) out.push({ path: rect(0, (a * h) / ny, w, ((b - a) * h) / ny), fill: col }); }
      else { // slanted: the line where x*NX/w + y*ny/h = a (or minus, for the other direction)
        const x = (v, y) => ((v + (dir === 'd2' ? -1 : 1) * ny * y) * w) / NX, top = 0, low = 1;
        if (Math.max(x(b, top), x(b, low)) <= 0 || Math.min(x(a, top), x(a, low)) >= w) continue;
        out.push({ path: poly([x(a, top), 0], [x(b, top), 0], [x(b, low), h], [x(a, low), h]), fill: col });
      }
    }
    return out;
  }
  function gradientShapes(o, r) {
    const { w, h, colors } = o, stops = colors.map((c, i) => ({ c, a: 1, at: colors.length > 1 ? i / (colors.length - 1) : 0 })), box = rect(0, 0, w, h);
    if (o.style === 'radial') return [{ path: box, fill: { rad: [w / 2, h / 2, Math.hypot(w, h) / 2], stops } }];
    if (o.style === 'soft') {
      const big = Math.max(w, h), list = [];
      for (let i = 0; i < colors.length * 3; i++) {
        const c = colors[(i + 1) % colors.length], x = r() * w, y = r() * h;
        list.push({ path: box, fill: { rad: [x, y, big * (0.4 + r() * 0.4)], stops: [0, 0.25, 0.5, 0.75, 1].map((at) => ({ c, at, a: 0.95 * Math.pow(1 - at, 2) * (1 + 2 * at) })) } }); // eased, so no rim shows
      }
      return list;
    }
    const a = (o.angle * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a), half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2; // same as CSS: 0 is up, 90 is right
    return [{ path: box, fill: { lin: [w / 2 - dx * half, h / 2 - dy * half, w / 2 + dx * half, h / 2 + dy * half], stops } }];
  }
  function scene(o) {
    const r = rng(o.seed), base = { path: rect(0, 0, o.w, o.h), fill: { c: o.colors[0] } };
    const more = o.type === 'gradient' ? gradientShapes(o, r) : o.type === 'stripes' ? stripeShapes(o, r) : o.type === 'pattern' ? patternShapes(o, r) : [];
    return { w: o.w, h: o.h, shapes: [base].concat(more) };
  }

  /* ------------------------------------------------------------------ outputs */
  function draw(s, canvas, scale) {
    canvas.width = Math.max(1, Math.round(s.w * scale)); canvas.height = Math.max(1, Math.round(s.h * scale));
    const x = canvas.getContext('2d'); if (!x) throw new Error('canvas');
    x.scale(canvas.width / s.w, canvas.height / s.h);
    s.shapes.forEach((p) => {
      x.beginPath();
      p.path.forEach((c) => { if (c[0] === 'M') x.moveTo(c[1], c[2]); else if (c[0] === 'L') x.lineTo(c[1], c[2]); else if (c[0] === 'C') x.bezierCurveTo(c[1], c[2], c[3], c[4], c[5], c[6]); else x.closePath(); });
      if (p.stroke) { x.strokeStyle = p.stroke; x.lineWidth = p.width; x.stroke(); return; }
      const f = p.fill;
      if (f.c) x.fillStyle = f.c;
      else {
        const g = f.lin ? x.createLinearGradient(...f.lin) : x.createRadialGradient(f.rad[0], f.rad[1], 0, f.rad[0], f.rad[1], f.rad[2]);
        f.stops.forEach((q) => g.addColorStop(q.at, 'rgba(' + rgb(q.c).join(',') + ',' + q.a + ')'));
        x.fillStyle = g;
      }
      x.fill();
    });
    return canvas;
  }
  const num = (v) => String(Math.round(v * 100) / 100);
  function toSvg(s) {
    const defs = [];
    const body = s.shapes.map((p) => {
      const d = p.path.map((c) => c[0] + c.slice(1).map(num).join(' ')).join('');
      if (p.stroke) return '<path d="' + d + '" fill="none" stroke="' + p.stroke + '" stroke-width="' + num(p.width) + '"/>';
      const f = p.fill; let paint = f.c;
      if (!paint) {
        const id = 'g' + defs.length, stops = f.stops.map((q) => '<stop offset="' + num(q.at) + '" stop-color="' + q.c + '"' + (q.a < 1 ? ' stop-opacity="' + Math.round(q.a * 1000) / 1000 + '"' : '') + '/>').join('');
        defs.push(f.lin ? '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + num(f.lin[0]) + '" y1="' + num(f.lin[1]) + '" x2="' + num(f.lin[2]) + '" y2="' + num(f.lin[3]) + '">' + stops + '</linearGradient>'
          : '<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + num(f.rad[0]) + '" cy="' + num(f.rad[1]) + '" r="' + num(f.rad[2]) + '">' + stops + '</radialGradient>');
        paint = 'url(#' + id + ')';
      }
      return '<path d="' + d + '" fill="' + paint + '"/>';
    }).join('\n');
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + s.w + '" height="' + s.h + '" viewBox="0 0 ' + s.w + ' ' + s.h + '">\n' + (defs.length ? '<defs>' + defs.join('') + '</defs>\n' : '') + body + '\n</svg>\n';
  }
  function toEps(s) { // PostScript level 3; it has no see-through colours, so soft gradients are not offered as EPS
    const col = (c) => rgb(c).map((v) => Math.round((v / 255) * 10000) / 10000).join(' ');
    const op = { M: 'm', L: 'l', C: 'c', Z: 'h' };
    const body = s.shapes.map((p) => {
      const path = p.path.map((c) => c.slice(1).map(num).concat(op[c[0]]).join(' ')).join('\n');
      if (p.stroke) return path + '\n' + col(p.stroke) + ' setrgbcolor ' + num(p.width) + ' setlinewidth stroke';
      const f = p.fill;
      if (f.c) return path + '\n' + col(f.c) + ' setrgbcolor fill';
      const seg = f.stops.slice(1).map((q, i) => '<< /FunctionType 2 /Domain [0 1] /C0 [' + col(f.stops[i].c) + '] /C1 [' + col(q.c) + '] /N 1 >>');
      const fn = '<< /FunctionType 3 /Domain [0 1] /Functions [' + seg.join('\n') + '] /Bounds [' + f.stops.slice(1, -1).map((q) => Math.round(q.at * 10000) / 10000).join(' ') + '] /Encode [' + seg.map(() => '0 1').join(' ') + '] >>';
      const where = f.lin ? '/ShadingType 2 /Coords [' + f.lin.map(num).join(' ') + ']' : '/ShadingType 3 /Coords [' + [f.rad[0], f.rad[1], 0, f.rad[0], f.rad[1], f.rad[2]].map(num).join(' ') + ']';
      return 'gsave\n' + path + '\nclip newpath\n<< ' + where + ' /ColorSpace /DeviceRGB /Extend [true true] /Function ' + fn + ' >> shfill\ngrestore';
    }).join('\n');
    return '%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 ' + s.w + ' ' + s.h + '\n%%LanguageLevel: 3\n%%Pages: 1\n%%EndComments\n/m {moveto} bind def /l {lineto} bind def /c {curveto} bind def /h {closepath} bind def\n%%Page: 1 1\ngsave\n0 0 ' + s.w + ' ' + s.h + ' rectclip\n0 ' + s.h + ' translate 1 -1 scale\n' + body + '\ngrestore\nshowpage\n%%EOF\n';
  }

  window.BgGen = { scene, toSvg, toEps, draw, PATTERNS };

  /* ================================================================== the page */
  const $ = (id) => document.getElementById(id), root = $('bg');
  if (!root) return;
  const S = { type: 'gradient', style: 'linear', pattern: 'dots', direction: 'd1', uneven: false, seed: 7, colors: ['#4361ee', '#7209b7', '#f72585'] };
  Object.entries(PATTERNS).forEach(([k, v]) => $('bg-pattern').append(new Option(v, k)));

  function size() {
    const v = $('bg-size').value;
    if (v !== 'custom') { const p = v.split('x').map(Number); return { w: p[0], h: p[1] }; }
    const side = (el) => Math.min(8000, Math.max(100, Math.round(Number(el.value)) || 4000));
    return { w: side($('bg-w')), h: side($('bg-h')) };
  }
  const design = () => Object.assign({}, S, size(), { angle: Number($('bg-angle').value), count: Number($('bg-count').value), size: Number($('bg-fill').value) / 100 });

  let waiting = 0;
  function preview() { if (!waiting) waiting = requestAnimationFrame(() => { waiting = 0; const o = design(); draw(scene(o), $('bg-view'), Math.min(1, 1200 / Math.max(o.w, o.h))); }); }
  function sync() { // show only what the chosen kind of background needs
    root.querySelectorAll('[data-type]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.type === S.type)));
    root.querySelectorAll('[data-for]').forEach((el) => {
      let on = el.dataset.for.split(' ').includes(S.type);
      if (el.id === 'bg-anglebox') on = on && S.style === 'linear';
      if (el.id === 'bg-fillbox') on = on && S.pattern !== 'checks';
      el.hidden = !on;
    });
    $('bg-style').value = S.style; $('bg-pattern').value = S.pattern; $('bg-direction').value = S.direction; $('bg-uneven').checked = S.uneven;
    $('bg-custom').hidden = $('bg-size').value !== 'custom';
    const noEps = S.type === 'gradient' && S.style === 'soft', eps = $('bg-format').querySelector('[value=eps]');
    eps.disabled = noEps; if (noEps && $('bg-format').value === 'eps') $('bg-format').value = 'jpg';
    root.querySelectorAll('output').forEach((t) => { const el = $(t.htmlFor[0]); t.textContent = el.value + (el.dataset.unit || ''); });
    const many = Number($('bg-many').value);
    $('bg-save').textContent = many > 1 ? 'Download ' + many + ' designs' : 'Download';
    $('bg-manynote').hidden = many < 2;
    colors(); preview();
  }
  function colors() {
    const n = S.type === 'solid' ? 1 : S.colors.length, box = $('bg-colors');
    box.replaceChildren(...S.colors.slice(0, n).map((c, i) => {
      const wrap = document.createElement('span'), el = document.createElement('input'); wrap.className = 'bg-color';
      el.type = 'color'; el.value = c; el.setAttribute('aria-label', 'Colour ' + (i + 1));
      el.addEventListener('input', () => { S.colors[i] = el.value; preview(); });
      wrap.append(el);
      if (n > 2) { const x = document.createElement('button'); x.type = 'button'; x.textContent = '\u00d7'; x.setAttribute('aria-label', 'Remove colour ' + (i + 1)); x.addEventListener('click', () => { S.colors.splice(i, 1); sync(); }); wrap.append(x); }
      return wrap;
    }));
    if (S.type !== 'solid' && n < 5) { const add = document.createElement('button'); add.type = 'button'; add.className = 'bg-add'; add.textContent = '+'; add.setAttribute('aria-label', 'Add a colour'); add.addEventListener('click', () => { S.colors.push(randomColors(1, Math.random)[0]); sync(); }); box.append(add); }
  }
  function shuffle(o, r) { // a new look of the same kind
    const next = { seed: Math.floor(r() * 4294967296), colors: randomColors(o.type === 'solid' ? 2 : 2 + Math.floor(r() * 3), r) };
    if (o.type === 'gradient') { next.style = pick(['linear', 'linear', 'radial', 'soft', 'soft'], r); next.angle = Math.floor(r() * 24) * 15; }
    if (o.type === 'stripes') { next.direction = pick(['v', 'h', 'd1', 'd2'], r); next.uneven = r() < 0.4; next.count = 3 + Math.floor(r() * 14); }
    if (o.type === 'pattern') { next.pattern = pick(Object.keys(PATTERNS), r); next.count = 4 + Math.floor(r() * 10); next.size = 0.45 + Math.floor(r() * 11) * 0.05; }
    return Object.assign({}, o, next);
  }
  function use(o) {
    say('');
    ['style', 'pattern', 'direction', 'uneven', 'seed', 'colors'].forEach((k) => { S[k] = o[k]; });
    $('bg-angle').value = o.angle; $('bg-count').value = o.count; $('bg-fill').value = Math.round(o.size * 100); sync();
  }

  root.querySelectorAll('[data-type]').forEach((b) => b.addEventListener('click', () => { S.type = b.dataset.type; sync(); }));
  [['bg-style', 'style'], ['bg-pattern', 'pattern'], ['bg-direction', 'direction']].forEach(([id, k]) => $(id).addEventListener('change', (e) => { S[k] = e.target.value; sync(); }));
  $('bg-uneven').addEventListener('change', (e) => { S.uneven = e.target.checked; sync(); });
  ['bg-angle', 'bg-count', 'bg-fill'].forEach((id) => $(id).addEventListener('input', () => { root.querySelectorAll('output').forEach((t) => { const el = $(t.htmlFor[0]); t.textContent = el.value + (el.dataset.unit || ''); }); preview(); }));
  ['bg-size', 'bg-w', 'bg-h', 'bg-format', 'bg-many'].forEach((id) => $(id).addEventListener('change', sync));
  $('bg-random').addEventListener('click', () => use(shuffle(design(), Math.random)));

  /* ------------------------------------------------------------------ download */
  function say(t, bad) { const n = $('bg-note'); n.textContent = t; n.hidden = !t; n.className = 'sm-note' + (bad ? ' bad' : ''); }
  function file(o, format) {
    const s = scene(o);
    if (format === 'svg') return Promise.resolve(new Blob([toSvg(s)], { type: 'image/svg+xml' }));
    if (format === 'eps') return Promise.resolve(new Blob([toEps(s)], { type: 'application/postscript' }));
    const c = draw(s, document.createElement('canvas'), 1);
    return new Promise((ok, no) => c.toBlob((b) => { c.width = c.height = 0; if (b) ok(b); else no(new Error('size')); }, format === 'png' ? 'image/png' : 'image/jpeg', 0.95));
  }
  function save(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  let zipJob = null;
  const zipLib = () => zipJob || (zipJob = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'; s.onload = ok; s.onerror = () => { zipJob = null; no(new Error('net')); }; document.head.append(s); }));
  $('bg-save').addEventListener('click', async () => {
    const btn = $('bg-save'), many = Number($('bg-many').value), format = $('bg-format').value, o = design(), label = o.type === 'pattern' ? 'pattern' : o.type;
    btn.disabled = true; say('');
    try {
      if (many < 2) save(await file(o, format), label + '-background.' + format);
      else {
        await zipLib();
        const zip = new window.JSZip(), seen = new Set();
        for (let i = 1; i <= many; i++) {
          btn.textContent = 'Making ' + i + ' of ' + many + '…';
          let one, tries = 0;
          do { one = i === 1 ? o : shuffle(o, Math.random); if (format === 'eps' && one.style === 'soft') one.style = 'radial'; } while (seen.has(one.colors.join() + one.pattern + one.style) && ++tries < 20);
          seen.add(one.colors.join() + one.pattern + one.style);
          zip.file(label + '-' + String(i).padStart(3, '0') + '.' + format, await file(one, format));
          await new Promise((r) => setTimeout(r)); // lets the page breathe
        }
        btn.textContent = 'Packing…';
        save(await zip.generateAsync({ type: 'blob', compression: format === 'svg' || format === 'eps' ? 'DEFLATE' : 'STORE' }), label + '-backgrounds.zip');
      }
      say('Downloaded.');
    } catch (e) {
      say(e.message === 'net' ? 'A part of this tool could not be loaded. Check your internet connection and try again.' : 'Your device could not make a picture this large. Choose a smaller size, or SVG.', true);
    }
    btn.disabled = false; sync();
  });

  sync();
})();
