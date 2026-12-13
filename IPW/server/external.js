import { check } from './auth.js';
export function roadData(fetcher){
  const cache=new Map();
  async function load(kind){
    const weather=kind==='weather';
    const url=weather?'https://api.open-meteo.com/v1/forecast?latitude=53.90&longitude=27.56&current=temperature_2m,wind_speed_10m&timezone=GMT':'https://api.nbrb.by/exrates/rates/USD?parammode=2';
    const response=await fetcher(url,{signal:AbortSignal.timeout(9000)});
    check(response.ok,502,'Источник временно недоступен');
    const data=await response.json();
    if(weather){
      check(Number.isFinite(data.current?.temperature_2m)&&Number.isFinite(data.current?.wind_speed_10m),502,'Нет показаний');
      return {temperature:data.current.temperature_2m,wind:data.current.wind_speed_10m,at:data.current.time+'Z'};
    }
    check(data.Cur_OfficialRate>0 && data.Cur_Scale>0,502,'Нет курса');
    return {bynPerUsd:data.Cur_OfficialRate/data.Cur_Scale,at:data.Date?.slice(0,10)};
  }
  return async kind=>{
    check(['weather','rate'].includes(kind),404,'Источник не найден');
    const entry=cache.get(kind);
    if(entry && entry.expires>Date.now())return entry.value;
    const value=load(kind).catch(()=>{throw Object.assign(Error('Источник временно недоступен'),{status:503});});
    cache.set(kind,{value,expires:Date.now()+600000});
    try{return await value;}catch(error){cache.delete(kind);throw error;}
  };
}
