// Everything on screen is drawn in code: a night stadium with floodlights and a living
// crowd, a striped pitch, two goals, two teams in hard-contrast kits, the ball, a big
// readable scoreboard and clock, and the title / halftime / full-time screens. No images,
// no fonts, no network — only canvas and system fonts. Crowd motion is driven by the
// world's clock, so a staged screenshot is deterministic.
import { GOAL, PITCH, TEAMS, TITLE, SUBTITLE, VIEW } from './config.js';
import { createRandom } from './random.js';
import { matchMinutes } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_HALF = 'half';
export const SCREEN_OVER = 'over';

const CROWD_MUTED = ['#3a466e', '#4a5578', '#5b6b8c', '#6b5a44', '#7a6a55', '#44507a'];
const CROWD_BRIGHT = ['#e8e4da', '#d92626', '#0f7a4d', '#ffd23e'];
const AD_TEXTS = ['NUSANTARA LEAGUE', 'KOPI NUSANTARA', 'BATIK SPORT', 'PULAU AIR', 'KOMODO PARK', 'GARUDA FM'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function clockText(state) {
  const m = matchMinutes(state);
  const mm = Math.floor(m);
  const ss = Math.floor((m - mm) * 60);
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = VIEW.width;
  const H = VIEW.height;

  // The crowd is fixed at build time (seeded): ~1,900 dots plus flags in the stands.
  const rng = createRandom(20261208);
  const crowd = [];
  function scatter(x0, x1, y0, y1, n) {
    for (let i = 0; i < n; i += 1) {
      crowd.push({
        x: rng.range(x0, x1),
        y: rng.range(y0, y1),
        // Mostly muted dark clothes, a few bright shirts: a crowd, not confetti.
        c: rng.next() < 0.68
          ? CROWD_MUTED[Math.floor(rng.next() * CROWD_MUTED.length)]
          : CROWD_BRIGHT[Math.floor(rng.next() * CROWD_BRIGHT.length)],
        r: rng.range(2.0, 3.2),
        ph: rng.range(0, Math.PI * 2),
        flag: rng.next() < 0.02,
      });
    }
  }
  scatter(12, 1268, 10, 86, 400);
  scatter(12, 1268, 634, 710, 400);
  scatter(10, 84, 110, 610, 120);
  scatter(1196, 1270, 110, 610, 120);

  function drawStadium(state) {
    // Night sky over the bowl.
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0a1130');
    sky.addColorStop(0.5, '#0e1a42');
    sky.addColorStop(1, '#0a1130');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Stands: dark bands around the pitch.
    ctx.fillStyle = '#141d42';
    ctx.fillRect(0, 0, W, PITCH.top - 8);
    ctx.fillRect(0, PITCH.bottom + 8, W, H - PITCH.bottom - 8);
    ctx.fillRect(0, PITCH.top - 8, PITCH.left - 8, PITCH.bottom - PITCH.top + 16);
    ctx.fillRect(PITCH.right + 8, PITCH.top - 8, W - PITCH.right - 8, PITCH.bottom - PITCH.top + 16);

    // Floodlight towers in the four corners, with cones of light over the pitch.
    const towers = [[64, 46], [1216, 46], [64, 674], [1216, 674]];
    for (const [tx, ty] of towers) {
      const glow = ctx.createRadialGradient(tx, ty, 4, tx, ty, 130);
      glow.addColorStop(0, 'rgba(255,246,200,0.85)');
      glow.addColorStop(0.25, 'rgba(255,246,200,0.22)');
      glow.addColorStop(1, 'rgba(255,246,200,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(tx - 130, ty - 130, 260, 260);
      ctx.fillStyle = '#2a3358';
      ctx.fillRect(tx - 3, ty, 6, ty < 360 ? 44 : -44);
      ctx.fillStyle = '#e8ecf5';
      ctx.fillRect(tx - 16, ty - 8, 32, 16);
      ctx.fillStyle = '#fff6c8';
      for (let i = 0; i < 4; i += 1) ctx.fillRect(tx - 12 + i * 7, ty - 4, 4, 8);
    }

    // The crowd: dots that sway with the match clock and jump when a goal goes in.
    const t = state.time + state.phaseT;
    const amp = state.crowdExcite > 0.3 ? 3.4 : 1.1;
    for (const d of crowd) {
      const wave = Math.sin(t * 2.1 + d.x * 0.015 + d.ph) * amp;
      const jump = state.crowdExcite > 0.3 ? -Math.abs(Math.sin(t * 6 + d.ph)) * 7 * state.crowdExcite : 0;
      ctx.fillStyle = d.c;
      ctx.beginPath();
      ctx.arc(d.x, d.y + wave + jump, d.r, 0, Math.PI * 2);
      ctx.fill();
      if (d.flag) {
        ctx.strokeStyle = '#d92626';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y + wave);
        ctx.lineTo(d.x, d.y + wave - 9);
        ctx.stroke();
        ctx.fillStyle = d.c === '#d92626' ? '#0f7a4d' : '#d92626';
        ctx.fillRect(d.x, d.y + wave - 9, 7, 5);
      }
    }

    // Ad boards along both touchlines.
    for (const [y, flip] of [[PITCH.top - 7, false], [PITCH.bottom + 1, true]]) {
      let x = PITCH.left;
      let i = 0;
      while (x < PITCH.right) {
        const w = 182;
        ctx.fillStyle = i % 2 === 0 ? '#0d1330' : '#18224e';
        ctx.fillRect(x, y, Math.min(w, PITCH.right - x), 6);
        ctx.fillStyle = i % 2 === 0 ? '#ffd23e' : '#e8ecf5';
        ctx.font = 'bold 5px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(AD_TEXTS[i % AD_TEXTS.length], x + Math.min(w, PITCH.right - x) / 2, y + 3.5);
        x += w;
        i += 1;
      }
    }
  }

  function drawPitch() {
    // Mowing stripes.
    const stripeW = (PITCH.right - PITCH.left) / 12;
    for (let i = 0; i < 12; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#1e8a3c' : '#177a32';
      ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.bottom - PITCH.top);
    }
    // A soft pool of floodlight in the middle.
    const pool = ctx.createRadialGradient(640, 360, 60, 640, 360, 620);
    pool.addColorStop(0, 'rgba(255,246,200,0.10)');
    pool.addColorStop(1, 'rgba(255,246,200,0)');
    ctx.fillStyle = pool;
    ctx.fillRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);

    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    // Halfway line + centre circle + spot.
    ctx.beginPath();
    ctx.moveTo(640, PITCH.top);
    ctx.lineTo(640, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(640, 360, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(640, 360, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, goal areas, arcs, corner arcs.
    for (const side of [1, -1]) {
      const gx = side === 1 ? PITCH.left : PITCH.right;
      const dir = side === 1 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * 118), 216, 118, 288);
      ctx.strokeRect(Math.min(gx, gx + dir * 58), 276, 58, 168);
      ctx.beginPath();
      ctx.arc(gx + dir * 118, 360, 62, side === 1 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 1 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gx, PITCH.top, 14, 0, Math.PI / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gx, PITCH.bottom, 14, -Math.PI / 2, 0);
      ctx.stroke();
    }
    // Penalty spots.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(PITCH.left + 82, 360, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(PITCH.right - 82, 360, 4, 0, Math.PI * 2);
    ctx.fill();

    // Goals: white posts and a net behind each line.
    for (const side of [1, -1]) {
      const gx = side === 1 ? PITCH.left : PITCH.right;
      const nx0 = side === 1 ? gx - GOAL.depth : gx;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(nx0, GOAL.mouthTop, GOAL.depth, GOAL.mouthBottom - GOAL.mouthTop);
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1;
      for (let x = nx0 + 5; x < nx0 + GOAL.depth; x += 6) {
        ctx.beginPath();
        ctx.moveTo(x, GOAL.mouthTop);
        ctx.lineTo(x, GOAL.mouthBottom);
        ctx.stroke();
      }
      for (let y = GOAL.mouthTop + 8; y < GOAL.mouthBottom; y += 9) {
        ctx.beginPath();
        ctx.moveTo(nx0, y);
        ctx.lineTo(nx0 + GOAL.depth, y);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx - 3, GOAL.mouthTop - 4, 6, 10);
      ctx.fillRect(gx - 3, GOAL.mouthBottom - 6, 6, 10);
      ctx.fillRect(side === 1 ? gx - 3 : gx - 3, GOAL.mouthTop - 4, 6, GOAL.mouthBottom - GOAL.mouthTop + 8);
    }
  }

  function drawPlayer(p, isControlled, t) {
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 11, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    const diving = p.role === 'GK' && p.diveT > 0;
    const team = TEAMS[p.team];
    if (diving) {
      // A keeper mid-dive stretches out sideways.
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.dive > 0 ? 0.5 : -0.5);
      ctx.fillStyle = '#f5c518';
      ctx.beginPath();
      ctx.ellipse(0, 0, 21, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#101418';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      return;
    }
    // Controlled player: a white ring and a bouncing marker so the eye finds them.
    if (isControlled) {
      const bob = Math.sin(t * 5) * 3;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 30 + bob);
      ctx.lineTo(p.x - 7, p.y - 40 + bob);
      ctx.lineTo(p.x + 7, p.y - 40 + bob);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = p.role === 'GK' ? '#f5c518' : team.shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.role === 'GK' ? '#101418' : team.trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = team.shirtDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(p.face) * 13, p.y + Math.sin(p.face) * 13);
    ctx.stroke();
    // Shirt number.
    ctx.fillStyle = p.role === 'GK' ? '#101418' : '#ffffff';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    if (isControlled) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px Arial, sans-serif';
      ctx.fillText('BIMA #9 — YOU', p.x, p.y + 30);
    }
  }

  function drawBall(state) {
    const b = state.ball;
    // Motion trail: ghosts behind the ball along its velocity (deterministic).
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 40) {
      const nx = b.vx / sp;
      const ny = b.vy / sp;
      for (let i = 3; i >= 1; i -= 1) {
        ctx.fillStyle = `rgba(255,255,255,${0.16 - i * 0.03})`;
        ctx.beginPath();
        ctx.arc(b.x - nx * i * 9, b.y - ny * i * 9, 6 - i, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(b.x + 2, b.y + 6, 7, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(b.x - 2, b.y - 2, 1.6, 0, Math.PI * 2);
    ctx.arc(b.x + 2.5, b.y + 1, 1.6, 0, Math.PI * 2);
    ctx.arc(b.x - 1, b.y + 3, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHud(state) {
    // Scoreboard pill: big, high-contrast, readable even as a thumbnail.
    const cx = 640;
    ctx.fillStyle = 'rgba(6,10,26,0.88)';
    roundRect(ctx, cx - 210, 8, 420, 52, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 21px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ff5a5a';
    ctx.fillText('GARUDA', cx - 62, 26);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#37d67a';
    ctx.fillText('KOMODO', cx + 62, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${state.score[0]} — ${state.score[1]}`, cx, 27);
    ctx.font = 'bold 12px Arial, sans-serif';
    ctx.fillStyle = '#ffd23e';
    const halfLabel = state.half === 1 ? '1ST HALF' : '2ND HALF';
    ctx.fillText(`${halfLabel}  •  ${clockText(state)}  •  NUSANTARA NIGHT LEAGUE`, cx, 48);
  }

  function drawHints() {
    ctx.font = '12px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(232,236,245,0.75)';
    ctx.fillText('WASD / ARROWS move   •   SPACE shoot   •   X pass   •   CLICK shoot at pointer   •   P pause   •   M mute', 640, 700);
  }

  function drawMessage(state) {
    if (state.message) {
      ctx.fillStyle = 'rgba(6,10,26,0.85)';
      roundRect(ctx, 640 - 150, 96, 300, 34, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.message.text, 640, 114);
    }
    if (state.phase === 'kickoff') {
      ctx.fillStyle = 'rgba(6,10,26,0.85)';
      roundRect(ctx, 640 - 110, 96, 220, 34, 8);
      ctx.fill();
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 16px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('KICK-OFF', 640, 114);
    }
  }

  function drawGoalBanner(state) {
    if (state.phase !== 'goal' || !state.goalInfo) return;
    const team = TEAMS[state.goalInfo.team];
    // Confetti: deterministic from the goal's seed.
    const crng = createRandom(1000 + state.confettiSeed);
    for (let i = 0; i < 90; i += 1) {
      const x = crng.range(80, 1200);
      const y = crng.range(60, 660);
      const s = crng.range(3, 7);
      ctx.fillStyle = ['#ffd23e', '#d92626', '#0f7a4d', '#ffffff', '#37d67a'][i % 5];
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(crng.range(0, Math.PI));
      ctx.fillRect(-s / 2, -s / 2, s, s * 0.6);
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(6,10,26,0.72)';
    ctx.fillRect(0, 250, 1280, 150);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = team.shirt === '#d92626' ? '#ff5a5a' : '#37d67a';
    ctx.font = 'bold 84px Arial, sans-serif';
    ctx.fillText('GOAL!', 640, 305);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillText(`${team.name} SCORE — ${state.goalInfo.scorer} FINDS THE NET`, 640, 362);
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(5,8,22,0.78)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accent || '#ffffff';
    ctx.font = 'bold 54px Arial, sans-serif';
    ctx.fillText(title, 640, 250);
    ctx.fillStyle = '#e8ecf5';
    ctx.font = '20px Arial, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, 640, 310 + i * 32));
  }

  function draw(state, screen, controlledIdx) {
    const t = state.time + state.phaseT;
    drawStadium(state);
    drawPitch();
    for (let i = 0; i < state.players.length; i += 1) {
      drawPlayer(state.players[i], i === controlledIdx && screen === SCREEN_PLAY, t);
    }
    drawBall(state);
    drawHud(state);
    drawMessage(state);
    drawGoalBanner(state);

    if (screen === SCREEN_PLAY) {
      drawHints();
      return;
    }
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(5,8,22,0.62)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 20px Arial, sans-serif';
      ctx.fillText('★  FIVE-A-SIDE  •  TWO HALVES  •  UNDER THE LIGHTS  ★', 640, 158);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 64px Arial, sans-serif';
      ctx.fillText(TITLE, 640, 216);
      ctx.fillStyle = '#ff5a5a';
      ctx.font = 'bold 34px Arial, sans-serif';
      ctx.fillText('GARUDA  vs  KOMODO', 640, 268);
      ctx.fillStyle = '#e8ecf5';
      ctx.font = '19px Arial, sans-serif';
      ctx.fillText('A night match in the Nusantara league. You are BIMA #9 — dribble, pass,', 640, 322);
      ctx.fillText('shoot past the Komodo keeper, and lift the cup before the final whistle.', 640, 348);
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 17px Arial, sans-serif';
      ctx.fillText('WASD / ARROWS move      SPACE shoot      X pass      CLICK shoot at pointer', 640, 402);
      ctx.fillText('P pause      M mute      R restart', 640, 428);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px Arial, sans-serif';
      const blink = Math.sin(t * 2) > -0.85; // visible almost all the time, gentle pulse
      if (blink) ctx.fillText('PRESS ENTER OR CLICK TO KICK OFF', 640, 500);
      ctx.fillStyle = 'rgba(232,236,245,0.6)';
      ctx.font = '14px Arial, sans-serif';
      ctx.fillText('An original game — its own teams, art and sounds. No network, no downloads.', 640, 560);
      return;
    }
    if (screen === SCREEN_HALF) {
      overlay('HALF TIME', [
        `GARUDA ${state.score[0]} — ${state.score[1]} KOMODO`,
        'Catch your breath — the second half kicks off soon.',
      ], '#ffd23e');
      return;
    }
    if (screen === SCREEN_OVER) {
      const g = state.score[0];
      const k = state.score[1];
      const winner = g > k ? 'GARUDA WIN THE NIGHT LEAGUE!' : k > g ? 'KOMODO TAKE THE NIGHT!' : 'A DRAW UNDER THE LIGHTS!';
      overlay('FULL TIME', [
        `GARUDA ${g} — ${k} KOMODO`,
        winner,
        'Press R or ENTER to play again.',
      ], '#ffd23e');
      return;
    }
    if (screen === SCREEN_PAUSED) {
      overlay('PAUSED', ['Press P to resume the match.'], '#ffffff');
    }
  }

  return { draw };
}
