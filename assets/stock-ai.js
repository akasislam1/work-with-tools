/* Stock Metadata Generator and Image to Prompt (one engine, two pages).
   The visitor's own AI key is used: a small preview of each file goes from the browser straight to the AI company they picked.
   Our server never sees the files or the key. It only counts credits (see WT_LIMIT in site.js and "reserve" in api/acct.js).
   A page chooses its mode with <main id="sm" data-mode="metadata"> or data-mode="prompt". */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ fixed lists */
  // Adobe Stock wants the number, which is the position in this list (1 to 21).
  const ADOBE = ['Animals', 'Buildings and Architecture', 'Business', 'Drinks', 'The Environment', 'States of Mind', 'Food', 'Graphic Resources', 'Hobbies and Leisure', 'Industry', 'Landscapes', 'Lifestyle', 'People', 'Plants and Flowers', 'Culture and Religion', 'Science', 'Social Issues', 'Sports', 'Technology', 'Transport', 'Travel'];
  const SHUTTER = ['Abstract', 'Animals/Wildlife', 'Arts', 'Backgrounds/Textures', 'Beauty/Fashion', 'Buildings/Landmarks', 'Business/Finance', 'Celebrities', 'Education', 'Food and Drink', 'Healthcare/Medical', 'Holidays', 'Industrial', 'Interiors', 'Miscellaneous', 'Nature', 'Objects', 'Parks/Outdoor', 'People', 'Religion', 'Science', 'Signs/Symbols', 'Sports/Recreation', 'Technology', 'Transportation', 'Vintage'];
  const NOT_FOR_VIDEO = ['Abstract', 'Beauty/Fashion', 'Celebrities', 'Interiors', 'Miscellaneous', 'Parks/Outdoor', 'Vintage'];

  const PROVIDERS = {
    gemini: {
      name: 'Google Gemini', keyUrl: 'https://aistudio.google.com/app/apikey', maxImages: 3,
      models: ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.1-flash-lite'],
      list: (key) => ['https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } }],
      pick: (d) => (d.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent')).map((m) => m.name.replace(/^models\//, ''))
        .filter((id) => /^gemini-/.test(id) && !/image|tts|audio|live|embedding|robotics|computer|transcribe|veo|lyria/.test(id)),
      request: (key, model, prompt, images) => ['https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: images.map((b) => ({ inline_data: { mime_type: 'image/jpeg', data: b } })).concat([{ text: prompt }]) }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      }],
      text: (d) => {
        const c = (d.candidates || [])[0];
        const t = c && c.content && (c.content.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('');
        if (!t) throw fail('blocked', 'Gemini gave no answer for this file' + (d.promptFeedback && d.promptFeedback.blockReason ? ' (blocked: ' + d.promptFeedback.blockReason + ')' : '') + '. Try again or use another model.');
        return t;
      }
    },
    groq: openAiStyle('Groq', 'https://console.groq.com/keys', 'https://api.groq.com/openai/v1', ['qwen/qwen3.8-27b'],
      (d) => (d.data || []).filter((m) => m.active !== false).map((m) => m.id).filter((id) => /qwen3\.[6-9]|vision|llama-4|muse/i.test(id))),
    mistral: openAiStyle('Mistral', 'https://console.mistral.ai/api-keys', 'https://api.mistral.ai/v1', ['mistral-small-latest', 'mistral-medium-latest', 'mistral-large-latest'],
      (d) => (d.data || []).filter((m) => m.capabilities && m.capabilities.vision && m.capabilities.completion_chat).map((m) => m.id))
  };
  function openAiStyle(name, keyUrl, base, models, pick) {
    return {
      name, keyUrl, models, pick, maxImages: 3,
      list: (key) => [base + '/models', { headers: { Authorization: 'Bearer ' + key } }],
      request: (key, model, prompt, images) => [base + '/chat/completions', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({
          model, response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: [{ type: 'text', text: prompt }].concat(images.map((b) => ({ type: 'image_url', image_url: name === 'Groq' ? { url: 'data:image/jpeg;base64,' + b } : 'data:image/jpeg;base64,' + b }))) }]
        })
      }],
      text: (d) => {
        const t = d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
        const s = Array.isArray(t) ? t.map((p) => p.text || '').join('') : t;
        if (!s) throw fail('blocked', name + ' gave no answer for this file. Try again or use another model.');
        return s;
      }
    };
  }
  function fail(code, message, extra) { return Object.assign(new Error(message), { code }, extra || {}); }

  /* ------------------------------------------------------------------ text clean-up */
  const plain = (s) => String(s == null ? '' : s).normalize('NFKC').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  function clip(s, max) {
    s = plain(s);
    if (s.length <= max) return s;
    const cut = s.slice(0, max + 1), i = cut.lastIndexOf(' ');
    return cut.slice(0, i > max * 0.5 ? i : max).replace(/(?:\s+(?:and|or|of|with|in|on|at|the|a|an|for|to|by|from))+$/i, '').replace(/[\s,;:.\-]+$/, '');
  }
  const words = (s) => String(s || '').split(/[,;\n]+/).map((x) => plain(x).toLowerCase()).filter(Boolean);
  function cleanKeywords(list, o) {
    const banned = new Set(words(o.avoid)), seen = new Set(), out = [];
    words(o.must).concat(words(Array.isArray(list) ? list.join(',') : list)).forEach((k) => {
      k = k.replace(/^[#"'\-\s]+|["'.\s]+$/g, '');
      if (!k || k.length > 50 || seen.has(k) || banned.has(k)) return;
      seen.add(k); out.push(k);
    });
    return out.slice(0, o.keywords);
  }
  function parseJson(text) {
    let s = String(text).replace(/<think>[\s\S]*?<\/think>/g, '').replace(/```(?:json)?/gi, '').trim();
    const a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a < 0 || b < a) throw fail('format', 'The AI answer was not in the expected format. Please try again.');
    try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { throw fail('format', 'The AI answer was not in the expected format. Please try again.'); }
  }
  function matchCat(v, list) {
    const n = Number(v);
    if (list === ADOBE && Number.isInteger(n) && n >= 1 && n <= 21) return list[n - 1];
    const s = plain(v).toLowerCase();
    return list.find((c) => c.toLowerCase() === s) || '';
  }

  /* ------------------------------------------------------------------ prompts */
  function metadataPrompt(o, item) {
    const kind = item.kind === 'video' ? 'These are frames from ONE stock video clip, in order. Describe the clip as a whole, including the movement.' : item.kind === 'vector' ? 'This is a preview of ONE stock vector illustration.' : 'This is ONE stock image.';
    const notes = [];
    const look = {
      isolated: 'The subject is isolated on a plain or transparent background. Say so in the title and keywords.',
      silhouette: 'It is a silhouette. Use the word silhouette in the title and keywords.',
      icons: 'It is an icon or icon set. Use the word icon in the title and keywords.',
      pattern: 'It is a seamless pattern. Use "seamless pattern" in the title and keywords.'
    }[o.look];
    if (look) notes.push(look);
    if (words(o.avoid).length) notes.push('Never use these words: ' + words(o.avoid).join(', ') + '.');
    if (plain(o.custom)) notes.push('Extra instructions from the contributor: ' + plain(o.custom));
    return [
      'You write metadata for microstock contributors (Adobe Stock, Shutterstock, Freepik). ' + kind,
      'Answer with one JSON object only, in English, with these fields:',
      '"title": a clear, factual, searchable phrase about the main subject, action and setting. At most ' + o.title + ' characters. No commas, no quotes, no file names.',
      '"description": one natural factual sentence, different from the title. At most ' + o.desc + ' characters.',
      '"keywords": an array of exactly ' + o.keywords + ' different lowercase keywords a buyer would search for, most important first. Mostly single words, with a few common two-word phrases. Cover subject, action, setting, concept, mood, colour and use. No repeats, no plurals of a word already used.',
      '"adobe_category": exactly one of: ' + ADOBE.join('; ') + '.',
      '"shutterstock_categories": an array of one or two of: ' + SHUTTER.filter((c) => item.kind !== 'video' || !NOT_FOR_VIDEO.includes(c)).join('; ') + '.',
      o.ai ? '"prompt": a text-to-image prompt of about 40 words that would recreate this picture.' : '',
      'Rules: describe only what can be seen. No brand names, trademarks, artist names or names of real people. No camera data. No words like "stock photo" or "high quality".',
      notes.join('\n')
    ].filter(Boolean).join('\n');
  }
  function promptPrompt(o, item) {
    const style = {
      general: 'natural sentences that work in any image generator',
      midjourney: 'the short comma-separated style used with Midjourney. Do not add parameters such as --ar',
      sd: 'comma-separated tags used with Stable Diffusion, most important first',
      flux: 'detailed natural sentences, as used with Flux'
    }[o.target] || 'natural sentences';
    return [
      item.kind === 'video' ? 'These are frames from one video clip, in order.' : 'Look at this image.',
      'Write a text prompt that would let an AI image generator create a very similar but original picture.',
      'Answer with one JSON object only, in English: {"prompt": "...", "negative": "..."}.',
      '"prompt": about ' + o.promptWords + ' words, written as ' + style + '. Cover subject, composition, setting, lighting, colours, style and mood.',
      '"negative": a short comma-separated list of things to avoid.',
      'No brand names, artist names or names of real people.',
      plain(o.custom) ? 'Extra instructions: ' + plain(o.custom) : ''
    ].filter(Boolean).join('\n');
  }

  /* ------------------------------------------------------------------ CSV files */
  const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const safeCell = (s) => plain(s).replace(/^[=+\-@\s]+/, ''); // a spreadsheet must never read a title as a formula
  const CSV = {
    adobe: { label: 'Adobe Stock', file: 'adobe-stock.csv', make: (rows) => ['Filename,Title,Keywords,Category,Releases'].concat(rows.map((r) =>
      [q(r.name), q(safeCell(r.title).replace(/,/g, '')), q(r.keywords.slice(0, 49).join(',')), r.adobe ? ADOBE.indexOf(r.adobe) + 1 : '', ''].join(','))).join('\r\n') + '\r\n' },
    shutterstock: { label: 'Shutterstock', file: 'shutterstock.csv', make: (rows, o) => ['Filename,Description,Keywords,Categories,Illustration,Mature Content,Editorial'].concat(rows.map((r) =>
      [q(r.name), q(safeCell(r.desc || r.title)), q(r.keywords.slice(0, 50).join(',')), q(r.shutter.join(',')), r.kind === 'vector' || o.illustration ? 'Yes' : 'No', 'No', 'No'].join(','))).join('\r\n') + '\r\n' },
    freepik: { label: 'Freepik', file: 'freepik.csv', make: (rows, o) => [o.ai ? 'File name;Title;Keywords;Prompt;Model' : 'File name;Title;Keywords'].concat(rows.map((r) =>
      [q(r.name), q(safeCell(r.title)), q(r.keywords.join(','))].concat(o.ai ? [q(safeCell(r.prompt)), q(plain(o.aiModel))] : []).join(';'))).join('\r\n') + '\r\n' }
  };

  /* ------------------------------------------------------------------ file names */
  const extOf = (n) => { const i = n.lastIndexOf('.'); return i > 0 ? n.slice(i + 1) : ''; };
  const baseOf = (n) => { const i = n.lastIndexOf('.'); return i > 0 ? n.slice(0, i) : n; };
  function nameFiles(items, o) { // gives every item .outBase (no extension); names never repeat
    const used = new Set();
    items.forEach((it) => {
      let b = baseOf(it.file.name);
      if (o.rename && it.title) {
        const max = 25; // Adobe Stock allows 30 characters with the extension
        const parts = plain(it.title).normalize('NFD').replace(/[^\w\s-]/g, '').toLowerCase().split(/[\s_-]+/).filter(Boolean);
        let s = '';
        for (const p of parts) { if ((s ? s + o.sep + p : p).length > max) break; s = s ? s + o.sep + p : p; }
        b = s || (parts[0] || 'file').slice(0, max);
      }
      let name = b, i = 2;
      const ext = extOf(it.file.name).toLowerCase();
      const taken = (n) => used.has((n + '.' + (o.rename ? '' : ext)).toLowerCase());
      while (taken(name)) { const tail = o.sep + i++; name = (o.rename ? b.slice(0, 25 - tail.length) : b) + tail; }
      used.add((name + '.' + (o.rename ? '' : ext)).toLowerCase());
      it.outBase = name;
    });
  }
  const outName = (it) => it.outBase + (extOf(it.file.name) ? '.' + extOf(it.file.name) : '');
  const csvName = (it, o) => (o.csvExt ? it.outBase + '.' + o.csvExt : outName(it));

  /* ------------------------------------------------------------------ writing metadata into JPEG and PNG */
  const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const enc = new TextEncoder();
  function xmp(m) {
    return '<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">' +
      '<dc:title><rdf:Alt><rdf:li xml:lang="x-default">' + xml(m.title) + '</rdf:li></rdf:Alt></dc:title>' +
      '<dc:description><rdf:Alt><rdf:li xml:lang="x-default">' + xml(m.desc || m.title) + '</rdf:li></rdf:Alt></dc:description>' +
      '<dc:subject><rdf:Bag>' + m.keywords.map((k) => '<rdf:li>' + xml(k) + '</rdf:li>').join('') + '</rdf:Bag></dc:subject>' +
      '</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';
  }
  function join(parts) {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0;
    parts.forEach((p) => { out.set(p, i); i += p.length; });
    return out;
  }
  const u16 = (n) => new Uint8Array([(n >> 8) & 255, n & 255]);
  const u32 = (n) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
  function iptc(m) {
    const cut = (s, max) => { let b = enc.encode(s); while (b.length > max) { s = s.slice(0, -1); b = enc.encode(s); } return b; };
    const ds = (rec, num, bytes) => join([new Uint8Array([0x1c, rec, num]), u16(bytes.length), bytes]);
    const data = join([ds(1, 90, new Uint8Array([0x1b, 0x25, 0x47])), ds(2, 0, new Uint8Array([0, 4])), ds(2, 5, cut(m.title, 64))]
      .concat(m.keywords.map((k) => ds(2, 25, cut(k, 64)))).concat([ds(2, 120, cut(m.desc || m.title, 2000))]));
    return join([enc.encode('Photoshop 3.0\0'), enc.encode('8BIM'), u16(0x0404), new Uint8Array([0, 0]), u32(data.length), data, new Uint8Array(data.length % 2)]);
  }
  const starts = (b, at, s) => { for (let i = 0; i < s.length; i++) if (b[at + i] !== s.charCodeAt(i)) return false; return true; };
  const XMP_ID = 'http://ns.adobe.com/xap/1.0/\0';
  function embedJpeg(b, m) {
    if (b[0] !== 0xff || b[1] !== 0xd8) throw new Error('Not a JPEG file');
    const head = [], rest = []; let i = 2;
    while (i + 4 <= b.length && b[i] === 0xff) {
      const mk = b[i + 1];
      if (mk === 0xff) { i++; continue; } // padding
      if (mk === 0xda || mk === 0xd9) break;
      const len = (b[i + 2] << 8) | b[i + 3], seg = b.subarray(i, i + 2 + len);
      const oldXmp = mk === 0xe1 && (starts(b, i + 4, XMP_ID) || starts(b, i + 4, 'http://ns.adobe.com/xmp/extension/'));
      const oldIptc = mk === 0xed && starts(b, i + 4, 'Photoshop 3.0');
      if (!oldXmp && !oldIptc) (mk === 0xe0 || (mk === 0xe1 && starts(b, i + 4, 'Exif')) ? head : rest).push(seg); // JFIF and Exif stay first
      i += 2 + len;
    }
    const seg = (mk, body) => join([new Uint8Array([0xff, mk]), u16(body.length + 2), body]);
    return join([b.subarray(0, 2)].concat(head, [seg(0xe1, join([enc.encode(XMP_ID), enc.encode(xmp(m))])), seg(0xed, iptc(m))], rest, [b.subarray(i)]));
  }
  let crcTable = null;
  function crc32(b) {
    if (!crcTable) { crcTable = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcTable[n] = c; } }
    let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function embedPng(b, m) {
    if (!starts(b, 1, 'PNG')) throw new Error('Not a PNG file');
    const body = join([enc.encode('iTXtXML:com.adobe.xmp\0\0\0\0\0'), enc.encode(xmp(m))]);
    const out = [b.subarray(0, 8)]; let i = 8, first = true;
    while (i + 12 <= b.length) {
      const len = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0, end = i + 12 + len;
      if (!(starts(b, i + 4, 'iTXt') && starts(b, i + 8, 'XML:com.adobe.xmp'))) out.push(b.subarray(i, end));
      if (first) { out.push(u32(body.length - 4), body, u32(crc32(body))); first = false; } // right after IHDR
      i = end;
    }
    return join(out);
  }
  const canEmbed = (name) => /\.(jpe?g|png)$/i.test(name);
  async function withMetadata(file, m) {
    const b = new Uint8Array(await file.arrayBuffer());
    return /\.png$/i.test(file.name) ? embedPng(b, m) : embedJpeg(b, m);
  }

  /* ------------------------------------------------------------------ small previews for the AI */
  const EDGE = 768;
  const KINDS = { jpg: 'photo', jpeg: 'photo', png: 'photo', webp: 'photo', svg: 'vector', eps: 'vector', ai: 'vector', mp4: 'video', mov: 'video', webm: 'video', m4v: 'video' };
  const kindOf = (name) => KINDS[extOf(name).toLowerCase()] || '';
  function toJpeg(src, w, h) {
    const k = Math.min(1, EDGE / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  }
  function imagePreview(blob, svg) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob), img = new Image();
      const done = (f) => { try { f(); } catch (e) { reject(fail('file', 'This file could not be opened.')); } URL.revokeObjectURL(url); };
      img.onload = () => done(() => { const w = img.naturalWidth || EDGE, h = img.naturalHeight || EDGE, k = svg ? EDGE / Math.max(w, h) : 1; resolve(toJpeg(img, w * k, h * k)); });
      img.onerror = () => done(() => reject(fail('file', 'Your browser could not open this file.')));
      img.src = url;
    });
  }
  function videoFrames(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file), v = document.createElement('video');
      let timer = null;
      const end = (f, x) => { clearTimeout(timer); URL.revokeObjectURL(url); v.removeAttribute('src'); f(x); };
      const bad = () => end(reject, fail('file', 'Your browser could not read this video. MP4 (H.264) works best.'));
      timer = setTimeout(bad, 40000);
      v.muted = true; v.playsInline = true; v.preload = 'auto'; v.onerror = bad;
      v.onloadeddata = async () => {
        try {
          const out = [], d = Number.isFinite(v.duration) ? v.duration : 0;
          for (const p of d > 0 ? [0.12, 0.5, 0.88] : [0]) {
            if (d > 0) await new Promise((r) => { v.onseeked = r; v.currentTime = d * p; });
            out.push(toJpeg(v, v.videoWidth, v.videoHeight));
          }
          end(resolve, out);
        } catch (e) { bad(); }
      };
      v.src = url;
    });
  }
  const loaded = {};
  function script(url) {
    return loaded[url] || (loaded[url] = new Promise((resolve, reject) => {
      const s = document.createElement('script'); s.src = url; s.onload = resolve;
      s.onerror = () => { delete loaded[url]; reject(fail('net', 'A part of this tool could not be loaded. Check your internet connection and try again.')); };
      document.head.appendChild(s);
    }));
  }
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  async function vectorPreview(file) { // EPS and AI: the thumbnail Illustrator saves inside, or the PDF copy inside an .ai file
    const buf = await file.arrayBuffer();
    const text = new TextDecoder('latin1').decode(buf);
    const m = /<xmpGImg:image>([\s\S]*?)<\/xmpGImg:image>|xmpGImg:image="([^"]+)"/.exec(text);
    if (m) {
      try {
        const bin = atob((m[1] || m[2]).replace(/&#x?[0-9a-f]+;/gi, '').replace(/[^A-Za-z0-9+/=]/g, ''));
        return await imagePreview(new Blob([Uint8Array.from(bin, (c) => c.charCodeAt(0))], { type: 'image/jpeg' }));
      } catch (e) { /* damaged thumbnail: try the next way */ }
    }
    if (text.slice(0, 1024).includes('%PDF-')) {
      await script(PDFJS + 'pdf.min.js');
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
      const pdf = await window.pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise;
      const page = await pdf.getPage(1), v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: EDGE / Math.max(v1.width, v1.height) });
      const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      return toJpeg(c, c.width, c.height);
    }
    throw fail('file', 'This file has no preview inside. Add a JPG with the same name (for example ' + baseOf(file.name) + '.jpg) and it will be used as the preview.');
  }
  async function previews(item) {
    if (item.kind === 'video') return videoFrames(item.file);
    if (item.pair) return [await imagePreview(item.pair)];
    if (/\.svg$/i.test(item.file.name)) return [await imagePreview(new Blob([await item.file.arrayBuffer()], { type: 'image/svg+xml' }), true)];
    if (item.kind === 'vector') return [await vectorPreview(item.file)];
    return [await imagePreview(item.file)];
  }

  window.StockAI = { ADOBE, SHUTTER, PROVIDERS, CSV, clip, cleanKeywords, parseJson, matchCat, nameFiles, embedJpeg, embedPng, metadataPrompt, promptPrompt };

  /* ================================================================== the page */
  const root = document.getElementById('sm');
  if (!root) return;
  const MODE = root.dataset.mode === 'prompt' ? 'prompt' : 'metadata';
  const SLUG = window.WT_OWN_LIMIT;
  const $ = (id) => document.getElementById(id);
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'disabled' || k === 'checked') el[k] = v; else el.setAttribute(k, v === true ? '' : v);
    });
    kids.flat().forEach((c) => { if (c) el.append(c); });
    return el;
  }

  /* settings: remembered on this device. Keys are kept apart from the other settings. */
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or off */ } }
  };
  const FIELDS = ['title', 'desc', 'keywords', 'must', 'avoid', 'custom', 'look', 'illustration', 'ai', 'aiModel', 'rename', 'sep', 'csvExt', 'target', 'promptWords', 'speed'];
  const saved = store.get('sm_set') || {};
  let provider = PROVIDERS[saved.provider] ? saved.provider : 'gemini';
  const chosen = saved.models || {};
  const extra = {}; // models found with the visitor's key
  let keys = store.get('sm_keys') || {};
  let platform = CSV[saved.platform] ? saved.platform : 'adobe';
  FIELDS.forEach((f) => { const el = $('sm-' + f); if (!el || saved[f] === undefined) return; if (el.type === 'checkbox') el.checked = !!saved[f]; else el.value = saved[f]; });
  function opts() {
    const o = {};
    FIELDS.forEach((f) => { const el = $('sm-' + f); if (el) o[f] = el.type === 'checkbox' ? el.checked : el.type === 'range' || f === 'speed' ? Number(el.value) : el.value; });
    return o;
  }
  function saveSettings() { store.set('sm_set', Object.assign({}, store.get('sm_set'), opts(), { provider, platform, models: chosen })); }
  const keyList = () => String(keys[provider] || '').split(/[\s,]+/).filter(Boolean);

  function drawProvider() {
    const p = PROVIDERS[provider];
    $('sm-provider').value = provider;
    $('sm-key').value = keys[provider] || '';
    $('sm-keylink').href = p.keyUrl; $('sm-keylink').textContent = 'Get a ' + p.name + ' key';
    const list = [...new Set(p.models.concat(extra[provider] || [], chosen[provider] ? [chosen[provider]] : []))];
    $('sm-model').replaceChildren(...list.map((m) => h('option', { value: m, text: m })));
    $('sm-model').value = chosen[provider] || list[0];
    keyState();
  }
  function keyState(text, bad) {
    const el = $('sm-keystate');
    el.textContent = text || ''; el.className = 'sm-state' + (bad ? ' bad' : '');
    $('sm-keyopen').textContent = keyList().length ? 'AI key added' : 'Add AI key';
    $('sm-keyopen').classList.toggle('need', !keyList().length);
    $('sm-forget').hidden = !keys[provider];
  }
  const keyBox = $('sm-keybox'), setBox = $('sm-settings');
  let after = null; // files waiting for the key
  function openKey(list, text) { after = list || null; drawProvider(); keyState(text, !!text); if (!keyBox.open) keyBox.showModal(); $('sm-key').focus(); }
  $('sm-keyopen').addEventListener('click', () => openKey());
  $('sm-setopen').addEventListener('click', () => setBox.showModal());
  [keyBox, setBox].forEach((d) => {
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); // a click outside the box
    d.querySelector('[data-close]').addEventListener('click', () => d.close());
  });
  $('sm-provider').addEventListener('change', (e) => { provider = e.target.value; saveSettings(); drawProvider(); });
  $('sm-model').addEventListener('change', (e) => { chosen[provider] = e.target.value; saveSettings(); });
  $('sm-forget').addEventListener('click', () => { delete keys[provider]; store.set('sm_keys', keys); drawProvider(); });
  $('sm-keyform').addEventListener('submit', async (e) => { // save the key once the AI company accepts it, then carry on with what the person was doing
    e.preventDefault();
    const p = PROVIDERS[provider], value = $('sm-key').value.trim(), k = value.split(/[\s,]+/).filter(Boolean), btn = $('sm-keysave');
    if (!k.length) { keyState('Paste your key first.', true); return; }
    btn.disabled = true; keyState('Checking your key…');
    let bad = '';
    for (let i = 0; i < k.length && !bad; i++) {
      try {
        const r = await fetch(...p.list(k[i]));
        if (!r.ok && r.status !== 429 && r.status < 500) bad = p.name + ' did not accept ' + (k.length > 1 ? 'key ' + (i + 1) : 'this key') + '. Copy it again and make sure nothing is missing.';
        else if (r.ok) { const found = p.pick(await r.json()); if (found.length) extra[provider] = found; }
      } catch (err) { bad = 'Could not reach ' + p.name + '. Check your internet connection and try again.'; }
    }
    btn.disabled = false;
    if (bad) { keyState(bad, true); return; }
    keys[provider] = value; store.set('sm_keys', keys);
    const next = after; drawProvider(); keyBox.close(); note('');
    if (next) run(next.filter((it) => !it.removed));
  });
  keyBox.addEventListener('close', () => { after = null; });

  if ($('sm-target')) $('sm-target').addEventListener('change', saveSettings);
  root.querySelectorAll('input[type=range]').forEach((r) => {
    const out = root.querySelector('output[for="' + r.id + '"]'), show = () => { out.textContent = r.value; };
    r.addEventListener('input', show); show();
  });
  setBox.addEventListener('change', () => { saveSettings(); dependents(); names(); });
  function dependents() {
    if (MODE !== 'metadata') return;
    $('sm-aiModelBox').hidden = !$('sm-ai').checked;
    $('sm-sepBox').hidden = !$('sm-rename').checked;
    root.querySelectorAll('[data-platform]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.platform === platform)));
    $('sm-csvbtn').textContent = 'Download ' + CSV[platform].label + ' CSV';
    items.forEach(show);
  }
  // each card shows only what the chosen site asks for; switching the site never costs a credit
  function show(it) {
    const f = it.el.parts, ss = platform === 'shutterstock';
    f.title.hidden = ss; f.desc.hidden = !ss; f.adobe.hidden = platform !== 'adobe'; f.s1.hidden = f.s2.hidden = !ss;
    f.prompt.hidden = !(platform === 'freepik' && $('sm-ai').checked);
  }
  root.querySelectorAll('[data-platform]').forEach((b) => b.addEventListener('click', () => { platform = b.dataset.platform; saveSettings(); dependents(); names(); }));

  /* ------------------------------------------------------------------ files */
  const items = [];
  const MAX = 500;
  let running = false, stopAsked = false, unsaved = false, idSeq = 0;
  function note(text, bad) { const el = $('sm-note'); el.textContent = text || ''; el.hidden = !text; el.className = 'sm-note' + (bad ? ' bad' : ''); }

  function addFiles(list) {
    const files = [...list], skipped = [];
    let full = false;
    const fresh = [];
    files.forEach((f) => {
      const kind = kindOf(f.name);
      if (!kind) { skipped.push(f.name); return; }
      if (items.concat(fresh).some((it) => it.file.name === f.name && it.file.size === f.size || it.pair && it.pair.name === f.name && it.pair.size === f.size)) return;
      if (items.length + fresh.length >= MAX) { full = true; return; }
      fresh.push({ id: ++idSeq, file: f, kind, pair: null, state: 'new', paid: false, title: '', desc: '', keywords: [], adobe: '', shutter: [], prompt: '', negative: '' });
    });
    // cat.eps + cat.jpg are one product: the JPG becomes the preview of the vector
    const all = items.concat(fresh), gone = new Set();
    all.filter((v) => v.kind === 'vector' && !v.pair).forEach((v) => {
      const twin = all.find((p) => p.kind === 'photo' && p.state === 'new' && !gone.has(p) && baseOf(p.file.name).toLowerCase() === baseOf(v.file.name).toLowerCase());
      if (twin) { v.pair = twin.file; v.shots = null; if (v.state === 'error') v.state = 'new'; gone.add(twin); if (v.el) { status(v); thumb(v); } }
    });
    gone.forEach((g) => { const i = items.indexOf(g); if (i > -1) { items.splice(i, 1); g.el.box.remove(); } });
    fresh.filter((f) => !gone.has(f)).forEach((it) => { items.push(it); $('sm-list').append(card(it)); });
    names(); buttons(); nextThumb();
    const msg = [];
    if (skipped.length) msg.push(skipped.length + ' file' + (skipped.length > 1 ? 's were' : ' was') + ' skipped because the type is not supported: ' + skipped.slice(0, 3).join(', ') + (skipped.length > 3 ? '…' : ''));
    if (full) msg.push('The list holds up to ' + MAX + ' files. Export these first, then add the rest.');
    note(msg.join(' '), !!msg.length);
  }
  let thumbing = false;
  async function nextThumb() { // one at a time, so a big batch does not freeze the page
    if (thumbing) return; thumbing = true;
    let it;
    while ((it = items.find((x) => !x.shots && !x.shotErr))) { await thumb(it); }
    thumbing = false;
  }
  function thumb(it) {
    if (it.shotJob) return it.shotJob;
    it.shotErr = null;
    it.shotJob = previews(it).then((s) => { it.shots = s; it.el.thumb.replaceChildren(h('img', { src: s[Math.floor(s.length / 2)], alt: '' })); },
      (e) => { it.shotErr = e; if (it.state === 'new') { it.state = 'error'; it.msg = e.code ? e.message : 'This file could not be opened.'; status(it); buttons(); } }).then(() => { it.shotJob = null; });
    return it.shotJob;
  }

  const drop = $('sm-drop'), input = $('sm-file');
  input.addEventListener('change', () => { addFiles(input.files); input.value = ''; });
  ['dragenter', 'dragover'].forEach((t) => document.addEventListener(t, (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); drop.classList.add('over'); } }));
  document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) drop.classList.remove('over'); });
  document.addEventListener('drop', (e) => { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); });

  /* ------------------------------------------------------------------ one card per file */
  function field(label, el, counter) { return h('label', { class: 'sm-f' }, h('span', {}, h('b', { text: label }), counter), el); }
  function card(it) {
    const el = it.el = {};
    const touch = () => { unsaved = true; };
    el.thumb = h('div', { class: 'sm-thumb' }, h('span', { text: extOf(it.file.name).toUpperCase() }));
    el.name = h('div', { class: 'sm-name', text: it.file.name });
    el.out = h('div', { class: 'sm-out' });
    el.state = h('span', { class: 'sm-state' });
    el.msg = h('p', { class: 'sm-msg', hidden: true });
    el.again = h('button', { type: 'button', class: 'sm-link', onclick: () => run([it]) });
    const remove = h('button', { type: 'button', class: 'sm-link', 'aria-label': 'Remove ' + it.file.name, text: 'Remove', onclick: () => { it.removed = true; items.splice(items.indexOf(it), 1); el.box.remove(); names(); buttons(); } });
    el.copy = h('button', { type: 'button', class: 'sm-link', text: 'Copy', onclick: async () => {
      const text = MODE === 'prompt' ? it.prompt : (platform === 'shutterstock' ? it.desc : it.title) + '\n' + it.keywords.join(', ');
      try { await navigator.clipboard.writeText(text); el.copy.textContent = 'Copied'; } catch (e) { el.copy.textContent = 'Copy failed'; }
      setTimeout(() => { el.copy.textContent = 'Copy'; }, 1500);
    } });
    if (MODE === 'prompt') {
      el.prompt = h('textarea', { rows: 5, oninput: () => { it.prompt = el.prompt.value; touch(); } });
      el.negative = h('textarea', { rows: 2, oninput: () => { it.negative = el.negative.value; touch(); } });
      el.fields = h('div', { class: 'sm-fields', hidden: true }, field('Prompt', el.prompt), field('Negative prompt', el.negative));
    } else {
      el.nt = h('i'); el.nd = h('i'); el.nk = h('i');
      el.title = h('textarea', { rows: 2, oninput: () => { it.title = plain(el.title.value); touch(); counts(it); names(); } });
      el.desc = h('textarea', { rows: 2, oninput: () => { it.desc = plain(el.desc.value); touch(); counts(it); } });
      el.keys = h('textarea', { rows: 3, oninput: () => { it.keywords = [...new Set(words(el.keys.value))]; touch(); counts(it); } });
      const sel = (list, blank, set) => h('select', { onchange: (e) => { set(e.target.value); touch(); } }, h('option', { value: '', text: blank }), list.map((c) => h('option', { value: c, text: c })));
      const cats = SHUTTER.filter((c) => it.kind !== 'video' || !NOT_FOR_VIDEO.includes(c));
      const two = () => { it.shutter = [...new Set([el.s1.value, el.s2.value].filter(Boolean))]; };
      el.adobe = sel(ADOBE, 'Choose', (v) => { it.adobe = v; });
      el.s1 = sel(cats, 'Choose', two); el.s2 = sel(cats, 'None', two);
      el.prompt = h('textarea', { rows: 2, oninput: () => { it.prompt = plain(el.prompt.value); touch(); } });
      const f = el.parts = { title: field('Title', el.title, el.nt), desc: field('Description', el.desc, el.nd), keys: field('Keywords', el.keys, el.nk), prompt: field('AI prompt', el.prompt),
        adobe: field('Category', el.adobe), s1: field('Category', el.s1), s2: field('Second category', el.s2) };
      el.fields = h('div', { class: 'sm-fields', hidden: true }, f.title, f.desc, f.keys, f.prompt, h('div', { class: 'sm-cats' }, f.adobe, f.s1, f.s2));
      show(it);
    }
    el.box = h('article', { class: 'sm-card' }, h('div', { class: 'sm-pic' }, el.thumb, el.state), h('div', { class: 'sm-body' },
      h('div', { class: 'sm-head' }, h('div', { class: 'sm-names' }, el.name, el.out), h('div', { class: 'sm-acts' }, el.copy, el.again, remove)), el.msg, el.fields));
    status(it);
    return el.box;
  }
  function counts(it) {
    const o = opts(), el = it.el;
    el.nt.textContent = it.title.length + ' characters'; el.nt.className = it.title.length > o.title ? 'bad' : '';
    el.nd.textContent = it.desc.length + ' characters';
    const n = it.keywords.length; el.nk.textContent = n + ' keywords'; el.nk.className = n < 7 || n > 49 ? 'bad' : '';
  }
  function fill(it) {
    const el = it.el;
    if (MODE === 'prompt') { el.prompt.value = it.prompt; el.negative.value = it.negative; }
    else {
      el.title.value = it.title; el.desc.value = it.desc; el.keys.value = it.keywords.join(', ');
      el.adobe.value = it.adobe; el.s1.value = it.shutter[0] || ''; el.s2.value = it.shutter[1] || ''; el.prompt.value = it.prompt; counts(it);
    }
    el.fields.hidden = false;
  }
  function status(it) {
    const t = { new: 'Waiting', wait: 'In line', work: 'Working…', done: 'Done', error: 'Problem' }[it.state], el = it.el;
    el.state.textContent = t; el.state.className = 'sm-state' + (it.state === 'done' ? ' ok' : it.state === 'error' ? ' bad' : it.state === 'work' ? ' busy' : '');
    el.msg.textContent = it.state === 'error' ? it.msg || '' : it.msg && it.state === 'work' ? it.msg : ''; el.msg.hidden = !el.msg.textContent;
    el.again.textContent = it.state === 'done' ? 'Redo' : 'Try again';
    el.again.hidden = it.state !== 'done' && it.state !== 'error'; el.again.title = it.state === 'done' ? 'Uses 1 credit' : ''; el.again.disabled = running; el.copy.hidden = it.state !== 'done';
    el.name.textContent = it.file.name + (it.pair ? ' + ' + it.pair.name : '');
  }
  function names() {
    if (MODE !== 'metadata') return;
    const o = opts(); nameFiles(items, o);
    let long = 0;
    items.forEach((it) => {
      const n = csvName(it, o), tooLong = n.length > 30; if (tooLong) long++;
      it.el.out.textContent = n !== it.file.name ? 'In the CSV: ' + n : ''; it.el.out.hidden = !it.el.out.textContent;
    });
    const w = $('sm-long'); w.hidden = !long || platform !== 'adobe';
    w.textContent = long ? long + (long > 1 ? ' file names are' : ' file name is') + ' longer than 30 characters, which Adobe Stock may refuse. Turn on "Rename files" in Settings to fix this.' : '';
  }

  /* ------------------------------------------------------------------ asking the AI */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let turn = 0;
  async function ask(item, prompt) {
    const p = PROVIDERS[provider], model = $('sm-model').value, k = keyList();
    let last = null, refused = 0;
    for (let tries = 0; tries < Math.max(4, k.length + 2); tries++) {
      if (stopAsked) throw fail('stop', 'Stopped');
      const key = k[turn++ % k.length], ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 90000);
      let r, d;
      try {
        const [url, init] = p.request(key, model, prompt, item.shots.slice(0, p.maxImages).map((s) => s.split(',')[1]));
        r = await fetch(url, Object.assign({ signal: ctl.signal }, init));
        d = await r.json().catch(() => ({}));
      } catch (e) {
        last = fail('net', 'Could not reach ' + p.name + '. Check your internet connection and try again.');
        await sleep(1500 * (tries + 1)); continue;
      } finally { clearTimeout(timer); }
      if (r.ok) return p.text(d);
      const said = plain((d.error && d.error.message) || d.message || (Array.isArray(d) && d[0] && d[0].error && d[0].error.message) || '').slice(0, 220);
      if (r.status === 401 || r.status === 403 || (r.status === 400 && /api key/i.test(said))) {
        last = fail('key', p.name + ' refused your API key. ' + said);
        if (++refused >= k.length) throw last;
        continue;
      }
      if (r.status === 404) throw fail('key', p.name + ' does not offer the model "' + model + '" to your key. Choose another model in the AI key box.');
      if (r.status === 429 || r.status >= 500) {
        last = fail('busy', r.status === 429 ? p.name + ' says your key has reached its limit. Wait a little, add another key, or choose another model. ' + said : p.name + ' is busy right now. Please try again.');
        if (tries + 1 < k.length) continue; // another key may still have room
        const m = /retry in ([\d.]+)\s*s|try again in ([\d.]+)\s*s/i.exec(said), wait = Math.min(60, m ? Math.ceil(Number(m[1] || m[2])) + 1 : 4 * Math.pow(2, tries));
        item.msg = p.name + ' asked us to slow down. Trying again in ' + wait + ' seconds.'; status(item);
        for (let s = 0; s < wait && !stopAsked; s++) await sleep(1000);
        item.msg = ''; status(item);
        continue;
      }
      throw fail('api', p.name + ' could not handle this file. ' + said);
    }
    throw last;
  }
  function take(it, d, o) {
    if (MODE === 'prompt') {
      it.prompt = plain(d.prompt); it.negative = plain(Array.isArray(d.negative) ? d.negative.join(', ') : d.negative);
      if (!it.prompt) throw fail('format', 'The AI sent an empty answer. Please try again.');
      return;
    }
    it.title = clip(plain(d.title).replace(/"/g, ''), o.title).replace(/^'+|['.]+$/g, ''); it.desc = clip(d.description, o.desc);
    it.keywords = cleanKeywords(d.keywords || [], o);
    if (!it.title || !it.keywords.length) throw fail('format', 'The AI sent an incomplete answer. Please try again.');
    it.adobe = matchCat(d.adobe_category, ADOBE);
    it.shutter = [...new Set([].concat(d.shutterstock_categories || []).map((c) => matchCat(c, SHUTTER)).filter((c) => c && (it.kind !== 'video' || !NOT_FOR_VIDEO.includes(c))))].slice(0, 2);
    it.prompt = plain(d.prompt);
  }
  async function work(it) {
    it.state = 'work'; it.msg = ''; status(it);
    try {
      if (!it.shots) { await thumb(it); if (!it.shots) throw it.shotErr; }
      if (!it.paid) { // one credit per file; a failed file keeps its credit for the next try
        const d = await window.WT_LIMIT.reserve(1);
        if (!d.ok) { stopAsked = true; throw fail('limit', d.reason === 'net' ? d.message : 'You are out of credits for today. ' + (d.message || '')); }
        it.paid = true;
      }
      const o = opts();
      take(it, parseJson(await ask(it, MODE === 'prompt' ? promptPrompt(o, it) : metadataPrompt(o, it))), o);
      it.paid = false; it.state = 'done'; unsaved = true; fill(it);
    } catch (e) {
      if (e && e.code === 'stop') { it.state = 'new'; }
      else {
        it.state = 'error'; it.msg = e && e.code ? e.message : 'Something went wrong with this file. Please try again.';
        if (e && e.code === 'key') { stopAsked = true; openKey(null, e.message); }
      }
    }
    if (!it.removed) { status(it); names(); buttons(); }
  }
  async function run(list) {
    if (running || !list.length) return;
    if (!keyList().length) { openKey(list); return; }
    running = true; stopAsked = false; note('');
    list.forEach((it) => { it.state = 'wait'; }); items.forEach(status); buttons();
    const line = list.slice(), workers = Math.min(line.length, opts().speed || 2);
    await Promise.all(Array.from({ length: workers }, async () => { while (line.length && !stopAsked) { const it = line.shift(); if (!it.removed) await work(it); } }));
    line.forEach((it) => { it.state = 'new'; });
    running = false; items.forEach(status); buttons();
  }
  const pending = () => items.filter((it) => it.state === 'new' || (it.state === 'error' && !it.shotErr));
  $('sm-go').addEventListener('click', () => { if (running) { stopAsked = true; buttons(); } else run(pending()); });
  $('sm-clear').addEventListener('click', () => { items.forEach((it) => { it.removed = true; }); items.length = 0; $('sm-list').replaceChildren(); unsaved = false; note(''); names(); buttons(); });

  function buttons() {
    const done = items.filter((it) => it.state === 'done').length, todo = pending().length, go = $('sm-go');
    $('sm-work').hidden = !items.length; root.classList.toggle('has-files', !!items.length);
    go.textContent = running ? (stopAsked ? 'Stopping…' : 'Stop') : 'Generate (' + todo + ')';
    go.hidden = !running && !todo;
    go.disabled = running && stopAsked;
    $('sm-clear').disabled = running;
    $('sm-count').textContent = 'Total: ' + items.length + '  ·  Done: ' + done;
    $('sm-bar').style.width = (items.length ? (done / items.length) * 100 : 0) + '%';
    $('sm-save').hidden = !done;
    root.querySelectorAll('[data-export]').forEach((b) => { b.disabled = !done || running; });
  }

  /* ------------------------------------------------------------------ downloads */
  function save(blob, name) {
    const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  const text = (s) => new Blob([s], { type: 'text/csv;charset=utf-8' });
  const ready = () => items.filter((it) => it.state === 'done');
  function rows(o) { nameFiles(items, o); return ready().map((it) => Object.assign({}, it, { name: csvName(it, o) })); }
  const zipLib = () => script('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
  const EXPORT = {
    csv: () => one(platform),
    files: async () => {
      await zipLib(); const o = opts(), z = new window.JSZip(), r = rows(o); let plainCopies = 0;
      for (const it of ready()) {
        for (const f of [it.file, it.pair].filter(Boolean)) {
          const name = it.outBase + '.' + extOf(f.name); let data = f;
          if (canEmbed(f.name)) { try { data = await withMetadata(f, it); } catch (e) { plainCopies++; } } else plainCopies++;
          z.file(name, data);
        }
      }
      Object.values(CSV).forEach((c) => z.file('csv/' + c.file, c.make(r, o)));
      save(await z.generateAsync({ type: 'blob', compression: 'STORE' }), 'stock-files.zip');
      note(plainCopies ? 'Downloaded. ' + plainCopies + ' file' + (plainCopies > 1 ? 's are' : ' is') + ' not JPG or PNG, so upload the CSV for ' + (plainCopies > 1 ? 'them' : 'it') + '.' : 'Downloaded. The title and keywords are now inside your files.');
    },
    prompts: () => { save(text(['File name,Prompt,Negative prompt'].concat(ready().map((it) => [it.file.name, safeCell(it.prompt), safeCell(it.negative)].map(q).join(','))).join('\r\n') + '\r\n'), 'prompts.csv'); },
    promptsTxt: () => { save(new Blob([ready().map((it) => it.prompt).join('\r\n\r\n')], { type: 'text/plain;charset=utf-8' }), 'prompts.txt'); }
  };
  function one(key) { const o = opts(); save(text(CSV[key].make(rows(o), o)), CSV[key].file); }
  root.querySelectorAll('[data-export]').forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true; note('');
    try { await EXPORT[b.dataset.export](); unsaved = false; } catch (e) { note(e && e.code ? e.message : 'The download could not be made. Try fewer files at a time.', true); }
    buttons();
  }));
  window.addEventListener('beforeunload', (e) => { if (unsaved || running) { e.preventDefault(); e.returnValue = ''; } });

  drawProvider(); dependents(); buttons();
})();
