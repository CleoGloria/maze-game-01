// Maze carving and chart dressing: three generators (recursive backtracker,
// Prim, Kruskal), BFS pathfinding, and fair placement of the exit, locked
// gates with their keys, guardians, snares, star shards and lantern oil.
// A chart is always solvable: every key sits in a region reachable before its
// gate, and the exit is the farthest cell from the start.

import { makeRng, randInt, shuffle } from './random.js';

export const DIR = [
  { dx: 0, dy: -1, name: 'north' },
  { dx: 1, dy: 0, name: 'east' },
  { dx: 0, dy: 1, name: 'south' },
  { dx: -1, dy: 0, name: 'west' },
];

const idx = (cols, x, y) => y * cols + x;

// Walls: vWall[y][x] is the wall on the west edge of cell (x,y), x in 0..cols;
// hWall[y][x] is the wall on the north edge, y in 0..rows. Gates replace a
// carved opening with a locked door; gateKey names that edge.
export function gateKey(x, y, dir) {
  if (dir === 1) return `v:${x + 1},${y}`;
  if (dir === 3) return `v:${x},${y}`;
  if (dir === 2) return `h:${x},${y + 1}`;
  return `h:${x},${y}`;
}

function blankWalls(cols, rows) {
  const vWall = Array.from({ length: rows }, () => new Array(cols + 1).fill(true));
  const hWall = Array.from({ length: rows + 1 }, () => new Array(cols).fill(true));
  return { vWall, hWall };
}

function carve(maze, x, y, dir) {
  if (dir === 0) maze.hWall[y][x] = false;
  else if (dir === 2) maze.hWall[y + 1][x] = false;
  else if (dir === 3) maze.vWall[y][x] = false;
  else maze.vWall[y][x + 1] = false;
}

export function hasWall(maze, x, y, dir) {
  if (dir === 0) return maze.hWall[y][x];
  if (dir === 2) return maze.hWall[y + 1][x];
  if (dir === 3) return maze.vWall[y][x];
  return maze.vWall[y][x + 1];
}

// --- the three carvers -----------------------------------------------------

function carveBacktracker(maze, rng) {
  const { cols, rows } = maze;
  const seen = new Uint8Array(cols * rows);
  const stack = [[0, rows - 1]];
  seen[idx(cols, 0, rows - 1)] = 1;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = [];
    for (let d = 0; d < 4; d++) {
      const nx = x + DIR[d].dx, ny = y + DIR[d].dy;
      if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[idx(cols, nx, ny)]) options.push(d);
    }
    if (!options.length) { stack.pop(); continue; }
    const d = options[randInt(rng, options.length)];
    carve(maze, x, y, d);
    const nx = x + DIR[d].dx, ny = y + DIR[d].dy;
    seen[idx(cols, nx, ny)] = 1;
    stack.push([nx, ny]);
  }
}

function carvePrim(maze, rng) {
  const { cols, rows } = maze;
  const inMaze = new Uint8Array(cols * rows);
  const frontier = [];
  const addFrontier = (x, y) => {
    for (let d = 0; d < 4; d++) {
      const nx = x + DIR[d].dx, ny = y + DIR[d].dy;
      if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && !inMaze[idx(cols, nx, ny)]) {
        frontier.push([nx, ny, x, y, d]);
      }
    }
  };
  inMaze[idx(cols, 0, rows - 1)] = 1;
  addFrontier(0, rows - 1);
  while (frontier.length) {
    const i = randInt(rng, frontier.length);
    const [x, y, fx, fy, d] = frontier[i];
    frontier[i] = frontier[frontier.length - 1];
    frontier.pop();
    if (inMaze[idx(cols, x, y)]) continue;
    carve(maze, fx, fy, d);
    inMaze[idx(cols, x, y)] = 1;
    addFrontier(x, y);
  }
}

