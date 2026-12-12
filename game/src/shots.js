// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh world, steered by the world's own autopilot (breadth-first routes
// to the next key, gate or exit, routing around the shades), so the frame is what a real
// run looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 60;
/** Stop the play scene a little way into hall II, mid-maze with the shade patrolling,
 *  rather than wherever a fixed clock happens to land (often right on an exit). */
const PLAY_STOP = (state) => state.level === 1 && state.levelTime > 10;
const GOAL_MAX_SECONDS = 240;
const END_MAX_SECONDS = 900;
const STUCK_STEPS = 300;

/** Step the world with the autopilot until `stop` says enough; returns steps taken. A
 *  pilot that stands still on purpose (waiting for a shade to clear a crossing) is not
 *  stuck: only a pilot that is steering yet not moving counts toward the stall limit.
 *  Hall-clear panels are stepped through (the world advances past them on its own), so
 *  a long staging keeps playing into the next hall; only the results screen stops it. */
function playForward(world, maxSeconds, stop) {
  const maxSteps = Math.floor(maxSeconds / STEP);
  let lastCell = `${world.state.player.cellX},${world.state.player.cellY}`;
  let stuck = 0;
  for (let step = 0; step < maxSteps; step += 1) {
    if (stop && stop(world.state)) return step;
    if (world.state.screen === 'runover') return step;
    const dir = world.autoDirection();
    world.step(STEP, dir, world.autoDash());
    const cell = `${world.state.player.cellX},${world.state.player.cellY}`;
    if (dir.x === 0 && dir.y === 0) {
      stuck = 0;
    } else if (cell === lastCell) {
      stuck += 1;
      if (stuck > STUCK_STEPS) return step;
    } else {
      lastCell = cell;
      stuck = 0;
    }
  }
  return maxSteps;
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.resetRun();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    playForward(world, PLAY_SECONDS, PLAY_STOP);
    return { screen: world.state.screen === 'runover' ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'goal') {
    playForward(world, GOAL_MAX_SECONDS, (state) => {
      const d = Math.abs(state.exit.x - state.player.cellX) + Math.abs(state.exit.y - state.player.cellY);
      return d <= 2;
    });
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // end: play the whole run, all five halls, to the results screen.
  playForward(world, END_MAX_SECONDS, (state) => state.screen === 'runover');
  return { screen: world.state.screen === 'runover' ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
