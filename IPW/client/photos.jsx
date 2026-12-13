import {LoginDetails} from './access.jsx';
import React, {useRef, useState} from 'react';
import {api, Notice, Title} from './ui.jsx';

const fleet = new Map([
  ['МАЗ 5440','maz'], ['Mercedes-Benz Sprinter','sprinter'], ['Volvo FM','volvo']
]);
export const withPhoto = kind => ['drivers','clients','vehicles'].includes(kind);

export function Photo({kind, row, preview, large=false}) {
  const vehicle = kind === 'vehicles';
  const fallback = vehicle && fleet.get(row?.name);
  const existing = row?.photoId && '/api/photos/' + row.photoId;
  const src = (preview === undefined ? existing : preview) || (fallback && '/photos/'+fallback+'.webp');
  const classes = 'photo' + (vehicle ? ' vehicle' : '') + (large ? ' large' : '');
  const letters = row?.name?.trim().split(/\s+/).slice(0,2).map(s => s[0]).join('').toUpperCase();
  if (src) return <img className={classes} src={src} alt={row?.name || 'Предпросмотр фото'}/>;
  return <span aria-hidden="true" className={classes}>{vehicle
    ? <svg viewBox="0 0 48 30" width="60%" height="52%" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 23V4h26v19M29 10h8l7 8v5H3"/><circle cx="12" cy="24" r="4" fill="white"/><circle cx="36" cy="24" r="4" fill="white"/></svg>
    : letters || '+'}</span>;
}

export function PhotoInput({kind, row, value, onChange, disabled}) {
  const [error,setError] = useState('');
  const [reading,setReading] = useState(false);
  const input = useRef(null);
  function choose(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg','image/webp','image/png'].includes(file.type) || file.size > 5*1024*1024) {
      setError('Выберите JPEG, PNG или WebP до 5 МБ.');
      return;
    }
    const reader = new FileReader();
    setError('');
    setReading(true);
    reader.onload = () => onChange(reader.result);
    reader.onerror = () => setError('Не удалось открыть файл');
    reader.onloadend = () => setReading(false);
    reader.readAsDataURL(file);
  }
  const hasPhoto = value === undefined ? row?.photoId : value;
  return <div className="photo-input">
    <Photo kind={kind} row={row} preview={value} large/>
    <div>
      <input hidden ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} aria-label="Фотография"/>
      <div className="photo-buttons">
        <button type="button" disabled={disabled || reading} onClick={() => input.current.click()}>
          {reading ? 'Загрузка…' : hasPhoto ? 'Заменить фото' : 'Добавить фото'}
        </button>
        {hasPhoto && <button className="link" type="button" disabled={disabled || reading}
          onClick={() => {setError(''); onChange(null);}}>Удалить фото</button>}
      </div>
      <small>JPEG, PNG или WebP до 5 МБ. {kind==='drivers' || kind==='vehicles' ? 'Фото видно всем посетителям.' :
        kind==='clients' ? 'Видно диспетчеру и водителям назначенных рейсов.' : 'Видно только вам.'}</small>
      {error && <Notice error={error}/>}
    </div>
  </div>;
}

export function Profile({user,onSave}) {
  const [photo, setPhoto] = useState();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [saved,setSaved] = useState(false);
  async function save() {
    setBusy(true);
    setError('');
    try {
      const result = await api('auth/photo','PUT',{photo});
      onSave(result.user);
      setPhoto(undefined);
      setSaved(true);
    } catch (e) {setError(e.message);}
    finally {setBusy(false);}
  }
  return <section className="profile panel">
    <Title subtitle={user.role === 'driver' ? 'Водитель' : 'Администратор'}>{user.name}</Title>
    <LoginDetails account={user}/>
    <PhotoInput kind={user.driverId ? 'drivers':'accounts'} row={user} value={photo} disabled={busy}
      onChange={value => {setSaved(false); setError(''); setPhoto(value);}}/>
    {error && <Notice error={error}/>}
    {saved && <p role="status">Изменения сохранены.</p>}
    <div className="actions">
      <button className="primary" disabled={busy || photo===undefined} onClick={save}>Сохранить</button>
      <a href={user.driverId ? '#/cabinet' : '#/admin'}>{user.driverId ? 'Мои рейсы' : 'Диспетчерская'}</a>
    </div>
  </section>;
}

export function PhotoChoice({field, options=[], value, onChange}) {
  const box = useRef(null);
  const selected = options.find(row => row.id === value);
  function item(row) {
    return <><Photo kind={field.collection} row={row}/><span>{row?.name || 'Выберите…'}
      {row && <small>{row.plate || row.organization || row.qualification}</small>}</span></>;
  }
  return <div className="choice">
    <strong>{field.label}</strong>
    <details name="assignment" ref={box}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open=false;
      }}>
      <summary aria-label={field.label}><span className="identity">{item(selected)}</span></summary>
      <div className="choices">
        {options.length===0 && <small>Нет доступных записей</small>}
        {options.map(row => <button key={row.id} type="button" className="identity" aria-pressed={value===row.id}
          onClick={() => {onChange(row.id); box.current.open=false; box.current.querySelector('summary').focus({preventScroll:true});}}>
          {item(row)}
        </button>)}
      </div>
    </details>
  </div>;
}
