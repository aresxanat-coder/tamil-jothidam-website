// Step 1 of login: checks the login ID and password, then emails a 6-digit code.
const { sb, verifyPassword, delay, otpCode, otpHash, sendMail } = require('../lib/common');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const b = req.body || {};
  const loginId = String(b.loginId || '').trim().toLowerCase();
  const password = String(b.password || '');
  if (!/^(admin|user)\d{2,3}$/.test(loginId) || !password) return res.status(401).json({ error: 'invalid' });
  try {
    const u = (await sb(`users?login_id=eq.${loginId}&select=id,name,email,role,status,is_owner,salt,hash,fails,locked_until`))[0];
    if (!u) { await delay(300); return res.status(401).json({ error: 'invalid' }); }
    if (u.status !== 'active') return res.status(403).json({ error: 'pending' });
    if (u.locked_until && new Date(u.locked_until) > new Date()) return res.status(423).json({ error: 'locked' });
    if (!verifyPassword(password, u.salt, u.hash)) {
      const fails = (u.fails || 0) + 1;
      const patch = fails >= 5 ? { fails: 0, locked_until: new Date(Date.now() + 60000).toISOString() } : { fails };
      await sb(`users?id=eq.${u.id}`, { method: 'PATCH', prefer: 'return=minimal', body: JSON.stringify(patch) });
      return res.status(401).json({ error: 'invalid' });
    }
    await sb(`users?id=eq.${u.id}`, { method: 'PATCH', prefer: 'return=minimal', body: JSON.stringify({ fails: 0, locked_until: null }) });
    const to = u.email || (u.is_owner ? process.env.OWNER_EMAIL : '');
    if (!to) return res.status(503).json({ error: 'mail' });
    const code = otpCode();
    await sb(`users?id=eq.${u.id}`, {
      method: 'PATCH',
      prefer: 'return=minimal',
      body: JSON.stringify({ otp_hash: otpHash(loginId, code), otp_expires: new Date(Date.now() + 5 * 60000).toISOString(), otp_tries: 0 }),
    });
    const sent = await sendMail(to, 'Tamil Jothidam login code', `Your login code is ${code}. It expires in 5 minutes. If you did not try to log in, ignore this email.`);
    if (!sent) return res.status(503).json({ error: 'mail' });
    return res.status(200).json({ otp: true });
  } catch (e) {
    return res.status(500).json({ error: 'server' });
  }
};
