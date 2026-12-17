// Fixed 60 Hz simulation. All authoritative combat state is plain JSON.
// Distances use a 1200-unit stage, with the ground at y=0 and up positive.
export const INPUT = Object.freeze({
  LEFT: 1, RIGHT: 2, JUMP: 4, DOWN: 8, ATTACK: 16, KICK: 32,
  BLOCK: 64, ROLL: 128, MAGIC: 256, STAR: 512,
});
const {LEFT, RIGHT, JUMP, DOWN, ATTACK, KICK, BLOCK, ROLL, MAGIC, STAR} = INPUT;
const MOVE = LEFT | RIGHT | DOWN;
const TAPS = JUMP | ATTACK | KICK | ROLL | MAGIC | STAR;
const GRAVITY = 0.65, LIMIT = 54, ROUND_TICKS = 99 * 60;
const DAMAGE_SCALE = 0.78;
const HEROES = [
  {speed: 1,    damage: 1,    taken: 1,    mana: 1},
  {speed: 1.17, damage: 0.98, taken: 1.02, mana: 1},
  {speed: 0.87, damage: 1.04, taken: 0.96, mana: 0.9},
  {speed: 1,    damage: 0.97, taken: 1.01, mana: 1.48},
];
const WEAPONS = [
  {reach: 202, damage: 5.5, wind: 0,  recovery: 0},
  {reach: 152, damage: 5.3, wind: -1, recovery: -5},
  {reach: 246, damage: 5.8, wind: 1,  recovery: 1},
  {reach: 213, damage: 7.5, wind: 4,  recovery: 4},
];
// Attack windows in frames. Bladed attacks also use the weapon's timing.
const MOVES = {
  slash:  {active: 11, duration: 31, blade: true},
  thrust: {active: 14, duration: 39, blade: true},
  heavy:  {active: 22, duration: 50, blade: true},
  kick:   {active: 9, duration: 29},
  sweep:  {active: 14, duration: 41},
  dive:   {active: 6, duration: 45},
  fly:    {active: 6, duration: 45},
  cast:   {active: 23, duration: 51},
  throw:  {active: 12, duration: 35},
};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// Nearest hundredth, ties away from zero. Mirroring a velocity must
// mirror its quantized value even at exact half steps.
const round = x => Math.sign(x) * Math.round(Math.abs(x) * 100 + 1e-8) / 100;
const option = (n, max) => Number.isInteger(n) && n >= 0 && n <= max ? n : 0;
const horizontal = mask => Number(!!(mask & RIGHT)) - Number(!!(mask & LEFT));
const toward = (f, foe) => Math.sign(foe.x - f.x) || f.dir;
const ready = a => a === 'idle' || a === 'walk' || a === 'crouch' || a === 'block';
const leaping = a => a === 'jump' || a === 'flip';
const airborneAttack = a => a === 'dive' || a === 'fly';
const immune = f => f.action === 'down' || f.action === 'rise' ||
  (f.action === 'roll' && f.t >= 4 && f.t < 20);
const low = f => f.low || f.action === 'crouch' || f.action === 'sweep' || f.action === 'roll';
const gain = (f, n) => { f.energy = Math.min(100, Math.round((f.energy + n * HEROES[f.hero].mana) * 1000) / 1000); };

function fighter(side, cfg = {}) {
  const dir = 1 - 2 * side;
  return {
    side, hero: option(cfg?.hero, 3), weapon: option(cfg?.weapon, 3),
    magic: option(cfg?.magic, 2), star: option(cfg?.star, 2),
    x: 600 - 220 * dir, y: 0, vx: 0, vy: 0, dir,
    hp: 100, energy: 60, ammo: 3,
    action: 'idle', t: 0, duration: 0, active: 0,
    low: false, parry: 0, guardCD: 0, rollCD: 0, connected: false,
    combo: 0, comboLife: 0, chain: 0, prev: 0, buffer: 0, ttl: 0,
  };
}

export function createMatch(loadout0, loadout1) {
  return {
    tick: 0, phase: 'intro', wait: 105, round: 1, time: ROUND_TICKS,
    wins: [0, 0], winner: -1, fighters: [fighter(0, loadout0), fighter(1, loadout1)],
    shots: [], events: [], freeze: 0, serial: 0,
  };
}

