import {createHash, randomBytes, randomUUID} from 'node:crypto';
import {check, loginInfo} from './auth.js';

const lifetime = 24 * 60 * 60 * 1000;
const invalid = 'Код приглашения недействителен или срок его действия истёк. Запросите новый у диспетчера.';

export function invitationKey(value) {
  const code = typeof value === 'string' ? value.trim().toUpperCase().replace(/[-\s]/g, '') : '';
  check(code, 422, 'Введите код приглашения от диспетчера');
  check(/^(?:TRK|NEW)[A-F0-9]{20}$/.test(code), 422, invalid);
  return createHash('sha256').update(code).digest('hex');
}

// Only the admin view includes account and invitation status. Never return the digest.
export async function driverAccess(db, drivers) {
  const linked = new Map((await db.all('accounts')).filter(a => a.role === 'driver').map(a => [a.driverId, a]));
  const pending = new Map((await db.all('invitations')).filter(i => i.driverId).map(i => [i.driverId, i.expiresAt]));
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

async function saveCode(db, target) {
  const prefix = target.openId ? 'NEW-' : 'TRK-';
  const code = prefix + randomBytes(10).toString('hex').toUpperCase().match(/.{4}/g).join('-');
  const expiresAt = new Date(Date.now() + lifetime).toISOString();
  await db.put('invitations', {id:invitationKey(code), ...target, expiresAt});
  return {code, expiresAt, ...(target.openId && {openId:target.openId})};
}

// The management ID is independent of the secret code and never grants access.
export async function openInvitations(db) {
  const now = Date.now();
  return (await db.all('invitations'))
    .filter(i => i.openId && Date.parse(i.expiresAt) > now)
    .map(({openId, expiresAt}) => ({openId, expiresAt}))
    .sort((a,b) => b.expiresAt.localeCompare(a.expiresAt));
}

export async function manageOpenInvitation(db, openId, revoke = false) {
  if (openId) {
    const old = (await db.all('invitations')).find(i => i.openId === openId);
    check(old && Date.parse(old.expiresAt) > Date.now(), 404, 'Приглашение уже использовано, отозвано или истекло');
    await db.remove('invitations', old.id);
    if (revoke) return {revoked:true};
  } else {
    // Limit retention of expired, unused codes without a background task.
    for (const i of await db.all('invitations')) {
      if (i.openId && Date.parse(i.expiresAt) <= Date.now()) await db.remove('invitations', i.id);
    }
  }
  return saveCode(db, {openId:randomUUID()});
}

export async function issueInvitation(db, driverId) {
  check(await db.get('drivers', driverId), 404, 'Водитель не найден');
  check(!(await db.all('accounts')).some(a => a.driverId === driverId), 409, 'У водителя уже есть аккаунт');
  await revokeInvitation(db, driverId);
  return saveCode(db, {driverId});
}

// Always decide which profile to use from the stored invitation, never from client data.
export async function activateDriver(db, key, accountId, password = null, name) {
  const invite = await db.get('invitations', key);
  check(invite && Date.parse(invite.expiresAt) > Date.now(), 422, invalid);
  check(!(await db.get('accounts', accountId)), 409, 'Эта учётная запись уже существует. Войдите или выберите другой логин.');
  let driver;
  if (invite.openId && !invite.driverId) {
    const fullName = typeof name === 'string' ? name.trim().replace(/\s+/g,' ') : '';
    check(fullName.length >= 2 && fullName.length <= 100, 422, 'Введите имя и фамилию водителя (от 2 до 100 символов)');
    const now = new Date().toISOString();
    driver = {id:randomUUID(), name:fullName, birthday:null, qualification:'Водитель', createdAt:now, updatedAt:now};
    await db.put('drivers', driver);
  } else {
    check(invite.driverId, 422, invalid);
    driver = await db.get('drivers', invite.driverId);
    check(driver, 422, invalid);
    check(!(await db.all('accounts')).some(a => a.driverId === driver.id), 409, 'У водителя уже есть аккаунт');
  }
  const account = {id:accountId, name:driver.name, driverId:driver.id, role:'driver', password};
  await db.put('accounts', account);
  await db.remove('invitations', key);
  return account;
}
