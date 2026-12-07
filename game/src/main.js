// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps, and the renderer paints what is there. Screens: title, play, halftime, full time,
// paused. ?seed=N fixes the match. ?shot=cover|title|play|goal|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_FULL, EVENT_HALF } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_HALF, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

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
const input = createInput(canvas);

// Controlled player: Garuda's #9, Bima. Index 4 in the players list (GARUDA's forward).
const CONTROLLED = 4;

function playSfx(name) {
  switch (name) {
    case 'kick': audio.kick(1); break;
    case 'pass': audio.pass(); break;
    case 'goal': audio.cheer(); audio.crowdSwell(0.3); break;
    case 'whistle-start': audio.whistle('start'); break;
    case 'whistle-half': audio.whistle('half'); break;
    case 'whistle-full': audio.whistle('full'); break;
    case 'catch': audio.blip(); break;
    case 'parry': audio.kick(0.6); break;
    case 'tackle': audio.kick(0.4); break;
    default: break;
  }
}

function drainSfx() {
  const queue = world.state.sfx;
  while (queue.length > 0) playSfx(queue.shift());
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, CONTROLLED);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.crowdStart();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    input.takeShot(); // swallow the Space/click edge that started the game
    announce('Playing. You are Bima, Garuda number 9. First half.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Muted.' : 'Sound on.');
    }
    // NOTE: takeShot() is read exactly once per frame, only on the screens that need
    // it — the PLAY screen's step() reads it. Reading it here too would swallow the
    // shoot/pass edge before the world ever saw it.
    if (screen === SCREEN_TITLE) {
      const shot = input.takeShot();
      if (actions & ACTION_CONFIRM || shot.at) startGame();
      return;
    }
    if (screen === SCREEN_OVER) {
      const shot = input.takeShot();
      if (actions & (ACTION_CONFIRM | ACTION_RESTART) || shot.at) startGame();
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_PLAY) startGame();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title screen plays a live match behind it, all on autopilot.
      world.step(STEP, null, -1, true);
      drainSfx();
      return;
    }
    if (screen === SCREEN_HALF) {
      world.step(STEP, null, -1, false);
      drainSfx();
      if (world.state.phase !== 'half') {
        screen = SCREEN_PLAY;
        announce('Second half. Garuda attack the other way now.');
      }
      return;
    }
    const dir = input.direction();
    const s = input.takeShot();
    const cmd = {
      mx: dir.x,
      my: dir.y,
      pass: s.pass,
      shoot: s.shoot,
      shootX: s.at ? s.at.x : undefined,
      shootY: s.at ? s.at.y : undefined,
    };
    const events = world.step(STEP, cmd, CONTROLLED, false);
    drainSfx();
    if (events & EVENT_HALF) {
      screen = SCREEN_HALF;
      announce(`Half time. Garuda ${world.state.score[0]}, Komodo ${world.state.score[1]}.`);
    } else if (events & EVENT_FULL) {
      screen = SCREEN_OVER;
      const g = world.state.score[0];
      const k = world.state.score[1];
      announce(`Full time. Garuda ${g}, Komodo ${k}. ${g > k ? 'Garuda win!' : k > g ? 'Komodo win.' : 'A draw.'}`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_HALF) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_HALF)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, CONTROLLED);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A handle for the playtest: the live state and screen, read-only from outside.
  window.__game = {
    get state() { return world.state; },
    get screen() { return screen; },
  };

  announce('Nusantara Night League. Garuda versus Komodo. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
