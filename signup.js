// Public account request. Every admin gets it by email. Admins approve it and set the password.
const { sb, clean, okMobile, okEmail, adminEmails, sendMail } = require('../lib/common');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const v = clean(req.body || {});
  if (!v.name) return res.status(400).json({ error: 'name' });
  if (!okMobile(v.mobile)) return res.status(400).json({ error: 'mobile' });
  if (!okEmail(v.email)) return res.status(400).json({ error: 'email' });
  try {
    if ((await sb(`users?mobile=eq.${v.mobile}&select=id`)).length) return res.status(409).json({ error: 'exists' });
    await sb('users', {
      method: 'POST',
      prefer: 'return=minimal',
      body: JSON.stringify({ name: v.name, mobile: v.mobile, email: v.email, address: v.address, bio: v.bio, role: 'user', status: 'pending', salt: '', hash: '' }),
    });
    await sendMail(
      await adminEmails(),
      'New Tamil Jothidam account request',
      `Name: ${v.name}\nMobile: ${v.mobile}\nEmail: ${v.email}\nAddress: ${v.address}\nDetails: ${v.bio}\n\nApprove or reject it on the Admin page.`
    );
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: 'server' });
  }
};
