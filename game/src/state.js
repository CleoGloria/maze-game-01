// The run itself: movement with wall collision, lantern inking (the atlas
// fills as you explore), keys and gates, guardian patrols that hunt, snares,
// pickups, timer + step counting, par rating and scoring. Pure logic, no DOM,
// so node tests can play whole charts headlessly.

import { CHARTS, FLARE, GUARDIAN, PLAYER, SCORE } from './config.js';
import { DIR, bfsDistances, buildChart, endlessSpec, findPath, gateKey, hasWall } from './maze.js';
import { makeRng, randInt } from './random.js';

export const EVENT = {
  step: 1, shard: 2, key: 4, gate: 8, oil: 16, hurt: 32,
  snare: 64, win: 128, lose: 256, locked: 512, ink: 1024, flare: 2048,
};

export class Run {
  constructor() {
    this.mode = 'campaign'; // or 'endless'
    this.chartIndex = 0;
    this.endlessCount = 0;
    this.totalScore = 0;
    this.screen = 'menu';   // menu | play | complete | gameover
    this.paused = false;
    this.help = false;
    this.muted = false;
    this.message = '';
    this.messageT = 0;
    this.particles = [];
    this.floaters = [];
    this.loadChart(0, 1234567);
  }

  loadChart(index, seed) {
    this.chartIndex = index;
    const spec = this.mode === 'endless' ? endlessSpec(index) : CHARTS[index];
    this.chart = buildChart(spec, seed);
    this.spec = spec;
    this.resetRun();
  }

  startCampaign(index = 0, seed = (Math.random() * 1e9) | 0) {
    this.mode = 'campaign';
    this.totalScore = 0;
    this.loadChart(index, seed);
    this.screen = 'play';
    this.say(`${spec0(this)} — light the way to the golden door.`);
  }

  startEndless(seed = (Math.random() * 1e9) | 0) {
    this.mode = 'endless';
    this.endlessCount = 0;
    this.totalScore = 0;
    this.endlessSeed = seed;
    this.loadChart(0, seed);
    this.screen = 'play';
    this.say('Endless Atlas — chart after chart until the lantern dies.');
  }

  nextChart() {
    if (this.mode === 'endless') {
      this.endlessCount++;
      this.loadChart(this.endlessCount, this.endlessSeed + this.endlessCount * 7919);
    } else {
      this.loadChart(Math.min(CHARTS.length - 1, this.chartIndex + 1),
        (Math.random() * 1e9) | 0);
    }
    this.screen = 'play';
  }

  resetRun() {
    const { chart } = this;
    this.px = chart.start.x + 0.5;
    this.py = chart.start.y + 0.5;
    this.faceX = 0; this.faceY = -1;
    this.hearts = PLAYER.hearts;
    this.keys = 0;
    this.shardsGot = 0;
    this.steps = 0;
    this.time = 0;
    this.stamina = PLAYER.staminaMax;
    this.invulnerable = 0;
    this.snared = 0;
    this.oilBoost = 0;
    this.flareCd = 0;
    this.score = 0;
    this.pathTarget = null;   // click-to-path cell queue
    this.hoverCell = null;
    this.won = false;
    this.rating = '';
    this.lastCell = { x: chart.start.x, y: chart.start.y };
    this.inked = new Uint8Array(chart.maze.cols * chart.maze.rows);
    this.inkedCount = 0;
    this.inkAround(chart.start.x, chart.start.y, 2);
    this.rng = makeRng(chart.seed ^ 0x9e3779b9);
    this.checkpoint = { x: chart.start.x, y: chart.start.y };
  }

  say(text) {
    this.message = text;
    this.messageT = 4.5;
  }

  cellX() { return Math.floor(this.px); }
  cellY() { return Math.floor(this.py); }

  mappedPercent() {
    return Math.floor((this.inkedCount / this.inked.length) * 100);
  }

  lanternRadius() {
    return 2.6 + (this.oilBoost > 0 ? 1.5 : 0);
  }

