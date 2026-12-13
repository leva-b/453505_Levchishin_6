import React,{useEffect,useState} from 'react';
import './main.css';
import {createRoot} from 'react-dom/client';
import {Catalog,Credits,Directory,Road,Service} from './public.jsx';
import {Login} from './access.jsx';
import {Admin,Cabinet} from './work.jsx';
import {Photo, Profile} from './photos.jsx';
import {TimeProvider, Clock} from './time.jsx';
import {api,Notice} from './ui.jsx';
function App(){
  const [route,setRoute]=useState(location.hash.slice(1).split('?')[0]||'/'),[session,setSession]=useState(null),[error,setError]=useState('');
  useEffect(()=>{const change=()=>{setRoute(location.hash.slice(1).split('?')[0]||'/');window.scrollTo(0,0);};window.addEventListener('hashchange',change);api('auth/me').then(setSession).catch(e=>setError(e.message));return()=>window.removeEventListener('hashchange',change);},[]);
  const user=session?.user,setUser=user=>setSession(s=>({...s,user}));
  async function logout(){try{await api('auth/logout','POST');setUser(null);location.hash='/';}catch(e){setError(e.message);}}
  const links=[['/','Каталог'],['/vehicles','Автопарк'],['/drivers','Водители'],['/road','Перед рейсом']];
  const login=<Login providers={session?.providers??{}} onLogin={setUser}/>;
  let page;
  if(route==='/')page=<Catalog/>;
  else if(route.startsWith('/service/'))page=<Service id={route.slice(9)}/>;
  else if(['/vehicles','/drivers'].includes(route))page=<Directory key={route} name={route.slice(1)}/>;
  else if(route==='/road')page=<Road/>;
  else if(route==='/credits')page=<Credits/>;
  else if(!session)page=<Notice error={error}/>;
  else if(route==='/login')page=login;
  else if(route==='/profile')page=user?<Profile user={user} onSave={setUser}/>:login;
  else if(route==='/cabinet')page=user?<Cabinet user={user}/>:login;
  else if(route==='/admin')page=user?.role==='admin'?<Admin/>:<p>Доступ предоставляется диспетчеру.</p>;
  else page=<p>Страница не найдена. <a href="#/">Открыть каталог</a></p>;
  return <><header className="mast"><div className="shell"><a className="brand" href="#/" aria-label="Тракт — каталог"><i aria-hidden="true">↗</i>Тракт</a><nav aria-label="Основное меню">{links.map(([href,title])=><a aria-current={route===href?'page':undefined} href={'#'+href} key={href}>{title}</a>)}</nav><div className="account">{user?<><a className="profile-link" href="#/profile" aria-label="Мой профиль" title="Мой профиль"><Photo kind={user.driverId?'drivers':'accounts'} row={user}/>Профиль</a><a href={user.role==='admin'?'#/admin':'#/cabinet'}>{user.role==='admin'?'Диспетчерская':'Мои рейсы'}</a><button onClick={logout}>Выйти</button></>:<a href="#/login">Войти ↗</a>}</div></div></header><main className="shell">{error&&<Notice error={error}/>} {page}</main><footer className="bottom"><div className="shell"><b>Тракт · Грузоперевозки</b><Clock/><a href="#/credits">Фотографии</a></div></footer></>;
}
createRoot(document.getElementById('root')).render(<TimeProvider><App/></TimeProvider>);
