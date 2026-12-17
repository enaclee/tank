import { ink, colors, magic, fill, line, dot, shape, glow } from './ink.js'
const {cos,sin,PI,min,max,atan2,hypot}=Math
const TAU=2*PI
const rnd=i=>{const x=sin(i*9.137)*4789.1;return x-Math.floor(x)}
const unit=t=>min(1,max(0,t))

// The sweep is drawn behind the actual edge and shares the contact pose.
// Feathered ends are tapered polygons, avoiding per-frame blur filters.
function crescent(c,radius,arc,width,color) {
  c.beginPath()
  const count=16
  for(let i=0;i<=count;i++) {
    const t=i/count,a=t*arc,r=radius*(1-.18*t*t)
    c.lineTo(cos(a)*r,sin(a)*r)
  }
  for(let i=count;i>=0;i--) {
    const t=i/count,a=t*arc,r=radius*(1-.18*t*t)-width*(1-t*t)
    c.lineTo(cos(a)*r,sin(a)*r)
  }
  c.closePath()
  c.fillStyle=color
  c.fill()
}

export function drawTrail(c,f,anim,root,tip,t,lite) {
  c.save()
  const dx=tip[0]-root[0],dy=tip[1]-root[1]
  const length=hypot(dx,dy), th=atan2(dy,dx)
  c.translate(...root); c.rotate(th)
  c.globalAlpha*=anim.trace
  if(anim.edge===2 || f.action==='fly') {
    shape(c,t.main+'75',length*.16,-12,length+18,0,length*.1,14,length*.23,0)
    shape(c,t.light,length*.29,-6,length+12,0,length*.22,4)
    shape(c,t.bright,length*.15,22,length,3,length*.36,19)
  } else {
    const knee=!!anim.knee
    const arc=(anim.edge===-1 || knee ? 1 : -1)*(knee?1.06:2.08)*(.34+.66*anim.trace)
    const r=length+(knee?12:2)
    if(!lite)crescent(c,r+5,arc*1.13,knee?20:44,t.main+'42')
    crescent(c,r,arc,knee?14:23,t.main+'a8')
    crescent(c,r+1,arc*.9,knee?4:8,t.bright)
    crescent(c,r+1,arc*.72,3,'#fffada')
    if(!lite) {
      crescent(c,r+9,arc*.69,1.8,t.light)
      crescent(c,r-29,arc*.58,2,t.bright+'bf')
    }
  }
  if(!lite)glow(c,t.glow,length,0,22)
  c.restore()
}

function shard(c,x,y,width,height,lean) {
  c.save()
  c.translate(x,y); c.rotate(lean)
  shape(c,'#376cb5bc',-width,0,-width,-height*.68,0,-height,width,-height*.77,width,0)
  shape(c,'#57d8ffbb',-width,0,-width,-height*.67,0,-height,1,-height*.45)
  shape(c,'#b3ffffac',-width,-height*.68,0,-height,width,-height*.77,0,-height*.57)
  line(c,'#e4fffe',1.25,-width,-height*.68,0,-height,width,-height*.77,width,-height*.25)
  c.restore()
}
export function drawFreeze(c,n,lite) {
  if(!lite)glow(c,magic[1].glow,0,-98,129)
  for(let i=0;i<7;i++)shard(c,(i-3)*11,0,8+i,46+(i*37)%85,(i-3)*.14)
  for(let i=0;i<10;i++) {
    const t=((i*15+n)%71)/71
    dot(c,'#ceffff',sin(i*2.7)*63,-30-164*t,1+sin(t*PI)*2)
  }
}
function spark(c,x,y,theta,len,w,color) {
  const u=cos(theta),v=sin(theta)
  shape(c,color,x,y,x+u*len*.26-v*w,y+v*len*.26+u*w,
    x+u*len,y+v*len,x+u*len*.23+v*w,y+v*len*.23-u*w)
}
function bolt(c,x,y,dx,dy,n,seed,color,w) {
  c.beginPath(); c.moveTo(x,y)
  for(let i=1;i<n;i++) {
    const r=(rnd(i+seed)-.5)*.24
    c.lineTo(x+dx*i/n+dy*r,y+dy*i/n-dx*r)
  }
  c.lineTo(x+dx,y+dy)
  c.strokeStyle=color; c.lineWidth=w; c.stroke()
}

