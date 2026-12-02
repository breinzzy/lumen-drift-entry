// SIAGA API's rules and state, with no drawing and no browser in it: the
// firefighter, the pools of fires, embers, people, coins, particles and
// popups, floors, combo, score and lives. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react (sound,
// announcements) without the world knowing about screens or sound. Nothing
// here allocates after createWorld returns, and the same seed always plays
// the same game.
import { COMBO, FIELD, FLOOR, FLOOR_COUNT, FLOORS, HOSE, LIVES, PICKUP, PLAYER, POOL, SCORE } from './config.js';
import { EXIT, FIRE_POINTS, HYDRANTS, KIND_API, KIND_BESAR, KIND_BOSS, PEOPLE_POINTS, floorBudget, isBossFloor, nextSpawn, spawnIntervalForFloor, statsFor, steerBoss } from './fires.js';
import { buyUpgrade, createLoadout, offerUpgrades } from './upgrades.js';
import { createRandom } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_COIN = 4;
export const EVENT_OVER = 8;
export const EVENT_FLOOR_CLEAR = 16;
export const EVENT_RESCUE = 32;
export const EVENT_BOSS = 64;
export const EVENT_HYDRANT = 128;
export const EVENT_WIN = 256;
export const EVENT_HURT = 512;

const FIRE_NAMES = {
  [KIND_API]: 'Api Kecil',
  [KIND_BESAR]: 'Api Besar',
  [KIND_BOSS]: 'SI JAGO MERAH',
};

const DEATH_REASONS = {
  fire: 'Terjebak kobaran api!',
  ember: 'Ember membakar!',
  runtuh: 'Gedung runtuh!',
};

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

