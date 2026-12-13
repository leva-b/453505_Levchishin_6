import test from 'node:test';
import assert from 'node:assert/strict';
import { serverConfig } from '../server/config.js';
import { createApi } from '../server/api.js';
import { exchange } from './transport.js';

const render = {
  RENDER: 'true',
  PORT: '10000',
  RENDER_EXTERNAL_URL: 'https://tract-example.onrender.com',
  MONGODB_URI: 'mongodb://localhost/tract',
  SESSION_SECRET: 'test'.repeat(10),
  GOOGLE_CLIENT_ID: 'test',
  GOOGLE_CLIENT_SECRET: 'test'
};

test('Оба локальных адреса разрешены только на порту сайта и для своего Host', async () => {
  const api = createApi(null, serverConfig({}));
  async function submit(host, origin) {
    const response = await exchange(api, '/api/auth/logout', {
      method: 'POST', headers: { host, origin }
    });
    return response.status;
  }
  for (const host of ['localhost:3001', '127.0.0.1:3001']) {
    assert.equal(await submit(host, 'http://' + host), 200);
    assert.equal(await submit(host, 'http://localhost:3000'), 403);
    assert.equal(await submit(host, 'https://other.example'), 403);
    assert.equal(await submit(host, 'null'), 403);
  }
  assert.equal(await submit('localhost:3001', 'http://127.0.0.1:3001'), 403);
  assert.equal(await submit('other.example:3001', 'http://other.example:3001'), 403);
});

test('Render использует свой адрес для входа и защищённых cookie', async () => {
  const config = serverConfig(render);
  assert.equal(config.NODE_ENV, 'production');
  assert.equal(config.PORT, 10000);
  const api = createApi(null, config);
  const start = await exchange(api, '/api/auth/google');
  const redirect = new URL(start.headers.location);
  assert.equal(redirect.searchParams.get('redirect_uri'),
    render.RENDER_EXTERNAL_URL + '/api/auth/google/callback');
  for (const cookie of start.headers['set-cookie']) assert.match(cookie, /; Secure/);
  const foreign = await exchange(api, '/api/auth/logout', {
    method: 'POST', headers: { origin: 'https://other.example' }
  });
  assert.equal(foreign.status, 403);
});

test('Для публикации требуются постоянная база, HTTPS и секрет сеансов', () => {
  assert.throws(() => serverConfig({ ...render, MONGODB_URI: '' }), /MONGODB_URI/);
  assert.throws(() => serverConfig({ ...render, SESSION_SECRET: '' }), /SESSION_SECRET/);
  assert.throws(() => serverConfig({ ...render, APP_URL: 'http://example.org' }), /HTTPS/);
  assert.throws(() => serverConfig({ ...render, ADMIN_PASSWORD: 'Dispatch-Study-26' }), /ADMIN_PASSWORD/);
});

test('Адрес локального сервера учитывает выбранный порт', () => {
  assert.equal(serverConfig({ PORT: '4040' }).APP_URL, 'http://127.0.0.1:4040');
  assert.equal(serverConfig({ ...render, APP_URL: 'https://example.org/' }).APP_URL,
    'https://example.org');
});
