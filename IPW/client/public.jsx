import {Photo} from './photos.jsx';
import {useZone} from './time.jsx';
import React,{useState} from 'react';
import {categories} from '../shared/domain.js';
import {Dates,Notice,SearchBox,Title,money,useData} from './ui.jsx';
const images=['city','road','truck'];
function picture(category){return '/photos/'+images[categories.indexOf(category)]+'.jpg';}
export function Catalog(){
  const [q,setQ]=useState(''),[category,setCategory]=useState(''),[sort,setSort]=useState('name'),[min,setMin]=useState(''),[max,setMax]=useState('');
  const query=new URLSearchParams({q,category,min,max,sort:sort==='name'?'name':'rate',dir:sort==='high'?'desc':'asc'});
  const {data,error}=useData('data/services?'+query);
  return <><section className="hero"><div><p className="kicker">Автомобильные перевозки · Беларусь</p><h1>Грузовые<br/>перевозки</h1><p>Подберите услугу для вашего груза и рассчитайте стоимость рейса.</p><a className="primary" href="#services" onClick={e=>{e.preventDefault();document.getElementById('services').scrollIntoView({behavior:'smooth'});}}>К услугам <span>↓</span></a></div><img src="/photos/truck.jpg" alt="Грузовой автомобиль на загородной трассе"/></section>
  <section id="services"><div className="section-heading"><h2>Каталог услуг</h2>{data&&<span>{data.length} позиций</span>}</div><div className="filters"><SearchBox value={q} onChange={setQ}/><label>Категория<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Все категории</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label><label>От, BYN/км<input type="number" min="0" step=".01" placeholder="0,00" value={min} onChange={e=>setMin(e.target.value)}/></label><label>До, BYN/км<input type="number" min="0" step=".01" placeholder="Любая цена" value={max} onChange={e=>setMax(e.target.value)}/></label><label>Сортировка<select value={sort} onChange={e=>setSort(e.target.value)}><option value="name">По названию</option><option value="low">Сначала дешевле</option><option value="high">Сначала дороже</option></select></label></div>
  {!data?<Notice error={error}/>:!data.length?<p>По этим условиям услуг нет. Измените поиск или диапазон цены.</p>:<div className="cards">{data.map(s=><a className="card" href={'#/service/'+s.id} key={s.id}><img loading="lazy" src={picture(s.category)} alt=""/><div><small>{s.category}</small><h3>{s.name}</h3><p>{s.description}</p><footer><strong>{money(s.rate)} <small>BYN/км</small></strong><span>Подробнее ↗</span></footer></div></a>)}</div>}</section></>;
}
export function Service({id}){
  const {data:s,error}=useData('data/services/'+encodeURIComponent(id)), rate=useData('external/rate'),[km,setKm]=useState('100');
  if(!s)return <Notice error={error}/>;
  const ok=Number.isInteger(+km)&&+km>=1&&+km<=20000, total=Math.round(s.rate*100)*(+km)/100;
  return <><a href="#/">← Каталог услуг</a><Title subtitle={s.category}>{s.name}</Title><div className="split"><article className="panel detail"><img src={picture(s.category)} alt="Автомобильные перевозки"/><p>{s.description}</p><Dates row={s}/></article><aside className="panel"><h2>Стоимость рейса</h2><p>Тариф за километр <b>{money(s.rate)} BYN</b></p><label>Расстояние, км<input type="number" min="1" max="20000" step="1" value={km} onChange={e=>setKm(e.target.value)}/></label><p className="amount">{ok?money(total)+' BYN':'Введите от 1 до 20 000 км'}</p>{ok&&rate.data&&<p>≈ {money(total/rate.data.bynPerUsd)} USD по курсу НБРБ за {rate.data.at}</p>}{rate.error&&<p className="muted">Курс НБРБ временно недоступен.</p>}</aside></div></>;
}
export function Directory({name}){
  const drivers=name==='drivers',[q,setQ]=useState(''),[dir,setDir]=useState('asc'),{data,error}=useData('data/'+name+'?'+new URLSearchParams({q,dir}));
  return <><Title subtitle={drivers?'Водители и их специализации':'Характеристики автомобилей для перевозки грузов'}>{drivers?'Водители':'Автопарк'}</Title><div className="filters compact"><SearchBox value={q} onChange={setQ} hint={drivers?'Имя или специализация':'Модель, кузов или номер'}/><label>Сортировка<select value={dir} onChange={e=>setDir(e.target.value)}><option value="asc">От А до Я</option><option value="desc">От Я до А</option></select></label></div>{!data?<Notice error={error}/>:<div className="list">{!data.length&&<p>Записей не найдено.</p>}{data.map(r=><article key={r.id} className={drivers?'driver-card':'fleet-card'}><Photo kind={name} row={r} large/><h3>{r.name}</h3><p>{drivers?r.qualification:r.vehicleType+' · '+r.body}</p><b>{drivers?(r.age==null?'Возраст не указан':'Возраст, лет: '+r.age):r.capacity+' т · '+r.plate}</b><Dates row={r}/></article>)}</div>}</>;
}
export function Road(){
  const timeZone=useZone();
  const w=useData('external/weather'),r=useData('external/rate');
  return <><Title>Перед рейсом</Title><div className="split"><article className="panel"><small>Минск</small><h2>Погода при отправлении</h2>{w.data?<><p className="amount">{w.data.temperature} °C</p><p>Ветер {w.data.wind} км/ч</p><p>{new Date(w.data.at).toLocaleString('ru-RU',{timeZone})}</p></>:<Notice error={w.error}/>}<a href="https://open-meteo.com/">Open-Meteo ↗</a></article><article className="panel"><small>Расчёты</small><h2>Курс доллара США</h2>{r.data?<><p className="amount">{money(r.data.bynPerUsd)} BYN</p><p>За 1 USD · {r.data.at}</p></>:<Notice error={r.error}/>}<a href="https://www.nbrb.by/statistics/rates/ratesdaily">Национальный банк Республики Беларусь ↗</a></article></div></>;
}
export function Credits(){
  const photos=[
    ['МАЗ 5440','Homoatrox','MAZ-5440_truck_in_Minsk_04.jpg','by-sa/3.0'],
    ['Mercedes-Benz Sprinter','Damian B Oh','Mercedes-Benz_Sprinter_906_FL_Silver_Unmarked_(1).jpg','by-sa/4.0'],
    ['Volvo FM','Windmemories','20220908_Volvo_FM_refrigerated_truck.jpg','by-sa/4.0'],
    ['Городской фургон','Globetrotter19','GLS_delivery_van,_Zsókavár_street,_2018_Újpalota.jpg','by-sa/3.0'],
    ['Грузовики на шоссе','Soulful sunshine','Freight_trucks_running_on_highway.jpg','by-sa/4.0'],
    ['Грузовик на дороге','Anton Novoselov','Truck_on_the_road.jpg','by/2.0']
  ];
  return <><Title subtitle="На сайте показаны копии меньшего разрешения. Оригиналы доступны по ссылкам под именами авторов.">Авторы фотографий</Title><div className="list">{photos.map(([label,author,file,license])=><article key={file}><h3>{label}</h3><p>Автор — {author}</p><a href={'https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(file)}>Wikimedia Commons</a><p><a href={'https://creativecommons.org/licenses/'+license+'/'}>CC {license.toUpperCase()}</a></p></article>)}</div></>;
}
