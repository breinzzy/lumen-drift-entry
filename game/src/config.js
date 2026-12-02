// SIAGA API — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, horizonY: 636 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 14,
  speed: 330,
  invulnerable: 1.6,
};

/** The hose: a cone of water. Damage ticks while the trigger is held. */
export const HOSE = {
  range: 260,
  halfAngle: 0.5,
  tickInterval: 0.12,
  damagePerTick: 1,
  closeRange: 120,
  closeBonus: 0.5,
  drainPerSecond: 20,
  tankMax: 100,
  hydrantRate: 60,
  hydrantRadius: 70,
};

export const LIVES = 3;
export const MAX_LIVES = 5;

/** Fire kinds. hp grows with the floor; score is the base put-out value. */
export const FIRE = {
  api: { hp: 2, radius: 16, score: 50, spreadSeconds: 14 },
  besar: { hp: 5, radius: 24, score: 120, spreadSeconds: 9 },
  boss: { hp: 90, radius: 54, score: 2000, spreadSeconds: 6 },
};

/** How a floor is built: budget of fires, and how fast they arrive. */
export const FLOOR = {
  baseBudget: 6,
  budgetPerFloor: 2,
  spawnInterval: 0.9,
  minSpawnInterval: 0.4,
  bossFloor: 7,
  maxFires: 18,
};

/** The campaign: seven floors of Gedung Merdeka until the building is safe.
 *  Each floor has a name, a goal the player can read at a glance, a collapse
 *  timer, and the radio line Komandan Sari sends that floor. */
export const FLOORS = [
  { name: 'LANTAI 1', sub: 'LOBI', goal: 'fires', goalText: 'Padamkan 6 api', target: 6, collapse: 100, people: 2,
    radio: 'SARI: Bara, api mulai dari meja resepsionis. Basahi dulu, baru naik.' },
  { name: 'LANTAI 2', sub: 'KANTOR', goal: 'fires', goalText: 'Padamkan 8 api', target: 8, collapse: 100, people: 3,
    radio: 'SARI: Kertas beterbangan di lantai 2 — api suka kertas. Jangan kasih dia makan.' },
  { name: 'LANTAI 3', sub: 'ARSIP', goal: 'people', goalText: 'Selamatkan 3 warga', target: 3, collapse: 100, people: 3,
    radio: 'SARI: Ada tiga orang kejebak di arsip. Dokumen bisa dicetak ulang — mereka tidak.' },
  { name: 'LANTAI 4', sub: 'KANTIN', goal: 'fires', goalText: 'Padamkan 10 api', target: 10, collapse: 110, people: 3,
    radio: 'SARI: Kompor kantin meledak, Bara. Gas masih nyala — padamkan cepat.' },
  { name: 'LANTAI 5', sub: 'PERPUSTAKAAN', goal: 'people', goalText: 'Selamatkan 4 warga', target: 4, collapse: 110, people: 4,
    radio: 'SARI: Empat pembaca kejebak di antara rak. Rak buku itu bahan bakar, Bara.' },
  { name: 'LANTAI 6', sub: 'ATAP', goal: 'fires', goalText: 'Padamkan 12 api', target: 12, collapse: 120, people: 4,
    radio: 'SARI: Tangga terakhir sebelum atap. Kalau lantai 6 bersih, si jago kehabisan jalan.' },
  { name: 'LANTAI 7', sub: 'SI JAGO MERAH', goal: 'boss', goalText: 'Kalahkan SI JAGO MERAH', target: 1, collapse: 150, people: 5,
    radio: 'SARI: Dia di atap, Bara. Padamkan rajanya, dan gedung ini selamat.' },
];
export const FLOOR_COUNT = 7;
export const PEOPLE_TOTAL = 24;

/** Combo: each fire out or rescue adds chain; every 8 chain raises the multiplier, to x8. */
export const COMBO = { perLevel: 8, maxMultiplier: 8, decaySeconds: 3.0 };

/** Scoring that pays for risk: close sprays and rescues are worth more. */
export const SCORE = {
  rescue: 150,
  closeKillBonus: 0.5,
  floorClear: 100,
  coin: 10,
};

export const PICKUP = {
  coinRadius: 10,
  magnetBase: 90,
};

export const POOL = { fires: 96, embers: 128, people: 32, particles: 320, popups: 48, pickups: 64 };

export const PALETTE = {
  backdrop: '#0a0806',
  floorTop: '#241a12',
  floorBottom: '#171009',
  wall: '#2e2115',
  wallEdge: '#4a3520',
  windowGlow: '#ffd76a',
  player: '#ffcf3d',
  playerGear: '#2b2b2b',
  helmet: '#ffe066',
  water: '#4fc3f7',
  waterDeep: '#0288d1',
  fireOuter: '#ff6d00',
  fireMid: '#ffa000',
  fireCore: '#fff176',
  ember: '#ff5722',
  person: '#58e6a0',
  personShirt: '#e8f5e9',
  hydrant: '#e53935',
  exitSign: '#58e6a0',
  smoke: 'rgba(120, 120, 120, 0.25)',
  panel: 'rgba(20, 12, 6, 0.92)',
  panelEdge: '#ffcf3d',
  text: '#fff8e1',
  muted: '#c9b896',
  danger: '#ff5252',
  good: '#58e6a0',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'siaga-api.best';

/** The hero: Bara, firefighter of Gedung Merdeka, Jakarta. */
export const HERO = { name: 'BARA', unit: 'REGU 7', title: 'SIAGA API' };
export const STORY = 'Gedung Merdeka terbakar. Bara harus memadamkan 7 lantai dan menyelamatkan 24 warga sebelum gedung runtuh. Air adalah nyawamu — semprot api, selamatkan warga, isi tangki di hidran.';
