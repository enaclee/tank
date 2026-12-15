import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {Rooms} from './rooms.js';
import {E} from './engine.js';
const rooms=new Rooms(), limits=new Map();
const assets=new Map([['/','index.html'],['/index.html','index.html'],['/style.css','style.css'],['/engine.js','engine.js'],['/game.js','game.js'],['/online.js','online.js'],['/interpolation.js','interpolation.js']]);
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8'};
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));};
async function body(req){let size=0;const parts=[];for await(const chunk of req){size+=chunk.length;if(size>4096)throw Object.assign(Error('Запрос слишком большой'),{status:413});parts.push(chunk);}try{const v=JSON.parse(Buffer.concat(parts).toString());if(!v||typeof v!=='object'||Array.isArray(v))throw Error();return v;}catch{throw Object.assign(Error('Неверный JSON'),{status:400});}}
function throttle(key,max,window){const now=Date.now();let x=limits.get(key);if(!x||now>x.until){x={count:0,until:now+window};limits.set(key,x);}return ++x.count<=max;}
const server=http.createServer(async(req,res)=>{try{const path=new URL(req.url,'http://localhost').pathname;if(req.method==='GET'&&assets.has(path)){const name=assets.get(path),data=await readFile(new URL(name,import.meta.url));res.writeHead(200,{'Content-Type':types[name.split('.').pop()],'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache','Referrer-Policy':'no-referrer'});res.end(data);return;}
if(req.method==='GET'&&path==='/api/health')return json(res,200,{ok:true,protocol:1});
if(req.method!=='POST'||!['/api/create','/api/join','/api/room'].includes(path))return json(res,404,{error:'Не найдено'});
if(!(req.headers['content-type']||'').startsWith('application/json'))return json(res,415,{error:'Требуется JSON'});
const ip=req.socket.remoteAddress||'unknown';if(!throttle('ip:'+ip,1200,10000))return json(res,429,{error:'Слишком много запросов'});
const data=await body(req);
if(path!=='/api/room'){if(!throttle('join:'+ip,30,60000))return json(res,429,{error:'Слишком много попыток'});return json(res,200,path==='/api/create'?rooms.create():rooms.join(data.code));}
const token=(req.headers.authorization||'').replace(/^Bearer /,'');if(!/^[a-f0-9]{48}$/.test(token))return json(res,403,{error:'Сессия недействительна'});if(!throttle('token:'+token,60,1000))return json(res,429,{error:'Слишком много запросов'});return json(res,200,rooms.request(data.code,token,data));
}catch(e){if(!res.headersSent)json(res,e.status||500,{error:e.status?e.message:'Ошибка сервера'});else res.end();}});
let last=performance.now(),acc=0;
setInterval(()=>{const now=performance.now();acc+=Math.min(.1,(now-last)/1000);last=now;while(acc>=E.STEP){rooms.step();acc-=E.STEP;}},8).unref();
setInterval(()=>{const now=Date.now();for(const [k,v] of limits)if(v.until<now)limits.delete(k);},30000).unref();
server.requestTimeout=10000;server.headersTimeout=5000;
server.listen(process.env.PORT===undefined?8000:Number(process.env.PORT),'0.0.0.0',()=>console.log('4BRO server listening on '+server.address().port));
