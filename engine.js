// 4BRO combat simulation, shared by offline client and authoritative server.
export const E=(function combat(){
 const W=1280,G=554,FPS=60,HP=160,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 // windup, active, recovery, damage, reach, guard cost, stamina cost, impulse
 const A=(kind,w,a,r,d,l,g,s,k)=>({kind,w,a,r,d,l,g,s,k,total:w+a+r});
 const weapons=[
 {id:'boxing',cat:'Рукопашный',name:'Бокс',shape:'glove',speed:5.4,desc:'Быстрые серии и контратаки',light:A('punch',7,4,12,8,105,14,7,3),heavy:A('upper',17,5,21,19,110,37,18,14),special:A('cross',12,4,25,15,132,27,19,9)},
 {id:'muay',cat:'Рукопашный',name:'Муай-тай',shape:'wrap',speed:5.1,desc:'Удары ногами и коленями',light:A('punch',9,4,13,9,108,15,8,4),heavy:A('kick',19,6,23,20,157,39,19,15),special:A('knee',13,5,21,16,92,32,15,11)},
 {id:'katana',cat:'Клинки',name:'Катана',shape:'katana',speed:5.1,desc:'Скорость и точные рассечения',light:A('slash',10,5,15,11,158,17,9,4),heavy:A('overhead',22,6,28,23,174,43,22,17),special:A('thrust',15,5,24,17,204,30,17,10)},
 {id:'sword',cat:'Клинки',name:'Длинный меч',shape:'sword',speed:4.7,desc:'Мощные удары, средняя дистанция',light:A('slash',13,5,19,13,169,21,10,5),heavy:A('overhead',25,7,30,27,184,48,25,19),special:A('thrust',19,5,25,20,213,34,19,12)},
 {id:'daggers',cat:'Парное оружие',name:'Два кинжала',shape:'daggers',speed:6,desc:'Скоростная ближняя дуэль',light:A('slash',6,4,10,7,102,13,6,3),heavy:A('cross',16,6,21,18,125,34,18,12),special:A('thrust',10,5,24,13,145,27,16,9)},
 {id:'sai',cat:'Парное оружие',name:'Саи',shape:'sai',speed:5.6,desc:'Быстрые выпады и контроль',light:A('thrust',8,5,12,9,115,18,7,4),heavy:A('cross',18,6,22,19,133,40,20,13),special:A('slash',12,5,22,15,147,32,17,10)},
 {id:'staff',cat:'Древковое',name:'Боевой посох',shape:'staff',speed:5,desc:'Длинные дуги и контроль дистанции',light:A('thrust',12,5,18,10,204,19,10,4),heavy:A('sweep',23,6,28,22,220,43,22,16),special:A('overhead',18,6,25,17,182,32,18,12)},
 {id:'spear',cat:'Древковое',name:'Копьё',shape:'spear',speed:4.7,desc:'Дальние выпады, долгая подготовка',light:A('thrust',14,5,20,12,237,19,11,4),heavy:A('thrust',25,6,31,25,259,44,24,17),special:A('sweep',20,6,28,18,186,35,19,12)},
 {id:'hammer',cat:'Тяжёлое',name:'Боевой молот',shape:'hammer',speed:4.2,desc:'Сильное давление на блок',light:A('slash',17,6,23,14,153,25,13,6),heavy:A('overhead',31,7,34,31,171,58,29,22),special:A('sweep',24,7,29,22,185,45,24,17)},
 {id:'axe',cat:'Тяжёлое',name:'Секира',shape:'axe',speed:4.4,desc:'Широкие дуги и мощные сбивания',light:A('slash',15,5,23,14,174,23,12,6),heavy:A('overhead',29,7,33,29,184,53,27,20),special:A('sweep',22,7,28,21,206,42,23,16)},
 {id:'fire',cat:'Магия',name:'Пламя',shape:'fire',speed:5.2,desc:'Огненные импульсы и дальний залп',light:A('cast',12,5,19,10,145,18,10,4),heavy:A('blast',23,6,29,23,162,43,25,16),special:A('orb',21,1,29,18,0,30,24,11)},
 {id:'frost',cat:'Магия',name:'Лёд',shape:'frost',speed:5,desc:'Ледяные волны и дальние снаряды',light:A('cast',13,5,18,10,152,21,10,4),heavy:A('blast',24,6,30,24,178,47,25,16),special:A('orb',24,1,31,19,0,35,25,12)}
 ];
 const get=id=>weapons.find(w=>w.id===id)||weapons[0];
 function fighter(id){return {id,x:id?960:320,y:G,vx:0,vy:0,face:id?-1:1,hp:HP,stamina:100,guard:100,block:false,blockAge:0,guardDelay:0,stun:0,down:0,dash:0,dashDir:0,jumpFlip:false,airTicks:0,spin:0,fall:0,fallDir:0,attack:null,walk:0,combo:0,lastHit:-999,buffer:null};}
 function create(id='boxing'){return {weapon:get(id).id,players:[fighter(0),fighter(1)],round:1,wins:[0,0],phase:'ready',phaseTicks:75,clock:120*FPS,tick:0,projectiles:[],nextProjectile:0,events:[],winner:null,roundWinner:null,hitstop:0};}
 function input(i={}){return {move:Number.isFinite(i.move)?clamp(i.move,-1,1):0,block:i.block===true,jump:i.jump===true,dash:i.dash===true,light:i.light===true,heavy:i.heavy===true,special:i.special===true};}
 function event(s,type,p,extra={}){s.events.push({type,x:p.x,y:p.y-92,id:p.id,...extra});}
 function startRound(s){s.players=[fighter(0),fighter(1)];s.round++;s.phase='ready';s.phaseTicks=75;s.clock=120*FPS;s.projectiles=[];s.roundWinner=null;s.hitstop=0;}
 function endRound(s,w){s.roundWinner=w;if(w!==null)s.wins[w]++;s.winner=s.wins[0]>=2?0:s.wins[1]>=2?1:null;s.phase=s.winner!==null?'match':'round';s.phaseTicks=160;event(s,'round',s.players[w??0]);}
 function impact(s,from,to,a,dir){
  if(to.hp<=0||to.down>0||to.dash>=7)return;
  const front=to.face===-dir,blocking=to.block&&front;
  if(blocking&&to.blockAge<=7&&to.guard>=12){to.guard-=12;to.guardDelay=35;from.stun=Math.max(from.stun,18);from.attack=null;from.buffer=null;event(s,'parry',to,{dir});s.hitstop=Math.max(s.hitstop,5);return;}
  if(blocking&&to.guard>=a.g&&to.stamina>=5){to.guard-=a.g;to.stamina=Math.max(0,to.stamina-5);to.guardDelay=65;to.hp=Math.max(1,to.hp-Math.floor(a.d*.12));to.stun=Math.max(to.stun,7);to.vx=dir*a.k*.30;event(s,'block',to,{dir});s.hitstop=Math.max(s.hitstop,3);return;}
  const broken=blocking;
  if(broken){to.guard=0;to.guardDelay=120;to.block=false;event(s,'break',to,{dir});}
  const chain=s.tick-from.lastHit<70?from.combo+1:1;from.combo=chain;from.lastHit=s.tick;
  const dmg=Math.max(3,Math.round(a.d*Math.max(.65,1-(chain-1)*.09)));to.hp=Math.max(0,to.hp-dmg);to.attack=null;to.buffer=null;to.stun=broken?36:a.k>=14?27:17;to.vx=dir*a.k;
  if(a.k>=14||broken||to.hp===0){to.down=to.hp===0?100:43;to.fall=0;to.fallDir=dir;to.vy=-Math.min(14,5+a.k*.36);to.block=false;}
  event(s,'hit',to,{dir,damage:dmg,heavy:a.k>=14||broken,combo:chain});s.hitstop=Math.max(s.hitstop,a.k>=14?7:4);
 }
 function tick(s,raw=[]){
  s.events=[];s.tick++;
  if(s.phase==='match'||s.phase==='round'){for(const p of s.players){if(p.y<G||p.vy<0){p.vy+=.84;p.y=Math.min(G,p.y+p.vy);if(p.y===G)p.vy=0;}p.x=clamp(p.x+p.vx,52,W-52);p.vx*=.82;if(p.hp===0){p.down=Math.max(43,p.down-1);p.fall=Math.min(43,p.fall+1);}}if(s.phase==='round'&&--s.phaseTicks<=0)startRound(s);return;}
  if(s.phase==='ready'){if(--s.phaseTicks<=0)s.phase='fight';return;}
  // Buffer button presses even during hitstop. The authoritative simulation owns all damage.
  const ins=s.players.map((p,id)=>input(raw[id]));
  for(const p of s.players){const i=ins[p.id];const key=i.heavy?'heavy':i.special?'special':i.light?'light':null;if(key&&p.hp>0&&!p.down&&!p.stun)p.buffer={key,until:s.tick+11};}
  if(s.hitstop>0){s.hitstop--;return;}
  s.clock--;
  const w=get(s.weapon),intents=[],oldX=s.players.map(p=>p.x);
  for(const p of s.players){
   const q=s.players[1-p.id],i=ins[p.id],ground=p.y>=G-.01;
   if(p.buffer&&p.buffer.until<s.tick)p.buffer=null;
   if(p.guardDelay>0)p.guardDelay--;else if(!p.block)p.guard=clamp(p.guard+.43,0,100);
   p.stamina=clamp(p.stamina+(!p.attack&&!p.dash&&!p.block?.39:.10),0,100);
   if(p.stun>0)p.stun--;
   if(p.down>0){p.down--;p.fall=Math.min(43,p.fall+1);}else p.fall=0;
   if(p.dash>0)p.dash--;
   const free=!p.attack&&!p.stun&&!p.down&&!p.dash&&p.hp>0;
   if(free)p.face=q.x>=p.x?1:-1;
   const was=p.block;p.block=free&&i.block&&ground&&p.guard>0;if(p.block)p.blockAge=was?p.blockAge+1:1;else p.blockAge=0;
   if(free&&!p.block){
    if(i.dash&&ground&&p.stamina>=18){p.stamina-=18;p.dash=12;p.dashDir=i.move?Math.sign(i.move):p.face;p.vx=p.dashDir*15;event(s,'dash',p,{dir:p.dashDir});}
    else if(i.jump&&ground&&p.stamina>=8){p.stamina-=8;p.vy=-17;p.y-=1;p.airTicks=0;p.spin=(Math.sign(i.move)||p.face)*p.face;p.jumpFlip=Math.abs(i.move)>.1;event(s,'jump',p);}
    if(!p.dash&&p.buffer){const a=w[p.buffer.key];if(p.stamina>=a.s){p.stamina-=a.s;p.attack={key:p.buffer.key,t:0,done:false,dir:p.face};p.buffer=null;event(s,'swing',p,{kind:a.kind});}}
   }
   if(p.attack){const a=w[p.attack.key],at=p.attack;at.t++;if(at.t>=a.w&&at.t<a.w+a.a&&!at.done){
     if(a.kind==='orb'){at.done=true;s.projectiles.push({id:s.nextProjectile++,owner:p.id,x:p.x+at.dir*55,y:p.y-87,vx:at.dir*10.5,life:100,attack:a});event(s,'cast',p,{dir:at.dir});}
     else if(q.hp>0&&Math.abs(q.y-p.y)<105&&(q.x-p.x)*at.dir>=-12&&Math.abs(q.x-p.x)<=a.l){at.done=true;intents.push({from:p,to:q,a,dir:at.dir});}
   }if(at.t>=a.total)p.attack=null;}
   if(p.dash)p.vx=p.dashDir*15;
   else if(p.down||p.stun)p.vx*=ground?.84:.97;
   else if(p.attack)p.vx*=.78;
   else if(p.block)p.vx*=.62;
   else {const target=i.move*w.speed*(ground?1:.75);p.vx=ground&&Math.abs(i.move)<.06?0:p.vx+(target-p.vx)*.40;}
   p.x=clamp(p.x+p.vx,52,W-52);
   if(!ground||p.vy<0){p.airTicks++;p.vy+=.84;p.y+=p.vy;if(p.y>=G){p.y=G;p.vy=0;p.jumpFlip=false;p.airTicks=0;}}
   if(p.y>=G-.01&&!p.down&&!p.stun&&!p.dash&&!p.attack)p.walk+=Math.abs(p.vx);
  }
  const [a,b]=s.players;const minGap=72;
  if(Math.abs(a.y-b.y)<95){
   const left=oldX[0]<=oldX[1]?a:b,right=left===a?b:a;
   let overlap=minGap-(right.x-left.x);
   if(overlap>0){
    // Stop the approaching fighter, not the stationary opponent. Knockback remains physical.
    const advanceL=Math.max(0,left.x-oldX[left.id]),advanceR=Math.max(0,oldX[right.id]-right.x),total=advanceL+advanceR;
    const share=total>0?advanceL/total:.5;
    left.x=clamp(left.x-overlap*share,52,W-52);right.x=clamp(right.x+overlap*(1-share),52,W-52);
    overlap=minGap-(right.x-left.x);
    if(overlap>0){const d=Math.min(overlap,left.x-52);left.x-=d;right.x=Math.min(W-52,right.x+overlap-d);}
    if(left.vx>0)left.vx=0;if(right.vx<0)right.vx=0;
   }
  }
  // Collect melee hits before applying them so equal-time strikes can trade.
  for(const h of intents)impact(s,h.from,h.to,h.a,h.dir);
  s.projectiles=s.projectiles.filter(p=>{p.life--;const old=p.x;p.x+=p.vx;const q=s.players[1-p.owner];if(q.hp>0&&Math.abs(q.y-87-p.y)<65&&q.x>=Math.min(old,p.x)-35&&q.x<=Math.max(old,p.x)+35){impact(s,s.players[p.owner],q,p.attack,Math.sign(p.vx));return false;}return p.life>0&&p.x>0&&p.x<W;});
  if(a.hp<=0||b.hp<=0||s.clock<=0){const win=a.hp===b.hp?null:a.hp>b.hp?0:1;endRound(s,win);}
 }
 function bot(s,id=1,level=1){
  const p=s.players[id],q=s.players[1-id],w=get(s.weapon),dist=Math.abs(q.x-p.x),dir=Math.sign(q.x-p.x)||p.face;
  if(s.phase!=='fight'||p.down||p.stun)return {};
  const wait=[24,13,7][level]??13,qa=q.attack,threat=qa&&qa.dir===-dir&&dist<w[qa.key].l+32&&qa.t>=wait&&qa.t<w[qa.key].w+w[qa.key].a;
  if(threat&&p.guard>15&&p.stamina>10&&!p.attack){if(p.guard<w[qa.key].g&&p.stamina>=18&&s.tick%4===0)return {move:-dir,dash:true};return {block:true};}
  if(p.attack||p.dash)return {};
  const desired=w.light.l-13;
  if(dist>desired+28){if(dist>330&&w.special.kind==='orb'&&p.stamina>35&&s.tick%37===0)return {special:true};return {move:dir,dash:dist>desired+230&&p.stamina>55&&s.tick%40===0};}
  if(p.stamina<22)return {move:-dir,block:dist<desired};
  if(q.block&&p.stamina>=w.heavy.s&&dist<w.heavy.l-5&&s.tick%Math.max(3,wait-3)===0)return {heavy:true};
  if(dist<desired&&s.tick%wait===0){const choice=(s.tick+id*13)%5;return choice===0?{heavy:true}:choice===1?{special:true}:{light:true};}
  return {move:dist<desired*.62?-dir:dir*.25};
 }
 return {W,G,FPS,HP,weapons,get,create,input,tick,bot};
})();
