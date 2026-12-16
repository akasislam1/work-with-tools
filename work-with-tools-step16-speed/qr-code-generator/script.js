'use strict';
/* ==========================================================================
   QR Code encoder (ISO/IEC 18004). Written for Work With Tools.
   Supports versions 1-40, error correction L/M/Q/H, numeric / alphanumeric /
   byte (UTF-8) modes, automatic mask selection and error-correction boost.
   ========================================================================== */
const QR = (function () {
  'use strict';

  const ECL = {
    L: { ordinal: 0, formatBits: 1 },
    M: { ordinal: 1, formatBits: 0 },
    Q: { ordinal: 2, formatBits: 3 },
    H: { ordinal: 3, formatBits: 2 }
  };
  const ECL_ORDER = ['L', 'M', 'Q', 'H'];

  const ECC_CODEWORDS_PER_BLOCK = [
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]
  ];
  const NUM_ERROR_CORRECTION_BLOCKS = [
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]
  ];

  const ALNUM_CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
  const MODES = {
    numeric: { bits: 0x1, cc: [10, 12, 14] },
    alphanumeric: { bits: 0x2, cc: [9, 11, 13] },
    byte: { bits: 0x4, cc: [8, 16, 16] }
  };

  function ccBits(mode, ver) { return MODES[mode].cc[ver <= 9 ? 0 : ver <= 26 ? 1 : 2]; }

  function toUtf8(str) { return Array.from(new TextEncoder().encode(str)); }

  function appendBits(bb, val, len) {
    for (let i = len - 1; i >= 0; i--) bb.push((val >>> i) & 1);
  }

  /** Picks the most compact single mode for the whole text and returns its data bits. */
  function makeSegment(text) {
    const bb = [];
    let mode, count;
    if (/^[0-9]*$/.test(text)) {
      mode = 'numeric'; count = text.length;
      for (let i = 0; i < text.length;) {
        const n = Math.min(text.length - i, 3);
        appendBits(bb, parseInt(text.substr(i, n), 10), n * 3 + 1);
        i += n;
      }
    } else if (/^[0-9A-Z $%*+\-./:]*$/.test(text)) {
      mode = 'alphanumeric'; count = text.length;
      let i;
      for (i = 0; i + 2 <= text.length; i += 2) {
        appendBits(bb, ALNUM_CHARSET.indexOf(text[i]) * 45 + ALNUM_CHARSET.indexOf(text[i + 1]), 11);
      }
      if (i < text.length) appendBits(bb, ALNUM_CHARSET.indexOf(text[i]), 6);
    } else {
      mode = 'byte';
      const bytes = toUtf8(text);
      count = bytes.length;
      bytes.forEach((b) => appendBits(bb, b, 8));
    }
    return { mode, count, data: bb };
  }

  function getNumRawDataModules(ver) {
    let result = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const numAlign = Math.floor(ver / 7) + 2;
      result -= (25 * numAlign - 10) * numAlign - 55;
      if (ver >= 7) result -= 36;
    }
    return result;
  }

  function getNumDataCodewords(ver, ecl) {
    const o = ECL[ecl].ordinal;
    return Math.floor(getNumRawDataModules(ver) / 8) -
      ECC_CODEWORDS_PER_BLOCK[o][ver] * NUM_ERROR_CORRECTION_BLOCKS[o][ver];
  }

  function segBits(seg, ver) {
    const cc = ccBits(seg.mode, ver);
    if (seg.count >= (1 << cc)) return Infinity;
    return 4 + cc + seg.data.length;
  }

  /* ---------- Reed-Solomon over GF(2^8 / 0x11D) ---------- */
  function rsMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11D);
      z ^= ((y >>> i) & 1) * x;
    }
    return z & 0xFF;
  }
  function rsDivisor(degree) {
    const result = new Array(degree).fill(0);
    result[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < result.length; j++) {
        result[j] = rsMul(result[j], root);
        if (j + 1 < result.length) result[j] ^= result[j + 1];
      }
      root = rsMul(root, 0x02);
    }
    return result;
  }
  function rsRemainder(data, divisor) {
    const result = divisor.map(() => 0);
    for (const b of data) {
      const factor = b ^ result.shift();
      result.push(0);
      divisor.forEach((coef, i) => { result[i] ^= rsMul(coef, factor); });
    }
    return result;
  }

  function alignmentPositions(ver) {
    if (ver === 1) return [];
    const size = ver * 4 + 17;
    const numAlign = Math.floor(ver / 7) + 2;
    const step = Math.floor((ver * 8 + numAlign * 3 + 5) / (numAlign * 4 - 4)) * 2;
    const result = [6];
    for (let pos = size - 7; result.length < numAlign; pos -= step) result.splice(1, 0, pos);
    return result;
  }

  /* ---------- Symbol construction ---------- */
  function buildSymbol(ver, ecl, dataCodewords, forcedMask) {
    const size = ver * 4 + 17;
    const modules = [], isFunction = [];
    for (let i = 0; i < size; i++) {
      modules.push(new Array(size).fill(false));
      isFunction.push(new Array(size).fill(false));
    }
    const setF = (x, y, dark) => { modules[y][x] = dark; isFunction[y][x] = true; };

    // Timing patterns
    for (let i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
    // Finder patterns (with separators)
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy)), xx = cx + dx, yy = cy + dy;
        if (xx >= 0 && xx < size && yy >= 0 && yy < size) setF(xx, yy, d !== 2 && d !== 4);
      }
    };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    // Alignment patterns
    const ap = alignmentPositions(ver), na = ap.length;
    for (let i = 0; i < na; i++) for (let j = 0; j < na; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        setF(ap[i] + dx, ap[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }
    const drawFormat = (mask) => {
      const data = (ECL[ecl].formatBits << 3) | mask;
      let rem = data;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const bits = ((data << 10) | rem) ^ 0x5412;
      const bit = (i) => ((bits >>> i) & 1) !== 0;
      for (let i = 0; i <= 5; i++) setF(8, i, bit(i));
      setF(8, 7, bit(6)); setF(8, 8, bit(7)); setF(7, 8, bit(8));
      for (let i = 9; i < 15; i++) setF(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) setF(8, size - 15 + i, bit(i));
      setF(8, size - 8, true);
    };
    drawFormat(0);
    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      const bits = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const b = ((bits >>> i) & 1) !== 0, a = size - 11 + (i % 3), c = Math.floor(i / 3);
        setF(a, c, b); setF(c, a, b);
      }
    }

    // Error correction + interleave
    const o = ECL[ecl].ordinal;
    const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[o][ver];
    const blockEccLen = ECC_CODEWORDS_PER_BLOCK[o][ver];
    const rawCodewords = Math.floor(getNumRawDataModules(ver) / 8);
    const numShortBlocks = numBlocks - (rawCodewords % numBlocks);
    const shortBlockLen = Math.floor(rawCodewords / numBlocks);
    const div = rsDivisor(blockEccLen);
    const blocks = [];
    for (let i = 0, k = 0; i < numBlocks; i++) {
      const dat = dataCodewords.slice(k, k + shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1));
      k += dat.length;
      const ecc = rsRemainder(dat, div);
      if (i < numShortBlocks) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    const all = [];
    for (let i = 0; i < blocks[0].length; i++) {
      blocks.forEach((block, j) => {
        if (i !== shortBlockLen - blockEccLen || j >= numShortBlocks) all.push(block[i]);
      });
    }

    // Place codewords in zig-zag order
    let bi = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!isFunction[y][x] && bi < all.length * 8) {
            modules[y][x] = ((all[bi >>> 3] >>> (7 - (bi & 7))) & 1) !== 0;
            bi++;
          }
        }
      }
    }

    const applyMask = (mask) => {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        let inv;
        switch (mask) {
          case 0: inv = (x + y) % 2 === 0; break;
          case 1: inv = y % 2 === 0; break;
          case 2: inv = x % 3 === 0; break;
          case 3: inv = (x + y) % 3 === 0; break;
          case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
          case 5: inv = ((x * y) % 2) + ((x * y) % 3) === 0; break;
          case 6: inv = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
          default: inv = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
        }
        if (inv && !isFunction[y][x]) modules[y][x] = !modules[y][x];
      }
    };

    let mask = forcedMask;
    if (mask < 0 || mask > 7) {
      let best = Infinity;
      for (let m = 0; m < 8; m++) {
        applyMask(m); drawFormat(m);
        const p = penalty(modules, size);
        if (p < best) { best = p; mask = m; }
        applyMask(m); // undo (XOR)
      }
    }
    applyMask(mask); drawFormat(mask);
    return { size, modules, isFunction, mask };
  }

  function penalty(m, size) {
    let result = 0;
    const PAT_A = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], PAT_B = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    const line = (get) => {
      let r = 0, runColor = get(0), run = 1;
      for (let i = 1; i < size; i++) {
        const c = get(i);
        if (c === runColor) { run++; } else { if (run >= 5) r += 3 + run - 5; runColor = c; run = 1; }
      }
      if (run >= 5) r += 3 + run - 5;
      for (let i = 0; i + 11 <= size; i++) {
        let a = true, b = true;
        for (let k = 0; k < 11; k++) {
          const v = get(i + k) ? 1 : 0;
          if (v !== PAT_A[k]) a = false;
          if (v !== PAT_B[k]) b = false;
          if (!a && !b) break;
        }
        if (a) r += 40;
        if (b) r += 40;
      }
      return r;
    };
    for (let y = 0; y < size; y++) result += line((i) => m[y][i]);
    for (let x = 0; x < size; x++) result += line((i) => m[i][x]);
    let dark = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (m[y][x]) dark++;
      if (x < size - 1 && y < size - 1) {
        const c = m[y][x];
        if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) result += 3;
      }
    }
    const total = size * size;
    const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    result += Math.max(0, k) * 10;
    return result;
  }

  /**
   * Encodes text into a QR symbol.
   * opts: { ecl: 'L'|'M'|'Q'|'H', minVersion, maxVersion, mask (-1 = auto), boostEcl }
   */
  function encode(text, opts) {
    opts = Object.assign({ ecl: 'M', minVersion: 1, maxVersion: 40, mask: -1, boostEcl: true }, opts || {});
    let ecl = opts.ecl;
    const seg = makeSegment(String(text));
    let ver, used;
    for (ver = Math.max(1, opts.minVersion); ; ver++) {
      const cap = getNumDataCodewords(ver, ecl) * 8;
      used = segBits(seg, ver);
      if (used <= cap) break;
      if (ver >= opts.maxVersion) {
        const err = new Error('DATA_TOO_LONG');
        err.code = 'DATA_TOO_LONG';
        throw err;
      }
    }
    if (opts.boostEcl) {
      for (let i = ECL[ecl].ordinal + 1; i < 4; i++) {
        if (used <= getNumDataCodewords(ver, ECL_ORDER[i]) * 8) ecl = ECL_ORDER[i];
      }
    }
    const capBits = getNumDataCodewords(ver, ecl) * 8;
    const bb = [];
    appendBits(bb, MODES[seg.mode].bits, 4);
    appendBits(bb, seg.count, ccBits(seg.mode, ver));
    for (const b of seg.data) bb.push(b);
    appendBits(bb, 0, Math.min(4, capBits - bb.length));
    appendBits(bb, 0, (8 - (bb.length % 8)) % 8);
    for (let pad = 0xEC; bb.length < capBits; pad ^= 0xEC ^ 0x11) appendBits(bb, pad, 8);
    const codewords = [];
    for (let i = 0; i < bb.length; i += 8) {
      let v = 0;
      for (let k = 0; k < 8; k++) v = (v << 1) | bb[i + k];
      codewords.push(v);
    }
    const sym = buildSymbol(ver, ecl, codewords, opts.mask);
    return {
      version: ver, size: sym.size, ecl, mask: sym.mask, mode: seg.mode,
      modules: sym.modules, isFunction: sym.isFunction,
      usedBits: used, capacityBits: capBits
    };
  }

  /** Largest number of bytes (UTF-8) that fit at version 40 for the error level. */
  function maxBytes(ecl) { return Math.floor((getNumDataCodewords(40, ecl) * 8 - 4 - 16) / 8); }

  return { encode, maxBytes, alignmentPositions };
})();