function event(s, f, type, x = f.x, y = f.y, extra) {
  s.events.push({id: ++s.serial, side: f.side, type, tick: s.tick, dir: f.dir,
    move: f.action, x: Math.round(x), y: Math.round(y), ...extra});
  if (s.events.length > 8) s.events.shift();
}

function act(f, action, duration = 0, active = 0) {
  f.action = action;
  f.t = 0;
  f.duration = duration;
  f.active = active;
  f.chain = f.parry = 0;
  f.connected = f.low = false;
}

function attack(f, name, chain = 0) {
  const m = MOVES[name], w = WEAPONS[f.weapon];
  const bonus = name === 'thrust' && f.weapon === 2 ? 3 : chain === 3 ? 5 : 0;
  const active = m.active + (m.blade ? w.wind : 0) - bonus;
  const duration = airborneAttack(name) ? Math.max(active + 1, f.duration - f.t) :
    m.duration + (m.blade ? w.wind + w.recovery : 0);
  act(f, name, duration, active);
  f.chain = chain;
  if (!airborneAttack(name)) f.vx *= 0.42;
}

// Latch taps and the direction at the instant they were pressed. Commands
// survive hit-stop and a short recovery, even when released on the next tick.
function input(f, mask) {
  const edge = mask & ~f.prev & TAPS;
  f.prev = mask;
  if (edge) {
    f.buffer = edge | (mask & MOVE);
    f.ttl = (edge & ATTACK) && f.action === 'slash' ? 18 : 10;
  }
}

function startCommand(s, f, facing) {
  const cmd = f.buffer;
  const dx = horizontal(cmd);
  if (leaping(f.action)) {
    if (!(cmd & (ATTACK | KICK)) || f.t < 2 || f.t > f.duration - 7) return;
    f.dir = facing;
    attack(f, cmd & KICK ? 'fly' : 'dive');
  } else if (f.action === 'slash' && f.connected && f.t >= f.active + 6 &&
             (cmd & ATTACK) && !(cmd & DOWN)) {
    const chain = f.chain + 1;
    attack(f, chain === 3 ? 'heavy' : 'slash', chain);
  } else if (ready(f.action)) {
    if ((cmd & ROLL) && f.rollCD === 0) {
      act(f, 'roll', 31);
      f.rollCD = 44;
      f.vx = (dx || f.dir) * 6;
      event(s, f, 'roll');
    } else if (cmd & JUMP) {
      act(f, dx ? 'flip' : 'jump', 45);
      f.vx = dx ? dx * 5.6 * HEROES[f.hero].speed : f.vx * 0.24;
      f.vy = GRAVITY * (f.duration + 1) / 2;
      event(s, f, 'jump');
    } else if ((cmd & MAGIC) && f.energy >= 60) {
      attack(f, 'cast');
    } else if ((cmd & STAR) && f.ammo > 0) {
      attack(f, 'throw');
    } else if (cmd & (ATTACK | KICK)) {
      if (cmd & DOWN) attack(f, 'sweep');
      else if (cmd & KICK) attack(f, 'kick');
      else if (dx) attack(f, dx === f.dir ? 'thrust' : 'heavy');
      else attack(f, 'slash', 1);
    } else return;
  } else return;
  f.buffer = f.ttl = 0;
}

function freeMovement(f, mask) {
  const dx = horizontal(mask);
  const action = mask & BLOCK ? 'block' : mask & DOWN ? 'crouch' : dx ? 'walk' : 'idle';
  if (action !== f.action) {
    act(f, action);
    if (action === 'block' && !f.guardCD) {
      f.parry = 5;
      f.guardCD = 24;
    }
  }
  f.low = action === 'block' && !!(mask & DOWN);
  const speed = action === 'walk' ? dx * (dx === f.dir ? 4.8 : 3.9) * HEROES[f.hero].speed : 0;
  f.vx += clamp(speed - f.vx, -1.25, 1.25);
}

function release(s, f) {
  const magic = f.action === 'cast', kind = magic ? f.magic : f.star;
  const x = f.x + f.dir * 54, y = magic ? 130 : 136;
  const vx = f.dir * (magic ? [13, 16, 25][kind] : [21, 17, 14][kind]);
  if (magic) f.energy = round(f.energy - 60);
  else f.ammo--;
  for (const vy of !magic && kind === 1 ? [0, -3.6, 3.6] : [0]) {
    s.shots.push({id: ++s.serial, side: f.side, type: magic ? 'magic' : 'star',
      kind, x, y, vx, vy, t: 0});
  }
  event(s, f, f.action, x, y, {kind});
}

