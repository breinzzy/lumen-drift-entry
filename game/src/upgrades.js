// Between-wave upgrades: the decision economy. Clearing a wave earns ember
// shards; the player spends them on one of three offered upgrades, or saves
// them for a bigger one later. Each upgrade has one clear job, and its effect
// is a number the player can feel on the next wave.
import { MAX_LIVES } from './config.js';

export const UPGRADES = [
  { id: 'rapid', name: 'TEMBAKAN CEPAT', desc: '+18% kecepatan tembak', cost: 30, apply: (u) => { u.fireRate *= 1.18; } },
  { id: 'spread', name: 'KIPAS EMBER', desc: '+1 peluru menyebar', cost: 60, apply: (u) => { u.spread = Math.min(3, u.spread + 1); } },
  { id: 'pierce', name: 'TOMBOL TEMBUS', desc: 'Peluru menembus +1 musuh', cost: 50, apply: (u) => { u.pierce = Math.min(3, u.pierce + 1); } },
  { id: 'magnet', name: 'MAGNET BINTANG', desc: '+70 jangkauan tarik ember', cost: 25, apply: (u) => { u.magnet += 70; } },
  { id: 'hull', name: 'LAMBUNG +1', desc: '+1 nyawa (maks 5)', cost: 80, apply: (u) => { u.maxLives = Math.min(MAX_LIVES, u.maxLives + 1); u.lives = Math.min(u.maxLives, u.lives + 1); } },
  { id: 'dash', name: 'DASH KILAT', desc: 'Dash pulih 35% lebih cepat', cost: 40, apply: (u) => { u.dashCooldown *= 0.65; } },
  { id: 'speed', name: 'LAYAR ANGIN', desc: '+12% kecepatan gerak', cost: 25, apply: (u) => { u.speed *= 1.12; } },
  { id: 'greed', name: 'PANEN RAKUS', desc: 'Ember bernilai 2x lipat (maks 4x)', cost: 45, apply: (u) => { u.emberValue = Math.min(4, u.emberValue * 2); } },
];

/** The player's upgradeable numbers, in one place so render and world agree. */
export function createLoadout() {
  return {
    fireRate: 1,
    spread: 0,
    pierce: 0,
    magnet: 0,
    maxLives: 3,
    lives: 3,
    dashCooldown: 1.6,
    speed: 340,
    emberValue: 1,
  };
}

/**
 * Offer three upgrades the player can still use: skip a maxed one (spread 3,
 * pierce 3, hull at max lives) and skip any the player cannot afford only
 * when a cheaper one exists — the player may always save shards instead.
 */
export function offerUpgrades(random, loadout, shards) {
  const usable = UPGRADES.filter((u) => {
    if (u.id === 'spread' && loadout.spread >= 3) return false;
    if (u.id === 'pierce' && loadout.pierce >= 3) return false;
    if (u.id === 'greed' && loadout.emberValue >= 4) return false;
    if (u.id === 'hull' && loadout.maxLives >= MAX_LIVES) return false;
    return true;
  });
  const pool = [...usable];
  const offered = [];
  while (offered.length < 3 && pool.length > 0) {
    const index = Math.floor(random() * pool.length);
    offered.push(pool.splice(index, 1)[0]);
  }
  // Always offer a way forward: if nothing is affordable, the first card is free.
  if (offered.length > 0 && offered.every((u) => u.cost > shards)) offered[0] = { ...offered[0], cost: 0, desc: `${offered[0].desc} — GRATIS` };
  return offered;
}

/** Apply the chosen upgrade and charge its cost. Returns the shards left. */
export function buyUpgrade(offered, index, loadout, shards) {
  const pick = offered[index];
  if (!pick || pick.cost > shards) return { shards, bought: null };
  pick.apply(loadout);
  return { shards: shards - pick.cost, bought: pick };
}
