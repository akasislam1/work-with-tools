/* /api/acct  -  accounts, free-plan limits and manual payments (screenshot + approval).
   One file on purpose. Everything is stored in the same Upstash Redis database used for analytics.

   Visitors / members : plans, me, signup, login, logout, use, methods, pay, mypay
   Admin (owner only) : a_cfg, a_savecfg, a_pay, proof, a_decide, a_users, a_grant, a_revoke, a_resetpw, a_signout, a_devreset, a_testmail */
const crypto = require('crypto');
const util = require('util');
const L = require('./_lib');
const R = require('./_redis');

const scrypt = util.promisify(crypto.scrypt);
const DAY = 86400000;
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const secret = () => process.env.SESSION_SECRET || process.env.GITHUB_TOKEN || process.env.ADMIN_PASSWORD || '';
const run = (cmds) => R.pipeline(cmds);
const one = async (cmd) => (await run([cmd]))[0];

/* ------------------------------------------------------------------ settings */
const DEFAULTS = {
  enforce: true, currency: 'USD',
  limits: { maxFilesBatch: 20, maxFileMB: 25, maxVideoMB: 500 }, // maxVideoMB: for the tools in MEDIA_TOOLS
  quota: { tz: 6, ipFactor: 5, def: { guest: 3, free: 20, premium: -1 }, tools: {} }, // files per tool per day: -1 = unlimited, 0 = not allowed
  plans: { monthly: { label: 'Monthly', price: '4.99', days: 30 }, yearly: { label: 'Yearly', price: '39.99', days: 365 } },
  /* maxDevices: devices a Premium account can be signed in on at once. maxNewDevices: devices it has not used before that it can add in any 30 days,
     so that a shared password cannot be passed around. 0 = no limit for either. */
  security: { maxDevices: 2, maxNewDevices: 5 },
  methods: [], intro: '', notifyEmail: '', contact: ''
};
/* Videos and sound files are much larger than photos and are handled in the visitor's own browser, so these tools have their own size limit. */
const MEDIA_TOOLS = ['video-to-mp3', 'video-trimmer', 'video-compressor', 'mute-video', 'audio-cutter', 'audio-converter', 'gif-maker'];
/* Tools with their own starting limits. They apply until a row for the tool is saved in /admin/ > Premium. */
const AI_QUOTA = { guest: null, free: 30, premium: null };
const TOOL_QUOTA = { 'stock-metadata-generator': AI_QUOTA, 'ai-translator': AI_QUOTA, 'ai-transcription': AI_QUOTA, 'ai-subtitle-generator': AI_QUOTA, 'ai-pdf-summary': AI_QUOTA, 'youtube-title-generator': AI_QUOTA, 'ai-product-description': AI_QUOTA, 'ai-grammar-checker': AI_QUOTA, 'ai-paraphraser': AI_QUOTA, 'ai-text-summarizer': AI_QUOTA, 'ai-email-writer': AI_QUOTA, 'ai-cover-letter': AI_QUOTA, 'ai-blog-writer': AI_QUOTA, 'ai-caption-generator': AI_QUOTA, 'ai-video-script': AI_QUOTA, 'ai-ad-copy': AI_QUOTA, 'ai-business-names': AI_QUOTA, 'ai-review-reply': AI_QUOTA, 'ai-meta-generator': AI_QUOTA, 'ai-keyword-ideas': AI_QUOTA, 'ai-faq-generator': AI_QUOTA, 'ai-alt-text': AI_QUOTA };
function cleanCfg(c) {
  c = c || {};
  const num = (v, d, min, max) => { v = Number(v); return Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d; };
  const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
  const price = (v, d) => { const s = String(v == null ? '' : v).trim(); return /^\d{1,6}(\.\d{1,2})?$/.test(s) && Number(s) > 0 ? s : d; };
  const lim = c.limits || {};
  const out = {
    enforce: c.enforce !== false,
    currency: str(c.currency, 8) || DEFAULTS.currency,
    limits: {
      maxFilesBatch: num(lim.maxFilesBatch, DEFAULTS.limits.maxFilesBatch, 1, 500),
      maxFileMB: num(lim.maxFileMB, DEFAULTS.limits.maxFileMB, 1, 2000),
      maxVideoMB: num(lim.maxVideoMB, DEFAULTS.limits.maxVideoMB, 1, 2000)
    },
    plans: {}, methods: [], intro: str(c.intro, 600), notifyEmail: str(c.notifyEmail, 120), contact: str(c.contact, 120)
  };
  /* daily files per tool, for each kind of visitor. blank = same as the default row, -1 / "unlimited" = no limit, 0 = not allowed */
  const quotaVal = (v, d) => {
    if (v === '' || v === null || v === undefined) return d;
    if (v === -1 || /^\s*(-1|unlimited|inf|\u221e)/i.test(String(v))) return -1;
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(100000, Math.max(0, Math.round(n))) : d;
  };
  const sec = c.security || {};
  out.security = {
    maxDevices: num(sec.maxDevices, DEFAULTS.security.maxDevices, 0, 20),
    maxNewDevices: num(sec.maxNewDevices, DEFAULTS.security.maxNewDevices, 0, 100)
  };
  const q = c.quota || {}, qd = q.def || {};
  out.quota = {
    tz: num(q.tz, DEFAULTS.quota.tz, -12, 14),
    ipFactor: num(q.ipFactor, DEFAULTS.quota.ipFactor, 0, 100),
    def: {
      guest: quotaVal(qd.guest, quotaVal(lim.maxFilesDayGuest, DEFAULTS.quota.def.guest)), // older saved settings are carried over
      free: quotaVal(qd.free, quotaVal(lim.maxFilesDay, DEFAULTS.quota.def.free)),
      premium: quotaVal(qd.premium, DEFAULTS.quota.def.premium)
    },
    tools: {}
  };
  const qt = q.tools && typeof q.tools === 'object' ? q.tools : {};
  Object.keys(qt).slice(0, 400).forEach((slug) => {
    if (!validSlug(slug) || !qt[slug] || typeof qt[slug] !== 'object') return;
    const row = {}; let any = false;
    ['guest', 'free', 'premium'].forEach((t) => { row[t] = quotaVal(qt[slug][t], null); if (row[t] !== null) any = true; });
    if (any) out.quota.tools[slug] = row;
  });
  Object.keys(TOOL_QUOTA).forEach((slug) => { if (!out.quota.tools[slug]) out.quota.tools[slug] = Object.assign({}, TOOL_QUOTA[slug]); });
  ['monthly', 'yearly'].forEach((k) => {
    const p = (c.plans && c.plans[k]) || {}, d = DEFAULTS.plans[k];
    out.plans[k] = { label: str(p.label, 30) || d.label, price: price(p.price, d.price), days: num(p.days, d.days, 1, 3650) };
  });
  out.methods = (Array.isArray(c.methods) ? c.methods : []).slice(0, 10).map((m) => ({
    id: str(m && m.id, 16).replace(/[^a-z0-9]/gi, '') || crypto.randomBytes(4).toString('hex'),
    name: str(m && m.name, 40), detail: str(m && m.detail, 400), note: str(m && m.note, 300)
  })).filter((m) => m.name && m.detail);
  return out;
}
let cfgCache = { t: 0, v: null };
async function getCfg(fresh) {
  if (!fresh && cfgCache.v && Date.now() - cfgCache.t < 20000) return cfgCache.v; // saves database reads on busy pages
  const raw = await one(['GET', 'wt:cfg']);
  let parsed = null;
  try { parsed = raw ? JSON.parse(raw) : null; } catch (e) { parsed = null; }
  cfgCache = { t: Date.now(), v: cleanCfg(parsed) };
  return cfgCache.v;
}
const available = (cfg) => cfg.methods.length > 0;
const enforcing = (cfg) => cfg.enforce; // limits no longer wait for a payment method

