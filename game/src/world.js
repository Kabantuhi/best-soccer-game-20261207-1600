// The match: five-a-side soccer on a night pitch. Fixed-step physics, seeded AI, a real
// clock (two 60-second halves shown as 45 match minutes each), goals, throw-ins, goal
// kicks, halftime and full time. No Math.random, no Date — the same seed replays the same game.
import {
  BALL, GOAL, HALF_SECONDS, KEEPER, PITCH, PLAYER, ROLES, TACKLE, TEAMS, TIMERS,
} from './config.js';

export const EVENT_GOAL_GAR = 1;
export const EVENT_GOAL_KOM = 2;
export const EVENT_HALF = 4;
export const EVENT_FULL = 8;

const PHASE = { KICKOFF: 'kickoff', PLAY: 'play', GOAL: 'goal', DEAD: 'dead', HALF: 'half', FULL: 'full' };
export { PHASE };

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function norm(x, y) {
  const l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
}

export function matchMinutes(state) {
  return (state.half - 1) * 45 + state.time * 0.75;
}

export function createWorld(rng) {
  const state = {
    rng,
    time: 0,
    half: 1,
    phase: PHASE.KICKOFF,
    phaseT: 0,
    score: [0, 0],
    ball: { x: 640, y: 360, vx: 0, vy: 0, owner: -1, lastTouch: null, receiver: -1 },
    players: [],
    attackDir: { GAR: 1, KOM: -1 },
    kickoffTeam: 'GAR',
    goalInfo: null,
    message: null,
    sfx: [],
    stats: { shots: 0, passes: 0, tackles: 0 },
    crowdExcite: 0,
    confettiSeed: 0,
  };

  function ownGoalX(team) {
    return state.attackDir[team] === 1 ? PITCH.left : PITCH.right;
  }
  function oppGoalX(team) {
    return state.attackDir[team] === 1 ? PITCH.right : PITCH.left;
  }
  function goalCentre(team) {
    return { x: oppGoalX(team), y: (GOAL.mouthTop + GOAL.mouthBottom) / 2 };
  }

  function homeOf(team, role) {
    const dir = state.attackDir[team];
    const baseX = dir === 1 ? PITCH.left : PITCH.right;
    const w = PITCH.right - PITCH.left;
    const h = PITCH.bottom - PITCH.top;
    return {
      x: baseX + dir * role.u * w,
      y: PITCH.top + role.v * h,
    };
  }

  function makePlayers() {
    const list = [];
    for (const teamKey of ['GAR', 'KOM']) {
      for (let i = 0; i < ROLES.length; i += 1) {
        const r = ROLES[i];
        list.push({
          team: teamKey,
          role: r.role,
          num: r.num,
          name: r.name,
          x: 0, y: 0, vx: 0, vy: 0,
          face: state.attackDir[teamKey],
          homeU: r.u, homeV: r.v,
          tackleT: 0, pickupCd: 0, dive: 0, diveT: 0, holdT: 0, weave: rng.range(-1, 1),
        });
      }
    }
    return list;
  }

  function placeFormation() {
    for (const p of state.players) {
      const h = homeOf(p.team, { u: p.homeU, v: p.homeV });
      p.x = h.x;
      p.y = h.y;
      p.vx = 0;
      p.vy = 0;
      p.face = state.attackDir[p.team];
      p.dive = 0;
      p.diveT = 0;
      p.tackleT = 0;
      p.holdT = 0;
    }
  }

  function setupKickoff(teamKey) {
    state.kickoffTeam = teamKey;
    placeFormation();
    const fw = state.players.find((p) => p.team === teamKey && p.role === 'FW');
    const mf = state.players.find((p) => p.team === teamKey && p.role === 'MF' && p.num === 7);
    fw.x = 640 - state.attackDir[teamKey] * 14;
    fw.y = 360;
    mf.x = 640 - state.attackDir[teamKey] * 52;
    mf.y = 360;
    state.ball.x = 640;
    state.ball.y = 360;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.owner = state.players.indexOf(fw);
    state.ball.lastTouch = teamKey;
    state.ball.receiver = -1;
    state.phase = PHASE.KICKOFF;
    state.phaseT = 0;
    state.goalInfo = null;
    state.message = null;
  }

  function reset() {
    state.time = 0;
    state.half = 1;
    state.score = [0, 0];
    state.attackDir = { GAR: 1, KOM: -1 };
    state.stats = { shots: 0, passes: 0, tackles: 0 };
    state.crowdExcite = 0;
    state.players = makePlayers();
    setupKickoff('GAR');
  }

  function ownerPlayer() {
    return state.ball.owner >= 0 ? state.players[state.ball.owner] : null;
  }

  function movePlayer(p, tx, ty, dt, speed) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      p.vx *= 0.8;
      p.vy *= 0.8;
      return;
    }
    const want = norm(dx, dy);
    p.vx += want.x * PLAYER.accel * dt;
    p.vy += want.y * PLAYER.accel * dt;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > speed) {
      p.vx = (p.vx / sp) * speed;
      p.vy = (p.vy / sp) * speed;
    }
    if (sp > 20) p.face = Math.atan2(p.vy, p.vx);
    p.x = clamp(p.x + p.vx * dt, PITCH.left - 26, PITCH.right + 26);
    p.y = clamp(p.y + p.vy * dt, PITCH.top - 26, PITCH.bottom + 26);
  }

  function shootBall(p, tx, ty, speed) {
    const d = norm(tx - state.ball.x, ty - state.ball.y);
    state.ball.vx = d.x * speed;
    state.ball.vy = d.y * speed;
    state.ball.owner = -1;
    state.ball.lastTouch = p.team;
    state.ball.receiver = -1;
    state.sfx.push('kick');
  }

  function bestPassTarget(p) {
    const goal = goalCentre(p.team);
    let best = null;
    let bestScore = -Infinity;
    for (let i = 0; i < state.players.length; i += 1) {
      const t = state.players[i];
      if (t.team !== p.team || t === p || t.role === 'GK') continue;
      const fwd = ((t.x - p.x) * state.attackDir[p.team]) / 400;
      let open = 999;
      for (const o of state.players) {
        if (o.team === p.team) continue;
        open = Math.min(open, dist(t, o));
      }
      const score = fwd + open / 260 - dist(p, t) / 700;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return best;
  }

  function doPass(p) {
    const ti = bestPassTarget(p);
    if (ti < 0) return;
    const t = state.players[ti];
    const px = t.x + t.vx * 0.35;
    const py = t.y + t.vy * 0.35;
    const d = norm(px - state.ball.x, py - state.ball.y);
    state.ball.vx = d.x * BALL.passSpeed;
    state.ball.vy = d.y * BALL.passSpeed;
    state.ball.owner = -1;
    state.ball.lastTouch = p.team;
    state.ball.receiver = ti;
    p.pickupCd = 0.35; // the passer cannot instantly re-catch their own pass
    state.stats.passes += 1;
    state.sfx.push('pass');
  }

  function doShoot(p, tx, ty) {
    const goal = goalCentre(p.team);
    const aimX = tx ?? goal.x;
    let aimY = ty ?? goal.y;
    if (tx === undefined) {
      // Aim at the far post from the ball: harder for the keeper to reach.
      aimY = state.ball.y < goal.y ? GOAL.mouthBottom - 14 : GOAL.mouthTop + 14;
    }
    shootBall(p, aimX, aimY, BALL.shotSpeed);
    p.pickupCd = 0.35; // the shooter cannot instantly re-catch their own shot
    state.stats.shots += 1;
  }

  // The autopilot: how the AI (and the staged screenshots) play a player.
  function autopilot(idx) {
    const p = state.players[idx];
    const owner = ownerPlayer();
    const goal = goalCentre(p.team);
    if (owner === p) {
      const dGoal = dist(p, goal);
      // Pressured by a closing defender: lay it off instead of losing it.
      let nearestFoe = Infinity;
      for (const o of state.players) {
        if (o.team !== p.team) nearestFoe = Math.min(nearestFoe, dist(p, o));
      }
      if (nearestFoe < 48 && dGoal > 200) return { mx: 0, my: 0, shoot: false, pass: true };
      if (dGoal < 250) return { mx: 0, my: 0, shoot: true, pass: false };
      const weave = Math.sin(state.time * 1.7 + p.weave * 3) * 40;
      return {
        mx: (goal.x - p.x) / 300,
        my: ((goal.y + weave) - p.y) / 300,
        shoot: false, pass: false,
      };
    }
    if (owner && owner.team === p.team) {
      const h = homeOf(p.team, { u: p.homeU, v: p.homeV });
      const sx = h.x + (state.ball.x - h.x) * 0.3;
      const sy = h.y + (state.ball.y - h.y) * 0.3;
      return { mx: (sx - p.x) / 200, my: (sy - p.y) / 200, shoot: false, pass: false };
    }
    if (owner) {
      // Defend: the closest outfield player chases the carrier, the rest drop back.
      let closest = null;
      let cd = Infinity;
      for (const q of state.players) {
        if (q.team !== p.team || q.role === 'GK') continue;
        const d = dist(q, owner);
        if (d < cd) {
          cd = d;
          closest = q;
        }
      }
      if (closest === p) return { mx: (owner.x - p.x) / 150, my: (owner.y - p.y) / 150, shoot: false, pass: false };
      const h = homeOf(p.team, { u: p.homeU, v: p.homeV });
      const gx = ownGoalX(p.team);
      const sx = h.x + (gx - h.x) * 0.3;
      return { mx: (sx - p.x) / 200, my: (h.y - p.y) / 200, shoot: false, pass: false };
    }
    // Loose ball: the closest player on each side chases it.
    let closest = null;
    let cd = Infinity;
    for (const q of state.players) {
      if (q.team !== p.team || q.role === 'GK') continue;
      const d = dist(q, state.ball);
      if (d < cd) {
        cd = d;
        closest = q;
      }
    }
    if (closest === p) return { mx: (state.ball.x - p.x) / 150, my: (state.ball.y - p.y) / 150, shoot: false, pass: false };
    const h = homeOf(p.team, { u: p.homeU, v: p.homeV });
    return { mx: (h.x - p.x) / 200, my: (h.y - p.y) / 200, shoot: false, pass: false };
  }

  function stepKeeper(p, dt) {
    const gx = ownGoalX(p.team);
    // Keeper stands just in front of his own line, tracking the ball's height.
    const standX = gx + (state.attackDir[p.team] === 1 ? KEEPER.lineX : -KEEPER.lineX);
    const targetY = clamp(state.ball.y, GOAL.mouthTop - KEEPER.trackClamp, GOAL.mouthBottom + KEEPER.trackClamp);
    const owner = ownerPlayer();
    const ballComing = state.ball.owner < 0
      && Math.abs(state.ball.vx) > 240
      && ((state.attackDir[p.team] === 1 && state.ball.vx < 0) || (state.attackDir[p.team] === -1 && state.ball.vx > 0))
      && Math.abs(state.ball.x - gx) < 260
      // Only dive for a ball heading to a corner: one straight at the keeper is held, not dived at.
      && Math.abs(state.ball.y - p.y) > 30;
    if (ballComing && p.diveT <= 0) {
      p.dive = state.ball.y > p.y ? 1 : -1;
      p.diveT = 0.4;
      state.sfx.push('dive');
    }
    if (p.diveT > 0) {
      p.diveT -= dt;
      p.y = clamp(p.y + p.dive * KEEPER.diveSpeed * dt, PITCH.top - 10, PITCH.bottom + 10);
      p.x = standX + (state.attackDir[p.team] === 1 ? -10 : 10);
      return;
    }
    // Rush a loose ball that is close to the goal.
    if (state.ball.owner < 0 && Math.abs(state.ball.x - gx) < KEEPER.rushRadius && Math.abs(state.ball.y - 360) < 170) {
      movePlayer(p, state.ball.x, state.ball.y, dt, PLAYER.keeperSpeed + 30);
      return;
    }
    // Hold the line, shuffling with the ball.
    const dx = standX - p.x;
    const dy = targetY - p.y;
    p.vx += clamp(dx * 8, -600, 600) * dt;
    p.vy += clamp(dy * 8, -600, 600) * dt;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > PLAYER.keeperSpeed) {
      p.vx = (p.vx / sp) * PLAYER.keeperSpeed;
      p.vy = (p.vy / sp) * PLAYER.keeperSpeed;
    }
    p.x = clamp(p.x + p.vx * dt, PITCH.left - 30, PITCH.right + 30);
    p.y = clamp(p.y + p.vy * dt, PITCH.top - 10, PITCH.bottom + 10);
    if (owner === p) {
      // The keeper has it: hold briefly, then distribute to a midfielder.
      p.holdT += dt;
      if (p.holdT > 0.6) {
        p.holdT = 0;
        doPass(p);
      }
    } else {
      p.holdT = 0;
    }
  }

  function stepPlayers(dt, input, controlledIdx) {
    for (let i = 0; i < state.players.length; i += 1) {
      const p = state.players[i];
      if (p.pickupCd > 0) p.pickupCd -= dt;
      if (p.role === 'GK') {
        stepKeeper(p, dt);
        continue;
      }
      const isControlled = i === controlledIdx;
      const cmd = isControlled && input ? input : autopilot(i);
      const hasBall = state.ball.owner === i;
      const speed = hasBall ? PLAYER.withBall : PLAYER.speed;
      let mx = clamp(cmd.mx || 0, -1, 1);
      let my = clamp(cmd.my || 0, -1, 1);
      const ml = Math.hypot(mx, my);
      if (ml > 1) {
        mx /= ml;
        my /= ml;
      }
      if (ml > 0.05) {
        p.vx += mx * PLAYER.accel * dt;
        p.vy += my * PLAYER.accel * dt;
        const sp = Math.hypot(p.vx, p.vy);
        if (sp > speed) {
          p.vx = (p.vx / sp) * speed;
          p.vy = (p.vy / sp) * speed;
        }
        p.face = Math.atan2(p.vy, p.vx);
      } else {
        p.vx *= Math.max(0, 1 - 6 * dt);
        p.vy *= Math.max(0, 1 - 6 * dt);
      }
      p.x = clamp(p.x + p.vx * dt, PITCH.left - 26, PITCH.right + 26);
      p.y = clamp(p.y + p.vy * dt, PITCH.top - 26, PITCH.bottom + 26);
      if (hasBall) {
        if (cmd.pass) doPass(p);
        else if (cmd.shoot) doShoot(p, cmd.shootX, cmd.shootY);
      }
    }
  }

  function stepBall(dt) {
    const b = state.ball;
    const owner = ownerPlayer();
    if (owner) {
      // The ball rides just ahead of its owner's feet.
      const fx = Math.cos(owner.face);
      const fy = Math.sin(owner.face);
      b.x = owner.x + fx * (PLAYER.radius + BALL.radius + 1);
      b.y = owner.y + fy * (PLAYER.radius + BALL.radius + 1);
      b.vx = 0;
      b.vy = 0;
      return;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const damp = Math.max(0, 1 - BALL.friction * dt);
    b.vx *= damp;
    b.vy *= damp;
    if (Math.hypot(b.vx, b.vy) > BALL.maxSpeed) {
      const s = BALL.maxSpeed / Math.hypot(b.vx, b.vy);
      b.vx *= s;
      b.vy *= s;
    }
    // Pickups: the intended receiver has a bigger window; anyone else needs to be close.
    // A goalkeeper never traps a rocket with his feet — a fast ball at the keeper goes
    // through the catch/parry check instead.
    const ballSpeed = Math.hypot(b.vx, b.vy);
    for (let i = 0; i < state.players.length; i += 1) {
      const p = state.players[i];
      if (p.pickupCd > 0) continue;
      if (p.role === 'GK' && ballSpeed > 260) continue;
      const radius = i === b.receiver ? 27 : TACKLE.pickupRadius;
      if (dist(p, b) < radius) {
        b.owner = i;
        b.receiver = -1;
        b.vx = 0;
        b.vy = 0;
        return;
      }
    }
  }

  function stepTackles(dt) {
    const owner = ownerPlayer();
    if (!owner) return;
    for (let i = 0; i < state.players.length; i += 1) {
      const p = state.players[i];
      if (p.team === owner.team || p.role === 'GK') continue;
      if (dist(p, owner) < TACKLE.reach) {
        p.tackleT += dt;
        if (p.tackleT > TACKLE.holdSeconds) {
          // Steal: the ball changes feet, the old owner needs a beat to win it back.
          owner.pickupCd = TACKLE.pickupCooldown;
          owner.tackleT = 0;
          state.ball.owner = i;
          state.ball.lastTouch = p.team;
          state.stats.tackles += 1;
          state.sfx.push('tackle');
          return;
        }
      } else {
        p.tackleT = Math.max(0, p.tackleT - dt * 2);
      }
    }
  }

  function stepKeeperCatch() {
    const b = state.ball;
    if (b.owner >= 0) return;
    for (const p of state.players) {
      if (p.role !== 'GK') continue;
      const d = dist(p, b);
      const speed = Math.hypot(b.vx, b.vy);
      const reach = p.diveT > 0 ? 27 : KEEPER.catchRadius;
      if (d < reach) {
        if (speed > 400) {
          // Too hot to hold: parry it away from the goal.
          const gx = ownGoalX(p.team);
          const away = state.attackDir[p.team] === 1 ? 1 : -1;
          b.vx = away * 300 + (b.vx * 0.15);
          b.vy = (b.y > p.y ? 1 : -1) * 220;
          b.x = p.x + away * 24;
          state.sfx.push('parry');
        } else {
          b.owner = state.players.indexOf(p);
          b.receiver = -1;
          b.vx = 0;
          b.vy = 0;
          p.holdT = 0;
          state.sfx.push('catch');
        }
        return;
      }
    }
  }

  function checkGoal() {
    const b = state.ball;
    const inMouth = b.y > GOAL.mouthTop && b.y < GOAL.mouthBottom;
    if (!inMouth) return 0;
    if (b.x < PITCH.left) return scoreGoal('KOM');
    if (b.x > PITCH.right) return scoreGoal('GAR');
    return 0;
  }

  function scoreGoal(team) {
    const idx = team === 'GAR' ? 0 : 1;
    state.score[idx] += 1;
    state.phase = PHASE.GOAL;
    state.phaseT = 0;
    state.goalInfo = { team, scorer: team === 'GAR' ? 'BIMA #9' : 'KOMODO #9', t: 0 };
    state.confettiSeed = (state.score[0] * 31 + state.score[1] * 17 + state.half) % 997;
    state.crowdExcite = 1;
    state.ball.owner = -1;
    state.sfx.push('goal');
    return team === 'GAR' ? EVENT_GOAL_GAR : EVENT_GOAL_KOM;
  }

  function checkOut() {
    const b = state.ball;
    if (b.owner >= 0) return;
    const conceding = b.lastTouch;
    if (b.y < PITCH.top || b.y > PITCH.bottom) {
      // Throw-in to the team that did NOT touch it last.
      const team = conceding === 'GAR' ? 'KOM' : 'GAR';
      const edgeY = b.y < PITCH.top ? PITCH.top + 10 : PITCH.bottom - 10;
      const x = clamp(b.x, PITCH.left + 30, PITCH.right - 30);
      let best = null;
      let bd = Infinity;
      for (let i = 0; i < state.players.length; i += 1) {
        const p = state.players[i];
        if (p.team !== team || p.role === 'GK') continue;
        const d = Math.hypot(p.x - x, p.y - edgeY);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      const p = state.players[best];
      p.x = x;
      p.y = edgeY;
      p.vx = 0;
      p.vy = 0;
      b.x = x;
      b.y = edgeY;
      b.vx = 0;
      b.vy = 0;
      b.owner = best;
      b.receiver = -1;
      state.phase = PHASE.DEAD;
      state.phaseT = 0;
      state.message = { text: 'THROW-IN — ' + TEAMS[team].name, t: 0 };
      return;
    }
    if (b.x < PITCH.left || b.x > PITCH.right) {
      // Goal kick to the defending team of that goal.
      const team = b.x < PITCH.left
        ? (state.attackDir.GAR === 1 ? 'GAR' : 'KOM')
        : (state.attackDir.GAR === 1 ? 'KOM' : 'GAR');
      const gk = state.players.find((p) => p.team === team && p.role === 'GK');
      const gx = ownGoalX(team);
      gk.x = gx + (state.attackDir[team] === 1 ? 40 : -40);
      gk.y = 360;
      b.x = gk.x + (state.attackDir[team] === 1 ? 26 : -26);
      b.y = 360;
      b.vx = 0;
      b.vy = 0;
      b.owner = state.players.indexOf(gk);
      b.receiver = -1;
      state.phase = PHASE.DEAD;
      state.phaseT = 0;
      state.message = { text: 'GOAL KICK — ' + TEAMS[team].name, t: 0 };
    }
  }

  function stepPlay(dt, input, controlledIdx) {
    state.time += dt;
    stepPlayers(dt, input, controlledIdx);
    stepBall(dt);
    stepTackles(dt);
    stepKeeperCatch();
    const goalEvent = checkGoal();
    if (goalEvent) return goalEvent;
    checkOut();
    if (state.phase === PHASE.DEAD) return 0;
    if (state.time >= HALF_SECONDS) {
      state.time = HALF_SECONDS; // the clock stops exactly on 45:00 / 90:00
      if (state.half === 1) {
        state.phase = PHASE.HALF;
        state.phaseT = 0;
        state.sfx.push('whistle-half');
        return EVENT_HALF;
      }
      state.phase = PHASE.FULL;
      state.phaseT = 0;
      state.sfx.push('whistle-full');
      return EVENT_FULL;
    }
    return 0;
  }

  function step(dt, input, controlledIdx, attract) {
    let events = 0;
    state.crowdExcite = Math.max(0, state.crowdExcite - dt * 0.25);
    switch (state.phase) {
      case PHASE.KICKOFF: {
        state.phaseT += dt;
        // Everyone holds formation; the ball sits with the kickoff forward.
        stepBall(dt);
        if (state.phaseT >= TIMERS.kickoff) {
          state.phase = PHASE.PLAY;
          state.phaseT = 0;
          state.sfx.push('whistle-start');
        }
        break;
      }
      case PHASE.PLAY: {
        events = stepPlay(dt, input, attract ? -1 : controlledIdx);
        if (attract && (events & (EVENT_GOAL_GAR | EVENT_GOAL_KOM))) {
          // Title-screen background: celebrate nothing, just kick off again.
          setupKickoff(state.kickoffTeam === 'GAR' ? 'KOM' : 'GAR');
          events = 0;
        }
        if (attract && (events & EVENT_HALF)) {
          state.half = 1;
          state.time = 0;
          setupKickoff('GAR');
          events = 0;
        }
        if (attract && (events & EVENT_FULL)) {
          state.half = 1;
          state.time = 0;
          state.score = [0, 0];
          setupKickoff('GAR');
          events = 0;
        }
        break;
      }
      case PHASE.GOAL: {
        state.phaseT += dt;
        if (state.goalInfo) state.goalInfo.t += dt;
        stepBall(dt);
        if (state.phaseT >= TIMERS.goal) {
          const conceding = state.goalInfo && state.goalInfo.team === 'GAR' ? 'KOM' : 'GAR';
          setupKickoff(conceding);
        }
        break;
      }
      case PHASE.DEAD: {
        state.phaseT += dt;
        if (state.message) state.message.t += dt;
        // Players drift back toward their spots while the ball is dead.
        for (const p of state.players) {
          if (state.ball.owner === state.players.indexOf(p)) continue;
          const h = homeOf(p.team, { u: p.homeU, v: p.homeV });
          movePlayer(p, h.x, h.y, dt, PLAYER.speed * 0.5);
        }
        stepBall(dt);
        if (state.phaseT >= TIMERS.deadBall) {
          state.phase = PHASE.PLAY;
          state.phaseT = 0;
          state.message = null;
        }
        break;
      }
      case PHASE.HALF: {
        state.phaseT += dt;
        if (state.phaseT >= TIMERS.half) {
          state.half = 2;
          state.time = 0;
          state.attackDir = { GAR: -1, KOM: 1 };
          setupKickoff(state.kickoffTeam === 'GAR' ? 'KOM' : 'GAR');
        }
        break;
      }
      case PHASE.FULL:
      default:
        break;
    }
    return events;
  }

  // ---- staging helpers for the screenshots (real world state, real renderer) ----
  function setScore(g, k) {
    state.score = [g, k];
  }
  function setClockMinutes(m) {
    state.half = m < 45 ? 1 : 2;
    state.time = (m - (state.half - 1) * 45) / 0.75;
  }
  function setPhase(phase) {
    state.phase = phase;
    state.phaseT = 0;
  }

  /** A goal-mouth scramble at the Komodo goal: the ball is a metre from the line, the
   * keeper is mid-dive, Bima is following in. Rendered as-is, no physics is run on it. */
  function stageAttack() {
    if (state.players.length === 0) state.players = makePlayers();
    placeFormation();
    const P = (team, role, num) => state.players.find((p) => p.team === team && p.role === role && (num === undefined || p.num === num));
    const fw = P('GAR', 'FW');
    const gk = P('KOM', 'GK');
    const df1 = P('KOM', 'DF');
    const mf1 = P('GAR', 'MF', 7);
    const mf2 = P('GAR', 'MF', 8);
    const kmf1 = P('KOM', 'MF', 7);
    const kmf2 = P('KOM', 'MF', 8);
    const gdf = P('GAR', 'DF');
    const kfw = P('KOM', 'FW');
    fw.x = 1006; fw.y = 352; fw.face = 0; fw.vx = 190; fw.vy = 6;
    mf1.x = 938; mf1.y = 282; mf1.face = 0.3; mf1.vx = 120; mf1.vy = 20;
    mf2.x = 952; mf2.y = 432; mf2.face = -0.2; mf2.vx = 110; mf2.vy = -14;
    gdf.x = 770; gdf.y = 358; gdf.face = 0;
    gk.x = 1150; gk.y = 372; gk.dive = -1; gk.diveT = 0.3; gk.face = Math.PI;
    df1.x = 1064; df1.y = 302; df1.face = Math.PI; df1.vx = -140; df1.vy = 40;
    kmf1.x = 902; kmf1.y = 330; kmf1.face = Math.PI;
    kmf2.x = 918; kmf2.y = 402; kmf2.face = Math.PI;
    kfw.x = 700; kfw.y = 360; kfw.face = Math.PI;
    state.ball.x = 1104; state.ball.y = 358;
    state.ball.vx = 320; state.ball.vy = 6;
    state.ball.owner = -1;
    state.ball.lastTouch = 'GAR';
    state.ball.receiver = -1;
    state.phase = PHASE.PLAY;
    state.phaseT = 0;
    state.crowdExcite = 0.55;
  }

  reset();

  return {
    state,
    reset,
    step,
    setupKickoff,
    setScore,
    setClockMinutes,
    setPhase,
    stageAttack,
    autopilot,
    goalCentre,
    ownerPlayer,
    PHASE,
  };
}
