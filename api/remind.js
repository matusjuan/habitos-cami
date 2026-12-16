// Lo llama cron-job.org cada 5 minutos. Manda los recordatorios cuya hora ya llegó.
import { admin, push, localNow, pending, message, send } from './_lib.js';

export default async function handler(req, res) {
  const key = req.query.key || (req.headers.authorization || '').replace('Bearer ', '');
  if (!process.env.CRON_SECRET || key !== process.env.CRON_SECRET) return res.status(401).json({ error: 'no autorizado' });
  try {
  const { db } = await admin();
  const wp = await push();
  const subs = await db.collectionGroup('push').get();
  let sent = 0;
  for (const s of subs.docs) {
    const d = s.data();
    if (!d.sub || !Array.isArray(d.times) || !d.times.length) continue;
    const now = localNow(d.tz);
    const last = d.last || {};
    // horarios que ya pasaron hoy (hasta 30 min de atraso) y todavía no se mandaron
    const due = d.times.filter(t => { const [h, m] = t.split(':').map(Number); const diff = now.min - (h * 60 + m); return diff >= 0 && diff < 30 && last[t] !== now.ymd; });
    if (!due.length) continue;
    const uid = s.ref.parent.parent.id;
    const hs = (await db.collection('users').doc(uid).collection('habits').get()).docs.map(x => x.data());
    const left = pending(hs, now);
    if (left.length) { if (await send(wp, s.ref, d.sub, { ...message(left), url: '/' })) sent++; }
    const upd = { ...last }; for (const t of due) upd[t] = now.ymd;
    await s.ref.set({ last: upd }, { merge: true }).catch(() => {});
  }
  res.json({ ok: true, revisadas: subs.size, enviadas: sent });
  } catch (e) { console.error(e); res.status(500).json({ error: String(e.message || e) }); }
}