export function createWorld(seed = 7) {
  const random = createRandom(seed);
  const state = {
    time: 0,
    floor: 1,
    floorState: 'fight',
    collapse: FLOORS[0].collapse,
    score: 0,
    lives: LIVES,
    coins: 0,
    tank: HOSE.tankMax,
    kills: 0,
    rescues: 0,
    floorKills: 0,
    floorRescues: 0,
    floorLivesLost: 0,
    floorGrades: [],
    chain: 0,
    multiplier: 1,
    comboTimer: 0,
    won: false,
    deathReason: '',
    lastHurt: '',
    shake: 0,
    flash: 0,
    spawnBudget: 0,
    spawnTimer: 0,
    emberTimer: 0,
    boss: null,
    offered: [],
    player: { x: FIELD.width / 2, y: 620, aim: -Math.PI / 2, invulnerable: 0, spraying: false, sprayTimer: 0 },
    loadout: createLoadout(),
    fires: [],
    embers: [],
    people: [],
    pickups: [],
    particles: [],
    popups: [],
  };

  function pool(n, make) {
    const arr = [];
    for (let i = 0; i < n; i += 1) arr.push(make());
    return arr;
  }
  state.fires = pool(POOL.fires, () => ({ active: false, kind: KIND_API, x: 0, y: 0, hp: 1, maxHp: 1, radius: 16, spreadTimer: 10, seed: 0 }));
  state.embers = pool(POOL.embers, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, radius: 9, life: 0 }));
  state.people = pool(POOL.people, () => ({ active: false, x: 0, y: 0, rescued: false, bob: 0 }));
  state.pickups = pool(POOL.pickups, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, value: SCORE.coin, kind: 'coin' }));
  state.particles = pool(POOL.particles, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#fff' }));
  state.popups = pool(POOL.popups, () => ({ active: false, x: 0, y: 0, text: '', color: '#fff', size: 18, life: 0, maxLife: 1.2 }));

  function spawnParticle(x, y, vx, vy, life, size, color) {
    for (const p of state.particles) {
      if (p.active) continue;
      p.active = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
      p.life = life; p.maxLife = life; p.size = size; p.color = color;
      return;
    }
  }

  function spawnPopup(x, y, text, color, size = 18) {
    for (const p of state.popups) {
      if (p.active) continue;
      p.active = true; p.x = x; p.y = y; p.text = text; p.color = color; p.size = size;
      p.life = 1.2; p.maxLife = 1.2;
      return;
    }
  }

  function burst(x, y, color, count, speed = 120) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      spawnParticle(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.5 + random() * 0.4, 2 + random() * 3, color);
    }
  }

  function activateFire(kind, x, y) {
    for (const f of state.fires) {
      if (f.active) continue;
      const s = statsFor(kind);
      f.active = true; f.kind = kind;
      f.x = Math.max(40, Math.min(FIELD.width - 40, x));
      f.y = Math.max(70, Math.min(FIELD.horizonY - 30, y));
      f.hp = s.hp; f.maxHp = s.hp; f.radius = s.radius;
      f.spreadTimer = s.spreadSeconds * (0.8 + random() * 0.4);
      f.seed = random() * Math.PI * 2;
      return f;
    }
    return null;
  }

  function activeFires() {
    let n = 0;
    for (const f of state.fires) if (f.active) n += 1;
    return n;
  }

  function addChain() {
    state.chain += 1;
    state.comboTimer = COMBO.decaySeconds;
    state.multiplier = Math.min(COMBO.maxMultiplier, 1 + Math.floor(state.chain / COMBO.perLevel));
  }

  function dropCoins(x, y, count) {
    for (let i = 0; i < count; i += 1) {
      for (const c of state.pickups) {
        if (c.active) continue;
        c.active = true;
        c.x = x + (random() - 0.5) * 30; c.y = y + (random() - 0.5) * 30;
        const a = random() * Math.PI * 2;
        c.vx = Math.cos(a) * 60; c.vy = Math.sin(a) * 60;
        c.value = SCORE.coin; c.kind = 'coin';
        break;
      }
    }
  }

  function putOut(fire, close) {
    fire.active = false;
    state.kills += 1;
    state.floorKills += 1;
    addChain();
    const base = statsFor(fire.kind).score;
    const value = Math.round(base * state.multiplier * (close ? 1 + SCORE.closeKillBonus : 1));
    state.score += value;
    spawnPopup(fire.x, fire.y - 20, `+${value}`, close ? '#4fc3f7' : '#ffd76a', close ? 22 : 18);
    if (close) spawnPopup(fire.x, fire.y - 44, 'SEMPROT DEKAT! 1,5x', '#4fc3f7', 15);
    burst(fire.x, fire.y, '#4fc3f7', 10, 100);
    burst(fire.x, fire.y, '#b0bec5', 6, 60);
    dropCoins(fire.x, fire.y, fire.kind === KIND_BESAR ? 2 : 1);
    return EVENT_KILL;
  }

  function hurtPlayer(reason) {
    if (state.player.invulnerable > 0 || state.floorState !== 'fight') return 0;
    state.lives -= 1;
    state.floorLivesLost += 1;
    state.chain = 0;
    state.multiplier = 1;
    state.player.invulnerable = PLAYER.invulnerable;
    state.flash = 0.5;
    state.shake = 0.5;
    state.lastHurt = DEATH_REASONS[reason];
    spawnPopup(state.player.x, state.player.y - 30, DEATH_REASONS[reason], '#ff5252', 20);
    if (state.lives <= 0) {
      state.floorState = 'over';
      state.deathReason = DEATH_REASONS[reason];
      return EVENT_OVER;
    }
    return EVENT_HURT;
  }

  function goalMet() {
    const floor = FLOORS[state.floor - 1];
    if (floor.goal === 'fires') return state.floorKills >= floor.target;
    if (floor.goal === 'people') return state.floorRescues >= floor.target;
    return true;
  }

  function gradeForFloor() {
    const met = goalMet();
    if (met && state.floorLivesLost === 0) return 'S';
    if (met) return 'A';
    if (state.floorLivesLost === 0) return 'B';
    return 'C';
  }

  function clearFloor() {
    state.floorState = 'clear';
    const grade = gradeForFloor();
    state.floorGrades.push({ floor: state.floor, grade, goalMet: goalMet(), score: state.score });
    state.score += SCORE.floorClear;
    spawnPopup(FIELD.width / 2, 200, `LANTAI ${state.floor} PADAM! +${SCORE.floorClear}`, '#58e6a0', 26);
    state.offered = offerUpgrades(random, state.loadout, state.coins);
    return EVENT_FLOOR_CLEAR;
  }

  function winGame() {
    state.floorState = 'won';
    state.won = true;
    const grade = gradeForFloor();
    state.floorGrades.push({ floor: state.floor, grade, goalMet: true, score: state.score });
    for (const f of state.fires) {
      if (f.active) { f.active = false; burst(f.x, f.y, '#4fc3f7', 8, 120); }
    }
    // The building stands: the last embers die out and everyone is out.
    for (const e of state.embers) e.active = false;
    for (const person of state.people) person.active = false;
    return EVENT_WIN;
  }

  function beginFloor(n) {
    state.floor = n;
    state.floorState = 'fight';
    const def = FLOORS[n - 1];
    state.collapse = def.collapse;
    state.floorKills = 0;
    state.floorRescues = 0;
    state.floorLivesLost = 0;
    state.spawnBudget = floorBudget(n);
    state.spawnTimer = 0.6;
    state.emberTimer = 1.5;
    state.boss = null;
    state.tank = state.loadout.tankMax;
    state.player.x = FIELD.width / 2;
    state.player.y = 620;
    state.player.aim = -Math.PI / 2;
    state.player.invulnerable = 0;
    state.player.spraying = false;
    for (const f of state.fires) f.active = false;
    for (const e of state.embers) e.active = false;
    for (const c of state.pickups) c.active = false;
    for (const p of state.people) p.active = false;
    // People wait at shuffled room points.
    const points = [...PEOPLE_POINTS];
    for (let i = points.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [points[i], points[j]] = [points[j], points[i]];
    }
    for (let i = 0; i < def.people; i += 1) {
      const person = state.people[i];
      person.active = true;
      person.x = points[i].x; person.y = points[i].y;
      person.rescued = false; person.bob = random() * Math.PI * 2;
    }
    if (isBossFloor(n)) {
      state.boss = activateFire(KIND_BOSS, FIELD.width / 2, 160);
      spawnPopup(FIELD.width / 2, 200, 'SI JAGO MERAH!', '#ff5252', 30);
    }
    spawnPopup(FIELD.width / 2, 160, `${def.name} — ${def.sub}`, '#ffd76a', 24);
    spawnPopup(FIELD.width / 2, 190, `TUJUAN: ${def.goalText}`, '#fff8e1', 17);
    return isBossFloor(n) ? EVENT_BOSS : 0;
  }

  function startRun() {
    state.time = 0;
    state.score = 0;
    state.lives = LIVES;
    state.coins = 0;
    state.kills = 0;
    state.rescues = 0;
    state.floorGrades = [];
    state.chain = 0;
    state.multiplier = 1;
    state.comboTimer = 0;
    state.won = false;
    state.deathReason = '';
    state.loadout = createLoadout();
    state.tank = HOSE.tankMax;
    for (const p of state.particles) p.active = false;
    for (const p of state.popups) p.active = false;
    beginFloor(1);
  }

  function nextFloor() {
    if (state.floor >= FLOOR_COUNT) return;
    beginFloor(state.floor + 1);
  }

  function chooseUpgrade(index) {
    const result = buyUpgrade(state.offered, index, state.loadout, state.coins);
    state.coins = result.coins;
    if (!result.bought) return null;
    state.tank = state.loadout.tankMax;
    nextFloor();
    return result.bought;
  }

  function skipUpgrade() {
    state.tank = state.loadout.tankMax;
    nextFloor();
  }

  function goalProgress() {
    const def = FLOORS[state.floor - 1];
    if (def.goal === 'fires') return { done: state.floorKills, target: def.target, text: def.goalText };
    if (def.goal === 'people') return { done: state.floorRescues, target: def.target, text: def.goalText };
    return { done: state.won ? 1 : 0, target: 1, text: def.goalText };
  }

  function sprayTick() {
    const p = state.player;
    const lo = state.loadout;
    let events = 0;
    for (const f of state.fires) {
      if (!f.active) continue;
      const dx = f.x - p.x;
      const dy = f.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > lo.range + f.radius) continue;
      const ang = Math.atan2(dy, dx);
      if (angleDiff(ang, p.aim) > lo.halfAngle) continue;
      const close = d <= HOSE.closeRange + f.radius;
      f.hp -= close ? 2 : 1;
      spawnParticle(f.x + (random() - 0.5) * f.radius, f.y + (random() - 0.5) * f.radius,
        (random() - 0.5) * 80, -40 - random() * 60, 0.3, 3, '#4fc3f7');
      events |= EVENT_HIT;
      if (f.hp <= 0) {
        if (f.kind === KIND_BOSS) {
          state.boss = null;
          events |= putOut(f, close);
          events |= winGame();
        } else {
          events |= putOut(f, close);
        }
      }
    }
    return events;
  }

  function step(dt, input, firing) {
    if (state.floorState !== 'fight') return 0;
    state.time += dt;
    let events = 0;
    const p = state.player;
    const lo = state.loadout;

    // Move and aim.
    const len = Math.hypot(input.x, input.y) || 1;
    const mx = input.x / len;
    const my = input.y / len;
    const moving = input.x !== 0 || input.y !== 0;
    p.x = Math.max(24, Math.min(FIELD.width - 24, p.x + mx * lo.speed * dt * (moving ? 1 : 0)));
    p.y = Math.max(60, Math.min(FIELD.horizonY - 24, p.y + my * lo.speed * dt * (moving ? 1 : 0)));
    p.aim = Math.atan2(input.aimY - p.y, input.aimX - p.x);
    if (p.invulnerable > 0) p.invulnerable -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2);

    // The hose: hold to spray a cone of water; the tank drains while it runs.
    p.spraying = firing && state.tank > 0;
    if (p.spraying) {
      state.tank = Math.max(0, state.tank - HOSE.drainPerSecond * dt);
      p.sprayTimer -= dt;
      if (p.sprayTimer <= 0) {
        p.sprayTimer = lo.tickInterval;
        events |= sprayTick();
      }
      if (state.time % 0.5 < dt) {
        spawnParticle(p.x + Math.cos(p.aim) * 30, p.y + Math.sin(p.aim) * 30,
          Math.cos(p.aim) * 200 + (random() - 0.5) * 60, Math.sin(p.aim) * 200 + (random() - 0.5) * 60,
          0.25, 3, '#4fc3f7');
      }
    }
    // Putting out the boss wins the game on the spot: nothing else on this
    // step (spawning, spreading, the collapse timer) may overwrite that.
    if (state.floorState !== 'fight') return events;

    // Hydrants refill the tank when the player stands by one.
    for (const h of HYDRANTS) {
      if (dist2(p.x, p.y, h.x, h.y) < 70 * 70) {
        if (state.tank < lo.tankMax) {
          state.tank = Math.min(lo.tankMax, state.tank + (HOSE.hydrantRate + lo.hydrantBonus) * dt);
          events |= EVENT_HYDRANT;
        }
        break;
      }
    }

    // Fires arrive on the floor's budget.
    if (state.spawnBudget > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        state.spawnTimer = spawnIntervalForFloor(state.floor);
        const spawn = nextSpawn(random, state.floor);
        for (const pt of spawn.points) {
          if (state.spawnBudget <= 0) break;
          activateFire(spawn.kind, pt.x, pt.y);
          state.spawnBudget -= 1;
        }
      }
    }

    // Fires grow and spread; the boss drifts and throws embers.
    for (const f of state.fires) {
      if (!f.active) continue;
      if (f.kind === KIND_BOSS) {
        steerBoss(f, dt, state.time);
        state.emberTimer -= dt;
        if (state.emberTimer <= 0) {
          state.emberTimer = 1.5;
          for (let i = 0; i < 8; i += 1) {
            for (const e of state.embers) {
              if (e.active) continue;
              const a = (i / 8) * Math.PI * 2 + state.time;
              e.active = true;
              e.x = f.x; e.y = f.y;
              e.vx = Math.cos(a) * 150; e.vy = Math.sin(a) * 150;
              e.radius = 9; e.life = 6;
              break;
            }
          }
        }
        continue;
      }
      f.spreadTimer -= dt;
      if (f.spreadTimer <= 0) {
        f.spreadTimer = statsFor(f.kind).spreadSeconds * (0.8 + random() * 0.4);
        if (activeFires() < FLOOR.maxFires) {
          const near = FIRE_POINTS.filter((pt) => dist2(pt.x, pt.y, f.x, f.y) < 320 * 320);
          if (near.length > 0) {
            const pt = near[Math.floor(random() * near.length)];
            const fresh = activateFire(KIND_API, pt.x + (random() - 0.5) * 50, pt.y + (random() - 0.5) * 40);
            if (fresh) spawnPopup(fresh.x, fresh.y - 24, 'MENYEBAR!', '#ff8a65', 15);
          }
        }
      }
    }

    // Embers fly; touching one burns.
    for (const e of state.embers) {
      if (!e.active) continue;
      e.x += e.vx * dt; e.y += e.vy * dt; e.life -= dt;
      if (e.life <= 0 || e.x < 0 || e.x > FIELD.width || e.y < 40 || e.y > FIELD.horizonY) { e.active = false; continue; }
      if (dist2(e.x, e.y, p.x, p.y) < (e.radius + PLAYER.radius) ** 2) {
        e.active = false;
        events |= hurtPlayer('ember');
        if (state.floorState !== 'fight') return events;
      }
    }

    // Standing in a fire burns.
    for (const f of state.fires) {
      if (!f.active) continue;
      if (dist2(f.x, f.y, p.x, p.y) < (f.radius + PLAYER.radius - 4) ** 2) {
        events |= hurtPlayer('fire');
        if (state.floorState !== 'fight') return events;
        break;
      }
    }

    // People wait to be rescued; once saved they run for the stairwell.
    for (const person of state.people) {
      if (!person.active) continue;
      person.bob += dt * 4;
      if (!person.rescued) {
        if (dist2(person.x, person.y, p.x, p.y) < 34 * 34) {
          person.rescued = true;
          state.rescues += 1;
          state.floorRescues += 1;
          addChain();
          const value = Math.round(SCORE.rescue * state.multiplier);
          state.score += value;
          spawnPopup(person.x, person.y - 26, `SELAMAT! +${value}`, '#58e6a0', 18);
        }
      } else {
        const dx = EXIT.x - person.x;
        const dy = EXIT.y - person.y;
        const d = Math.hypot(dx, dy) || 1;
        person.x += (dx / d) * 260 * dt;
        person.y += (dy / d) * 260 * dt;
        if (d < 24) person.active = false;
      }
    }

    // Coins drift in when close.
    for (const c of state.pickups) {
      if (!c.active) continue;
      const d2 = dist2(c.x, c.y, p.x, p.y);
      if (d2 < (PICKUP.magnetBase + 200) ** 2) {
        const d = Math.sqrt(d2) || 1;
        c.vx += ((p.x - c.x) / d) * 900 * dt;
        c.vy += ((p.y - c.y) / d) * 900 * dt;
      }
      c.vx *= 0.92; c.vy *= 0.92;
      c.x += c.vx * dt; c.y += c.vy * dt;
      if (d2 < 26 * 26) {
        c.active = false;
        state.coins += c.value;
        events |= EVENT_COIN;
      }
    }

    // Particles and popups age out.
    for (const pt of state.particles) {
      if (!pt.active) continue;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt;
      if (pt.life <= 0) pt.active = false;
    }
    for (const pp of state.popups) {
      if (!pp.active) continue;
      pp.y -= 24 * dt; pp.life -= dt;
      if (pp.life <= 0) pp.active = false;
    }

    // Combo fades when the player stops scoring.
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) { state.chain = 0; state.multiplier = 1; }
    }

    // The collapse timer: the building's deadline. At zero, the floor is lost.
    state.collapse -= dt;
    if (state.collapse <= 0) {
      state.lives = 0;
      state.floorState = 'over';
      state.deathReason = DEATH_REASONS.runtuh;
      return events | EVENT_OVER;
    }

    // The floor is clear when its fires are all out — and only while the
    // fight is still running, so a win on the same step is never overwritten.
    if (state.floorState === 'fight' && state.spawnBudget <= 0 && activeFires() === 0 && !state.boss) {
      events |= clearFloor();
    }
    return events;
  }

  startRun();
  return {
    state,
    startRun,
    beginFloor,
    nextFloor,
    chooseUpgrade,
    skipUpgrade,
    step,
    goalProgress,
  };
}