/* ---- daily limits ----
   Three kinds of visitor: guest (no account), free account, premium. Each has a number of files per tool per day (set in /admin/).
   The day changes at midnight in the time zone chosen in the admin (default UTC+6, Bangladesh).
   - A member's count belongs to the ACCOUNT: a new browser, a private window or another network does not reset it.
   - A guest's count belongs to a small cookie on their browser (so many phones behind one mobile-network address do not share it),
     and a generous ceiling per network address catches anyone who keeps clearing that cookie. */
const tzLabel = (cfg) => 'UTC' + (cfg.quota.tz >= 0 ? '+' : '') + cfg.quota.tz;
const dayKey = (cfg) => new Date(Date.now() + cfg.quota.tz * 3600000).toISOString().slice(0, 10).replace(/-/g, '');
const utcDay = () => new Date().toISOString().slice(0, 10).replace(/-/g, '');
function resetSecs(cfg) {
  const local = Date.now() + cfg.quota.tz * 3600000;
  return Math.max(1, Math.ceil(((Math.floor(local / DAY) + 1) * DAY - local) / 1000));
}
function resetText(cfg) {
  const s = resetSecs(cfg), hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60);
  return 'It resets at midnight (' + tzLabel(cfg) + '), in ' + (hh ? hh + 'h ' : '') + mm + 'm.';
}
function limitFor(cfg, slug, tier) {
  const row = cfg.quota.tools[slug], v = row ? row[tier] : null;
  return v === null || v === undefined ? cfg.quota.def[tier] : v;
}
const tierOf = (user) => (user ? (Number(user.until) > Date.now() ? 'premium' : 'free') : 'guest');
function guestId(req, fromClient) {
  const c = cookiesOf(req).wt_did;
  if (/^[a-f0-9]{32}$/.test(c || '')) return { id: c, fresh: false };
  const b = String(fromClient || '');
  return { id: /^[a-f0-9]{32}$/.test(b) ? b : crypto.randomBytes(16).toString('hex'), fresh: true };
}
const didCookie = (id) => 'wt_did=' + id + '; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=31536000';
const memberKey = (cfg, user, slug) => 'wt:qa:' + dayKey(cfg) + ':' + sha(user.email).slice(0, 20) + ':' + slug;
const guestKey = (cfg, gid, slug) => 'wt:q:' + dayKey(cfg) + ':d:' + gid + ':' + slug;
const netKey = (cfg, req, slug) => 'wt:q:' + dayKey(cfg) + ':i:' + sha(secret() + '|' + ipOf(req)).slice(0, 20) + ':' + slug;
const publicQuota = (cfg) => ({ def: cfg.quota.def, tz: tzLabel(cfg) });
const publicAuth = (cfg) => ({ google: process.env.GOOGLE_CLIENT_ID || '', verifyEmail: !!mailProvider(), maxDevices: cfg.security.maxDevices, maxNewDevices: cfg.security.maxNewDevices });

/* ------------------------------------------------------------------ helpers */
const bad = (res, status, message, code) => L.send(res, status, { code: code || 'error', message });
const cookiesOf = (req) => {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = p.slice(i + 1).trim(); });
  return out;
};
const ipOf = (req) => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || '';
const normEmail = (e) => String(e || '').trim().toLowerCase();
const validEmail = (e) => e.length <= 120 && /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e);
const validSlug = (s) => /^[a-z0-9-]{1,60}$/.test(String(s || ''));

async function rateLimit(key, max, seconds) {
  const r = await run([['INCR', key], ['EXPIRE', key, seconds]]);
  return Number(r[0]) <= max;
}

/* passwords: scrypt with a random salt */
async function hashPw(pw) {
  const salt = crypto.randomBytes(16);
  const h = await scrypt(String(pw), salt, 32);
  return 's1$' + salt.toString('base64url') + '$' + h.toString('base64url');
}
async function checkPw(pw, stored) {
  const p = String(stored || '').split('$');
  if (p.length !== 3 || p[0] !== 's1') return false;
  const h = await scrypt(String(pw), Buffer.from(p[1], 'base64url'), 32);
  const want = Buffer.from(p[2], 'base64url');
  return want.length === h.length && crypto.timingSafeEqual(h, want);
}

/* ---- sign-in sessions ----
   A signed cookie names the member and a session id. Every session is also written in the database, one entry per browser or device, so
   we can list them, sign one out, and keep a Premium account to a few devices at once. Changing or resetting a password ends all sessions. */