function physics(f) {
  f.vx = round(f.vx);
  f.x = round(clamp(f.x + f.vx, LIMIT, 1200 - LIMIT));
  if (f.y > 0 || f.vy > 0) {
    f.vy = round(f.vy - GRAVITY);
    f.y = Math.max(0, round(f.y + f.vy));
    if (f.y === 0) f.vy = 0;
  }
}

function advance(s, f, facing, mask) {
  f.t++;
  if (f.guardCD) f.guardCD--;
  if (f.parry) f.parry--;
  if (f.rollCD) f.rollCD--;
  if (f.comboLife && !--f.comboLife) f.combo = 0;
  gain(f, 0.03);
  if (f.duration && f.t >= f.duration && f.y === 0) {
    if (f.action === 'down') act(f, 'rise', 18);
    else act(f, 'idle');
  }
  if (ready(f.action)) f.dir = facing;
  if (f.buffer) {
    startCommand(s, f, facing);
    if (f.ttl && !--f.ttl) f.buffer = 0;
  }
  const a = f.action, airborne = leaping(a) || airborneAttack(a);
  if (ready(a)) {
    freeMovement(f, mask);
  } else if (a === 'roll') {
    // Smooth, committed motion: the middle of the roll can cross a rival.
    f.vx = Math.sign(f.vx) * (3.4 + 6.3 * Math.sin(Math.PI * f.t / 30)) * HEROES[f.hero].speed;
  } else if (airborne) {
    const dx = horizontal(mask);
    if (dx && leaping(a)) {
      const target = dx * 5.6 * HEROES[f.hero].speed;
      f.vx += clamp(target - f.vx, -0.15, 0.15);
    }
  } else if (MOVES[a]) {
    const offset = f.t - f.active;
    if (offset >= -8 && offset <= 3) {
      const thrust = f.weapon === 1 ? 12.8 : 10.2;
      const speed = a === 'thrust' ? thrust : a === 'heavy' ? 4 : a === 'slash' ? 2.4 : a === 'kick' ? 1.7 : 0;
      f.vx = f.dir * speed * Math.sin(Math.PI * (offset + 9) / 13);
    } else f.vx *= 0.72;
    if (a !== 'cast' && a !== 'throw' && offset === -4) event(s, f, 'swing', f.x, f.y + 120);
  } else {
    f.vx *= f.y > 0 ? 0.97 : 0.81;
    if (Math.abs(f.vx) < 0.04) f.vx = 0;
  }
  if (airborneAttack(a) && f.t === f.active - 4) event(s, f, 'swing', f.x, f.y + 65);
  physics(f);
  if (airborne && !f.y) {
    act(f, 'land', 5);
    event(s, f, 'land');
  }
}

function separate(a, b) {
  if (Math.abs(a.y - b.y) > 117 || immune(a) || immune(b)) return;
  const dx = b.x - a.x;
  if (Math.abs(dx) >= 70) return;
  // Resolve together so wall pushes work identically in either corner.
  const mid = clamp(600 + round((a.x + b.x) / 2 - 600), LIMIT + 35, 1200 - LIMIT - 35);
  const half = (Math.sign(dx) || Math.sign(a.vx - b.vx) || Math.sign(a.dir - b.dir) || 1) * 35;
  a.x = round(mid - half);
  b.x = round(mid + half);
}

// Attacks use a swept vertical interval and forward reach. A crouch avoids
// high thrusts, a leap avoids a sweep, an overhead can punish the crouch.
function touches(f, bottom, top) {
  return !immune(f) && top >= f.y + 5 && bottom <= f.y + (low(f) ? 102 : 199);
}

