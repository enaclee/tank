import {drawFighter,drawEffects} from './fighter.js'

const canvas=document.getElementById('stage')
const ctx=canvas.getContext('2d',{alpha:true,desynchronized:true})
const images=[]
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
let width=0,height=0,ratio=1,camera=600,zoom=0,quake=0
let low=false, userLite=false,slow=0
export function resize(lite=userLite){
  userLite=lite
  width=canvas.clientWidth; height=canvas.clientHeight
  const pixels=width*height
  ratio=Math.min(window.devicePixelRatio || 1, (low||lite)?1.35:2,Math.sqrt(((low||lite)?950000:2200000)/Math.max(1,pixels)))
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio)
  ctx.setTransform(ratio,0,0,ratio,0,0)
}
export function preload(n){
  if(images[n])return
  const img=new Image()
  img.decoding='async'
  img.src=`/game/art/arena${n}.webp`
  images[n]=img
}
export function resetCamera(){camera=600;zoom=0;quake=0}
export function shake(heavy){quake=heavy?8:4}
const dust=Array.from({length:86},()=>[Math.random(),Math.random(),Math.random(),Math.random()])
// Each particle follows a continuous world-time trajectory, including at 30 Hz.
function weather(mode,now,foreground=false){
  const snow=mode===2,home=mode===-1,t=now/1000
  ctx.save()
  const count=userLite?14:low?30:home?48:74
  const size=clamp(height/640,.63,1.8)
  for(let i=0;i<count;i++){
    const [a,b,c,d]=dust[i]
    if((d>.83)!==foreground)continue
    const leaf=i%6===1 && mode!==1
    const u=((a+t*(.016+d*.024))%1)*1.12-.06
    const z=(snow||leaf?1:-1)*t*(.034+d*.045)
    const v=(b+z+1000)%1
    const x=(home?1-u:u)*width+Math.sin(d*3+t*.72)*15
    const y=v*(height+60)-30+Math.sin(t*1.1+b*25)*c*17
    ctx.globalAlpha=(.28+c*.59)*(.78+.22*Math.sin(8*b+t*1.7))
    const r=(.5+1.6*d)*size
    if(leaf){
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(a*30+t*(.7+d))
      ctx.scale(r*1.6,Math.cos(b*5+t)*r*1.6)
      ctx.fillStyle=snow?'#ffced8':i%2?'#de3921':'#a1130a'
      ctx.beginPath()
      ctx.moveTo(-3,0);ctx.quadraticCurveTo(-1,-2.5,3,-.4);ctx.quadraticCurveTo(1,1.9,-3,0);ctx.fill()
      ctx.restore()
    }else{
      ctx.fillStyle=snow?'#fff':i%3?'#fb7134':'#ffc065'
      const len=snow?r:r*(1.9+c*.9)
      ctx.fillRect(x,y,len,r)
      if(!low&&!userLite&&d>.76&&!snow){
        ctx.globalAlpha*=.16
        ctx.fillStyle='#ff5a14';ctx.fillRect(x-r,y-r,len+2*r,r*3)
      }
    }
  }
  ctx.restore()
}
export function drawHome(t){
  ctx.clearRect(0,0,width,height)
  if(!userLite){weather(-1,t);weather(-1,t,true)}
}
function background(n,now,floor,drift=0){
  preload(n)
  const img=images[n]
  if(img.naturalWidth){
    const ar=img.naturalWidth/img.naturalHeight
    const w=Math.max(width*1.04,height*ar)
    const h=Math.max(height,w/ar)
    // Keep the horizon slightly above the players' feet on every screen.
    const top=clamp(floor-h*.846,height-h,0)
    ctx.drawImage(img,(width-w)/2+(w-width)*drift,top,w,h)
  }else{
    ctx.fillStyle=['#48676c','#b15d3d','#9185a4'][n]
    ctx.fillRect(0,0,width,height)
  }
  weather(n,now)
}
function shadow(f){
  const v=1-f.y/355
  ctx.save()
  ctx.translate(f.x,1)
  ctx.scale(113*v,10*v)
  ctx.globalAlpha=.84*v
  const g=ctx.createRadialGradient(0,0,.1,0,0,1)
  g.addColorStop(0,'#000307');g.addColorStop(1,'#00030700')
  ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2)
  ctx.restore()
}
export function drawPrep(preview,arena,now,guestMissing){
  const portrait=height>=width
  const floor=height*(portrait?.416:.717)
  const span=portrait?width:width*.62
  const center=portrait?width*.5:width*.671
  const scale=Math.min(span/620,(portrait?.273:.435)*height/216)
  ctx.save()
  const shift=height*(portrait?.39:.10)
  ctx.fillStyle='#0c191b'
  ctx.fillRect(0,0,width,height)
  ctx.translate(0,-shift)
  background(arena,now,floor+shift)
  ctx.translate(0,shift)
  const glaze=ctx.createLinearGradient(0,floor-height*.05,0,floor+height*.19)
  glaze.addColorStop(0,'#07141600');glaze.addColorStop(.74,'#061114d9');glaze.addColorStop(1,'#061114')
  ctx.fillStyle=glaze;ctx.fillRect(0,0,width,height)
  for(let i=0;i<2;i++){
    ctx.save()
    ctx.translate(center+(i?1:-1)*span*.234,floor)
    ctx.scale(scale,scale)
    const f=preview.fighters[i];f.x=0
    if(guestMissing&&i)ctx.globalAlpha=.25
    shadow(f)
    drawFighter(ctx,f,i,now*.06,{lite:low||userLite})
    ctx.restore()
  }
  ctx.restore()
  weather(arena,now,true)
}
export function drawFight(state,arena,now,dt){
  if(!width||!height)return
  if(!userLite&&!low){
    slow=clamp(slow+(dt>32?2:-.45),0,100)
    if(slow>80){low=true;resize()}
  }
  const [a,b]=state.fighters
  const space=Math.abs(a.x-b.x)
  const desired=Math.min(height/520,width/Math.max(900,space+336))
  // Ease the framing in, but never let a sudden knockback leave the screen.
  if(!zoom)zoom=desired
  zoom=Math.min(zoom+(desired-zoom)*(1-Math.exp(-dt/155)),width/(space+262))
  const half=width/zoom*.5
  const mid=(a.x+b.x)/2
  const border=Math.max(0,720-half)
  const target=clamp(mid,600-border,600+border)
  camera+=(target-camera)*(1-Math.exp(-dt/90))
  const pad=Math.max(0,half-space/2-126)
  camera=clamp(camera,mid-pad,mid+pad)
  const floor=height*.816
  ctx.save()
  background(arena,now,floor,clamp((600-camera)/950,-.46,.46))
  if(awardFlash(state) && !userLite){
    ctx.fillStyle='#ffe9be26';ctx.fillRect(0,0,width,height)
  }
  ctx.translate(width/2,floor)
  ctx.scale(zoom,zoom)
  if( !userLite && quake>.25 ){
    ctx.translate(Math.sin(now*.17)*quake,Math.cos(now*.26)*quake*.52)
    quake*=Math.pow(.72,dt/16.667)
  }
  ctx.translate(-camera,0)
  shadow(a);shadow(b)
  const lite=low||userLite
  const first=a.active&&!b.active?1:0
  drawFighter(ctx,state.fighters[first],first,state.tick,{lite})
  drawFighter(ctx,state.fighters[1-first],1-first,state.tick,{lite})
  drawEffects(ctx,state,lite)
  ctx.restore()
  weather(arena,now,true)
}
function awardFlash(s){
  const e=s.events[s.events.length-1]
  return e?.type==='hit' && e.knock && s.tick-e.tick<2
}
