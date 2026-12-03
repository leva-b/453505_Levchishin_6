import React,{useEffect,useState} from 'react';
export const money=n=>new Intl.NumberFormat('ru-BY',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n);
export async function api(path,method='GET',body,signal){
  const res=await fetch('/api/'+path,{method,signal,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
  const data=await res.json(); if(!res.ok)throw Error(data.error||'Ошибка запроса'); return data;
}
export function useData(path, version = 0) {
  const resource = path.split('?')[0];
  const previous = React.useRef(path);
  const [state, setState] = useState({resource, data: null, error: ''});

  useEffect(() => {
    const request = new AbortController();
    const filterChanged = path.includes('?') && previous.current !== path;
    previous.current = path;

    async function load() {
      try {
        const data = await api(path, 'GET', undefined, request.signal);
        if (!request.signal.aborted) setState({resource, data, error: ''});
      } catch (error) {
        if (!request.signal.aborted) setState({resource, data: null, error: error.message});
      }
    }

    const timer = setTimeout(load, filterChanged ? 250 : 0);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [path, resource, version]);

  // Keep the previous results while filtering, but never show another resource's data.
  return state.resource === resource ? state : {data: null, error: ''};
}
export function Notice({error}){return <p role={error?'alert':'status'} className={error?'error':'muted'}>{error||'Загрузка…'}</p>;}
export const Title=({children,subtitle=''})=><header className="title"><h1>{children}</h1>{subtitle&&<p>{subtitle}</p>}</header>;
export function Stamp({value,label='Дата'}){
  const date=new Date(value);
  return <div className="stamp"><strong>{label}</strong> <time dateTime={date.toISOString()}>{date.toLocaleString('ru-RU')} · {date.toLocaleString('ru-RU',{timeZone:'UTC'})} UTC</time></div>;
}
export function Clock(){
  const [now,set]=useState(()=>new Date());
  useEffect(()=>{const timer=setInterval(()=>set(new Date()),30000);return()=>clearInterval(timer);},[]);
  return <div><span>{Intl.DateTimeFormat().resolvedOptions().timeZone}</span><Stamp label="Сейчас" value={now}/></div>;
}
export function Dates({row}){return <details className="dates"><summary>Даты записи</summary><Stamp value={row.createdAt} label="Создано"/><Stamp value={row.updatedAt} label="Изменено"/></details>;}
export class SearchBox extends React.Component {
  state={focus:false};
  render(){const {value,onChange,label='Поиск',hint='Название или описание'}=this.props;
    return <label className={'search '+(this.state.focus?'focused':'')}><span>{label}</span><input type="search" value={value} placeholder={hint} onChange={e=>onChange(e.target.value)} onFocus={()=>this.setState({focus:true})} onBlur={()=>this.setState({focus:false})}/></label>;
  }
}
export function Field({field,value,onChange,options=[]}){
  const {label,type,optional,min,max,step}=field;
  const props={value:value??'',onChange:e=>onChange(e.target.value),required:!optional};
  return <label>{label}{type==='select'||type==='ref'?<select {...props}><option value="">Выберите…</option>{(type==='ref'?options.map(r=>[r.id,r.name]):field.options.map(v=>[v,v])).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>:type==='text'&&max>200?<textarea {...props} maxLength={max}/>:<input {...props} type={({birthday:'date',datetime:'datetime-local',number:'number',tel:'tel'})[type]||'text'} min={min} max={type==='number'?max:undefined} step={step} maxLength={type==='number'?undefined:max}/>}</label>;
}