function carveKruskal(maze, rng) {
  const { cols, rows } = maze;
  const parent = Array.from({ length: cols * rows }, (_, i) => i);
  const find = (a) => (parent[a] === a ? a : (parent[a] = find(parent[a])));
  const edges = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (x + 1 < cols) edges.push([x, y, 1]);
    if (y + 1 < rows) edges.push([x, y, 2]);
  }
  shuffle(rng, edges);
  for (const [x, y, d] of edges) {
    const a = idx(cols, x, y);
    const b = idx(cols, x + DIR[d].dx, y + DIR[d].dy);
    if (find(a) !== find(b)) {
      parent[find(a)] = find(b);
      carve(maze, x, y, d);
    }
  }
}

const CARVERS = [carveBacktracker, carvePrim, carveKruskal];

// --- pathfinding -----------------------------------------------------------

// BFS distances from (sx,sy). `blocked` is a Set of gate keys treated as walls
// (locked gates the walker cannot yet open); null means every gate is open.
export function bfsDistances(maze, sx, sy, blocked = null) {
  const { cols, rows } = maze;
  const dist = new Int32Array(cols * rows).fill(-1);
  const queue = [idx(cols, sx, sy)];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const x = cur % cols, y = (cur / cols) | 0;
    for (let d = 0; d < 4; d++) {
      if (hasWall(maze, x, y, d)) continue;
      if (blocked && blocked.has(gateKey(x, y, d))) continue;
      const nx = x + DIR[d].dx, ny = y + DIR[d].dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const ni = idx(cols, nx, ny);
      if (dist[ni] === -1) { dist[ni] = dist[cur] + 1; queue.push(ni); }
    }
  }
  return dist;
}

// Shortest cell path from (sx,sy) to (tx,ty), or null when unreachable.
export function findPath(maze, sx, sy, tx, ty, blocked = null) {
  const { cols, rows } = maze;
  if (sx === tx && sy === ty) return [[sx, sy]];
  const prev = new Int32Array(cols * rows).fill(-2);
  const queue = [idx(cols, sx, sy)];
  prev[queue[0]] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const x = cur % cols, y = (cur / cols) | 0;
    for (let d = 0; d < 4; d++) {
      if (hasWall(maze, x, y, d)) continue;
      if (blocked && blocked.has(gateKey(x, y, d))) continue;
      const nx = x + DIR[d].dx, ny = y + DIR[d].dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const ni = idx(cols, nx, ny);
      if (prev[ni] !== -2) continue;
      prev[ni] = cur;
      if (nx === tx && ny === ty) {
        const path = [];
        for (let c = ni; c !== -1; c = prev[c]) path.push([c % cols, (c / cols) | 0]);
        return path.reverse();
      }
      queue.push(ni);
    }
  }
  return null;
}

export function degree(maze, x, y) {
  let n = 0;
  for (let d = 0; d < 4; d++) if (!hasWall(maze, x, y, d)) n++;
  return n;
}

// --- chart building --------------------------------------------------------

/**
 * Build one dressed chart from a CHARTS entry (or an endless-mode spec).
 * Returns the maze plus start/exit, gates (with key cells), guardians,
 * snares, shards, oils, the solution path and par values.
 */
