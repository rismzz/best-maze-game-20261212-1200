// The maze itself: carve it, solve it, and place its locks. A maze is a grid of cells;
// each cell knows which of its four walls stand. The start is the top-left cell, the
// exit the bottom-right; gates sit on the solution path and their keys hide in dead ends.

export const DIR = { N: 0, E: 1, S: 2, W: 3 };
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const OPP = [2, 3, 0, 1];

/** Carve a perfect maze (every cell reachable, exactly one route between any two) with a
 *  recursive backtracker driven by the seeded generator. */
export function generateMaze(cols, rows, rng) {
  const walls = new Uint8Array(cols * rows);
  for (let i = 0; i < walls.length; i += 1) walls[i] = 0b1111;
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (let d = 0; d < 4; d += 1) {
      const nx = cur.x + DX[d];
      const ny = cur.y + DY[d];
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (visited[ny * cols + nx]) continue;
      options.push(d);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const d = rng.pick(options);
    const nx = cur.x + DX[d];
    const ny = cur.y + DY[d];
    walls[cur.y * cols + cur.x] &= ~(1 << d);
    walls[ny * cols + nx] &= ~(1 << OPP[d]);
    visited[ny * cols + nx] = 1;
    stack.push({ x: nx, y: ny });
  }
  return walls;
}

/** Is there an open passage from cell (x, y) toward direction d? */
export function openPassage(walls, cols, x, y, d) {
  return (walls[y * cols + x] & (1 << d)) === 0;
}

/** Breadth-first route from `from` to `to` through open passages, avoiding any cell in
 *  `blocked` (a Set of "x,y" keys). Returns the list of cells, start included, or null. */
export function findPath(walls, cols, rows, from, to, blocked) {
  const key = (x, y) => `${x},${y}`;
  const prev = new Map();
  const queue = [from];
  prev.set(key(from.x, from.y), null);
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) {
      const path = [cur];
      let k = key(cur.x, cur.y);
      while (prev.get(k) !== null) {
        const p = prev.get(k);
        path.unshift(p);
        k = key(p.x, p.y);
      }
      return path;
    }
    for (let d = 0; d < 4; d += 1) {
      if (!openPassage(walls, cols, cur.x, cur.y, d)) continue;
      const nx = cur.x + DX[d];
      const ny = cur.y + DY[d];
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const k = key(nx, ny);
      if (prev.has(k)) continue;
      if (blocked && blocked.has(k)) continue;
      prev.set(k, cur);
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

/** Cells with exactly one open passage: the maze's dead ends. */
export function deadEnds(walls, cols, rows) {
  const ends = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      let open = 0;
      for (let d = 0; d < 4; d += 1) if (openPassage(walls, cols, x, y, d)) open += 1;
      if (open === 1) ends.push({ x, y });
    }
  }
  return ends;
}

/**
 * Place the level's locks: `gateCount` gates on the solution path (spread along it, never
 * at the first or last cell) and one key per gate hidden in a dead end off the path. The
 * key for gate i sits in the region reachable from the start without crossing gates
 * i, i+1, ... — a key is never locked behind the gate it opens, so the maze is always
 * solvable in gate order.
 */
export function placeLocks(walls, cols, rows, rng, gateCount) {
  const start = { x: 0, y: 0 };
  const exit = { x: cols - 1, y: rows - 1 };
  const solution = findPath(walls, cols, rows, start, exit, null);
  const gates = [];
  const keys = [];
  if (solution && gateCount > 0) {
    const step = Math.max(2, Math.floor(solution.length / (gateCount + 1)));
    for (let i = 0; i < gateCount; i += 1) {
      const at = solution[Math.min(solution.length - 2, (i + 1) * step)];
      if (at) gates.push({ x: at.x, y: at.y, id: i, open: false });
    }
  }
  const onSolution = new Set(solution ? solution.map((c) => `${c.x},${c.y}`) : []);
  const gateCells = new Set(gates.map((g) => `${g.x},${g.y}`));
  const ends = deadEnds(walls, cols, rows).filter(
    (c) =>
      !onSolution.has(`${c.x},${c.y}`) &&
      !gateCells.has(`${c.x},${c.y}`) &&
      !(c.x === 0 && c.y === 0) &&
      !(c.x === cols - 1 && c.y === rows - 1),
  );
  // Cells reachable from the start while treating a set of gates as shut walls.
  function reachableWithout(blockedGates) {
    const blocked = new Set(blockedGates.map((g) => `${g.x},${g.y}`));
    const seen = new Set(['0,0']);
    const queue = [start];
    while (queue.length > 0) {
      const cur = queue.shift();
      for (let d = 0; d < 4; d += 1) {
        if (!openPassage(walls, cols, cur.x, cur.y, d)) continue;
        const nx = cur.x + DX[d];
        const ny = cur.y + DY[d];
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const k = `${nx},${ny}`;
        if (seen.has(k) || blocked.has(k)) continue;
        seen.add(k);
        queue.push({ x: nx, y: ny });
      }
    }
    return seen;
  }
  const usedKeyCells = new Set();
  for (let i = 0; i < gates.length; i += 1) {
    // Gates 0..i-1 are open by the time key i is needed; gates i.. stay shut.
    const reachable = reachableWithout(gates.slice(i));
    const candidates = ends.filter(
      (c) => reachable.has(`${c.x},${c.y}`) && !usedKeyCells.has(`${c.x},${c.y}`),
    );
    // Farthest dead ends first, so keys are a real detour rather than a doorstep pickup.
    candidates.sort((a, b) => {
      const da = Math.abs(a.x - exit.x) + Math.abs(a.y - exit.y);
      const db = Math.abs(b.x - exit.x) + Math.abs(b.y - exit.y);
      return db - da;
    });
    let cell = candidates[0];
    if (!cell) {
      // No free dead end in reach (a bare trunk with no branches before the gate):
      // any reachable cell off the solution path will do, else the farthest reachable
      // solution cell short of the gate — a key on the way in, still before its lock.
      const free = [];
      for (const k of reachable) {
        if (!onSolution.has(k) && !gateCells.has(k) && k !== '0,0' && !usedKeyCells.has(k)) {
          const [x, y] = k.split(',').map(Number);
          free.push({ x, y });
        }
      }
      if (free.length > 0) {
        cell = rng.pick(free);
      } else {
        const onPath = [];
        for (const k of reachable) {
          if (onSolution.has(k) && !gateCells.has(k) && k !== '0,0' && !usedKeyCells.has(k)) {
            const [x, y] = k.split(',').map(Number);
            onPath.push({ x, y });
          }
        }
        cell = onPath.length > 0 ? onPath[onPath.length - 1] : { x: 0, y: 0 };
      }
    }
    usedKeyCells.add(`${cell.x},${cell.y}`);
    keys.push({ x: cell.x, y: cell.y, gateId: i, taken: false });
  }
  return { start, exit, solution, gates, keys };
}

/** Pick patrol endpoints for the shades: two far-apart cells with a long route between. */
export function shadeRoutes(walls, cols, rows, rng, count) {
  const routes = [];
  for (let i = 0; i < count; i += 1) {
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const a = { x: rng.int(0, cols - 1), y: rng.int(0, rows - 1) };
      const b = { x: rng.int(0, cols - 1), y: rng.int(0, rows - 1) };
      if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 6) continue;
      const path = findPath(walls, cols, rows, a, b, null);
      if (path && path.length >= 7) {
        routes.push(path);
        break;
      }
    }
  }
  return routes;
}
