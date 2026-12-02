// Between-floor upgrades: the decision economy. Putting out a floor earns
// coins; the player spends them on one of three offered upgrades, or saves
// them for a bigger one later. Each upgrade has one clear job, and its effect
// is a number the player can feel on the next floor.
import { MAX_LIVES } from './config.js';

export const UPGRADES = [
  { id: 'nosel', name: 'NOSEL BESAR', desc: '+40% lebar semprotan', cost: 30, apply: (u) => { u.halfAngle = Math.min(1.0, u.halfAngle + 0.2); } },
  { id: 'tangki', name: 'TANGKI BESAR', desc: '+50 tangki air maks', cost: 40, apply: (u) => { u.tankMax += 50; } },
  { id: 'tekanan', name: 'TEKANAN TINGGI', desc: 'Semprot 15% lebih cepat', cost: 35, apply: (u) => { u.tickInterval = Math.max(0.06, u.tickInterval * 0.85); } },
  { id: 'sepatu', name: 'SEPATU CEPAT', desc: '+12% kecepatan gerak', cost: 25, apply: (u) => { u.speed *= 1.12; } },
  { id: 'selang', name: 'SELANG PANJANG', desc: '+60 jangkauan semprot', cost: 30, apply: (u) => { u.range += 60; } },
  { id: 'helm', name: 'HELM BAJA', desc: '+1 nyawa (maks 5)', cost: 80, apply: (u) => { u.maxLives = Math.min(MAX_LIVES, u.maxLives + 1); u.lives = Math.min(u.maxLives, u.lives + 1); } },
  { id: 'pompa', name: 'POMPA KUAT', desc: 'Hidran isi +25 air', cost: 25, apply: (u) => { u.hydrantBonus += 25; } },
];

/** The player's upgradeable numbers, in one place so render and world agree. */
export function createLoadout() {
  return {
    halfAngle: 0.5,
    tankMax: 100,
    tickInterval: 0.12,
    speed: 330,
    range: 260,
    maxLives: 3,
    lives: 3,
    hydrantBonus: 0,
  };
}

/**
 * Offer three upgrades the player can still use: skip a maxed one (helm at
 * max lives, nosel at its widest) and skip any the player cannot afford only
 * when a cheaper one exists — the player may always save coins instead.
 */
export function offerUpgrades(random, loadout, coins) {
  const usable = UPGRADES.filter((u) => {
    if (u.id === 'helm' && loadout.maxLives >= MAX_LIVES) return false;
    if (u.id === 'nosel' && loadout.halfAngle >= 1.0) return false;
    if (u.id === 'tekanan' && loadout.tickInterval <= 0.06) return false;
    return true;
  });
  const pool = [...usable];
  const offered = [];
  while (offered.length < 3 && pool.length > 0) {
    const index = Math.floor(random() * pool.length);
    offered.push(pool.splice(index, 1)[0]);
  }
  // Always offer a way forward: if nothing is affordable, the first card is free.
  if (offered.length > 0 && offered.every((u) => u.cost > coins)) offered[0] = { ...offered[0], cost: 0, desc: `${offered[0].desc} — GRATIS` };
  return offered;
}

/** Apply the chosen upgrade and charge its cost. Returns the coins left. */
export function buyUpgrade(offered, index, loadout, coins) {
  const pick = offered[index];
  if (!pick || pick.cost > coins) return { coins, bought: null };
  pick.apply(loadout);
  return { coins: coins - pick.cost, bought: pick };
}
