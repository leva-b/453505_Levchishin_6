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
function RecordDialog({ name, action, refs, onSaved, onCancel }) {
  const dialog = React.useRef(null);
  const { row, mode } = action;
  const { fields } = models[name];
  const removing = mode === 'delete';
  const [values, setValues] = useState(() => Object.fromEntries(
    Object.entries(fields).map(([key, field]) => [key, formValue(row, key, field)])
  ));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  React.useLayoutEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      trigger?.focus({ preventScroll: true });
    };
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const path = 'data/' + name + (row ? '/' + row.id : '');
      if (removing) {
        await api(path, 'DELETE');
      } else {
        const data = {};
        for (const [key, field] of Object.entries(fields)) {
          try {
            data[key] = normalize(field, values[key]);
          } catch (validationError) {
            throw Error(field.label + ' — ' + validationError.message);
          }
        }
        await api(path, row ? 'PUT' : 'POST', data);
      }
      onSaved();
    } catch (error) {
      setError(error.message);
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="record-dialog" aria-labelledby="record-title"
      onCancel={event => {
        event.preventDefault();
        if (!busy) onCancel();
      }}>
      <form onSubmit={submit}>
        <h2 id="record-title">{removing ? 'Удалить запись?' : row ? 'Редактирование' : 'Новая запись'}</h2>
        {removing ? <p>{row.name}</p> : (
          <div className="field-grid">
            {Object.entries(fields).map(([key, field]) => (
              <Field key={key} field={field} value={values[key]} options={refs[field.collection]}
                onChange={value => setValues(current => ({...current, [key]: value}))}/>
            ))}
          </div>
        )}
        {error && <Notice error={error}/>}
        <div className="actions">
          <button type="button" disabled={busy} onClick={onCancel}>Отмена</button>
          <button type="submit" className={removing ? 'danger' : 'primary'} disabled={busy}>
            {removing ? 'Да, удалить' : 'Сохранить'}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function Records({name, knownRefs, version, bump}) {
  const [action, setAction] = useState(null);
  const [q, setQ] = useState('');
  const [dir, setDir] = useState('asc');
  const [loadedRefs, setRefs] = useState({});
  const [refError, setRefError] = useState('');
  const refs = knownRefs ?? loadedRefs;
  const {data, error} = useData('data/' + name + '?' + new URLSearchParams({q, dir}), version);
  const {fields, label} = models[name];

  useEffect(() => {
    if (knownRefs) return;
    const tables = Object.values(fields).filter(f => f.type === 'ref').map(f => f.collection);
    if (!tables.length) return;
    const request = new AbortController();
    setRefError('');
    Promise.all(tables.map(async table => [
      table, await api('data/' + table, 'GET', undefined, request.signal)
    ])).then(results => {
      if (!request.signal.aborted) setRefs(Object.fromEntries(results));
    }).catch(error => {
      if (!request.signal.aborted) setRefError(error.message);
    });
    return () => request.abort();
  }, [fields, version, knownRefs]);

  function show(key, field, row) {
    if (field.type === 'ref') return refs[field.collection]?.find(item => item.id === row[key])?.name ?? '…';
    if (field.type === 'datetime') return new Date(row[key]).toLocaleString('ru-RU');
    return row[key] ?? '—';
  }

  return (
    <section className="record-section">
      <div className="section-heading">
        <h2>{label}</h2>
        <button className="primary" onClick={() => setAction({mode: 'create'})}>Добавить запись</button>
      </div>
      {action && <RecordDialog name={name} action={action} refs={refs}
        onCancel={() => setAction(null)}
        onSaved={() => { setAction(null); bump(); }}/>}
      <div className="filters compact">
        <SearchBox value={q} onChange={setQ} hint="Найти запись"/>
        <label>Порядок
          <select value={dir} onChange={event => setDir(event.target.value)}>
            <option value="asc">От А до Я</option>
            <option value="desc">От Я до А</option>
          </select>
        </label>
      </div>
      {refError && <Notice error={refError}/>}
      {!data ? <Notice error={error}/> : !data.length ? <p>Нет записей.</p> : (
        <div className="records">
          {data.map(row => (
            <article className="panel" key={row.id}>
              <h3>{row.name}</h3>
              <dl>
                {Object.entries(fields).filter(([key]) => key !== 'name').map(([key, field]) => (
                  <div key={key}><dt>{field.label}</dt><dd>{show(key, field, row)}</dd></div>
                ))}
                {name === 'orders' && <div><dt>Стоимость</dt><dd>{money(row.total)} BYN</dd></div>}
                {name === 'drivers' && <div><dt>Возраст, лет</dt><dd>{row.age ?? '—'}</dd></div>}
              </dl>
              <Dates row={row}/>
              <div className="actions">
                <button onClick={() => setAction({mode: 'edit', row})}>Изменить</button>
                <button onClick={() => setAction({mode: 'delete', row})}>Удалить</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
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
