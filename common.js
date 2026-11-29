const crypto = require('crypto');

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY; // server only, never sent to the browser
const SECRET = process.env.SESSION_SECRET || '';
const MAX_ADMINS = Math.min(5, Math.max(3, Number(process.env.MAX_ADMINS) || 5));
const TOKEN_HOURS = 8;

async function sb(path, opts = {}) {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, {
    method: opts.method || 'GET',
    body: opts.body,
    headers: {
      apikey: SB_KEY,
      Authorization: `Bearer ${SB_KEY}`,
      'Content-Type': 'application/json',
      Prefer: opts.prefer || 'return=representation',
    },
  });
  if (!r.ok) throw new Error('db ' + r.status);
  const t = await r.text();
  return t ? JSON.parse(t) : [];
}

const newSalt = () => crypto.randomBytes(16).toString('hex');
const hashPassword = (pw, salt) => crypto.pbkdf2Sync(pw, salt, 200000, 32, 'sha256').toString('hex');
function eqText(a, b) {
  return a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
function verifyPassword(pw, salt, hash) {
  if (!salt || !hash) return false;
  return eqText(hashPassword(pw, salt), hash);
}

function sign(payload) {
  if (!SECRET) throw new Error('SESSION_SECRET missing');
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + TOKEN_HOURS * 3600e3 })).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return body + '.' + sig;
}
function verify(token) {
  try {
    if (!SECRET || !token || !token.includes('.')) return null;
    const [body, sig] = token.split('.');
    if (!eqText(sig, crypto.createHmac('sha256', SECRET).update(body).digest('base64url'))) return null;
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return p.exp > Date.now() ? p : null;
  } catch (e) {
    return null;
  }
}

const okMobile = m => /^\d{10}$/.test(m);
const okEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
function clean(b) {
  return {
    name: String(b.name || '').trim().slice(0, 60),
    mobile: String(b.mobile || '').trim(),
    email: String(b.email || '').trim().slice(0, 120),
    address: String(b.address || '').trim().slice(0, 200),
    bio: String(b.bio || '').trim().slice(0, 1000),
    password: String(b.password || ''),
  };
}

// Next login ID for a role: admin01..admin05, user01, user02 ... in order.
async function nextLoginId(prefix) {
  const rows = await sb(`users?login_id=like.${prefix}*&select=login_id`);
  let max = 0;
  rows.forEach(r => {
    const n = parseInt(String(r.login_id).slice(prefix.length), 10);
    if (n > max) max = n;
  });
  return prefix + String(max + 1).padStart(2, '0');
}

// Sends email through Resend. Never throws. Returns true only if Resend accepted the mail.
async function sendMail(to, subject, text) {
  const key = process.env.RESEND_API_KEY;
  const list = [].concat(to || []).filter(x => x && okEmail(x));
  if (!key || !list.length) return false;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM || 'Tamil Jothidam <onboarding@resend.dev>', to: list, subject, text }),
    });
    return r.ok;
  } catch (e) {
    return false;
  }
}

// Email addresses of all active admins (the owner's address comes from OWNER_EMAIL).
async function adminEmails() {
  const rows = await sb('users?role=eq.admin&status=eq.active&select=email,is_owner');
  const list = rows.map(r => r.email || (r.is_owner ? process.env.OWNER_EMAIL : ''));
  if (process.env.OWNER_EMAIL) list.push(process.env.OWNER_EMAIL);
  return [...new Set(list.filter(Boolean))];
}

const otpCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
const otpHash = (loginId, code) => crypto.createHmac('sha256', SECRET).update(loginId + ':' + code).digest('hex');
const delay = ms => new Promise(r => setTimeout(r, ms));

module.exports = { sb, newSalt, hashPassword, verifyPassword, eqText, sign, verify, okMobile, okEmail, clean, nextLoginId, sendMail, adminEmails, otpCode, otpHash, delay, MAX_ADMINS };
