import React, {useEffect, useRef, useState} from 'react';
import {api, Notice, useData} from './ui.jsx';
import {useZone} from './time.jsx';

const providersByName = {google:'Google', facebook:'Facebook'};

function PasswordField({label, name = 'password', autoComplete = 'new-password'}) {
  const id = React.useId();
  const input = useRef(null);
  const selection = useRef(null);
  const [visible, setVisible] = useState(false);
  const action = (visible ? 'Скрыть ' : 'Показать ') + (name === 'confirm' ? 'повтор пароля' : 'пароль');

  function toggle() {
    const {selectionStart, selectionEnd, selectionDirection} = input.current;
    selection.current = [selectionStart, selectionEnd, selectionDirection];
    setVisible(value => !value);
  }

  // Chromium resets the selection after a type change, just before the next frame.
  React.useLayoutEffect(() => {
    if (!selection.current) return;
    const frame = requestAnimationFrame(() => input.current.setSelectionRange(...selection.current));
    return () => cancelAnimationFrame(frame);
  }, [visible]);

  return <div className="password-field">
    <label htmlFor={id}>{label}</label>
    <div className="password-control">
      <input ref={input} id={id} name={name} type={visible ? 'text' : 'password'} required
        minLength={10} maxLength={128} autoComplete={autoComplete}
        autoCapitalize="none" autoCorrect="off" spellCheck={false}/>
      <button type="button" aria-controls={id} aria-label={action} title={action}
        onMouseDown={event => event.preventDefault()} onClick={toggle}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {visible ? <path d="M3 3l18 18M10.6 5.2 12 5c6.3 0 10 7 10 7a21 21 0 0 1-3.1 3.9M6.5 6.5C3.6 8.6 2 12 2 12s3.7 7 10 7c2 0 3.8-.7 5.5-1.6M10 10a3 3 0 0 0 4 4"/> : <>
            <path d="M2 12s3.7-7 10-7 10 7 10 7-3.7 7-10 7S2 12 2 12Z"/>
            <circle cx="12" cy="12" r="3"/>
          </>}
        </svg>
      </button>
    </div>
  </div>;
}