export function buildChart(spec, seed) {
  const rng = makeRng(seed);
  const { cols, rows } = spec;
  const maze = { cols, rows, ...blankWalls(cols, rows) };
  CARVERS[spec.algo % 3](maze, rng);

  const start = { x: 0, y: rows - 1 };
  const distFromStart = bfsDistances(maze, start.x, start.y);
  let exit = { x: cols - 1, y: 0 };
  let best = -1;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const d = distFromStart[idx(cols, x, y)];
    // Favour the far corner on ties so the exit beacon reads across the chart.
    const score = d * 1000 + x - y;
    if (score > best) { best = score; exit = { x, y }; }
  }
  const solution = findPath(maze, start.x, start.y, exit.x, exit.y);
  const onSolution = new Set(solution.map(([x, y]) => idx(cols, x, y)));

  // Gates sit on the solution path; key i hides in a dead end (or far cell)
  // reachable crossing only gates before i, so the chart is always solvable.
  const gates = [];
  const gateKeys = new Set();
  const used = new Set([idx(cols, start.x, start.y), idx(cols, exit.x, exit.y)]);
  for (let i = 0; i < spec.gates; i++) {
    const at = Math.floor(((i + 1) / (spec.gates + 1)) * (solution.length - 2)) + 1;
    let placed = null;
    for (let off = 0; off < solution.length && !placed; off++) {
      for (const j of [at + off, at - off]) {
        if (j < 1 || j >= solution.length - 1) continue;
        const [x, y] = solution[j];
        const [nx, ny] = solution[j + 1];
        const dir = DIR.findIndex((d) => x + d.dx === nx && y + d.dy === ny);
        const key = gateKey(x, y, dir);
        if (gateKeys.has(key)) continue;
        // Region reachable from start without crossing this or later gates.
        const blocked = new Set([...gateKeys, key]);
        const reach = bfsDistances(maze, start.x, start.y, blocked);
        const candidates = [];
        for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
          const ci = idx(cols, cx, cy);
          if (reach[ci] < 4 || used.has(ci) || onSolution.has(ci)) continue;
          const dead = degree(maze, cx, cy) === 1 ? 1000 : 0;
          candidates.push({ x: cx, y: cy, score: dead + reach[ci] + rng() * 8 });
        }
        if (!candidates.length) continue;
        candidates.sort((a, b) => b.score - a.score);
        const keyCell = candidates[0];
        placed = { x, y, dir, key, keyCell: { x: keyCell.x, y: keyCell.y }, open: false, id: i };
      }
    }
    if (placed) {
      gates.push(placed);
      gateKeys.add(placed.key);
      used.add(idx(cols, placed.keyCell.x, placed.keyCell.y));
    }
  }

  const deadEnds = [];
  const farCells = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const ci = idx(cols, x, y);
    if (used.has(ci)) continue;
    if (degree(maze, x, y) === 1 && distFromStart[ci] > 3) deadEnds.push([x, y]);
    if (distFromStart[ci] > solution.length * 0.45) farCells.push([x, y]);
  }
  shuffle(rng, deadEnds);
  shuffle(rng, farCells);

  const takeCells = (count, pool, fallback) => {
    const out = [];
    for (const [x, y] of [...pool, ...fallback]) {
      if (out.length >= count) break;
      const ci = idx(cols, x, y);
      if (used.has(ci)) continue;
      used.add(ci);
      out.push({ x, y });
    }
    return out;
  };

  const shards = takeCells(spec.shards, deadEnds, farCells).map((c) => ({ ...c, taken: false }));
  const oils = takeCells(spec.oils, farCells, deadEnds).map((c) => ({ ...c, taken: false }));
  // Guardians patrol far from the start so the first steps are safe.
  const guardians = takeCells(spec.guardians, farCells, deadEnds)
    .map((c, i) => ({ x: c.x + 0.5, y: c.y + 0.5, cx: c.x, cy: c.y, tx: c.x, ty: c.y, wait: i * 0.7, hunting: false, stun: 0, spawnX: c.x, spawnY: c.y, phase: rng() * 6.28 }));
  // Snares hide on corridors the solution crosses: a wrong hurry costs time.
  const snarePool = solution.slice(3, -2).map(([x, y]) => [x, y]);
  shuffle(rng, snarePool);
  const snares = takeCells(spec.snares, snarePool, farCells).map((c) => ({ ...c, sprung: false }));

  const parSteps = Math.round(solution.length * 1.35) + gates.length * 14;
  const parTime = Math.round(parSteps / 3.4) + 18;

  return {
    spec, seed, maze, start, exit, solution, gates, guardians, snares, shards, oils,
    parSteps, parTime,
  };
}

// Endless Atlas: chart n grows and hardens without bound, seeded by the run.
export function endlessSpec(n) {
  const size = Math.min(33, 13 + n * 2);
  return {
    name: `Endless Chart ${n + 1}`,
    realm: n % 4,
    cols: size,
    rows: Math.min(21, 9 + n),
    algo: n % 3,
    gates: Math.min(4, Math.floor(n / 2)),
    guardians: Math.min(7, 1 + Math.floor(n / 2)),
    snares: Math.min(12, 2 + n),
    shards: Math.min(14, 4 + n),
    oils: 2,
  };
}