  // The twist: lantern light inks corridors onto the atlas permanently.
  inkAround(cx, cy, radius) {
    const { cols, rows } = this.chart.maze;
    let fresh = 0;
    for (let y = Math.max(0, cy - radius); y <= Math.min(rows - 1, cy + radius); y++) {
      for (let x = Math.max(0, cx - radius); x <= Math.min(cols - 1, cx + radius); x++) {
        if (Math.abs(x - cx) + Math.abs(y - cy) > radius) continue;
        const i = y * cols + x;
        if (!this.inked[i]) { this.inked[i] = 1; this.inkedCount++; fresh++; }
      }
    }
    return fresh;
  }

  lockedGateKeys() {
    const blocked = new Set();
    for (const g of this.chart.gates) if (!g.open) blocked.add(g.key);
    return blocked;
  }

  // Can the walker cross from cell (x,y) in direction d right now?
  passable(x, y, d, forGuardian = false) {
    const { maze } = this.chart;
    if (hasWall(maze, x, y, d)) return false;
    const key = gateKey(x, y, d);
    for (const g of this.chart.gates) {
      if (g.key === key && !g.open) {
        // The cartographer may open it with a brass key; guardians may not.
        return !forGuardian && this.keys > 0;
      }
    }
    return true;
  }

  gateAt(x, y, d) {
    const key = gateKey(x, y, d);
    return this.chart.gates.find((g) => g.key === key) || null;
  }

  // Click-to-path: queue a BFS route (through gates we hold keys for).
  setPathTarget(tx, ty) {
    const blocked = new Set();
    let keysLeft = this.keys;
    for (const g of this.chart.gates) {
      if (g.open) continue;
      if (keysLeft > 0) keysLeft--;
      else blocked.add(g.key);
    }
    const path = findPath(this.chart.maze, this.cellX(), this.cellY(), tx, ty, blocked);
    if (!path || path.length < 2) { this.pathTarget = null; return false; }
    this.pathTarget = path.slice(1);
    return true;
  }

  previewPath(tx, ty) {
    return findPath(this.chart.maze, this.cellX(), this.cellY(), tx, ty, this.lockedGateKeys());
  }

  /**
   * Advance the run. input: {dx, dy, sprint} with dx/dy in -1..1.
   * Returns a bitmask of EVENTs for sound and effects.
   */
  step(dt, input = {}) {
    if (this.screen !== 'play' || this.paused || this.help) return 0;
    let events = 0;
    this.time += dt;
    if (this.messageT > 0) this.messageT -= dt;
    if (this.invulnerable > 0) this.invulnerable -= dt;
    if (this.snared > 0) this.snared -= dt;
    if (this.oilBoost > 0) this.oilBoost -= dt;
    if (this.flareCd > 0) this.flareCd -= dt;
    if (input.flare) events |= this.flare();

    let dx = input.dx || 0;
    let dy = input.dy || 0;
    if (dx || dy) this.pathTarget = null; // keyboard overrides click-to-path

    if (!dx && !dy && this.pathTarget && this.pathTarget.length) {
      const [tx, ty] = this.pathTarget[0];
      const gx = tx + 0.5 - this.px;
      const gy = ty + 0.5 - this.py;
      if (Math.abs(gx) < 0.06 && Math.abs(gy) < 0.06) this.pathTarget.shift();
      else if (Math.abs(gx) > Math.abs(gy)) dx = Math.sign(gx);
      else dy = Math.sign(gy);
      if (!this.pathTarget.length) this.pathTarget = null;
    }

    const sprinting = input.sprint && (dx || dy) && this.stamina > 1;
    if (sprinting) this.stamina = Math.max(0, this.stamina - PLAYER.staminaDrain * dt);
    else this.stamina = Math.min(PLAYER.staminaMax, this.stamina + PLAYER.staminaRegen * dt);

    if (dx || dy) {
      const len = Math.hypot(dx, dy) || 1;
      dx /= len; dy /= len;
      this.faceX = dx; this.faceY = dy;
      let speed = sprinting ? PLAYER.sprintSpeed : PLAYER.speed;
      if (this.snared > 0) speed *= PLAYER.snareSlow;
      events |= this.move(dx * speed * dt, 0);
      events |= this.move(0, dy * speed * dt);
    }

    const cx = this.cellX(), cy = this.cellY();
    if (cx !== this.lastCell.x || cy !== this.lastCell.y) {
      this.steps++;
      this.lastCell = { x: cx, y: cy };
      events |= EVENT.step;
      if (this.inkAround(cx, cy, this.oilBoost > 0 ? 3 : 2) > 0) events |= EVENT.ink;
      events |= this.enterCell(cx, cy);
    }

    events |= this.stepGuardians(dt);
    this.stepParticles(dt);

    if (cx === this.chart.exit.x && cy === this.chart.exit.y && !this.won) {
      events |= this.winChart();
    }
    return events;
  }