function RecoverAccess({onBack, onSuccess}) {
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const {recoveryCode,password,confirm} = Object.fromEntries(new FormData(event.currentTarget));
    if (password !== confirm) return setError('Пароли не совпадают');
    setError('');
    setBusy(true);
    try {
      const result = await api('auth/recover','POST',{recoveryCode,password});
      onSuccess(result.login);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return <section className="login panel">
    <h1>Восстановление доступа</h1>
    <p>Если забыли только логин, уточните его у диспетчера. Для смены пароля запросите у него одноразовый код на 15 минут.</p>
    <form onSubmit={submit}>
      <label>Код восстановления
        <input required name="recoveryCode" autoComplete="one-time-code" autoCapitalize="characters"
          spellCheck={false} maxLength={48} placeholder="RST-XXXXXX-XXXXXX-XXXXXX-XXXXXX"/>
      </label>
      <PasswordField label="Новый пароль"/>
      <PasswordField label="Повторите пароль" name="confirm"/>
      <small>Минимум 10 символов. После смены пароля все предыдущие сеансы завершатся.</small>
      {error && <Notice error={error}/>}
      <button className="primary" disabled={busy}>Сменить пароль</button>
    </form>
    <button className="link" disabled={busy} onClick={onBack}>Вернуться ко входу</button>
    <p className="muted">Если входили через Google или Facebook, восстановите доступ у своего провайдера.</p>
  </section>;
}

export function LoginDetails({account}) {
  return <div className="login-details">
    {account.login ? <>Логин <strong>{account.login}</strong></> :
      <>Вход через <strong>{providersByName[account.provider]}</strong></>}
  </div>;
}

export function Login({providers, onLogin}) {
  const params = new URLSearchParams(location.hash.split('?')[1]);
  const pending = params.get('invite');
  const [mode, setMode] = useState(Object.hasOwn(providersByName, pending) ? 'activate' : 'login');
  const [error, setError] = useState(params.has('error') ? 'Вход прерван. Попробуйте ещё раз.' : '');
  const [busy, setBusy] = useState(false);
  const [needsName,setNeedsName] = useState(false);
  const [recovered, setRecovered] = useState('');
  if (mode === 'recover') return <RecoverAccess onBack={() => setMode('login')}
    onSuccess={login => {setRecovered(login); setMode('login');}}/>;
  const registering = mode !== 'login';
  const social = mode === 'activate';

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const body = Object.fromEntries(new FormData(event.currentTarget));
    if (social) body.provider = pending;
    setBusy(true);
    setError('');
    try {
      const {user} = await api('auth/' + mode, 'POST', body);
      onLogin(user);
      location.hash = user.role === 'admin' ? '/admin' : '/cabinet';
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function switchMode() {
    setError('');
    setRecovered('');
    setNeedsName(false);
    setMode(registering ? 'login' : 'register');
    if (params.size) history.replaceState(null, '', '#/login');
  }

  return <section className="login panel">
    <h1>{social ? 'Завершите регистрацию' : registering ? 'Регистрация водителя' : 'Вход в кабинет'}</h1>
    {registering && <p className="muted">{social && 'Вход через ' + providersByName[pending] + '. '}
      Введите одноразовый код от диспетчера. Он действует 24 часа с момента выдачи.</p>}
    {recovered && <p className="reset-success" role="status">Пароль изменён. Ваш логин — <strong>{recovered}</strong>. Введите новый пароль для входа.</p>}
    <form key={mode} onSubmit={submit}>
      {registering && <label>Код приглашения
        <input required name="inviteCode" autoComplete="one-time-code" autoCapitalize="characters"
          spellCheck={false} maxLength={48} placeholder="Код от диспетчера"
          onChange={event => setNeedsName(event.target.value.replace(/[-\s]/g, '').toUpperCase().startsWith('NEW'))}/>
      </label>}
      {registering && needsName && <label>Имя и фамилия
        <input required name="name" minLength={2} maxLength={100} autoComplete="name"/>
        <small>Имя будет видно в открытом справочнике водителей.</small>
      </label>}
      {!social && <>
        <label>Логин<input required name="login" defaultValue={recovered} autoComplete="username" pattern="[A-Za-z0-9._\-]{3,48}"
          title="От 3 до 48 латинских букв, цифр, точек, дефисов или подчёркиваний"/></label>
        <PasswordField label="Пароль" autoComplete={registering ? 'new-password' : 'current-password'}/>
        {registering && <small>Пароль должен содержать не менее 10 символов.</small>}
      </>}
      {error && <Notice error={error}/>}
      <button className="primary" disabled={busy}>{registering ? 'Создать аккаунт' : 'Войти'}</button>
    </form>
    {!registering && <button className="link recover-link" disabled={busy}
      onClick={() => {setError(''); setRecovered(''); setMode('recover');}}>Забыли логин или пароль?</button>}
    <button className="link" disabled={busy} onClick={switchMode}>
      {registering ? 'Вернуться ко входу' : 'Зарегистрироваться по приглашению'}
    </button>
    {!social && <>
      <hr/>
      {registering && <small>Если выберете вход через сервис, введите код после возврата на сайт.</small>}
      {Object.entries(providersByName).map(([key,label]) => <div key={key}>
        {providers[key] ? <a className="secondary wide" href={'/api/auth/'+key}>Войти через {label}</a>
          : <p className="muted">{label} · вход пока не подключён</p>}
      </div>)}
    </>}
  </section>;
}

function reference(id) {
  return '№ ' + id.slice(0,8).toUpperCase();
}

function CodeDialog({result, title, recovering, onClose, children}) {
  const dialog = useRef(null);
  const field = useRef(null);
  const [message,setMessage] = useState('');
  const timeZone = useZone();
  React.useLayoutEffect(() => {
    dialog.current.showModal();
  }, []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(result.code);
      setMessage('Код скопирован');
    } catch {
      field.current?.select();
      setMessage('Код выделен. Скопируйте его вручную.');
    }
  }
  return <dialog ref={dialog} className="record-dialog invite-dialog" aria-label={title} onClose={onClose}>
    <h2>{title}</h2>
    {children}
    <p>После закрытия окна код нельзя будет посмотреть повторно.</p>
    <label>{recovering ? 'Код восстановления' : 'Одноразовый код'}
      <input ref={field} readOnly value={result.code} onFocus={e => e.target.select()}/>
    </label>
    <p className="muted">Действует до {new Date(result.expiresAt).toLocaleString('ru-RU',{timeZone})} · {timeZone}</p>
    <div className="actions">
      <button className="primary" onClick={copy}>Скопировать код</button>
      <button onClick={() => dialog.current.close()}>Закрыть</button>
    </div>
    {message && <p role="status">{message}</p>}
  </dialog>;
}

function DriverChoice({onClose, onManual, onInvite, busy, error, retry}) {
  const dialog = useRef(null);
  React.useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog ref={dialog} className="record-dialog driver-choice" aria-labelledby="driver-choice-title"
    onCancel={event => {
      event.preventDefault();
      if (!busy) onClose();
    }}>
    <header>
      <h2 id="driver-choice-title">Добавить водителя</h2>
      <button aria-label="Закрыть" disabled={busy} onClick={onClose}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </header>
    <button className="driver-option" onClick={onInvite} disabled={busy || !!retry}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>
      </svg>
      <span><strong>{busy ? 'Создаём код…' : 'Выдать код приглашения'}</strong>
        <small>Водитель сам заполнит данные при регистрации. Код действует 24 часа.</small>
      </span>
    </button>
    {error && <div className="invite-failure" role="alert">
      {error}
      {retry && <button className="link" onClick={retry}>Повторить запрос</button>}
    </div>}
    <button className="driver-option" disabled={busy} onClick={onManual}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="9" cy="8" r="4"/><path d="M2 20v-1a6 6 0 0 1 6-5h2a6 6 0 0 1 6 5v1M19 8v6m-3-3h6"/>
      </svg>
      <span><strong>Заполнить карточку вручную</strong>
        <small>Вы внесёте данные и сможете сразу назначить рейс. Код можно выдать позже.</small>
      </span>
    </button>
  </dialog>;
}

export function DriverActions({version,refresh,onManual}) {
  const [choosing,setChoosing] = useState(false);
  const timeZone = useZone();
  const {data,error} = useData('invitations',version);
  const [result,setResult] = useState(null);
  const [busy,setBusy] = useState(false);
  const [failure,setFailure] = useState('');
  const [now,setNow] = useState(Date.now);
  const active = (data || []).filter(i => Date.parse(i.expiresAt) > now);
  const expiresAt = active.at(-1)?.expiresAt;
  useEffect(() => {
    if (!expiresAt) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, Date.parse(expiresAt)-Date.now())+10);
    return () => clearTimeout(timer);
  },[expiresAt]);
  async function change(method,id) {
    if (busy) return;
    setBusy(true);
    setFailure('');
    try {
      const issued = await api(id ? 'invitations/open/'+id : 'invitations',method);
      if (method === 'POST') {
        setChoosing(false);
        setResult(issued);
      }
    } catch(e) {
      setFailure(e.message);
    } finally {
      setBusy(false);
      refresh();
    }
  }
  const unavailable = error === 'Адрес не найден'
    ? 'Сервер не поддерживает приглашения без карточки. Перезапустите сервер и обновите страницу.'
    : error && 'Не удалось загрузить приглашения. Проверьте соединение с сервером.';
  return <>
    <div className="section-heading driver-heading">
      <h2>Водители</h2>
      <button className="primary" aria-haspopup="dialog" disabled={busy} onClick={() => {
        setFailure('');
        setChoosing(true);
      }}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v14M3 10h14"/></svg>
        Добавить водителя
      </button>
    </div>
    {choosing && <DriverChoice onClose={() => {setChoosing(false); setFailure('');}}
      onManual={() => {setChoosing(false); setFailure(''); onManual();}}
      onInvite={() => change('POST')} busy={busy} error={unavailable || failure}
      retry={unavailable ? refresh : null}/>}
    {active.length > 0 && <details className="open-invites">
      <summary>Активные приглашения без карточки ({active.length})</summary>
      <small>Здесь видны только номера приглашений. Перевыпуск сразу отменяет старый код.</small>
      {active.map(i => <div className="issue-row" key={i.openId}>
        <span><b>{reference(i.openId)}</b> · до {new Date(i.expiresAt).toLocaleString('ru-RU',{timeZone})}</span>
        <div className="actions">
          <button disabled={busy} onClick={() => change('POST',i.openId)}>Перевыпустить код</button>
          <button disabled={busy} onClick={() => change('DELETE',i.openId)}>Отозвать код</button>
        </div>
      </div>)}
    </details>}
    {!choosing && failure && <Notice error={failure}/>}
    {!choosing && error && <div className="invite-failure" role="alert">
      {unavailable} <button className="link" onClick={refresh}>Повторить запрос</button>
    </div>}
    {result && <CodeDialog result={result} title="Приглашение нового водителя" onClose={() => setResult(null)}>
      <p>Приглашение <strong>{reference(result.openId)}</strong>. Передайте код лично одному водителю.
        После регистрации появится новая карточка.</p>
    </CodeDialog>}
  </>;
}

