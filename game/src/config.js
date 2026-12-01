// LUMEN DRIFT — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, horizonY: 636 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 14,
  speed: 340,
  fireInterval: 0.16,
  bulletSpeed: 760,
  bulletRadius: 5,
  dashSpeed: 920,
  dashTime: 0.16,
  dashCooldown: 1.6,
  invulnerable: 1.6,
  grazeRadius: 46,
};

export const LIVES = 3;
export const MAX_LIVES = 5;

/** Enemy kinds. hp and speed grow with the wave; score is the base kill value. */
export const ENEMY = {
  moth: { hp: 1, speed: 125, radius: 16, score: 50 },
  mite: { hp: 1, speed: 185, radius: 9, score: 30 },
  darter: { hp: 2, speed: 130, radius: 14, score: 120 },
  splitter: { hp: 3, speed: 70, radius: 22, score: 150 },
  mine: { hp: 4, speed: 42, radius: 20, score: 100 },
  boss: { hp: 220, speed: 55, radius: 54, score: 2000 },
};

/** How a wave is built: budget of enemies, and how fast they arrive. */
export const WAVE = {
  baseBudget: 6,
  budgetPerWave: 4,
  spawnInterval: 0.6,
  minSpawnInterval: 0.22,
  bossEvery: 5,
};

/** Combo: each kill or graze adds chain; every 8 chain raises the multiplier, to x8. */
export const COMBO = { perLevel: 8, maxMultiplier: 8, decaySeconds: 3.0 };

/** Scoring that pays for risk: close kills and near-misses are worth more. */
export const SCORE = {
  graze: 25,
  closeKillBonus: 0.5,
  closeRange: 170,
  waveClear: 100,
  ember: 10,
};

export const PICKUP = {
  emberRadius: 10,
  magnetBase: 90,
  heartDropChance: 0.03,
  overdriveSeconds: 8,
};

export const POOL = { bullets: 128, enemies: 96, particles: 320, popups: 48, pickups: 64 };

export const PALETTE = {
  backdrop: '#070312',
  skyTop: '#12082e',
  skyBottom: '#2a0f45',
  sea: '#0a0618',
  lighthouse: '#1b1430',
  beam: 'rgba(255, 214, 120, 0.10)',
  player: '#ffb347',
  playerCore: '#fff3d6',
  bullet: '#ffd76a',
  enemyMoth: '#b678f0',
  enemyMite: '#ff9d5c',
  enemyDarter: '#ff5470',
  enemySplitter: '#58e6a0',
  enemyMine: '#8b93a3',
  enemyBoss: '#e548ff',
  enemyOrb: '#ff5ce1',
  ember: '#ffe066',
  heart: '#ff6b81',
  overdrive: '#6ef3ff',
  panel: 'rgba(16, 10, 36, 0.92)',
  panelEdge: '#ffb347',
  text: '#f5f0ff',
  muted: '#b9aed6',
  danger: '#ff5470',
  good: '#58e6a0',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'lumen-drift.best';

/** The hero: Rani, keeper of the last lighthouse, flying the skiff KUNANG-7. */
export const HERO = { name: 'RANI', ship: 'KUNANG-7', title: 'LUMEN DRIFT' };
export const STORY = 'Mercusuar terakhir padam. Rani terbang menembus gerombolan ngengat bayang untuk menyalakannya lagi.';
