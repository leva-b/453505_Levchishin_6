import { randomBytes } from 'node:crypto';
import { check, sessionCookie } from './auth.js';
export function oauthConfig(env){
  const version=env.FACEBOOK_GRAPH_VERSION||'v23.0';
  return {
    google:{id:env.GOOGLE_CLIENT_ID,secret:env.GOOGLE_CLIENT_SECRET,scope:'openid profile',auth:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',info:'https://openidconnect.googleapis.com/v1/userinfo'},
    facebook:{id:env.FACEBOOK_CLIENT_ID,secret:env.FACEBOOK_CLIENT_SECRET,scope:'public_profile',auth:'https://www.facebook.com/'+version+'/dialog/oauth',token:'https://graph.facebook.com/'+version+'/oauth/access_token',info:'https://graph.facebook.com/'+version+'/me?fields=id,name'}
  };
}
export async function oauth({req,res,url,provider,callback,config,tokens,base,store,fetcher}){
  const p=config[provider];
  check(p?.id && p.secret,503,'Провайдер входа ещё не подключён');
  const redirectUri=base+'/api/auth/'+provider+'/callback',cookie='oauth_'+provider;
  function redirect(location,cookies){
    res.writeHead(302,{Location:location,'Set-Cookie':cookies,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});res.end();
  }
  if(!callback){
    const state=randomBytes(24).toString('hex');
    const params=new URLSearchParams({response_type:'code',client_id:p.id,redirect_uri:redirectUri,scope:p.scope,state});
    return redirect(p.auth+'?'+params,[tokens.create(cookie,state,600),tokens.clear('pending_oauth')]);
  }
  const state=tokens.read(req,cookie);
  if(!state || state!==url.searchParams.get('state') || !url.searchParams.get('code'))return redirect('/#/login?error=oauth',tokens.clear(cookie));
  try{
    const response=await fetcher(p.token,{method:'POST',body:new URLSearchParams({grant_type:'authorization_code',code:url.searchParams.get('code'),redirect_uri:redirectUri,client_id:p.id,client_secret:p.secret}),signal:AbortSignal.timeout(9000)});
    const access=(await response.json()).access_token;
    check(response.ok && typeof access==='string',401,'Провайдер отклонил вход');
    const info=await fetcher(p.info,{headers:{Authorization:'Bearer '+access},signal:AbortSignal.timeout(9000)});
    const data=await info.json(),subject=provider==='google'?data.sub:data.id;
    check(info.ok && typeof subject==='string' && subject.length,401,'Профиль недоступен');
    const id=provider+':'+subject;
    const user=await store.read(db=>db.get('accounts',id));
    if(!user){
      // A verified provider identity alone does not grant access to the driver area.
      return redirect('/#/login?invite='+provider,[
        tokens.clear(cookie),tokens.create('pending_oauth',id,600)
      ]);
    }
    redirect('/#/cabinet',[tokens.clear(cookie),tokens.clear('pending_oauth'),sessionCookie(tokens,user)]);
  }catch{redirect('/#/login?error=oauth',tokens.clear(cookie));}
}
