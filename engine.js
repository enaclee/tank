// Fixed timestep, serializable game simulation.
export const E=(function engine(){
const W=1200,H=720,R=19,STEP=1/120;
const colors=["#69c6ff","#ff8d78","#a7dc83","#d4a0ff"];
const themes=[["#182b29","#233f39","#52756a"],["#242a3b","#353e58","#7185aa"],["#382b22","#544030","#a17a50"],["#25353a","#354950","#8ab4bc"]];
const maps=[
[[280,150,180,36],[740,150,180,36],[280,534,180,36],[740,534,180,36],[560,245,80,230],[135,302,150,38],[915,380,150,38]],
[[230,190,38,235],[932,295,38,235],[430,130,340,38],[430,552,340,38],[470,305,260,110]],
[[210,250,250,38],[740,432,250,38],[560,100,38,200],[602,420,38,200],[160,470,140,38],[900,210,140,38]],
[[300,125,38,190],[862,405,38,190],[430,342,340,36],[150,500,165,38],[885,182,165,38],[620,145,38,95],[542,480,38,95]]
];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const spawns=[[90,90],[1110,630],[1110,90],[90,630]];
function blocked(x,y,r,walls){return x<r||x>W-r||y<r||y>H-r||walls.some(([a,b,w,h])=>Math.hypot(x-clamp(x,a,a+w),y-clamp(y,b,b+h))<r);}
function create(round=0,count=4){return {round,walls:maps[round%maps.length],theme:themes[round%themes.length],tanks:spawns.slice(0,count).map(([x,y],id)=>({id,x,y,angle:id%2?Math.PI:0,hp:3,shield:0,boost:0,cool:0,alive:true})),bullets:[],nextBulletId:0,items:[],events:[],clock:0,nextItem:5,winner:null,finished:false};}
function fire(s,t){if(t.cool>0||s.bullets.filter(b=>b.owner===t.id).length>=6)return;const x=t.x+Math.cos(t.angle)*28,y=t.y+Math.sin(t.angle)*28;if(blocked(x,y,5,s.walls))return;t.cool=t.boost>0?.23:.52;s.bullets.push({id:s.nextBulletId++,x,y,vx:Math.cos(t.angle)*470,vy:Math.sin(t.angle)*470,owner:t.id,age:0,bounces:0});s.events.push({type:"fire",x,y});}
function bulletStep(s,b,dt){b.age+=dt;if(b.age>7||b.bounces>=8)return false;const steps=Math.max(1,Math.ceil(Math.hypot(b.vx,b.vy)*dt/3));for(let i=0;i<steps;i++){const dx=b.vx*dt/steps,dy=b.vy*dt/steps;let bounce=false;
if(blocked(b.x+dx,b.y,5,s.walls)){b.vx=-b.vx;bounce=true;}else b.x+=dx;
if(blocked(b.x,b.y+dy,5,s.walls)){b.vy=-b.vy;bounce=true;}else b.y+=dy;
if(bounce){b.bounces++;s.events.push({type:"bounce",x:b.x,y:b.y});if(b.bounces>=8)return false;}
for(const t of s.tanks){if(!t.alive||(t.id===b.owner&&b.age<.18&&b.bounces===0))continue;if(dist(t,b)<R+5){if(t.shield>0)t.shield=0;else{t.hp--;if(t.hp<=0)t.alive=false;}s.events.push({type:"hit",x:t.x,y:t.y});return false;}}
}return true;}
function tick(s,inputs={},dt=STEP,rng=Math.random){s.events=[];if(s.finished)return;s.clock+=dt;
for(const t of s.tanks){if(!t.alive)continue;t.cool=Math.max(0,t.cool-dt);t.shield=Math.max(0,t.shield-dt);t.boost=Math.max(0,t.boost-dt);const input=inputs[t.id]||{};let x=Number(input.x)||0,y=Number(input.y)||0;if(!Number.isFinite(x)||!Number.isFinite(y)){x=0;y=0;}const n=Math.hypot(x,y);if(n>.08){t.angle=Math.atan2(y,x);const speed=(t.boost>0?235:175)*dt*Math.min(1,n);const nx=t.x+x/n*speed,ny=t.y+y/n*speed;const free=(a,b)=>!blocked(a,b,R,s.walls)&&!s.tanks.some(o=>o!==t&&o.alive&&Math.hypot(o.x-a,o.y-b)<R*2);if(free(nx,t.y))t.x=nx;if(free(t.x,ny))t.y=ny;}if(input.fire)fire(s,t);}
s.bullets=s.bullets.filter(b=>bulletStep(s,b,dt));if(s.clock>=s.nextItem){s.nextItem+=8;if(s.items.length<3){for(let i=0;i<40;i++){const x=60+rng()*(W-120),y=60+rng()*(H-120);if(!blocked(x,y,24,s.walls)&&!s.tanks.some(t=>t.alive&&dist(t,{x,y})<75)){s.items.push({x,y,type:rng()<.5?"shield":"boost",expires:s.clock+18});break;}}}}
s.items=s.items.filter(p=>{if(p.expires<s.clock)return false;const t=s.tanks.find(t=>t.alive&&dist(t,p)<35);if(!t)return true;t[p.type]=8;s.events.push({type:"pickup",x:p.x,y:p.y});return false;});const alive=s.tanks.filter(t=>t.alive);if(alive.length<=1||s.clock>=180){s.finished=true;s.winner=alive.length===1?alive[0].id:null;}}
function bot(s,t){const foes=s.tanks.filter(o=>o.alive&&o.id!==t.id).sort((a,b)=>dist(t,a)-dist(t,b));if(!foes.length)return {};const target=foes[0],a=Math.atan2(target.y-t.y,target.x-t.x);let best=null;
for(let i=0;i<12;i++){const ang=a+(i===0?0:Math.ceil(i/2)*(i%2?1:-1)*Math.PI/6);const x=Math.cos(ang),y=Math.sin(ang);if(blocked(t.x+x*62,t.y+y*62,R,s.walls))continue;let score=Math.cos(ang-a)*.7+Math.sin(s.clock*1.6+t.id*3+ang)*.5;for(const b of s.bullets){if(dist(t,b)<100)score-=Math.max(0,(x*(b.x-t.x)+y*(b.y-t.y))/100);}if(!best||score>best.score)best={x,y,score};}
return {x:best?.x||0,y:best?.y||0,fire:Math.sin(s.clock*2.7+t.id*2)>.15};}
return {W,H,R,STEP,colors,themes,maps,create,tick,bot,blocked,bulletStep};
})();
