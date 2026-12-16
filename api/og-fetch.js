/* GET /api/og-fetch  — helper for the OG Image Generator (/og-image-generator/).
   Browsers cannot read other websites directly (CORS), so this small function does it for them.

     ?url=https://example.com   -> { ok, finalUrl, status, contentType, html }   (scripts/styles removed, max ~1.5 MB)
     ?img=https://.../pic.png   -> the image bytes (so the canvas can use it and still be exported)
     ?shot=https://example.com  -> a screenshot of the page (via WordPress mShots), or 202 {pending:true} while it is being made

   Plain Node, no packages (same style as the other files in /api). Private / local addresses are refused (SSRF protection). */
const dns = require('dns').promises;
const net = require('net');

const MAX_HTML = 2500000;   // bytes read from a page
const MAX_IMG = 8000000;    // bytes read from an image
const TIMEOUT = 9000;       // ms per request
const UA = 'Mozilla/5.0 (compatible; WorkWithToolsOG/1.0; +https://workwithtool.com/og-image-generator/) facebookexternalhit/1.1';

function send(res, status, obj, cache) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache || 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(obj));
}

/* ---------- SSRF guard ---------- */
function ipv4Private(ip) {
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => isNaN(n))) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
    (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
}
function ipPrivate(ip) {
  if (net.isIPv4(ip)) return ipv4Private(ip);
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v === '::' || v === '::1') return true;
    const m = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (m) return ipv4Private(m[1]);
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v) || v.startsWith('64:ff9b') || v.startsWith('2001:db8');
  }
  return true;
}
async function checkUrl(raw) {
  let u;
  try { u = new URL(String(raw || '').trim()); } catch (e) { throw new Error('That does not look like a valid web address.'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Only http and https addresses can be opened.');
  if (u.username || u.password) throw new Error('Addresses with a user name or password are not allowed.');
  if (u.port && !['80', '443', '8080', '8443'].includes(u.port)) throw new Error('That port is not allowed.');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (/^(localhost|.*\.local|.*\.internal|.*\.localhost)$/i.test(host)) throw new Error('Local addresses are not allowed.');
  let addrs;
  if (net.isIP(host)) addrs = [{ address: host }];
  else {
    try { addrs = await dns.lookup(host, { all: true }); } catch (e) { throw new Error('Could not find the website "' + host + '". Check the address.'); }
  }
  if (!addrs.length || addrs.some((a) => ipPrivate(a.address))) throw new Error('This address points to a private network and cannot be opened.');
  return u;
}

/* fetch with manual redirects (each hop is checked), a timeout and a size cap */
async function getSafe(raw, accept, maxBytes) {
  let url = await checkUrl(raw);
  for (let hop = 0; hop < 6; hop++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
    let r;
    try {
      r = await fetch(url.href, { redirect: 'manual', signal: ctrl.signal, headers: { 'User-Agent': UA, Accept: accept, 'Accept-Language': 'en,bn;q=0.8,*;q=0.5' } });
    } catch (e) {
      clearTimeout(timer);
      throw new Error(e.name === 'AbortError' ? 'The website took too long to answer.' : 'Could not connect to the website.');
    }
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
      clearTimeout(timer);
      url = await checkUrl(new URL(r.headers.get('location'), url).href);
      continue;
    }
    const chunks = []; let size = 0;
    try {
      if (r.body) {
        const reader = r.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > maxBytes) {
            if (accept.startsWith('image')) { try { reader.cancel(); } catch (e) { /* ignore */ } throw new Error('The image is larger than 8 MB.'); }
            chunks.push(value.slice(0, value.length - (size - maxBytes)));
            try { reader.cancel(); } catch (e) { /* ignore */ }
            break;
          }
          chunks.push(value);
        }
      }
    } finally { clearTimeout(timer); }
    return { res: r, url, body: Buffer.concat(chunks.map((c) => Buffer.from(c))) };
  }
  throw new Error('Too many redirects.');
}

function decode(buf, contentType) {
  let cs = (/charset=([\w-]+)/i.exec(contentType || '') || [])[1];
  if (!cs) {
    const head = buf.slice(0, 4000).toString('latin1');
    cs = (/<meta[^>]+charset=["']?([\w-]+)/i.exec(head) || [])[1];
  }
  try { return new TextDecoder((cs || 'utf-8').toLowerCase()).decode(buf); } catch (e) { return new TextDecoder('utf-8').decode(buf); }
}

/* keep what the tool needs: <head>, headings, text. Drop scripts (except JSON-LD), styles, svg, comments. */
function slim(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b(?![^>]*ld\+json)[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, '<svg></svg>')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, '')
    .replace(/\s{2,}/g, ' ')
    .slice(0, 1500000);
}

function sendImage(res, out, cache) {
  const ct = (out.res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!/^image\/(png|jpe?g|gif|webp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon|bmp)$/.test(ct)) return send(res, 415, { ok: false, error: 'That address is not an image (' + (ct || 'unknown type') + ').' });
  res.statusCode = 200;
  res.setHeader('Content-Type', ct);
  res.setHeader('Content-Length', out.body.length);
  res.setHeader('Cache-Control', cache || 'public, max-age=3600, s-maxage=86400');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // an SVG opened directly from our domain must not be able to run scripts
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox");
  res.setHeader('Content-Disposition', 'inline; filename="image"');
  res.setHeader('X-Final-Url', encodeURI(out.url.href).slice(0, 1000));
  res.end(out.body);
}

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { ok: false, error: 'GET only' });
  const q = new URL(req.url, 'http://x').searchParams;
  try {
    if (q.get('url')) {
      const out = await getSafe(q.get('url'), 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5', MAX_HTML);
      const ct = out.res.headers.get('content-type') || '';
      if (!/html|xml|text\/plain/i.test(ct) && ct) return send(res, 200, { ok: true, finalUrl: out.url.href, status: out.res.status, contentType: ct, html: '' });
      return send(res, 200, { ok: true, finalUrl: out.url.href, status: out.res.status, contentType: ct, html: slim(decode(out.body, ct)) }, 'public, max-age=60, s-maxage=600');
    }
    if (q.get('img')) {
      const out = await getSafe(q.get('img'), 'image/avif,image/webp,image/png,image/svg+xml,image/*;q=0.8', MAX_IMG);
      if (out.res.status >= 400) return send(res, 502, { ok: false, error: 'The image could not be loaded (HTTP ' + out.res.status + ').' });
      return sendImage(res, out);
    }
    if (q.get('shot')) {
      const target = await checkUrl(q.get('shot'));
      const w = Math.min(1600, Math.max(320, parseInt(q.get('w'), 10) || 1280));
      const h = Math.min(1600, Math.max(320, parseInt(q.get('h'), 10) || 800));
      const out = await getSafe('https://s.wordpress.com/mshots/v1/' + encodeURIComponent(target.href) + '?w=' + w + '&h=' + h, 'image/*', MAX_IMG);
      const ct = out.res.headers.get('content-type') || '';
      // mShots answers with a small "generating" GIF (or redirects to one) until the screenshot is ready
      if (/gif/i.test(ct) || /default/i.test(out.url.pathname) || out.body.length < 6000) return send(res, 202, { ok: false, pending: true });
      return sendImage(res, out, 'public, max-age=600, s-maxage=3600');
    }
    return send(res, 400, { ok: false, error: 'Add ?url=, ?img= or ?shot= to the request.' });
  } catch (e) {
    return send(res, 400, { ok: false, error: e.message || 'Something went wrong.' });
  }
};