const signKey = () => crypto.createHash('sha256').update('wt-user|' + secret()).digest();
const sessKey = (email) => 'wt:sess:' + sha(email).slice(0, 24);
const shortId = (sid) => sha(sid).slice(0, 10);
/* wt_in is a plain marker (no secrets) so pages know whether to ask the server who is signed in. Visitors without it cost the server nothing on page load. */
const inCookie = (on) => 'wt_in=' + (on ? '1' : '') + '; Secure; SameSite=Lax; Path=/; Max-Age=' + (on ? 2592000 : 0);
const sessionCookie = (v, seconds) => 'wt_user=' + v + '; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=' + seconds;
function makeToken(email, sid) {
  const payload = Buffer.from(JSON.stringify({ e: email, s: sid, x: Date.now() + 30 * DAY })).toString('base64url');
  return payload + '.' + crypto.createHmac('sha256', signKey()).update(payload).digest('base64url');
}
function readToken(req) {
  const v = cookiesOf(req).wt_user;
  if (!v || v.indexOf('.') < 0) return null;
  const [payload, sig] = v.split('.');
  const good = crypto.createHmac('sha256', signKey()).update(payload).digest('base64url');
  const a = Buffer.from(sig || ''), b = Buffer.from(good);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return d && d.e && /^[a-f0-9]{24}$/.test(String(d.s || '')) && d.x > Date.now() ? d : null; // older cookies without a session id are refused: sign in again once
  } catch (e) { return null; }
}
function devLabel(ua) {
  ua = String(ua || '');
  const os = /Windows/.test(ua) ? 'Windows' : /iPhone|iPad|iPod/.test(ua) ? 'iPhone / iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Unknown device';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return br + ' on ' + os;
}
async function listSessions(user) {
  const flat = (await one(['HGETALL', sessKey(user.email)])) || [], out = [];
  for (let i = 0; i + 1 < flat.length; i += 2) { let v = {}; try { v = JSON.parse(flat[i + 1]); } catch (e) { v = {}; } out.push({ sid: flat[i], c: v.c || 0, l: v.l || 0, u: v.u || 'Browser' }); }
  return out.sort((x, y) => y.l - x.l);
}
/* Premium accounts keep at most N devices: the one that has been quiet the longest is signed out (and told so next time it opens the site). */
async function trimSessions(cfg, user, keepSid) {
  const max = cfg.security.maxDevices;
  if (!max || !isPremium(user)) return 0;
  const list = await listSessions(user);
  if (list.length <= max) return 0;
  const victims = list.filter((x) => x.sid !== keepSid).sort((x, y) => x.l - y.l).slice(0, list.length - max);
  if (victims.length) await run(victims.flatMap((v) => [['HDEL', sessKey(user.email), v.sid], ['SET', 'wt:kick:' + v.sid, 'device', 'EX', 2592000]]));
  return victims.length;
}
/* ---- new devices per 30 days ----
   Each browser gets a random id in a long-lived cookie, and every Premium account has a list of the ids it was used on. A device on the list can
   always log in again. A device that is not on it uses up one of the account's new devices, and is refused when there are none left.
   A device stays on the list until it has not logged in for a year. */
const NEW_WINDOW = 30 * DAY, FORGET_AFTER = 365 * DAY;
const knownKey = (email) => 'wt:devs:' + sha(email).slice(0, 24);
const devCookie = (id) => 'wt_dev=' + id + '; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=34560000';
function deviceId(req) {
  const c = cookiesOf(req).wt_dev;
  return /^[a-f0-9]{32}$/.test(c || '') ? c : crypto.randomBytes(16).toString('hex');
}
async function knownDevices(email) {
  const flat = (await one(['HGETALL', knownKey(email)])) || [], out = [];
  for (let i = 0; i + 1 < flat.length; i += 2) { let v = {}; try { v = JSON.parse(flat[i + 1]); } catch (e) { v = {}; } out.push({ id: flat[i], f: v.f || 0, l: v.l || 0 }); }
  return out;
}
/* Returns { ok: true } or { ok: false, free: time when the next new device is allowed }. */
async function admitDevice(cfg, user, dev) {
  const max = cfg.security.maxNewDevices;
  if (!max || !isPremium(user)) return { ok: true };
  const key = knownKey(user.email), now = Date.now(), before = await knownDevices(user.email);
  const old = before.filter((x) => x.l < now - FORGET_AFTER), known = before.filter((x) => x.id === dev && x.l >= now - FORGET_AFTER)[0];
  const cmds = old.map((x) => ['HDEL', key, x.id]);
  cmds.push(['HSET', key, dev, JSON.stringify({ f: known ? known.f : now, l: now })], ['EXPIRE', key, 400 * 86400]);
  await run(cmds);
  if (known) return { ok: true };
  /* counted after adding, so that several log-ins at the same moment cannot all slip through */
  const recent = (await knownDevices(user.email)).filter((x) => x.f > now - NEW_WINDOW);
  if (recent.length <= max) return { ok: true };
  await one(['HDEL', key, dev]);
  const times = recent.filter((x) => x.id !== dev).map((x) => x.f).sort((a, b) => b - a);
  return { ok: false, free: times[max - 1] + NEW_WINDOW };
}
async function startSession(req, cfg, user, dev) {
  const sid = crypto.randomBytes(12).toString('hex'), key = sessKey(user.email), now = Date.now();
  await run([['HSET', key, sid, JSON.stringify({ c: now, l: now, u: devLabel(req.headers['user-agent']) })], ['EXPIRE', key, 32 * 86400]]);
  const signedOut = await trimSessions(cfg, user, sid);
  return { cookie: [sessionCookie(makeToken(user.email, sid), 30 * 24 * 3600), inCookie(true), devCookie(dev)], signedOut };
}
async function currentUser(req) {
  const t = readToken(req);
  if (!t) return null;
  const r = await run([['GET', 'wt:user:' + t.e], ['HGET', sessKey(t.e), t.s]]);
  if (!r[0]) return null;
  if (!r[1]) { // this device was signed out
    try { if (await one(['GET', 'wt:kick:' + t.s])) req._kicked = true; } catch (e) { /* ignore */ }
    return null;
  }
  let user, sess = {};
  try { user = JSON.parse(r[0]); } catch (e) { return null; }
  try { sess = JSON.parse(r[1]); } catch (e) { sess = {}; }
  req._sid = t.s;
  if (Date.now() - (sess.l || 0) > 600000) { sess.l = Date.now(); await run([['HSET', sessKey(t.e), t.s, JSON.stringify(sess)]]); }
  return user;
}
const isPremium = (u) => !!u && Number(u.until) > Date.now();
const publicUser = (u) => (u ? { email: u.email, premium: isPremium(u), until: Number(u.until) || 0 } : null);
const saveUser = (u) => one(['SET', 'wt:user:' + u.email, JSON.stringify(u)]);

