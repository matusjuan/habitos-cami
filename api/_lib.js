// Funciones compartidas por los endpoints de recordatorios (corren en Vercel).
// Las librerías se cargan recién cuando hacen falta, así un error de configuración se ve en la respuesta.
export async function admin() {
  const { initializeApp, getApps, cert } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const { getAuth } = await import('firebase-admin/auth');
  if (!getApps().length) {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT) throw new Error('Falta la variable FIREBASE_SERVICE_ACCOUNT en Vercel');
    initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  }
  return { db: getFirestore(), auth: getAuth() };
}

export async function push() {
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) throw new Error('Faltan las variables VAPID en Vercel');
  const webpush = (await import('web-push')).default;
  webpush.setVapidDetails('https://habitos-cami.vercel.app', process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  return webpush;
}

// Fecha y hora local de la persona según su zona horaria
export function localNow(tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: tz || 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short'
  }).formatToParts(new Date()).map(x => [x.type, x.value]));
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
  return { ymd: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour}:${p.minute}`, min: (+p.hour) * 60 + (+p.minute), wd };
}

const addYmd = (ymd, n) => { const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// Cuántos hábitos le faltan hoy
export function pending(habits, now) {
  const left = [];
  for (const h of habits) {
    if (h.archived || (h.created && h.created > now.ymd)) continue;
    const goal = Math.max(1, +h.goal || 1);
    const v = h.done && h.done[now.ymd];
    const n = v === true ? goal : (+v || 0);
    if (n >= goal) continue;
    if (h.freq === 'week') {
      const mon = addYmd(now.ymd, -((now.wd + 6) % 7));
      let c = 0;
      for (let i = 0; i < 7; i++) { const k = addYmd(mon, i); const x = h.done && h.done[k]; if (x === true || (+x || 0) >= goal) c++; }
      if (c >= Math.min(7, Math.max(1, +h.perWeek || 3))) continue;
    } else {
      const days = h.days && h.days.length ? h.days : [0, 1, 2, 3, 4, 5, 6];
      if (!days.includes(now.wd)) continue;
    }
    left.push(h);
  }
  return left;
}

export function message(left) {
  if (left.length === 1) return { title: 'Te falta un hábito hoy', body: `${left[0].emoji || '✅'} ${left[0].name}. ¡Vos podés!` };
  const names = left.slice(0, 3).map(h => `${h.emoji || '✅'} ${h.name}`).join(', ');
  return { title: `Te faltan ${left.length} hábitos hoy`, body: names + (left.length > 3 ? '…' : '') + ' ¡Vamos!' };
}

// Envía a una suscripción; si el celu la dio de baja, la borra.
export async function send(wp, ref, sub, payload) {
  try { await wp.sendNotification(sub, JSON.stringify(payload), { TTL: 3600 }); return true; }
  catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await ref.delete(); else console.error('push', e.statusCode, e.body); return false; }
}
