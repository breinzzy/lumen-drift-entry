// LUMEN DRIFT's rules and state, with no drawing and no browser in it: the
// player, the pools of bullets, enemies, orbs, pickups, particles and popups,
// waves, combo, score and lives. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react (sound, announcements)
// without the world knowing about screens or sound. Nothing here allocates
// after createWorld returns, and the same seed always plays the same game.
import { COMBO, ENEMY, FIELD, LIVES, PICKUP, PLAYER, POOL, SCORE, WAVE } from './config.js';
import { KIND_BOSS, KIND_DARTER, KIND_MINE, KIND_MITE, KIND_MOTH, KIND_SPLITTER, isBossWave, nextSpawn, spawnIntervalForWave, statsFor, steerEnemy, waveBudget } from './enemies.js';
import { buyUpgrade, createLoadout, offerUpgrades } from './upgrades.js';

export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_EMBER = 4;
export const EVENT_OVER = 8;
export const EVENT_WAVE_CLEAR = 16;
export const EVENT_GRAZE = 32;
export const EVENT_BOSS = 64;
export const EVENT_HEART = 128;

const KIND_NAMES = {
  [KIND_MOTH]: 'Ngengat Bayang',
  [KIND_MITE]: 'Tungau Api',
  [KIND_DARTER]: 'Penyeruduk Merah',
  [KIND_SPLITTER]: 'Pemecah Hijau',
  [KIND_MINE]: 'Ranjau Duri',
  [KIND_BOSS]: 'RAJA NGENGAT',
};

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(random) {
  const player = { x: FIELD.width / 2, y: FIELD.height * 0.62, vx: 0, vy: 0, aim: -Math.PI / 2, fireTimer: 0, dashTime: 0, dashCooldown: 0, invulnerable: 0, overdrive: 0 };
  const bullets = [];
  for (let i = 0; i < POOL.bullets; i += 1) bullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, radius: PLAYER.bulletRadius, pierce: 0 });
  const orbs = [];
  for (let i = 0; i < POOL.bullets; i += 1) orbs.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, radius: 7 });
  const enemies = [];
  for (let i = 0; i < POOL.enemies; i += 1) enemies.push({ active: false, kind: KIND_MOTH, x: 0, y: 0, vx: 0, vy: 0, hp: 1, maxHp: 1, speed: 0, radius: 10, score: 0, seed: 0, telegraph: 0, fireTimer: 0, grazed: false });
  const pickups = [];
  for (let i = 0; i < POOL.pickups; i += 1) pickups.push({ active: false, kind: 'ember', x: 0, y: 0, vx: 0, vy: 0, value: 10 });
  const particles = [];
  for (let i = 0; i < POOL.particles; i += 1) particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#fff' });
  const popups = [];
  for (let i = 0; i < POOL.popups; i += 1) popups.push({ active: false, x: 0, y: 0, text: '', life: 0, color: '#fff', size: 18 });
  const stars = [];
  for (let i = 0; i < 110; i += 1) stars.push({ x: 0, y: 0, layer: 1, size: 1, phase: 0 });

  const state = {
    player, bullets, orbs, enemies, pickups, particles, popups, stars,
    score: 0, shards: 0, lives: LIVES, wave: 1, time: 0,
    chain: 0, multiplier: 1, comboTimer: 0,
    waveState: 'fight', spawnRemaining: 0, spawnTimer: 0, spawned: 0, killed: 0,
    boss: null, upgradeOffer: null,
    kills: 0, grazes: 0, bestCombo: 0, shotsFired: 0, shotsHit: 0, embers: 0, wavesCleared: 0,
    deathReason: '', shake: 0, flash: 0, loadout: createLoadout(),
  };

  function free(pool) {
    for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
    return null;
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const p = free(particles);
      if (!p) return;
      const a = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      p.active = true; p.x = x; p.y = y;
      p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
      p.maxLife = 0.4 + random() * 0.4; p.life = p.maxLife;
      p.size = 2 + random() * 3; p.color = color;
    }
  }

  function popup(x, y, text, color, size, essential) {
    const p = free(popups);
    if (!p) return;
    // A burst of kills must not print on one spot: quiet popups yield when
    // five are already on screen; essential ones (death, combo, wave clear)
    // always show.
    if (!essential) {
      let shown = 0;
      for (const q of popups) if (q.active) shown += 1;
      if (shown >= 5) return;
    }
    // Jitter the anchor so a burst of kills does not print on one spot, and
    // stack essential popups upward so two at once never print on each other.
    let shown = 0;
    for (const q of popups) if (q.active) shown += 1;
    p.active = true;
    p.x = x + (random() - 0.5) * 100;
    p.y = y + (random() - 0.5) * 44 - (essential ? shown * 26 : 0);
    p.text = text; p.life = 0.9; p.color = color; p.size = size || 18;
  }

  function addScore(base, x, y, label) {
    const gained = Math.round(base * state.multiplier);
    state.score += gained;
    if (label) popup(x, y, `${label} +${gained}`, '#ffe066', 18);
    return gained;
  }

  function addChain(n) {
    state.chain += n;
    state.comboTimer = COMBO.decaySeconds;
    const level = Math.min(COMBO.maxMultiplier, 1 + Math.floor(state.chain / COMBO.perLevel));
    if (level > state.multiplier) {
      state.multiplier = level;
      popup(player.x, player.y - 34, `COMBO x${level}!`, '#6ef3ff', 22, true);
    }
    if (state.chain > state.bestCombo) state.bestCombo = state.chain;
  }

  function spawnEnemy(kind, x, y) {
    const e = free(enemies);
    if (!e) return null;
    const s = statsFor(kind, state.wave);
    e.active = true; e.kind = kind; e.x = x; e.y = y; e.vx = 0; e.vy = 0;
    e.hp = s.hp; e.maxHp = s.hp; e.speed = s.speed; e.radius = s.radius; e.score = s.score;
    e.seed = random(); e.telegraph = kind === KIND_DARTER ? 0.9 : 0; e.fireTimer = 1.2; e.grazed = false;
    return e;
  }

  function spawnPickup(kind, x, y) {
    const p = free(pickups);
    if (!p) return;
    p.active = true; p.kind = kind; p.x = x; p.y = y;
    p.vx = (random() - 0.5) * 40; p.vy = 30 + random() * 40;
    p.value = kind === 'ember' ? SCORE.ember : 0;
  }

  function dropLoot(enemy) {
    const roll = random();
    if (enemy.kind === KIND_BOSS) {
      spawnPickup('heart', enemy.x, enemy.y);
      spawnPickup('overdrive', enemy.x + 30, enemy.y);
      for (let i = 0; i < 5; i += 1) spawnPickup('ember', enemy.x + (random() - 0.5) * 90, enemy.y + (random() - 0.5) * 60);
    } else if (roll < PICKUP.heartDropChance) spawnPickup('heart', enemy.x, enemy.y);
    else if (roll < 0.12) spawnPickup('overdrive', enemy.x, enemy.y);
    else spawnPickup('ember', enemy.x, enemy.y);
  }

  function killEnemy(enemy, events) {
    enemy.active = false;
    state.killed += 1;
    state.kills += 1;
    const close = dist2(enemy.x, enemy.y, player.x, player.y) < SCORE.closeRange * SCORE.closeRange;
    const base = enemy.score * (close ? 1 + SCORE.closeKillBonus : 1);
    addScore(base, enemy.x, enemy.y, close ? 'DEKAT!' : '');
    addChain(1);
    burst(enemy.x, enemy.y, enemy.kind === KIND_BOSS ? '#e548ff' : '#ffb347', enemy.kind === KIND_BOSS ? 40 : 12, 260);
    if (enemy.kind === KIND_SPLITTER) {
      spawnEnemy(KIND_MITE, enemy.x - 14, enemy.y);
      spawnEnemy(KIND_MITE, enemy.x + 14, enemy.y);
    }
    if (enemy.kind === KIND_BOSS) state.boss = null;
    dropLoot(enemy);
    return events | EVENT_KILL;
  }

  function hurtPlayer(kind, events) {
    if (player.invulnerable > 0 || player.dashTime > 0) return events;
    state.lives -= 1;
    state.loadout.lives = state.lives;
    state.chain = 0;
    state.multiplier = 1;
    state.comboTimer = 0;
    player.invulnerable = PLAYER.invulnerable;
    state.shake = 0.35;
    state.flash = 0.3;
    state.deathReason = `Terkena ${KIND_NAMES[kind] || 'serangan'}!`;
    burst(player.x, player.y, '#ff5470', 24, 320);
    popup(player.x, player.y - 40, state.deathReason, '#ff5470', 20, true);
    if (state.lives <= 0) return events | EVENT_HIT | EVENT_OVER;
    return events | EVENT_HIT;
  }

  function fireBullet(angle) {
    const b = free(bullets);
    if (!b) return;
    b.active = true;
    b.x = player.x + Math.cos(angle) * (PLAYER.radius + 8);
    b.y = player.y + Math.sin(angle) * (PLAYER.radius + 8);
    b.vx = Math.cos(angle) * PLAYER.bulletSpeed;
    b.vy = Math.sin(angle) * PLAYER.bulletSpeed;
    b.pierce = state.loadout.pierce;
    state.shotsFired += 1;
  }

  function fireOrb(enemy, angle, speed) {
    const o = free(orbs);
    if (!o) return;
    o.active = true;
    o.x = enemy.x + Math.cos(angle) * (enemy.radius + 6);
    o.y = enemy.y + Math.sin(angle) * (enemy.radius + 6);
    o.vx = Math.cos(angle) * speed;
    o.vy = Math.sin(angle) * speed;
  }

  function beginWave(n) {
    state.wave = n;
    state.waveState = 'fight';
    state.spawnRemaining = waveBudget(n);
    state.spawned = 0;
    state.killed = 0;
    state.spawnTimer = 0.6;
    state.upgradeOffer = null;
    if (isBossWave(n)) {
      const boss = spawnEnemy(KIND_BOSS, FIELD.width / 2, 90);
      if (boss) {
        state.boss = boss;
        state.spawnRemaining += 1;
      }
      return EVENT_BOSS;
    }
    return 0;
  }

  function clearWave() {
    state.waveState = 'clear';
    state.wavesCleared += 1;
    const bonus = SCORE.waveClear * state.wave;
    state.score += bonus;
    popup(FIELD.width / 2, FIELD.height / 2 - 60, `WAVE ${state.wave} CLEAR +${bonus}`, '#58e6a0', 26, true);
    for (const o of orbs) o.active = false;
    state.upgradeOffer = offerUpgrades(random, state.loadout, state.shards);
    return EVENT_WAVE_CLEAR;
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height * 0.62;
    player.vx = 0; player.vy = 0; player.aim = -Math.PI / 2;
    player.fireTimer = 0; player.dashTime = 0; player.dashCooldown = 0; player.invulnerable = 0; player.overdrive = 0;
    for (const pool of [bullets, orbs, enemies, pickups, particles, popups]) for (const e of pool) e.active = false;
    for (let i = 0; i < stars.length; i += 1) {
      stars[i].x = random() * FIELD.width;
      stars[i].y = random() * FIELD.horizonY;
      stars[i].layer = 1 + Math.floor(random() * 3);
      stars[i].size = 0.6 + random() * 1.6;
      stars[i].phase = random() * Math.PI * 2;
    }
    state.score = 0; state.shards = 0; state.lives = LIVES; state.wave = 1; state.time = 0;
    state.chain = 0; state.multiplier = 1; state.comboTimer = 0;
    state.waveState = 'fight'; state.spawnRemaining = 0; state.spawnTimer = 0; state.spawned = 0; state.killed = 0;
    state.boss = null; state.upgradeOffer = null;
    state.kills = 0; state.grazes = 0; state.bestCombo = 0; state.shotsFired = 0; state.shotsHit = 0;
    state.embers = 0; state.wavesCleared = 0; state.deathReason = ''; state.shake = 0; state.flash = 0;
    state.loadout = createLoadout();
  }

  function startRun() {
    reset();
    return beginWave(1);
  }

  /** Spend shards on one of the offered upgrades. Returns the bought upgrade or null. */
  function chooseUpgrade(index) {
    if (!state.upgradeOffer) return null;
    const result = buyUpgrade(state.upgradeOffer, index, state.loadout, state.shards);
    if (!result.bought) return null;
    state.shards = result.shards;
    state.loadout.lives = Math.max(state.loadout.lives, state.lives);
    if (result.bought.id === 'hull') state.lives = state.loadout.lives;
    state.upgradeOffer = null;
    return result.bought;
  }

  function skipUpgrade() {
    state.upgradeOffer = null;
  }

  function nextWave() {
    return beginWave(state.wave + 1);
  }

  /**
   * One fixed step. ctrl is { x, y, aimX, aimY, firing, dash } or null for the
   * title backdrop, where moths drift and nothing can hurt the player.
   * In 'clear' (upgrade) state the world idles: particles and popups settle.
   */
  function step(dt, ctrl, harmless) {
    let events = 0;
    state.time += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.98; p.vy *= 0.98;
    }
    for (const p of popups) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) p.active = false;
      else p.y -= 34 * dt;
    }
    if (harmless) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        const e = spawnEnemy(KIND_MOTH, random() * FIELD.width, -30);
        if (e) e.vy = 40;
        state.spawnTimer = 1.2;
      }
      for (const e of enemies) {
        if (!e.active) continue;
        e.y += 46 * dt;
        e.x += Math.sin(state.time * 2 + e.seed * 6) * 30 * dt;
        if (e.y > FIELD.height + 40) e.active = false;
      }
      return 0;
    }
    if (state.waveState === 'clear') return 0;

    // --- player ---
    const mx = ctrl ? ctrl.x : 0;
    const my = ctrl ? ctrl.y : 0;
    const len = Math.hypot(mx, my) || 1;
    const speed = state.loadout.speed * (player.dashTime > 0 ? PLAYER.dashSpeed / state.loadout.speed : 1);
    player.vx = (mx / len) * speed * (mx !== 0 || my !== 0 ? 1 : 0);
    player.vy = (my / len) * speed * (mx !== 0 || my !== 0 ? 1 : 0);
    if (player.dashTime > 0) {
      player.dashTime -= dt;
      const t = free(particles);
      if (t) {
        t.active = true; t.x = player.x; t.y = player.y; t.vx = 0; t.vy = 0;
        t.maxLife = 0.25; t.life = 0.25; t.size = 10; t.color = '#ffb347';
      }
    }
    if (ctrl && ctrl.dash && player.dashCooldown <= 0 && player.dashTime <= 0 && (mx !== 0 || my !== 0)) {
      player.dashTime = PLAYER.dashTime;
      player.dashCooldown = state.loadout.dashCooldown;
    }
    if (player.dashCooldown > 0) player.dashCooldown -= dt;
    if (player.invulnerable > 0) player.invulnerable -= dt;
    if (player.overdrive > 0) player.overdrive -= dt;
    player.x = Math.min(FIELD.width - PLAYER.radius, Math.max(PLAYER.radius, player.x + player.vx * dt));
    player.y = Math.min(FIELD.horizonY - PLAYER.radius, Math.max(70, player.y + player.vy * dt));
    if (ctrl) {
      player.aim = Math.atan2(ctrl.aimY - player.y, ctrl.aimX - player.x);
      player.fireTimer -= dt;
      const interval = (PLAYER.fireInterval / state.loadout.fireRate) * (player.overdrive > 0 ? 0.5 : 1);
      if (ctrl.firing && player.fireTimer <= 0) {
        player.fireTimer = interval;
        const spread = state.loadout.spread;
        for (let s = -spread; s <= spread; s += 1) {
          if (spread === 0 && s !== 0) continue;
          fireBullet(player.aim + s * 0.14);
        }
      }
    }

    // --- combo decay ---
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.chain = 0;
        state.multiplier = 1;
      }
    }

    // --- spawning ---
    if (state.spawnRemaining > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        const spawn = nextSpawn(random, state.wave);
        for (const pt of spawn.points) {
          if (state.spawnRemaining <= 0) break;
          const e = spawnEnemy(spawn.kind, pt.x, pt.y);
          if (e) { state.spawnRemaining -= 1; state.spawned += 1; }
        }
        state.spawnTimer = spawnIntervalForWave(state.wave);
      }
    }

    // --- bullets ---
    for (const b of bullets) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) { b.active = false; continue; }
      for (const e of enemies) {
        if (!e.active) continue;
        const rr = e.radius + b.radius;
        if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
          e.hp -= 1;
          state.shotsHit += 1;
          burst(b.x, b.y, '#ffd76a', 3, 120);
          if (e.hp <= 0) events = killEnemy(e, events);
          if (b.pierce > 0) { b.pierce -= 1; }
          else { b.active = false; }
          break;
        }
      }
    }

    // --- enemies: steer, move, graze, collide, boss fire ---
    for (const e of enemies) {
      if (!e.active) continue;
      steerEnemy(e, player, dt, state.time);
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.kind !== KIND_BOSS) {
        e.x = Math.min(FIELD.width + 30, Math.max(-30, e.x));
        e.y = Math.min(FIELD.height + 30, Math.max(-30, e.y));
      } else {
        e.x = Math.min(FIELD.width - 80, Math.max(80, e.x));
        e.y = Math.min(240, Math.max(70, e.y));
        if (e.fireTimer <= 0) {
          e.fireTimer = 1.5;
          for (let k = 0; k < 8; k += 1) {
            const a = (k / 8) * Math.PI * 2 + state.time * 0.8;
            fireOrb(e, a, 130 + state.wave * 4);
          }
        }
      }
      const rr = e.radius + PLAYER.radius;
      const d2 = dist2(e.x, e.y, player.x, player.y);
      if (d2 < rr * rr) {
        events = hurtPlayer(e.kind, events);
        if (events & EVENT_OVER) return events;
        if (e.kind !== KIND_BOSS) { e.active = false; burst(e.x, e.y, '#ff5470', 10, 220); }
        continue;
      }
      // Graze: close enough to feel, far enough to live — the risk that pays.
      if (!e.grazed && d2 < (rr + PLAYER.grazeRadius) * (rr + PLAYER.grazeRadius)) {
        e.grazed = true;
        state.grazes += 1;
        addChain(1);
        addScore(SCORE.graze, e.x, e.y - 20, 'GRAZE');
        events |= EVENT_GRAZE;
      }
    }

    // --- enemy orbs ---
    for (const o of orbs) {
      if (!o.active) continue;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      if (o.x < -20 || o.x > FIELD.width + 20 || o.y < -20 || o.y > FIELD.height + 20) { o.active = false; continue; }
      const rr = o.radius + PLAYER.radius;
      if (dist2(o.x, o.y, player.x, player.y) < rr * rr) {
        o.active = false;
        events = hurtPlayer(KIND_BOSS, events);
        if (events & EVENT_OVER) return events;
      }
    }

    // --- pickups: drift, magnet, collect ---
    const magnet = PICKUP.magnetBase + state.loadout.magnet;
    for (const p of pickups) {
      if (!p.active) continue;
      const d2p = dist2(p.x, p.y, player.x, player.y);
      if (d2p < magnet * magnet) {
        const d = Math.sqrt(d2p) || 1;
        p.vx += ((player.x - p.x) / d) * 900 * dt;
        p.vy += ((player.y - p.y) / d) * 900 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96; p.vy *= 0.96;
      if (d2p < (PLAYER.radius + PICKUP.emberRadius + 6) * (PLAYER.radius + PICKUP.emberRadius + 6)) {
        p.active = false;
        if (p.kind === 'ember') {
          state.embers += 1;
          state.shards += SCORE.ember * state.loadout.emberValue;
          // Ember is currency, not a kill: flat value, never multiplied.
          state.score += SCORE.ember * state.loadout.emberValue;
          events |= EVENT_EMBER;
        } else if (p.kind === 'heart') {
          if (state.lives < state.loadout.maxLives) {
            state.lives += 1;
            state.loadout.lives = state.lives;
          } else state.score += 500;
          popup(p.x, p.y, '+1 NYAWA', '#ff6b81', 20, true);
          events |= EVENT_HEART;
        } else {
          player.overdrive = PICKUP.overdriveSeconds;
          popup(p.x, p.y, 'OVERDRIVE!', '#6ef3ff', 20, true);
          events |= EVENT_EMBER;
        }
        burst(p.x, p.y, '#ffe066', 6, 160);
      }
      if (p.y > FIELD.height + 20) p.active = false;
    }

    // --- wave clear: everything spawned is dead ---
    if (state.spawnRemaining === 0 && state.spawned > 0) {
      let alive = false;
      for (const e of enemies) if (e.active) { alive = true; break; }
      if (!alive) events |= clearWave();
    }
    return events;
  }

  reset();
  return { state, reset, startRun, step, beginWave, nextWave, chooseUpgrade, skipUpgrade };
}
