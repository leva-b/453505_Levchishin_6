import { randomBytes, scrypt, timingSafeEqual, createHmac } from 'node:crypto';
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

// The existing local:<login> key is the single source of truth for both old and new users.
export function loginInfo(account) {
  const [provider, login] = account.id.split(':');
  return {provider, login:provider === 'local' ? login : null};
}

export function sessionCookie(tokens, account) {
  const identity = {accountId:account.id, version:account.sessionVersion ?? 0};
  return tokens.create('sid', identity, 8 * 3600);
}

export async function sessionAccount(store, identity) {
  if (!identity) return null;
  // Cookies issued before versioning stay valid only until the first password reset.
  const {accountId, version} = typeof identity === 'string' ? {accountId:identity,version:0} : identity;
  if (!accountId) return null;
  const account = await store.read(db => db.get('accounts', accountId));
  return account && (account.sessionVersion ?? 0) === version ? account : null;
}
