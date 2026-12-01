import React,{useEffect,useState} from 'react';
import {models,normalize} from '../shared/domain.js';
import {api,Dates,Field,Notice,SearchBox,Stamp,Title,money,useData} from './ui.jsx';

export function Login({providers,onLogin}){
  const [signup,setSignup]=useState(false),[error,setError]=useState(location.hash.includes('error=oauth')?'Вход прерван. Попробуйте ещё раз.':''),[busy,setBusy]=useState(false);
  async function submit(e){
    e.preventDefault();const body=Object.fromEntries(new FormData(e.target));setBusy(true);setError('');
    try{const {user}=await api('auth/'+(signup?'register':'login'),'POST',body);onLogin(user);location.hash=user.role==='admin'?'/admin':'/cabinet';}catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <section className="login panel"><h1>{signup?'Регистрация водителя':'Вход в кабинет'}</h1><form onSubmit={submit}>{signup&&<label>Имя и фамилия<input required name="name" minLength="2" maxLength="100" autoComplete="name"/></label>}<label>Логин<input required name="login" autoComplete="username" pattern="[A-Za-z0-9._\-]{3,48}" title="От 3 до 48 латинских букв, цифр, точек, дефисов или подчёркиваний"/></label><label>Пароль<input required name="password" type="password" minLength="10" maxLength="128" autoComplete={signup?'new-password':'current-password'}/></label>{error&&<Notice error={error}/>}<button className="primary" disabled={busy}>{signup?'Создать аккаунт':'Войти'}</button></form><button className="link" onClick={()=>{setSignup(!signup);setError('');}}>{signup?'Уже есть аккаунт? Войти':'Зарегистрироваться как водитель'}</button><hr/>{['google','facebook'].map(p=><div key={p}>{providers[p]?<a className="secondary wide" href={'/api/auth/'+p}>Войти через {p==='google'?'Google':'Facebook'}</a>:<p className="muted">{p==='google'?'Google':'Facebook'} · вход пока не подключён</p>}</div>)}</section>;
}
function formValue(row,key,field){
  const v=row?.[key];if(!v)return v??'';
  if(field.type!=='datetime')return v;
  const d=new Date(v);return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
function Editor({name,row,refs,onSaved,cancel}){
  const {fields}=models[name];
  const [values,set]=useState(()=>Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,formValue(row,k,f)])));
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function submit(e){
    e.preventDefault();setError('');setBusy(true);
    try{const data={};for(const [k,f] of Object.entries(fields)){try{data[k]=normalize(f,values[k]);}catch(e){throw Error(f.label+' — '+e.message);}}
      await api('data/'+name+(row?'/'+row.id:''),row?'PUT':'POST',data);onSaved();
    }catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <form className="panel editor" onSubmit={submit}><h3>{row?'Редактирование':'Новая запись'}</h3><div className="field-grid">{Object.entries(fields).map(([key,f])=><Field key={key} field={f} value={values[key]} options={refs[f.collection]??[]} onChange={v=>set({...values,[key]:v})}/>)}</div>{error&&<Notice error={error}/>}<div className="actions"><button disabled={busy} className="primary">Сохранить</button><button type="button" onClick={cancel}>Отмена</button></div></form>;
}
function Records({name,knownRefs,version,bump}){
  const [editor,setEditor]=useState(undefined),[q,setQ]=useState(''),[dir,setDir]=useState('asc'),[error,setError]=useState(''),[pending,setPending]=useState(null),[refs,setRefs]=useState(knownRefs??{}),[refError,setRefError]=useState('');
  const {data,error:loadError}=useData('data/'+name+'?'+new URLSearchParams({q,dir}),version);
  useEffect(()=>{
    if(knownRefs){setRefs(knownRefs);return;}
    let active=true;setRefError('');
    const tables=[...new Set(Object.values(models[name].fields).filter(f=>f.type==='ref').map(f=>f.collection))];
    Promise.all(tables.map(async t=>[t,await api('data/'+t)])).then(results=>{if(active)setRefs(Object.fromEntries(results));}).catch(e=>{if(active)setRefError(e.message);});
    return()=>{active=false;};
  },[name,version,knownRefs]);
  async function del(id){
    try{await api('data/'+name+'/'+id,'DELETE');setPending(null);setError('');bump();}catch(e){setError(e.message);}
  }
  const done=()=>{setEditor(undefined);setError('');bump();};
  function show(k,f,r){
    if(f.type==='ref')return refs[f.collection]?.find(item=>item.id===r[k])?.name??'…';
    if(f.type==='datetime')return new Date(r[k]).toLocaleString('ru-RU');
    return r[k]??'—';
  }
  return <section><div className="section-heading"><h2>{models[name].label}</h2><button className="primary" onClick={()=>{setError('');setEditor(null);}}>Добавить запись</button></div>
  {editor!==undefined&&<Editor key={editor?.id??'new'} name={name} row={editor} refs={refs} onSaved={done} cancel={()=>setEditor(undefined)}/>}
  <div className="filters compact"><SearchBox value={q} onChange={setQ} hint="Найти запись"/><label>Порядок<select value={dir} onChange={e=>setDir(e.target.value)}><option value="asc">От А до Я</option><option value="desc">От Я до А</option></select></label></div>
  {(error||refError)&&<Notice error={error||refError}/>}
  {!data?<Notice error={loadError}/>:!data.length?<p>Нет записей.</p>:<div className="records">{data.map(r=><article className="panel" key={r.id}><h3>{r.name}</h3><dl>{Object.entries(models[name].fields).filter(([k])=>k!=='name').map(([k,f])=><div key={k}><dt>{f.label}</dt><dd>{show(k,f,r)}</dd></div>)}{name==='orders'&&<div><dt>Стоимость</dt><dd>{money(r.total)} BYN</dd></div>}{name==='drivers'&&<div><dt>Возраст, лет</dt><dd>{r.age??'—'}</dd></div>}</dl><Dates row={r}/><div className="actions">{pending===r.id?<><span>Удалить запись?</span><button onClick={()=>del(r.id)}>Да, удалить</button><button onClick={()=>setPending(null)}>Отмена</button></>:<><button onClick={()=>{setEditor(r);window.scrollTo({top:0,behavior:'smooth'});}}>Изменить</button><button onClick={()=>{setPending(r.id);setError('');}}>Удалить</button></>}</div></article>)}</div>}</section>;
}
export function Admin(){
  const [name,set]=useState('orders'),[version,setVersion]=useState(0);
  return <><Title subtitle="Заказы и справочники транспортной компании">Диспетчерская</Title><div className="tabs">{Object.entries(models).map(([k,m])=><button key={k} aria-pressed={name===k} onClick={()=>set(k)}>{m.label}</button>)}</div><Records key={name} name={name} version={version} bump={()=>setVersion(v=>v+1)}/></>;
}
export function Cabinet({user}){
  const [version,setVersion]=useState(0),{data,error}=useData('schedule',version);
  const refs=React.useMemo(()=>({orders:data??[]}),[data]);
  return <><Title subtitle={user.name}>Расписание рейсов</Title>{!data?<Notice error={error}/>:!data.length?<p>Назначенные рейсы появятся здесь после распределения диспетчером.</p>:<div className="records">{data.map(o=><article className="panel" key={o.id}><small>{o.name} · {o.status}</small><h3>{o.origin} → {o.destination}</h3><Stamp label="Отправление" value={o.departure}/><dl><div><dt>Заказчик</dt><dd>{o.clients.organization} · {o.clients.name} · {o.clients.phone}</dd></div><div><dt>Груз</dt><dd>{o.cargo.name} · {o.cargo.kind}</dd></div><div><dt>Машина</dt><dd>{o.vehicles.name} · {o.vehicles.plate}</dd></div><div><dt>Перевозка</dt><dd>{o.services.name} · {o.distance} км · {money(o.total)} BYN</dd></div></dl><Dates row={o}/></article>)}</div>}<Records name="notes" knownRefs={refs} version={version} bump={()=>setVersion(v=>v+1)}/></>;
}
