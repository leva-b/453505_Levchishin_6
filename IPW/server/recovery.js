import {createHash, randomBytes} from 'node:crypto';
import {check, hash, loginInfo, verify} from './auth.js';

const invalidCode = 'Код восстановления недействителен или устарел. Запросите новый код.';
const digest = value => createHash('sha256').update(value).digest('hex');

export async function issueRecovery(db, account) {
  check(account?.password && loginInfo(account).login, 409, 'Для этого аккаунта нет локального пароля');
  const value = randomBytes(12).toString('hex').toUpperCase();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  // One slot per account. Reissuing a code invalidates the previous one.
  await db.put('accounts', {...account, recoveryDigest:digest(value), recoveryExpiresAt:expiresAt});
  return {code:'RST-' + value.match(/.{6}/g).join('-'), expiresAt};
}

function clearRecovery(account) {
  delete account.recoveryDigest;
  delete account.recoveryExpiresAt;
}

export async function driverRecovery(db, driverId, revoke) {
  const account = (await db.all('accounts')).find(a => a.role === 'driver' && a.driverId === driverId);
  check(account, 404, 'У водителя нет аккаунта');
  if (!revoke) return issueRecovery(db, account);
  clearRecovery(account);
  await db.put('accounts', account);
  return {revoked:true};
}

function usable(account, key) {
  return account?.password && account.recoveryDigest === key &&
    Date.parse(account.recoveryExpiresAt) > Date.now();
}

export async function recover(store, {recoveryCode, password}) {
  const code = typeof recoveryCode === 'string' ? recoveryCode.toUpperCase().replace(/[-\s]/g, '') : '';
  check(/^RST[A-F0-9]{24}$/.test(code), 422, invalidCode);
  const key = digest(code.slice(3));
  const owner = await store.read(db => db.recoveryOwner(key));
  check(usable(owner, key), 422, invalidCode);
  check(!await verify(password, owner.password), 422, 'Выберите пароль, отличный от прежнего');
  const next = await hash(password);
  // Recheck after the expensive password work. Revocation and competing resets win atomically.
  return store.write(async db => {
    const current = await db.get('accounts', owner.id);
    check(usable(current, key), 422, invalidCode);
    clearRecovery(current);
    current.password = next;
    current.sessionVersion = (current.sessionVersion ?? 0) + 1;
    await db.put('accounts', current);
    return {login:loginInfo(current).login};
  });
}
