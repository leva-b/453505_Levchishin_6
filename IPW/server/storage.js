import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { models } from '../shared/domain.js';

const collections = [...Object.keys(models), 'accounts', 'settings', 'photos', 'invitations'];
export async function connectStore(uri, file = 'data/tract.sqlite') {
  if (uri) return openMongo(uri);
  const { DatabaseSync } = await import('node:sqlite');
  if (file !== ':memory:') mkdirSync(dirname(file), {recursive:true});
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000');
  for (const name of collections) db.exec('CREATE TABLE IF NOT EXISTS '+name+' (id TEXT PRIMARY KEY, body TEXT NOT NULL CHECK(json_valid(body)))');
  const ops = {
    recoveryOwner: key => JSON.parse(db.prepare("SELECT body FROM accounts WHERE json_extract(body, '$.recoveryDigest')=?").get(key)?.body ?? 'null'),
    all: name => db.prepare('SELECT body FROM '+name).all().map(row=>JSON.parse(row.body)),
    get: (name,id) => JSON.parse(db.prepare('SELECT body FROM '+name+' WHERE id=?').get(id)?.body ?? 'null'),
    put: (name,row) => db.prepare('INSERT INTO '+name+' VALUES(?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body').run(row.id,JSON.stringify(row)),
    remove: (name,id) => db.prepare('DELETE FROM '+name+' WHERE id=?').run(id)
  };
  let tail = Promise.resolve();
  function run(write, work) {
    const next = tail.then(async()=>{
      db.exec(write?'BEGIN IMMEDIATE':'BEGIN');
      try {const value=await work(ops); db.exec('COMMIT'); return value;}
      catch(error){db.exec('ROLLBACK'); throw error;}
    });
    tail=next.catch(()=>{});
    return next;
  }
  return {read:work=>run(false,work), write:work=>run(true,work), close:()=>db.close()};
}

async function openMongo(uri){
  const {default:mongoose} = await import('mongoose');
  const connection = await mongoose.createConnection(uri,{serverSelectionTimeoutMS:10000}).asPromise();
  const tables = {};
  for(const name of collections){
    const definition = {_id:String, createdAt:Date, updatedAt:Date};
    for(const [key,f] of Object.entries(models[name]?.fields ?? {})){
      const type = f.type==='number'?Number:f.type==='datetime'?Date:String;
      definition[key]={type, required:!f.optional, ...(f.options && {enum:f.options}),
        ...(type===Number && {min:f.min,max:f.max}), ...(type===String && {maxlength:f.max??100})};
    }
    if(['drivers','clients','vehicles','accounts'].includes(name)) definition.photoId=String;
    if(name==='photos') Object.assign(definition,{kind:String,owner:String,content:String});
    if(name==='orders') Object.assign(definition,{rate:Number,total:Number});
    if(name==='notes') definition.driverId=String;
    if(name==='accounts') Object.assign(definition,{name:String,role:{type:String,enum:['driver','admin']},password:String,driverId:String,
      recoveryDigest:String,recoveryExpiresAt:Date,sessionVersion:Number});
    if(name==='invitations') Object.assign(definition,{driverId:{type:String,required:true},expiresAt:{type:Date,required:true}});
    if(name==='settings') definition.value=Number;
    tables[name]=connection.model(name,new mongoose.Schema(definition,{versionKey:false,collection:name}));
    await tables[name].createCollection();
  }
  await tables.settings.updateOne({_id:'lock'},{$setOnInsert:{value:0}},{upsert:true});
  const unpack = row => {if(!row)return null; const {_id,...rest}=row; return JSON.parse(JSON.stringify({id:_id,...rest}));};
  function operations(session){
    return {
      recoveryOwner:async key=>unpack(await tables.accounts.findOne({recoveryDigest:key}).session(session).lean()),
      get:async(name,id)=>unpack(await tables[name].findById(id).session(session).lean()),
      all:async name=>(await tables[name].find().session(session).lean()).map(unpack),
      put:async(name,{id,...row})=>tables[name].replaceOne({_id:id},{_id:id,...row},{upsert:true,runValidators:true,session}),
      remove:(name,id)=>tables[name].deleteOne({_id:id},{session})
    };
  }
  return {read:work=>work(operations(null)),write:work=>connection.transaction(async session=>{
    await tables.settings.updateOne({_id:'lock'},{$inc:{value:1}},{session});
    return work(operations(session));
  }), close:()=>connection.close()};
}
