import express from 'express';
import { access } from 'node:fs/promises';
import { connectStore } from './storage.js';
import { createApi } from './api.js';
import { seed } from './seed.js';
import { serverConfig } from './config.js';

const env = serverConfig(process.env);
const production = env.NODE_ENV === 'production';
try {
  await Promise.all(['index.html', 'app.css', 'app.js'].map(file => access('dist/' + file)));
} catch {
  throw Error('Сначала соберите клиент командой npm run build');
}

const store = await connectStore(env.MONGODB_URI);
const api = createApi(store, env);
try {
  await seed(store, env);
} catch (error) {
  await store.close();
  throw error;
}

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'");
  if (req.path.startsWith('/api/')) return api(req, res);
  next();
});

app.get('/healthz', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const ready = await store.read(db => db.get('settings', 'seed-v1'));
    if (ready) return res.json({ status: 'ok' });
  } catch {
    // Report an unavailable database without disclosing connection details.
  }
  res.status(503).json({ status: 'unavailable' });
});
app.use(express.static('dist'));

const host = production ? '0.0.0.0' : 'localhost';
const server = app.listen(env.PORT, host, error => {
  if (error) {
    console.error('Ошибка запуска HTTP-сервера', error.code);
    process.exitCode = 1;
    void store.close();
    return;
  }
  console.log('Тракт · ' + env.APP_URL);
});

function shutdown() {
  server.close(async () => { await store.close(); });
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