function star(c,kind,n,t) {
  c.save()
  c.rotate(n*.49)
  const size=kind===2?1.38:kind===1?.79:1
  c.scale(size,size)
  const arms=kind===2?6:4
  for(let i=0;i<arms;i++) {
    c.rotate(TAU/arms)
    fill(c,ink,'M-6 2 L-2 -9 L4 -15 L4 -5 L8 0 L4 5 L-3 5 Z')
    fill(c,'#e0e9e9','M-5 0 L-1 -8 L4 -14 L1 -6 L2 -2 Z')
  }
  dot(c,t.main,0,0,4)
  dot(c,ink,0,0,2)
  c.restore()
}

export function drawCharge(c,f,palm,n,lite) {
  const amount=unit(f.t/max(1,f.active))
  c.save()
  c.translate(palm[0]+10,palm[1]-4)
  if (f.action==='throw') {
    star(c,f.star,n,colors[f.side])
  } else {
    const t=magic[f.magic]
    if(!lite)glow(c,t.glow,0,0,44+26*amount)
    for(let i=0;i<8;i++){
      const a=i*TAU/8+n*.1, r=13+(1-amount)*31+sin(n*.3)*4
      spark(c,cos(a)*r,sin(a)*r,a+2.55,9+10*amount,1.8,t.bright)
    }
    dot(c,t.main,0,0,3+13*amount)
    dot(c,t.light,0,0,1+10*amount)
  }
  c.restore()
}

function spell(c,p,lite) {
  const t=magic[p.kind], n=p.t
  if(!lite) glow(c,t.glow,0,0,63)
  if(p.kind===0) {
    for(let i=0;i<8;i++) {
      const w=2+sin(n*.24-i)
      const y=cos(i*6.993+n*.18)*13
      shape(c,i%2?t.main:t.lo,-3,y-w*3,-37,y-w,-65-w*15,y*1.5+sin(n*.27-i)*14,-14,y+w*3)
    }
    dot(c,t.main,0,0,22+sin(n*.31)*2)
    dot(c,t.bright,2,0,16+sin(n*.46))
    fill(c,'#fff7c0','M8 -10 Q25 -4 13 8 Q6 11 -7 6 L-36 4 L-19 -2 L-50 -7 L-18 -9 Z')
    for(let i=0;i<8;i++) {
      const d=(i*17+n*6)%85
      spark(c,-d,sin(i*3.79)*28,PI,8,2,t.bright)
    }
  } else if(p.kind===1) {
    shape(c,t.main+'9c',-88,0,-13,-13,28,0,-13,15)
    shard(c,-25,0,13,57,PI*.5)
    shard(c,-31,-10,5,39,PI*.54)
    shard(c,-29,12,4,36,PI*.46)
    for(let i=0;i<6;i++)dot(c,t.light,-(i*17+n*4)%93,sin(i*7+n*.2)*24,1.7)
  } else {
    for(let i=0;i<3;i++) {
      const seed=i*9+Math.floor(n/2)*3
      const y=sin(n*.8+i*7)*28
      if(!lite)bolt(c,0,0,-109,y,11,seed,t.main+'8c',6)
      bolt(c,0,0,-109,y,11,seed,t.bright,1.5)
      const a=n*.23+i*TAU/3
      bolt(c,0,0,cos(a)*29,sin(a)*29,6,seed+21,t.light,1.8)
    }
    dot(c,t.main,0,0,15);dot(c,t.light,0,0,10)
  }
}