  // Axis-separated circle movement; crossing a locked gate spends a key.
  move(mx, my) {
    let events = 0;
    const r = PLAYER.radius;
    const { cols, rows } = this.chart.maze;
    let nx = this.px + mx;
    let ny = this.py + my;
    const cx = this.cellX(), cy = this.cellY();

    if (mx > 0 && Math.floor(nx + r) > cx) {
      if (!this.passable(cx, cy, 1)) { nx = cx + 1 - r - 0.001; events |= this.bumpGate(cx, cy, 1); }
      else events |= this.crossGate(cx, cy, 1);
    } else if (mx < 0 && Math.floor(nx - r) < cx) {
      if (!this.passable(cx, cy, 3)) { nx = cx + r + 0.001; events |= this.bumpGate(cx, cy, 3); }
      else events |= this.crossGate(cx, cy, 3);
    }
    if (my > 0 && Math.floor(ny + r) > cy) {
      if (!this.passable(cx, cy, 2)) { ny = cy + 1 - r - 0.001; events |= this.bumpGate(cx, cy, 2); }
      else events |= this.crossGate(cx, cy, 2);
    } else if (my < 0 && Math.floor(ny - r) < cy) {
      if (!this.passable(cx, cy, 0)) { ny = cy + r + 0.001; events |= this.bumpGate(cx, cy, 0); }
      else events |= this.crossGate(cx, cy, 0);
    }
    // Stay inside the chart and slide along corridor walls.
    this.px = Math.min(cols - r - 0.001, Math.max(r + 0.001, nx));
    this.py = Math.min(rows - r - 0.001, Math.max(r + 0.001, ny));
    // Perpendicular clamp: a corridor is one cell wide.
    if (mx !== 0) this.py = Math.min(cy + 1 - r - 0.001, Math.max(cy + r + 0.001, this.py));
    if (my !== 0) this.px = Math.min(cx + 1 - r - 0.001, Math.max(cx + r + 0.001, this.px));
    return events;
  }

  bumpGate(x, y, d) {
    const gate = this.gateAt(x, y, d);
    if (gate && !gate.open && this.keys === 0) {
      if (this.messageT <= 0) this.say('Locked. A brass key hides somewhere in the ink.');
      return EVENT.locked;
    }
    return 0;
  }

  crossGate(x, y, d) {
    const gate = this.gateAt(x, y, d);
    if (gate && !gate.open && this.keys > 0) {
      gate.open = true;
      this.keys--;
      this.score += SCORE.gate;
      this.checkpoint = { x: x + DIR[d].dx, y: y + DIR[d].dy };
      this.say('The brass key turns. Gate open — checkpoint inked.');
      this.burst(x + 0.5 + DIR[d].dx * 0.5, y + 0.5 + DIR[d].dy * 0.5, '#ffd166', 16);
      this.floaters.push({ x: this.px, y: this.py - 0.6, text: `+${SCORE.gate}`, t: 0, color: '#ffd166' });
      return EVENT.gate;
    }
    return 0;
  }

