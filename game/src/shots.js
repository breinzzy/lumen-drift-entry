// The screenshot scenes behind ?shot=play|boss|title|end. Each one plays the
// real rules forward from a fresh world for a fixed time, steered by an
// autopilot (keep clear of what can kill, chase the nearest ember when that
// is safe, always fire at the nearest enemy), so the frame is what a real
// game looks like and the same seed always gives the same frame.
import { FIELD, PLAYER, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 5;
const PLAY_SECONDS = 150;
const BOSS_SECONDS = 26;
const END_LIMIT_SECONDS = 600;

/** Steer away from anything close, toward the nearest ember when safe. */
function autopilotMove(state) {
  const p = state.player;
  let mx = 0;
  let my = 0;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const danger = 150;
    if (d < danger) {
      const w = (danger - d) / danger;
      mx += (dx / d) * w * 2.2;
      my += (dy / d) * w * 2.2;
    }
  }
  for (const o of state.orbs) {
    if (!o.active) continue;
    const dx = p.x - o.x;
    const dy = p.y - o.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 110) {
      mx += (dx / d) * 1.6;
      my += (dy / d) * 1.6;
    }
  }
  // Never hug the walls: the middle is where the fight — and the camera — is.
  const margin = 130;
  if (p.x < margin) mx += (margin - p.x) / margin * 1.6;
  if (p.x > FIELD.width - margin) mx -= (p.x - (FIELD.width - margin)) / margin * 1.6;
  if (p.y < 110) my += (110 - p.y) / 110 * 1.6;
  if (p.y > FIELD.horizonY - 90) my -= (p.y - (FIELD.horizonY - 90)) / 90 * 1.6;
  // Chase the nearest ember when nothing is breathing down our neck.
  if (Math.hypot(mx, my) < 0.7) {
    let bestPickup = null;
    let bestD = Infinity;
    for (const pk of state.pickups) {
      if (!pk.active || pk.kind !== 'ember') continue;
      const d = Math.hypot(pk.x - p.x, pk.y - p.y);
      if (d < bestD) { bestD = d; bestPickup = pk; }
    }
    if (bestPickup) {
      mx += (bestPickup.x - p.x) / bestD;
      my += (bestPickup.y - p.y) / bestD;
    } else {
      mx += (FIELD.width / 2 - p.x) / 500;
      my += (FIELD.height * 0.55 - p.y) / 500;
    }
  }
  const len = Math.hypot(mx, my) || 1;
  return {
    x: mx / len > 0.3 ? 1 : mx / len < -0.3 ? -1 : 0,
    y: my / len > 0.3 ? 1 : my / len < -0.3 ? -1 : 0,
  };
}

/** Aim at the nearest enemy (or the boss), so the shots land where the action is. */
function autopilotAim(state) {
  const p = state.player;
  let target = null;
  let bestD = Infinity;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    const weight = e.kind === 'boss' ? d * 0.4 : d;
    if (weight < bestD) { bestD = weight; target = e; }
  }
  if (!target) return { x: p.x, y: p.y - 100 };
  return { x: target.x, y: target.y };
}

/** Dash when something is about to touch us and the dash is ready. */
function autopilotDash(state) {
  const p = state.player;
  if (p.dashCooldown > 0) return false;
  for (const e of state.enemies) {
    if (!e.active) continue;
    if (Math.hypot(e.x - p.x, e.y - p.y) < e.radius + PLAYER.radius + 26) return true;
  }
  return false;
}

/** One autopilot step. `reckless` ignores danger and chases kills, so it dies. */
function autopilotStep(world, reckless) {
  const state = world.state;
  let move;
  if (reckless) {
    const aim = autopilotAim(state);
    move = {
      x: aim.x > state.player.x + 8 ? 1 : aim.x < state.player.x - 8 ? -1 : 0,
      y: aim.y > state.player.y + 8 ? 1 : aim.y < state.player.y - 8 ? -1 : 0,
    };
  } else {
    move = autopilotMove(state);
  }
  const aim = autopilotAim(state);
  return world.step(STEP, {
    x: move.x, y: move.y, aimX: aim.x, aimY: aim.y,
    firing: true, dash: reckless ? false : autopilotDash(state),
  }, false);
}

/** Play forward until a busy mid-wave moment: wave 4 or later, 10+ alive. */
function playThroughWaves(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const state = world.state;
    if (state.waveState === 'clear') {
      world.chooseUpgrade(0);
      world.nextWave();
      continue;
    }
    const events = autopilotStep(world, false);
    if (events & EVENT_OVER) break;
    let alive = 0;
    let visible = 0;
    for (const e of state.enemies) {
      if (!e.active) continue;
      alive += 1;
      if (e.y > 20 && e.y < FIELD.height - 20 && e.x > 0 && e.x < FIELD.width) visible += 1;
    }
    if (state.waveState === 'fight' && state.wave === 4 && alive >= 10 && visible >= 8) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show. play is the cover: a busy wave-4 fight with a
 * combo running. boss is wave 5's RAJA NGENGAT. title is the title screen
 * over a drifting backdrop. end plays a reckless pilot until game over.
 */
export function stageShot(name, world) {
  if (name === 'title') {
    world.reset();
    for (let i = 0; i < TITLE_SECONDS / STEP; i += 1) world.step(STEP, null, true);
    return { screen: SCREEN_TITLE, best: 8450 };
  }
  if (name === 'boss') {
    world.reset();
    world.beginWave(5);
    for (let i = 0; i < BOSS_SECONDS / STEP; i += 1) {
      const events = autopilotStep(world, false);
      if (events & EVENT_OVER) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    world.startRun();
    for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
      if (world.state.waveState === 'clear') {
        world.skipUpgrade();
        world.nextWave();
        continue;
      }
      const events = autopilotStep(world, true);
      if (events & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  // play (the cover) and anything else: a strong run into the middle waves.
  world.startRun();
  playThroughWaves(world, PLAY_SECONDS);
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
