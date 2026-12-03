import { randomUUID,randomBytes } from 'node:crypto';
import { age,models,normalize } from '../shared/domain.js';
import { check,createDriver,hash,tokenTools,verify } from './auth.js';
import {attachPhoto,photoTables,preparePhoto,profile,servePhoto,setProfilePhoto,uploadLimit} from './photos.js';
import { oauth,oauthConfig } from './oauth.js';
import { roadData } from './external.js';
const publicSets=['services','vehicles','drivers'];
const fail404=()=>check(false,404,'Запись не найдена');
async function input(req,limit=24000){
  check(req.headers['content-type']?.split(';')[0]==='application/json',415,'Ожидается JSON');
  let size=0; const chunks=[];
  for await(const part of req){ size+=part.length;check(size<=limit,413,'Слишком большой запрос');chunks.push(part); }
  let body;try{body=JSON.parse(Buffer.concat(chunks).toString());}catch{check(false,400,'Некорректный JSON');}
  check(body && typeof body==='object' && !Array.isArray(body),400,'Ожидается объект');
  return body;
}
function json(res,value,status=200){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));}
function validate(name,body){
  const row={};
  for(const [key,f] of Object.entries(models[name].fields)){
    try{row[key]=normalize(f,body[key]);}catch(e){check(false,422,f.label+' — '+e.message);}
  }
  return row;
}
async function schedule(db,user){
  const orders=(await db.all('orders')).filter(o=>user.role==='admin'||o.driverId===user.driverId);
  const expanded=[];
  for(const o of orders){
    const detail={...o};
    for(const [key,f] of Object.entries(models.orders.fields))if(f.type==='ref')detail[f.collection]=await db.get(f.collection,o[key]);
    expanded.push(detail);
  }
  return expanded.sort((a,b)=>a.departure.localeCompare(b.departure));
}
async function save(db,user,name,id,body,photo){
  const old=id?await db.get(name,id):null;
  if(id && !old)fail404();
  if(name==='notes' && old && old.driverId!==user.driverId && user.role!=='admin')fail404();
  const data=validate(name,body);
  for(const [key,f] of Object.entries(models[name].fields)){
    if(f.type==='ref'){
      const related=await db.get(f.collection,data[key]);
      check(related,422,f.label+' отсутствует');
      if(name==='notes'){
        check(user.role==='admin'||related.driverId===user.driverId,403,'Заказ назначен другому водителю');
        data.driverId=related.driverId;
      }
      if(name==='orders' && key==='serviceId')data.rate=old?.serviceId===data.serviceId?old.rate:related.rate;
    }
  }
  if(name==='orders'){
    check(!(await db.all('orders')).some(o=>o.id!==id && o.name===data.name),409,'Номер заказа уже используется');
    if(old && old.driverId!==data.driverId)check(!(await db.all('notes')).some(n=>n.orderId===id),409,'Заказ с путевыми записями нельзя переназначить');
    data.total=Math.round(data.distance*Math.round(data.rate*100))/100;
  }
  const now=new Date().toISOString();
  const row={...data,id:id||randomUUID(),createdAt:old?.createdAt||now,updatedAt:now};
  if(photoTables.includes(name))await attachPhoto(db,name,row,old,photo);
  await db.put(name,row);return row;
}
async function remove(db,user,name,id){
  const old=await db.get(name,id);
  if(!old || (name==='notes' && user.role!=='admin' && old.driverId!==user.driverId))fail404();
  for(const [table,model] of Object.entries(models)){
    const refs=Object.entries(model.fields).filter(([,f])=>f.collection===name);
    if(refs.length)check(!(await db.all(table)).some(r=>refs.some(([k])=>r[k]===id)),409,'Запись используется в разделе «'+model.label+'»');
  }
  if(name==='drivers')check(!(await db.all('accounts')).some(a=>a.driverId===id),409,'Водитель связан с учётной записью');
  if(old.photoId)await db.remove('photos',old.photoId);
  await db.remove(name,id);return {deleted:true};
}
export function createApi(store,env,fetcher=fetch){
  const base=new URL(env.APP_URL||'http://localhost:3001').origin,prod=env.NODE_ENV==='production';
  check(!prod || (base.startsWith('https://') && env.SESSION_SECRET?.length>=32),500,'Задайте HTTPS APP_URL и SESSION_SECRET от 32 символов');
  const localOrigins = new Set();
  const site = new URL(base);
  if (!prod && site.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(site.hostname)) {
    for (const hostname of ['localhost', '127.0.0.1']) {
      site.hostname = hostname;
      localOrigins.add(site.origin);
    }
  }
  const tokens=tokenTools(env.SESSION_SECRET||randomBytes(32),base.startsWith('https://'));
  const config=oauthConfig(env),external=roadData(fetcher), attempts=new Map();
  return async(req,res)=>{
    try{
      const url=new URL(req.url,base), path=url.pathname.slice(5).split('/'), [section,name,id,extra]=path, method=req.method;
      check(!extra && path.length<=3 && url.pathname.startsWith('/api/'),404,'Адрес не найден');
      if (method !== 'GET' && req.headers.origin) {
        const { origin, host } = req.headers;
        const allowed = localOrigins.size && host
          ? localOrigins.has(origin) && origin === 'http://' + host
          : origin === base;
        check(allowed, 403, 'Недопустимый источник запроса');
      }
      const uid=tokens.read(req,'sid');
      const user=uid?await store.read(db=>db.get('accounts',uid)):null;
      if(section==='photos' && method==='GET' && name && !id)return await servePhoto(store,user,name,res);
      if(section==='auth' && name==='photo' && method==='PUT' && !id){
        check(user,401,'Требуется вход');
        const {photo}=await input(req,uploadLimit);
        return json(res,{user:await setProfilePhoto(store,user,photo)});
      }
      if(section==='auth'){
        if(method==='GET' && name==='me')return json(res,{user:await profile(store,user),providers:Object.fromEntries(Object.entries(config).map(([k,p])=>[k,!!(p.id&&p.secret)]))});
        if(method==='GET' && Object.hasOwn(config,name) && (!id||id==='callback'))return await oauth({req,res,url,provider:name,callback:!!id,config,tokens,base,store,fetcher});
        if(method==='POST' && name==='logout'){res.setHeader('Set-Cookie',tokens.clear('sid'));return json(res,{user:null});}
        if(method==='POST' && ['login','register'].includes(name)){
          const body=await input(req), login=String(body.login??'').trim().toLowerCase();
          check(/^[a-z0-9._-]{3,48}$/.test(login),422,'Логин — от 3 до 48 латинских букв, цифр или знаков . _ -');
          check(typeof body.password==='string' && body.password.length>=10 && body.password.length<=128,422,'Пароль — от 10 до 128 символов');
          const attemptKey=req.socket.remoteAddress+':'+login,now=Date.now();
          for(const [k,v] of attempts)if(v.until<=now)attempts.delete(k);
          const limit=attempts.get(attemptKey)||{count:0,until:now+600000};
          check(limit.count<10,429,'Слишком много попыток. Попробуйте позже');
          limit.count++;attempts.set(attemptKey,limit);
          const aid='local:'+login;let a;
          if(name==='login'){
            a=await store.read(db=>db.get('accounts',aid));
            check(a?.password && await verify(body.password,a.password),401,'Неверный логин или пароль');
          }else{
            const fullname=typeof body.name==='string'?body.name.trim():'';
            check(fullname.length>=2&&fullname.length<=100,422,'Введите имя водителя');
            const password=await hash(body.password);
            a=await store.write(async db=>{check(!await db.get('accounts',aid),409,'Логин занят');return createDriver(db,aid,fullname,password);});
          }
          attempts.delete(attemptKey);res.setHeader('Set-Cookie',tokens.create('sid',aid,8*3600));return json(res,{user:await profile(store,a)});
        }
      }
      if(section==='external' && method==='GET')return json(res,await external(name));
      if(section==='schedule' && method==='GET'){check(user,401,'Требуется вход');return json(res,await store.read(db=>schedule(db,user)));}
      check(section==='data' && Object.hasOwn(models,name),404,'Адрес не найден');
      if(!publicSets.includes(name)||method!=='GET'){
        check(user,401,'Требуется вход');check(user.role==='admin'||name==='notes',403,'Недостаточно прав');
      }
      if(method==='GET'){
        let rows=await store.read(db=>db.all(name));
        if(name==='notes' && user.role!=='admin')rows=rows.filter(row=>row.driverId===user.driverId);
        if(name==='drivers')rows=rows.map(({birthday,...row})=>({...row,age:age(birthday),...(user?.role==='admin'?{birthday}:{})}));
        if(id)return json(res,rows.find(r=>r.id===id)||fail404());
        const q=(url.searchParams.get('q')||'').trim().toLocaleLowerCase('ru');
        if(q)rows=rows.filter(row=>Object.keys(models[name].fields).some(key=>String(row[key]??'').toLocaleLowerCase('ru').includes(q)));
        for(const [param,op] of [['category',(r,v)=>r.category===v],['min',(r,v)=>r.rate>=Number(v)],['max',(r,v)=>r.rate<=Number(v)]]){
          const value=url.searchParams.get(param);if(value)rows=rows.filter(r=>op(r,value));
        }
        const sort=url.searchParams.get('sort')||'name',dir=url.searchParams.get('dir')==='desc'?-1:1;
        check(Object.hasOwn(models[name].fields,sort)||sort==='createdAt',422,'Неизвестный порядок сортировки');
        rows.sort((a,b)=>dir*String(a[sort]??'').localeCompare(String(b[sort]??''),'ru',{numeric:true}));
        if(sort==='rate')rows.sort((a,b)=>dir*(a.rate-b.rate));
        return json(res,rows);
      }
      if((method==='POST'&&!id)||(method==='PUT'&&id)){
        const pictures=photoTables.includes(name);
        const body=await input(req,pictures?uploadLimit:24000);
        const photo=pictures?await preparePhoto(body.photo,name):undefined;
        return json(res,await store.write(db=>save(db,user,name,id,body,photo)),id?200:201);
      }
      if(method==='DELETE' && id)return json(res,await store.write(db=>remove(db,user,name,id)));
      check(false,405,'Метод недоступен');
    }catch(error){if(!error.status)console.error(error.name,error.message);json(res,{error:error.status?error.message:'Ошибка сервера'},error.status||500);}
  };
}
