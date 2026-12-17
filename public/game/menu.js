import {icon,tool,brush} from './icons.js'
export const names=['Ронин','Лиса','Они','Ворон']
export const options={
  hero:['Боец','mask',names,['Баланс силы и скорости','Быстрые шаги, лёгкая броня','Сильные удары, крепкая броня','Быстро накапливает магию']],
  weapon:['Оружие','blade',['Катана','Парные клинки','Копьё','Тяжёлый меч'],['Средняя дистанция','Короткие быстрые серии','Самая большая дальность','Мощный удар, долгий замах']],
  magic:['Магия','fire',['Пламя','Лёд','Гром'],['Сбивает с ног','Замораживает противника','Пробивает блок']],
  star:['Сюрикен','star',['Одиночный','Веер','Тяжёлый'],['Один быстрый бросок','Три лезвия на разной высоте','Опрокидывает при попадании']],
  level:['Сложность','oni',['Новичок','Боец','Мастер'],['Спокойная тренировка','Обычная реакция','Быстрая реакция и контратаки']],
  arena:['Арена','map',['Лунный храм','Горящая цитадель','Снежный перевал'],[]]
}
export function setup(cfg,room){
  const online=!!room
  return `<header>${tool('exit','Выйти','close')}${online?`<button data-do="copy" aria-label="Скопировать код" class="room">${room.code}${icon('copy')}</button>${tool('share','Поделиться ссылкой')}`:'<b>Против бота</b>'}</header>
  <div id="gear">${Object.entries(options).filter(([k])=>k!=='arena'&&(!online||k!=='level')).map(([k,[n,i,list]])=>`<button data-do="pick" data-key="${k}" class="pick">${icon(i)}<span class="val"><small>${n}</small>${list[cfg[k]]}</span></button>`).join('')}</div>
  <button id="map" data-do="pick" data-key="arena" ${room?.side?'disabled':''}>${icon('map')}${options.arena[2][cfg.arena]}${room?.side?'':'<span>‹ ›</span>'}</button>
  <div id="fighters"><b></b><b></b></div>
  <div id="go"><p></p>${brush('ready',online?'Я готов':'Начать бой','duel',true)}</div>`
}
export function choices(k,selected){
 const [,,list,tips]=options[k]
 return list.map((name,i)=>`<button class="opt ${selected===i?'active':''}" data-do="choose" data-key="${k}" data-val="${i}"><span>${name}${tips[i]?`<small>${tips[i]}</small>`:''}</span>${selected===i?icon('check'):''}</button>`).join('')
}
export function help(){
 return '<div class="tips">'+[
   ['controls','Стик · WASD','Вверх — прыжок, по диагонали — сальто.'],
   ['blade','Оружие · J','Три удара подряд дают серию.'],
   ['kick','Нога · K','Вниз и удар — подсечка.'],
   ['shield','Блок · L','Зажми для защиты. В момент удара — парирование.'],
   ['roll','Перекат · I','Выбери направление стиком.'],
   ['star','Сюрикен · O','Три броска за раунд.'],
   ['fire','Магия · U','Нужно 60 энергии. Шкала под здоровьем.'],
   ['duel','Выпад и пробитие','Вперёд и оружие — выпад, назад и оружие — пробитие.']
 ].map(([i,n,s])=>`<div>${icon(i)}<span><strong>${n}</strong>${s}</span></div>`).join('')+'</div>'
}
