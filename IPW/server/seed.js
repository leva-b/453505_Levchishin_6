import { hash, check } from './auth.js';
import { categories } from '../shared/domain.js';
export async function seed(store,env){
  const prod=env.NODE_ENV==='production';
  const adminPass=env.ADMIN_PASSWORD || (!prod && 'Dispatch-Study-26');
  const driverPass=env.DRIVER_PASSWORD || (!prod && 'Driver-Study-26');
  if(await store.read(db=>db.get('settings','seed-v1')))return;
  check(typeof adminPass==='string' && adminPass.length>=10,500,'Для первого запуска задайте ADMIN_PASSWORD длиной от 10 символов');
  if(driverPass)check(driverPass.length>=10,500,'DRIVER_PASSWORD должен содержать минимум 10 символов');
  const adminHash=await hash(adminPass),driverHash=driverPass?await hash(driverPass):null;
  await store.write(async db=>{
    if(await db.get('settings','seed-v1'))return;
    const now=new Date().toISOString();
    const put=(key,id,data)=>db.put(key,{id,createdAt:now,updatedAt:now,...data});
    const services=[
      ['Доставка по Минску',0,1.35,'Развоз товаров по магазинам и пунктам выдачи в пределах города.'],
      ['Междугородняя перевозка',1,2.4,'Выделенный автомобиль для прямого рейса между городами Беларуси.'],
      ['Холодовая доставка',2,3.8,'Рефрижератор поддерживает заданную температуру на всём маршруте.'],
      ['Сборные грузы',1,1.65,'Небольшие партии нескольких отправителей в одном рейсе.'],
      ['Доставка мебели',0,1.85,'Перевозка мебели в закрытом фургоне с креплениями.'],
      ['Негабаритная техника',2,5.2,'Открытая платформа для оборудования и крупной техники.'],
      ['Экспресс-рейс',1,3.1,'Срочная отправка выделенной машиной без промежуточного склада.'],
      ['Складской трансфер',0,1.5,'Перемещение паллет между складом и торговыми площадками.'],
      ['Перевозка стройматериалов',1,2.7,'Подача грузовика под партию упакованных стройматериалов.'],
      ['Наливные грузы',2,4.6,'Транспортировка пищевых жидкостей в автоцистерне.'],
      ['Доставка на маркетплейс',0,1.75,'Доставка коробов к согласованному окну приёмки.'],
      ['Продуктовый рейс',2,3.35,'Регулярная перевозка охлаждённых продуктов.']
    ];
    for(const [i,[name,c,rate,description]] of services.entries())await put('services','s'+i,{name,category:categories[c],rate,description});
    const people=['Андрей Соколов','Ирина Ковалёва','Никита Власов'];
    for(const [i,name] of people.entries())await put('drivers','d'+i,{name,birthday:['1986-05-17','1991-10-04','1989-02-22'][i],qualification:categories[i]});
    for(const [i,name] of ['МАЗ 5440','Mercedes-Benz Sprinter','Volvo FM'].entries())await put('vehicles','v'+i,{name,plate:['АВ 4321-7','МС 2843-7','ВК 7691-7'][i],vehicleType:['Тягач','Грузовой фургон','Грузовик'][i],body:['Тент','Фургон','Рефрижератор'][i],capacity:[20,1.5,12][i]});
    for(const [i,name] of ['Елена Лис','Сергей Белов','Ольга Рудь'].entries())await put('clients','c'+i,{name,organization:['МинскТорг','Северный склад','БелФерма'][i],phone:'+375 29 000 00 0'+i});
    for(const [i,name] of ['Короба с одеждой','Торговые стеллажи','Молочная продукция'].entries())await put('cargo','g'+i,{name,kind:['Сборный','Штучный','Скоропортящийся'][i]});
    for(let i=0;i<6;i++){
      const n=i%3, distance=[348,192,277][n],rate=services[n===0?1:n===1?3:2][2];
      const departure=new Date();departure.setUTCDate(departure.getUTCDate()+i-1);departure.setUTCHours(6+n,30,0,0);
      await put('orders','o'+i,{name:'ТР-'+(26101+i),driverId:i%2?'d1':'d0',vehicleId:'v'+n,clientId:'c'+n,cargoId:'g'+n,serviceId:['s1','s3','s2'][n],origin:'Минск',destination:['Брест','Могилёв','Витебск'][n],departure:departure.toISOString(),distance,rate,total:Math.round(distance*rate*100)/100,status:i===0?'Выполнен':'Запланирован'});
    }
    await db.put('accounts',{id:'local:admin',name:'Диспетчер',role:'admin',password:adminHash});
    if(driverHash)await db.put('accounts',{id:'local:driver',name:people[0],driverId:'d0',role:'driver',password:driverHash});
    await db.put('settings',{id:'seed-v1',value:1});
  });
}
