// Canvas renderer: the maze under lantern light, the atlas panel that fills
// with ink as you explore, HUD (timer, steps, hearts, keys, shards, mapped %),
// menu / complete / game-over / help overlays. Everything is drawn code — no
// images — and every brief element reads in one frame, shrunk or full size.

import { ALGO_NAMES, CHARTS, FIELD, FONT, FONT_UI, REALMS } from './config.js';

export const MAZE_RECT = { x: 24, y: 78, w: 836, h: 592 };
export const PANEL_RECT = { x: 884, y: 78, w: 372, h: 592 };

export function mazeLayout(run) {
  const { cols, rows } = run.chart.maze;
  const cell = Math.min(MAZE_RECT.w / cols, MAZE_RECT.h / rows);
  return {
    cell,
    ox: MAZE_RECT.x + (MAZE_RECT.w - cell * cols) / 2,
    oy: MAZE_RECT.y + (MAZE_RECT.h - cell * rows) / 2,
    cols, rows,
  };
}

export function cellAtPoint(run, x, y) {
  const L = mazeLayout(run);
  const cx = Math.floor((x - L.ox) / L.cell);
  const cy = Math.floor((y - L.oy) / L.cell);
  if (cx < 0 || cy < 0 || cx >= L.cols || cy >= L.rows) return null;
  return { x: cx, y: cy };
}

// Menu button geometry, shared by the renderer and the click handler.
export function menuButtons() {
  const buttons = [];
  for (let i = 0; i < CHARTS.length; i++) {
    const col = i % 4, row = Math.floor(i / 4);
    buttons.push({ id: `chart-${i}`, x: 84 + col * 190, y: 356 + row * 74, w: 176, h: 62, chart: i });
  }
  buttons.push({ id: 'endless', x: 84, y: 592, w: 368, h: 54 });
  buttons.push({ id: 'continue', x: 468, y: 592, w: 368, h: 54 });
  buttons.push({ id: 'help', x: 852, y: 592, w: 344, h: 54 });
  return buttons;
}

export function overlayButtons(screen) {
  if (screen === 'complete') {
    return [
      { id: 'next', x: 440, y: 560, w: 190, h: 52 },
      { id: 'menu', x: 650, y: 560, w: 190, h: 52 },
    ];
  }
  if (screen === 'gameover') {
    return [
      { id: 'retry', x: 440, y: 500, w: 190, h: 52 },
      { id: 'menu', x: 650, y: 500, w: 190, h: 52 },
    ];
  }
  return [];
}

