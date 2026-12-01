export const categories = ['Городская доставка','Междугородние рейсы','Специальные грузы'];
export const statuses = ['Запланирован','В пути','Выполнен'];
const text = (label, max = 100) => ({label, type:'text', max});
const number = (label, min, max, step = 1) => ({label, type:'number', min, max, step});
const select = (label, options) => ({label, type:'select', options});
const ref = (label, collection) => ({label, type:'ref', collection});
export const models = {
  services: {label:'Услуги', fields:{name:text('Название'), category:select('Категория',categories), description:text('Описание',600), rate:number('Тариф, BYN/км',0.01,1000,0.01)}},
  drivers: {label:'Водители', fields:{name:text('Имя водителя'), birthday:{label:'Дата рождения',type:'birthday',optional:true}, qualification:text('Специализация')}},
  vehicles: {label:'Автопарк', fields:{name:text('Модель'), plate:text('Регистрационный номер',16), vehicleType:select('Вид транспорта',['Грузовой фургон','Тягач','Грузовик']), body:select('Тип кузова',['Фургон','Тент','Рефрижератор','Платформа','Цистерна']), capacity:number('Грузоподъёмность, т',0.1,100,0.1)}},
  clients: {label:'Заказчики', fields:{name:text('Заказчик'), organization:text('Организация'), phone:{type:'tel',label:'Телефон',max:24}}},
  cargo: {label:'Грузы', fields:{name:text('Наименование'), kind:select('Вид груза',['Штучный','Сборный','Скоропортящийся','Негабаритный','Наливной','Сыпучий'])}},
  orders: {label:'Заказы', fields:{name:text('Номер заказа',30), driverId:ref('Водитель','drivers'), vehicleId:ref('Автомобиль','vehicles'), clientId:ref('Заказчик','clients'), cargoId:ref('Груз','cargo'), serviceId:ref('Услуга','services'), origin:text('Откуда'), destination:text('Куда'), departure:{label:'Начало рейса',type:'datetime'}, distance:number('Расстояние, км',1,20000), status:select('Статус',statuses)}},
  notes: {label:'Путевой журнал', fields:{orderId:ref('Заказ','orders'), name:text('Запись',400)}}
};
export function age(birthday, now = new Date()) {
  if (!birthday) return null;
  const [year,month,day] = birthday.split('-').map(Number);
  const recent = now.getUTCMonth()+1 < month || (now.getUTCMonth()+1 === month && now.getUTCDate() < day);
  return now.getUTCFullYear()-year-Number(recent);
}
export function normalize(field, input) {
  if (input == null || input === '') {
    if(field.optional) return null;
    throw Error('Обязательное поле');
  }
  if(field.type === 'number'){
    const n = Number(input);
    if(!['number','string'].includes(typeof input) || !Number.isFinite(n) || n < field.min || n > field.max || Math.abs(n/field.step - Math.round(n/field.step)) > 1e-7) throw Error('Проверьте диапазон и точность');
    return n;
  }
  if(typeof input !== 'string') throw Error('Введите текст');
  const v = input.trim();
  if(!v || v.length > (field.max ?? 100)) throw Error('Проверьте длину значения');
  if(field.type === 'select' && !field.options.includes(v)) throw Error('Выберите значение из списка');
  if(field.type === 'tel' && !/^\+?[\d ()-]{6,24}$/.test(v)) throw Error('Проверьте номер телефона');
  if(field.type === 'birthday'){
    const date = new Date(v);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(v) || !Number.isFinite(+date) || date.toISOString().slice(0,10)!==v || age(v)<18 || age(v)>100) throw Error('Возраст водителя должен быть от 18 до 100 лет');
  }
  if(field.type === 'datetime'){
    const date = new Date(v);
    if(!Number.isFinite(+date)) throw Error('Проверьте дату отправления');
    return date.toISOString();
  }
  return v;
}
