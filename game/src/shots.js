// The screenshot scenes behind ?shot=boss|play|shop|win (plus title|end
// for testing). Each one plays the real rules forward from a fresh world,
// steered by an autopilot (keep clear of fire, chase the nearest flame,
// refill at a hydrant when the tank runs low, rescue anyone close by),
// so the frame is what a real game looks like and the same seed always
// gives the same frame. The four submitted shots copy the winners'
// structure: the cover is the final floor's boss at its tensest, the
// second is the signature mechanic (spraying a spreading fire while a
// person waves for help), the third is the between-floor decision screen,
// and the fourth is the debrief with its grades.
import { FIELD, PLAYER, STEP } from './config.js';
import { HYDRANTS } from './fires.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_UPGRADE, SCREEN_WIN } from './render.js';

const TITLE_SECONDS = 5;
const PLAY_SECONDS = 150;
const END_LIMIT_SECONDS = 600;
const WIN_LIMIT_SECONDS = 900;

/** Steer toward the nearest flame (or the boss), stopping at spray range;
 *  detour to a hydrant when the tank runs low, and to a person nearby.
 *  `refilling` is sticky: once the tank runs low the pilot fills it to
 *  nearly full before fighting again, or it would spray its way dry on the
 *  walk back and hover at the hydrant forever. */
function autopilotMove(state, bossMode = false, refilling = false) {
  const p = state.player;
  let tx = null;
  let ty = null;
  let stopAt = 200;

  // The tank is the game's clock: refill before it runs dry.
  if (refilling) {
    let bd = Infinity;
    for (const h of HYDRANTS) {
      const d = Math.hypot(h.x - p.x, h.y - p.y);
      if (d < bd) { bd = d; tx = h.x; ty = h.y; }
    }
    stopAt = 40;
  } else {
    // A person close by is worth the detour: one touch rescues them.
    let person = null;
    let pd = 150;
    for (const personEntry of state.people) {
      if (!personEntry.active || personEntry.rescued) continue;
      const d = Math.hypot(personEntry.x - p.x, personEntry.y - p.y);
      if (d < pd) { pd = d; person = personEntry; }
    }
    if (person) { tx = person.x; ty = person.y; stopAt = 20; }
    else {
      let target = null;
      let td = Infinity;
      if (bossMode && state.boss && state.boss.active) {
        target = state.boss;
      } else {
        for (const f of state.fires) {
          if (!f.active) continue;
          const d = Math.hypot(f.x - p.x, f.y - p.y);
          if (d < td) { td = d; target = f; }
        }
      }
      if (target) { tx = target.x; ty = target.y; }
    }
  }

  let mx = 0;
  let my = 0;
  if (tx !== null) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > stopAt) { mx = dx / d; my = dy / d; }
  }
  // Flee anything that can burn: a fire underfoot, or an ember closing in.
  for (const f of state.fires) {
    if (!f.active) continue;
    const dx = p.x - f.x;
    const dy = p.y - f.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < f.radius + PLAYER.radius + 26) { mx += (dx / d) * 1.5; my += (dy / d) * 1.5; }
  }
  for (const e of state.embers) {
    if (!e.active) continue;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 70) { mx += (dx / d) * 1.2; my += (dy / d) * 1.2; }
  }
  const len = Math.hypot(mx, my) || 1;
  return { x: mx / len, y: my / len };
}

function autopilotAim(state, bossMode = false) {
  const p = state.player;
  let target = null;
  let td = Infinity;
  if (bossMode && state.boss && state.boss.active) {
    target = state.boss;
  } else {
    for (const f of state.fires) {
      if (!f.active) continue;
      const d = Math.hypot(f.x - p.x, f.y - p.y);
      if (d < td) { td = d; target = f; }
    }
  }
  if (target) return { x: target.x, y: target.y };
  return { x: FIELD.width / 2, y: 120 };
}

