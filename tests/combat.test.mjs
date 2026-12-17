import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch, step, botInput, INPUT} from '../public/game/engine.js';
const {LEFT, RIGHT, JUMP, DOWN, ATTACK, KICK, BLOCK, ROLL, MAGIC, STAR} = INPUT;

function advance(s, frames, mask0 = 0, mask1 = 0) {
  for (let i = 0; i < frames; i++) step(s, mask0, mask1);
  return s;
}

function fight(gap = 140, cfg0, cfg1) {
  const s = createMatch(cfg0, cfg1);
  advance(s, s.wait);
  s.fighters[0].x = 600 - gap / 2;
  s.fighters[1].x = 600 + gap / 2;
  return s;
}

const seen = (s, type) => s.events.some(e => e.type === type);
const json = s => JSON.parse(JSON.stringify(s));

test('intro holds position, queues a late tap and filters invalid gear', () => {
  const s = createMatch({hero: -1, weapon: 3, magic: 7, star: 0.1}, null);
  const a = s.fighters[0];
  assert.deepEqual([a.hero, a.weapon, a.magic, a.star], [0, 3, 0, 0]);
  advance(s, s.wait - 3, RIGHT);
  assert.equal(a.x, 380);
  step(s, RIGHT | ATTACK);
  advance(s, 2);
  assert.equal(s.phase, 'fight');
  assert.equal(s.time, 5940);
  step(s);
  assert.equal(a.action, 'thrust');
});

test('movement accelerates, bodies separate symmetrically and stay inside the stage', () => {
  const s = fight(350);
  const [a, b] = s.fighters;
  step(s, RIGHT, LEFT);
  const slow = a.vx;
  advance(s, 7, RIGHT, LEFT);
  assert.ok(a.vx > slow);
  assert.equal(a.vx, -b.vx);
  advance(s, 100, RIGHT, LEFT);
  assert.equal(b.x - a.x, 70);
  assert.equal(a.x + b.x, 1200);
  advance(s, 300, LEFT, RIGHT);
  assert.deepEqual([a.x, b.x], [54, 1146]);
});

test('flip travels over rival, completes a ballistic arc and turns on landing', () => {
  const s = fight(135);
  const [a, b] = s.fighters;
  step(s, RIGHT | JUMP);
  assert.equal(a.action, 'flip');
  advance(s, 21);
  assert.ok(a.y > 160 && a.y < 170);
  advance(s, 23);
  assert.equal(a.y, 0);
  assert.equal(a.action, 'land');
  advance(s, 8);
  assert.ok(a.x > b.x);
  assert.deepEqual([a.dir, b.dir], [-1, 1]);
  assert.ok(seen(s, 'land'));
});

test('roll passes through a slash and switches sides, cooldown prevents chaining immediately', () => {
  const s = fight(115);
  const [a, b] = s.fighters;
  step(s, RIGHT | ROLL, ATTACK);
  advance(s, 31);
  assert.ok(a.x > b.x);
  assert.equal(a.hp, 100);
  step(s, ROLL);
  assert.notEqual(a.action, 'roll');
  advance(s, 16);
  step(s, ROLL);
  assert.equal(a.action, 'roll');
});

test('attack selection and distinct hurt boxes apply to high, low and aerial strikes', () => {
  for (const [command, expected] of [[ATTACK,'slash'],[ATTACK | LEFT,'heavy'],
    [ATTACK | RIGHT,'thrust'],[KICK,'kick'],[ATTACK | DOWN,'sweep'],[KICK | DOWN,'sweep']]) {
    const s = fight();
    step(s, command);
    assert.equal(s.fighters[0].action, expected);
    advance(s, 27);
    assert.ok(s.fighters[1].hp < 100);
  }
  for (const [command, expected] of [[ATTACK, 'dive'], [KICK, 'fly']]) {
    const s = fight();
    step(s, JUMP);
    advance(s, 20);
    step(s, command);
    assert.equal(s.fighters[0].action, expected);
    advance(s, 15);
    assert.ok(s.fighters[1].hp < 100);
  }
  for (const [command, evade] of [[KICK, DOWN], [ATTACK | RIGHT, DOWN], [KICK | DOWN, JUMP]]) {
    const s = fight();
    advance(s, 30, command, evade);
    assert.equal(s.fighters[1].hp, 100);
  }
  const tooFar = fight(550);
  advance(tooFar, 30, ATTACK);
  assert.equal(tooFar.fighters[1].hp, 100);
});