function burst(c,e,age,lite) {
  const guard=e.type==='block'||e.type==='parry'
  const strong=e.knock||e.type==='break'||e.type==='parry'
  const color=guard ? colors[1] : e.move==='magic' ? magic[e.kind] : {
    bright:'#fff09a',main:'#ff8427',glow:'#ff951a',light:'#fff8cb'}
  const life=strong?20:14,p=unit(age/life)
  if (p>=1)return
  const spread=strong?1.25:.9
  c.globalAlpha*=1-p*p
  if (!lite)glow(c,color.glow,0,0,(1-p)*83*spread)
  if(guard||strong) {
    c.save()
    c.globalAlpha*=1-p
    c.scale(guard?.52:1,1)
    c.beginPath()
    c.arc(0,0,11+Math.sqrt(p)*56,guard?1.2:0,guard?5.08:TAU)
    c.lineWidth=(1-p)*3+.4;c.strokeStyle=color.bright;c.stroke()
    c.restore()
  }
  if(p<.44) {
    const amount=(1-p/.44)
    const theta=e.id%2===1?.25:-.3
    for (let i=0;i<4;i++)spark(c,0,0,theta+PI*i/2,amount*(i%2?34:73)*spread,3*amount,color.light)
    dot(c,'#ffffdc',0,0,12*amount*spread)
  }
  const count=(strong?28:18)*(lite?.55:1)
  for(let i=0;i<count;i++) {
    const seed=17*e.id+i*19
    const angle=rnd(seed)*TAU
    const speed=(.44+rnd(seed+4))*(guard?.83:1)
    const d=(7+96*p*(1-p*.45))*speed*spread
    const x=d*cos(angle),y=d*sin(angle)+p*p*27
    spark(c,x,y,angle+p*.39,(1-p)*(8+13*speed),1.85*(1-p)+.22,
      i%3===0?color.main:i%3===1?color.light:color.bright)
  }
  if(e.move==='magic'&&e.kind===2&&!lite&&p<.65) {
    bolt(c,0,-204,2,211,12,age,color.glow+'86',8)
    bolt(c,0,-204,2,211,12,age,color.light,2.1)
  }
}

// Stateless FX keep the client and host visuals aligned even after a
// delayed snapshot. No random numbers or particle state are sent over RTC.
export function drawEffects(c,state,lite=false) {
  for (const p of state.shots) {
    c.save()
    c.translate(p.x,-p.y);c.rotate(atan2(-p.vy,p.vx))
    if(p.type==='star') {
      const color=colors[p.side]
      shape(c,color.main+'ac',-76,0,-5,-5,0,0,-5,5)
      line(c,color.light,1.5,-42,0,-6,0)
      star(c,p.kind,p.t,color)
    } else spell(c,p,lite)
    c.restore()
  }
  for (const e of state.events) {
    const age=state.tick-e.tick
    if(age<0||age>22||e.type==='swing')continue
    c.save()
    c.translate(e.x,-e.y);c.scale(e.dir,1)
    if(['hit','block','break','parry'].includes(e.type)) burst(c,e,age,lite)
    else if (['jump','roll','land'].includes(e.type)) {
      const p=age/22
      c.globalAlpha*=(1-p)**2
      for(let i=0;i<(lite?5:12);i++){
        const seed=i+e.id
        const x=(rnd(seed)-.5)*(56+p*138)
        const y=-(3+rnd(seed+8)*65)*p*(1-p*.44)
        dot(c,'#ded4c14c',x,y,4+12*p)
        if(!lite)dot(c,'#352f2ac3',x,y*1.65,1.65)
      }
    } else if (e.type==='cast' && age<11) {
      const t=magic[e.kind],p=age/11
      c.globalAlpha*=1-p
      c.scale(.44,1)
      c.beginPath(); c.arc(0,0,16+43*p,0,TAU)
      c.strokeStyle=t.bright;c.lineWidth=3*(1-p);c.stroke()
    }
    c.restore()
  }
}
