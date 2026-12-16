// Botón "Probar notificación": manda una notificación ahora a los dispositivos de quien la pide.
import { admin, push, send } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  try {
    const { db, auth } = await admin();
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    const { uid } = await auth.verifyIdToken(token);
    const subs = await db.collection('users').doc(uid).collection('push').get();
    const wp = await push();
    let n = 0;
    for (const s of subs.docs) if (await send(wp, s.ref, s.data().sub, { title: '¡Así se ven tus recordatorios! 🔔', body: 'Te voy a avisar a la hora que elegiste si te falta algún hábito.', url: '/' })) n++;
    res.json({ ok: true, enviadas: n });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: String(e.message || e) });
  }
}
