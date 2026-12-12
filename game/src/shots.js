// Screenshot scenes behind ?shot=cover|menu|deep|results. Each one plays the
// real rules forward with a pathfinding autopilot (fetch the brass key, open
// the gate, head for the golden door), so the frame is what a real run looks
// like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { DIR, bfsDistances } from './maze.js';

// Walk the run through a list of target cells using click-to-path movement.
function walkTo(run, targets, maxSeconds = 240) {
  const queue = [...targets];
  for (let i = 0; i < maxSeconds / STEP && queue.length; i++) {
    if (run.screen !== 'play') break;
    if (!run.pathTarget) {
      const [tx, ty] = queue[0];
      if (run.cellX() === tx && run.cellY() === ty) { queue.shift(); continue; }
      if (!run.setPathTarget(tx, ty)) { queue.shift(); continue; }
    }
    const evade = evadeInput(run);
    if (evade) { run.pathTarget = null; run.step(STEP, evade); }
    else run.step(STEP, { sprint: i % 3 !== 0 });
    if (queue.length && run.cellX() === queue[0][0] && run.cellY() === queue[0][1]) queue.shift();
  }
  run.pathTarget = null;
  return run;
}


// Player-like defence: flare the lantern when a keeper closes in, then
// sprint past while it reels — never stop, never oscillate.
function evadeInput(run) {
  const { maze } = run.chart;
  let nearest = 99;
  for (const g of run.chart.guardians) {
    if (g.stun > 0) continue;
    const d = bfsDistances(maze, Math.floor(g.x), Math.floor(g.y), run.lockedGateKeys());
    const v = d[run.cellY() * maze.cols + run.cellX()];
    if (v >= 0) nearest = Math.min(nearest, v);
  }
  if (nearest <= 2 && run.flareCd <= 0 && run.invulnerable <= 0.4) run.flare();
  return null;
}

function keyTargets(run) {
  return run.chart.gates.map((g) => [g.keyCell.x, g.keyCell.y]);
}

/**
 * Stage the named scene on `run` and return the ui extras the renderer needs.
 * cover: mid-run on chart 5 — maze, cartographer, golden EXIT, inked atlas,
 * timer and steps all in one frame. menu: the atlas menu over a lit chart.
 * deep: the largest chart, partly inked. results: a finished chart's rating.
 */
export function stageShot(name, run) {
  if (name === 'menu') {
    run.mode = 'campaign';
    run.loadChart(4, 20261212);
    run.screen = 'play';
    walkTo(run, keyTargets(run).slice(0, 1));
    run.screen = 'menu';
    run.messageT = 0;
    return { unlocked: 7, best: 18450 };
  }
  if (name === 'deep') {
    run.mode = 'campaign';
    run.loadChart(11, 987654);
    run.screen = 'play';
    const sol = run.chart.solution;
    walkTo(run, [...keyTargets(run).slice(0, 1), sol[Math.floor(sol.length * 0.42)]]);
    run.messageT = 0;
    return { unlocked: 12, best: 18450 };
  }
  if (name === 'results') {
    run.mode = 'campaign';
    run.loadChart(1, 424242);
    run.screen = 'play';
    // One shard detour on the way, like a player chasing score.
    const shards = run.chart.shards.slice(0, 1).map((s) => [s.x, s.y]);
    walkTo(run, [...shards, ...keyTargets(run), [run.chart.exit.x, run.chart.exit.y]]);
    run.messageT = 0;
    return { unlocked: 3, best: 18450 };
  }
  // cover (default)
  run.mode = 'campaign';
  run.loadChart(4, 20261212);
  run.screen = 'play';
  const sol = run.chart.solution;
  walkTo(run, [...keyTargets(run).slice(0, 1), sol[Math.floor(sol.length * 0.50)]]);
  run.message = 'The atlas fills as you go — reach the golden EXIT.';
  run.messageT = 99;
  return { unlocked: 7, best: 18450 };
}
