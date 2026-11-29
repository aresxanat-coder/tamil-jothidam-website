// Step 2 of login: checks the emailed code and issues the session token.
const { sb, sign, otpHash, eqText } = require('../lib/common');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const b = req.body || {};
  const loginId = String(b.loginId || '').trim().toLowerCase();
  const code = String(b.code || '').trim();
  if (!/^(admin|user)\d{2,3}$/.test(loginId) || !/^\d{6}$/.test(code)) return res.status(401).json({ error: 'invalid' });
  try {
    const u = (await sb(`users?login_id=eq.${loginId}&select=id,name,role,status,is_owner,otp_hash,otp_expires,otp_tries`))[0];
    if (!u || !u.otp_hash || u.status !== 'active') return res.status(401).json({ error: 'invalid' });
    if (u.otp_tries >= 5) return res.status(429).json({ error: 'tries' });
    if (!u.otp_expires || new Date(u.otp_expires) < new Date()) return res.status(401).json({ error: 'expired' });
    if (!eqText(otpHash(loginId, code), u.otp_hash)) {
      await sb(`users?id=eq.${u.id}`, { method: 'PATCH', prefer: 'return=minimal', body: JSON.stringify({ otp_tries: u.otp_tries + 1 }) });
      return res.status(401).json({ error: 'invalid' });
    }
    await sb(`users?id=eq.${u.id}`, {
      method: 'PATCH',
      prefer: 'return=minimal',
      body: JSON.stringify({ otp_hash: '', otp_expires: null, otp_tries: 0, last_login: new Date().toISOString() }),
    });
    const token = sign({ id: u.id, role: u.role });
    return res.status(200).json({ token, id: u.id, name: u.name, role: u.role, owner: !!u.is_owner });
  } catch (e) {
    return res.status(500).json({ error: 'server' });
  }
};
