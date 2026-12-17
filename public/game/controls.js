import {icon,tool} from './icons.js'
const keys={KeyA:1,ArrowLeft:1,KeyD:2,ArrowRight:2,ArrowUp:4,KeyW:4,Space:4,KeyS:8,ArrowDown:8,KeyJ:16,KeyK:32,KeyL:64,ShiftLeft:64,KeyI:128,KeyU:256,KeyO:512}
const buttons=[
  ['roll','Перекат',128,'I'],['star','Сюрикен',512,'O'],['fire','Магия',256,'U'],
  ['shield','Блок',64,'L'],['kick','Удар ногой',32,'K'],['blade','Атака',16,'J']
]
function meter(n){
  return `<div class="meter team${n}" id="team${n}"><div class="details"><b></b><small></small><i></i><i></i></div>
    <div class="hp"><div class="chip"></div><div class="life"></div></div><div class="charge"><div></div></div>
    <div class="combo"></div></div>`
}
export const hud = `<div id="hud">
  ${meter(0)}<div id="clock"><strong>99</strong><small>Раунд 1</small></div>${meter(1)}
  ${tool('pause','Пауза','pause')}</div>
  <div id="callout" hidden></div>
  <div id="network" hidden>Восстанавливаем связь…</div>
  <div id="pad" aria-label="Движение">
  ${[0,90,180,270].map(deg=>`<div style="transform:rotate(${deg}deg)">${icon('tip')}</div>`).join('')}<b></b></div>
  <div id="actions">${buttons.map(([shape,name,mask,key])=>`<button class="tap" data-mask="${mask}" aria-label="${name}" title="${name} · ${key}">${icon(shape)}<kbd>${key}</kbd>${shape==='star'?'<span id="ammo">3</span>':''}</button>`).join('')}</div>`
export function installControls(active,escape,rotated){
  const pad=document.querySelector('#pad'),knob=pad.querySelector('b')
  const sources=new Map()
  const taps=Array.from(document.querySelectorAll('.tap'))
  let held=0,quick=0,stick=null
  function input(id,mask){
    if(mask) sources.set(id,mask)
    else sources.delete(id)
    let next=0
    for(const n of sources.values())next|=n
    quick |= (next&~held)
    held=next
    for(const button of taps)button.classList.toggle('pressed',!!(held&+button.dataset.mask))
  }
  function reset(){
    held=quick=0
    stick=null
    sources.clear()
    pad.classList.remove('pressed')
    knob.style.transform=''
    taps.forEach(b=>b.classList.remove('pressed'))
  }
  function move(e){
    if(stick!==e.pointerId)return
    const box=pad.getBoundingClientRect()
    let x=e.clientX-box.left-box.width/2,y=e.clientY-box.top-box.height/2
    if(rotated())[x,y]=[y,-x]
    const len=Math.hypot(x,y),range=box.width*.34
    const factor=Math.min(1,range/(len||1))
    knob.style.transform=`translate(${x*factor}px,${y*factor}px)`
    const dx=Math.abs(x)>Math.max(range*.33,len*.37)
    const dy=Math.abs(y)>Math.max(range*.47,len*.56)
    input('pad',(dx?(x>0?2:1):0)|(dy?(y>0?8:4):0))
  }
  function start(e){
    if(!active() || e.button!==0)return
    const b=e.currentTarget
    if(b===pad && stick!==null)return
    e.preventDefault()
    b.setPointerCapture(e.pointerId)
    if(b===pad){stick=e.pointerId;b.classList.add('pressed');move(e)}
    else input(e.pointerId,+b.dataset.mask)
  }
  function release(e){
    if(e.pointerId===stick){
      stick=null;pad.classList.remove('pressed');knob.style.transform='';input('pad',0)
    }else if(sources.has(e.pointerId))input(e.pointerId,0)
  }
  for(const node of [pad,...taps]){
    node.addEventListener('pointerdown',start)
    for(const name of ['pointerup','pointercancel','lostpointercapture'])node.addEventListener(name,release)
  }
  pad.addEventListener('pointermove',move)
  window.addEventListener('blur',reset)
  window.addEventListener('keydown',e=>{
    if(e.code==='Escape' || (e.code==='KeyP' && active())){
      if(!e.repeat) escape()
      return
    }
    if(!keys[e.code]||!active()||e.metaKey||e.ctrlKey||e.altKey)return
    e.preventDefault()
    if(!e.repeat)input(e.code,keys[e.code])
  })
  window.addEventListener('keyup',e=>{if(keys[e.code])input(e.code,0)})
  return {reset,read(){const mask=held|quick;quick=0;return mask}}
}