function hash2(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 974634211) | 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(ctx) {
    this.ctx = ctx;
    this.t = 0;
  }

  draw(run, ui, dt) {
    this.t += dt;
    const ctx = this.ctx;
    const realm = REALMS[run.spec.realm];
    ctx.fillStyle = realm.sky;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    this.drawBackdrop(realm, run.chart.seed);
    this.drawTopBar(run, realm, ui);
    this.drawMaze(run, realm, ui);
    this.drawPanel(run, realm, ui);
    if (run.screen === 'menu') this.drawMenu(run, realm, ui);
    if (run.screen === 'complete') this.drawComplete(run, realm, ui);
    if (run.screen === 'gameover') this.drawGameOver(run, realm, ui);
    if (run.paused && run.screen === 'play') this.drawCenterCard('Paused', 'P or Esc to resume · R restart chart · M mute');
    if (run.help) this.drawHelp(realm);
  }

  drawBackdrop(realm, seed) {
    const ctx = this.ctx;
    for (let i = 0; i < 90; i++) {
      const x = hash2(i, 7, seed) * FIELD.width;
      const y = hash2(i, 13, seed) * FIELD.height;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(this.t * 0.7 + i));
      ctx.globalAlpha = 0.16 * tw;
      ctx.fillStyle = realm.ink;
      const s = realm.deco === 'star' ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawTopBar(run, realm, ui) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, FIELD.width, 64);
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold 30px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('🏮 LANTERN ATLAS', 24, 33);
    ctx.fillStyle = realm.ink;
    ctx.font = `bold 21px ${FONT}`;
    const chartLabel = run.mode === 'endless'
      ? `Endless Atlas · Chart ${run.endlessCount + 1}`
      : `Chart ${run.chartIndex + 1} of ${CHARTS.length} · ${run.spec.name}`;
    ctx.fillText(chartLabel, 408, 33);
    ctx.font = `16px ${FONT_UI}`;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(`${realm.name} · ${ALGO_NAMES[run.spec.algo]} · ${run.chart.maze.cols}×${run.chart.maze.rows}`, 408, 54);
    // Timer + steps, big enough to read at contact-sheet size.
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 30px ${FONT_UI}`;
    ctx.fillText(`⏱ ${run.formatTime()}`, 1052, 33);
    ctx.fillText(`👣 ${run.steps}`, 1256, 33);
    ctx.font = `13px ${FONT_UI}`;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(`par ${Math.floor(run.chart.parTime / 60)}:${String(run.chart.parTime % 60).padStart(2, '0')}`, 1052, 54);
    ctx.fillText(`par ${run.chart.parSteps} steps`, 1256, 54);
    ctx.textAlign = 'left';
    if (ui.muted) {
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = `15px ${FONT_UI}`;
      ctx.fillText('🔇 M', 330, 54);
    }
  }

  drawMaze(run, realm, ui) {
    const ctx = this.ctx;
    const { maze, exit, start } = run.chart;
    const L = mazeLayout(run);
    const cell = L.cell;
    const px = (x) => L.ox + x * cell;
    const py = (y) => L.oy + y * cell;

    // Chart paper.
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    roundRect(ctx, MAZE_RECT.x - 6, MAZE_RECT.y - 6, MAZE_RECT.w + 12, MAZE_RECT.h + 12, 14);
    ctx.fill();
    ctx.strokeStyle = realm.wallTop;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Floors: inked cells glow with the realm colour, uninked stay dim but
    // visible — the maze must read even where the lantern has not been.
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        const inked = run.inked[y * maze.cols + x];
        const near = Math.hypot(x + 0.5 - run.px, y + 0.5 - run.py) < run.lanternRadius();
        ctx.fillStyle = near ? realm.floorLit : inked ? realm.floor : 'rgba(255,255,255,0.075)';
        ctx.fillRect(px(x), py(y), cell, cell);
        if (inked && hash2(x, y, run.chart.seed) > 0.72) {
          ctx.fillStyle = 'rgba(255,255,255,0.10)';
          ctx.beginPath();
          ctx.arc(px(x) + cell * (0.25 + hash2(x, y, 3) * 0.5), py(y) + cell * 0.7, Math.max(1.4, cell * 0.045), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Hover route preview + active click-to-path.
    if (ui.hoverPath && ui.hoverPath.length > 1 && run.screen === 'play') {
      ctx.fillStyle = 'rgba(255,209,102,0.55)';
      for (const [x, y] of ui.hoverPath.slice(1)) {
        ctx.beginPath();
        ctx.arc(px(x + 0.5), py(y + 0.5), Math.max(2.4, cell * 0.09), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (run.pathTarget) {
      ctx.fillStyle = '#ffd166';
      for (const [x, y] of run.pathTarget) {
        ctx.beginPath();
        ctx.arc(px(x + 0.5), py(y + 0.5), Math.max(2.8, cell * 0.11), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Fog dims uninked ground only; walls, pickups and keepers draw above it
    // so the whole maze stays readable while inked ground clearly glows.
    ctx.fillStyle = realm.fog;
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        if (!run.inked[y * maze.cols + x]) ctx.fillRect(px(x), py(y), cell, cell);
      }
    }

    this.drawPickups(run, realm, L);
    this.drawExit(run, realm, L);
    // Start marker.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `bold ${Math.max(11, cell * 0.42)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.fillText('⚑', px(start.x + 0.5), py(start.y + 0.52));
    ctx.textAlign = 'left';

    // Walls: thick rounded strokes, bright top edge, instantly readable.
    ctx.lineCap = 'round';
    const wallW = Math.max(4, cell * 0.20);
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass === 0 ? realm.wall : realm.wallTop;
      ctx.lineWidth = pass === 0 ? wallW : wallW * 0.42;
      const off = pass === 0 ? 0 : -wallW * 0.18;
      ctx.beginPath();
      for (let y = 0; y < maze.rows; y++) {
        for (let x = 0; x <= maze.cols; x++) {
          if (!maze.vWall[y][x]) continue;
          ctx.moveTo(px(x), py(y) + off);
          ctx.lineTo(px(x), py(y + 1) + off);
        }
      }
      for (let y = 0; y <= maze.rows; y++) {
        for (let x = 0; x < maze.cols; x++) {
          if (!maze.hWall[y][x]) continue;
          ctx.moveTo(px(x), py(y) + off);
          ctx.lineTo(px(x + 1), py(y) + off);
        }
      }
      ctx.stroke();
    }

    this.drawGates(run, realm, L);
    for (const g of run.chart.guardians) this.drawGuardian(g, realm, L);
    this.drawPlayer(run, realm, L);

    // Lantern glow over everything nearby.
    const glow = ctx.createRadialGradient(px(run.px), py(run.py), cell * 0.2, px(run.px), py(run.py), cell * run.lanternRadius());
    glow.addColorStop(0, 'rgba(255,190,80,0.34)');
    glow.addColorStop(0.55, 'rgba(255,170,60,0.13)');
    glow.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px(run.px) - cell * 4.4, py(run.py) - cell * 4.4, cell * 8.8, cell * 8.8);

    // Re-draw exit beacon above fog: the way out is always findable.
    this.drawExitBeacon(run, L);

    // Particles and score floaters.
    for (const p of run.particles) {
      ctx.globalAlpha = 1 - p.t / p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(px(p.x), py(p.y), Math.max(1.6, p.size * cell), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = `bold ${Math.max(15, cell * 0.5)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    for (const f of run.floaters) {
      ctx.globalAlpha = 1 - f.t / 1.15;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, px(f.x), py(f.y));
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';

    // Message toast.
    if (run.messageT > 0 && run.screen === 'play') {
      ctx.font = `bold 19px ${FONT_UI}`;
      const w = ctx.measureText(run.message).width + 36;
      const x = MAZE_RECT.x + (MAZE_RECT.w - w) / 2;
      const y = MAZE_RECT.y + MAZE_RECT.h - 46;
      ctx.fillStyle = 'rgba(10,10,16,0.82)';
      roundRect(ctx, x, y, w, 36, 18);
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#fff3d6';
      ctx.textAlign = 'center';
      ctx.fillText(run.message, MAZE_RECT.x + MAZE_RECT.w / 2, y + 19);
      ctx.textAlign = 'left';
    }
  }

  drawPickups(run, realm, L) {
    const ctx = this.ctx;
    const cell = L.cell;
    const px = (x) => L.ox + x * cell;
    const py = (y) => L.oy + y * cell;
    // Thorn snares.
    for (const s of run.chart.snares) {
      if (s.sprung) continue;
      ctx.strokeStyle = '#e5534b';
      ctx.lineWidth = Math.max(2, cell * 0.07);
      const cx = px(s.x + 0.5), cy = py(s.y + 0.5), r = cell * 0.30;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.4;
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(a) * r, cy - Math.sin(a) * r);
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        ctx.stroke();
      }
    }
    // Star shards.
    for (const s of run.chart.shards) {
      if (s.taken) continue;
      const bob = Math.sin(this.t * 3 + s.x * 1.7 + s.y) * cell * 0.05;
      this.star(px(s.x + 0.5), py(s.y + 0.5) + bob, cell * 0.30, '#ffe066');
    }
    // Lantern oil flasks.
    for (const o of run.chart.oils) {
      if (o.taken) continue;
      const cx = px(o.x + 0.5), cy = py(o.y + 0.5);
      ctx.fillStyle = '#ffb703';
      roundRect(ctx, cx - cell * 0.16, cy - cell * 0.10, cell * 0.32, cell * 0.38, cell * 0.10);
      ctx.fill();
      ctx.fillStyle = '#7a4a00';
      ctx.fillRect(cx - cell * 0.07, cy - cell * 0.26, cell * 0.14, cell * 0.16);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(cx - cell * 0.06, cy + cell * 0.04, cell * 0.055, 0, Math.PI * 2);
      ctx.fill();
    }
    // Brass keys for locked gates.
    for (const g of run.chart.gates) {
      if (g.open || g.keyTaken) continue;
      const bob = Math.sin(this.t * 2.6 + g.id * 2) * cell * 0.05;
      const kx = px(g.keyCell.x + 0.5), ky = py(g.keyCell.y + 0.5) + bob;
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = Math.max(2.6, cell * 0.09);
      ctx.beginPath();
      ctx.arc(kx - cell * 0.16, ky - cell * 0.10, cell * 0.16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(kx - cell * 0.05, ky + cell * 0.01);
      ctx.lineTo(kx + cell * 0.30, ky + cell * 0.30);
      ctx.moveTo(kx + cell * 0.16, ky + cell * 0.16);
      ctx.lineTo(kx + cell * 0.16, ky + cell * 0.32);
      ctx.moveTo(kx + cell * 0.30, ky + cell * 0.30);
      ctx.lineTo(kx + cell * 0.30, ky + cell * 0.14);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,209,102,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px(g.keyCell.x + 0.5), py(g.keyCell.y + 0.5), cell * 0.40 + Math.sin(this.t * 3) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.textAlign = 'left';
  }

  star(cx, cy, r, color) {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.45;
      const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
      const x = cx + Math.cos(a) * rad;
      const y = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(122,74,0,0.8)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  drawExit(run, realm, L) {
    const ctx = this.ctx;
    const cell = L.cell;
    const { exit } = run.chart;
    const x = L.ox + exit.x * cell;
    const y = L.oy + exit.y * cell;
    ctx.fillStyle = 'rgba(255,209,102,0.30)';
    ctx.fillRect(x, y, cell, cell);
    // Golden door.
    const dw = cell * 0.62, dh = cell * 0.84;
    const dx = x + (cell - dw) / 2, dy = y + cell - dh - cell * 0.04;
    ctx.fillStyle = '#b97e10';
    roundRect(ctx, dx, dy, dw, dh, dw * 0.45);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    roundRect(ctx, dx + 3, dy + 3, dw - 6, dh - 6, dw * 0.4);
    ctx.fill();
    ctx.fillStyle = '#7a4a00';
    ctx.beginPath();
    ctx.arc(dx + dw * 0.72, dy + dh * 0.55, Math.max(2.4, cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }

  drawExitBeacon(run, L) {
    const ctx = this.ctx;
    const cell = L.cell;
    const { exit } = run.chart;
    const cx = L.ox + (exit.x + 0.5) * cell;
    const cy = L.oy + (exit.y + 0.5) * cell;
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 3.2);
    const beam = ctx.createLinearGradient(cx, cy - cell * 2.6, cx, cy);
    beam.addColorStop(0, 'rgba(255,209,102,0)');
    beam.addColorStop(1, `rgba(255,209,102,${0.30 + pulse * 0.22})`);
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.16, cy - cell * 2.6);
    ctx.lineTo(cx + cell * 0.16, cy - cell * 2.6);
    ctx.lineTo(cx + cell * 0.46, cy);
    ctx.lineTo(cx - cell * 0.46, cy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = `rgba(255,209,102,${0.65 + pulse * 0.35})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, cell * (0.46 + pulse * 0.08), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold ${Math.max(13, cell * 0.40)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', cx, Math.max(L.oy + 14, cy - cell * 0.62));
    ctx.textAlign = 'left';
  }

  drawGates(run, realm, L) {
    const ctx = this.ctx;
    const cell = L.cell;
    for (const g of run.chart.gates) {
      if (g.open) continue;
      const vertical = g.dir === 1 || g.dir === 3;
      const ex = g.x + (g.dir === 1 ? 1 : g.dir === 3 ? 0 : 0.5);
      const ey = g.y + (g.dir === 2 ? 1 : g.dir === 0 ? 0 : 0.5);
      const cx = L.ox + ex * cell;
      const cy = L.oy + ey * cell;
      const w = vertical ? cell * 0.30 : cell * 0.94;
      const h = vertical ? cell * 0.94 : cell * 0.30;
      ctx.fillStyle = '#8a5a12';
      roundRect(ctx, cx - w / 2, cy - h / 2, w, h, 5);
      ctx.fill();
      ctx.fillStyle = '#c98a2b';
      roundRect(ctx, cx - w / 2 + 3, cy - h / 2 + 3, w - 6, h - 6, 4);
      ctx.fill();
      // Bars + padlock.
      ctx.strokeStyle = 'rgba(60,36,0,0.85)';
      ctx.lineWidth = Math.max(2, cell * 0.06);
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        if (vertical) { ctx.moveTo(cx + i * w * 0.28, cy - h / 2 + 4); ctx.lineTo(cx + i * w * 0.28, cy + h / 2 - 4); }
        else { ctx.moveTo(cx - w / 2 + 4, cy + i * h * 0.28); ctx.lineTo(cx + w / 2 - 4, cy + i * h * 0.28); }
        ctx.stroke();
      }
      ctx.font = `${Math.max(14, cell * 0.52)}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.fillText('🔒', cx, cy + cell * 0.06);
      ctx.textAlign = 'left';
    }
  }

  drawGuardian(g, realm, L) {
    const ctx = this.ctx;
    const cell = L.cell;
    const cx = L.ox + g.x * cell;
    const cy = L.oy + g.y * cell + Math.sin(this.t * 4 + g.phase) * cell * 0.04;
    const r = cell * 0.36;
    // Hooded keeper: dark cloak, pale mask, eyes that flare red when hunting.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.95, r * 0.8, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = g.hunting ? '#5b1220' : '#232336';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.15);
    ctx.quadraticCurveTo(cx + r * 1.05, cy - r * 0.2, cx + r * 0.82, cy + r * 1.0);
    ctx.lineTo(cx - r * 0.82, cy + r * 1.0);
    ctx.quadraticCurveTo(cx - r * 1.05, cy - r * 0.2, cx, cy - r * 1.15);
    ctx.fill();
    ctx.strokeStyle = realm.wallTop;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#e8e4d8';
    ctx.beginPath();
    ctx.ellipse(cx, cy - r * 0.42, r * 0.46, r * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = g.hunting ? '#ff2e4d' : '#1c1c2c';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + s * r * 0.20, cy - r * 0.48, r * 0.11, 0, Math.PI * 2);
      ctx.fill();
    }
    if (g.stun > 0) {
      ctx.fillStyle = '#ffd166';
      ctx.font = `bold ${Math.max(14, cell * 0.5)}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.fillText('✦ ✦', cx, cy - r * 1.45);
      ctx.textAlign = 'left';
    }
    if (g.hunting) {
      ctx.fillStyle = '#ff2e4d';
      ctx.font = `bold ${Math.max(15, cell * 0.55)}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.fillText('!', cx, cy - r * 1.45);
      ctx.textAlign = 'left';
    }
  }

  drawPlayer(run, realm, L) {
    const ctx = this.ctx;
    const cell = L.cell;
    const cx = L.ox + run.px * cell;
    const cy = L.oy + run.py * cell;
    const r = cell * 0.34;
    if (run.invulnerable > 0 && Math.floor(this.t * 10) % 2 === 0) ctx.globalAlpha = 0.45;
    // Shadow + teal cloak + brass-trimmed hat: the cartographer.
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.95, r * 0.85, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.55);
    ctx.quadraticCurveTo(cx + r * 1.0, cy + r * 0.25, cx + r * 0.78, cy + r * 1.05);
    ctx.lineTo(cx - r * 0.78, cy + r * 1.05);
    ctx.quadraticCurveTo(cx - r * 1.0, cy + r * 0.25, cx, cy - r * 0.55);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // Face.
    ctx.fillStyle = '#f2c79b';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.52, r * 0.52, 0, Math.PI * 2);
    ctx.fill();
    // Hat.
    ctx.fillStyle = '#134e4a';
    ctx.beginPath();
    ctx.ellipse(cx, cy - r * 0.86, r * 0.85, r * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - r * 0.48, cy - r * 1.42, r * 0.96, r * 0.58);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(cx - r * 0.48, cy - r * 0.98, r * 0.96, r * 0.14);
    // Eyes toward facing.
    ctx.fillStyle = '#1c1c2c';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + s * r * 0.20 + run.faceX * r * 0.14, cy - r * 0.50 + run.faceY * r * 0.10, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
    // The lantern, held toward facing, flame flickering.
    const lx = cx + run.faceX * r * 1.15;
    const ly = cy + run.faceY * r * 0.7 + r * 0.35;
    ctx.strokeStyle = '#7a4a00';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx + run.faceX * r * 0.5, cy + r * 0.3);
    ctx.lineTo(lx, ly - r * 0.42);
    ctx.stroke();
    ctx.fillStyle = '#3a2a10';
    roundRect(ctx, lx - r * 0.30, ly - r * 0.42, r * 0.60, r * 0.78, r * 0.14);
    ctx.fill();
    const flame = 0.8 + 0.25 * Math.sin(this.t * 11);
    ctx.fillStyle = '#ffcf5c';
    ctx.beginPath();
    ctx.ellipse(lx, ly, r * 0.17 * flame, r * 0.27 * flame, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.ellipse(lx, ly + r * 0.05, r * 0.08, r * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (run.snared > 0) {
      ctx.strokeStyle = '#e5534b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.9, r * 0.7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawPanel(run, realm, ui) {
    const ctx = this.ctx;
    const P = PANEL_RECT;
    ctx.fillStyle = 'rgba(8,10,18,0.78)';
    roundRect(ctx, P.x, P.y, P.w, P.h, 14);
    ctx.fill();
    ctx.strokeStyle = realm.wallTop;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#ffd166';
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('🗺️ THE ATLAS', P.x + 20, P.y + 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 24px ${FONT_UI}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${run.mappedPercent()}% mapped`, P.x + P.w - 20, P.y + 34);
    ctx.textAlign = 'left';

    // The filling map: inked corridors in realm ink, the rest blank parchment.
    const { maze, exit } = run.chart;
    const mapW = P.w - 40;
    const mapH = 226;
    const cell = Math.min(mapW / maze.cols, mapH / maze.rows);
    const ox = P.x + 20 + (mapW - cell * maze.cols) / 2;
    const oy = P.y + 54 + (mapH - cell * maze.rows) / 2;
    ctx.fillStyle = '#efe3c2';
    roundRect(ctx, P.x + 14, P.y + 48, P.w - 28, mapH + 12, 10);
    ctx.fill();
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        if (!run.inked[y * maze.cols + x]) continue;
        ctx.fillStyle = realm.wallTop;
        ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
      }
    }
    // Ink walls on the atlas where explored.
    ctx.strokeStyle = '#4a3418';
    ctx.lineWidth = Math.max(1.2, cell * 0.16);
    ctx.beginPath();
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x <= maze.cols; x++) {
        if (!maze.vWall[y][x]) continue;
        const near = (x > 0 && run.inked[y * maze.cols + x - 1]) || (x < maze.cols && run.inked[y * maze.cols + x]);
        if (!near) continue;
        ctx.moveTo(ox + x * cell, oy + y * cell);
        ctx.lineTo(ox + x * cell, oy + (y + 1) * cell);
      }
    }
    for (let y = 0; y <= maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        if (!maze.hWall[y][x]) continue;
        const near = (y > 0 && run.inked[(y - 1) * maze.cols + x]) || (y < maze.rows && run.inked[y * maze.cols + x]);
        if (!near) continue;
        ctx.moveTo(ox + x * cell, oy + y * cell);
        ctx.lineTo(ox + (x + 1) * cell, oy + y * cell);
      }
    }
    ctx.stroke();
    // Exit + player dots on the atlas.
    ctx.fillStyle = '#b97e10';
    ctx.beginPath();
    ctx.arc(ox + (exit.x + 0.5) * cell, oy + (exit.y + 0.5) * cell, Math.max(4, cell * 0.42), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold ${Math.max(10, cell * 0.8)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.fillText('★', ox + (exit.x + 0.5) * cell, oy + (exit.y + 0.56) * cell);
    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.arc(ox + run.px * cell, oy + run.py * cell, Math.max(4.5, cell * 0.45), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'left';

    // Mapped progress bar.
    const barY = P.y + 300;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(ctx, P.x + 20, barY, P.w - 40, 14, 7);
    ctx.fill();
    ctx.fillStyle = realm.wallTop;
    roundRect(ctx, P.x + 20, barY, (P.w - 40) * run.mappedPercent() / 100, 14, 7);
    ctx.fill();

    // Run numbers.
    const rows = [
      ['⏱ Time', `${run.formatTime()}  (par ${Math.floor(run.chart.parTime / 60)}:${String(run.chart.parTime % 60).padStart(2, '0')})`],
      ['👣 Steps', `${run.steps}  (par ${run.chart.parSteps})`],
      ['❤️ Hearts', '♥'.repeat(run.hearts) + '♡'.repeat(Math.max(0, 3 - run.hearts))],
      ['🗝️ Brass keys', `${run.keys} held · ${run.chart.gates.filter((g) => g.open).length}/${run.chart.gates.length} gates`],
      ['⭐ Star shards', `${run.shardsGot}/${run.chart.shards.length}`],
      ['🏆 Score', `${run.score}`],
      ['✨ Lantern flare', run.flareCd > 0 ? `${run.flareCd.toFixed(1)}s` : 'READY (Space)'],
    ];
    ctx.font = `bold 19px ${FONT_UI}`;
    rows.forEach(([label, value], i) => {
      const y = P.y + 336 + i * 29;
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.fillText(label, P.x + 20, y);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'right';
      ctx.fillText(value, P.x + P.w - 20, y);
      ctx.textAlign = 'left';
    });

    // Stamina.
    const stY = P.y + 336 + rows.length * 29 + 4;
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = `bold 16px ${FONT_UI}`;
    ctx.fillText('⚡ Sprint', P.x + 20, stY + 6);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(ctx, P.x + 118, stY - 4, P.w - 138, 12, 6);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    roundRect(ctx, P.x + 118, stY - 4, (P.w - 138) * run.stamina / 100, 12, 6);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.font = `14.5px ${FONT_UI}`;
    ctx.fillText('WASD move · Shift sprint · Space flare · click = walk', P.x + 20, P.y + P.h - 16);
  }

  drawMenu(run, realm, ui) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(5,8,14,0.93)';
    ctx.fillRect(0, 64, FIELD.width, FIELD.height - 64);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText('🏮 LANTERN ATLAS', FIELD.width / 2, 138);
    ctx.fillStyle = '#ffffff';
    ctx.font = `italic 23px ${FONT}`;
    ctx.fillText('Your lantern inks the atlas — every corridor you light is drawn onto the map for good.', FIELD.width / 2, 182);
    ctx.font = `19px ${FONT_UI}`;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillText('12 charts · 4 realms · 3 maze carvers · brass keys & locked gates · hunting keepers · thorn snares · star shards', FIELD.width / 2, 218);
    ctx.fillText('Reach the golden EXIT door. Timed and counted: beat par for an S rating. Wrong turns stay inked.', FIELD.width / 2, 246);
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold 20px ${FONT_UI}`;
    ctx.fillText(ui.unlocked > 1 ? `Campaign progress: ${ui.unlocked} of 12 charts unlocked · best score ${ui.best}` : 'Choose a chart — or press Enter to begin Chart 1', FIELD.width / 2, 292);
    ctx.textAlign = 'left';

    for (const b of menuButtons()) {
      const hover = ui.hoverButton === b.id;
      if (b.chart !== undefined) {
        const spec = CHARTS[b.chart];
        const r = REALMS[spec.realm];
        const locked = b.chart >= ui.unlocked;
        ctx.fillStyle = locked ? 'rgba(40,42,54,0.92)' : r.floorLit;
        roundRect(ctx, b.x, b.y, b.w, b.h, 10);
        ctx.fill();
        ctx.strokeStyle = hover && !locked ? '#ffd166' : r.wallTop;
        ctx.lineWidth = hover ? 3.4 : 2;
        ctx.stroke();
        ctx.fillStyle = locked ? 'rgba(255,255,255,0.45)' : '#ffffff';
        ctx.font = `bold 17px ${FONT_UI}`;
        ctx.fillText(locked ? `🔒 Chart ${b.chart + 1}` : `${b.chart + 1}. ${spec.name}`, b.x + 12, b.y + 24);
        ctx.font = `14px ${FONT_UI}`;
        ctx.fillStyle = locked ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.85)';
        ctx.fillText(`${r.name.replace(' Observatory', ' Obs.')} · ${spec.cols}×${spec.rows}`, b.x + 12, b.y + 46);
      } else {
        ctx.fillStyle = b.id === 'endless' ? '#5b3a8a' : b.id === 'continue' ? '#0f766e' : '#334155';
        roundRect(ctx, b.x, b.y, b.w, b.h, 12);
        ctx.fill();
        ctx.strokeStyle = hover ? '#ffd166' : 'rgba(255,255,255,0.5)';
        ctx.lineWidth = hover ? 3.4 : 2;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold 21px ${FONT_UI}`;
        ctx.textAlign = 'center';
        const label = b.id === 'endless' ? '♾️ Endless Atlas'
          : b.id === 'continue' ? `▶ Continue — Chart ${Math.min(ui.unlocked, 12)}`
          : '❓ How to play (H)';
        ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 1);
        ctx.textAlign = 'left';
      }
    }
  }

  drawComplete(run, realm, ui) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(5,8,14,0.72)';
    ctx.fillRect(0, 64, FIELD.width, FIELD.height - 64);
    const x = 340, y = 104, w = 600, h = 528;
    ctx.fillStyle = 'rgba(14,18,30,0.97)';
    roundRect(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold 42px ${FONT}`;
    ctx.fillText('🚪 Chart Complete!', FIELD.width / 2, y + 56);
    ctx.fillStyle = '#ffffff';
    ctx.font = `20px ${FONT_UI}`;
    ctx.fillText(`${run.spec.name} · ${realm.name}`, FIELD.width / 2, y + 92);
    // Rating medallion.
    ctx.fillStyle = run.rating === 'S' ? '#ffd166' : run.rating === 'A' ? '#a7f3d0' : '#e2e8f0';
    ctx.beginPath();
    ctx.arc(FIELD.width / 2, y + 168, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c1c2c';
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText(run.rating, FIELD.width / 2, y + 172);

    const b = run.breakdown || {};
    const lines = [
      ['⏱ Time', `${run.formatTime()} (par ${Math.floor(run.chart.parTime / 60)}:${String(run.chart.parTime % 60).padStart(2, '0')})`, b.timeBonus],
      ['👣 Steps', `${run.steps} (par ${run.chart.parSteps})`, b.stepBonus],
      ['🗺️ Atlas inked', `${run.mappedPercent()}%`, b.mapped],
      ['⭐ Star shards', `${run.shardsGot}/${run.chart.shards.length}`, b.shards],
      ['❤️ Hearts kept', `${run.hearts}/3`, b.hearts],
      ['🎯 Par bonus', b.par ? 'both pars beaten' : '—', b.par],
    ];
    ctx.font = `bold 19px ${FONT_UI}`;
    lines.forEach(([label, value, pts], i) => {
      const ly = y + 258 + i * 29;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.fillText(label, x + 56, ly);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(value, x + 252, ly);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`+${pts || 0}`, x + w - 56, ly);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 26px ${FONT_UI}`;
    ctx.fillText(`Score ${run.score}   ·   Total ${run.totalScore}`, FIELD.width / 2, y + 258 + lines.length * 29 + 10);
    ctx.textAlign = 'left';
    this.drawOverlayButtons('complete', ui,
      run.mode === 'campaign' && run.chartIndex >= CHARTS.length - 1 ? '↻ Replay' : '▶ Next chart');
  }

  drawGameOver(run, realm, ui) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(5,8,14,0.74)';
    ctx.fillRect(0, 64, FIELD.width, FIELD.height - 64);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff8fa3';
    ctx.font = `bold 54px ${FONT}`;
    ctx.fillText('🕯️ The Lantern Dies', FIELD.width / 2, 240);
    ctx.fillStyle = '#ffffff';
    ctx.font = `22px ${FONT_UI}`;
    ctx.fillText(`The ${realm.keeper} caught you on ${run.spec.name}.`, FIELD.width / 2, 292);
    ctx.fillText(`Atlas inked ${run.mappedPercent()}% · ${run.formatTime()} · ${run.steps} steps · score ${run.score}`, FIELD.width / 2, 330);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `18px ${FONT_UI}`;
    ctx.fillText('Keepers hunt within 4 corridors — sprint (Shift) breaks their line. Gates are checkpoints.', FIELD.width / 2, 372);
    ctx.textAlign = 'left';
    this.drawOverlayButtons('gameover', ui, '↻ Try again');
  }

  drawOverlayButtons(screen, ui, primaryLabel) {
    const ctx = this.ctx;
    for (const b of overlayButtons(screen)) {
      const hover = ui.hoverButton === b.id;
      ctx.fillStyle = b.id === 'menu' ? '#334155' : '#0f766e';
      roundRect(ctx, b.x, b.y, b.w, b.h, 12);
      ctx.fill();
      ctx.strokeStyle = hover ? '#ffd166' : 'rgba(255,255,255,0.55)';
      ctx.lineWidth = hover ? 3.4 : 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 21px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.fillText(b.id === 'menu' ? '🗺️ Atlas menu' : primaryLabel, b.x + b.w / 2, b.y + b.h / 2 + 1);
      ctx.textAlign = 'left';
    }
  }

  drawCenterCard(title, sub) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(5,8,14,0.62)';
    ctx.fillRect(0, 64, FIELD.width, FIELD.height - 64);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 52px ${FONT}`;
    ctx.fillText(title, FIELD.width / 2, 330);
    ctx.font = `20px ${FONT_UI}`;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(sub, FIELD.width / 2, 376);
    ctx.textAlign = 'left';
  }

  drawHelp(realm) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(5,8,14,0.82)';
    ctx.fillRect(0, 64, FIELD.width, FIELD.height - 64);
    const x = 290, y = 96, w = 700, h = 540;
    ctx.fillStyle = 'rgba(14,18,30,0.98)';
    roundRect(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = realm.wallTop;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold 36px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('How to play', FIELD.width / 2, y + 52);
    ctx.textAlign = 'left';
    const lines = [
      ['🏮 The twist', 'Your lantern inks the atlas. Corridors you light are drawn'],
      ['', 'onto the map (right) for good — dead ends included.'],
      ['🎯 Goal', 'Reach the golden EXIT door. The run is timed and counted;'],
      ['', 'beat both pars for a par bonus and an S rating.'],
      ['⌨️ Move', 'WASD / arrows. Shift sprints (stamina bar). Turns buffer.'],
      ['🖱️ Mouse', 'Hover previews a route; click a corridor to walk there.'],
      ['🗝️ Keys & gates', 'Brass keys hide in dead ends. Locked gates block the'],
      ['', 'short way — opening one inks a checkpoint.'],
      ['👁️ Keepers', 'Hooded guardians patrol and hunt within 4 corridors.'],
      ['✨ Flare', 'Space: lantern flare stuns keepers within 3 corridors'],
      ['', 'for 3.5s (6s cooldown). Sprint past while they reel.'],
      ['', 'A touch costs a heart and returns you to your checkpoint.'],
      ['⭐ Pickups', 'Star shards +150. Lantern oil widens your light and ink.'],
      ['🌵 Snares', 'Thorn snares slow your boots. No off-switch, just hurry.'],
      ['⏸️ Keys', 'P/Esc pause · H help · M mute · R restart chart.'],
    ];
    ctx.font = `bold 18px ${FONT_UI}`;
    lines.forEach(([label, text], i) => {
      const ly = y + 104 + i * 32;
      ctx.fillStyle = '#ffd166';
      ctx.fillText(label, x + 44, ly);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText(text, x + 216, ly);
    });
  }
}
