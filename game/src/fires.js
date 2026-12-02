// Fire kinds and how a floor is built: what burns, in what readable pattern,
// and how the boss fights. The world owns the pools; this file only decides
// the shape of each floor and how each kind behaves.
import { FIELD, FIRE, FLOOR } from './config.js';

export const KIND_API = 'api';
export const KIND_BESAR = 'besar';
export const KIND_BOSS = 'boss';

/** Where fires can catch: room corners across the floor, away from the
 *  player's start and the stairwell exit. */
export const FIRE_POINTS = [
  { x: 150, y: 130 }, { x: 420, y: 120 }, { x: 700, y: 130 }, { x: 980, y: 120 }, { x: 1150, y: 140 },
  { x: 200, y: 300 }, { x: 500, y: 280 }, { x: 820, y: 300 }, { x: 1100, y: 290 },
  { x: 140, y: 480 }, { x: 430, y: 500 }, { x: 760, y: 490 }, { x: 1060, y: 480 },
  { x: 300, y: 600 }, { x: 900, y: 600 },
];

/** Where people wait to be rescued: desks, corners, the library stacks. */
export const PEOPLE_POINTS = [
  { x: 180, y: 200 }, { x: 640, y: 150 }, { x: 1120, y: 210 },
  { x: 320, y: 350 }, { x: 960, y: 360 },
  { x: 220, y: 540 }, { x: 640, y: 560 }, { x: 1080, y: 540 },
];

/** The hydrants: two red stations where the tank refills. */
export const HYDRANTS = [
  { x: 90, y: 620 },
  { x: 1190, y: 620 },
];

/** The stairwell exit: rescued people run here. */
export const EXIT = { x: 1190, y: 170 };

/** Which kinds a floor may use: big fires from floor 3, the boss on floor 7. */
export function kindsForFloor(floor) {
  const kinds = [KIND_API, KIND_API, KIND_API];
  if (floor >= 3) kinds.push(KIND_BESAR, KIND_BESAR);
  return kinds;
}

export function isBossFloor(floor) {
  return floor % FLOOR.bossFloor === 0;
}

/** How many fires a floor holds (the boss is extra, on top of this budget). */
export function floorBudget(floor) {
  return FLOOR.baseBudget + FLOOR.budgetPerFloor * floor;
}

export function spawnIntervalForFloor(floor) {
  return Math.max(FLOOR.minSpawnInterval, FLOOR.spawnInterval * 0.94 ** (floor - 1));
}

export function statsFor(kind) {
  const s = FIRE[kind];
  return { hp: s.hp, radius: s.radius, score: s.score, spreadSeconds: s.spreadSeconds };
}

/**
 * Fill one spawn event: pick a kind, return the points it catches on.
 * Big fires catch in pairs — two rooms at once, so the floor reads at once.
 */
export function nextSpawn(random, floor) {
  const kinds = kindsForFloor(floor);
  const kind = kinds[Math.floor(random() * kinds.length)];
  const count = kind === KIND_BESAR ? 2 : 1;
  const points = [];
  for (let i = 0; i < count; i += 1) {
    const pt = FIRE_POINTS[Math.floor(random() * FIRE_POINTS.length)];
    points.push({ x: pt.x + (random() - 0.5) * 60, y: pt.y + (random() - 0.5) * 40 });
  }
  return { kind, points };
}

/** The boss drifts slowly across the top of the floor, herding the player. */
export function steerBoss(boss, dt, time) {
  boss.x += Math.sin(time * 0.5) * 40 * dt;
  boss.y += Math.cos(time * 0.33) * 14 * dt;
}