  enterCell(cx, cy) {
    let events = 0;
    const { chart } = this;
    for (const shard of chart.shards) {
      if (!shard.taken && shard.x === cx && shard.y === cy) {
        shard.taken = true;
        this.shardsGot++;
        this.score += SCORE.shard;
        this.burst(cx + 0.5, cy + 0.5, '#ffe066', 14);
        this.floaters.push({ x: cx + 0.5, y: cy, text: `+${SCORE.shard}`, t: 0, color: '#ffe066' });
        events |= EVENT.shard;
      }
    }
    for (const oil of chart.oils) {
      if (!oil.taken && oil.x === cx && oil.y === cy) {
        oil.taken = true;
        this.oilBoost = 14;
        this.score += SCORE.oil;
        this.inkAround(cx, cy, 3);
        this.say('Lantern oil — your light (and ink) reaches farther.');
        this.burst(cx + 0.5, cy + 0.5, '#ffb703', 12);
        events |= EVENT.oil;
      }
    }
    for (const gate of chart.gates) {
      if (!gate.open && !gate.keyTaken && gate.keyCell.x === cx && gate.keyCell.y === cy) {
        gate.keyTaken = true;
        this.keys++;
        this.score += SCORE.key;
        this.say('Brass key found. The locked gate will open for you.');
        this.burst(cx + 0.5, cy + 0.5, '#ffd166', 16);
        this.floaters.push({ x: cx + 0.5, y: cy, text: 'KEY', t: 0, color: '#ffd166' });
        events |= EVENT.key;
      }
    }
    for (const snare of chart.snares) {
      if (!snare.sprung && snare.x === cx && snare.y === cy) {
        snare.sprung = true;
        this.snared = PLAYER.snareSeconds;
        this.say('Thorn snare! Your boots drag for a moment.');
        this.burst(cx + 0.5, cy + 0.5, '#e5534b', 10);
        events |= EVENT.snare;
      }
    }
    return events;
  }

  stepGuardians(dt) {
    let events = 0;
    const { maze } = this.chart;
    const distToPlayer = bfsDistances(maze, this.cellX(), this.cellY(), this.lockedGateKeys());
    for (const g of this.chart.guardians) {
      if (g.stun > 0) { g.stun -= dt; g.hunting = false; continue; }
      const gx = Math.floor(g.x), gy = Math.floor(g.y);
      const dHere = distToPlayer[gy * maze.cols + gx];
      g.hunting = dHere >= 0 && dHere <= GUARDIAN.sightCells;
      if (g.wait > 0) { g.wait -= dt; continue; }

      // At a cell centre, choose the next corridor: downhill toward the
      // cartographer when hunting, a random open turn when patrolling.
      if (Math.abs(g.x - (g.tx + 0.5)) < 0.05 && Math.abs(g.y - (g.ty + 0.5)) < 0.05) {
        g.cx = g.tx; g.cy = g.ty;
        const options = [];
        for (let d = 0; d < 4; d++) {
          if (!this.passable(g.cx, g.cy, d, true)) continue;
          const nx = g.cx + DIR[d].dx, ny = g.cy + DIR[d].dy;
          options.push({ nx, ny, dist: distToPlayer[ny * maze.cols + nx] });
        }
        if (!options.length) { g.wait = 0.4; continue; }
        let next;
        if (g.hunting) {
          options.sort((a, b) => (a.dist < 0 ? 999 : a.dist) - (b.dist < 0 ? 999 : b.dist));
          next = options[0];
        } else {
          next = options[randInt(this.rng, options.length)];
        }
        g.tx = next.nx; g.ty = next.ny;
      }
      const speed = g.hunting ? GUARDIAN.chaseSpeed : GUARDIAN.speed;
      const vx = g.tx + 0.5 - g.x;
      const vy = g.ty + 0.5 - g.y;
      const len = Math.hypot(vx, vy);
      if (len > 0.001) {
        const move = Math.min(len, speed * dt);
        g.x += (vx / len) * move;
        g.y += (vy / len) * move;
      }
      const touch = Math.hypot(g.x - this.px, g.y - this.py);
      if (touch < GUARDIAN.touchCells && this.invulnerable <= 0) {
        events |= this.hurt(g);
      }
    }
    return events;
  }

