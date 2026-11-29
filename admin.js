const { sb, newSalt, hashPassword, verify, clean, okMobile, okEmail, adminEmails, sendMail, nextLoginId, MAX_ADMINS } = require('../lib/common');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAY_STATUS = ['paid', 'pending', 'failed'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const countAdmins = async () => (await sb('users?role=eq.admin&status=eq.active&select=id')).length;

module.exports = async (req, res) => {
  const s = verify(String(req.headers.authorization || '').replace(/^Bearer /, ''));
  if (!s) return res.status(401).json({ error: 'forbidden' });
  try {
    // Re-check role, status and owner in the database on every call.
    const me = (await sb(`users?id=eq.${s.id}&select=id,role,status,is_owner`))[0];
    if (!me || me.status !== 'active' || me.role !== 'admin') return res.status(403).json({ error: 'forbidden' });

    if (req.method === 'GET') {
      const uid = req.query && req.query.user ? String(req.query.user) : '';
      if (uid) {
        if (!UUID.test(uid)) return res.status(400).json({ error: 'invalid' });
        const user = (await sb(`users?id=eq.${uid}&select=id,login_id,name,mobile,email,address,bio,role,status,is_owner,reg_no,created_at,last_login,chart_count,active_minutes`))[0];
        if (!user) return res.status(404).json({ error: 'notfound' });
        const charts = await sb(`charts?user_id=eq.${uid}&select=subject_name,gender,birth_date,birth_time,birth_place,lagna,rasi,nakshatra,created_at&order=created_at.desc&limit=200`);
        const payments = await sb(`payments?user_id=eq.${uid}&select=amount_paise,plan,status,provider,valid_until,created_at&order=created_at.desc&limit=200`);
        return res.status(200).json({ user, charts, payments });
      }
      const users = await sb('users?select=id,login_id,name,mobile,email,address,bio,role,status,is_owner,reg_no,created_at,last_login,chart_count,active_minutes&order=created_at.asc');
      const paid = await sb('payments?status=eq.paid&select=user_id,amount_paise,valid_until');
      const total = (await sb('app_stats?id=eq.1&select=total_charts'))[0] || { total_charts: 0 };
      const active = users.filter(u => u.status === 'active');
      const pending = users.filter(u => u.status === 'pending');
      const activeIds = new Set(active.map(u => u.id));
      const today = new Date().toISOString().slice(0, 10);
      const week = Date.now() - 7 * 864e5;
      // Subscriber = an active member whose paid plan has not ended yet.
      const subs = new Set(paid.filter(p => p.valid_until && p.valid_until >= today && activeIds.has(p.user_id)).map(p => p.user_id));
      const paidBy = {};
      paid.forEach(p => { paidBy[p.user_id] = (paidBy[p.user_id] || 0) + p.amount_paise; });
      return res.status(200).json({
        users: active.map(u => ({ ...u, paid_paise: paidBy[u.id] || 0 })),
        pending,
        admins: active.filter(u => u.role === 'admin').length,
        max: MAX_ADMINS,
        stats: {
          members: active.length,
          pending: pending.length,
          active: active.filter(u => u.last_login && new Date(u.last_login).getTime() > week).length,
          subscribers: subs.size,
          charts: Number(total.total_charts) || 0,
          revenue_paise: paid.reduce((a, p) => a + p.amount_paise, 0),
        },
      });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'method' });

    const b = req.body || {};
    const id = String(b.id || '');

    // Any admin can approve or reject member requests.
    if (b.action === 'approve') {
      const pw = String(b.password || '');
      if (!UUID.test(id) || pw.length < 8 || pw.length > 200) return res.status(400).json({ error: 'invalid' });
      const t = (await sb(`users?id=eq.${id}&select=id,name,email,status`))[0];
      if (!t || t.status !== 'pending') return res.status(400).json({ error: 'invalid' });
      const salt = newSalt();
      const loginId = await nextLoginId('user');
      await sb(`users?id=eq.${id}`, { method: 'PATCH', prefer: 'return=minimal', body: JSON.stringify({ status: 'active', role: 'user', login_id: loginId, salt, hash: hashPassword(pw, salt) }) });
      // The password itself is never emailed. The admin shares it with the member.
      await sendMail(t.email, 'Your Tamil Jothidam account is approved', `Hello ${t.name},\n\nYour account is approved. Your login ID is ${loginId}. Log in on the website with this ID and the password given to you. You will get a login code by email each time you log in.`);
      return res.status(200).json({ ok: true, login_id: loginId });
    }
    if (b.action === 'reject') {
      if (!UUID.test(id)) return res.status(400).json({ error: 'invalid' });
      const t = (await sb(`users?id=eq.${id}&select=id,status`))[0];
      if (!t || t.status !== 'pending') return res.status(400).json({ error: 'invalid' });
      await sb(`users?id=eq.${id}`, { method: 'DELETE', prefer: 'return=minimal' });
      return res.status(200).json({ ok: true });
    }

    // Everything below is for the owner only.
    if (!me.is_owner) return res.status(403).json({ error: 'forbidden' });

    if (b.action === 'addadmin') {
      const v = clean(b);
      if (!v.name) return res.status(400).json({ error: 'name' });
      if (!okMobile(v.mobile)) return res.status(400).json({ error: 'mobile' });
      if (!okEmail(v.email)) return res.status(400).json({ error: 'email' });
      if (v.password.length < 8) return res.status(400).json({ error: 'password' });
      if ((await countAdmins()) >= MAX_ADMINS) return res.status(409).json({ error: 'limit' });
      if ((await sb(`users?mobile=eq.${v.mobile}&select=id`)).length) return res.status(409).json({ error: 'exists' });
      const salt = newSalt();
      const loginId = await nextLoginId('admin');
      await sb('users', {
        method: 'POST',
        prefer: 'return=minimal',
        body: JSON.stringify({ name: v.name, mobile: v.mobile, email: v.email, role: 'admin', status: 'active', login_id: loginId, salt, hash: hashPassword(v.password, salt) }),
      });
      await sendMail(await adminEmails(), 'New admin added to Tamil Jothidam', `${v.name} (login ID ${loginId}) was added as an admin.`);
      await sendMail(v.email, 'You are now an admin of Tamil Jothidam', `Hello ${v.name},\n\nYou were added as an admin. Your login ID is ${loginId}. Log in with this ID and your password.`);
      return res.status(200).json({ ok: true, login_id: loginId });
    }
    if (b.action === 'role') {
      if (!UUID.test(id) || !['user', 'admin'].includes(b.role)) return res.status(400).json({ error: 'invalid' });
      const t = (await sb(`users?id=eq.${id}&select=id,name,status,role,is_owner`))[0];
      if (!t || t.status !== 'active') return res.status(400).json({ error: 'invalid' });
      if (t.is_owner) return res.status(400).json({ error: 'owner' });
      if (t.role === b.role) return res.status(200).json({ ok: true });
      if (b.role === 'admin' && (await countAdmins()) >= MAX_ADMINS) return res.status(409).json({ error: 'limit' });
      const loginId = await nextLoginId(b.role === 'admin' ? 'admin' : 'user');
      await sb(`users?id=eq.${id}`, { method: 'PATCH', prefer: 'return=minimal', body: JSON.stringify({ role: b.role, login_id: loginId }) });
      if (b.role === 'admin') await sendMail(await adminEmails(), 'New admin added to Tamil Jothidam', `${t.name} is now an admin (login ID ${loginId}).`);
      return res.status(200).json({ ok: true, login_id: loginId });
    }
    if (b.action === 'delete') {
      if (!UUID.test(id)) return res.status(400).json({ error: 'invalid' });
      if (id === s.id) return res.status(400).json({ error: 'self' });
      const t = (await sb(`users?id=eq.${id}&select=id,is_owner`))[0];
      if (!t) return res.status(404).json({ error: 'notfound' });
      if (t.is_owner) return res.status(400).json({ error: 'owner' });
      await sb(`users?id=eq.${id}`, { method: 'DELETE', prefer: 'return=minimal' });
      return res.status(200).json({ ok: true });
    }
    if (b.action === 'payment') {
      const uid = String(b.user || '');
      const valid = String(b.valid_until || '');
      const rupees = String(b.amount == null ? '' : b.amount).trim() === '' ? NaN : Number(b.amount);
      if (!UUID.test(uid) || !Number.isFinite(rupees) || rupees < 0 || rupees > 1000000 || !PAY_STATUS.includes(b.status) || (valid && !DATE.test(valid)))
        return res.status(400).json({ error: 'invalid' });
      await sb('payments', {
        method: 'POST',
        prefer: 'return=minimal',
        body: JSON.stringify({ user_id: uid, amount_paise: Math.round(rupees * 100), plan: String(b.plan || '').trim().slice(0, 30), status: b.status, provider: 'manual', valid_until: valid || null }),
      });
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: 'invalid' });
  } catch (e) {
    return res.status(500).json({ error: 'server' });
  }
};
