# Mis hábitos

App web de hábitos (se instala en el iPhone como app). Usa Firebase para el login con Google y para guardar los datos, y se publica en Vercel.

## 1. Crear el proyecto en Firebase (una sola vez)

1. Entrá a https://console.firebase.google.com con tu cuenta de Google y tocá **Crear un proyecto**. Nombre: `habitos-cami` (o el que quieras). Google Analytics no hace falta.
2. **Login con Google:** en el menú, *Compilación > Authentication > Comenzar*. En *Sign-in method* activá **Google**, elegí un mail de soporte y guardá.
3. **Base de datos:** *Compilación > Firestore Database > Crear base de datos*. Ubicación: `southamerica-east1 (São Paulo)`. Empezá en **modo de producción**.
4. En Firestore, pestaña **Reglas**, borrá lo que hay, pegá el contenido de `firestore.rules` y tocá **Publicar**. Así cada persona solo ve sus propios hábitos.
5. **Registrar la app web:** en *Configuración del proyecto* (el engranaje) > *Tus apps* > ícono `</>`. Ponele un nombre, **no** marques Firebase Hosting, y registrala. Te va a mostrar un bloque `const firebaseConfig = { ... }`: copiá esos datos.

## 2. Completar la configuración

- En `firebase-config.js` reemplazá los valores por los que copiaste.
- En `vercel.json` reemplazá las dos veces `TU-PROYECTO` por tu `projectId` (por ejemplo `habitos-cami-1a2b3`).

## 3. Publicar en Vercel

1. En https://vercel.com tocá **Add New > Project** e importá este repo de GitHub.
2. Framework: **Other**. No hace falta comando de build. Tocá **Deploy**.
3. Copiá el dominio que te da (ej. `habitos-cami.vercel.app`).
4. Volvé a Firebase: *Authentication > Configuración > Dominios autorizados > Agregar dominio* y pegá ese dominio.

## 4. Instalarla en el iPhone

1. Abrí el link de Vercel en **Safari**.
2. Tocá el botón **Compartir** y después **Agregar a pantalla de inicio**.
3. Abrí la app desde el ícono y entrá con Google.

## Archivos

- `index.html`: la pantalla y los estilos.
- `app.js`: la lógica (hábitos, rachas, gráficos, login, guardado).
- `firebase-config.js`: los datos de tu proyecto de Firebase.
- `firestore.rules`: las reglas de seguridad de la base.
- `sw.js` y `manifest.webmanifest`: lo que la hace instalable y que abra sin señal.
- `vercel.json`: hace que el login con Google funcione bien en el iPhone.

## 5. Recordatorios (notificaciones)

Necesitan 3 cosas, una sola vez:

1. **Reglas nuevas en Firestore:** pegá de nuevo el contenido de `firestore.rules` en Firestore > Reglas y publicá (ahora incluye notas del día y dispositivos).
2. **Variables en Vercel** (Settings > Environment Variables, para Production): `FIREBASE_SERVICE_ACCOUNT` (el contenido del .json de Firebase > Configuración del proyecto > Cuentas de servicio > Generar nueva clave privada), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `CRON_SECRET`. Después, Deployments > Redeploy.
3. **cron-job.org** (gratis): un cronjob cada 5 minutos a `https://habitos-cami.vercel.app/api/remind?key=CRON_SECRET`.

En el iPhone las notificaciones solo funcionan con la app agregada a la pantalla de inicio (iOS 16.4 o más nuevo).
