import {randomBytes,randomInt} from 'node:crypto';
import {E} from './engine.js';
export const TIMEOUT=45000, INPUT_TIMEOUT=350, ROOM_TTL=300000;
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const empty=()=>({x:0,y:0,fire:false});
export function cleanInput(i){let x=typeof i?.x==='number'&&Number.isFinite(i.x)?i.x:0,y=typeof i?.y==='number'&&Number.isFinite(i.y)?i.y:0;const n=Math.max(1,Math.hypot(x,y));return {x:x/n,y:y/n,fire:i?.fire===true};}
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
export class Rooms {
 constructor(now=()=>Date.now()){this.now=now;this.rooms=new Map();}
 create(){if(this.rooms.size>=100)fail(503,'Сервер заполнен');let code;do{code=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('');}while(this.rooms.has(code));const room={code,players:[],phase:'lobby',round:0,state:null,last:this.now(),frame:0,eventSeq:0,eventLog:[],revision:0};this.rooms.set(code,room);return this.add(room);}
 add(room){if(room.phase!=='lobby')fail(409,'Матч уже начался');if(room.players.length>=4)fail(409,'Комната заполнена');const id=[0,1,2,3].find(i=>!room.players.some(p=>p.id===i));const token=randomBytes(24).toString('hex');room.players.push({id,token,last:this.now(),input:empty(),seq:-1,inputAt:0});room.last=this.now();room.revision++;return {code:room.code,id,token};}
 join(code){return this.add(this.get(code));}
 get(code){const r=this.rooms.get(String(code).toUpperCase());if(!r)fail(404,'Комната не найдена');return r;}
 auth(code,token){const r=this.get(code),p=r.players.find(p=>p.token===token);if(!p)fail(403,'Сессия недействительна');p.last=this.now();r.last=p.last;return [r,p];}
 host(r){return r.players[0]?.id;}
 view(r,p){return {ack:p.seq,revision:r.revision,events:r.eventLog,code:r.code,id:p.id,host:this.host(r),phase:r.phase,players:r.players.map(q=>({id:q.id,connected:this.now()-q.last<5000})),frame:r.frame,state:r.state};}
 request(code,token,body){const [r,p]=this.auth(code,token);if(body.action==='leave'){this.remove(r,p);return {left:true};}
 if(body.action==='start'||body.action==='next'){if(p.id!==this.host(r))fail(403,'Только создатель комнаты');if((body.action==='start'&&r.phase!=='lobby')||(body.action==='next'&&r.phase!=='finished'))fail(409,'Действие недоступно');if(r.players.length<2)fail(409,'Нужно минимум два игрока');if(body.action==='next')r.round++;r.eventLog=[];r.revision++;r.state=E.create(r.round,4);for(const t of r.state.tanks)if(!r.players.some(q=>q.id===t.id)){t.alive=false;t.hp=0;}for(const q of r.players){q.input=empty();q.inputAt=0;}r.phase='playing';r.frame++;}
 else if(body.action==='input'){if(Number.isSafeInteger(body.seq)&&body.seq>p.seq){p.seq=body.seq;p.input=cleanInput(body.input);p.inputAt=this.now();}}
 else if(body.action!=='view')fail(400,'Неизвестное действие');
 return this.view(r,p);}
 remove(r,p){r.players=r.players.filter(q=>q!==p);r.revision++;if(r.state&&r.phase==='playing'){const t=r.state.tanks[p.id];if(t){t.alive=false;t.hp=0;}}if(!r.players.length)this.rooms.delete(r.code);}
 step(){const now=this.now();for(const r of this.rooms.values()){if(now-r.last>ROOM_TTL){this.rooms.delete(r.code);continue;}for(const p of [...r.players])if(now-p.last>TIMEOUT)this.remove(r,p);if(!this.rooms.has(r.code)||r.phase!=='playing')continue;const inputs={};for(const p of r.players)inputs[p.id]=now-p.inputAt<=INPUT_TIMEOUT?p.input:empty();E.tick(r.state,inputs);r.frame++;for(const event of r.state.events)r.eventLog.push({...event,id:++r.eventSeq});if(r.eventLog.length>64)r.eventLog.splice(0,r.eventLog.length-64);if(r.state.finished)r.phase='finished';}}
}