function melee(f, target) {
  const a = f.action;
  if (!f.active || f.connected || f.t < f.active || a === 'cast' || a === 'throw') return;
  if (f.t > f.active + (airborneAttack(a) ? 16 : 4)) return;
  const w = WEAPONS[f.weapon];
  let reach, bottom, top, damage, stun, knock = false;
  switch (a) {
    case 'slash':
      reach = w.reach; bottom = 83; top = 151; damage = w.damage; stun = 16;
      break;
    case 'thrust':
      reach = w.reach + 13; bottom = 109; top = 150; damage = w.damage * 1.14; stun = 16;
      break;
    case 'heavy':
      reach = w.reach - 7; bottom = 38; top = 208; damage = w.damage * 1.85; stun = 22; knock = true;
      break;
    case 'kick':
      reach = 165; bottom = 120; top = 173; damage = 4.7; stun = 14;
      break;
    case 'sweep':
      reach = 174; bottom = 4; top = 52; damage = 6.1; stun = 18; knock = true;
      break;
    case 'dive':
      reach = w.reach * 0.9; bottom = -43; top = 124; damage = w.damage * 1.38; stun = 21;
      break;
    case 'fly':
      reach = 175; bottom = 3; top = 75; damage = 6.8; stun = 18; knock = true;
      break;
    default: return;
  }
  const d = (target.x - f.x) * f.dir;
  if (d < -28 || d > reach || !touches(target, f.y + bottom, f.y + top)) return;
  f.connected = true;
  return {
    move: a, dir: f.dir, knock, damage, stun,
    y: clamp(f.y + (top + bottom) / 2, target.y + 15, target.y + (low(target) ? 96 : 184)),
  };
}

function projectiles(s, contacts) {
  for (let i = s.shots.length - 1; i >= 0; --i) {
    const p = s.shots[i], target = s.fighters[1 - p.side];
    const magic = p.type === 'magic', kind = p.kind;
    const radius = magic ? [28, 21, 21][kind] : kind === 2 ? 18 : 10;
    const prev = p.x;
    p.x = round(p.x + p.vx);
    p.y = round(p.y + p.vy);
    p.t++;
    const close = target.x >= Math.min(prev, p.x) - radius - 29 &&
                  target.x <= Math.max(prev, p.x) + radius + 29;
    if (close && touches(target, p.y - radius, p.y + radius)) {
      const hit = {
        move: p.type, kind, dir: Math.sign(p.vx), y: p.y,
        knock: magic ? kind === 0 : kind === 2,
        damage: magic ? [12.5, 6, 8.4][kind] : [5, 2.1, 6.2][kind],
        stun: magic ? 17 : 10,
      };
      // A fan landing together produces one reaction rather than three stuns.
      const prior = contacts[p.side];
      if (prior?.move === 'star' && prior.kind === 1 && !magic && kind === 1) {
        prior.damage += hit.damage;
      } else if (!prior || hit.damage > prior.damage) contacts[p.side] = hit;
      s.shots.splice(i, 1);
    } else if (p.x < -40 || p.x > 1240 || p.y < 0 || p.y > 420 || p.t > 120) {
      s.shots.splice(i, 1);
    }
  }
}

function impact(s, source, target, contact) {
  const {move, dir, kind} = contact;
  const high = move !== 'sweep', ranged = move === 'star' || move === 'magic';
  const guarding = target.action === 'block' && target.dir === -dir && (high || target.low);
  const breaker = move === 'heavy' || (move === 'magic' && kind === 2) ||
                  (move === 'dive' && target.low);
  const x = target.x - dir * 26, y = contact.y;
  const detail = {move, dir, ...(ranged ? {kind} : {})};
  if (guarding && target.parry) {
    if (!ranged) {
      act(source, 'hit', 22);
      source.vx = -dir * 6;
      source.buffer = source.ttl = 0;
    }
    target.parry = 0;
    gain(target, 10);
    source.combo = source.comboLife = 0;
    s.freeze = Math.max(s.freeze, 5);
    event(s, source, 'parry', x, y, detail);
    return;
  }
  if (guarding && !breaker) {
    target.vx = dir * (contact.knock ? 6.5 : 3.8);
    target.hp = Math.min(target.hp, Math.max(1, round(target.hp - DAMAGE_SCALE * contact.damage * 0.08)));
    gain(target, 3);
    source.combo = source.comboLife = 0;
    s.freeze = Math.max(s.freeze, 2);
    event(s, source, 'block', x, y, detail);
    return;
  }
  const knock = contact.knock || target.y > 0;
  const ice = move === 'magic' && kind === 1 && !knock;
  const scale = Math.max(0.65, 1 - 0.08 * source.combo);
  const damage = round(DAMAGE_SCALE * contact.damage * (ranged ? 1 : HEROES[source.hero].damage) *
    HEROES[target.hero].taken * scale * (guarding ? 0.76 : 1));
  target.hp = Math.max(0, round(target.hp - damage));
  target.dir = -dir;
  target.buffer = target.ttl = 0;
  source.combo++;
  source.comboLife = 41;
  gain(source, ranged ? 1 : 4);
  gain(target, 2.5);
  // A committed heavy blade keeps swinging through a light blow. Sweeps,
  // spells, projectiles and knockdowns still interrupt the attack.
  const poise = target.weapon === 3 && MOVES[target.action]?.blade &&
    Math.abs(target.t - target.active) <= 6 && !knock && !ranged;
  if (knock) {
    act(target, 'down', 44);
    target.vy = target.y > 0 ? 4 : move === 'sweep' ? 5.5 : 8.4;
    target.vx = dir * (move === 'sweep' ? 5.6 : 8.8);
  } else if (ice) {
    act(target, 'frozen', 40);
    target.vx = 0;
  } else if (!poise) {
    act(target, 'hit', contact.stun);
    const spear = source.weapon === 2 && move === 'thrust';
    target.vx = dir * (spear ? 14 : move === 'slash' ? 4 : 6);
  }
  s.freeze = Math.max(s.freeze, knock || guarding ? 5 : 3);
  event(s, source, guarding ? 'break' : 'hit', x, y, {...detail, damage, knock: Number(knock)});
  return true;
}

