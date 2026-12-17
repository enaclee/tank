import {icon,tool,brush} from '../public/game/icons.js'
export const title = 'KAGE — Битва теней'
export const description = 'Силуэтный файтинг для двоих. Создай лобби, пригласи друга по коду или сразись с ботом.'
export const shell = `
<div id="scene" data-screen="home">
  <div id="cover"></div>
  <canvas id="stage" aria-hidden="true"></canvas>
  <section id="home" aria-label="Главное меню">
    <div class="menu">
      <h1><img alt="KAGE" src="/game/art/kage.webp" draggable="false"><span>Битва теней</span></h1>
      <nav aria-label="Играть">
        ${brush('create','Создать лобби','duel',true)}
        ${brush('join','Войти по коду','gate')}
        ${brush('bot','Против бота','oni')}
      </nav>
    </div>
    <button class="how" data-do="help">${icon('controls')}Управление</button>
  </section>
  <div id="tools">
    ${tool('sound','Звук')+tool('settings','Настройки')+tool('full','На весь экран')}
  </div>
  <section id="prep" hidden></section>
  <section id="fight" aria-label="Бой" hidden></section>
  <div id="shade" hidden><div id="dialog" role="dialog" aria-modal="true" aria-labelledby="modalTitle"></div></div>
  <div id="notice" role="status" hidden></div>
</div>`
export const documentHTML = `<!doctype html><html lang="ru"><head>
<meta charset="utf-8"><title>${title}</title><meta name="description" content="${description}">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#071010"><meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes"><link rel="icon" href="/favicon.svg"><link rel="apple-touch-icon" href="/game/art/icon-192.png"><link rel="manifest" href="/manifest.webmanifest">
<link rel="stylesheet" href="/game/style.css"><link rel="preload" as="image" href="/game/art/title.webp"></head>
<body><main id="kage">${shell}</main><script type="module" src="/game/main.js?v=2"></script></body></html>`
