// The screenshot scenes behind ?shot=cover|title|play|goal|end. Each one stages the real
// world — real rules, real players, real renderer — from a fixed seed, so the same seed
// always gives the same frame. The cover is a goal-mouth scramble, not a kickoff: the ball
// a metre from the line, the keeper mid-dive, Bima following in.
import { STEP } from './config.js';
import { SCREEN_HALF, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 21.2; // 20 s of play + the 1.2 s kickoff, so the clock reads 15:00
const TITLE_SECONDS = 5;

/** Run the world forward with every player on autopilot for `seconds` of game time. */
function simulate(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, null, -1, false);
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * cover — 34:12, Garuda 1–0, ball a metre from the Komodo line, keeper diving.
 * title — 5 seconds of live play behind the title screen.
 * play  — 20 seconds of real play, 0–0, clock on 15:00.
 * goal  — the ball is crossing the line: GOAL! banner, crowd up, Garuda 2–0, 67:38.
 * end   — full time, Garuda 2–1 Komodo.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'cover') {
    world.setScore(1, 0);
    world.setClockMinutes(34.2);
    world.stageAttack();
    return { screen: SCREEN_PLAY };
  }
  if (name === 'title') {
    simulate(world, TITLE_SECONDS);
    return { screen: SCREEN_TITLE };
  }
  if (name === 'goal') {
    world.setScore(1, 0);
    world.setClockMinutes(67.63);
    world.stageAttack();
    // Walk the staged ball into the net: keeper is placed off the ball's line, so the
    // real goal check fires and the real celebration state comes up.
    const st = world.state;
    st.ball.x = 1150;
    st.ball.y = 342;
    st.ball.vx = 430;
    st.ball.vy = -6;
    const gk = st.players.find((p) => p.team === 'KOM' && p.role === 'GK');
    gk.x = 1152;
    gk.y = 398;
    gk.dive = 1;
    gk.diveT = 0.3;
    for (let i = 0; i < 120 && st.phase !== 'goal'; i += 1) {
      world.step(STEP, null, -1, false);
    }
    world.setClockMinutes(67.63); // the walk into the net took a few steps; put the clock back
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    world.setScore(2, 1);
    world.setClockMinutes(90);
    world.setPhase('full');
    return { screen: SCREEN_OVER };
  }
  // 'play' and anything else: twenty seconds of honest football.
  simulate(world, PLAY_SECONDS);
  return { screen: SCREEN_PLAY };
}
