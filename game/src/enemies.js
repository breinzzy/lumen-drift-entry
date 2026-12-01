// Enemy kinds and how a wave is built: what spawns, in what readable pattern,
// and how the boss fights. The world owns the pools; this file only decides
// the shape of each wave and how each kind moves and attacks.
import { ENEMY, FIELD, WAVE } from './config.js';

export const KIND_MOTH = 'moth';
export const KIND_MITE = 'mite';
export const KIND_DARTER = 'darter';
export const KIND_SPLITTER = 'splitter';
export const KIND_MINE = 'mine';
export const KIND_BOSS = 'boss';

/** Spawn patterns: a readable shape the player can learn, not a random scatter. */
const PATTERNS = ['ring', 'line', 'arc', 'pair'];

/** Spawn points just inside the field edge, so the wave reads at once. */
function edgePoint(random, index, count) {
  const perimeter = 2 * (FIELD.width + FIELD.height);
  const d = ((index / count) * perimeter + random() * 40) % perimeter;
  if (d < FIELD.width) return { x: d, y: 30 };
  if (d < FIELD.width + FIELD.height) return { x: FIELD.width - 30, y: d - FIELD.width };
  if (d < 2 * FIELD.width + FIELD.height) return { x: FIELD.width - (d - FIELD.width - FIELD.height), y: FIELD.height - 60 };
  return { x: 30, y: FIELD.height - (d - 2 * FIELD.width - FIELD.height) };
}

/** Which kinds a wave may use: mites from wave 2, darters from 3, splitters from 4, mines from 5. */
export function kindsForWave(wave) {
  const kinds = [KIND_MOTH, KIND_MOTH, KIND_MOTH];
  if (wave >= 2) kinds.push(KIND_MITE, KIND_MITE);
  if (wave >= 3) kinds.push(KIND_DARTER);
  if (wave >= 4) kinds.push(KIND_SPLITTER);
  if (wave >= 5) kinds.push(KIND_MINE);
  return kinds;
}

export function isBossWave(wave) {
  return wave % WAVE.bossEvery === 0;
}

/** How many enemies a wave holds (the boss is extra, on top of this budget). */
export function waveBudget(wave) {
  return WAVE.baseBudget + WAVE.budgetPerWave * wave;
}

export function spawnIntervalForWave(wave) {
  return Math.max(WAVE.minSpawnInterval, WAVE.spawnInterval * 0.94 ** (wave - 1));
}

/**
 * Fill one spawn event: pick a pattern and a kind, and return the spawn points.
 * The caller places the enemies; the pattern is what the player reads.
 */
export function nextSpawn(random, wave) {
  const kinds = kindsForWave(wave);
  const kind = kinds[Math.floor(random() * kinds.length)];
  const pattern = PATTERNS[Math.floor(random() * PATTERNS.length)];
  const count = pattern === 'pair' ? 2 : pattern === 'line' ? 6 : pattern === 'arc' ? 5 : 8;
  const points = [];
  for (let i = 0; i < count; i += 1) points.push(edgePoint(random, i, count));
  return { kind, pattern, points };
}

/** Base stats for a kind on this wave: hp and speed grow, so waves escalate. */
export function statsFor(kind, wave) {
  const base = ENEMY[kind];
  const hpScale = kind === KIND_BOSS ? 1 + 0.25 * (wave / WAVE.bossEvery - 1) : 1 + Math.floor((wave - 1) / 4) * 0.5;
  return {
    hp: Math.max(1, Math.round(base.hp * hpScale)),
    speed: base.speed * (1 + 0.05 * (wave - 1)),
    radius: base.radius,
    score: base.score,
  };
}

/**
 * Steer one enemy for a step. Returns nothing; mutates the enemy's velocity.
 * - moth: chases with a sine wobble, so its path reads as a weave.
 * - mite: chases fast and straight, the thing to shoot first.
 * - darter: holds still to telegraph, then lunges; the telegraph is the warning.
 * - splitter / mine: drift slowly toward the player.
 * - boss: strafes in a wide arc and fires spiral orbs on a timer.
 */
export function steerEnemy(enemy, player, dt, time) {
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;
  if (enemy.kind === KIND_MOTH) {
    const wobble = Math.sin(time * 3 + enemy.seed * 6) * 0.6;
    enemy.vx = (nx - ny * wobble) * enemy.speed;
    enemy.vy = (ny + nx * wobble) * enemy.speed;
  } else if (enemy.kind === KIND_MITE) {
    enemy.vx = nx * enemy.speed;
    enemy.vy = ny * enemy.speed;
  } else if (enemy.kind === KIND_DARTER) {
    enemy.telegraph -= dt;
    if (enemy.telegraph > 0) {
      // Telegraph: freeze and flash, so the lunge never feels unfair.
      enemy.vx = 0;
      enemy.vy = 0;
    } else {
      enemy.vx = nx * enemy.speed * 2.6;
      enemy.vy = ny * enemy.speed * 2.6;
      if (dist < enemy.radius + player.radius + 6) enemy.telegraph = 1.1;
    }
  } else if (enemy.kind === KIND_SPLITTER || enemy.kind === KIND_MINE) {
    enemy.vx = nx * enemy.speed;
    enemy.vy = ny * enemy.speed;
  } else if (enemy.kind === KIND_BOSS) {
    // Strafe: circle the player at range, never ramming straight in.
    const orbit = Math.sin(time * 0.7 + enemy.seed) * 0.8;
    enemy.vx = (-ny * orbit + nx * 0.15) * enemy.speed * 2.2;
    enemy.vy = (nx * orbit + ny * 0.15) * enemy.speed * 2.2;
    enemy.fireTimer -= dt;
  }
}