/* ------------------------------------------------------------------ email (optional) */
function mailProvider() {
  const e = process.env;
  if (e.EMAILJS_SERVICE_ID && e.EMAILJS_TEMPLATE_ID && e.EMAILJS_PUBLIC_KEY && e.EMAILJS_PRIVATE_KEY) return 'EmailJS';
  if (e.RESEND_API_KEY && e.MAIL_FROM) return 'Resend';
  if (e.BREVO_API_KEY && e.MAIL_FROM) return 'Brevo';
  return '';
}
async function sendMail(to, subject, text) {
  const e = process.env, which = mailProvider();
  if (!which) return { ok: false, error: 'Email is not set up yet.' };
  try {
    let r;
    if (which === 'EmailJS') {
      r = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ service_id: e.EMAILJS_SERVICE_ID, template_id: e.EMAILJS_TEMPLATE_ID, user_id: e.EMAILJS_PUBLIC_KEY, accessToken: e.EMAILJS_PRIVATE_KEY, template_params: { to_email: to, subject, message: text } })
      });
    } else if (which === 'Brevo') {
      r = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST', headers: { 'api-key': e.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ sender: { email: e.MAIL_FROM, name: e.MAIL_FROM_NAME || 'Work With Tools' }, to: [{ email: to }], subject, textContent: text })
      });
    } else {
      r = await fetch('https://api.resend.com/emails', {
        method: 'POST', headers: { Authorization: 'Bearer ' + e.RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: e.MAIL_FROM, to: [to], subject, text })
      });
    }
    if (!r.ok) return { ok: false, error: which + ' said: ' + String(await r.text()).slice(0, 200) };
    return { ok: true, via: which };
  } catch (err) { return { ok: false, error: which + ': ' + err.message }; }
}
const ownerEmail = (cfg) => cfg.notifyEmail || process.env.OWNER_EMAIL || '';
const fmtDate = (ms) => new Date(ms).toISOString().slice(0, 10);

/* ------------------------------------------------------------------ one-time codes (email check, password reset) */
const otpKey = (email, purpose) => 'wt:otp:' + purpose + ':' + sha(email).slice(0, 24);
const otpHash = (email, purpose, code) => sha(secret() + '|otp|' + email + '|' + purpose + '|' + code);
async function sendCode(email, purpose) {
  const code = String(crypto.randomInt(100000, 1000000));
  await one(['SET', otpKey(email, purpose), JSON.stringify({ h: otpHash(email, purpose, code), a: 0 }), 'EX', 900]);
  const reset = purpose === 'reset';
  return sendMail(email, reset ? 'Your password reset code' : 'Your verification code',
    'Your ' + (reset ? 'password reset' : 'verification') + ' code is ' + code + '. It works for 15 minutes. If you did not ask for it, you can ignore this email.');
}
async function checkCode(email, purpose, code) {
  const raw = await one(['GET', otpKey(email, purpose)]);
  if (!raw) return 'expired';
  let rec; try { rec = JSON.parse(raw); } catch (e) { return 'expired'; }
  if (rec.a >= 5) { await one(['DEL', otpKey(email, purpose)]); return 'locked'; }
  const a = Buffer.from(otpHash(email, purpose, String(code))), b = Buffer.from(rec.h);
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) { await one(['DEL', otpKey(email, purpose)]); return 'ok'; }
  rec.a += 1;
  await one(['SET', otpKey(email, purpose), JSON.stringify(rec), 'EX', 900]);
  return 'wrong';
}
const codeMessage = { expired: 'That code has expired. Please ask for a new one.', locked: 'Too many wrong tries. Please ask for a new code.', wrong: 'That code is not right. Please check it and try again.' };

/* ------------------------------------------------------------------ "Continue with Google": check Google's signed ID token ourselves */
let jwks = { t: 0, keys: [] };
async function googleKeys() {
  if (jwks.keys.length && Date.now() - jwks.t < 6 * 3600 * 1000) return jwks.keys;
  const r = await fetch('https://www.googleapis.com/oauth2/v3/certs');
  if (!r.ok) throw new Error('Google keys unavailable');
  jwks = { t: Date.now(), keys: (await r.json()).keys || [] };
  return jwks.keys;
}
async function verifyGoogle(idToken, clientId) {
  const parts = String(idToken).split('.');
  if (parts.length !== 3 || idToken.length > 4000) return null;
  try {
    const head = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (head.alg !== 'RS256') return null;
    const jwk = (await googleKeys()).filter((k) => k.kid === head.kid)[0];
    if (!jwk) return null;
    const okSig = crypto.verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(parts[2], 'base64url'));
    if (!okSig) return null;
    if (claims.iss !== 'https://accounts.google.com' && claims.iss !== 'accounts.google.com') return null;
    if (claims.aud !== clientId) return null;
    if (!(Number(claims.exp) * 1000 > Date.now() - 60000)) return null;
    if (claims.email_verified !== true && claims.email_verified !== 'true') return null;
    const email = normEmail(claims.email);
    return validEmail(email) ? { email, sub: String(claims.sub || '') } : null;
  } catch (e) { return null; }
}

/* ------------------------------------------------------------------ admin guard */
function admin(req, res, write) {
  const cfg = L.env();
  if (!cfg.ok) { L.send(res, 503, { code: 'setup', message: cfg.error }); return false; }
  if (!L.readSession(req, cfg)) { bad(res, 401, 'Not signed in', 'auth'); return false; }
  if (write && (req.method !== 'POST' || !L.hasAdminHeader(req))) { bad(res, 403, 'Forbidden'); return false; }
  return true;
}