  // Lantern flare: a burst of light that stuns every keeper within a few
  // corridors — the tool that turns a head-on keeper into an open route.
  flare() {
    if (this.flareCd > 0 || this.screen !== 'play') return 0;
    this.flareCd = FLARE.cooldown;
    const dist = bfsDistances(this.chart.maze, this.cellX(), this.cellY(), this.lockedGateKeys());
    let stunned = 0;
    for (const g of this.chart.guardians) {
      const d = dist[Math.floor(g.y) * this.chart.maze.cols + Math.floor(g.x)];
      if (d >= 0 && d <= FLARE.radiusCells) { g.stun = FLARE.stunSeconds; stunned++; }
    }
    this.burst(this.px, this.py, '#fff3d6', 30);
    if (stunned) this.say(`Lantern flare! ${stunned} keeper${stunned === 1 ? '' : 's'} stunned — run!`);
    return EVENT.flare;
  }

  hurt(guardian) {
    // The keeper that caught you returns to its post: no spawn-camping.
    if (guardian) { guardian.x = guardian.spawnX + 0.5; guardian.y = guardian.spawnY + 0.5; guardian.tx = guardian.spawnX; guardian.ty = guardian.spawnY; guardian.cx = guardian.spawnX; guardian.cy = guardian.spawnY; guardian.wait = 1.2; }
    this.hearts--;
    this.invulnerable = PLAYER.hurtInvulnerable;
    this.pathTarget = null;
    this.burst(this.px, this.py, '#e5534b', 18);
    if (this.hearts <= 0) {
      this.screen = 'gameover';
      this.say('The lantern gutters out.');
      return EVENT.hurt | EVENT.lose;
    }
    this.px = this.checkpoint.x + 0.5;
    this.py = this.checkpoint.y + 0.5;
    this.lastCell = { ...this.checkpoint };
    this.say(`Caught! Back to your last checkpoint — ${this.hearts} heart${this.hearts === 1 ? '' : 's'} left.`);
    return EVENT.hurt;
  }

  winChart() {
    this.won = true;
    const { chart } = this;
    const mapped = this.mappedPercent();
    const timeBonus = Math.max(0, Math.round((chart.parTime - this.time) * 8));
    const stepBonus = Math.max(0, (chart.parSteps - this.steps) * 4);
    this.breakdown = {
      shards: this.shardsGot * SCORE.shard,
      mapped: mapped * SCORE.mappedPercent,
      hearts: this.hearts * SCORE.heartKept,
      timeBonus, stepBonus,
      par: this.time <= chart.parTime && this.steps <= chart.parSteps ? SCORE.parBonus : 0,
    };
    this.score += this.breakdown.mapped + this.breakdown.hearts
      + timeBonus + stepBonus + this.breakdown.par;
    this.totalScore += this.score;
    const ratio = (this.time / chart.parTime + this.steps / chart.parSteps) / 2;
    this.rating = ratio <= 0.72 && this.hearts === PLAYER.hearts ? 'S'
      : ratio <= 0.9 ? 'A' : ratio <= 1.15 ? 'B' : 'C';
    this.screen = 'complete';
    this.burst(chart.exit.x + 0.5, chart.exit.y + 0.5, '#ffd166', 42);
    return EVENT.win;
  }

  burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const sp = 0.8 + this.rng() * 2.4;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.6,
        t: 0, life: 0.55 + this.rng() * 0.6, color, size: 0.05 + this.rng() * 0.07,
      });
    }
  }

  stepParticles(dt) {
    for (const p of this.particles) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 2.2 * dt;
    }
    this.particles = this.particles.filter((p) => p.t < p.life);
    for (const f of this.floaters) { f.t += dt; f.y -= dt * 0.55; }
    this.floaters = this.floaters.filter((f) => f.t < 1.15);
  }

  formatTime() {
    const t = Math.floor(this.time);
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  }
}

function spec0(run) {
  return run.spec.name;
}