function finish(s) {
  const [a, b] = s.fighters;
  s.phase = 'round';
  s.wait = 135;
  s.freeze = 0;
  s.shots.length = 0;
  s.winner = a.hp === b.hp ? -1 : a.hp > b.hp ? 0 : 1;
  if (s.winner >= 0) s.wins[s.winner]++;
  for (const f of s.fighters) {
    f.buffer = f.ttl = 0;
    if (!f.hp) {
      act(f, 'ko', 48);
      f.vx = -f.dir * 6;
      f.vy = Math.max(5, f.vy);
    } else if (s.winner === f.side) act(f, 'win', 85);
    else act(f, 'idle');
  }
}

function intermission(s, a, b) {
  if (s.phase === 'intro') {
    if (s.wait <= 9) {
      input(s.fighters[0], a);
      input(s.fighters[1], b);
    }
    if (!--s.wait) s.phase = 'fight';
    return;
  }
  for (const f of s.fighters) {
    f.t = Math.min(f.duration ? f.duration - 1 : 999, f.t + 1);
    f.vx *= f.y > 0 ? 0.96 : 0.79;
    physics(f);
  }
  if (--s.wait) return;
  if (s.wins.includes(2)) {
    s.phase = 'over';
  } else {
    s.round++;
    s.phase = 'intro';
    s.wait = 105;
    s.time = ROUND_TICKS;
    s.winner = -1;
    s.fighters = s.fighters.map((f, index) => fighter(index, f));
  }
}

export function step(s, mask0 = 0, mask1 = 0) {
  if (s.phase === 'over') return s;
  s.tick++;
  while (s.events.length && s.tick - s.events[0].tick > 22) s.events.shift();
  if (s.phase !== 'fight') {
    intermission(s, mask0, mask1);
    return s;
  }
  const [a,b] = s.fighters;
  input(a, mask0);
  input(b, mask1);
  if (s.freeze) {
    s.freeze--;
    return s;
  }
  s.time--;
  const facingA = toward(a, b), facingB = toward(b, a);
  advance(s, a, facingA, mask0);
  advance(s, b, facingB, mask1);
  separate(a, b);
  for (const f of s.fighters) {
    if ((f.action === 'cast' || f.action === 'throw') && f.t === f.active) release(s, f);
  }
  // Sample both attacks before reactions, allowing simultaneous hits and KO.
  const contacts = [melee(a,b), melee(b,a)];
  projectiles(s, contacts);
  const hitB = contacts[0] && impact(s, a, b, contacts[0]);
  const hitA = contacts[1] && impact(s, b, a, contacts[1]);
  if (hitA) a.combo = a.comboLife = 0;
  if (hitB) b.combo = b.comboLife = 0;
  if (s.time <= 0 || !a.hp || !b.hp) finish(s);
  return s;
}

// A bot only submits normal input masks. Its decision clock is separate from
// physics, and its limited perception never looks at the other player's input.
const brains = new WeakMap();
const reflex = [22, 13, 8];

