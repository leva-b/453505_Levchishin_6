import React, {useEffect, useRef, useState} from 'react';
import {api, Notice} from './ui.jsx';
import {useZone} from './time.jsx';

const providersByName = {google:'Google', facebook:'Facebook'};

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
      <label>Новый пароль
        <input type="password" name="password" minLength={10} maxLength={128} required autoComplete="new-password"/>
      </label>
      <label>Повторите пароль
        <input type="password" name="confirm" minLength={10} maxLength={128} required autoComplete="new-password"/>
      </label>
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
          spellCheck={false} maxLength={48} placeholder="TRK-XXXX-XXXX-XXXX-XXXX-XXXX"/>
      </label>}
      {!social && <>
        <label>Логин<input required name="login" defaultValue={recovered} autoComplete="username" pattern="[A-Za-z0-9._\-]{3,48}"
          title="От 3 до 48 латинских букв, цифр, точек, дефисов или подчёркиваний"/></label>
        <label>Пароль<input required name="password" type="password" minLength="10" maxLength="128"
          autoComplete={registering ? 'new-password' : 'current-password'}/></label>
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

export function Invitation({row, refresh}) {
  const zone = useZone();
  const dialog = useRef(null);
  const field = useRef(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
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

  React.useLayoutEffect(() => {
    if (result && dialog.current) dialog.current.showModal();
  }, [result]);

  if (recovering && !row.login) return <LoginDetails account={row}/>;

  async function change(method) {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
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

  async function copy() {
    try {
      await navigator.clipboard.writeText(result.code);
      setMessage('Код скопирован');
    } catch {
      field.current.select();
      setMessage('Код выделен. Скопируйте его вручную.');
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
    {result && <dialog ref={dialog} className="record-dialog invite-dialog" aria-label={title}
      onClose={() => {setResult(null); setMessage('');}}>
        <h2>{title}</h2>
        {recovering && <p>Проверьте личность водителя. С этим кодом можно сменить пароль аккаунта <strong>{row.login}</strong> в течение 15 минут.</p>}
        <p>Передайте код лично водителю <strong>{row.name}</strong>. После закрытия окна код нельзя будет посмотреть повторно.</p>
        <label>{recovering ? 'Код восстановления' : 'Одноразовый код'}
          <input ref={field} readOnly value={result.code} onFocus={e => e.target.select()}/>
        </label>
        <p className="muted">Действует до {format(result.expiresAt)} · {zone}</p>
        <div className="actions">
          <button className="primary" onClick={copy}>Скопировать код</button>
          <button onClick={() => dialog.current.close()}>Закрыть</button>
        </div>
        {message && <p role="status">{message}</p>}
    </dialog>}
  </div>;
}
