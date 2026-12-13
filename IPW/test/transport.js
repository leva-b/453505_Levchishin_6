import {Readable} from 'node:stream';
// Run the production API handler with Node streams so tests also run without network access.
export async function exchange(handler,path,{method='GET',headers={},body}={}){
  const req=Readable.from(body==null?[]:[Buffer.from(body)]);
  Object.assign(req,{method,url:path,headers,socket:{remoteAddress:'127.0.0.1'}});
  const result={status:200,headers:{},text:''};
  const res={
    setHeader(key,value){result.headers[key.toLowerCase()]=value;},
    writeHead(status,values){result.status=status;for(const [k,v] of Object.entries(values))this.setHeader(k,v);},
    end(text){result.text=text??'';}
  };
  await handler(req,res);
  return result;
}
