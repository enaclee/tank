import {randomBytes,randomInt} from 'node:crypto';
import {E} from './engine.js';
export const TIMEOUT=45000,INPUT_TTL=400;
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',actions=['light','heavy','special','jump','dash'];
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const blank=()=>Object.fromEntries(actions.map(k=>[k,0]));
export class Rooms{
 constructor(now=()=>Date.now()){this.now=now;this.rooms=new Map();}
 get(code){const r=this.rooms.get(String(code??'').toUpperCase());if(!r)fail(404,'Комната не найдена');return r;}
 create(weapon){if(!E.weapons.some(w=>w.id===weapon))fail(400,'Неизвестный боевой стиль');if(this.rooms.size>=100)fail(503,'Сервер заполнен');let code;do{code=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('');}while(this.rooms.has(code));const r={code,weapon,players:[],state:null,match:0,eventSeq:0,events:[]};this.rooms.set(code,r);return this.add(r);}
 add(r){if(r.players.length>=2)fail(409,'В комнате уже два игрока');if(r.state)fail(409,'Матч уже идёт');const id=r.players.some(p=>p.id===0)?1:0;const p={id,token:randomBytes(24).toString('hex'),last:this.now(),seq:-1,input:{move:0,block:false},at:0,counts:blank(),pending:blank()};r.players.push(p);return {code:r.code,id,token:p.token};}
 join(code){return this.add(this.get(code));}
 remove(r,p){r.players=r.players.filter(q=>q!==p);r.state=null;r.events=[];r.match++;if(!r.players.length)this.rooms.delete(r.code);}
 view(r,p){return {code:r.code,host:r.players[0]?.id,id:p.id,members:r.players.length,weapon:r.weapon,match:r.match,ack:p.seq,state:r.state,events:r.events};}
 request(code,token,body){const r=this.get(code),p=r.players.find(q=>q.token===token);if(!p)fail(403,'Сессия истекла');p.last=this.now();
 if(body.action==='leave'){this.remove(r,p);return {left:true};}
 if(body.action==='start'||body.action==='rematch'){if(r.players[0]!==p)fail(403,'Матч запускает хост');if(r.players.length!==2)fail(409,'Нужен второй игрок');if(body.action==='start'&&r.state||body.action==='rematch'&&r.state?.phase!=='match')fail(409,'Действие недоступно');r.state=E.create(r.weapon);r.events=[];r.match++;for(const q of r.players){q.pending=blank();q.input={move:0,block:false};q.at=0;}}
 else if(body.action==='input'){if(Number.isSafeInteger(body.seq)&&body.seq>p.seq){p.seq=body.seq;p.input=E.input(body.input);p.at=this.now();for(const k of actions){const n=body.counts?.[k];if(Number.isSafeInteger(n)&&n>=p.counts[k]&&n-p.counts[k]<=10000){if(n>p.counts[k]&&r.state?.phase==='fight')p.pending[k]=1;p.counts[k]=n;}}}}
 else if(body.action!=='view')fail(400,'Неизвестное действие');
 return this.view(r,p);}
 step(){const now=this.now();for(const r of this.rooms.values()){for(const p of [...r.players])if(now-p.last>TIMEOUT)this.remove(r,p);if(!r.state||r.players.length!==2)continue;const inputs=[];for(const p of r.players){const fresh=now-p.at<=INPUT_TTL;const i=fresh?{move:p.input.move,block:p.input.block}:{};for(const k of actions){i[k]=fresh&&p.pending[k]>0;p.pending[k]=0;}inputs[p.id]=i;}E.tick(r.state,inputs);for(const e of r.state.events)r.events.push({...e,eid:++r.eventSeq});if(r.events.length>48)r.events.splice(0,r.events.length-48);}}
}
