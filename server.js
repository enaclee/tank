import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {Rooms} from './rooms.js';
const rooms=new Rooms(),limits=new Map(),page=await readFile(new URL('./docs/index.html',import.meta.url));
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));};
function rate(key,max,window){const now=Date.now();let v=limits.get(key);if(!v||v.until<now){v={n:0,until:now+window};limits.set(key,v);}return ++v.n<=max;}
async function body(req){let size=0;const parts=[];for await(const c of req){size+=c.length;if(size>4096)throw Object.assign(Error('Запрос слишком большой'),{status:413});parts.push(c);}try{const v=JSON.parse(Buffer.concat(parts).toString());if(!v||typeof v!=='object'||Array.isArray(v))throw Error();return v;}catch{throw Object.assign(Error('Неверный JSON'),{status:400});}}
const server=http.createServer(async(req,res)=>{try{const path=new URL(req.url,'http://localhost').pathname;if(req.method==='GET'&&(path==='/'||path==='/index.html')){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});res.end(page);return;}
if(req.method==='GET'&&path==='/api/health')return json(res,200,{ok:true,game:'4BRO DUEL',protocol:1});
if(req.method!=='POST'||!['/api/create','/api/join','/api/room'].includes(path))return json(res,404,{error:'Не найдено'});if(!(req.headers['content-type']||'').startsWith('application/json'))return json(res,415,{error:'Требуется JSON'});
const ip=req.socket.remoteAddress||'unknown';if(!rate('ip:'+ip,3000,10000))return json(res,429,{error:'Слишком много запросов'});const v=await body(req);
if(path!=='/api/room'){if(!rate('join:'+ip,30,60000))return json(res,429,{error:'Слишком много попыток'});return json(res,200,path==='/api/create'?rooms.create(v.weapon):rooms.join(v.code));}
const token=(req.headers.authorization||'').replace(/^Bearer /,'');if(!/^[a-f0-9]{48}$/.test(token))return json(res,403,{error:'Сессия недействительна'});if(!rate('token:'+token,60,1000))return json(res,429,{error:'Слишком много запросов'});return json(res,200,rooms.request(v.code,token,v));
}catch(e){if(!res.headersSent)json(res,e.status||500,{error:e.status?e.message:'Ошибка сервера'});else res.end();}});
let last=performance.now(),acc=0;setInterval(()=>{const now=performance.now();acc+=Math.min(100,now-last);last=now;while(acc>=1000/60){rooms.step();acc-=1000/60;}},8).unref();setInterval(()=>{const now=Date.now();for(const [k,v] of limits)if(v.until<now)limits.delete(k);},30000).unref();
server.requestTimeout=10000;server.headersTimeout=5000;server.listen(process.env.PORT===undefined?8000:Number(process.env.PORT),'0.0.0.0',()=>console.log('4BRO DUEL listening on '+server.address().port));
