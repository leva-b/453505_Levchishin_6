// Run from the project directory on the server that owns the database.
import {connectStore} from './storage.js';
import {serverConfig} from './config.js';
import {issueRecovery} from './recovery.js';

const store = await connectStore(serverConfig(process.env).MONGODB_URI);
try {
  const result = await store.write(async db => {
    const admin = await db.get('accounts', 'local:admin');
    if (admin?.role !== 'admin') throw Error('Администратор в этой базе не найден');
    return issueRecovery(db, admin);
  });
  console.log('Код восстановления администратора (15 минут) — ' + result.code);
  console.log('Откройте «Войти» → «Забыли логин или пароль?». Никому не передавайте этот код.');
} finally {
  await store.close();
}