/**
 * Play the real rules forward until `stop(state)` is true or `seconds` run
 * out. Floor clears are handled (first upgrade, then the next floor), so a
 * full campaign can be played through. Returns 'over' | 'win' | 'stop' |
 * 'timeout'. `mode` is 'safe' (chase flames, refill, rescue) or a function
 * of state returning a move/aim/fire triple.
 */
function playUntil(world, stop, seconds, mode = 'safe') {
  const state = world.state;
  const steps = Math.floor(seconds / STEP);
  // Sticky refill: once the tank runs low the pilot fills it to nearly
  // full before fighting again.
  let refilling = false;
  for (let i = 0; i < steps; i += 1) {
    if (state.floorState === 'over') return 'over';
    if (state.floorState === 'won') return 'win';
    // The stop is checked before a clear is handled, so a shot can stage
    // the exact moment a floor clears (the shop screen) instead of the
    // next floor.
    if (stop(state)) return 'stop';
    if (state.floorState === 'clear') {
      world.chooseUpgrade(0);
      continue;
    }
    if (state.tank < 30) refilling = true;
    if (state.tank >= 85) refilling = false;
    let move;
    let aim;
    let fire = false;
    if (typeof mode === 'function') {
      ({ move, aim, fire } = mode(state));
    } else {
      const bossMode = mode === 'boss';
      move = autopilotMove(state, bossMode, refilling);
      aim = autopilotAim(state, bossMode);
      // Spray whenever a flame is in range and the tank is not empty —
      // and never while walking back from a refill.
      const p = state.player;
      for (const f of state.fires) {
        if (!f.active) continue;
        if (Math.hypot(f.x - p.x, f.y - p.y) <= state.loadout.range + f.radius) { fire = !refilling && state.tank > 0; break; }
      }
    }
    const events = world.step(STEP, { x: move.x, y: move.y, aimX: aim.x, aimY: aim.y }, fire);
    if (events & EVENT_OVER) return 'over';
    if (events & EVENT_WIN) return 'win';
  }
  return 'timeout';
}

function stageBoss(world) {
  world.startRun();
  world.beginFloor(7);
  world.state.collapse = 20;
  // Stop mid-spray with the boss hurt: the cover wants the hose running
  // and the boss on its last legs, not the pilot walking back from a hydrant.
  const result = playUntil(world, (s) => s.player.spraying && s.boss && s.boss.hp <= s.boss.maxHp * 0.65, 40, 'boss');
  return { screen: SCREEN_PLAY, best: world.state.score, result };
}

function stagePlay(world) {
  world.startRun();
  // Reach floor 3, then stop mid-fight: flames out, people waiting, tank half gone.
  const result = playUntil(world, (s) => s.floor === 3 && s.floorKills >= 4 && s.fires.filter((f) => f.active).length >= 3, PLAY_SECONDS, 'safe');
  return { screen: SCREEN_PLAY, best: world.state.score, result };
}

function stageShop(world) {
  world.startRun();
  const result = playUntil(world, (s) => s.floorState === 'clear' && s.floor === 2, PLAY_SECONDS, 'safe');
  return { screen: SCREEN_UPGRADE, best: world.state.score, result };
}

function stageWin(world) {
  world.startRun();
  const result = playUntil(world, () => false, WIN_LIMIT_SECONDS, 'safe');
  return { screen: SCREEN_WIN, best: world.state.score, result };
}

function stageTitle(world) {
  world.startRun();
  playUntil(world, () => false, TITLE_SECONDS, 'safe');
  return { screen: SCREEN_TITLE, best: 0, result: 'stop' };
}

function stageEnd(world) {
  world.startRun();
  const result = playUntil(world, () => false, END_LIMIT_SECONDS, 'safe');
  return { screen: SCREEN_OVER, best: world.state.score, result };
}

export function stageShot(name, world) {
  switch (name) {
    case 'boss': return stageBoss(world);
    case 'play': return stagePlay(world);
    case 'shop': return stageShop(world);
    case 'win': return stageWin(world);
    case 'title': return stageTitle(world);
    case 'end': return stageEnd(world);
    default: return { screen: SCREEN_PLAY, best: 0, result: 'stop' };
  }
}
