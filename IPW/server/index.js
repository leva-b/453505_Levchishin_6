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
try {
  await seed(store, env);
} catch (error) {
  await store.close();
  throw error;
}

const app = express();
let api;
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'");
  if (req.path.startsWith('/api/')) return api(req, res);
  next();
});

app.get('/healthz', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!production) res.set('X-IPW-Service', 'tract');
  try {
    const ready = await store.read(db => db.get('settings', 'seed-v1'));
    if (ready) return res.json({ status: 'ok' });
  } catch {
    // Report an unavailable database without disclosing connection details.
  }
  res.status(503).json({ status: 'unavailable' });
});
app.use(express.static('dist'));

const host = production ? '0.0.0.0' : '127.0.0.1';
const autoPort = !production && !process.env.APP_URL && !process.env.RENDER_EXTERNAL_URL;

async function alreadyRunning(address) {
  try {
    const response = await fetch(address + '/healthz', {
      redirect: 'error',
      signal: AbortSignal.timeout(1200)
    });
    await response.body?.cancel();
    return response.ok && response.headers.get('X-IPW-Service') === 'tract';
  } catch {
    return false;
  }
}

function listen(port) {
  const address = autoPort ? 'http://127.0.0.1:' + port : env.APP_URL;
  api = createApi(store, { ...env, APP_URL: address });
  const server = app.listen(port, host, async error => {
    if (error) {
      if (autoPort && error.code === 'EADDRINUSE') {
        if (await alreadyRunning(address)) {
          console.log('Тракт уже запущен · ' + address);
          await store.close();
          return;
        }
        if (port < Math.min(env.PORT + 20, 65535)) {
          console.log('Порт ' + port + ' занят. Проверяю следующий.');
          listen(port + 1);
          return;
        }
      }
      console.error('Ошибка запуска HTTP-сервера на порту ' + port, error.code);
      process.exitCode = 1;
      await store.close();
      return;
    }
    console.log('Тракт · ' + address);
    const shutdown = () => server.close(() => store.close());
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
  });
}
listen(env.PORT);
