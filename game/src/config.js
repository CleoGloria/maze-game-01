// LANTERN ATLAS — every tuning number, realm palette and chart in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule depends on the screen size. Your lantern inks the atlas:
// every corridor you light is drawn onto the map for good.

export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 0.30,          // in cell units
  speed: 4.6,            // cells per second
  sprintSpeed: 6.8,
  staminaMax: 100,
  staminaDrain: 34,      // per second while sprinting
  staminaRegen: 22,
  hearts: 3,
  hurtInvulnerable: 3.0, // seconds after a guardian touch
  snareSlow: 0.45,       // speed multiplier while snared
  snareSeconds: 2.4,
};

export const GUARDIAN = {
  radius: 0.32,
  speed: 2.15,           // cells per second patrolling
  chaseSpeed: 2.6,      // still slower than the cartographer: outrun, don't fight
  sightCells: 4,         // BFS distance at which it starts hunting
  touchCells: 0.48,
};

export const FLARE = { radiusCells: 3, stunSeconds: 3.5, cooldown: 6 };

export const SCORE = {
  shard: 150,
  key: 100,
  gate: 100,
  oil: 60,
  mappedPercent: 10,     // per whole percent of the chart inked
  heartKept: 250,
  parBonus: 500,
};

// Four realms, three charts each. Sizes grow, gates and guardians multiply, and
// the three maze algorithms rotate so no two charts feel carved the same way.
export const REALMS = [
  {
    name: 'Verdigris Hedge', keeper: 'Moss Warden',
    sky: '#0d2118', floor: '#173528', floorLit: '#2c5a41', wall: '#3f8f5f',
    wallTop: '#69c487', ink: '#b7e4c7', accent: '#ffd166', fog: 'rgba(6,18,12,0.40)',
    deco: 'leaf',
  },
  {
    name: 'Ember Vaults', keeper: 'Cinder Bailiff',
    sky: '#221009', floor: '#38200f', floorLit: '#5c3a1c', wall: '#a05a2c',
    wallTop: '#e09a52', ink: '#ffd9ae', accent: '#ffe066', fog: 'rgba(20,9,4,0.40)',
    deco: 'ember',
  },
  {
    name: 'Tideglass Deep', keeper: 'Reef Lanternfish',
    sky: '#071a26', floor: '#0f3049', floorLit: '#1c527a', wall: '#2b7fa8',
    wallTop: '#5fc3e8', ink: '#c4ecff', accent: '#ffd166', fog: 'rgba(4,14,22,0.40)',
    deco: 'bubble',
  },
  {
    name: 'Starfall Observatory', keeper: 'Comet Custodian',
    sky: '#150f2e', floor: '#261b4d', floorLit: '#3d2c7d', wall: '#6a4fc4',
    wallTop: '#a68bfa', ink: '#e3d9ff', accent: '#ffd166', fog: 'rgba(10,7,26,0.40)',
    deco: 'star',
  },
];

// algo: 0 recursive backtracker (long winding rivers), 1 Prim (many short
// branches), 2 Kruskal (even, loopy-feeling weave). parSteps is filled from the
// solution length at build time; parTime scales with it.
export const CHARTS = [
  { name: 'First Ink',        realm: 0, cols: 13, rows: 9,  algo: 0, gates: 0, guardians: 0, snares: 0, shards: 3, oils: 1 },
  { name: 'Hedge Ledger',     realm: 0, cols: 15, rows: 11, algo: 1, gates: 1, guardians: 1, snares: 2, shards: 4, oils: 1 },
  { name: "Warden's Margin",  realm: 0, cols: 17, rows: 11, algo: 2, gates: 1, guardians: 1, snares: 3, shards: 5, oils: 1 },
  { name: 'Warm Corridors',   realm: 1, cols: 17, rows: 13, algo: 1, gates: 1, guardians: 2, snares: 3, shards: 5, oils: 2 },
  { name: 'Cinder Index',     realm: 1, cols: 19, rows: 13, algo: 0, gates: 2, guardians: 2, snares: 4, shards: 6, oils: 2 },
  { name: 'The Bailiff\'s Key', realm: 1, cols: 21, rows: 15, algo: 2, gates: 2, guardians: 3, snares: 5, shards: 7, oils: 2 },
  { name: 'Low Tide Lines',   realm: 2, cols: 21, rows: 15, algo: 2, gates: 2, guardians: 3, snares: 5, shards: 7, oils: 2 },
  { name: 'Reef Cartography', realm: 2, cols: 23, rows: 15, algo: 0, gates: 3, guardians: 3, snares: 6, shards: 8, oils: 3 },
  { name: 'The Drowned Door', realm: 2, cols: 25, rows: 17, algo: 1, gates: 3, guardians: 4, snares: 7, shards: 9, oils: 3 },
  { name: 'Comet Margins',    realm: 3, cols: 25, rows: 17, algo: 0, gates: 3, guardians: 4, snares: 7, shards: 9, oils: 3 },
  { name: 'Orbital Hedges',   realm: 3, cols: 27, rows: 19, algo: 2, gates: 3, guardians: 5, snares: 8, shards: 10, oils: 3 },
  { name: 'The Last Atlas',   realm: 3, cols: 31, rows: 19, algo: 1, gates: 4, guardians: 6, snares: 10, shards: 12, oils: 4 },
];

export const ALGO_NAMES = ['river-carved', 'branch-grown', 'weave-stitched'];

export const FONT = 'Georgia, "Times New Roman", serif';
export const FONT_UI = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const SAVE_KEY = 'lantern-atlas.save.v1';
export const BEST_KEY = 'lantern-atlas.best.v1';
