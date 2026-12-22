/* /api/auth?action=login | logout | session */
const crypto = require('crypto');
const L = require('./_lib');
const R = require('./_redis');

/* Password guessing is limited in two ways: per network, and for all networks together (someone can use many at once).
   A browser that has signed in here before is not held back by the second limit, so the owner cannot be locked out. */
const TRIES = 8, TRY_SECS = 15 * 60, ALL_WRONG = 200, ALL_SECS = 3600, ALL_KEY = 'wt:adm:wrong';
function netKey(req, cfg) {
  let ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || '';
  if (ip.includes(':') && !ip.includes('.')) { // one IPv6 home or phone owns a whole /64, so that part is what counts
    const [a, b] = ip.split('::'), left = a ? a.split(':') : [], right = b ? b.split(':') : [];
    const all = b === undefined ? left : left.concat(Array(Math.max(0, 8 - left.length - right.length)).fill('0'), right);
    ip = all.slice(0, 4).map((x) => parseInt(x, 16) || 0).join(':');
  }
  return 'wt:adm:try:' + crypto.createHash('sha256').update(cfg.pass + '|' + ip).digest('hex').slice(0, 24);
}
/* The storage being away must not lock the owner out: then only the pause after a wrong password is left */
async function store(cmds) {
  if (!R.conf()) return null;
  try { return await R.pipeline(cmds); } catch (e) { return null; }
}

module.exports = async (req, res) => {
  const cfg = L.env();
  const action = L.query(req, 'action');
  if (!cfg.ok) return L.send(res, 503, { code: 'setup', message: cfg.error });

  if (action === 'session') {
    if (req.method !== 'GET') return L.send(res, 405, { message: 'Use GET' });
    const s = L.readSession(req, cfg);
    if (!s) return L.send(res, 401, { code: 'auth', message: 'Not signed in' });
    return L.send(res, 200, { repo: cfg.repo, branch: cfg.branch, user: s.u }, L.isKnown(req, cfg) ? undefined : { 'Set-Cookie': L.knownCookie(cfg) });
  }

  if (action === 'logout') {
    if (req.method !== 'POST' || !L.hasAdminHeader(req)) return L.send(res, 403, { message: 'Forbidden' });
    return L.send(res, 200, { ok: true }, { 'Set-Cookie': L.cookieHeader('', 0) });
  }

  if (action === 'login') {
    if (req.method !== 'POST' || !L.hasAdminHeader(req)) return L.send(res, 403, { message: 'Forbidden' });
    const body = L.readBody(req);
    const k = netKey(req, cfg);
    /* The try is counted before the password is looked at, so many tries sent at the same moment are all counted */
    const r = await store([['SET', k, 0, 'EX', TRY_SECS, 'NX'], ['INCR', k], ['TTL', k], ['GET', ALL_KEY]]);
    if (r && Number(r[1]) > TRIES) {
      const mins = Math.max(1, Math.ceil((Number(r[2]) > 0 ? Number(r[2]) : TRY_SECS) / 60));
      return L.send(res, 429, { code: 'slow', message: 'Too many tries. Wait ' + mins + (mins === 1 ? ' minute' : ' minutes') + ' and try again.' });
    }
    if (r && Number(r[3]) >= ALL_WRONG && !L.isKnown(req, cfg)) {
      return L.send(res, 429, { code: 'slow', message: 'Too many wrong passwords from many places. Sign in from a browser you have used here before, or try again in an hour.' });
    }
    const userOk = L.safeEqual(body.username || '', cfg.user);
    const passOk = L.safeEqual(body.password || '', cfg.pass);
    if (!(userOk && passOk)) {
      await store([['SET', ALL_KEY, 0, 'EX', ALL_SECS, 'NX'], ['INCR', ALL_KEY]]);
      await L.sleep(1200); // slows down password guessing
      return L.send(res, 401, { code: 'login', message: 'Wrong username or password.' });
    }
    await store([['DEL', k]]);
    const seconds = body.remember ? 30 * 24 * 3600 : 8 * 3600;
    return L.send(res, 200, { repo: cfg.repo, branch: cfg.branch }, { 'Set-Cookie': [L.cookieHeader(L.makeSession(cfg, seconds), seconds), L.knownCookie(cfg)] });
  }

  return L.send(res, 404, { message: 'Unknown action' });
};
