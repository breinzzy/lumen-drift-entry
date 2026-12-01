// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// play, upgrade (between waves), paused and game over.
//
// ?seed=N fixes the spawn pattern. ?shot=play|boss|title|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, LIVES, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BOSS, EVENT_EMBER, EVENT_GRAZE, EVENT_HEART, EVENT_HIT, EVENT_KILL, EVENT_OVER, EVENT_WAVE_CLEAR } from './world.js';
import { ACTION_CONFIRM, ACTION_DASH, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_UPGRADE, upgradeCardRects } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
// ?debug=1 exposes the world for headless play-testing; off in normal play.
if (params.get('debug') === '1') window.__lumen = { world };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, { screen: scene.screen, best: scene.best });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.startRun();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Bermain. ${LIVES} nyawa. Wave 1.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.gameOver();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Skor ${world.state.score}. Terbaik ${best}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_KILL) audio.hit();
    if (events & EVENT_EMBER) audio.pickup();
    if (events & EVENT_GRAZE) audio.graze();
    if (events & EVENT_HEART) audio.upgrade();
    if (events & EVENT_BOSS) {
      audio.bossWarn();
      announce('RAJA NGENGAT datang!');
    }
    if (events & EVENT_WAVE_CLEAR) {
      audio.waveClear();
      screen = SCREEN_UPGRADE;
      announce(`Wave ${world.state.wave} clear. Pilih upgrade.`);
    }
    if (events & EVENT_HIT) {
      audio.hurt();
      announce(`${world.state.deathReason} ${world.state.lives} nyawa tersisa.`);
    }
    if (events & EVENT_OVER) endGame();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, null, true);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const steer = input.steer();
    const aim = input.aim();
    const events = world.step(STEP, {
      x: steer.x, y: steer.y, aimX: aim.x, aimY: aim.y,
      firing: input.isFiring(), dash: input.takeDash(),
    }, false);
    handleEvents(events);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Suara mati.' : 'Suara hidup.');
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) startGame();
      return;
    }
    if (screen === SCREEN_OVER) {
      if (actions & (ACTION_CONFIRM | ACTION_RESTART)) startGame();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Lanjut.');
      }
      return;
    }
    if (screen === SCREEN_UPGRADE) {
      // Buy with 1-3, click a card, or skip the shop with S / Enter.
      const pick = input.takePick();
      let bought = null;
      if (pick >= 1 && pick <= 3) {
        bought = world.chooseUpgrade(pick - 1);
      } else if (input.takeClick()) {
        const aim = input.aim();
        const rects = upgradeCardRects();
        for (let i = 0; i < 3; i += 1) {
          const r = rects[i];
          if (aim.x >= r.x && aim.x <= r.x + r.w && aim.y >= r.y && aim.y <= r.y + r.h) {
            bought = world.chooseUpgrade(i);
            break;
          }
        }
      }
      if (bought) {
        audio.upgrade();
        announce(`${bought.name} dibeli.`);
        world.nextWave();
        screen = SCREEN_PLAY;
        announce(`Wave ${world.state.wave}.`);
      }
      return;
    }
    // SCREEN_PLAY
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    }
  }

  /** The S key (skip the shop) is read here, before the frame's step. */
  function handleSkipKey(event) {
    if (screen === SCREEN_UPGRADE && (event.code === 'KeyS' || event.code === 'Enter')) {
      world.skipUpgrade();
      world.nextWave();
      screen = SCREEN_PLAY;
      announce(`Wave ${world.state.wave}.`);
    }
  }
  window.addEventListener('keydown', handleSkipKey);

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, { screen, best });
  }

  // Leaving the tab pauses a running game rather than letting moths swarm unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    }
  });

  announce('LUMEN DRIFT. Tekan Spasi atau klik untuk mulai.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
