export function serverConfig(env) {
  const production = env.NODE_ENV === 'production' || env.RENDER === 'true';
  const port = Number(env.PORT || 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw Error('PORT должен быть целым числом от 1 до 65535');
  }

  const address = env.APP_URL || env.RENDER_EXTERNAL_URL || 'http://127.0.0.1:' + port;
  const url = new URL(address);
  if (!['http:', 'https:'].includes(url.protocol) || url.pathname !== '/' ||
      url.username || url.password || url.search || url.hash) {
    throw Error('Укажите APP_URL без пути, параметров и данных пользователя');
  }
  if (production) {
    if (!env.MONGODB_URI?.trim()) throw Error('Для публикации требуется MONGODB_URI');
    if (url.protocol !== 'https:') throw Error('Для публикации нужен HTTPS-адрес сайта');
    if (!(env.SESSION_SECRET?.trim().length >= 32)) {
      throw Error('Задайте SESSION_SECRET длиной от 32 символов');
    }
    for (const key of ['ADMIN_PASSWORD', 'DRIVER_PASSWORD']) {
      const password = env[key];
      if (!password) continue;
      if (password.length < 10 || password.length > 128 ||
          ['Dispatch-Study-26', 'Driver-Study-26'].includes(password)) {
        throw Error(key + ' должен отличаться от учебных паролей и содержать 10–128 символов');
      }
    }
  }

  return {
    ...env,
    PORT: port,
    APP_URL: url.origin,
    NODE_ENV: production ? 'production' : env.NODE_ENV
  };
}
