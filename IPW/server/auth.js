import { randomBytes, scrypt, timingSafeEqual, createHmac, randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
const derive=promisify(scrypt);
export class Problem extends Error {
  constructor(status,message){super(message);this.status=status;}
}
export function check(condition,status,message){if(!condition)throw new Problem(status,message);}
export async function hash(password){
  const salt=randomBytes(16).toString('hex');
  return salt+'.'+(await derive(password,salt,64)).toString('hex');
}
export async function verify(password, encoded){
  if(typeof password!=='string'||password.length>128)return false;
  const [salt,value]=encoded.split('.');
  return timingSafeEqual(Buffer.from(value,'hex'),await derive(password,salt,64));
}
export function tokenTools(secret,secure){
  const sign=value=>createHmac('sha256',secret).update(value).digest('base64url');
  function cookie(name,value,seconds){
    return name+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+seconds+(secure?'; Secure':'');
  }
  return {
    create(name,id,seconds){
      const value=Buffer.from(JSON.stringify({id,exp:Date.now()+seconds*1000})).toString('base64url');
      return cookie(name,value+'.'+sign(name+':'+value),seconds);
    },
    read(req,name){
      const pair=(req.headers.cookie??'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='));
      if(!pair)return null;
      const [value,mac]=pair.slice(name.length+1).split('.');
      const expected=Buffer.from(sign(name+':'+value));
      if(!mac||Buffer.byteLength(mac)!==expected.length||!timingSafeEqual(expected,Buffer.from(mac)))return null;
      try{const data=JSON.parse(Buffer.from(value,'base64url'));return data.exp>Date.now()?data.id:null;}catch{return null;}
    },
    clear:name=>cookie(name,'',0)
  };
}
export async function createDriver(db,id,name,password=null){
  const driverId=randomUUID(), now=new Date().toISOString();
  await db.put('drivers',{id:driverId,name,birthday:null,qualification:'Водитель',createdAt:now,updatedAt:now});
  const account={id,name,driverId,role:'driver',password};
  await db.put('accounts',account);
  return account;
}
export function publicAccount(a){return a?{name:a.name,role:a.role,driverId:a.driverId??null}:null;}
