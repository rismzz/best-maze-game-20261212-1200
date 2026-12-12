// The run's state and rules: smooth movement with wall collision, keys that open gates,
// shades that punish a wrong turn, dash energy, embers that widen the light, a timer, a
// step count and a score. One level is one maze; clearing all five halls ends the run.

import { CELL, LEVELS, PLAYER, SCORE, SHADE } from './config.js';
import { createRandom, hashSeed } from './random.js';
import { deadEnds, findPath, generateMaze, placeLocks, shadeRoutes } from './maze.js';

export const EVENT_NONE = 0;
export const EVENT_STEP = 1;
export const EVENT_KEY = 2;
export const EVENT_GATE = 4;
export const EVENT_SHADE = 8;
export const EVENT_EMBER = 16;
export const EVENT_LEVEL = 32;
export const EVENT_RUN = 64;

const WALL_T = 10;
const GATE_INSET = 4;

function cellCenter(c) {
  return { x: c.x * CELL + CELL / 2, y: c.y * CELL + CELL / 2 };
}

function cellOf(x, y) {
  return { x: Math.floor(x / CELL), y: Math.floor(y / CELL) };
}

export function createWorld(baseSeed) {
  const state = {
    screen: 'play',
    level: 0,
    levelName: '',
    cols: 0,
    rows: 0,
    walls: null,
    gates: [],
    keys: [],
    embers: [],
    shades: [],
    start: { x: 0, y: 0 },
    exit: { x: 0, y: 0 },
    player: { x: 0, y: 0, cellX: 0, cellY: 0, dirX: 0, dirY: 1, moving: false, dashTimer: 0 },
    energy: PLAYER.energyMax,
    keysHeld: 0,
    totalKeys: 0,
    totalEmbers: 0,
    steps: 0,
    levelTime: 0,
    totalTime: 0,
    shadeHits: 0,
    levelsCleared: 0,
    score: SCORE.base,
    visited: null,
    exitFound: false,
    lightRadius: 300,
    toast: '',
    toastTimer: 0,
    invuln: 0,
    clickPath: null,
    levelClearTimer: 0,
    runTime: 0,
    runSteps: 0,
  };

  function recomputeScore() {
    state.score = Math.max(
      0,
      SCORE.base +
        SCORE.perLevel * state.levelsCleared +
        SCORE.perKey * state.totalKeys +
        SCORE.perEmber * state.totalEmbers -
        SCORE.perSecond * Math.floor(state.totalTime) -
        SCORE.perStep * state.steps -
        SCORE.shadePenalty * state.shadeHits,
    );
  }

  function buildLevel(levelIndex) {
    const def = LEVELS[levelIndex];
    const rng = createRandom(hashSeed(`${baseSeed}:hall-${levelIndex + 1}`));
    const walls = generateMaze(def.cols, def.rows, rng);
    const locks = placeLocks(walls, def.cols, def.rows, rng, def.keys);
    const routes = shadeRoutes(walls, def.cols, def.rows, rng, def.shades);
    const embers = [];
    const onSolution = new Set(locks.solution ? locks.solution.map((c) => `${c.x},${c.y}`) : []);
    const taken = new Set([
      ...locks.gates.map((g) => `${g.x},${g.y}`),
      ...locks.keys.map((k) => `${k.x},${k.y}`),
      '0,0',
      `${def.cols - 1},${def.rows - 1}`,
    ]);
    const ends = deadEnds(walls, def.cols, def.rows).filter(
      (c) => !onSolution.has(`${c.x},${c.y}`) && !taken.has(`${c.x},${c.y}`),
    );
    rng.shuffle(ends);
    for (let i = 0; i < Math.min(3, ends.length); i += 1) {
      embers.push({ x: ends[i].x, y: ends[i].y, taken: false });
    }
    state.level = levelIndex;
    state.levelName = def.name;
    state.cols = def.cols;
    state.rows = def.rows;
    state.walls = walls;
    state.gates = locks.gates;
    state.keys = locks.keys;
    state.embers = embers;
    state.start = locks.start;
    state.exit = locks.exit;
    state.shades = routes.map((path, i) => ({
      path,
      seg: 0,
      t: 0,
      dir: 1,
      x: path[0].x * CELL + CELL / 2,
      y: path[0].y * CELL + CELL / 2,
      phase: i * 0.37,
    }));
    state.visited = new Uint8Array(def.cols * def.rows);
    state.exitFound = false;
    state.keysHeld = 0;
    state.levelTime = 0;
    state.lightRadius = def.light;
    state.clickPath = null;
    const startPx = cellCenter(locks.start);
    state.player.x = startPx.x;
    state.player.y = startPx.y;
    state.player.cellX = 0;
    state.player.cellY = 0;
    state.player.dirX = 0;
    state.player.dirY = 1;
    state.player.dashTimer = 0;
    markVisited();
  }

  function markVisited() {
    const { cellX, cellY } = state.player;
    const mark = (x, y) => {
      if (x < 0 || y < 0 || x >= state.cols || y >= state.rows) return;
      state.visited[y * state.cols + x] = 1;
      if (x === state.exit.x && y === state.exit.y) state.exitFound = true;
    };
    mark(cellX, cellY);
    mark(cellX + 1, cellY);
    mark(cellX - 1, cellY);
    mark(cellX, cellY + 1);
    mark(cellX, cellY - 1);
  }

  /** The solid rectangles the player can bump into near (x, y): standing walls and shut gates. */
  function solidRects(x, y) {
    const rects = [];
    const pc = cellOf(x, y);
    for (let cy = pc.y - 1; cy <= pc.y + 1; cy += 1) {
      for (let cx = pc.x - 1; cx <= pc.x + 1; cx += 1) {
        if (cx < 0 || cy < 0 || cx >= state.cols || cy >= state.rows) continue;
        const w = state.walls[cy * state.cols + cx];
        if (w & 1) rects.push({ x: cx * CELL, y: cy * CELL - WALL_T / 2, w: CELL, h: WALL_T });
        if (w & 2) rects.push({ x: cx * CELL + CELL - WALL_T / 2, y: cy * CELL, w: WALL_T, h: CELL });
        if (w & 4) rects.push({ x: cx * CELL, y: cy * CELL + CELL - WALL_T / 2, w: CELL, h: WALL_T });
        if (w & 8) rects.push({ x: cx * CELL - WALL_T / 2, y: cy * CELL, w: WALL_T, h: CELL });
      }
    }
    for (const gate of state.gates) {
      if (gate.open) continue;
      if (Math.abs(gate.x - pc.x) > 1 || Math.abs(gate.y - pc.y) > 1) continue;
      rects.push({
        x: gate.x * CELL + GATE_INSET,
        y: gate.y * CELL + GATE_INSET,
        w: CELL - GATE_INSET * 2,
        h: CELL - GATE_INSET * 2,
      });
    }
    return rects;
  }

  /** Push a circle out of every solid rectangle it overlaps. */
  function resolveCollision(p, r) {
    for (const rect of solidRects(p.x, p.y)) {
      const nx = Math.max(rect.x, Math.min(p.x, rect.x + rect.w));
      const ny = Math.max(rect.y, Math.min(p.y, rect.y + rect.h));
      const dx = p.x - nx;
      const dy = p.y - ny;
      const d2 = dx * dx + dy * dy;
      if (d2 >= r * r) continue;
      if (d2 > 0.0001) {
        const d = Math.sqrt(d2);
        p.x = nx + (dx / d) * r;
        p.y = ny + (dy / d) * r;
      } else {
        p.y = rect.y - r;
      }
    }
  }

  function gateAt(x, y) {
    return state.gates.find((g) => g.x === x && g.y === y) ?? null;
  }

  function tryOpenGate() {
    // A shut gate is solid, so the player's centre never enters its cell: proximity,
    // not cell membership, is the trigger. The range (0.8 cells) is shorter than the
    // 1-cell gap to any neighbouring corridor, so passing by never opens a gate.
    for (const gate of state.gates) {
      if (gate.open) continue;
      const gc = cellCenter(gate);
      if (Math.hypot(gc.x - state.player.x, gc.y - state.player.y) > CELL * 0.8) continue;
      if (state.keysHeld <= 0) {
        if (state.toastTimer <= 0) {
          state.toast = 'LOCKED — find a brass key first';
          state.toastTimer = 1.6;
        }
        return EVENT_NONE;
      }
      gate.open = true;
      state.keysHeld -= 1;
      return EVENT_GATE;
    }
    return EVENT_NONE;
  }

  /** Where the autopilot wants to go next: a key when a gate waits for one, else the
   *  nearest shut gate, else the exit. */
  function objectiveCell() {
    const closed = state.gates.filter((g) => !g.open);
    if (closed.length > 0 && state.keysHeld === 0) {
      const key = state.keys.find((k) => !k.taken);
      if (key) return { x: key.x, y: key.y };
    }
    if (closed.length > 0) return { x: closed[0].x, y: closed[0].y };
    return { x: state.exit.x, y: state.exit.y };
  }

  /** A unit step toward the next cell on the route to the objective, or {x:0,y:0}. A
   *  shade right on top of the player is fled from; a shade blocking the next waypoint
   *  is waited out (it patrols on, so the crossing clears); shade cells count as
   *  blocked so the pilot routes around the patrols where the maze allows it. */
  function autoDirection() {
    const from = { x: state.player.cellX, y: state.player.cellY };
    const to = objectiveCell();
    if (from.x === to.x && from.y === to.y) {
      // Already in the target cell — steer to its centre (the exit only counts
      // within a few pixels of the beacon), instead of stopping at the edge.
      const c = cellCenter(to);
      const dx = c.x - state.player.x;
      const dy = c.y - state.player.y;
      const len = Math.hypot(dx, dy);
      if (len < 4) return { x: 0, y: 0 };
      return { x: dx / len, y: dy / len };
    }
    let nearest = null;
    let nearestD = Infinity;
    for (const shade of state.shades) {
      const d = Math.hypot(shade.x - state.player.x, shade.y - state.player.y);
      if (d < nearestD) {
        nearestD = d;
        nearest = shade;
      }
    }
    if (nearest && nearestD < 55) {
      // Flee: run straight away from the shade, whatever the route says.
      const dx = state.player.x - nearest.x;
      const dy = state.player.y - nearest.y;
      const len = Math.hypot(dx, dy) || 1;
      return { x: dx / len, y: dy / len };
    }
    const blocked = new Set();
    for (const shade of state.shades) {
      const c = cellOf(shade.x, shade.y);
      blocked.add(`${c.x},${c.y}`);
    }
    for (const gate of state.gates) {
      if (!gate.open && state.keysHeld === 0) blocked.add(`${gate.x},${gate.y}`);
    }
    blocked.delete(`${from.x},${from.y}`);
    const path = findPath(state.walls, state.cols, state.rows, from, to, blocked);
    const route = path ?? findPath(state.walls, state.cols, state.rows, from, to, null);
    if (!route || route.length < 2) return { x: 0, y: 0 };
    const next = cellCenter(route[1]);
    for (const shade of state.shades) {
      const dNext = Math.hypot(shade.x - next.x, shade.y - next.y);
      const dMe = Math.hypot(shade.x - state.player.x, shade.y - state.player.y);
      if (dNext < 55 && dMe > 60) return { x: 0, y: 0 };
    }
    const dx = next.x - state.player.x;
    const dy = next.y - state.player.y;
    const len = Math.hypot(dx, dy);
    if (len < 3) return { x: 0, y: 0 };
    return { x: dx / len, y: dy / len };
  }

  /** True when the autopilot should dash: a shade is closing in (dash clear of it), or
   *  the tank is full and the objective is far (dash down a long corridor). */
  function autoDash() {
    if (state.energy < PLAYER.dashCost || state.player.dashTimer > 0) return false;
    for (const shade of state.shades) {
      if (Math.hypot(shade.x - state.player.x, shade.y - state.player.y) < 60) return true;
    }
    const to = objectiveCell();
    const dist = Math.abs(to.x - state.player.cellX) + Math.abs(to.y - state.player.cellY);
    return state.energy > 90 && dist > 6;
  }

  function setClickTarget(wx, wy) {
    const target = cellOf(wx, wy);
    if (target.x < 0 || target.y < 0 || target.x >= state.cols || target.y >= state.rows) return;
    const from = { x: state.player.cellX, y: state.player.cellY };
    const blocked = new Set();
    for (const gate of state.gates) {
      if (!gate.open && state.keysHeld === 0) blocked.add(`${gate.x},${gate.y}`);
    }
    const path = findPath(state.walls, state.cols, state.rows, from, target, blocked);
    state.clickPath = path && path.length > 1 ? path.slice(1) : null;
  }

  function followClickPath() {
    if (!state.clickPath || state.clickPath.length === 0) return { x: 0, y: 0 };
    const next = cellCenter(state.clickPath[0]);
    const dx = next.x - state.player.x;
    const dy = next.y - state.player.y;
    const len = Math.hypot(dx, dy);
    if (len < 4) {
      state.clickPath.shift();
      return { x: 0, y: 0 };
    }
    return { x: dx / len, y: dy / len };
  }

  function stepShades(dt) {
    for (const shade of state.shades) {
      const speed = SHADE.speed * dt;
      let remaining = speed;
      while (remaining > 0) {
        const a = cellCenter(shade.path[shade.seg]);
        const b = cellCenter(shade.path[shade.seg + shade.dir]);
        const segLen = Math.hypot(b.x - a.x, b.y - a.y);
        const left = (1 - shade.t) * segLen;
        if (remaining < left) {
          shade.t += remaining / segLen;
          remaining = 0;
        } else {
          remaining -= left;
          shade.t = 0;
          shade.seg += shade.dir;
          if (shade.seg >= shade.path.length - 1) {
            shade.seg = shade.path.length - 1;
            shade.dir = -1;
          } else if (shade.seg <= 0) {
            shade.seg = 0;
            shade.dir = 1;
          }
        }
      }
      const a = cellCenter(shade.path[shade.seg]);
      const b = cellCenter(shade.path[Math.min(shade.path.length - 1, Math.max(0, shade.seg + shade.dir))]);
      shade.x = a.x + (b.x - a.x) * shade.t;
      shade.y = a.y + (b.y - a.y) * shade.t;
    }
  }

  function resetRun() {
    state.screen = 'play';
    state.totalKeys = 0;
    state.totalEmbers = 0;
    state.steps = 0;
    state.totalTime = 0;
    state.shadeHits = 0;
    state.levelsCleared = 0;
    state.energy = PLAYER.energyMax;
    state.score = SCORE.base;
    state.runTime = 0;
    state.runSteps = 0;
    buildLevel(0);
  }

  function step(dt, input, wantDash) {
    let events = EVENT_NONE;
    if (state.screen === 'levelclear') {
      state.levelClearTimer -= dt;
      if (state.levelClearTimer <= 0) {
        if (state.level >= LEVELS.length - 1) {
          state.screen = 'runover';
        } else {
          buildLevel(state.level + 1);
          state.screen = 'play';
        }
      }
      return events;
    }
    if (state.screen !== 'play') return events;

    state.levelTime += dt;
    state.totalTime += dt;
    if (state.toastTimer > 0) state.toastTimer -= dt;
    state.energy = Math.min(PLAYER.energyMax, state.energy + PLAYER.energyRegen * dt);
    if (state.player.dashTimer > 0) state.player.dashTimer -= dt;

    let dir = input;
    if (dir.x === 0 && dir.y === 0) dir = followClickPath();
    const moving = dir.x !== 0 || dir.y !== 0;
    state.player.moving = moving;
    if (moving) {
      state.player.dirX = dir.x;
      state.player.dirY = dir.y;
    }

    if (wantDash && state.player.dashTimer <= 0 && state.energy >= PLAYER.dashCost && moving) {
      state.player.dashTimer = PLAYER.dashTime;
      state.energy -= PLAYER.dashCost;
    }

    const speed = state.player.dashTimer > 0 ? PLAYER.dashSpeed : PLAYER.speed;
    const p = { x: state.player.x, y: state.player.y };
    p.x += dir.x * speed * dt;
    p.y += dir.y * speed * dt;
    p.x = Math.max(PLAYER.radius + 2, Math.min(state.cols * CELL - PLAYER.radius - 2, p.x));
    p.y = Math.max(PLAYER.radius + 2, Math.min(state.rows * CELL - PLAYER.radius - 2, p.y));
    resolveCollision(p, PLAYER.radius);
    state.player.x = p.x;
    state.player.y = p.y;

    const cell = cellOf(p.x, p.y);
    if (cell.x !== state.player.cellX || cell.y !== state.player.cellY) {
      state.player.cellX = cell.x;
      state.player.cellY = cell.y;
      state.steps += 1;
      events |= EVENT_STEP;
      markVisited();
    }

    events |= tryOpenGate();

    for (const key of state.keys) {
      if (!key.taken && key.x === cell.x && key.y === cell.y) {
        key.taken = true;
        state.keysHeld += 1;
        state.totalKeys += 1;
        events |= EVENT_KEY;
      }
    }
    for (const ember of state.embers) {
      if (!ember.taken && ember.x === cell.x && ember.y === cell.y) {
        ember.taken = true;
        state.totalEmbers += 1;
        state.lightRadius += 28;
        events |= EVENT_EMBER;
      }
    }

    stepShades(dt);
    if (state.invuln > 0) state.invuln -= dt;
    if (state.invuln <= 0) {
      for (const shade of state.shades) {
        const d = Math.hypot(shade.x - p.x, shade.y - p.y);
        if (d < SHADE.radius + PLAYER.radius - 2) {
          state.shadeHits += 1;
          state.totalTime += SHADE.penaltySeconds;
          const startPx = cellCenter(state.start);
          state.player.x = startPx.x;
          state.player.y = startPx.y;
          state.player.cellX = state.start.x;
          state.player.cellY = state.start.y;
          state.clickPath = null;
          state.invuln = PLAYER.invulnerable;
          state.toast = `A shade caught you — +${SHADE.penaltySeconds}s, back to the start`;
          state.toastTimer = 2.2;
          events |= EVENT_SHADE;
          break;
        }
      }
    }

    const exitPx = cellCenter(state.exit);
    if (Math.hypot(exitPx.x - p.x, exitPx.y - p.y) < 20) {
      state.levelsCleared += 1;
      recomputeScore();
      state.runTime = state.totalTime;
      state.runSteps = state.steps;
      if (state.level >= LEVELS.length - 1) {
        events |= EVENT_RUN;
      } else {
        events |= EVENT_LEVEL;
      }
      state.screen = 'levelclear';
      state.levelClearTimer = 1.8;
      return events;
    }

    recomputeScore();
    return events;
  }

  resetRun();

  return {
    state,
    step,
    resetRun,
    setClickTarget,
    autoDirection,
    autoDash,
    objectiveCell,
    buildLevel,
  };
}