test('holding a button is one attack, timed taps during hit-stop chain into an overhead', () => {
  const held = fight();
  advance(held, 100, ATTACK);
  const s = fight();
  const [a,b] = s.fighters;
  step(s, ATTACK);
  advance(s, 11);
  assert.equal(held.fighters[1].hp, b.hp);
  assert.ok(s.freeze > 0);
  const clock = s.time;
  step(s, ATTACK);
  assert.equal(s.time, clock);
  advance(s, 19);
  assert.equal(a.chain, 2);
  step(s, ATTACK);
  advance(s, 34);
  assert.equal(a.action, 'heavy');
  assert.equal(a.chain, 3);
  assert.equal(a.combo, 3);
  assert.equal(b.action, 'down');
  assert.ok(b.hp < held.fighters[1].hp);
  advance(s, 45);
  assert.equal(b.action, 'rise');
  advance(s, 25);
  assert.equal(b.action, 'idle');
});

test('low guard, standard guard, a guard break and a precisely timed parry differ', () => {
  const guard = advance(fight(), 18, ATTACK, BLOCK);
  assert.ok(seen(guard, 'block'));
  assert.ok(guard.fighters[1].hp > 99);
  const low = advance(fight(), 20, DOWN | KICK, DOWN | BLOCK);
  assert.ok(seen(low, 'block'));
  const sweep = advance(fight(), 20, DOWN | KICK, BLOCK);
  assert.equal(sweep.fighters[1].action, 'down');
  const breaker = advance(fight(), 26, LEFT | ATTACK, BLOCK);
  assert.ok(seen(breaker, 'break'));
  assert.ok(breaker.fighters[1].hp < guard.fighters[1].hp);
  const parry = advance(fight(), 10, ATTACK);
  advance(parry, 3, 0, BLOCK);
  assert.ok(seen(parry, 'parry'));
  assert.equal(parry.fighters[1].hp, 100);
  assert.equal(parry.fighters[0].action, 'hit');
});

test('spear reaches further, dual blades recover sooner, committed heavy blade trades through a light attack', () => {
  const spear = advance(fight(250, {weapon: 2}), 23, ATTACK);
  const dual = advance(fight(250, {weapon: 1}), 23, ATTACK);
  assert.ok(spear.fighters[1].hp < dual.fighters[1].hp);
  assert.ok(dual.fighters[0].duration < spear.fighters[0].duration);
  const trade = advance(fight(130, {weapon: 3}), 24, ATTACK, ATTACK);
  assert.ok(trade.fighters.every(f => f.hp < 100));
});

test('simultaneous hits, including double knockouts, are resolved without host priority', () => {
  const s = advance(fight(), 16, ATTACK, ATTACK);
  assert.equal(s.fighters[0].hp, s.fighters[1].hp);
  assert.equal(s.fighters[0].combo, s.fighters[1].combo);
  assert.equal(s.events.filter(e => e.type === 'hit').length, 2);
  const tie = fight();
  tie.fighters.forEach(f => f.hp = 1);
  advance(tie, 13, ATTACK, ATTACK);
  assert.equal(tie.phase, 'round');
  assert.equal(tie.winner, -1);
  assert.deepEqual(tie.wins, [0, 0]);
  assert.ok(tie.fighters.every(f => f.action === 'ko'));
  advance(tie, tie.wait);
  assert.equal(tie.round, 2);
  assert.equal(tie.phase, 'intro');
});

test('fire knocks down, ice immobilizes, thunder breaks guard, magic consumes energy only on release', () => {
  for (let magic = 0; magic < 3; magic++) {
    const s = fight(365, {magic});
    const [a,b] = s.fighters;
    const defend = magic === 2 ? BLOCK : 0;
    advance(s, 23, MAGIC, defend);
    assert.ok(a.energy >= 60);
    assert.equal(s.shots.length, 0);
    step(s, 0, defend);
    assert.ok(a.energy < 2);
    assert.equal(s.shots[0].kind, magic);
    advance(s, 24, 0, defend);
    if (magic === 0) assert.equal(b.action, 'down');
    else if (magic === 1) assert.equal(b.action, 'frozen');
    else assert.ok(seen(s, 'break'));
    advance(s, 45);
    step(s, MAGIC);
    assert.notEqual(a.action, 'cast');
  }
  const interrupted = advance(fight(), 20, MAGIC, ATTACK);
  assert.ok(interrupted.fighters[0].energy >= 60);
  assert.equal(interrupted.shots.length, 0);
});

test('shuriken varieties, ducking, limited ammunition and despawn are enforced', () => {
  for (let star = 0; star < 3; star++) {
    const s = advance(fight(400, {star}), 13, STAR);
    assert.equal(s.shots.length, star === 1 ? 3 : 1);
    assert.equal(s.fighters[0].ammo, 2);
    advance(s, 28);
    assert.ok(s.fighters[1].hp < 100);
    if (star === 2) assert.equal(s.fighters[1].action, 'down');
    advance(s, 110);
    assert.equal(s.shots.length, 0);
  }
  const s = fight(400);
  for (let i = 0; i < 3; i++) {
    step(s, STAR, DOWN);
    advance(s, 55, 0, DOWN);
  }
  assert.equal(s.fighters[1].hp, 100);
  assert.equal(s.fighters[0].ammo, 0);
  step(s, STAR);
  assert.notEqual(s.fighters[0].action, 'throw');
});