function think(s, side, level, random, interval) {
  const f = s.fighters[side], foe = s.fighters[1 - side];
  const gap = Math.abs(f.x - foe.x), forward = toward(f, foe) > 0 ? RIGHT : LEFT;
  const back = forward === LEFT ? RIGHT : LEFT;
  const reach = WEAPONS[f.weapon].reach, enemyReach = WEAPONS[foe.weapon].reach;
  if (leaping(f.action)) {
    if (f.t > 7 && gap < 155 + Math.max(0, f.vx * f.dir * 5)) {
      return random() < 0.6 ? ATTACK : KICK;
    }
    return gap > 110 ? forward : 0;
  }
  if (f.action === 'slash' && f.connected && f.t >= f.active - 1 && gap < reach + 9) {
    return random() < [0.32, 0.73, 0.95][level] ? ATTACK : 0;
  }
  if (!ready(f.action) && f.duration - f.t > 8) return 0;
  const a = foe.action;
  const threat = s.shots.find(p => p.side !== side &&
    (f.x - p.x) / p.vx >= 0 && (f.x - p.x) / p.vx < interval + 10);
  const closeThreat = foe.active && a !== 'cast' && a !== 'throw' &&
    foe.t >= [7, 4, 2][level] && foe.t < foe.active + 4 &&
    gap < Math.max(enemyReach + (a === 'thrust' ? 100 : 8), 180);
  if ((threat || closeThreat) && random() < [0.33, 0.64, 0.85][level]) {
    const guardBreak = a === 'heavy' || (threat?.type === 'magic' && threat.kind === 2);
    if (!f.rollCD && (guardBreak || random() < 0.13)) return forward | ROLL;
    if (guardBreak && gap > 100 && random() < 0.6) return JUMP | back;
    return BLOCK | (a === 'sweep' && random() < 0.4 + level * 0.27 ? DOWN : 0);
  }
  if (immune(foe) && foe.duration - foe.t > 7) {
    if (gap > reach - 33) return forward;
    return gap < 100 ? back : 0;
  }
  if (random() < [0.27, 0.1, 0.04][level]) return random() < 0.5 ? BLOCK : 0;
  const r = random();
  if (gap > reach + 40) {
    if (r < 0.12 && f.energy >= 60) return MAGIC;
    if (r < 0.22 && f.ammo && gap >= 300 && foe.y < 90) return STAR;
    if (r > 0.89 && gap > 275) return JUMP | forward;
    if (r > 0.82 && !f.rollCD && gap > 335) return ROLL | forward;
    if (gap < reach + 85 && r < 0.69 && !low(foe)) return ATTACK | forward;
    return forward;
  }
  if (a === 'block' && random() < 0.5 + level * 0.22) {
    if (gap < 165 && !foe.low && r < 0.7) return DOWN | KICK;
    return gap < reach + 25 ? back | ATTACK : forward;
  }
  if (gap > reach + 11) return low(foe) ? forward : ATTACK | forward;
  if (foe.y > 110) return r < 0.6 ? BLOCK : ROLL | forward;
  if (r < 0.09 && gap < 135 && !f.rollCD) return ROLL | forward;
  if (r < 0.18 && gap < 167 && !low(foe)) return KICK;
  if (r < 0.30 && gap < 170) return DOWN | KICK;
  if (r < 0.42 || a === 'frozen') return back | ATTACK;
  if (r > 0.93 && gap < 140) return JUMP | forward;
  if (r > 0.83 && !low(foe)) return forward | ATTACK;
  return ATTACK;
}

export function botInput(s, side = 1, difficulty = 1) {
  if (s.phase !== 'fight' || (side !== 0 && side !== 1)) return 0;
  const level = clamp(difficulty | 0, 0, 2);
  if (!brains.has(s)) brains.set(s, []);
  const slots = brains.get(s);
  let b = slots[side];
  if (!b || b.level !== level || b.round !== s.round || s.tick < b.tick) {
    const f = s.fighters[side];
    b = slots[side] = {level, round: s.round, tick: -1, next: s.tick + reflex[level], mask: 0,
      seed: (875231 + 313 * s.round + 17 * side + f.hero * 23 + f.weapon * 41) >>> 0};
  }
  if (s.tick === b.tick) return b.mask;
  b.tick = s.tick;
  b.mask &= MOVE | BLOCK;
  if (s.tick >= b.next && !s.freeze) {
    const rand = () => {
      b.seed = (Math.imul(1664525, b.seed) + 1013904223) >>> 0;
      return b.seed / 4294967296;
    };
    const interval = Math.round(reflex[level] * (0.8 + 0.4 * rand()));
    b.mask = think(s, side, level, rand, interval);
    b.next = s.tick + interval;
  }
  return b.mask;
}

