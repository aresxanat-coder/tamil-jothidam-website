// Called once a minute while the app is open. Adds one active minute to the member.
const { sb, verify } = require('../lib/common');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const s = verify(String(req.headers.authorization || '').replace(/^Bearer /, ''));
  if (!s) return res.status(401).json({ error: 'forbidden' });
  try {
    await sb('rpc/add_active_minute', { method: 'POST', prefer: 'return=minimal', body: JSON.stringify({ uid: s.id }) });
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: 'server' });
  }
};
