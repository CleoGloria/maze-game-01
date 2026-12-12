// LANTERN ATLAS boot and main loop: fixed-step simulation, keyboard + mouse,
// campaign progress in localStorage, screenshot scenes via ?shot=, and a
// window.__atlas handle the play test drives. No network, no assets.

import { BEST_KEY, CHARTS, FIELD, SAVE_KEY, STEP } from './config.js';
import { EVENT, Run } from './state.js';
import { Renderer, cellAtPoint, menuButtons, overlayButtons } from './render.js';
import { Input } from './input.js';
import { Synth } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const run = new Run();
const renderer = new Renderer(ctx);
const synth = new Synth();

const ui = {
  unlocked: 1,
  best: 0,
  muted: false,
  hoverButton: null,
  hoverPath: null,
  shot: null,
};

try {
  const save = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
  if (save && Number.isInteger(save.unlocked)) {
    ui.unlocked = Math.min(CHARTS.length, Math.max(1, save.unlocked));
  }
  ui.best = Number(localStorage.getItem(BEST_KEY) || 0) || 0;
} catch { /* private mode: progress just does not persist */ }

function persist() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ unlocked: ui.unlocked }));
    localStorage.setItem(BEST_KEY, String(ui.best));
  } catch { /* ignore */ }
}

// Screenshot scenes: deterministic staged frames, no live input needed.
const params = new URLSearchParams(location.search);
if (params.has('shot')) {
  ui.shot = params.get('shot');
  const extras = stageShot(ui.shot, run);
  Object.assign(ui, extras);
}

let scale = 1;
let offsetX = 0;
let offsetY = 0;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
  offsetX = (canvas.width - FIELD.width * scale) / 2;
  offsetY = (canvas.height - FIELD.height * scale) / 2;
}
window.addEventListener('resize', resize);
resize();

function toLogical(clientX, clientY) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  return {
    x: (clientX * dpr - offsetX) / scale,
    y: (clientY * dpr - offsetY) / scale,
  };
}

const input = new Input(canvas, toLogical);

function announce(text) {
  status.textContent = text;
}

function startChart(index) {
  synth.ensure();
  synth.play('click');
  run.startCampaign(index);
  announce(`Chart ${index + 1}: ${run.spec.name}. Reach the golden exit door.`);
}

function handleKey(key) {
  if (key === 'm') {
    ui.muted = !ui.muted;
    run.muted = ui.muted;
    synth.ensure();
    synth.setMuted(ui.muted);
    return;
  }
  if (key === 'h') { run.help = !run.help; return; }
  if (run.help) { run.help = false; return; }
  if (run.screen === 'menu') {
    if (key === 'enter' || key === ' ') startChart(Math.min(ui.unlocked, CHARTS.length) - 1);
    if (key === 'e') { synth.ensure(); run.startEndless(); }
    return;
  }
  if (run.screen === 'play') {
    if (key === 'p' || key === 'escape') run.paused = !run.paused;
    if (key === ' ') flareQueued = true;
    if (key === 'r') {
      const seed = run.chart.seed;
      const index = run.chartIndex;
      const mode = run.mode;
      run.loadChart(index, seed);
      run.mode = mode;
      run.screen = 'play';
      run.say('Chart redrawn. Fresh ink, same corridors.');
    }
    return;
  }
  if (run.screen === 'complete' || run.screen === 'gameover') {
    if (key === 'enter' || key === ' ') advance();
    if (key === 'escape') run.screen = 'menu';
  }
}

function advance() {
  synth.ensure();
  synth.play('click');
  if (run.screen === 'gameover') {
    const seed = (Math.random() * 1e9) | 0;
    if (run.mode === 'endless') run.startEndless(seed);
    else run.startCampaign(run.chartIndex, seed);
    return;
  }
  // complete
  if (run.mode === 'campaign') {
    ui.unlocked = Math.max(ui.unlocked, Math.min(CHARTS.length, run.chartIndex + 2));
    ui.best = Math.max(ui.best, run.totalScore);
    persist();
    if (run.chartIndex >= CHARTS.length - 1) {
      run.screen = 'menu';
      announce('The Last Atlas is complete. You are the master cartographer.');
      return;
    }
  }
  run.nextChart();
  announce(`${run.spec.name}. Reach the golden exit door.`);
}

