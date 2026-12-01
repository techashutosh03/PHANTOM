const crypto = require('crypto');

const COOKIE_NAME = 'phantom_session';
const SESSION_SECONDS = 8 * 60 * 60;

function safeEqual(a, b) {
  const left = crypto.createHash('sha256').update(String(a ?? '')).digest();
  const right = crypto.createHash('sha256').update(String(b ?? '')).digest();
  return crypto.timingSafeEqual(left, right);
}

function makeToken(username) {
  const secret = process.env.PHANTOM_SESSION_SECRET;
  if (!secret) throw new Error('PHANTOM_SESSION_SECRET is not configured');

  const payload = Buffer.from(JSON.stringify({
    sub: username,
    exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS
  })).toString('base64url');

  const signature = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');

  return `${payload}.${signature}`;
}

function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${token}; HttpOnly; Path=/; Max-Age=${SESSION_SECONDS}; SameSite=Strict${secure}`
  );
}

function clearSessionCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=Strict`
  );
}

function getCookie(req, name) {
  const header = req.headers.cookie || '';
  const entry = header.split(';').map(part => part.trim())
    .find(part => part.startsWith(`${name}=`));

  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : null;
}

function requireAuth(req, res, next) {
  const secret = process.env.PHANTOM_SESSION_SECRET;
  if (!secret) {
    return res.status(500).json({ error: 'Session secret is not configured' });
  }

  try {
    const token = getCookie(req, COOKIE_NAME);
    if (!token) return res.status(401).json({ error: 'Please log in' });

    const [payload, signature] = token.split('.');
    if (!payload || !signature) {
      return res.status(401).json({ error: 'Invalid session' });
    }

    const expected = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('base64url');

    if (!safeEqual(signature, expected)) {
      return res.status(401).json({ error: 'Invalid session' });
    }

    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!data.sub || data.exp < Math.floor(Date.now() / 1000)) {
      return res.status(401).json({ error: 'Session expired' });
    }

    req.user = { username: data.sub };
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid session' });
  }
}

module.exports = {
  safeEqual,
  makeToken,
  setSessionCookie,
  clearSessionCookie,
  requireAuth
};