export function Invitation({row, refresh}) {
  const zone = useZone();
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const recovering = row.hasAccount;
  const title = recovering ? 'Восстановление доступа' : 'Приглашение водителя';
  const expiresAt = result?.expiresAt ?? (recovering ? row.recoveryExpiresAt : row.inviteExpiresAt);
  const [now, setNow] = useState(Date.now);
  const active = Date.parse(expiresAt) > now;
  const format = value => new Date(value).toLocaleString('ru-RU', {timeZone:zone});

  useEffect(() => {
    if (!expiresAt) return;
    const remaining = Date.parse(expiresAt) - Date.now();
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, remaining) + 10);
    return () => clearTimeout(timer);
  }, [expiresAt]);


  if (recovering && !row.login) return <LoginDetails account={row}/>;

  async function change(method) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const data = await api((recovering ? 'recoveries/' : 'invitations/') + row.id, method);
      if (method === 'POST') {
        setResult(data);
      }
      refresh();
    } catch (e) {
      setError(e.message);
      refresh();
    } finally {
      setBusy(false);
    }
  }

  return <div className="invitation">
    {recovering && <><p className="invite-status">Аккаунт подключён</p><LoginDetails account={row}/></>}
    {active ? <p className="invite-status">Код действует до {format(expiresAt)}</p> :
      !recovering && <p className="invite-status">{expiresAt ? 'Срок приглашения истёк' : 'Нет аккаунта'}</p>}
    <div className="actions">
      <button className="primary" disabled={busy} onClick={() => change('POST')}>
        {active ? 'Перевыпустить код' : recovering ? 'Выдать код восстановления' : 'Создать приглашение'}
      </button>
      {active && <button disabled={busy} onClick={() => change('DELETE')}>Отозвать код</button>}
    </div>
    {active && <small>Перевыпуск сразу отменяет прежний код.</small>}
    {error && <Notice error={error}/>}
    {result && <CodeDialog result={result} title={title} recovering={recovering} onClose={() => setResult(null)}>
      {recovering && <p>Проверьте личность водителя. С этим кодом можно сменить пароль аккаунта <strong>{row.login}</strong> в течение 15 минут.</p>}
      <p>Передайте код лично водителю <strong>{row.name}</strong>.</p>
    </CodeDialog>}
  </div>;
}
