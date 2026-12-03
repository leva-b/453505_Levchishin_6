import React, {useContext, useEffect, useState} from 'react';
import {TZDate} from '@date-fns/tz';
import lookup from '@photostructure/tz-lookup';

const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const Zone = React.createContext(null);
export const useZone = () => useContext(Zone).zone;

export function TimeProvider({children}) {
  const [device, setDevice] = useState(deviceZone);
  const [place, setPlace] = useState(null);
  useEffect(() => {
    const refresh = () => setDevice(deviceZone());
    window.addEventListener('focus', refresh);
    const timer = setInterval(refresh, 30000);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);
  return <Zone.Provider value={{zone:place || device, place, setPlace}}>{children}</Zone.Provider>;
}

export function asInput(value, zone) {
  return new TZDate(+new Date(value), zone).toISOString().slice(0,16);
}

export function asInstant(value, zone) {
  if (!value) return '';
  const [year, month, day, hour, minute] = value.split(/[-T:]/).map(Number);
  const time = new TZDate(year, month - 1, day, hour, minute, zone);
  if (!Number.isFinite(+time) || asInput(+time,zone) !== value) throw Error('Такого времени нет в выбранном часовом поясе');
  return new Date(+time).toISOString();
}

export function Stamp({value,label='Дата'}) {
  const timeZone = useZone();
  const date = new Date(value);
  return <div className="stamp"><strong>{label}</strong> <time dateTime={date.toISOString()}>
    {date.toLocaleString('ru-RU',{timeZone})} · {date.toLocaleString('ru-RU',{timeZone:'UTC'})} UTC
  </time></div>;
}

export function Clock() {
  const {zone, place, setPlace} = useContext(Zone);
  const [now,setNow] = useState(Date.now);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()),1000);
    return () => clearInterval(timer);
  },[]);
  function locate() {
    setMessage('');
    if (place) return setPlace(null);
    const failed = () => {
      setBusy(false);
      setMessage('Геопозиция недоступна. Используется пояс устройства.');
    };
    if (!navigator.geolocation) return failed();
    setBusy(true);
    navigator.geolocation.getCurrentPosition(({coords}) => {
      try {
        const name = lookup(coords.latitude, coords.longitude);
        new Intl.DateTimeFormat('ru', {timeZone:name});
        setPlace(name);
        setBusy(false);
      } catch { failed(); }
    }, failed, {timeout:10000,maximumAge:60000});
  }
  return <div className="clock">
    <span>{zone} · {place ? 'по геопозиции' : 'по устройству'}</span>
    <Stamp label="Сейчас" value={now}/>
    <button className="link" disabled={busy} onClick={locate}>
      {busy ? 'Определяем пояс…' : place ? 'Вернуть пояс устройства' : 'Определить по геопозиции'}
    </button>
    {message && <div role="status">{message}</div>}
  </div>;
}
