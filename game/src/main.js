// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between title, play, paused, hall-clear and results screens.
//
// ?seed=N fixes every maze. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_EMBER,
  EVENT_GATE,
  EVENT_KEY,
  EVENT_LEVEL,
  EVENT_RUN,
  EVENT_SHADE,
  EVENT_STEP,
  createWorld,
} from './world.js';
import {
  ACTION_CONFIRM,
  ACTION_MUTE,
  ACTION_PAUSE,
  ACTION_RESTART,
  createInput,
} from './input.js';
import { createAudio } from './audio.js';
import {
  SCREEN_LEVEL,
  SCREEN_OVER,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = params.get('seed') ?? String(Math.floor(Math.random() * 4294967296));

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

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
    renderer.draw(world.state, scene.screen, scene.best, 0);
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

  // A handle for automated playtests: the live world, the current screen and the seed.
  window.__maze = {
    world,
    seed,
    screen: () => screen,
    best: () => best,
  };

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.start();
    world.resetRun();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Find the keys, open the gates, reach the exit.');
  }

  function endRun() {
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Run over. Final score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART) {
      startGame();
      return;
    }
    if (screen === SCREEN_TITLE && actions & ACTION_CONFIRM) {
      audio.unlock();
      startGame();
    } else if (screen === SCREEN_OVER && actions & ACTION_CONFIRM) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    const click = input.takeClick();
    if (click && screen === SCREEN_PLAY) {
      audio.unlock();
      const target = renderer.screenToWorld(click.x, click.y);
      world.setClickTarget(target.x, target.y);
    }
  }

  function playSounds(events) {
    if (events & EVENT_STEP) audio.step();
    if (events & EVENT_KEY) audio.key();
    if (events & EVENT_EMBER) audio.ember();
    if (events & EVENT_GATE) audio.gate();
    if (events & EVENT_SHADE) audio.shade();
    if (events & EVENT_LEVEL) audio.levelClear();
    if (events & EVENT_RUN) {
      audio.win();
      endRun();
    }
  }

  function step() {
    if (screen !== SCREEN_PLAY) return;
    const dir = input.direction();
    if (dir.x !== 0 || dir.y !== 0) world.state.clickPath = null;
    const events = world.step(STEP, dir, input.takeDash());
    playSounds(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const drawScreen =
      world.state.screen === 'levelclear'
        ? SCREEN_LEVEL
        : world.state.screen === 'runover'
          ? SCREEN_OVER
          : screen;
    renderer.draw(world.state, drawScreen, best, now / 1000);
  }

  // Leaving the tab pauses a running game rather than letting shades roam unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
  window.addEventListener('keydown', () => audio.unlock(), { once: true });

  announce('Lantern Maze. Press Enter or click to light the lantern.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
