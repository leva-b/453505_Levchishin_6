import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {exchange} from './transport.js';
import {connectStore} from '../server/storage.js';
import {createApi} from '../server/api.js';
import {seed} from '../server/seed.js';
import {tokenTools} from '../server/auth.js';
import {issueRecovery} from '../server/recovery.js';

const env = {SESSION_SECRET:'test-recovery-secret'};
let db, api, driver, admin;
async function request(path, cookie, body, method = body ? 'POST' : 'GET') {
  const res = await exchange(api,'/api/'+path,{
    method, headers:{cookie,'content-type':'application/json'},
    body:body ? JSON.stringify(body) : undefined
  });
  const cookies = [res.headers['set-cookie'] ?? []].flat();
  return {status:res.status, data:JSON.parse(res.text), cookie:cookies.map(v=>v.split(';')[0]).join('; ')};
}
const login = (login,password) => request('auth/login',null,{login,password});
const issue = () => request('recoveries/d0',admin,{});
const reset = (recoveryCode,password='new-driver-password') => request('auth/recover',null,{
  recoveryCode,password,login:'admin',role:'admin',driverId:'d1'
});

before(async()=>{
  db = await connectStore('',':memory:');
  await seed(db,env);
  api = createApi(db,env);
  admin = (await login('admin','Dispatch-Study-26')).cookie;
  driver = (await login('driver','Driver-Study-26')).cookie;
});
after(async()=>db.close());

test('Логин доступен владельцу и администратору. Поиск по логину закрыт для остальных',async()=>{
  assert.equal((await request('auth/me',driver)).data.user.login,'driver');
  assert.equal((await request('auth/me',admin)).data.user.login,'admin');
  const results = (await request('data/drivers?q=DRIVER',admin)).data;
  assert.equal(results.length,1);
  assert.equal(results[0].login,'driver');
  for(const cookie of [driver,undefined]){
    const row = (await request('data/drivers/d0',cookie)).data;
    assert.equal(row.login,undefined);
    assert.equal(row.recoveryExpiresAt,undefined);
    assert.equal((await request('data/drivers?q=driver',cookie)).data.length,0);
  }
});

test('Через сайт можно выдать код только локальному водителю, только от имени администратора', async()=>{
  for (const method of ['POST','DELETE']){
    assert.equal((await request('recoveries/d0',null,{},method)).status,401);
    assert.equal((await request('recoveries/d0',driver,{},method)).status,403);
  }
  assert.equal((await request('recoveries/admin',admin,{})).status,404);
  assert.equal((await request('recoveries/d2',admin,{})).status,404);
  await db.write(d=>d.put('accounts',{id:'google:test-sub',role:'driver',driverId:'d2',name:'Тест'}));
  const oauth = (await request('data/drivers/d2',admin)).data;
  assert.equal(oauth.provider,'google');
  assert.equal(oauth.login,null);
  assert.equal((await request('recoveries/d2',admin,{})).status,409);
});

test('Код восстановления не заменяет приглашение, отменяется при перевыпуске и истекает через 15 минут', async()=>{
  const start = Date.now();
  const first = (await issue()).data;
  assert.ok(Date.parse(first.expiresAt)-start>=900000 && Date.parse(first.expiresAt)<=Date.now()+900000);
  const account = await db.read(d=>d.get('accounts','local:driver'));
  const details = (await request('data/drivers/d0',admin)).data;
  assert.equal(details.recoveryExpiresAt,first.expiresAt);
  assert.equal(details.recoveryDigest,undefined);
  assert.equal(details.password,undefined);
  assert.ok(!JSON.stringify(account).includes(first.code));
  assert.equal((await request('auth/register',null,{login:'newdriver',password:'test-password',inviteCode:first.code})).status,422);
  const invite = (await request('invitations/d1',admin,{})).data;
  assert.equal((await reset(invite.code)).status,422);
  const second = (await issue()).data;
  assert.equal((await reset(first.code)).status,422);
  assert.equal((await request('recoveries/d0',admin,null,'DELETE')).status,200);
  assert.equal((await reset(second.code)).status,422);
  const expired = (await issue()).data;
  await db.write(async d => d.put('accounts',{...await d.get('accounts','local:driver'),recoveryExpiresAt:new Date(0).toISOString()}));
  assert.equal((await reset(expired.code)).status,422);
  assert.equal((await request('schedule',driver)).status,200);
});

test('Сброс однократный, сохраняет логин и рейсы, отзывает старые сеансы и не даёт прав администратора', async()=>{
  const legacy = tokenTools(env.SESSION_SECRET,false).create('sid','local:driver',60).split(';')[0];
  const before = (await request('schedule',legacy)).data;
  assert.equal(before.length,3);
  const {code} = (await issue()).data;
  assert.equal((await reset(code,'short')).status,422);
  assert.equal((await reset(code,'Driver-Study-26')).status,422);
  const pair = await Promise.all([reset(code.toLowerCase()),reset(code)]);
  assert.deepEqual(pair.map(r=>r.status).sort(),[200,422]);
  const success = pair.find(r=>r.status===200);
  assert.deepEqual(success.data,{login:'driver'});
  assert.equal(success.cookie,'');
  assert.equal((await reset(code,'another-password')).status,422);
  for(const old of [legacy,driver])assert.equal((await request('schedule',old)).status,401);
  assert.equal((await login('driver','Driver-Study-26')).status,401);
  const fresh = await login('DRIVER','new-driver-password');
  assert.equal(fresh.data.user.role,'driver');
  assert.deepEqual((await request('schedule',fresh.cookie)).data,before);
  assert.equal((await request('data/orders',admin)).status,200);
});

test('Код администратора создаётся владельцем базы, сбрасывает только пароль администратора',async()=>{
  const {code} = await db.write(async d=>issueRecovery(d,await d.get('accounts','local:admin')));
  assert.deepEqual((await reset(code,'new-admin-password')).data,{login:'admin'});
  assert.equal((await request('data/orders',admin)).status,401);
  assert.equal((await login('admin','new-admin-password')).data.user.role,'admin');
});
