import test from 'node:test';import assert from 'node:assert/strict';import {E} from './engine.js';
const arena=(id='boxing')=>{const s=E.create(id);s.phase='fight';s.players[0].x=500;s.players[1].x=580;return s;};
test('12 mirrored loadouts produce damage without invalid state',()=>{assert.equal(E.weapons.length,12);for(const w of E.weapons){const s=arena(w.id);for(let i=0;i<100;i++)E.tick(s,[{heavy:i===0},{}]);assert.ok(s.players[1].hp<E.HP,w.id);}});
test('heavy hits break depleted guard and knock down',()=>{const s=arena();s.players[1].guard=10;for(let i=0;i<30;i++)E.tick(s,[{heavy:i===0},{block:true}]);assert.ok(s.players[1].hp<E.HP);assert.ok(s.players[1].down>0);});
test('timed parry prevents damage',()=>{const s=arena();for(let i=0;i<13;i++)E.tick(s,[{light:i===0},{block:i>=4}]);assert.equal(s.players[1].hp,E.HP);assert.ok(s.players[0].stun>0);});
test('out of range misses and stamina gates attacks',()=>{const s=arena();s.players[1].x=1100;for(let i=0;i<50;i++)E.tick(s,[{heavy:i===0},{}]);assert.equal(s.players[1].hp,E.HP);s.players[0].stamina=0;E.tick(s,[{heavy:true},{}]);assert.equal(s.players[0].attack,null);});
test('bot duels remain bounded and finite for all loadouts',()=>{for(const w of E.weapons){const s=E.create(w.id);for(let i=0;i<10000;i++){E.tick(s,[E.bot(s,0),E.bot(s,1)]);assert.ok(s.players.every(p=>Number.isFinite(p.x)&&p.x>=52&&p.x<=1228&&p.hp>=0&&p.guard>=0&&p.stamina>=0));if(s.phase==='match')break;}}});

test('jump follows gravity and returns exactly to ground',()=>{const s=arena();s.players[1].x=1100;let top=E.G;for(let i=0;i<80;i++){E.tick(s,[{jump:i===0,move:1},{}]);top=Math.min(top,s.players[0].y);}assert.ok(top<E.G-100);assert.equal(s.players[0].y,E.G);assert.equal(s.players[0].vy,0);assert.equal(s.players[0].jumpFlip,false);});

test('idle fighter stays stationary even when opponent walks into contact',()=>{const s=arena();s.players[0].x=500;s.players[1].x=630;for(let i=0;i<120;i++)E.tick(s,[{}, {move:-1}]);assert.equal(s.players[0].x,500);assert.ok(s.players[1].x>=572-1e-8);});
test('releasing direction stops grounded fighter immediately',()=>{const s=arena();s.players[1].x=1100;for(let i=0;i<12;i++)E.tick(s,[{move:1},{}]);const x=s.players[0].x;for(let i=0;i<60;i++)E.tick(s,[{},{}]);assert.equal(s.players[0].x,x);assert.equal(s.players[0].vx,0);});
