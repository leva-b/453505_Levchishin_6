import {createHash, randomBytes} from 'node:crypto';
import {check, loginInfo} from './auth.js';

const lifetime = 24 * 60 * 60 * 1000;
const invalid = 'Код приглашения недействителен или срок его действия истёк. Запросите новый у диспетчера.';

export function invitationKey(value) {
  const code = typeof value === 'string' ? value.trim().toUpperCase().replace(/[-\s]/g, '') : '';
  check(code, 422, 'Введите код приглашения от диспетчера');
  check(/^TRK[A-F0-9]{20}$/.test(code), 422, invalid);
  return createHash('sha256').update(code).digest('hex');
}

// Only the admin view includes account and invitation status. Never return the digest.
export async function driverAccess(db, drivers) {
  const linked = new Map((await db.all('accounts')).filter(a => a.role === 'driver').map(a => [a.driverId, a]));
  const pending = new Map((await db.all('invitations')).map(i => [i.driverId, i.expiresAt]));
  return drivers.map(driver => {
    const account = linked.get(driver.id);
    return {
      ...driver, hasAccount:Boolean(account),
      ...(account && loginInfo(account)),
      recoveryExpiresAt:account?.recoveryExpiresAt ?? null,
      inviteExpiresAt:pending.get(driver.id) ?? null
    };
  });
}

export async function revokeInvitation(db, driverId) {
  const invitation = (await db.all('invitations')).find(i => i.driverId === driverId);
  if (invitation) await db.remove('invitations', invitation.id);
  return {revoked: Boolean(invitation)};
}

export async function issueInvitation(db, driverId) {
  check(await db.get('drivers', driverId), 404, 'Водитель не найден');
  check(!(await db.all('accounts')).some(a => a.driverId === driverId), 409, 'У водителя уже есть аккаунт');
  const code = 'TRK-' + randomBytes(10).toString('hex').toUpperCase().match(/.{4}/g).join('-');
  const expiresAt = new Date(Date.now() + lifetime).toISOString();
  await revokeInvitation(db, driverId);
  await db.put('invitations', {id:invitationKey(code), driverId, expiresAt});
  return {code, expiresAt};
}

// Both registration methods consume the invitation and link the existing driver
// under the same store.write transaction, including all uniqueness checks.
export async function activateDriver(db, key, accountId, password = null) {
  const invite = await db.get('invitations', key);
  check(invite && Date.parse(invite.expiresAt) > Date.now(), 422, invalid);
  const driver = await db.get('drivers', invite.driverId);
  check(driver, 422, invalid);
  check(!(await db.get('accounts', accountId)), 409, 'Эта учётная запись уже существует. Войдите или выберите другой логин.');
  check(!(await db.all('accounts')).some(a => a.driverId === driver.id), 409, 'У водителя уже есть аккаунт');
  const account = {id:accountId, name:driver.name, driverId:driver.id, role:'driver', password};
  await db.put('accounts', account);
  await db.remove('invitations', key);
  return account;
}
