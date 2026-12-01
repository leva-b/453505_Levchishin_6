import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {exchange} from './transport.js';
import {connectStore} from '../server/storage.js';
import {seed} from '../server/seed.js';
import {createApi} from '../server/api.js';
import {age} from '../shared/domain.js';
let db,handler,admin,driver;
const env={APP_URL:'http://localhost:3000',GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'fixture',FACEBOOK_CLIENT_ID:'test',FACEBOOK_CLIENT_SECRET:'fixture'};
const fakeFetch=async url=>{
  if(url.includes('open-meteo'))return Response.json({current:{temperature_2m:1.8,wind_speed_10m:5,time:'2026-12-11T12:00'}});
  if(url.includes('nbrb'))return Response.json({Cur_OfficialRate:3.1,Cur_Scale:1,Date:'2026-12-11'});
  if(url.includes('token'))return Response.json({access_token:'fixture'});
  return Response.json({sub:'google-test',id:'facebook-test',name:'Тестовый водитель'});
};
async function request(path,{method='GET',body,cookie}={}){
  const res=await exchange(handler,'/api/'+path,{method,headers:{cookie,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
  const data=res.text?JSON.parse(res.text):null;
  const cookies=[res.headers['set-cookie']??[]].flat();
  return {status:res.status,data,cookie:cookies.map(s=>s.split(';')[0]).join('; '),location:res.headers.location};
}
before(async()=>{
  db=await connectStore('',':memory:');await seed(db,env);await seed(db,env);
  handler=createApi(db,env,fakeFetch);
  admin=(await request('auth/login',{method:'POST',body:{login:'admin',password:'Dispatch-Study-26'}})).cookie;
  driver=(await request('auth/login',{method:'POST',body:{login:'driver',password:'Driver-Study-26'}})).cookie;
});
after(async()=>{await db.close();});
test('Каталог, категории, цены, поиск и сортировка',async()=>{
  assert.equal((await request('data/services')).data.length,12);
  const prices=(await request('data/services?min=2&max=4&sort=rate&dir=desc')).data.map(s=>s.rate);
  assert.ok(prices.length>1);assert.deepEqual(prices,prices.filter(n=>n>=2&&n<=4).sort((a,b)=>b-a));
  assert.equal((await request('data/services?q='+encodeURIComponent('холодовая'))).data.length,1);
  assert.ok((await request('data/services?category='+encodeURIComponent('Специальные грузы'))).data.every(s=>s.category==='Специальные грузы'));
});
test('Права гостя и водителя, расписание и приватные данные',async()=>{
  assert.equal((await request('data/clients')).status,401);
  assert.equal((await request('data/orders',{cookie:driver})).status,403);
  assert.equal((await request('data/drivers/d0')).data.birthday,undefined);
  assert.equal((await request('data/services/s1',{method:'DELETE',cookie:driver})).status,403);
  const orders=(await request('schedule',{cookie:driver})).data;
  assert.equal(orders.length,3);assert.ok(orders.every(o=>o.driverId==='d0'&&o.clients.phone&&o.cargo.kind));
  assert.equal((await request('data/services/s1',{method:'DELETE',cookie:admin})).status,409);
});
test('Тарифные снимки, расчёт стоимости, проверка ссылок',async()=>{
  const existing=(await request('data/orders/o0',{cookie:admin})).data;
  const make=body=>request('data/orders',{method:'POST',body,cookie:admin});
  assert.equal((await make({...existing,name:'Тест',driverId:'absent'})).status,422);
  const order=await make({...existing,name:'Тест',distance:125});
  assert.equal(order.status,201);assert.equal(order.data.total,300);
  const service=(await request('data/services/s1')).data;
  assert.equal((await request('data/services/s1',{method:'PUT',cookie:admin,body:{...service,rate:9}})).status,200);
  const edited=await request('data/orders/'+order.data.id,{method:'PUT',cookie:admin,body:{...order.data,distance:250}});
  assert.equal(edited.data.total,600);
  await request('data/services/s1',{method:'PUT',cookie:admin,body:service});
  assert.equal((await request('data/orders/'+order.data.id,{method:'DELETE',cookie:admin})).status,200);
});
test('Путевой журнал водителя поддерживает CRUD и проверяет назначение',async()=>{
  const make=orderId=>request('data/notes',{method:'POST',body:{orderId,name:'Погрузка завершена'},cookie:driver});
  assert.equal((await make('o1')).status,403);
  const {data:note}=await make('o0');assert.ok(note.id);
  const path='data/notes/'+note.id;assert.equal((await request(path,{cookie:driver})).data.orderId,'o0');
  assert.equal((await request(path,{method:'PUT',cookie:driver,body:{orderId:'o0',name:'Доставлено'}})).data.name,'Доставлено');
  assert.equal((await request(path,{method:'DELETE',cookie:driver})).status,200);
  assert.equal((await request(path,{cookie:driver})).status,404);
});
test('Валидация, регистрация и выход',async()=>{
  assert.equal(age('1990-12-12',new Date('2026-12-11')),35);
  const signup={method:'POST',body:{login:'new.driver',name:'Новый водитель',password:'test-password',role:'admin'}};
  const u=await request('auth/register',signup);assert.equal(u.data.user.role,'driver');assert.deepEqual((await request('schedule',{cookie:u.cookie})).data,[]);
  assert.equal((await request('auth/register',signup)).status,409);
  assert.equal((await request('data/services',{method:'POST',cookie:admin,body:{name:'А',rate:-2}})).status,422);
  assert.equal((await request('auth/logout',{method:'POST',cookie:u.cookie})).cookie,'sid=');
});
test('OAuth Google и Facebook с тестовыми ответами провайдеров',async()=>{
  for(const provider of ['google','facebook']){
    const start=await request('auth/'+provider),state=new URL(start.location).searchParams.get('state');
    assert.ok(state); const cb='auth/'+provider+'/callback?code=test&state=';
    assert.match((await request(cb+'bad',{cookie:start.cookie})).location,/error/);
    const ok=await request(cb+state,{cookie:start.cookie});assert.equal(ok.location,'/#/cabinet');
    assert.equal((await request('auth/me',{cookie:ok.cookie})).data.user.role,'driver');
  }
});
test('Адаптеры внешних API с контрольными ответами',async()=>{
  assert.equal((await request('external/weather')).data.temperature,1.8);
  assert.equal((await request('external/rate')).data.bynPerUsd,3.1);
});