/* ------------------------------------------------------------------ handler */
module.exports = async (req, res) => {
  const action = L.query(req, 'action');
  try {
    if (!R.conf()) {
      // Not connected yet: the public site keeps working with no limits and no premium.
      if (action === 'plans') { const d0 = cleanCfg({}); return L.send(res, 200, { enabled: false, available: false, enforce: false, currency: d0.currency, plans: d0.plans, limits: d0.limits, quota: publicQuota(d0), auth: { google: '', verifyEmail: false, maxDevices: d0.security.maxDevices }, intro: '', contact: '', user: null }); }
      if (action === 'me') return L.send(res, 200, { enabled: false, available: false, enforce: false, user: null });
      if (action === 'reserve') return L.send(res, 200, { ok: true, tier: 'open' });
      return bad(res, 503, 'Accounts are not available right now. Please try again later.', 'storage');
    }
    if (!secret()) return bad(res, 503, 'Server is missing its secret settings (GITHUB_TOKEN).', 'setup');
    const body = L.readBody(req);
    const member = (needHeader) => needHeader && (req.method !== 'POST' || req.headers['x-wt'] !== '1');

    /* ---------- public ---------- */
    if (action === 'plans') {
      const cfg = await getCfg();
      return L.send(res, 200, { enabled: true, available: available(cfg), enforce: enforcing(cfg), currency: cfg.currency, plans: cfg.plans, limits: cfg.limits, quota: publicQuota(cfg), auth: publicAuth(cfg), intro: cfg.intro, contact: cfg.contact });
    }

    if (action === 'me') {
      const cfg = await getCfg();
      const user = await currentUser(req);
      const tier = tierOf(user);
      const out = { enabled: true, available: available(cfg), enforce: false, tier, user: publicUser(user) };
      const meHdr = req._kicked ? { 'Set-Cookie': [sessionCookie('', 0), inCookie(false)] } : undefined;
      if (req._kicked) out.notice = 'You were signed out here because your Premium account was signed in on ' + cfg.security.maxDevices + ' other devices. Log in again to use this device (the quietest other device will be signed out).';
      if (enforcing(cfg)) {
        if (tier !== 'premium') { out.enforce = true; out.limits = cfg.limits; }
        const slug = L.query(req, 'slug');
        if (validSlug(slug)) {
          const limit = limitFor(cfg, slug, tier);
          if (limit > 0) {
            let used = 0, left;
            if (user) used = Number(await one(['GET', memberKey(cfg, user, slug)])) || 0;
            else {
              const gid = guestId(req, L.query(req, 'did'));
              const r = await run([['GET', guestKey(cfg, gid.id, slug)], ['GET', netKey(cfg, req, slug)]]);
              used = Number(r[0]) || 0;
              const ceil = cfg.quota.ipFactor > 0 ? limit * cfg.quota.ipFactor : 0;
              if (ceil && (Number(r[1]) || 0) >= ceil) used = limit;
            }
            left = Math.max(0, limit - used);
            out.used = used;
            out.quota = { tier, used, limit, left, accountLimit: limitFor(cfg, slug, 'free'), resetIn: resetSecs(cfg), tz: tzLabel(cfg) };
          }
        }
      }
      return L.send(res, 200, out, meHdr);
    }

    /* The tool page asks this BEFORE it hands the chosen files to the tool. The server decides and counts. */
    if (action === 'reserve') {
      if (member(true)) return bad(res, 403, 'Forbidden');
      const slug = String(body.slug || '');
      if (!validSlug(slug)) return bad(res, 400, 'Bad tool');
      const cfg = await getCfg();
      const user = await currentUser(req);
      const tier = tierOf(user);
      if (!enforcing(cfg)) return L.send(res, 200, { ok: true, tier: 'open' });
      const limit = limitFor(cfg, slug, tier), accountLimit = limitFor(cfg, slug, 'free');
      const gid = user ? null : guestId(req, body.did);
      const hdr = gid && gid.fresh ? { 'Set-Cookie': didCookie(gid.id) } : undefined;
      const sizes = (Array.isArray(body.sizes) ? body.sizes : []).slice(0, 500).map(Number).filter((x) => Number.isFinite(x) && x >= 0);
      const n = sizes.length || Math.max(1, Math.min(500, parseInt(body.n, 10) || 1));
      const base = { tier, limit, accountLimit, resetIn: resetSecs(cfg), tz: tzLabel(cfg), did: gid ? gid.id : undefined };
      const deny = async (reason, message, extra) => {
        try { await one(['HINCRBY', 'wt:tool:' + utcDay(), slug + '|blk', 1]); } catch (e) { /* statistics only */ }
        return L.send(res, 200, Object.assign({ ok: false, reason, message }, base, extra || {}), hdr);
      };
      if (limit < 0 && tier === 'premium') return L.send(res, 200, Object.assign({ ok: true }, base));
      if (tier !== 'premium') {
        const L2 = cfg.limits;
        if (n > L2.maxFilesBatch) return deny('batch', 'The free plan allows up to ' + L2.maxFilesBatch + ' files at a time. You chose ' + n + '.');
        const maxMB = MEDIA_TOOLS.indexOf(slug) > -1 ? Math.max(L2.maxFileMB, L2.maxVideoMB) : L2.maxFileMB;
        if (sizes.some((b) => b > maxMB * 1048576)) return deny('size', 'The free plan allows files up to ' + maxMB + ' MB on this tool.');
      }
      if (limit < 0) return L.send(res, 200, Object.assign({ ok: true }, base, { left: null }));
      const signUp = accountLimit > limit ? ' Sign up for more free credits: a free account gets ' + accountLimit + ' files a day.' : '';
      if (limit === 0) return deny(tier === 'guest' ? 'guest' : 'day', tier === 'guest' ? 'Please create a free account to use this tool. It takes a few seconds.' : 'This tool is not included in your plan.', { left: 0 });

      const k1 = user ? memberKey(cfg, user, slug) : guestKey(cfg, gid.id, slug);
      const ceil = !user && cfg.quota.ipFactor > 0 ? limit * cfg.quota.ipFactor : 0, k2 = ceil ? netKey(cfg, req, slug) : null;
      const cmds = [['INCRBY', k1, n], ['EXPIRE', k1, 172800]];
      if (k2) cmds.push(['INCRBY', k2, n], ['EXPIRE', k2, 172800]);
      const r = await run(cmds);
      const used = Number(r[0]) || 0, netUsed = k2 ? Number(r[2]) || 0 : 0;
      if (used > limit || (k2 && netUsed > ceil)) {
        await run([['INCRBY', k1, -n]].concat(k2 ? [['INCRBY', k2, -n]] : [])); // the files were not used, give the allowance back
        const left = used > limit ? Math.max(0, limit - (used - n)) : 0;
        if (used <= limit) return deny('guest', 'Many free files were added from your network today. Please create a free account to continue.', { left: 0 });
        const who = tier === 'guest' ? 'guest' : 'day';
        const head = left > 0 ? 'You have ' + left + ' of ' + limit + ' files left on this tool today and chose ' + n + '.' : 'You have used all ' + limit + ' ' + (tier === 'guest' ? 'free' : tier === 'premium' ? 'Premium' : 'free') + ' files for this tool today.';
        return deny(who, head + (tier === 'guest' ? signUp : '') + ' ' + resetText(cfg), { left });
      }
      return L.send(res, 200, Object.assign({ ok: true, used, left: Math.max(0, limit - used) }, base), hdr);
    }

    /* ---------- sign up, log in, verify, Google, forgot password ---------- */
    if (['signup', 'login', 'verify', 'resend', 'forgot', 'reset', 'google'].indexOf(action) > -1) {
      if (member(true)) return bad(res, 403, 'Forbidden');
      const cfg = await getCfg();
      const email = normEmail(body.email), pw = String(body.password || '');
      const ipk = sha(secret() + '|ip|' + ipOf(req)).slice(0, 20);
      const loadUser = async (e) => { const raw = validEmail(e) ? await one(['GET', 'wt:user:' + e]) : null; try { return raw ? JSON.parse(raw) : null; } catch (x) { return null; } };
      const finish = async (user, extra) => {
        const dev = deviceId(req), adm = await admitDevice(cfg, user, dev);
        if (!adm.ok) {
          return bad(res, 403, 'This Premium account has already been used on ' + cfg.security.maxNewDevices + ' new devices in the last 30 days, so it cannot be opened on another new one until ' +
            new Date(adm.free + cfg.quota.tz * 3600000).toISOString().slice(0, 10) + '. You can still log in on a device you have used before.' +
            (cfg.contact ? ' If you lost or changed your device, write to ' + cfg.contact + '.' : ' If you lost or changed your device, please contact us.'), 'devices');
        }
        const st = await startSession(req, cfg, user, dev);
        return L.send(res, 200, Object.assign({ user: publicUser(user), signedOutOthers: st.signedOut }, extra || {}), { 'Set-Cookie': st.cookie });
      };
      const mailOn = !!mailProvider();

      if (action === 'google') {
        const cid = process.env.GOOGLE_CLIENT_ID;
        if (!cid) return bad(res, 503, 'Google sign-in is not available yet.');
        if (!(await rateLimit('wt:rl:go:' + ipk, 30, 900))) return bad(res, 429, 'Too many attempts. Please wait a few minutes.');
        const info = await verifyGoogle(body.credential, cid);
        if (!info) return bad(res, 401, 'Google sign-in did not work. Please try again.');
        let user = await loadUser(info.email);
        if (!user) {
          user = { email: info.email, ph: '', google: info.sub, created: Date.now(), until: 0, verified: true };
          await one(['SET', 'wt:user:' + info.email, JSON.stringify(user)]);
          await one(['SADD', 'wt:users', info.email]);
        } else if (user.verified === false || !user.google) {
          user.verified = true; user.google = user.google || info.sub; await saveUser(user);
        }
        return finish(user);
      }

      if (action === 'signup') {
        if (!validEmail(email)) return bad(res, 400, 'Please enter a valid email address.');
        if (pw.length < 8 || pw.length > 200) return bad(res, 400, 'Password must be at least 8 characters.');
        if (!(await rateLimit('wt:rl:su:' + ipk, 8, 3600))) return bad(res, 429, 'Too many sign-ups from this network. Try again later.');
        const existing = await loadUser(email);
        if (existing && existing.verified !== false) return bad(res, 409, 'This email is already registered. Please log in.');
        const user = { email, ph: await hashPw(pw), created: existing ? existing.created : Date.now(), until: 0, verified: !mailOn };
        if (existing) await saveUser(user); // nobody had proved they own this email yet, so the new sign-up takes it over
        else {
          const made = await one(['SET', 'wt:user:' + email, JSON.stringify(user), 'NX']);
          if (made !== 'OK') return bad(res, 409, 'This email is already registered. Please log in.');
          await one(['SADD', 'wt:users', email]);
        }
        if (!mailOn) return finish(user); // email is not set up on this site yet: no check possible
        if (!(await rateLimit('wt:rl:code:' + sha(email).slice(0, 16), 4, 3600))) return bad(res, 429, 'Too many codes were sent to this email. Please try again in an hour.');
        const m = await sendCode(email, 'verify');
        if (!m.ok) return bad(res, 502, 'We could not send the email. Please try again in a moment.', 'mail');
        return L.send(res, 200, { needVerify: true, email });
      }

      if (action === 'verify') {
        if (!(await rateLimit('wt:rl:ver:' + ipk, 30, 3600))) return bad(res, 429, 'Too many attempts. Please try again later.');
        const user = await loadUser(email);
        if (!user) return bad(res, 400, codeMessage.expired);
        const r = await checkCode(email, 'verify', String(body.code || '').trim());
        if (r !== 'ok') return bad(res, 400, codeMessage[r]);
        user.verified = true; await saveUser(user);
        return finish(user);
      }

      if (action === 'resend' || action === 'forgot') {
        const reset = action === 'forgot';
        if (!mailOn) return bad(res, 503, reset ? 'Password reset by email is not available yet. Please contact us.' : 'Email is not available yet.');
        if (!(await rateLimit('wt:rl:code:' + sha(email || 'x').slice(0, 16), 4, 3600)) || !(await rateLimit('wt:rl:codeip:' + ipk, 20, 3600))) return bad(res, 429, 'Too many codes were requested. Please try again in an hour.');
        const user = await loadUser(email);
        if (user && (reset || user.verified === false)) { const m = await sendCode(email, reset ? 'reset' : 'verify'); if (!m.ok) return bad(res, 502, 'We could not send the email. Please try again in a moment.', 'mail'); }
        return L.send(res, 200, { ok: true }); // the same answer whether or not the email is registered
      }

      if (action === 'reset') {
        if (pw.length < 8 || pw.length > 200) return bad(res, 400, 'Password must be at least 8 characters.');
        if (!(await rateLimit('wt:rl:rst:' + ipk, 20, 3600))) return bad(res, 429, 'Too many attempts. Please try again later.');
        const user = await loadUser(email);
        if (!user) return bad(res, 400, codeMessage.expired);
        const r = await checkCode(email, 'reset', String(body.code || '').trim());
        if (r !== 'ok') return bad(res, 400, codeMessage[r]);
        user.ph = await hashPw(pw); user.verified = true; await saveUser(user);
        await one(['DEL', sessKey(email)]); // every device is signed out
        return finish(user);
      }

      /* login */
      if (!(await rateLimit('wt:rl:li:' + ipk, 15, 900))) return bad(res, 429, 'Too many attempts. Please wait 15 minutes.');
      const user = await loadUser(email);
      const okPw = await checkPw(pw, user && user.ph ? user.ph : 's1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'); // same work either way
      if (!user || !user.ph || !okPw) return bad(res, 401, 'Wrong email or password. If you signed up with Google, use "Continue with Google".');
      if (user.verified === false) {
        if (mailOn && (await rateLimit('wt:rl:code:' + sha(email).slice(0, 16), 4, 3600))) await sendCode(email, 'verify');
        return L.send(res, 403, { code: 'unverified', needVerify: true, email, message: 'Please check your email: we sent you a code to confirm your address.' });
      }
      return finish(user);
    }

    if (action === 'logout') {
      if (member(true)) return bad(res, 403, 'Forbidden');
      const t = readToken(req);
      if (t) await one(['HDEL', sessKey(t.e), t.s]);
      return L.send(res, 200, { ok: true }, { 'Set-Cookie': [sessionCookie('', 0), inCookie(false)] });
    }

    /* ---------- a member looks after their own devices ---------- */
    if (action === 'devices' || action === 'signout_device' || action === 'signout_others') {
      const user = await currentUser(req);
      if (!user) return bad(res, 401, 'Please log in first.', 'auth');
      const list = await listSessions(user);
      if (action === 'devices') {
        const cfg = await getCfg();
        return L.send(res, 200, { max: isPremium(user) ? cfg.security.maxDevices : 0, list: list.map((x) => ({ id: shortId(x.sid), label: x.u, created: x.c, last: x.l, current: x.sid === req._sid })) });
      }
      if (member(true)) return bad(res, 403, 'Forbidden');
      const victims = action === 'signout_others' ? list.filter((x) => x.sid !== req._sid) : list.filter((x) => shortId(x.sid) === String(body.id || ''));
      if (victims.length) await run(victims.map((v) => ['HDEL', sessKey(user.email), v.sid]));
      return L.send(res, 200, { ok: true, removed: victims.length });
    }

    /* ---------- members ---------- */
    if (action === 'methods' || action === 'pay' || action === 'mypay') {
      const user = await currentUser(req);
      if (!user) return bad(res, 401, 'Please sign in first.', 'auth');
      const cfg = await getCfg();

      if (action === 'methods') return L.send(res, 200, { currency: cfg.currency, plans: cfg.plans, methods: cfg.methods });

      if (action === 'mypay') {
        const ids = (await one(['LRANGE', 'wt:upay:' + user.email, 0, 9])) || [];
        const recs = ids.length ? await one(['MGET'].concat(ids.map((i) => 'wt:pay:' + i))) : [];
        const list = recs.map((r) => { try { return JSON.parse(r); } catch (e) { return null; } }).filter(Boolean)
          .map((p) => ({ id: p.id, plan: p.planLabel, amount: p.amount, currency: p.currency, method: p.methodName, created: p.created, status: p.status, note: p.note || '' }));
        return L.send(res, 200, { list });
      }

      if (member(true)) return bad(res, 403, 'Forbidden');
      if (!available(cfg)) return bad(res, 400, 'Premium is not open yet.');
      const plan = cfg.plans[String(body.plan)];
      const method = cfg.methods.filter((m) => m.id === String(body.method))[0];
      if (!plan || !method) return bad(res, 400, 'Please choose a plan and a payment method.');
      const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(body.proof || ''));
      if (!m || m[1].length > 700000) return bad(res, 400, 'Please attach a screenshot (JPEG, under about 500 KB).');
      const buf = Buffer.from(m[1], 'base64');
      if (buf.length < 1000 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return bad(res, 400, 'The screenshot could not be read. Try another image.');
      if (!(await rateLimit('wt:rl:pay:' + sha(user.email).slice(0, 16), 6, 3600))) return bad(res, 429, 'Too many requests. Please try again later.');
      const prev = (await one(['LRANGE', 'wt:upay:' + user.email, 0, 9])) || [];
      const prevRecs = prev.length ? await one(['MGET'].concat(prev.map((i) => 'wt:pay:' + i))) : [];
      const pending = prevRecs.map((r) => { try { return JSON.parse(r); } catch (e) { return null; } }).filter((p) => p && p.status === 'pending').length;
      if (pending >= 3) return bad(res, 429, 'You already have 3 requests waiting for approval.');

      const id = crypto.randomBytes(8).toString('hex');
      const rec = { id, email: user.email, plan: String(body.plan), planLabel: plan.label, days: plan.days, amount: plan.price, currency: cfg.currency,
        method: method.id, methodName: method.name, ref: String(body.ref || '').trim().slice(0, 200), created: Date.now(), status: 'pending', note: '' };
      await run([['SET', 'wt:proof:' + id, m[1]], ['SET', 'wt:pay:' + id, JSON.stringify(rec)], ['LPUSH', 'wt:pay:all', id], ['LTRIM', 'wt:pay:all', 0, 499],
        ['LPUSH', 'wt:upay:' + user.email, id], ['LTRIM', 'wt:upay:' + user.email, 0, 19]]);
      const to = ownerEmail(cfg);
      if (to) await sendMail(to, 'New Premium payment request', user.email + ' sent a ' + plan.label + ' request (' + plan.price + ' ' + cfg.currency + ' via ' + method.name + '). Open /admin/ > Premium to review the screenshot.');
      return L.send(res, 200, { ok: true, id });
    }

    /* ---------- admin ---------- */
    if (action === 'a_status') {
      if (!admin(req, res, false)) return;
      const cfg = await getCfg(true);
      let redis = false;
      try { redis = (await one(['PING'])) === 'PONG'; } catch (e) { redis = false; }
      const flat = (await one(['HGETALL', 'wt:tool:' + utcDay()])) || [];
      let blocked = 0;
      for (let i = 0; i + 1 < flat.length; i += 2) if (String(flat[i]).slice(-4) === '|blk') blocked += Number(flat[i + 1]) || 0;
      return L.send(res, 200, { redis, secret: !!secret(), enforce: enforcing(cfg), tz: tzLabel(cfg), resetIn: resetSecs(cfg), blockedToday: blocked, mail: mailProvider(), google: !!process.env.GOOGLE_CLIENT_ID, verify: !!mailProvider(), maxDevices: cfg.security.maxDevices });
    }
    if (action === 'a_cfg') {
      if (!admin(req, res, false)) return;
      return L.send(res, 200, { cfg: await getCfg(true), mail: mailProvider() });
    }
    if (action === 'a_savecfg') {
      if (!admin(req, res, true)) return;
      const cfg = cleanCfg(body.cfg);
      await one(['SET', 'wt:cfg', JSON.stringify(cfg)]);
      cfgCache = { t: Date.now(), v: cfg };
      return L.send(res, 200, { cfg });
    }
    if (action === 'a_pay') {
      if (!admin(req, res, false)) return;
      const ids = (await one(['LRANGE', 'wt:pay:all', 0, 99])) || [];
      const recs = ids.length ? await one(['MGET'].concat(ids.map((i) => 'wt:pay:' + i))) : [];
      return L.send(res, 200, { list: recs.map((r) => { try { return JSON.parse(r); } catch (e) { return null; } }).filter(Boolean) });
    }
    if (action === 'proof') {
      if (!admin(req, res, false)) return;
      const id = L.query(req, 'id');
      if (!/^[a-f0-9]{16}$/.test(id)) return bad(res, 400, 'Bad id');
      const b64 = await one(['GET', 'wt:proof:' + id]);
      if (!b64) return bad(res, 404, 'No screenshot (it is deleted after a decision).');
      res.statusCode = 200;
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.end(Buffer.from(b64, 'base64'));
    }
    if (action === 'a_decide') {
      if (!admin(req, res, true)) return;
      const id = String(body.id || '');
      if (!/^[a-f0-9]{16}$/.test(id)) return bad(res, 400, 'Bad id');
      const raw = await one(['GET', 'wt:pay:' + id]);
      let rec = null;
      try { rec = raw ? JSON.parse(raw) : null; } catch (e) { rec = null; }
      if (!rec) return bad(res, 404, 'Request not found.');
      if (rec.status !== 'pending') return bad(res, 409, 'This request was already ' + rec.status + '.');
      const note = String(body.note || '').trim().slice(0, 300);
      let mail;
      if (body.decision === 'approve') {
        const uraw = await one(['GET', 'wt:user:' + rec.email]);
        let user = null;
        try { user = uraw ? JSON.parse(uraw) : null; } catch (e) { user = null; }
        if (!user) return bad(res, 404, 'This member no longer exists.');
        user.until = Math.max(Date.now(), Number(user.until) || 0) + rec.days * DAY;
        await saveUser(user);
        await trimSessions(await getCfg(), user, null);
        rec.status = 'approved'; rec.until = user.until;
        mail = await sendMail(rec.email, 'Your Premium is active', 'Thank you! Your ' + rec.planLabel + ' Premium is now active until ' + fmtDate(user.until) + ' (UTC). Sign in on the website to use it.');
      } else if (body.decision === 'reject') {
        rec.status = 'rejected';
        mail = await sendMail(rec.email, 'About your Premium payment', 'We could not approve your payment request.' + (note ? ' Reason: ' + note : '') + ' You are welcome to send a new request with a clearer screenshot.');
      } else return bad(res, 400, 'Choose approve or reject.');
      rec.note = note; rec.decided = Date.now();
      await run([['SET', 'wt:pay:' + id, JSON.stringify(rec)], ['DEL', 'wt:proof:' + id]]);
      return L.send(res, 200, { rec, mail });
    }
    if (action === 'a_users') {
      if (!admin(req, res, false)) return;
      const emails = ((await one(['SMEMBERS', 'wt:users'])) || []).slice(0, 1000);
      const recs = emails.length ? await one(['MGET'].concat(emails.map((e) => 'wt:user:' + e))) : [];
      const list = recs.map((r) => { try { return JSON.parse(r); } catch (e) { return null; } }).filter(Boolean)
        .map((u) => ({ email: u.email, created: u.created, until: Number(u.until) || 0, google: !!u.google, unverified: u.verified === false })).sort((a, b) => b.created - a.created);
      return L.send(res, 200, { list });
    }
    if (action === 'a_grant' || action === 'a_revoke' || action === 'a_resetpw') {
      if (!admin(req, res, true)) return;
      const email = normEmail(body.email);
      const raw = validEmail(email) ? await one(['GET', 'wt:user:' + email]) : null;
      let user = null;
      try { user = raw ? JSON.parse(raw) : null; } catch (e) { user = null; }
      if (!user) return bad(res, 404, 'Member not found.');
      let temp = '';
      if (action === 'a_grant') {
        const days = Math.max(1, Math.min(3650, parseInt(body.days, 10) || 0));
        if (!days) return bad(res, 400, 'Enter a number of days.');
        user.until = Math.max(Date.now(), Number(user.until) || 0) + days * DAY;
      } else if (action === 'a_revoke') user.until = 0;
      else { temp = crypto.randomBytes(9).toString('base64url').slice(0, 12); user.ph = await hashPw(temp); user.verified = true; await one(['DEL', sessKey(user.email)]); }
      await saveUser(user);
      if (action === 'a_grant') await trimSessions(await getCfg(), user, null);
      return L.send(res, 200, { user: { email: user.email, until: Number(user.until) || 0 }, temp });
    }
    if (action === 'a_signout') {
      if (!admin(req, res, true)) return;
      const email = normEmail(body.email);
      if (!validEmail(email)) return bad(res, 400, 'Bad email');
      await one(['DEL', sessKey(email)]);
      return L.send(res, 200, { ok: true });
    }
    if (action === 'a_devreset') { // the member may add new devices again (lost phone, cleared cookies)
      if (!admin(req, res, true)) return;
      const email = normEmail(body.email);
      if (!validEmail(email)) return bad(res, 400, 'Bad email');
      await one(['DEL', knownKey(email)]);
      return L.send(res, 200, { ok: true });
    }
    if (action === 'a_testmail') {
      if (!admin(req, res, true)) return;
      const cfg = await getCfg();
      const to = ownerEmail(cfg);
      if (!to) return bad(res, 400, 'Enter your email in "Send alerts to" and save first.');
      return L.send(res, 200, { mail: await sendMail(to, 'Test email', 'This is a test email from your website. Email is working.') });
    }

    return bad(res, 404, 'Unknown action');
  } catch (e) {
    console.error('acct error:', e && e.message);
    return bad(res, e && e.code === 'storage' ? 503 : 500, e && e.code === 'storage' ? 'Storage is not connected.' : 'Something went wrong. Please try again.', e && e.code);
  }
};