test('timeout awards the round to the healthier fighter, equipment survives a reset, two wins end a match', () => {
  const s = fight(130, {hero: 3, weapon: 2, magic: 1, star: 2});
  s.fighters[0].ammo = 1;
  s.fighters[1].hp = 99;
  s.time = 1;
  step(s);
  assert.equal(s.winner, 0);
  assert.deepEqual(s.wins, [1, 0]);
  advance(s, s.wait);
  assert.equal(s.phase, 'intro');
  const a = s.fighters[0];
  assert.deepEqual([a.hero,a.weapon,a.magic,a.star,a.ammo,a.energy], [3,2,1,2,3,60]);
  advance(s, s.wait);
  s.fighters[1].hp = 1;
  advance(s, 70, MAGIC);
  assert.equal(s.fighters[1].action, 'ko');
  advance(s, s.wait);
  assert.equal(s.phase, 'over');
  assert.deepEqual(s.wins, [2,0]);
  const final = JSON.stringify(s);
  step(s, ATTACK, ATTACK);
  assert.equal(JSON.stringify(s), final);
});

test('a guest resuming from serialized snapshots sees identical physics for the same inputs', () => {
  const host = createMatch({hero:1,weapon:3,star:1}, {hero:2,weapon:1,magic:1});
  let guest = json(host);
  for (let i = 0; i < 4500; i++) {
    const a = botInput(host, 0, 2), b = botInput(host, 1, 1);
    assert.equal(botInput(host, 0, 2), a);
    step(host, a, b);
    step(guest, a, b);
    if (i % 37 === 0) {
      assert.deepEqual(json(host), json(guest));
      guest = json(host);
    }
  }
});

test('all 144 loadouts complete bot duels across three difficulties without impossible states', () => {
  let matches = 0;
  for (let hero = 0; hero < 4; hero++) for (let weapon = 0; weapon < 4; weapon++) {
    for (let magic = 0; magic < 3; magic++) for (let star = 0; star < 3; star++) {
      const s = createMatch({hero, weapon, magic, star},
        {hero: 3 - hero, weapon: (weapon + star + 1) % 4, magic: star, star: magic});
      const level = matches % 3;
      while (s.phase !== 'over' && s.tick < 30000) {
        step(s, botInput(s, 0, level), botInput(s, 1, level));
        if (s.tick % 60 === 0) {
          for (const f of s.fighters) {
            assert.ok(f.hp >= 0 && f.hp <= 100 && f.ammo >= 0 && f.ammo <= 3);
            assert.ok(f.energy >= 0 && f.energy <= 100);
            assert.ok(f.x >= 54 && f.x <= 1146 && f.y >= 0 && f.y < 250);
          }
          assert.ok(s.events.length <= 8 && s.events.every(e => s.tick - e.tick <= 22));
          assert.ok(JSON.stringify(s).length < 8000);
        }
      }
      assert.equal(s.phase, 'over');
      assert.equal(s.wins[s.winner], 2);
      matches++;
    }
  }
  assert.equal(matches, 144);
});


test('mirroring both input tracks across the arena preserves damage and wall collisions', () => {
  const mirror = n => (n & ~(LEFT | RIGHT)) | ((n & RIGHT) >> 1) | ((n & LEFT) << 1);
  // These tracks include both fighters reaching a wall on the same frame
  // as a roll loses its invulnerability. Neither side gets a corner advantage.
  for (const i of [0, 1, 2, 44, 129, 151, 166]) {
    const a = {hero: i % 4, weapon: (i >> 2) % 4, magic: i % 3, star: i % 3};
    const b = {hero: (i >> 4) % 4, weapon: (i >> 3) % 4, magic: (i + 2) % 3, star: (i + 1) % 3};
    const s = createMatch(a, b), t = createMatch(b, a);
    while (s.phase !== 'over' && s.tick < 30000) {
      const m = botInput(s, 0, i % 3), n = botInput(s, 1, i % 3);
      step(s, m, n);
      step(t, mirror(n), mirror(m));
      for (let j = 0; j < 2; j++) {
        const f = s.fighters[j], g = t.fighters[1 - j];
        assert.equal(f.x + g.x, 1200);
        assert.equal(f.action, g.action);
        assert.equal(f.hp, g.hp);
      }
    }
    assert.equal(s.phase, 'over');
    assert.equal(s.winner, 1 - t.winner);
  }
});

