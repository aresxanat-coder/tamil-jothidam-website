// Saves one chart to the member's history and counts the view.
const { sb, verify } = require('../lib/common');

const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const s = verify(String(req.headers.authorization || '').replace(/^Bearer /, ''));
  if (!s) return res.status(401).json({ error: 'forbidden' });
  const b = req.body || {};
  try {
    await sb('charts', {
      method: 'POST',
      prefer: 'return=minimal',
      body: JSON.stringify({
        user_id: s.id,
        subject_name: clip(b.subject, 60),
        gender: clip(b.gender, 10),
        birth_date: clip(b.date, 10),
        birth_time: clip(b.time, 5),
        birth_place: clip(b.place, 80),
        lagna: clip(b.lagna, 30),
        rasi: clip(b.rasi, 30),
        nakshatra: clip(b.nakshatra, 40),
        dasha: clip(b.dasha, 20),
      }),
    });
    await sb('rpc/bump_chart', { method: 'POST', prefer: 'return=minimal', body: JSON.stringify({ uid: s.id }) });
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: 'server' });
  }
};
