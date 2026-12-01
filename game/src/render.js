// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Every sprite is drawn from paths and gradients —
// no image files — so the game loads nothing. The HUD is the arcade contract:
// score big at the top, lives as hearts in a corner, the wave number, and a
// game-over panel that shows the final score.
import { FIELD, FONT, HERO, LIVES, PALETTE, PLAYER, SCORE, STORY } from './config.js';
import { KIND_BOSS, KIND_DARTER, KIND_MINE, KIND_MITE, KIND_MOTH, KIND_SPLITTER } from './enemies.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_UPGRADE = 'upgrade';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 680, line: 32 };
const HEART = { size: 20, gap: 8 };

/** The three upgrade cards, in field coordinates, so the loop can click them. */
export function upgradeCardRects() {
  const w = 300;
  const h = 190;
  const y = 250;
  const gap = 24;
  const total = w * 3 + gap * 2;
  const x0 = (FIELD.width - total) / 2;
  return [0, 1, 2].map((i) => ({ x: x0 + i * (w + gap), y, w, h }));
}

function fmt(n) {
  return n.toLocaleString('en-US');
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `700 ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function textLight(value, x, y, size, color, align, baseline) {
    if (!fonts.has(-size)) fonts.set(-size, `400 ${size}px ${FONT}`);
    context.font = fonts.get(-size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  function glowCircle(x, y, r, color) {
    context.save();
    context.shadowColor = color;
    context.shadowBlur = 14;
    circle(x, y, r, color);
    context.restore();
  }

  function drawBackdrop(state) {
    const g = context.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.75, PALETTE.skyBottom);
    g.addColorStop(1, PALETTE.sea);
    context.fillStyle = g;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stars: three parallax layers, twinkling with time.
    for (const s of state.stars) {
      const tw = 0.45 + 0.55 * Math.abs(Math.sin(state.time * (0.6 + s.layer * 0.3) + s.phase));
      context.globalAlpha = tw * (0.35 + s.layer * 0.2);
      context.fillStyle = '#fff6d8';
      context.fillRect(s.x, s.y, s.size, s.size);
    }
    context.globalAlpha = 1;
    // The lighthouse beam sweeps the sky: the signature of the game.
    const beamAngle = -Math.PI / 2 + Math.sin(state.time * 0.35) * 0.9;
    const lx = FIELD.width / 2;
    const ly = FIELD.horizonY;
    context.save();
    context.translate(lx, ly);
    context.rotate(beamAngle + Math.PI / 2);
    const beam = context.createLinearGradient(0, 0, 0, -560);
    beam.addColorStop(0, 'rgba(255, 214, 120, 0.20)');
    beam.addColorStop(1, 'rgba(255, 214, 120, 0)');
    context.fillStyle = beam;
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(-70, -560);
    context.lineTo(70, -560);
    context.closePath();
    context.fill();
    context.restore();
    // Harbour silhouette and the lighthouse itself along the bottom edge.
    context.fillStyle = PALETTE.lighthouse;
    context.fillRect(0, FIELD.horizonY, FIELD.width, FIELD.height - FIELD.horizonY);
    context.fillRect(lx - 26, FIELD.horizonY - 86, 52, 86);
    context.beginPath();
    context.moveTo(lx - 30, FIELD.horizonY - 86);
    context.lineTo(lx, FIELD.horizonY - 112);
    context.lineTo(lx + 30, FIELD.horizonY - 86);
    context.closePath();
    context.fill();
    glowCircle(lx, FIELD.horizonY - 96, 10, '#ffd76a');
    context.fillStyle = '#0a0618';
    context.fillRect(60, FIELD.horizonY - 26, 150, 26);
    context.fillRect(FIELD.width - 230, FIELD.horizonY - 18, 170, 18);
  }

  function drawPickups(state) {
    for (const p of state.pickups) {
      if (!p.active) continue;
      if (p.kind === 'ember') {
        glowCircle(p.x, p.y, 7, PALETTE.ember);
        context.fillStyle = '#7a5200';
        context.beginPath();
        context.moveTo(p.x, p.y - 4);
        context.lineTo(p.x + 3, p.y + 3);
        context.lineTo(p.x - 3, p.y + 3);
        context.closePath();
        context.fill();
      } else if (p.kind === 'heart') {
        context.save();
        context.translate(p.x, p.y);
        context.fillStyle = PALETTE.heart;
        context.shadowColor = PALETTE.heart;
        context.shadowBlur = 12;
        context.beginPath();
        context.moveTo(0, 6);
        context.bezierCurveTo(-12, -6, -6, -14, 0, -6);
        context.bezierCurveTo(6, -14, 12, -6, 0, 6);
        context.fill();
        context.restore();
      } else {
        glowCircle(p.x, p.y, 9, PALETTE.overdrive);
        text('×2', p.x, p.y + 5, 13, '#062a30', 'center');
      }
    }
  }

  function drawEnemy(e, state) {
    const t = state.time;
    if (e.kind === KIND_MOTH) {
      const flap = Math.sin(t * 10 + e.seed * 9) * 0.5;
      context.save();
      context.translate(e.x, e.y);
      context.rotate(Math.sin(t * 3 + e.seed * 6) * 0.2);
      context.fillStyle = PALETTE.enemyMoth;
      context.beginPath();
      context.ellipse(-11, -4 - flap * 6, 12, 7 - flap * 3, -0.5, 0, Math.PI * 2);
      context.ellipse(11, -4 - flap * 6, 12, 7 - flap * 3, 0.5, 0, Math.PI * 2);
      context.fill();
      circle(0, 0, 8, '#d9b3ff');
      context.fillStyle = '#2a0f45';
      circle(-3, -2, 2, '#2a0f45');
      circle(3, -2, 2, '#2a0f45');
      context.restore();
    } else if (e.kind === KIND_MITE) {
      glowCircle(e.x, e.y, e.radius, PALETTE.enemyMite);
      context.fillStyle = '#5c2a00';
      circle(e.x - 3, e.y - 2, 2, '#5c2a00');
      circle(e.x + 3, e.y - 2, 2, '#5c2a00');
    } else if (e.kind === KIND_DARTER) {
      context.save();
      context.translate(e.x, e.y);
      const ang = Math.atan2(state.player.y - e.y, state.player.x - e.x);
      context.rotate(ang);
      if (e.telegraph > 0) {
        // Telegraph: flashing outline and a thin aim line, so the lunge is fair.
        context.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 18));
        context.strokeStyle = PALETTE.enemyDarter;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(e.radius, 0);
        context.lineTo(70, 0);
        context.stroke();
        context.globalAlpha = 1;
      }
      context.fillStyle = PALETTE.enemyDarter;
      context.beginPath();
      context.moveTo(18, 0);
      context.lineTo(-10, -11);
      context.lineTo(-4, 0);
      context.lineTo(-10, 11);
      context.closePath();
      context.fill();
      context.restore();
    } else if (e.kind === KIND_SPLITTER) {
      context.save();
      context.translate(e.x, e.y);
      context.rotate(t * 0.8 + e.seed);
      context.fillStyle = PALETTE.enemySplitter;
      context.beginPath();
      for (let k = 0; k < 6; k += 1) {
        const a = (k / 6) * Math.PI * 2;
        const px = Math.cos(a) * e.radius;
        const py = Math.sin(a) * e.radius;
        if (k === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.restore();
      circle(e.x, e.y, 7, '#0c3d24');
      // Crack lines show it splits when it dies.
      context.strokeStyle = '#0c3d24';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(e.x - 8, e.y - 8);
      context.lineTo(e.x + 8, e.y + 8);
      context.moveTo(e.x + 8, e.y - 8);
      context.lineTo(e.x - 8, e.y + 8);
      context.stroke();
    } else if (e.kind === KIND_MINE) {
      const pulse = 1 + Math.sin(t * 5 + e.seed * 8) * 0.12;
      context.save();
      context.translate(e.x, e.y);
      context.scale(pulse, pulse);
      context.fillStyle = PALETTE.enemyMine;
      for (let k = 0; k < 8; k += 1) {
        const a = (k / 8) * Math.PI * 2;
        context.beginPath();
        context.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
        context.lineTo(Math.cos(a) * 24, Math.sin(a) * 24);
        context.lineTo(Math.cos(a + 0.35) * 10, Math.sin(a + 0.35) * 10);
        context.closePath();
        context.fill();
      }
      circle(0, 0, 12, '#3a4152');
      context.restore();
      glowCircle(e.x, e.y, 5, PALETTE.danger);
    } else if (e.kind === KIND_BOSS) {
      const flap = Math.sin(t * 6) * 0.4;
      context.save();
      context.translate(e.x, e.y);
      context.shadowColor = PALETTE.enemyBoss;
      context.shadowBlur = 26;
      context.fillStyle = PALETTE.enemyBoss;
      context.beginPath();
      context.ellipse(-38, -14 - flap * 12, 40, 20, -0.45, 0, Math.PI * 2);
      context.ellipse(38, -14 - flap * 12, 40, 20, 0.45, 0, Math.PI * 2);
      context.fill();
      context.shadowBlur = 0;
      circle(0, 0, 30, '#7a1e8f');
      circle(0, 0, 20, '#b678f0');
      context.fillStyle = '#2a0f45';
      circle(-9, -4, 4, '#2a0f45');
      circle(9, -4, 4, '#2a0f45');
      context.strokeStyle = '#ffd76a';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(-14, -22);
      context.quadraticCurveTo(-22, -44, -34, -48);
      context.moveTo(14, -22);
      context.quadraticCurveTo(22, -44, 34, -48);
      context.stroke();
      context.restore();
    }
    // A thin hp arc over anything hurt: the player always sees what is almost dead.
    if (e.hp < e.maxHp && e.kind !== KIND_BOSS) {
      context.strokeStyle = 'rgba(255,255,255,0.85)';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(e.x, e.y, e.radius + 6, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * e.hp) / e.maxHp);
      context.stroke();
    }
  }

  function drawPlayer(state) {
    const p = state.player;
    if (p.invulnerable > 0 && Math.floor(p.invulnerable * 12) % 2 === 0) return; // Blink while invulnerable.
    context.save();
    context.translate(p.x, p.y);
    context.rotate(p.aim);
    context.shadowColor = PALETTE.player;
    context.shadowBlur = 18;
    // The skiff KUNANG-7: a needle nose, swept wings, ember core.
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.moveTo(22, 0);
    context.lineTo(-12, -12);
    context.lineTo(-6, 0);
    context.lineTo(-12, 12);
    context.closePath();
    context.fill();
    context.shadowBlur = 0;
    circle(2, 0, 6, PALETTE.playerCore);
    context.restore();
    if (p.dashTime > 0) {
      context.save();
      context.globalAlpha = 0.5;
      context.strokeStyle = PALETTE.player;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(p.x, p.y, PLAYER.radius + 10, 0, Math.PI * 2);
      context.stroke();
      context.restore();
    }
  }

  function drawHud(state, best) {
    context.textBaseline = 'top';
    // Left: wave number, big and always visible.
    text(`WAVE ${state.wave}`, 24, 16, 30, PALETTE.text, 'left', 'top');
    textLight(`musuh tersisa ${state.spawnRemaining + aliveCount(state)}`, 24, 52, 15, PALETTE.muted, 'left', 'top');
    // Centre: the score, the biggest number on screen.
    text(`SKOR ${fmt(state.score)}`, FIELD.width / 2, 12, 34, '#ffd76a', 'center', 'top');
    if (state.multiplier > 1) {
      text(`COMBO x${state.multiplier}`, FIELD.width / 2, 50, 18, PALETTE.overdrive, 'center', 'top');
      context.fillStyle = 'rgba(110, 243, 255, 0.35)';
      context.fillRect(FIELD.width / 2 - 60, 74, 120, 5);
      context.fillStyle = PALETTE.overdrive;
      context.fillRect(FIELD.width / 2 - 60, 74, 120 * (state.comboTimer / 3), 5);
    } else {
      textLight(`BEST ${fmt(Math.max(best, state.score))}`, FIELD.width / 2, 50, 15, PALETTE.muted, 'center', 'top');
    }
    // Right: lives as hearts, plus shards as the spendable currency.
    const maxLives = state.loadout.maxLives;
    const firstHeart = FIELD.width - 24 - maxLives * (HEART.size + HEART.gap) + HEART.gap;
    text('NYAWA', firstHeart - 14, 18, 22, PALETTE.text, 'right', 'top');
    for (let i = 0; i < maxLives; i += 1) {
      const hx = firstHeart + i * (HEART.size + HEART.gap) + HEART.size / 2;
      const hy = 34;
      context.save();
      context.translate(hx, hy);
      context.fillStyle = i < state.lives ? PALETTE.heart : 'rgba(255,107,129,0.22)';
      context.beginPath();
      context.moveTo(0, 6);
      context.bezierCurveTo(-11, -5, -5, -12, 0, -5);
      context.bezierCurveTo(5, -12, 11, -5, 0, 6);
      context.fill();
      context.restore();
    }
    text(`◆ ${state.shards}`, FIELD.width - 24, 56, 17, PALETTE.ember, 'right', 'top');
    // Bottom-left: dash cooldown and overdrive timer.
    const p = state.player;
    const dashReady = p.dashCooldown <= 0;
    context.fillStyle = 'rgba(255,255,255,0.18)';
    context.fillRect(24, FIELD.height - 34, 120, 8);
    context.fillStyle = dashReady ? PALETTE.good : PALETTE.player;
    context.fillRect(24, FIELD.height - 34, 120 * (dashReady ? 1 : 1 - p.dashCooldown / state.loadout.dashCooldown), 8);
    textLight(dashReady ? 'DASH siap [Shift]' : 'DASH…', 152, FIELD.height - 38, 14, PALETTE.muted, 'left', 'top');
    if (p.overdrive > 0) text(`OVERDRIVE ${Math.ceil(p.overdrive)}d`, 24, FIELD.height - 62, 16, PALETTE.overdrive, 'left', 'top');
    textLight('WASD gerak · Mouse bidik · Klik/Spasi tembak · Shift dash · P jeda · M suara', FIELD.width - 24, FIELD.height - 38, 13, PALETTE.muted, 'right', 'top');
    // Boss health bar, dead centre under the score.
    if (state.boss && state.boss.active) {
      const b = state.boss;
      text('RAJA NGENGAT', FIELD.width / 2, 92, 20, PALETTE.enemyBoss, 'center', 'top');
      context.fillStyle = 'rgba(255,255,255,0.18)';
      context.fillRect(FIELD.width / 2 - 180, 118, 360, 10);
      context.fillStyle = PALETTE.enemyBoss;
      context.fillRect(FIELD.width / 2 - 180, 118, 360 * Math.max(0, b.hp / b.maxHp), 10);
    }
  }

  function aliveCount(state) {
    let n = 0;
    for (const e of state.enemies) if (e.active) n += 1;
    return n;
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = 150 + lines.length * PANEL.line + 64;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, FIELD.width / 2, y + 62, 46, PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      textLight(lines[i], FIELD.width / 2, y + 118 + i * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 22, PALETTE.ember, 'center');
  }

  function drawTitle(state, best) {
    const lines = [
      'Mercusuar terakhir padam. Rani terbang menembus',
      'gerombolan ngengat bayang untuk menyalakannya lagi.',
      `${HERO.name} · kapal ${HERO.ship} · mercusuar terakhir harus menyala lagi`,
      'WASD / panah gerak — Mouse bidik — Klik / Spasi tembak — Shift dash',
      'GRAZE +25 kalau dekat · COMBO sampai x8 kalau berantai',
      `SKOR TERBAIK ${fmt(best)}`,
    ];
    drawPanel(HERO.title, lines, 'Tekan Spasi / klik untuk mulai', PALETTE.panelEdge);
  }

  function drawUpgrade(state) {
    const offer = state.upgradeOffer || [];
    context.fillStyle = 'rgba(7, 3, 18, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text(`WAVE ${state.wave} CLEAR!`, FIELD.width / 2, 84, 44, PALETTE.good, 'center');
    textLight(`Pilih 1 upgrade — atau tekan S untuk menyimpan ◆ ${state.shards} embermu`, FIELD.width / 2, 140, 20, PALETTE.muted, 'center');
    const rects = upgradeCardRects();
    for (let i = 0; i < 3; i += 1) {
      const r = rects[i];
      const u = offer[i];
      context.fillStyle = PALETTE.panel;
      context.fillRect(r.x, r.y, r.w, r.h);
      context.strokeStyle = PALETTE.panelEdge;
      context.lineWidth = 2;
      context.strokeRect(r.x, r.y, r.w, r.h);
      if (!u) continue;
      const afford = u.cost <= state.shards;
      text(`[${i + 1}]`, r.x + 18, r.y + 16, 18, PALETTE.muted, 'left', 'top');
      text(u.name, r.x + 18, r.y + 52, 22, afford ? PALETTE.text : PALETTE.muted, 'left', 'top');
      textLight(u.desc, r.x + 18, r.y + 92, 17, PALETTE.muted, 'left', 'top');
      text(u.cost === 0 ? 'GRATIS' : `◆ ${u.cost}`, r.x + 18, r.y + r.h - 44, 22, afford ? PALETTE.ember : PALETTE.danger, 'left', 'top');
    }
    text('Klik kartu / tekan 1-2-3 untuk membeli · S lanjut ke wave berikutnya', FIELD.width / 2, 486, 20, PALETTE.ember, 'center');
  }

  function drawOver(state, best) {
    const acc = state.shotsFired > 0 ? Math.round((state.shotsHit / state.shotsFired) * 100) : 0;
    const lines = [
      `SKOR AKHIR  ${fmt(state.score)}`,
      `WAVE ${state.wave}  ·  ${state.kills} musuh dikalahkan  ·  ${state.grazes} graze`,
      `COMBO terbaik x${Math.min(8, 1 + Math.floor(state.bestCombo / 8))} (${state.bestCombo} berantai)  ·  Akurasi ${acc}%  ·  ${state.embers} ember`,
      `SKOR TERBAIK ${fmt(Math.max(best, state.score))}`,
    ];
    drawPanel('GAME OVER', lines, 'Tekan R / Spasi untuk main lagi', PALETTE.danger);
  }

  /** Paint one frame: the field, the HUD, then the panel for the screen. */
  function draw(state, view) {
    const screen = view.screen;
    const best = view.best || 0;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shake = state.shake > 0 ? state.shake * 22 : 0;
    const sx = shake > 0 ? Math.sin(state.time * 91) * shake : 0;
    const sy = shake > 0 ? Math.cos(state.time * 83) * shake : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + sx * view.scale, view.y + sy * view.scale);
    drawBackdrop(state);
    drawPickups(state);
    for (const e of state.enemies) if (e.active) drawEnemy(e, state);
    for (const o of state.orbs) {
      if (!o.active) continue;
      glowCircle(o.x, o.y, o.radius, PALETTE.enemyOrb);
    }
    for (const b of state.bullets) {
      if (!b.active) continue;
      glowCircle(b.x, b.y, b.radius, PALETTE.bullet);
    }
    if (screen !== SCREEN_TITLE) drawPlayer(state);
    else drawPlayer(state);
    for (const p of state.particles) {
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      circle(p.x, p.y, p.size, p.color);
    }
    context.globalAlpha = 1;
    for (const p of state.popups) {
      if (!p.active) continue;
      context.globalAlpha = Math.min(1, p.life / 0.4);
      text(p.text, p.x, p.y, p.size, p.color, 'center');
    }
    context.globalAlpha = 1;
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    drawHud(state, best);
    if (state.flash > 0 && screen === SCREEN_PLAY) {
      context.fillStyle = `rgba(255, 60, 80, ${state.flash * 0.7})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    if (screen === SCREEN_UPGRADE) drawUpgrade(state);
    else if (screen === SCREEN_PAUSED) drawPanel('JEDA', ['Ngengatnya menunggu dengan sabar.'], 'Tekan P untuk lanjut', PALETTE.panelEdge);
    else if (screen === SCREEN_OVER) drawOver(state, best);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