function handleClick(x, y) {
  synth.ensure();
  if (run.help) { run.help = false; return; }
  if (run.screen === 'menu') {
    for (const b of menuButtons()) {
      if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) continue;
      if (b.chart !== undefined) {
        if (b.chart < ui.unlocked) startChart(b.chart);
        else { run.say('Locked — finish the chart before it.'); synth.play('locked'); }
      } else if (b.id === 'endless') {
        synth.play('click');
        run.startEndless();
      } else if (b.id === 'continue') {
        startChart(Math.min(ui.unlocked, CHARTS.length) - 1);
      } else if (b.id === 'help') {
        run.help = true;
      }
      return;
    }
    return;
  }
  if (run.screen === 'complete' || run.screen === 'gameover') {
    for (const b of overlayButtons(run.screen)) {
      if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) continue;
      if (b.id === 'menu') { run.screen = 'menu'; synth.play('click'); }
      else advance();
      return;
    }
    return;
  }
  if (run.screen === 'play' && !run.paused) {
    const cell = cellAtPoint(run, x, y);
    if (cell) {
      if (run.setPathTarget(cell.x, cell.y)) synth.play('click');
      else { run.say('No inked route there — a locked gate blocks the way.'); synth.play('locked'); }
    }
  }
}

const EVENT_SOUNDS = [
  [EVENT.win, 'win'], [EVENT.lose, 'lose'], [EVENT.hurt, 'hurt'],
  [EVENT.gate, 'gate'], [EVENT.key, 'key'], [EVENT.shard, 'shard'],
  [EVENT.oil, 'oil'], [EVENT.snare, 'snare'], [EVENT.locked, 'locked'],
  [EVENT.flare, 'flare'], [EVENT.step, 'step'],
];

let last = performance.now();
let accumulator = 0;
let wasComplete = false;
let flareQueued = false;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  for (const ev of input.drainEvents()) {
    if (ev.type === 'key') handleKey(ev.key);
    else if (ev.type === 'click' && ev.button === 0) handleClick(ev.x, ev.y);
  }

  // Hover state for buttons and route preview.
  ui.hoverButton = null;
  const buttons = run.screen === 'menu' ? menuButtons() : overlayButtons(run.screen);
  for (const b of buttons) {
    if (input.mouse.x >= b.x && input.mouse.x <= b.x + b.w
      && input.mouse.y >= b.y && input.mouse.y <= b.y + b.h) ui.hoverButton = b.id;
  }
  ui.hoverPath = null;
  if (run.screen === 'play' && !run.paused && !ui.shot) {
    const cell = cellAtPoint(run, input.mouse.x, input.mouse.y);
    if (cell && (cell.x !== run.cellX() || cell.y !== run.cellY())) {
      ui.hoverPath = run.previewPath(cell.x, cell.y);
    }
  }

  if (!ui.shot) {
    accumulator += dt;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const intent = input.intent(STEP);
      if (flareQueued) { intent.flare = true; flareQueued = false; }
      const events = run.step(STEP, intent);
      for (const [bit, name] of EVENT_SOUNDS) {
        if (events & bit) { synth.play(name); break; }
      }
      if (run.screen === 'complete' && !wasComplete) {
        wasComplete = true;
        announce(`Chart complete. Rating ${run.rating}. Score ${run.score}.`);
        if (run.mode === 'campaign') {
          ui.unlocked = Math.max(ui.unlocked, Math.min(CHARTS.length, run.chartIndex + 2));
          ui.best = Math.max(ui.best, run.totalScore);
          persist();
        }
      }
      if (run.screen !== 'complete') wasComplete = false;
    }
  } else {
    // Screenshot scenes still breathe: particles, beacon pulse, floaters.
    run.stepParticles(dt);
    if (run.messageT > 0 && run.messageT < 90) run.messageT -= dt;
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#070a12';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  renderer.draw(run, ui, dt);
}
requestAnimationFrame(frame);

// Handle for the headless play test (read-only inspection + real input).
window.__atlas = { run, ui, startChart };
