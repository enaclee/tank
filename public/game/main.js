import {createMatch,step,botInput} from './engine.js'
import {connect} from './net.js'
import * as art from './stage.js'
import * as sound from "./sound.js?v=2"
import {hud,installControls} from './controls.js'
import {icon,tool,brush} from './icons.js'
import {names,options,choices,setup,help} from './menu.js'
const $=s=>document.querySelector(s), scene=$('#scene'),prep=$('#prep'),fight=$('#fight'),shade=$('#shade'),dialog=$('#dialog')
const cfg={hero:0,weapon:0,magic:0,star:0,level:1,arena:0}
const prefs={sound:true,music:true,lite:false,big:false}
try{
 const saved=JSON.parse(localStorage.kage)
 for(const k in cfg)if(Number.isInteger(saved[k])&&options[k][2][saved[k]])cfg[k]=saved[k]
 for(const k in prefs)if(typeof saved[k]==='boolean')prefs[k]=saved[k]
}catch{}
let mode='home',popup='',room=null,status='',side=0,ready=false,peer=null,preview=null,state=null,game=0
let commands=[],seq=0,seen=0,held=0,remote=0,incoming=[],lastEvent=0,attempt=0,toastTimer,latestPeer=0,guess=0,prevRound='',lastDraw=0
const bot={hero:2,weapon:3,magic:1,star:1}
fight.innerHTML=hud
const controls=installControls(()=>mode==='fight'&&!popup,back,()=>scene.classList.contains('rotated'))
function resize(){
 scene.classList.toggle('rotated',mode==='fight'&&innerHeight>innerWidth)
 art.resize(prefs.lite)
}
function settings(){
 try{localStorage.kage=JSON.stringify({...cfg,...prefs})}catch{}
 sound.configure(prefs.sound,prefs.music)
 scene.classList.toggle('big',prefs.big)
 $('[data-do=sound]').innerHTML=icon(prefs.sound?'sound':'muted')
 resize()
}
function show(next){
 mode=scene.dataset.screen=next
 for(const n of ['home','prep','fight'])$('#'+n).hidden=n!==mode
 $('#tools').hidden=mode==='fight'
 close();controls.reset();resize()
 sound.scene(mode==='fight'?'battle':'menu',cfg.arena)
}
function toast(text){
 const n=$('#notice')
 n.textContent=text;n.hidden=false;clearTimeout(toastTimer)
 toastTimer=setTimeout(()=>n.hidden=true,3200)
}
function modal(id,title,html,locked=false){
 popup=id;controls.reset()
 dialog.className=id==='help'?'wide':''
 dialog.innerHTML=(locked?'':tool('close','Закрыть'))+`<h2 id="modalTitle">${title}</h2>`+html
 shade.hidden=false;dialog.scrollTop=0
 for(const s of ['#home','#prep','#tools','#fight'])$(s).inert=true
}
function close(){
 shade.hidden=true;popup='';dialog.innerHTML=''
 for(const s of ['#home','#prep','#tools','#fight'])$(s).inert=false
}
function back(){
 if(popup==='closed'||popup==='over')return
 if(popup){
   if(popup==='loading')attempt++
   const pausing=mode==='fight'&&popup!=='pause'
   close()
   if(pausing)pause()
   else if(mode==='fight'){sound.scene('battle',cfg.arena);send()}
 }else if(mode==='fight')pause()
 else if(mode==='prep')exit()
}
function pause(){
 if(mode!=='fight'||state.phase==='over')return
 held=0;commands.push([++seq,0]);commands=commands.slice(-18);remote=0
 modal('pause','Пауза',brush('close','Продолжить','play',true)+brush('help','Управление','controls')+brush('settings','Настройки','settings')+brush('exit','Выйти из боя','exit'))
 sound.scene('pause');send()
}
function exit(){
 attempt++;room?.close();room=peer=state=null;side=game=0;ready=false;status=''
 show('home');try{screen.orientation?.unlock?.()}catch{}
}
async function full(toggle=false){
 try{
  if(document.fullscreenElement||document.webkitFullscreenElement){
    if(toggle){await (document.exitFullscreen||document.webkitExitFullscreen).call(document);return}
  }else{
    const d=document.documentElement,fn=d.requestFullscreen||d.webkitRequestFullscreen
    if(!fn)throw Error()
    await fn.call(d)
  }
  try{await screen.orientation?.lock?.('landscape')}catch{}
 }catch{if(toggle)toast('Для полного экрана откройте игру через «Поделиться» и «На экран Домой».')}
}
function previous(){
 const opponent=peer?.cfg||bot
 preview=createMatch(side?opponent:cfg,side?cfg:opponent)
}
function enter(){
 ready=false;previous();prep.innerHTML=setup(cfg,room)
 show('prep');updatePrep();send()
}
function updatePrep(){
 if(mode!=='prep')return
 const labels=$('#fighters').children
 for(let i=0;i<2;i++)labels[i].textContent=room&&!peer&&i!==side?'Ждём друга':names[preview.fighters[i].hero]+' · '+(side===i?'Вы':room?'Друг':'Бот')
 const b=$('#go button')
 b.querySelector('span').textContent=room?(ready?'Отменить':'Я готов'):'Начать бой'
 $('#go p').textContent=!room?'До двух побед  ·  99 секунд':status==='retrying'?'Восстанавливаем связь…':!peer?'Отправьте другу код или ссылку':peer.ready&&peer.game===game?'Друг готов к бою':ready?'Ожидаем готовности друга':'Друг выбирает бойца'
}
function join(code=''){
 modal('join','Войти по коду',`<input id="code" maxlength="6" placeholder="КОД ЛОББИ" aria-label="Код лобби" autocomplete="off" autocapitalize="characters" spellcheck="false"><p class="error"></p>${brush('connect','Войти','gate',true)}`)
 $('#code').value=code;$('#code').focus()
}
async function openRoom(code=''){
 const a=++attempt
 modal('loading',code?'Входим в лобби':'Создаём лобби','<p>Подключение…</p>')
 try{
   const link=await connect(code,p=>{if(attempt===a)receive(p)},st=>{
     if(attempt!==a)return
     status=st
     if(st==='closed'){modal('closed','Лобби закрыто','<p>Друг вышел или время соединения истекло.</p>'+brush('exit','В меню','exit',true),true);return}
     updatePrep()
   })
   if(a!==attempt){link.close();return}
   room=link;side=room.side;latestPeer=performance.now();enter()
 }catch(e){
   if(a!==attempt)return
   if(code){join(code);$('.error').textContent=e.message}
   else {close();toast(e.message)}
 }
}
function send(){
 if(!room)return
 const p={game,cfg,ready,paused:mode==='fight'&&!!popup&&popup!=='over'}
 if(side){p.commands=commands;p.mask=held}
 else{p.state=state;p.ack=seen}
 room.send(p)
}
function validCfg(c){return c&&Object.keys(cfg).every(k=>Number.isInteger(c[k])&&options[k][2][c[k]])}
function validState(s){
 return s&&['intro','fight','round','over'].includes(s.phase)&&Number.isSafeInteger(s.tick)&&
 Array.isArray(s.fighters)&&s.fighters.length===2&&s.fighters.every(f=>f&&validCfg({...f,arena:0,level:0})&&
 ['x','y','t','energy','hp','dir','vx','vy','duration','active'].every(k=>Number.isFinite(f[k])))&&
 Array.isArray(s.wins)&&s.wins.length===2&&s.wins.every(n=>[0,1,2].includes(n))&&
 Number.isInteger(s.time)&&Number.isSafeInteger(s.round)&&Array.isArray(s.shots)&&s.shots.every(e=>e&&[0,1,2].includes(e.kind))&&Array.isArray(s.events)&&Array.isArray(s.shots)&&s.shots.length<32&&s.events.length<=8&&
 [...s.shots,...s.events].every(e=>e&&[0,1].includes(e.side)&&Number.isFinite(e.x)&&Number.isFinite(e.y))
}
function receive(p){
 if(!p||!room||!validCfg(p.cfg)||!Number.isSafeInteger(p.game)||p.game<game||p.game>game+1||(!side&&p.game!==game))return
 latestPeer=performance.now()
 const changed=!peer||JSON.stringify(peer.cfg)!==JSON.stringify(p.cfg)
 peer=p
 if(side){
   if(cfg.arena!==p.cfg.arena){
    cfg.arena=p.cfg.arena
    if(mode==='prep')prep.innerHTML=setup(cfg,room)
   }
   if(validState(p.state)){
    if(game<p.game){game=p.game;start(p.state)}
    if(mode==='fight'){
      state=p.state;guess=0
      if(Number.isSafeInteger(p.ack))commands=commands.filter(([n])=>n>p.ack)
    }
   }
 }else if(mode==='fight'&&Array.isArray(p.commands)){
   for(const cmd of p.commands.slice(-18)){
     if(!Array.isArray(cmd))continue
     const [n,mask]=cmd
     if(Number.isSafeInteger(n)&&n>seen&&Number.isInteger(mask)&&mask>=0&&mask<=1023){incoming.push(mask);seen=n}
   }
   incoming=incoming.slice(-18)
 }
 if(mode==='prep'){
   if(changed)previous()
   updatePrep();tryStart()
 }
}
function tryStart(){
 if(room&&(side||!ready||!peer?.ready||peer.game!==game||status==='retrying'))return
 game++;start(createMatch(cfg,room?peer.cfg:bot))
}
function start(match){
 state=match;ready=false;commands=[];incoming=[];seq=seen=remote=held=lastEvent=guess=0;prevRound=''
 art.resetCamera();show('fight');sound.cue('start')
 for(let i=0;i<2;i++){
   $('#team'+i+' b').textContent=names[state.fighters[i].hero]
   $('#team'+i+' small').textContent=i===side?'Вы':room?'Друг':'Бот'
 }
 send()
}
function openSettings(){
 const txt={sound:'Звук',music:'Музыка',lite:'Меньше эффектов',big:'Крупные кнопки'}
 modal('settings','Настройки',Object.keys(txt).map(k=>`<button class="switch" aria-pressed="${prefs[k]}" data-do="pref" data-key="${k}">${txt[k]}<b>${prefs[k]?'ВКЛ':'ВЫКЛ'}</b></button>`).join('')+brush('full','Полный экран','full'))
}
async function share(copy){
 const url=location.origin+'/?room='+room.code
 try{
  if(!copy&&navigator.share){await navigator.share({title:'KAGE',url});return}
  await navigator.clipboard.writeText(copy?room.code:url)
  toast(copy?'Код скопирован':'Ссылка скопирована')
 }catch(e){if(e.name!=='AbortError')toast('Код лобби '+room.code)}
}
document.addEventListener('pointerdown',sound.unlock,{passive:true})
document.addEventListener('keydown',e=>{sound.unlock();if(e.key==='Enter'&&popup==='join')$('[data-do=connect]').click()})
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-do]')
 if(!b)return
 const {do:act,key:k,val}=b.dataset
 sound.cue(act==='close'?'back':'select')
 switch(act){
  case 'create':openRoom();break
  case 'join':join();break
  case 'connect':{
    const c=$('#code').value.trim().toUpperCase()
    if(!/^[A-HJ-NP-Z2-9]{6}$/.test(c)){$('.error').textContent='Введите шесть знаков из приглашения.';return}
    openRoom(c);break
  }
  case 'share':case 'copy':share(act==='copy');break
  case 'bot':case 'again':enter();break
  case 'pick':modal('pick',options[k][0],choices(k,cfg[k]));break
  case 'choose':cfg[k]=+val;settings();enter();break
  case 'ready':
    ready=!ready
    if(ready&&matchMedia('(pointer:coarse)').matches)full()
    send();updatePrep();tryStart();break
  case 'help':modal('help','Управление',help());break
  case 'settings':openSettings();break
  case 'pref':prefs[k]=!prefs[k];settings();openSettings();break
  case 'sound':prefs.sound=!prefs.sound;settings();break
  case 'full':full(true);break
  case 'pause':pause();break
  case 'exit':exit();break
  case 'close':back();break
 }
})
const bars=[0,1].map(i=>{
 const el=$('#team'+i)
 return ['.life','.chip','.charge div','.combo','.details i:first-of-type','.details i:last-of-type'].map(q=>el.querySelector(q))
})
const put=(el,v)=>{if(el.textContent!==String(v))el.textContent=v}
function paintHud(){
 const s=state
 for(let i=0;i<2;i++){
  const f=s.fighters[i],[hp,lag,energy,combo,p1,p2]=bars[i]
  hp.style.transform=lag.style.transform=`scaleX(${f.hp/100})`
  energy.style.transform=`scaleX(${f.energy/100})`
  energy.parentElement.classList.toggle('charged',f.energy>=60)
  p1.classList.toggle('won',s.wins[i]>0);p2.classList.toggle('won',s.wins[i]>1)
  put(combo,f.combo>=2?'Серия ×'+f.combo:'')
 }
 const f=s.fighters[side]
 put($('#ammo'),f.ammo);$('#ammo').parentElement.classList.toggle('spent',!f.ammo)
 $('[data-mask="256"]').classList.toggle('charged',f.energy>=60)
 put($('#clock strong'),Math.ceil(s.time/60));put($('#clock small'),'Раунд '+s.round)
 const call=s.phase==='intro'?(s.wait<32?'Бой!':'Раунд '+s.round):s.phase==='round'&&s.wait<100?(s.winner<0?'Ничья':s.winner===side?'Раунд за вами':'Раунд проигран'):''
 $('#callout').hidden=!call;put($('#callout'),call)
 if(call&&call!==prevRound)sound.cue('round')
 prevRound=call
 for(const e of s.events)if(e.id>lastEvent){
   lastEvent=e.id;sound.effect(e)
   if(e.type==='hit'||e.type==='break')art.shake(e.knock)
 }
 if(s.phase==='over'&&popup!=='over'&&popup!=='closed'){
   const win=s.winner===side
   sound.scene('pause');sound.cue(win?'victory':'defeat')
   modal('over',win?'Победа':'Поражение',`<p>${s.wins[0]} — ${s.wins[1]}</p>`+brush('again',room?'В лобби':'Ещё бой','duel',true)+brush('exit','В меню','exit'),true)
 }
}
let last=0,acc=0
function frame(t){
 requestAnimationFrame(frame)
 const dt=Math.max(0,Math.min(100,t-last));last=t
 if(mode!=='fight'){
   if(t-lastDraw<(mode==='home'?33:20))return
   lastDraw=t
   if(mode==='home')art.drawHome(t)
   else art.drawPrep(preview,cfg.arena,t,room&&!peer)
   return
 }
 const lost=room&&(t-latestPeer>2200||status==='retrying')
 const paused=room&&peer?.paused
 $('#network').hidden=!(lost||paused)
 put($('#network'),lost?'Восстанавливаем связь…':'Друг на паузе')
 const running=!popup&&!lost&&!paused
 acc=running?acc+dt:0
 while(acc>=1000/60){
   acc-=1000/60
   const mask=controls.read()
   if(side){
     if(mask!==held){held=mask;commands.push([++seq,mask]);commands=commands.slice(-18)}
     // Limited prediction between authoritative snapshots. Only the host ends a round.
     if(guess<10&&state.phase==='fight'&&state.time>12){
       step(state,state.fighters[0].prev,mask);guess++
     }
   }else{
     if(incoming.length)remote=incoming.shift()
     step(state,mask,room?remote:botInput(state,1,cfg.level))
   }
 }
 send();paintHud();art.drawFight(state,cfg.arena,t,dt)
}
window.addEventListener('resize',resize)
document.addEventListener('visibilitychange',()=>{last=performance.now();if(document.hidden&&mode==='fight'&&!popup)pause()})
settings();show('home');requestAnimationFrame(frame)
const invite=new URL(location.href).searchParams.get('room')
if(invite&&/^[A-HJ-NP-Z2-9]{6}$/.test(invite)){history.replaceState(null,'',location.pathname);join(invite)}
setTimeout(()=>[0,1,2].forEach(art.preload),500)
