import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
test('standalone browser script compiles and contains current engine',()=>{const page=readFileSync('docs/index.html','utf8'),core=readFileSync('engine.js','utf8').replace('export const E=','const E=');assert.ok(page.includes(core));const script=page.match(/<script>([\s\S]*?)<\/script>/)[1];assert.doesNotThrow(()=>new vm.Script(script));});

test('GitHub Pages root and docs contain exactly the same playable HTML',()=>{const root=readFileSync('index.html','utf8'),docs=readFileSync('docs/index.html','utf8');assert.equal(root,docs);assert.match(root,/<canvas id="scene"/);assert.match(root,/<button id="solo"/);assert.equal(readFileSync('.nojekyll','utf8'),'');assert.equal(readFileSync('docs/.nojekyll','utf8'),'');});

test('browser script initializes, selects weapon and renders bot match frames in DOM smoke harness',()=>{
 const page=readFileSync('index.html','utf8'),script=page.match(/<script>([\s\S]*?)<\/script>/)[1],ids=new Map(),buttons=[];
 function elem(){return {style:{},hidden:false,disabled:false,dataset:{},classList:{add(){},remove(){}},append(){},replaceChildren(){},setAttribute(){},setPointerCapture(){},releasePointerCapture(){},getBoundingClientRect(){return {left:0,top:0,width:100,height:100};}};}
 for(const match of page.matchAll(/\bid="([^"]+)"/g)){assert.ok(!ids.has(match[1]),'duplicate id '+match[1]);ids.set(match[1],elem());}
 for(const match of page.matchAll(/data-control="([^"]+)"/g)){const b=elem();b.dataset.control=match[1];buttons.push(b);}
 const noop=()=>{},gradient={addColorStop:noop};
 const ctx=new Proxy({}, {get(target,k){return target[k]??(k==='createLinearGradient'||k==='createRadialGradient'?()=>gradient:noop);}});
 ids.get('scene').getContext=()=>ctx;
 let callback;const listeners={};const document={hidden:false,getElementById:id=>ids.get(id),createElement:elem,querySelectorAll:s=>s==='[data-control]'?buttons:[],addEventListener:noop};
 const sandbox={document,window:{scrollTo:noop},location:{href:'https://enaclee.github.io/tank/',hostname:'enaclee.github.io',protocol:'https:'},URL,Math,clearInterval:noop,clearTimeout:noop,setInterval:noop,setTimeout:noop,performance:{now:()=>0},requestAnimationFrame:cb=>callback=cb,addEventListener:(k,fn)=>listeners[k]=fn,console};
 vm.runInNewContext(script,sandbox);assert.equal(typeof ids.get('solo').onclick,'function');assert.equal(ids.get('create').disabled,true);ids.get('solo').onclick();assert.equal(ids.get('game').hidden,false);assert.equal(ids.get('menu').hidden,true);
 for(let i=1;i<=180;i++)callback(i*1000/60);assert.equal(ids.get('name0').textContent,'ТЫ');assert.equal(ids.get('name1').textContent,'БОТ');assert.match(ids.get('hp0').style.width,/%$/);
 listeners.keydown({code:'KeyD',preventDefault:noop});for(let i=181;i<=250;i++)callback(i*1000/60);listeners.keyup({code:'KeyD'});const stick=ids.get('stick'),knob=ids.get('stickKnob');const pointer={pointerId:17,clientX:86,clientY:50,preventDefault:noop,pointerType:'touch'};stick.onpointerdown(pointer);assert.notEqual(knob.style.transform,'translate(0px,0px)');listeners.pointercancel(pointer);assert.equal(knob.style.transform,'translate(0px,0px)');stick.onpointerdown(pointer);listeners.blur();assert.equal(knob.style.transform,'translate(0px,0px)');ids.get('exit').onclick();assert.equal(ids.get('menu').hidden,false);
});

test('landscape fallback and adaptive rendering shipped in both entrypoints',()=>{const page=readFileSync('index.html','utf8');assert.match(page,/rotate\(90deg\)/);assert.match(page,/orientation\?\.lock\?\.\('landscape'\)/);assert.match(page,/function visualState\(/);assert.match(page,/function ik\(/);});