/* ==========================================================================
   QR Code Generator app (Work With Tools)
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- utils */
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const r3 = (n) => Math.round(n * 1000) / 1000;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };
  let toastTimer = null;
  function toast(msg) {
    let el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.remove(), 2600);
  }
  function saveBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function slug(s, max) {
    return String(s).toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '')
      .replace(/[^a-z0-9\u0980-\u09ff]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max || 40).replace(/-+$/, '') || 'code';
  }

  /* ------------------------------------------------------ content types */
  const ICONS = {
    url: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
    wifi: '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r=".8"/>',
    vcard: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M5.5 16.5a3.6 3.6 0 0 1 7 0M15 10h3M15 13h3"/>',
    email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5 12 13l8.5-6.5"/>',
    sms: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
    whatsapp: '<path d="M4 20l1.3-4A8 8 0 1 1 8 19z"/><path d="M9 9.5c.3 2 2.5 4.2 4.5 4.5l1-1.2 1.7.8"/>',
    location: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    event: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    crypto: '<circle cx="12" cy="12" r="9"/><path d="M9.5 7.5h4a2.2 2.2 0 0 1 0 4.5h-4m0 0h4.5a2.2 2.2 0 0 1 0 4.5h-4.5zm0-9v9M11 6v1.5M11 16.5V18"/>'
  };

  const TYPES = [
    { id: 'url', label: 'Website', fields: [
      { k: 'url', label: 'Website address', type: 'url', ph: 'https://example.com', full: true, def: 'https://workwithtool.com' },
      { group: 'Track scans with UTM tags (optional)', fields: [
        { k: 'utm_source', label: 'Source', ph: 'flyer' },
        { k: 'utm_medium', label: 'Medium', ph: 'qr' },
        { k: 'utm_campaign', label: 'Campaign', ph: 'summer-sale', full: true }
      ] }
    ] },
    { id: 'text', label: 'Text', fields: [
      { k: 'text', label: 'Your text', type: 'textarea', ph: 'Write anything…', full: true }
    ] },
    { id: 'wifi', label: 'Wi-Fi', fields: [
      { k: 'ssid', label: 'Network name (SSID)', ph: 'MyHomeWiFi' },
      { k: 'pass', label: 'Password', ph: '••••••••' },
      { k: 'enc', label: 'Security', type: 'select', opts: [['WPA', 'WPA / WPA2 / WPA3'], ['WEP', 'WEP'], ['nopass', 'No password']], def: 'WPA' },
      { k: 'hidden', label: 'Hidden network', type: 'check' },
      { note: 'Guests scan it and join your Wi-Fi without typing the password.' }
    ] },
    { id: 'vcard', label: 'Contact', fields: [
      { k: 'first', label: 'First name', ph: 'Rahim' },
      { k: 'last', label: 'Last name', ph: 'Uddin' },
      { k: 'mobile', label: 'Mobile', type: 'tel', ph: '+880 1XXX-XXXXXX' },
      { k: 'email', label: 'Email', type: 'email', ph: 'name@example.com' },
      { k: 'org', label: 'Company', ph: 'Company Ltd.' },
      { k: 'title', label: 'Job title', ph: 'Manager' },
      { k: 'website', label: 'Website', type: 'url', ph: 'https://example.com', full: true },
      { group: 'More details (optional)', fields: [
        { k: 'work', label: 'Work phone', type: 'tel' },
        { k: 'street', label: 'Street', full: true },
        { k: 'city', label: 'City' },
        { k: 'zip', label: 'Postal code' },
        { k: 'country', label: 'Country' },
        { k: 'note', label: 'Note', type: 'textarea', full: true }
      ] },
      { note: 'Scanning saves you straight into the phone\'s contacts (vCard).' }
    ] },
    { id: 'email', label: 'Email', fields: [
      { k: 'to', label: 'Send to', type: 'email', ph: 'hello@example.com', full: true },
      { k: 'subject', label: 'Subject', full: true },
      { k: 'body', label: 'Message', type: 'textarea', full: true }
    ] },
    { id: 'sms', label: 'SMS', fields: [
      { k: 'phone', label: 'Phone number', type: 'tel', ph: '+8801XXXXXXXXX' },
      { k: 'msg', label: 'Message', type: 'textarea', full: true }
    ] },
    { id: 'phone', label: 'Call', fields: [
      { k: 'phone', label: 'Phone number', type: 'tel', ph: '+8801XXXXXXXXX', full: true }
    ] },
    { id: 'whatsapp', label: 'WhatsApp', fields: [
      { k: 'phone', label: 'Phone with country code', type: 'tel', ph: '8801XXXXXXXXX' },
      { k: 'msg', label: 'Pre-filled message (optional)', type: 'textarea', full: true }
    ] },
    { id: 'location', label: 'Location', fields: [
      { k: 'address', label: 'Address or place', ph: 'Bashundhara City, Dhaka', full: true },
      { k: 'lat', label: 'Latitude', type: 'number', ph: '23.7509' },
      { k: 'lng', label: 'Longitude', type: 'number', ph: '90.3935' },
      { k: 'mode', label: 'Open with', type: 'select', opts: [['maps', 'Google Maps link (works on every phone)'], ['geo', 'Phone\'s map app (geo:)']], def: 'maps', full: true },
      { k: 'locate', type: 'button', label: 'Use my current location' },
      { note: 'Coordinates are used when filled in, otherwise the address is searched.' }
    ] },
    { id: 'event', label: 'Event', fields: [
      { k: 'title', label: 'Event name', ph: 'Product launch', full: true },
      { k: 'start', label: 'Starts', type: 'datetime-local' },
      { k: 'end', label: 'Ends', type: 'datetime-local' },
      { k: 'location', label: 'Location', full: true },
      { k: 'desc', label: 'Description', type: 'textarea', full: true }
    ] },
    { id: 'crypto', label: 'Crypto', fields: [
      { k: 'coin', label: 'Coin', type: 'select', opts: [['bitcoin', 'Bitcoin (BTC)'], ['ethereum', 'Ethereum (ETH)'], ['litecoin', 'Litecoin (LTC)'], ['bitcoincash', 'Bitcoin Cash (BCH)'], ['dogecoin', 'Dogecoin (DOGE)']], def: 'bitcoin' },
      { k: 'amount', label: 'Amount (optional)', type: 'number', ph: '0.001' },
      { k: 'address', label: 'Wallet address', ph: 'bc1q…', full: true },
      { k: 'label', label: 'Label / note (optional)', full: true }
    ] }
  ];
  const typeById = Object.fromEntries(TYPES.map((t) => [t.id, t]));

  function allFields(t) {
    const out = [];
    t.fields.forEach((f) => { if (f.group) f.fields.forEach((g) => out.push(g)); else if (f.k) out.push(f); });
    return out;
  }

  function vEsc(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1'); }
  function wifiEsc(s) { return String(s || '').replace(/([\\;,:"])/g, '\\$1'); }
  function icsDate(v) { return v ? v.replace(/[-:]/g, '').replace(/(T\d{4})$/, '$100') : ''; }
  function withScheme(u) {
    u = u.trim();
    if (!u) return '';
    return /^[a-z][a-z0-9+.-]*:/i.test(u) ? u : 'https://' + u;
  }

  /** Builds the text that goes inside the QR code. */
  function buildPayload(type, c) {
    const v = (k) => String(c[k] == null ? '' : c[k]).trim();
    switch (type) {
      case 'url': {
        let u = withScheme(v('url'));
        if (!u) return '';
        const utm = ['utm_source', 'utm_medium', 'utm_campaign'].filter((k) => v(k));
        if (utm.length) {
          try {
            const url = new URL(u);
            utm.forEach((k) => url.searchParams.set(k, v(k)));
            u = url.toString();
          } catch (e) { /* keep as typed */ }
        }
        return u;
      }
      case 'text': return String(c.text || '');
      case 'wifi': {
        if (!v('ssid')) return '';
        const enc = c.enc || 'WPA';
        return 'WIFI:T:' + enc + ';S:' + wifiEsc(c.ssid) + ';' + (enc !== 'nopass' ? 'P:' + wifiEsc(c.pass) + ';' : '') + (c.hidden ? 'H:true;' : '') + ';';
      }
      case 'vcard': {
        if (!['first', 'last', 'mobile', 'email', 'org', 'website'].some((k) => v(k))) return '';
        const L = ['BEGIN:VCARD', 'VERSION:3.0', 'N:' + vEsc(v('last')) + ';' + vEsc(v('first')) + ';;;',
          'FN:' + vEsc([v('first'), v('last')].filter(Boolean).join(' ') || v('org'))];
        if (v('org')) L.push('ORG:' + vEsc(v('org')));
        if (v('title')) L.push('TITLE:' + vEsc(v('title')));
        if (v('mobile')) L.push('TEL;TYPE=CELL:' + v('mobile'));
        if (v('work')) L.push('TEL;TYPE=WORK:' + v('work'));
        if (v('email')) L.push('EMAIL:' + v('email'));
        if (v('website')) L.push('URL:' + withScheme(v('website')));
        if (v('street') || v('city') || v('zip') || v('country')) L.push('ADR:;;' + [v('street'), v('city'), '', v('zip'), v('country')].map(vEsc).join(';'));
        if (v('note')) L.push('NOTE:' + vEsc(v('note')));
        L.push('END:VCARD');
        return L.join('\n');
      }
      case 'email': {
        if (!v('to') && !v('subject') && !v('body')) return '';
        const q = [];
        if (v('subject')) q.push('subject=' + encodeURIComponent(v('subject')));
        if (v('body')) q.push('body=' + encodeURIComponent(String(c.body)));
        return 'mailto:' + v('to') + (q.length ? '?' + q.join('&') : '');
      }
      case 'sms': return v('phone') || v('msg') ? 'SMSTO:' + v('phone').replace(/[^\d+]/g, '') + ':' + String(c.msg || '') : '';
      case 'phone': return v('phone') ? 'tel:' + v('phone').replace(/[^\d+*#]/g, '') : '';
      case 'whatsapp': {
        const d = v('phone').replace(/\D/g, '');
        if (!d && !v('msg')) return '';
        return 'https://wa.me/' + d + (v('msg') ? '?text=' + encodeURIComponent(String(c.msg)) : '');
      }
      case 'location': {
        const lat = parseFloat(c.lat), lng = parseFloat(c.lng);
        const hasXY = isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
        if (hasXY) {
          return c.mode === 'geo' ? 'geo:' + lat + ',' + lng + (v('address') ? '?q=' + lat + ',' + lng + '(' + encodeURIComponent(v('address')) + ')' : '')
            : 'https://maps.google.com/?q=' + lat + ',' + lng;
        }
        if (v('address')) {
          return c.mode === 'geo' ? 'geo:0,0?q=' + encodeURIComponent(v('address'))
            : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(v('address'));
        }
        return '';
      }
      case 'event': {
        if (!v('title') && !v('start')) return '';
        const L = ['BEGIN:VEVENT', 'SUMMARY:' + vEsc(v('title'))];
        if (v('start')) L.push('DTSTART:' + icsDate(v('start')));
        if (v('end')) L.push('DTEND:' + icsDate(v('end')));
        if (v('location')) L.push('LOCATION:' + vEsc(v('location')));
        if (v('desc')) L.push('DESCRIPTION:' + vEsc(v('desc')));
        L.push('END:VEVENT');
        return L.join('\n');
      }
      case 'crypto': {
        if (!v('address')) return '';
        const q = [];
        if (v('amount')) q.push('amount=' + encodeURIComponent(v('amount')));
        if (v('label')) q.push((c.coin === 'ethereum' ? 'message=' : 'label=') + encodeURIComponent(v('label')));
        return (c.coin || 'bitcoin') + ':' + v('address') + (q.length ? '?' + q.join('&') : '');
      }
    }
    return '';
  }

  /* ----------------------------------------------------- design + presets */
  const DEFAULT_DESIGN = {
    dotStyle: 'rounded', eyeOuter: 'rounded', eyeInner: 'rounded',
    fgMode: 'solid', fg: '#0c1a3a', fg2: '#1f4bd8', gradAngle: 45,
    customEyes: false, eyeOuterColor: '#1f4bd8', eyeInnerColor: '#1f4bd8',
    bgMode: 'solid', bg: '#ffffff', bg2: '#eef3ff',
    logo: null, logoSize: 22, logoPad: 1, logoBg: 'none', logoBgColor: '#ffffff', clearBehind: true,
    frame: 'none', frameText: 'SCAN ME', frameColor: '#0c1a3a', frameTextColor: '#ffffff',
    ecl: 'M', margin: 4
  };
  const STYLE_KEYS = ['dotStyle', 'eyeOuter', 'eyeInner', 'fgMode', 'fg', 'fg2', 'gradAngle', 'customEyes', 'eyeOuterColor', 'eyeInnerColor',
    'bgMode', 'bg', 'bg2', 'frame', 'frameColor', 'frameTextColor'];

  const PRESETS = [
    { name: 'Classic', d: { dotStyle: 'square', eyeOuter: 'square', eyeInner: 'square', fg: '#000000' } },
    { name: 'Navy', d: { dotStyle: 'rounded', eyeOuter: 'rounded', eyeInner: 'rounded', fg: '#0c1a3a', customEyes: true, eyeOuterColor: '#1f4bd8', eyeInnerColor: '#0c1a3a' } },
    { name: 'Ocean', d: { dotStyle: 'liquid', eyeOuter: 'circle', eyeInner: 'circle', fgMode: 'linear', fg: '#0047d6', fg2: '#0096c7', gradAngle: 135 } },
    { name: 'Sunset', d: { dotStyle: 'dots', eyeOuter: 'leaf', eyeInner: 'leaf', fgMode: 'linear', fg: '#d62d20', fg2: '#b0177f', gradAngle: 45 } },
    { name: 'Forest', d: { dotStyle: 'classy', eyeOuter: 'leaf', eyeInner: 'leaf', fg: '#14532d', bg: '#f0fdf4' } },
    { name: 'Grape', d: { dotStyle: 'rounded', eyeOuter: 'drop', eyeInner: 'circle', fgMode: 'radial', fg: '#7b2ff7', fg2: '#2d0b5a' } },
    { name: 'Candy', d: { dotStyle: 'vertical', eyeOuter: 'soft', eyeInner: 'soft', fgMode: 'linear', fg: '#e0007a', fg2: '#6b21a8', gradAngle: 90 } },
    { name: 'Dots', d: { dotStyle: 'dots', eyeOuter: 'circle', eyeInner: 'circle', fg: '#111111' } },
    { name: 'Gold', d: { dotStyle: 'diamond', eyeOuter: 'soft', eyeInner: 'diamond', fg: '#6b4b00', bg: '#fffaf0', customEyes: true, eyeOuterColor: '#8a6100', eyeInnerColor: '#3d2b00' } },
    { name: 'Scan me', d: { dotStyle: 'rounded', eyeOuter: 'rounded', eyeInner: 'circle', fg: '#0c1a3a', frame: 'box-bottom', frameColor: '#1f4bd8', frameTextColor: '#ffffff' } },
    { name: 'Coral', d: { dotStyle: 'liquid', eyeOuter: 'rounded', eyeInner: 'rounded', fg: '#b4232a', frame: 'bubble', frameColor: '#e5484d', frameTextColor: '#ffffff' } },
    { name: 'Mint card', d: { dotStyle: 'tiny', eyeOuter: 'rounded', eyeInner: 'square', fg: '#0f3d3e', bgMode: 'gradient', bg: '#e7fff6', bg2: '#d6f0ff', frame: 'outline', frameColor: '#0f3d3e', frameTextColor: '#0f3d3e' } }
  ];

  const DOT_STYLES = [['square', 'Square'], ['rounded', 'Rounded'], ['liquid', 'Liquid'], ['dots', 'Dots'], ['classy', 'Classy'],
    ['diamond', 'Diamond'], ['vertical', 'Vertical'], ['horizontal', 'Horizontal'], ['tiny', 'Tiny']];
  const EYE_OUTER = [['square', 'Square'], ['soft', 'Soft'], ['rounded', 'Rounded'], ['circle', 'Circle'], ['leaf', 'Leaf'], ['drop', 'Drop']];
  const EYE_INNER = [['square', 'Square'], ['soft', 'Soft'], ['rounded', 'Rounded'], ['circle', 'Circle'], ['leaf', 'Leaf'], ['drop', 'Drop'], ['diamond', 'Diamond']];
  const FRAMES = [['none', 'None'], ['bottom', 'Label'], ['bubble', 'Bubble'], ['box-bottom', 'Box'], ['box-top', 'Box top'], ['outline', 'Outline']];
  const SWATCHES = ['#000000', '#0c1a3a', '#1f4bd8', '#0047d6', '#6d28d9', '#b0177f', '#d62d20', '#c2410c', '#14532d', '#0f766e', '#6b4b00', '#374151'];

  /* -------------------------------------------------------------- renderer */
  function roundRect(x, y, w, h, rad) {
    const [tl, tr, br, bl] = rad.map((r) => r3(r));
    x = r3(x); y = r3(y); w = r3(w); h = r3(h);
    let p = 'M' + r3(x + tl) + ' ' + y + 'H' + r3(x + w - tr);
    if (tr) p += 'A' + tr + ' ' + tr + ' 0 0 1 ' + r3(x + w) + ' ' + r3(y + tr);
    p += 'V' + r3(y + h - br);
    if (br) p += 'A' + br + ' ' + br + ' 0 0 1 ' + r3(x + w - br) + ' ' + r3(y + h);
    p += 'H' + r3(x + bl);
    if (bl) p += 'A' + bl + ' ' + bl + ' 0 0 1 ' + x + ' ' + r3(y + h - bl);
    p += 'V' + r3(y + tl);
    if (tl) p += 'A' + tl + ' ' + tl + ' 0 0 1 ' + r3(x + tl) + ' ' + y;
    return p + 'Z';
  }
  function circle(cx, cy, r) {
    return 'M' + r3(cx - r) + ' ' + r3(cy) + 'a' + r3(r) + ' ' + r3(r) + ' 0 1 0 ' + r3(2 * r) + ' 0a' + r3(r) + ' ' + r3(r) + ' 0 1 0 ' + r3(-2 * r) + ' 0Z';
  }

  /**
   * Path for the data modules. dark(x, y) tells whether a module is dark,
   * free(x, y) whether a light module may receive a liquid fillet.
   */
  function dotsPath(style, w, h, dark, free, ox, oy) {
    const E = 0.03;
    const parts = [];
    if (style === 'square') {
      for (let y = 0; y < h; y++) {
        let x = 0;
        while (x < w) {
          if (!dark(x, y)) { x++; continue; }
          const below = dark(x, y + 1);
          let x2 = x;
          while (x2 + 1 < w && dark(x2 + 1, y) && dark(x2 + 1, y + 1) === below) x2++;
          const ew = dark(x2 + 1, y) ? E : 0;
          parts.push('M' + (ox + x) + ' ' + (oy + y) + 'h' + r3(x2 - x + 1 + ew) + 'v' + r3(1 + (below ? E : 0)) + 'h' + r3(-(x2 - x + 1 + ew)) + 'Z');
          x = x2 + 1;
        }
      }
      return parts.join('');
    }
    if (style === 'vertical' || style === 'horizontal') {
      const vert = style === 'vertical';
      const outer = vert ? w : h, inner = vert ? h : w;
      for (let a = 0; a < outer; a++) {
        let b = 0;
        while (b < inner) {
          const d = vert ? dark(a, b) : dark(b, a);
          if (!d) { b++; continue; }
          let b2 = b;
          while (b2 + 1 < inner && (vert ? dark(a, b2 + 1) : dark(b2 + 1, a))) b2++;
          const len = b2 - b + 1, t = 0.8, rr = t / 2;
          parts.push(vert ? roundRect(ox + a + (1 - t) / 2, oy + b + 0.04, t, len - 0.08, [rr, rr, rr, rr])
            : roundRect(ox + b + 0.04, oy + a + (1 - t) / 2, len - 0.08, t, [rr, rr, rr, rr]));
          b = b2 + 1;
        }
      }
      return parts.join('');
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const X = ox + x, Y = oy + y;
        if (!dark(x, y)) {
          if (style === 'liquid' && free(x, y)) {
            const r = 0.5;
            const L = dark(x - 1, y), R = dark(x + 1, y), U = dark(x, y - 1), D = dark(x, y + 1);
            if (L && U && dark(x - 1, y - 1)) parts.push('M' + X + ' ' + Y + 'h' + r + 'A' + r + ' ' + r + ' 0 0 0 ' + X + ' ' + r3(Y + r) + 'Z');
            if (R && U && dark(x + 1, y - 1)) parts.push('M' + (X + 1) + ' ' + Y + 'v' + r + 'A' + r + ' ' + r + ' 0 0 0 ' + r3(X + 1 - r) + ' ' + Y + 'Z');
            if (R && D && dark(x + 1, y + 1)) parts.push('M' + (X + 1) + ' ' + (Y + 1) + 'h' + (-r) + 'A' + r + ' ' + r + ' 0 0 0 ' + (X + 1) + ' ' + r3(Y + 1 - r) + 'Z');
            if (L && D && dark(x - 1, y + 1)) parts.push('M' + X + ' ' + (Y + 1) + 'v' + (-r) + 'A' + r + ' ' + r + ' 0 0 0 ' + r3(X + r) + ' ' + (Y + 1) + 'Z');
          }
          continue;
        }
        switch (style) {
          case 'dots': parts.push(circle(X + 0.5, Y + 0.5, 0.45)); break;
          case 'tiny': parts.push(roundRect(X + 0.12, Y + 0.12, 0.76, 0.76, [0.16, 0.16, 0.16, 0.16])); break;
          case 'diamond': parts.push('M' + r3(X + 0.5) + ' ' + r3(Y - 0.06) + 'L' + r3(X + 1.06) + ' ' + r3(Y + 0.5) + 'L' + r3(X + 0.5) + ' ' + r3(Y + 1.06) + 'L' + r3(X - 0.06) + ' ' + r3(Y + 0.5) + 'Z'); break;
          default: {
            const L = dark(x - 1, y), R = dark(x + 1, y), U = dark(x, y - 1), D = dark(x, y + 1);
            const r = 0.5;
            let rad;
            if (style === 'classy') rad = [!U && !L ? r : 0, 0, !D && !R ? r : 0, 0];
            else rad = [!U && !L ? r : 0, !U && !R ? r : 0, !D && !R ? r : 0, !D && !L ? r : 0];
            parts.push(roundRect(X, Y, 1 + (R ? E : 0), 1 + (D ? E : 0), rad));
          }
        }
      }
    }
    return parts.join('');
  }

  /** Corner radii for a finder part. pos: 0 = top-left, 1 = top-right, 2 = bottom-left */
  function eyeRadii(style, pos, full) {
    const R = full / 2;
    switch (style) {
      case 'soft': return [full * 0.18, full * 0.18, full * 0.18, full * 0.18];
      case 'rounded': return [full * 0.32, full * 0.32, full * 0.32, full * 0.32];
      case 'circle': return [R, R, R, R];
      case 'leaf': return pos === 0 ? [R, 0, R, 0] : [0, R, 0, R];
      case 'drop': return pos === 0 ? [R, R, 0, R] : pos === 1 ? [R, R, R, 0] : [R, 0, R, R];
      default: return [0, 0, 0, 0];
    }
  }
  function eyePaths(d, pos, x, y) {
    const oR = eyeRadii(d.eyeOuter, pos, 7);
    const iR = oR.map((r) => Math.max(0, r - 1) * (d.eyeOuter === 'circle' || d.eyeOuter === 'leaf' || d.eyeOuter === 'drop' ? 1 : 0.85));
    const outer = roundRect(x, y, 7, 7, oR) + roundRect(x + 1, y + 1, 5, 5, iR);
    let inner;
    if (d.eyeInner === 'diamond') {
      const c = 3.5, h = 1.75;
      inner = 'M' + (x + c) + ' ' + r3(y + c - h) + 'L' + r3(x + c + h) + ' ' + (y + c) + 'L' + (x + c) + ' ' + r3(y + c + h) + 'L' + r3(x + c - h) + ' ' + (y + c) + 'Z';
    } else {
      inner = roundRect(x + 2, y + 2, 3, 3, eyeRadii(d.eyeInner, pos, 3));
    }
    return { outer, inner };
  }

  function hex(c, fallback) { return /^#[0-9a-f]{6}$/i.test(c || '') ? c : fallback; }

  /**
   * Builds the full SVG for a QR symbol and design.
   * opts.omitLogoImage: leave out the <image> (raster export draws it separately).
   * Returns { svg, w, h, logoRect, excavated }
   */
  function buildSvg(q, d, opts) {
    opts = opts || {};
    const uid = opts.uid || 'q';
    const size = q.size, m = clamp(+d.margin || 0, 0, 10);
    const W = size + 2 * m;
    const fg = hex(d.fg, '#000000'), fg2 = hex(d.fg2, '#1f4bd8'), bg = hex(d.bg, '#ffffff'), bg2 = hex(d.bg2, '#eef3ff');
    const frame = d.frame || 'none';
    const text = String(d.frameText || '').slice(0, 28);
    const fc = hex(d.frameColor, '#0c1a3a'), ftc = hex(d.frameTextColor, '#ffffff');
    const band = W * 0.2, t = W * 0.035;

    // ---- layout
    let totalW = W, totalH = W, qx = 0, qy = 0, label = null;
    if (frame === 'bottom') { totalH = W + band; label = { x: W * 0.1, y: W - Math.min(m, 1.5) * 0.3, w: W * 0.8, h: band * 0.72, fill: fc, color: ftc }; }
    else if (frame === 'bubble') { totalH = W + band * 0.98; label = { x: W * 0.08, y: W + band * 0.1, w: W * 0.84, h: band * 0.72, fill: fc, color: ftc, tip: true }; }
    else if (frame === 'box-bottom') { totalW = W + 2 * t; totalH = W + t + band; qx = t; qy = t; label = { x: 0, y: t + W, w: totalW, h: band, color: ftc, bare: true }; }
    else if (frame === 'box-top') { totalW = W + 2 * t; totalH = W + t + band; qx = t; qy = band; label = { x: 0, y: 0, w: totalW, h: band, color: ftc, bare: true }; }
    else if (frame === 'outline') { totalW = W + 2 * t; totalH = W + t + band; qx = t; qy = t; label = { x: 0, y: t + W - band * 0.1, w: totalW, h: band, color: fc, bare: true }; }

    const ox = qx + m, oy = qy + m; // top-left of module 0,0

    // ---- logo zone
    let zone = null, logoRect = null;
    if (d.logo) {
      const lw = size * clamp(+d.logoSize || 22, 5, 40) / 100;
      const pad = clamp(+d.logoPad || 0, 0, 4);
      const zw = lw + pad * 2;
      const c = size / 2;
      zone = { x0: c - zw / 2, y0: c - zw / 2, x1: c + zw / 2, y1: c + zw / 2, circle: d.logoBg === 'circle', r: zw / 2, c };
      const inner = d.logoBg !== 'none' ? lw * (d.logoBg === 'circle' ? 0.78 : 0.86) : lw;
      logoRect = { x: ox + c - inner / 2, y: oy + c - inner / 2, w: inner, h: inner };
      zone.back = { x: ox + c - zw / 2, y: oy + c - zw / 2, w: zw };
      if (d.logoBg !== 'none' && pad < 0.3) zone.back = { x: ox + c - lw * 0.54, y: oy + c - lw * 0.54, w: lw * 1.08 };
    }
    const inFinder = (x, y) => (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7);
    let excavated = 0;
    const excav = [];
    if (zone && d.clearBehind) {
      for (let y = 0; y < size; y++) {
        excav.push(new Uint8Array(size));
        for (let x = 0; x < size; x++) {
          let hit;
          if (zone.circle) {
            const nx = clamp(zone.c, x, x + 1), ny = clamp(zone.c, y, y + 1);
            hit = Math.hypot(nx - zone.c, ny - zone.c) < zone.r;
          } else {
            hit = x + 1 > zone.x0 + 0.001 && x < zone.x1 - 0.001 && y + 1 > zone.y0 + 0.001 && y < zone.y1 - 0.001;
          }
          if (hit && !inFinder(x, y)) { excav[y][x] = 1; if (q.modules[y][x]) excavated++; }
        }
      }
    }
    const isEx = (x, y) => excav.length > 0 && excav[y][x] === 1;
    const inside = (x, y) => x >= 0 && y >= 0 && x < size && y < size;
    const dark = (x, y) => inside(x, y) && q.modules[y][x] && !inFinder(x, y) && !isEx(x, y);
    const free = (x, y) => inside(x, y) && !inFinder(x, y) && !isEx(x, y);

    // ---- paints
    const defs = [];
    let fgPaint = fg;
    if (d.fgMode === 'linear') {
      const a = (+d.gradAngle || 0) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
      const half = (Math.abs(dx) + Math.abs(dy)) * size / 2, cx = ox + size / 2, cy = oy + size / 2;
      defs.push('<linearGradient id="' + uid + 'fg" gradientUnits="userSpaceOnUse" x1="' + r3(cx - dx * half) + '" y1="' + r3(cy - dy * half) + '" x2="' + r3(cx + dx * half) + '" y2="' + r3(cy + dy * half) + '"><stop offset="0" stop-color="' + fg + '"/><stop offset="1" stop-color="' + fg2 + '"/></linearGradient>');
      fgPaint = 'url(#' + uid + 'fg)';
    } else if (d.fgMode === 'radial') {
      defs.push('<radialGradient id="' + uid + 'fg" gradientUnits="userSpaceOnUse" cx="' + r3(ox + size / 2) + '" cy="' + r3(oy + size / 2) + '" r="' + r3(size * 0.7071) + '"><stop offset="0" stop-color="' + fg + '"/><stop offset="1" stop-color="' + fg2 + '"/></radialGradient>');
      fgPaint = 'url(#' + uid + 'fg)';
    }
    let bgPaint = d.bgMode === 'transparent' ? 'none' : bg;
    if (d.bgMode === 'gradient') {
      defs.push('<linearGradient id="' + uid + 'bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + bg + '"/><stop offset="1" stop-color="' + bg2 + '"/></linearGradient>');
      bgPaint = 'url(#' + uid + 'bg)';
    }
    const eyeO = d.customEyes ? hex(d.eyeOuterColor, fg) : fgPaint;
    const eyeI = d.customEyes ? hex(d.eyeInnerColor, fg) : fgPaint;

    // ---- body
    const out = [];
    const rr = W * 0.045;
    if (frame === 'box-bottom' || frame === 'box-top') {
      out.push('<rect width="' + r3(totalW) + '" height="' + r3(totalH) + '" rx="' + r3(rr * 1.4) + '" fill="' + fc + '"/>');
      if (bgPaint !== 'none') out.push('<rect x="' + r3(qx) + '" y="' + r3(qy) + '" width="' + r3(W) + '" height="' + r3(W) + '" rx="' + r3(rr) + '" fill="' + bgPaint + '"/>');
    } else if (frame === 'outline') {
      if (bgPaint !== 'none') out.push('<rect width="' + r3(totalW) + '" height="' + r3(totalH) + '" rx="' + r3(rr * 1.4) + '" fill="' + bgPaint + '"/>');
      out.push('<rect x="' + r3(t / 2) + '" y="' + r3(t / 2) + '" width="' + r3(totalW - t) + '" height="' + r3(totalH - t) + '" rx="' + r3(rr * 1.2) + '" fill="none" stroke="' + fc + '" stroke-width="' + r3(t) + '"/>');
    } else if (bgPaint !== 'none') {
      out.push('<rect width="' + r3(totalW) + '" height="' + r3(totalH) + '"' + (frame !== 'none' ? ' rx="' + r3(rr) + '"' : '') + ' fill="' + bgPaint + '"/>');
    }

    out.push('<path fill="' + fgPaint + '" d="' + dotsPath(d.dotStyle, size, size, dark, free, ox, oy) + '"/>');
    [[0, 0, 0], [1, size - 7, 0], [2, 0, size - 7]].forEach(([pos, x, y]) => {
      const e = eyePaths(d, pos, ox + x, oy + y);
      out.push('<path fill="' + eyeO + '" fill-rule="evenodd" d="' + e.outer + '"/>');
      out.push('<path fill="' + eyeI + '" d="' + e.inner + '"/>');
    });

    if (zone) {
      const b = zone.back;
      const lbc = hex(d.logoBgColor, '#ffffff');
      if (d.logoBg === 'circle') out.push('<circle cx="' + r3(b.x + b.w / 2) + '" cy="' + r3(b.y + b.w / 2) + '" r="' + r3(b.w / 2) + '" fill="' + lbc + '"/>');
      else if (d.logoBg === 'square') out.push('<rect x="' + r3(b.x) + '" y="' + r3(b.y) + '" width="' + r3(b.w) + '" height="' + r3(b.w) + '" fill="' + lbc + '"/>');
      else if (d.logoBg === 'rounded') out.push('<rect x="' + r3(b.x) + '" y="' + r3(b.y) + '" width="' + r3(b.w) + '" height="' + r3(b.w) + '" rx="' + r3(b.w * 0.2) + '" fill="' + lbc + '"/>');
      if (!opts.omitLogoImage) {
        out.push('<image x="' + r3(logoRect.x) + '" y="' + r3(logoRect.y) + '" width="' + r3(logoRect.w) + '" height="' + r3(logoRect.h) + '" preserveAspectRatio="xMidYMid meet" href="' + esc(d.logo) + '" xlink:href="' + esc(d.logo) + '"/>');
      }
    }

    if (label && text) {
      if (!label.bare) {
        out.push('<rect x="' + r3(label.x) + '" y="' + r3(label.y) + '" width="' + r3(label.w) + '" height="' + r3(label.h) + '" rx="' + r3(label.h * 0.28) + '" fill="' + label.fill + '"/>');
        if (label.tip) {
          const cx = totalW / 2, s = band * 0.16;
          out.push('<path fill="' + label.fill + '" d="M' + r3(cx - s) + ' ' + r3(label.y + 0.5) + 'L' + r3(cx) + ' ' + r3(label.y - s * 1.1) + 'L' + r3(cx + s) + ' ' + r3(label.y + 0.5) + 'Z"/>');
        }
      }
      let fs = label.h * 0.46;
      const maxW = label.w * 0.84;
      const est = (n) => n * fs * 0.64 + (n - 1) * fs * 0.06;
      if (est(text.length) > maxW) fs = fs * maxW / est(text.length);
      out.push('<text x="' + r3(label.x + label.w / 2) + '" y="' + r3(label.y + label.h / 2 + fs * 0.36) + '" text-anchor="middle" font-family="Inter, \'Segoe UI\', Roboto, Helvetica, Arial, sans-serif" font-weight="800" font-size="' + r3(fs) + '" letter-spacing="' + r3(fs * 0.06) + '" fill="' + label.color + '">' + esc(text) + '</text>');
    }

    const svg = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ' + r3(totalW) + ' ' + r3(totalH) + '" width="' + r3(totalW * 10) + '" height="' + r3(totalH * 10) + '">' +
      (defs.length ? '<defs>' + defs.join('') + '</defs>' : '') + out.join('') + '</svg>';
    return { svg, w: totalW, h: totalH, logoRect, excavated, modules: size, W };
  }

  /* ----------------------------------------------------------- app state */
  const saved = store.get('wt_qr_state', null);
  const state = {
    type: 'url',
    content: {},
    design: Object.assign({}, DEFAULT_DESIGN)
  };
  TYPES.forEach((t) => {
    state.content[t.id] = {};
    allFields(t).forEach((f) => { if (f.def != null) state.content[t.id][f.k] = f.def; });
  });
  if (saved && saved.design) {
    if (typeById[saved.type]) state.type = saved.type;
    Object.keys(saved.content || {}).forEach((k) => { if (state.content[k]) Object.assign(state.content[k], saved.content[k]); });
    Object.keys(DEFAULT_DESIGN).forEach((k) => { if (saved.design[k] !== undefined) state.design[k] = saved.design[k]; });
  }
  let logoImg = null; // raster version of the logo for canvas drawing
  let current = null; // { payload, q, built }

  function persist() {
    const ok = store.set('wt_qr_state', { type: state.type, content: state.content, design: state.design });
    if (!ok && state.design.logo) store.set('wt_qr_state', { type: state.type, content: state.content, design: Object.assign({}, state.design, { logo: null }) });
  }

  /* --------------------------------------------------------- build UI */
  function svgIcon(inner) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + inner + '</svg>'; }

  function renderTypes() {
    $('types').innerHTML = TYPES.map((t) => '<button type="button" class="type-btn" data-type="' + t.id + '" aria-pressed="' + (t.id === state.type) + '">' + svgIcon(ICONS[t.id]) + esc(t.label) + '</button>').join('');
  }

  function fieldHtml(t, f) {
    if (f.note) return '<p class="field full muted" style="margin:0">' + esc(f.note) + '</p>';
    const id = 'f-' + t.id + '-' + f.k, val = state.content[t.id][f.k];
    const cls = 'field' + (f.full ? ' full' : '');
    if (f.type === 'check') return '<div class="' + cls + '" style="justify-content:flex-end"><label class="check"><input type="checkbox" id="' + id + '" data-k="' + f.k + '"' + (val ? ' checked' : '') + '> ' + esc(f.label) + '</label></div>';
    if (f.type === 'button') return '<div class="' + cls + '" style="justify-content:flex-end"><button type="button" class="btn btn-sm" data-action="' + f.k + '">' + esc(f.label) + '</button></div>';
    let input;
    const ph = f.ph ? ' placeholder="' + esc(f.ph) + '"' : '';
    if (f.type === 'textarea') input = '<textarea id="' + id + '" data-k="' + f.k + '"' + ph + ' rows="3">' + esc(val || '') + '</textarea>';
    else if (f.type === 'select') input = '<select id="' + id + '" data-k="' + f.k + '">' + f.opts.map((o) => '<option value="' + o[0] + '"' + (o[0] === val ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
    else input = '<input type="' + (f.type || 'text') + '" id="' + id + '" data-k="' + f.k + '"' + ph + ' value="' + esc(val || '') + '"' + (f.type === 'number' ? ' step="any"' : '') + ' autocomplete="off">';
    return '<div class="' + cls + '"><label for="' + id + '">' + esc(f.label) + '</label>' + input + '</div>';
  }

  function renderFields() {
    const t = typeById[state.type];
    $('fields').innerHTML = t.fields.map((f) => {
      if (f.group) {
        const open = f.fields.some((g) => state.content[t.id][g.k]);
        return '<details class="more"' + (open ? ' open' : '') + '><summary>' + esc(f.group) + '</summary><div class="fields">' + f.fields.map((g) => fieldHtml(t, g)).join('') + '</div></details>';
      }
      return fieldHtml(t, f);
    }).join('');
  }

  // Small sample pattern for the shape pickers
  const SAMPLE = ['1101011', '0110110', '1011101', '1110011', '0101110', '1100101', '0111011'].map((r) => r.split('').map((c) => c === '1'));
  function dotThumb(style) {
    const dk = (x, y) => x >= 0 && y >= 0 && x < 7 && y < 7 && SAMPLE[y][x];
    const fr = (x, y) => x >= 0 && y >= 0 && x < 7 && y < 7;
    return '<svg viewBox="-0.5 -0.5 8 8" aria-hidden="true"><path fill="currentColor" d="' + dotsPath(style, 7, 7, dk, fr, 0, 0) + '"/></svg>';
  }
  function eyeThumb(kind, style) {
    const d = { eyeOuter: kind === 'outer' ? style : 'square', eyeInner: kind === 'inner' ? style : 'square' };
    const e = eyePaths(d, 0, 0, 0);
    return '<svg viewBox="-0.5 -0.5 8 8" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" opacity="' + (kind === 'outer' ? 1 : 0.25) + '" d="' + e.outer + '"/><path fill="currentColor" opacity="' + (kind === 'inner' ? 1 : 0.25) + '" d="' + e.inner + '"/></svg>';
  }
  function frameThumb(f) {
    const g = '<rect x="7" y="5" width="16" height="16" rx="1" fill="currentColor" opacity=".3"/>';
    const m = {
      none: '<rect x="7" y="7" width="16" height="16" rx="1" fill="currentColor" opacity=".3"/>',
      bottom: g + '<rect x="6" y="23" width="18" height="5" rx="1.5" fill="currentColor"/>',
      bubble: g + '<path d="M13 23l2-2 2 2z" fill="currentColor"/><rect x="6" y="23" width="18" height="5" rx="1.5" fill="currentColor"/>',
      'box-bottom': '<rect x="5" y="3" width="20" height="26" rx="2" fill="currentColor"/><rect x="7" y="5" width="16" height="16" rx="1" fill="#fff"/><rect x="9" y="7" width="12" height="12" fill="currentColor" opacity=".3"/>',
      'box-top': '<rect x="5" y="3" width="20" height="26" rx="2" fill="currentColor"/><rect x="7" y="11" width="16" height="16" rx="1" fill="#fff"/><rect x="9" y="13" width="12" height="12" fill="currentColor" opacity=".3"/>',
      outline: '<rect x="5.5" y="3.5" width="19" height="25" rx="2" fill="none" stroke="currentColor"/><rect x="8" y="6" width="14" height="14" fill="currentColor" opacity=".3"/><rect x="9" y="23" width="12" height="2.5" rx="1" fill="currentColor"/>'
    };
    return '<svg viewBox="0 0 30 32" aria-hidden="true">' + m[f] + '</svg>';
  }
  function renderOpts(id, list, key, thumb) {
    $(id).innerHTML = list.map(([v, label]) => '<button type="button" class="opt" data-key="' + key + '" data-v="' + v + '" aria-pressed="' + (state.design[key] === v) + '" title="' + esc(label) + '">' + thumb(v) + '<span>' + esc(label) + '</span></button>').join('');
  }

  function renderPresets() {
    let q;
    try { q = QR.encode('https://workwithtool.com', { ecl: 'M' }); } catch (e) { return; }
    $('presets').innerHTML = PRESETS.map((p, i) => {
      const d = Object.assign({}, DEFAULT_DESIGN, p.d, { logo: null, margin: 2, frameText: 'SCAN ME' });
      const b = buildSvg(q, d, { uid: 'p' + i });
      return '<button type="button" class="preset" data-preset="' + i + '" title="' + esc(p.name) + '">' + b.svg + '<div>' + esc(p.name) + '</div></button>';
    }).join('');
  }

  function renderSavedStyles() {
    const list = store.get('wt_qr_styles', []);
    $('savedStyles').innerHTML = list.length ? list.map((s, i) => '<span class="saved-item"><button type="button" data-apply="' + i + '">' + esc(s.name) + '</button><button type="button" data-del="' + i + '" aria-label="Delete ' + esc(s.name) + '">✕</button></span>').join('')
      : '<span class="muted">Save a style to reuse it on your next QR code.</span>';
  }

  function colorControl(el) {
    const key = el.dataset.key;
    el.innerHTML = '<input type="color" aria-label="' + key + ' color"><input type="text" maxlength="7" spellcheck="false" aria-label="' + key + ' hex">';
    const [pick, txt] = el.querySelectorAll('input');
    pick.addEventListener('input', () => { txt.value = pick.value; setDesign(key, pick.value); });
    txt.addEventListener('input', () => {
      let v = txt.value.trim();
      if (/^[0-9a-f]{6}$/i.test(v)) v = '#' + v;
      if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
      if (/^#[0-9a-f]{6}$/i.test(v)) { pick.value = v.toLowerCase(); setDesign(key, v.toLowerCase()); }
    });
  }

  function syncDesignControls() {
    const d = state.design;
    document.querySelectorAll('.color[data-key]').forEach((el) => {
      const [pick, txt] = el.querySelectorAll('input');
      const v = hex(d[el.dataset.key], '#000000');
      pick.value = v;
      if (document.activeElement !== txt) txt.value = v;
    });
    document.querySelectorAll('.opt[data-key]').forEach((b) => b.setAttribute('aria-pressed', String(d[b.dataset.key] === b.dataset.v)));
    [['fgMode', 'fgMode'], ['bgMode', 'bgMode'], ['logoBg', 'logoBg']].forEach(([id, key]) => {
      $(id).querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(d[key] === b.dataset.v)));
    });
    $('gradAngle').value = d.gradAngle; $('gradAngleVal').textContent = d.gradAngle + '°';
    $('customEyes').checked = !!d.customEyes;
    $('clearBehind').checked = !!d.clearBehind;
    $('logoSize').value = d.logoSize; $('logoSizeVal').textContent = d.logoSize + '%';
    $('logoPad').value = d.logoPad; $('logoPadVal').textContent = d.logoPad;
    $('ecl').value = d.ecl;
    $('margin').value = d.margin; $('marginVal').textContent = d.margin;
    if (document.activeElement !== $('frameText')) $('frameText').value = d.frameText;
    $('logoEmpty').classList.toggle('hidden', !!d.logo);
    $('logoSet').classList.toggle('hidden', !d.logo);
    if (d.logo) $('logoThumb').src = d.logo;
    const show = {
      fgGrad: d.fgMode !== 'solid', fgLinear: d.fgMode === 'linear', customEyes: !!d.customEyes,
      bgColor: d.bgMode !== 'transparent', bgGrad: d.bgMode === 'gradient', logoBgColor: d.logoBg !== 'none', frame: d.frame !== 'none'
    };
    document.querySelectorAll('[data-show]').forEach((el) => el.classList.toggle('hidden', !show[el.dataset.show]));
  }

  function setDesign(key, value) {
    state.design[key] = value;
    syncDesignControls();
    scheduleRender();
  }
  function applyStyle(obj) {
    STYLE_KEYS.forEach((k) => { state.design[k] = DEFAULT_DESIGN[k]; });
    Object.keys(obj).forEach((k) => { if (STYLE_KEYS.indexOf(k) > -1) state.design[k] = obj[k]; });
    syncDesignControls();
    scheduleRender();
  }

  /* ------------------------------------------------------------- render */
  let rafId = 0;
  function scheduleRender() {
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(renderNow);
  }

  function eclFor(d) { return d.ecl; }

  function renderNow() {
    const payload = buildPayload(state.type, state.content[state.type]);
    const empty = !payload;
    const text = empty ? 'https://workwithtool.com' : payload;
    const counter = $('counter');
    let q;
    try {
      q = QR.encode(text, { ecl: eclFor(state.design) });
    } catch (e) {
      const max = QR.maxBytes(state.design.ecl);
      counter.textContent = 'Too much content for one QR code (' + new TextEncoder().encode(text).length + ' bytes; the limit at this error correction level is ' + max + '). Shorten it or lower error correction under Advanced.';
      counter.className = 'counter bad';
      current = null;
      $('preview').style.opacity = '0.25';
      setScan('bad', 'Content is too long', []);
      $('stats').innerHTML = '';
      setDownloads(false);
      return;
    }
    const bytes = new TextEncoder().encode(text).length;
    counter.className = 'counter';
    counter.textContent = empty ? 'Fill in the details above. The preview shows an example until then.' : bytes + ' characters (bytes) · ' + (q.version <= 10 ? 'compact, easy to scan' : q.version <= 20 ? 'fine for most uses' : 'dense – print it larger') + '';
    const built = buildSvg(q, state.design, { uid: 'v' });
    current = { payload: text, q, built, empty };
    const pv = $('preview');
    pv.innerHTML = built.svg;
    pv.style.opacity = empty ? '0.35' : '1';
    renderStats();
    setDownloads(!empty);
    persist();
    scheduleScan();
  }

  function renderStats() {
    const { q, built } = current;
    const used = Math.round(q.usedBits / q.capacityBits * 100);
    const mm = built.W * 0.4; // 0.4 mm per module = safe minimum for phone cameras
    const names = { L: 'Low 7%', M: 'Medium 15%', Q: 'Quartile 25%', H: 'High 30%' };
    const boosted = q.ecl !== state.design.ecl ? ' <span title="Raised for free: there was room for stronger error correction">↑</span>' : '';
    $('stats').innerHTML =
      '<div>Version <b>' + q.version + '</b> (' + q.size + '×' + q.size + ')</div>' +
      '<div>Error correction <b>' + names[q.ecl] + '</b>' + boosted + '</div>' +
      '<div>Data mode <b>' + q.mode + '</b></div>' +
      '<div>Capacity used <b>' + used + '%</b></div>' +
      '<div style="grid-column:1/-1">Smallest print size ≈ <b>' + Math.max(1.5, mm / 10).toFixed(1) + ' cm</b> wide · scan distance ≈ 10 × width</div>';
  }

  function setDownloads(on) {
    document.querySelectorAll('[data-dl], #copyBtn, #copyTextBtn').forEach((b) => { b.disabled = !on; });
  }

  /* -------------------------------------------------------- rasterising */
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('IMAGE_LOAD'));
      img.src = src;
    });
  }

  /** Draws a built QR onto a new canvas. width = output width in px. */
  async function rasterize(q, d, width, opts) {
    opts = opts || {};
    const b = buildSvg(q, d, { uid: 'r', omitLogoImage: true });
    const scale = width / b.w;
    const W = Math.round(b.w * scale), H = Math.round(b.h * scale);
    const svg = b.svg.replace(/ width="[\d.]+" height="[\d.]+">/, ' width="' + W + '" height="' + H + '">');
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try {
      const img = await loadImage(url);
      const canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (opts.flatten) { ctx.fillStyle = opts.flatten; ctx.fillRect(0, 0, W, H); }
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, W, H);
      if (b.logoRect && logoImg && d.logo) {
        const r = b.logoRect, iw = logoImg.naturalWidth || logoImg.width, ih = logoImg.naturalHeight || logoImg.height;
        const k = Math.min(r.w / iw, r.h / ih);
        const dw = iw * k * scale, dh = ih * k * scale;
        ctx.drawImage(logoImg, r.x * scale + (r.w * scale - dw) / 2, r.y * scale + (r.h * scale - dh) / 2, dw, dh);
      }
      return canvas;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  function canvasBlob(canvas, type, quality) {
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('BLOB'))), type, quality));
  }

  /* ---------------------------------------------------------- scan test */
  let jsqrPromise = null;
  function loadJsQR() {
    if (window.jsQR) return Promise.resolve(window.jsQR);
    if (!jsqrPromise) {
      jsqrPromise = new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
        s.async = true;
        s.onload = () => resolve(window.jsQR || null);
        s.onerror = () => { jsqrPromise = null; resolve(null); };
        document.head.appendChild(s);
      });
    }
    return jsqrPromise;
  }
  let detector = null;
  try {
    if ('BarcodeDetector' in window) detector = new window.BarcodeDetector({ formats: ['qr_code'] });
  } catch (e) { detector = null; }

  let zxPromise = null;
  function loadZXing() {
    if (window.ZXingWASM && window.ZXingWASM.readBarcodes) return Promise.resolve(window.ZXingWASM);
    if (!zxPromise) {
      zxPromise = new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.9/dist/iife/reader/index.js';
        s.async = true;
        s.onload = () => resolve(window.ZXingWASM && window.ZXingWASM.readBarcodes ? window.ZXingWASM : null);
        s.onerror = () => { zxPromise = null; resolve(null); };
        document.head.appendChild(s);
      });
    }
    return zxPromise;
  }

  /**
   * Tries several independent decoders (ZXing – the engine family most phone
   * scanners use –, the browser's own BarcodeDetector, and jsQR).
   * Resolves true when any of them reads exactly the expected text.
   */
  async function decodeCanvas(canvas, expected, libs) {
    const ctx = canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    if (libs.zx) {
      try {
        const res = await libs.zx.readBarcodes(data, { formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 1 });
        if (res && res.some((r) => r.isValid !== false && r.text === expected)) return true;
      } catch (e) { /* try the next decoder */ }
    }
    if (detector) {
      try {
        const res = await detector.detect(canvas);
        if (res && res.some((r) => r.rawValue === expected)) return true;
      } catch (e) { /* ignore */ }
    }
    if (libs.jsQR) {
      const r = libs.jsQR(data.data, canvas.width, canvas.height, { inversionAttempts: 'attemptBoth' });
      if (r && r.data === expected) return true;
    }
    return false;
  }
  function loadDecoders() {
    return Promise.all([loadZXing(), loadJsQR()]).then(([zx, jsQR]) => ({ zx, jsQR }));
  }

  function luminance(c) {
    const n = parseInt(c.slice(1), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  }
  function contrast(a, b) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

  function designWarnings(d, q, built) {
    const tips = [];
    const fgs = [d.fg].concat(d.fgMode !== 'solid' ? [d.fg2] : []).concat(d.customEyes ? [d.eyeOuterColor, d.eyeInnerColor] : []).map((c) => hex(c, '#000000'));
    const bgs = d.bgMode === 'transparent' ? ['#ffffff'] : [d.bg].concat(d.bgMode === 'gradient' ? [d.bg2] : []).map((c) => hex(c, '#ffffff'));
    let minC = 99, inverted = false;
    fgs.forEach((f) => bgs.forEach((b) => { minC = Math.min(minC, contrast(f, b)); if (luminance(f) > luminance(b)) inverted = true; }));
    if (minC < 2.5) tips.severe = true;
    if (minC < 3) tips.push('Low contrast (' + minC.toFixed(1) + ':1). Use a darker pattern or a lighter background – aim for at least 4:1.');
    else if (minC < 4) tips.push('Contrast is a bit low (' + minC.toFixed(1) + ':1). Darker colors scan faster.');
    if (inverted) tips.push('Light pattern on a dark background: some older scanner apps cannot read inverted codes.');
    if (d.bgMode === 'transparent') tips.push('Transparent background: place it on a light, plain surface.');
    if (+d.margin < 2 && d.frame === 'none') tips.push('The white border is very thin. Keep at least 2–4 modules of empty space around the code.');
    if (built.excavated && q) {
      const share = built.excavated / (q.size * q.size);
      const limit = { L: 0.03, M: 0.07, Q: 0.12, H: 0.15 }[q.ecl];
      if (share > limit) tips.push('The logo hides a lot of the code. Make it smaller or set error correction to High.');
    }
    if (d.logo && !d.clearBehind && d.logoBg === 'none') tips.push('Tip: turn on "Hide the pattern behind the logo" or add a logo background for a cleaner scan.');
    return tips;
  }

  function setScan(kind, title, tips) {
    $('scan').className = 'scan ' + kind;
    $('scanTitle').textContent = title;
    $('scanTips').innerHTML = tips.map((t) => '<li>' + esc(t) + '</li>').join('');
  }

  let scanTimer = 0, scanToken = 0;
  function scheduleScan() {
    clearTimeout(scanTimer);
    const token = ++scanToken;
    setScan('', 'Testing scan…', []);
    scanTimer = setTimeout(() => runScan(token), 350);
  }
  async function runScan(token) {
    if (!current) return;
    const { q, payload, built, empty } = current;
    const d = state.design;
    const tips = designWarnings(d, q, built);
    const libs = await loadDecoders();
    if (token !== scanToken) return;
    if (!libs.zx && !libs.jsQR && !detector) { setScan('warn', 'Scan test unavailable offline – test with your phone camera.', tips); return; }
    let okBig = false, okSmall = false;
    try {
      const flatten = d.bgMode === 'transparent' ? '#ffffff' : null;
      const W = built.w;
      for (const ppm of [6, 4]) {
        const c = await rasterize(q, d, Math.round(W * ppm), { flatten });
        if (token !== scanToken) return;
        if (await decodeCanvas(c, payload, libs)) { okBig = true; break; }
      }
      if (okBig) {
        const c = await rasterize(q, d, Math.round(W * 2.2), { flatten });
        if (token !== scanToken) return;
        okSmall = await decodeCanvas(c, payload, libs);
      }
    } catch (e) {
      if (token !== scanToken) return;
      setScan('warn', 'Could not run the scan test – please test with your phone camera.', tips);
      return;
    }
    if (token !== scanToken) return;
    if (empty) { setScan('', 'Example preview – add your content above.', []); return; }
    if (okBig && tips.severe) setScan('bad', 'Risky: the colors are too close for phone cameras', tips);
    else if (okBig && okSmall) setScan(tips.length ? 'warn' : 'ok', tips.length ? 'Scan test passed – with tips below' : 'Scan test passed – scans even when printed small', tips);
    else if (okBig) setScan('ok', 'Scan test passed', ['Reads well at normal size. Print it at least ' + Math.max(2, built.W * 0.05).toFixed(1) + ' cm wide.'].concat(tips));
    else setScan('bad', 'Scan test failed – phones may not read this design',
      (tips.length ? tips : []).concat(['Try: a simpler body pattern (Square or Rounded), a smaller logo, High error correction, or stronger contrast.']));
  }

  /* ------------------------------------------------------------- export */
  function baseName() {
    const p = current.payload;
    if (state.type === 'url') return 'qr-' + slug(p, 40);
    if (state.type === 'wifi') return 'qr-wifi-' + slug(state.content.wifi.ssid || 'network', 30);
    if (state.type === 'vcard') return 'qr-contact-' + slug([state.content.vcard.first, state.content.vcard.last].join(' '), 30);
    return 'qr-' + state.type;
  }

  async function exportAs(fmt) {
    if (!current || current.empty) return;
    const err = $('dlError');
    err.classList.add('hidden');
    const d = state.design, px = +$('dlSize').value;
    try {
      if (fmt === 'svg') {
        const b = buildSvg(current.q, d, { uid: 'x' });
        saveBlob(new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + b.svg], { type: 'image/svg+xml' }), baseName() + '.svg');
      } else if (fmt === 'pdf') {
        const c = await rasterize(current.q, d, Math.min(px, 4096));
        saveBlob(await canvasToPdf(c), baseName() + '.pdf');
      } else {
        const type = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[fmt];
        const flatten = fmt === 'jpg' ? (d.bgMode === 'transparent' ? '#ffffff' : hex(d.bg, '#ffffff')) : null;
        const c = await rasterize(current.q, d, px, { flatten });
        saveBlob(await canvasBlob(c, type, 0.95), baseName() + '.' + fmt);
      }
      toast('Downloaded ' + fmt.toUpperCase());
    } catch (e) {
      err.textContent = px >= 8192 ? 'Your browser could not create such a large image. Try 4096 px or use SVG.' : 'Could not create the file. Please try again or choose another format.';
      err.classList.remove('hidden');
    }
  }

  /** Minimal PDF writer: one page with the image at 300 dpi, transparency kept. */
  async function canvasToPdf(canvas) {
    const W = canvas.width, H = canvas.height;
    const enc = new TextEncoder();
    let imgObj, smaskObj = null;
    const deflate = async (u8) => {
      const cs = new CompressionStream('deflate');
      const stream = new Blob([u8]).stream().pipeThrough(cs);
      return new Uint8Array(await new Response(stream).arrayBuffer());
    };
    if (typeof CompressionStream !== 'undefined') {
      const px = canvas.getContext('2d').getImageData(0, 0, W, H).data;
      const rgb = new Uint8Array(W * H * 3), alpha = new Uint8Array(W * H);
      let hasAlpha = false;
      for (let i = 0, j = 0, k = 0; i < px.length; i += 4, j += 3, k++) {
        rgb[j] = px[i]; rgb[j + 1] = px[i + 1]; rgb[j + 2] = px[i + 2]; alpha[k] = px[i + 3];
        if (px[i + 3] !== 255) hasAlpha = true;
      }
      imgObj = { dict: '/Type/XObject/Subtype/Image/Width ' + W + '/Height ' + H + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/FlateDecode', data: await deflate(rgb) };
      if (hasAlpha) smaskObj = { dict: '/Type/XObject/Subtype/Image/Width ' + W + '/Height ' + H + '/ColorSpace/DeviceGray/BitsPerComponent 8/Filter/FlateDecode', data: await deflate(alpha) };
    } else {
      const flat = document.createElement('canvas');
      flat.width = W; flat.height = H;
      const fx = flat.getContext('2d');
      fx.fillStyle = '#fff'; fx.fillRect(0, 0, W, H); fx.drawImage(canvas, 0, 0);
      const jpg = new Uint8Array(await (await canvasBlob(flat, 'image/jpeg', 0.95)).arrayBuffer());
      imgObj = { dict: '/Type/XObject/Subtype/Image/Width ' + W + '/Height ' + H + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode', data: jpg };
    }
    const pw = r3(W / 300 * 72), ph = r3(H / 300 * 72);
    const content = enc.encode('q ' + pw + ' 0 0 ' + ph + ' 0 0 cm /Im0 Do Q');
    const objs = [];
    objs.push(enc.encode('<</Type/Catalog/Pages 2 0 R>>'));
    objs.push(enc.encode('<</Type/Pages/Kids[3 0 R]/Count 1>>'));
    objs.push(enc.encode('<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' + pw + ' ' + ph + ']/Resources<</XObject<</Im0 4 0 R>>>>/Contents 5 0 R>>'));
    const streamObj = (dict, data) => {
      const head = enc.encode('<<' + dict + '/Length ' + data.length + '>>\nstream\n');
      const tail = enc.encode('\nendstream');
      const o = new Uint8Array(head.length + data.length + tail.length);
      o.set(head, 0); o.set(data, head.length); o.set(tail, head.length + data.length);
      return o;
    };
    objs.push(streamObj(imgObj.dict + (smaskObj ? '/SMask 6 0 R' : ''), imgObj.data));
    objs.push(streamObj('', content));
    if (smaskObj) objs.push(streamObj(smaskObj.dict, smaskObj.data));
    const chunks = [enc.encode('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')];
    let offset = chunks[0].length;
    const offsets = [];
    objs.forEach((o, i) => {
      offsets.push(offset);
      const head = enc.encode((i + 1) + ' 0 obj\n'), tail = enc.encode('\nendobj\n');
      chunks.push(head, o, tail);
      offset += head.length + o.length + tail.length;
    });
    let xref = 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
    offsets.forEach((o) => { xref += String(o).padStart(10, '0') + ' 00000 n \n'; });
    xref += 'trailer\n<</Size ' + (objs.length + 1) + '/Root 1 0 R>>\nstartxref\n' + offset + '\n%%EOF\n';
    chunks.push(enc.encode(xref));
    return new Blob(chunks, { type: 'application/pdf' });
  }

  /* ---------------------------------------------------------------- zip */
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function makeZip(files) {
    const enc = new TextEncoder(), parts = [], central = [];
    const now = new Date();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    let offset = 0;
    files.forEach((f) => {
      const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true);
      lh.setUint32(18, size, true); lh.setUint32(22, size, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), name, f.data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, 0, true); ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true);
      ch.setUint32(20, size, true); ch.setUint32(24, size, true); ch.setUint16(28, name.length, true);
      ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + size;
    });
    const cdSize = central.reduce((s, p) => s + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: 'application/zip' });
  }

  /* --------------------------------------------------------------- bulk */
  function parseBulk() {
    const names = $('bulkNames').checked;
    const lines = $('bulkText').value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    return lines.slice(0, 2000).map((line, i) => {
      let name = '', data = line;
      if (names) {
        const m = line.match(/^("?)(.*?)\1\s*[,;\t]\s*(.+)$/);
        if (m) { name = m[2]; data = m[3].replace(/^"(.*)"$/, '$1'); }
      }
      return { name: name || String(i + 1).padStart(3, '0') + '-' + slug(data, 30), data };
    });
  }
  function updateBulkCount() {
    const n = parseBulk().length;
    $('bulkCount').textContent = n ? n + ' item' + (n > 1 ? 's' : '') + (n >= 2000 ? ' (max 2000)' : '') : '';
  }
  async function runBulk() {
    const items = parseBulk();
    const status = $('bulkStatus'), bar = $('bulkProgress'), btn = $('bulkBtn');
    if (!items.length) { status.textContent = 'Add at least one line first.'; return; }
    const fmt = $('bulkFormat').value, px = +$('bulkSize').value, d = state.design;
    btn.disabled = true; bar.classList.remove('hidden');
    const files = [], used = new Set(), skipped = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      let q;
      try { q = QR.encode(it.data, { ecl: d.ecl }); } catch (e) { skipped.push(i + 1); continue; }
      let base = slug(it.name, 60) || 'qr-' + (i + 1), name = base, n = 2;
      while (used.has(name)) name = base + '-' + n++;
      used.add(name);
      let data;
      if (fmt === 'svg') data = new TextEncoder().encode(buildSvg(q, d, { uid: 'b' }).svg);
      else {
        const flatten = fmt === 'jpg' ? (d.bgMode === 'transparent' ? '#ffffff' : hex(d.bg, '#ffffff')) : null;
        const c = await rasterize(q, d, px, { flatten });
        data = new Uint8Array(await (await canvasBlob(c, { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[fmt], 0.95)).arrayBuffer());
      }
      files.push({ name: name + '.' + fmt, data });
      bar.firstElementChild.style.width = Math.round((i + 1) / items.length * 100) + '%';
      status.textContent = 'Creating ' + (i + 1) + ' of ' + items.length + '…';
      if (i % 5 === 4) await new Promise((r) => setTimeout(r, 0));
    }
    if (files.length) saveBlob(makeZip(files), 'qr-codes-' + files.length + '.zip');
    status.textContent = files.length + ' QR code' + (files.length === 1 ? '' : 's') + ' saved in the ZIP.' + (skipped.length ? ' Skipped (too long): line ' + skipped.slice(0, 10).join(', ') + (skipped.length > 10 ? '…' : '') + '.' : '');
    btn.disabled = false;
    setTimeout(() => bar.classList.add('hidden'), 1200);
  }

  /* --------------------------------------------------------------- logo */
  async function setLogoFromSrc(src, isSvg) {
    const img = await loadImage(src);
    // Raster copy for canvas exports (max 1024 px), also normalises odd formats.
    const iw = img.naturalWidth || 512, ih = img.naturalHeight || 512;
    const k = Math.min(1, 1024 / Math.max(iw, ih));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(iw * (isSvg ? 1024 / Math.max(iw, ih) : k)));
    c.height = Math.max(1, Math.round(ih * (isSvg ? 1024 / Math.max(iw, ih) : k)));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const png = c.toDataURL('image/png');
    logoImg = await loadImage(png);
    state.design.logo = isSvg ? src : png;
    if (state.design.ecl !== 'H') { state.design.ecl = 'H'; toast('Error correction set to High so the logo scans well'); }
    syncDesignControls();
    scheduleRender();
  }
  function readLogoFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { toast('Please choose an image file'); return; }
    if (file.size > 8 * 1024 * 1024) { toast('Logo is too large (max 8 MB)'); return; }
    const fr = new FileReader();
    fr.onload = () => setLogoFromSrc(fr.result, file.type === 'image/svg+xml').catch(() => toast('This image could not be opened'));
    fr.readAsDataURL(file);
  }
  const LOGO_ICONS = ['url', 'wifi', 'phone', 'email', 'location', 'sms', 'event', 'vcard',
    '<path d="M12 3l2.7 5.6 6.1.8-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.8z"/>',
    '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    '<path d="M3 4h2l2.4 11h11L21 7H6.2"/><circle cx="9" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
    '<path d="M9 7v10l8-5z"/>'];
  function iconSvg(inner, color) {
    const body = ICONS[inner] || inner;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="512" height="512"><circle cx="24" cy="24" r="24" fill="' + color + '"/><g transform="translate(12 12)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + body + '</g></svg>';
  }
  function renderIcons() {
    $('iconOpts').innerHTML = LOGO_ICONS.map((ic, i) => '<button type="button" data-icon="' + i + '" aria-label="Icon ' + (i + 1) + '">' + iconSvg(ic, '#1f4bd8').replace(' width="512" height="512"', '') + '</button>').join('');
  }

  /* ------------------------------------------------------------- events */
  function bind() {
    $('types').addEventListener('click', (e) => {
      const b = e.target.closest('[data-type]');
      if (!b) return;
      state.type = b.dataset.type;
      renderTypes(); renderFields(); scheduleRender();
      const first = $('fields').querySelector('input,textarea');
      if (first) first.focus({ preventScroll: true });
    });
    const onField = (e) => {
      const el = e.target;
      if (!el.dataset || !el.dataset.k) return;
      state.content[state.type][el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value;
      scheduleRender();
    };
    $('fields').addEventListener('input', onField);
    $('fields').addEventListener('change', onField);
    $('fields').addEventListener('click', (e) => {
      const b = e.target.closest('[data-action="locate"]');
      if (!b) return;
      if (!navigator.geolocation) { toast('Location is not available in this browser'); return; }
      b.disabled = true; b.textContent = 'Finding you…';
      navigator.geolocation.getCurrentPosition((p) => {
        const c = state.content.location;
        c.lat = p.coords.latitude.toFixed(6); c.lng = p.coords.longitude.toFixed(6);
        renderFields(); scheduleRender();
      }, () => { toast('Could not get your location'); b.disabled = false; b.textContent = 'Use my current location'; }, { enableHighAccuracy: true, timeout: 10000 });
    });

    $('designPanel').addEventListener('click', (e) => {
      const opt = e.target.closest('.opt[data-key]');
      if (opt) { setDesign(opt.dataset.key, opt.dataset.v); return; }
      const seg = e.target.closest('.seg button');
      if (seg) {
        const key = { fgMode: 'fgMode', bgMode: 'bgMode', logoBg: 'logoBg' }[seg.parentElement.id];
        if (key) setDesign(key, seg.dataset.v);
        return;
      }
      const sw = e.target.closest('[data-swatch]');
      if (sw) { setDesign('fg', sw.dataset.swatch); return; }
      const pr = e.target.closest('[data-preset]');
      if (pr) { applyStyle(PRESETS[+pr.dataset.preset].d); toast(PRESETS[+pr.dataset.preset].name + ' style applied'); return; }
      const ap = e.target.closest('[data-apply]');
      if (ap) { const s = store.get('wt_qr_styles', [])[+ap.dataset.apply]; if (s) { applyStyle(s.d); toast(s.name + ' applied'); } return; }
      const del = e.target.closest('[data-del]');
      if (del) { const list = store.get('wt_qr_styles', []); list.splice(+del.dataset.del, 1); store.set('wt_qr_styles', list); renderSavedStyles(); return; }
      const ic = e.target.closest('[data-icon]');
      if (ic) {
        const svg = iconSvg(LOGO_ICONS[+ic.dataset.icon], hex(state.design.fg, '#1f4bd8'));
        setLogoFromSrc('data:image/svg+xml;base64,' + btoa(svg), true).catch(() => toast('Could not add the icon'));
      }
    });
    $('fgSwatches').innerHTML = SWATCHES.map((c) => '<button type="button" class="chip" data-swatch="' + c + '" style="background:' + c + '" aria-label="Color ' + c + '"></button>').join('');

    $('gradAngle').addEventListener('input', (e) => setDesign('gradAngle', +e.target.value));
    $('customEyes').addEventListener('change', (e) => setDesign('customEyes', e.target.checked));
    $('clearBehind').addEventListener('change', (e) => setDesign('clearBehind', e.target.checked));
    $('logoSize').addEventListener('input', (e) => setDesign('logoSize', +e.target.value));
    $('logoPad').addEventListener('input', (e) => setDesign('logoPad', +e.target.value));
    $('ecl').addEventListener('change', (e) => setDesign('ecl', e.target.value));
    $('margin').addEventListener('input', (e) => setDesign('margin', +e.target.value));
    $('frameText').addEventListener('input', (e) => setDesign('frameText', e.target.value));

    $('saveStyleBtn').addEventListener('click', () => {
      const list = store.get('wt_qr_styles', []);
      const d = {};
      STYLE_KEYS.forEach((k) => { d[k] = state.design[k]; });
      list.push({ name: 'My style ' + (list.length + 1), d });
      while (list.length > 12) list.shift();
      store.set('wt_qr_styles', list);
      renderSavedStyles();
      toast('Style saved in this browser');
    });
    $('resetStyleBtn').addEventListener('click', () => { applyStyle(DEFAULT_DESIGN); state.design.ecl = state.design.logo ? 'H' : 'M'; state.design.margin = 4; syncDesignControls(); scheduleRender(); });

    // Logo upload
    const drop = $('logoDrop'), input = $('logoInput');
    drop.addEventListener('click', () => input.click());
    drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
    input.addEventListener('change', () => { readLogoFile(input.files[0]); input.value = ''; });
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('dragover')));
    drop.addEventListener('drop', (e) => { e.preventDefault(); readLogoFile(e.dataTransfer.files[0]); });
    $('logoRemove').addEventListener('click', () => { state.design.logo = null; logoImg = null; syncDesignControls(); scheduleRender(); });

    // Downloads
    document.querySelectorAll('[data-dl]').forEach((b) => b.addEventListener('click', () => exportAs(b.dataset.dl)));
    $('copyBtn').addEventListener('click', async () => {
      try {
        const blob = rasterize(current.q, state.design, 1024).then((c) => canvasBlob(c, 'image/png'));
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        toast('Image copied – paste it anywhere');
      } catch (e) { toast('Copy is not supported here – use Download PNG'); }
    });
    $('copyTextBtn').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(current.payload); toast('QR content copied'); } catch (e) { toast('Could not copy'); }
    });

    // Bulk
    $('bulkText').addEventListener('input', updateBulkCount);
    $('bulkNames').addEventListener('change', updateBulkCount);
    $('bulkBtn').addEventListener('click', () => runBulk().catch(() => { $('bulkStatus').textContent = 'Something went wrong. Try a smaller size or fewer items.'; $('bulkBtn').disabled = false; }));
    $('csvBtn').addEventListener('click', () => $('csvInput').click());
    $('csvInput').addEventListener('change', () => {
      const f = $('csvInput').files[0];
      if (!f) return;
      f.text().then((txt) => {
        const lines = txt.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
        if (lines.length && /^(name|file|title)\s*[,;\t]/i.test(lines[0])) { lines.shift(); $('bulkNames').checked = true; }
        else if (lines.length && /^[^,;\t]+[,;\t]\s*\S/.test(lines[0]) && lines.every((l) => /[,;\t]/.test(l)) && !/^https?:/i.test(lines[0])) $('bulkNames').checked = true;
        $('bulkText').value = lines.join('\n');
        updateBulkCount();
        $('csvInput').value = '';
      });
    });
  }

  /* --------------------------------------------------------------- init */
  function init() {
    document.querySelectorAll('.color[data-key]').forEach(colorControl);
    renderTypes();
    renderFields();
    renderOpts('dotOpts', DOT_STYLES, 'dotStyle', dotThumb);
    renderOpts('eyeOuterOpts', EYE_OUTER, 'eyeOuter', (v) => eyeThumb('outer', v));
    renderOpts('eyeInnerOpts', EYE_INNER, 'eyeInner', (v) => eyeThumb('inner', v));
    renderOpts('frameOpts', FRAMES, 'frame', frameThumb);
    renderPresets();
    renderSavedStyles();
    renderIcons();
    bind();
    syncDesignControls();
    if (state.design.logo) {
      loadImage(state.design.logo).then((img) => {
        const c = document.createElement('canvas');
        const k = 1024 / Math.max(img.naturalWidth || 512, img.naturalHeight || 512);
        c.width = Math.round((img.naturalWidth || 512) * k); c.height = Math.round((img.naturalHeight || 512) * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        return loadImage(c.toDataURL('image/png'));
      }).then((img) => { logoImg = img; scheduleRender(); }).catch(() => { state.design.logo = null; syncDesignControls(); scheduleRender(); });
    }
    renderNow();
  }

  // Exposed for testing in the console
  window.WWTQR = { QR, buildSvg, buildPayload, state, rasterize, decodeCanvas, loadDecoders, makeZip, canvasToPdf, get current() { return current; } };

  init();
})();
