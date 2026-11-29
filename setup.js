// Creates the owner (admin01) from the login page. Works only while no admin exists and SETUP_KEY matches.
// GET only says whether setup is still needed.
const { sb, newSalt, hashPassword, clean, okMobile, okEmail, nextLoginId } = require('../lib/common');

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const a = await sb('users?role=eq.admin&select=id&limit=1');
      return res.status(200).json({ needed: a.length === 0 });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
    const b = req.body || {};
    if (!process.env.SETUP_KEY || String(b.setupKey || '') !== process.env.SETUP_KEY) return res.status(403).json({ error: 'setupkey' });
    if ((await sb('users?role=eq.admin&select=id&limit=1')).length) return res.status(409).json({ error: 'taken' });
    const v = clean(b);
    if (!v.name) return res.status(400).json({ error: 'name' });
    if (!okMobile(v.mobile)) return res.status(400).json({ error: 'mobile' });
    if (!okEmail(v.email)) return res.status(400).json({ error: 'email' });
    if (v.password.length < 8) return res.status(400).json({ error: 'password' });
    const loginId = await nextLoginId('admin');
    const salt = newSalt();
    await sb('users', {
      method: 'POST',
      prefer: 'return=minimal',
      body: JSON.stringify({ name: v.name, mobile: v.mobile, email: v.email, role: 'admin', status: 'active', is_owner: true, login_id: loginId, salt, hash: hashPassword(v.password, salt) }),
    });
    return res.status(200).json({ ok: true, login_id: loginId });
  } catch (e) {
    return res.status(500).json({ error: 'server' });
  }
};
