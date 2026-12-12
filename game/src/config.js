// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The run is five halls; each hall is a bigger, darker maze than the last. */
export const LEVELS = [
  { cols: 11, rows: 9,  keys: 1, shades: 0, light: 340, name: 'Hall I — First Ember' },
  { cols: 13, rows: 11, keys: 1, shades: 1, light: 300, name: 'Hall II — Dim Passage' },
  { cols: 15, rows: 11, keys: 2, shades: 1, light: 260, name: 'Hall III — Twin Locks' },
  { cols: 17, rows: 13, keys: 2, shades: 2, light: 225, name: 'Hall IV — Shade Patrol' },
  { cols: 19, rows: 13, keys: 3, shades: 2, light: 195, name: 'Hall V — The Deep Dark' },
];

/** Size of one maze cell, in pixels, on the canvas. */
export const CELL = 46;

export const PLAYER = {
  radius: 13,
  speed: 235,
  dashSpeed: 560,
  dashTime: 0.16,
  dashCost: 34,
  energyMax: 100,
  energyRegen: 14,
  invulnerable: 2.0,
};

export const SHADE = {
  radius: 14,
  speed: 78,
  penaltySeconds: 8,
};

export const SCORE = {
  base: 10000,
  perSecond: 12,
  perStep: 2,
  perKey: 250,
  perEmber: 100,
  perLevel: 1500,
  shadePenalty: 400,
};

export const PALETTE = {
  backdrop: '#0a0d16',
  floor: '#1c2233',
  floorAlt: '#202739',
  floorSeen: '#262f47',
  wallTop: '#4d5a78',
  wallFace: '#2c3550',
  wallEdge: '#141a29',
  exit: '#39e585',
  exitGlow: '#7dffb0',
  gate: '#e8a33d',
  gateDark: '#7a5518',
  key: '#ffd94d',
  ember: '#ff9a3d',
  player: '#ffe9a8',
  playerCore: '#fff6d8',
  shade: '#b06cff',
  shadeDark: '#5d2ea6',
  hud: '#eef1f5',
  muted: '#93a0b8',
  panel: 'rgba(10, 13, 22, 0.86)',
  panelEdge: '#3a4560',
  danger: '#ff5d6c',
  minimapWall: '#5b6a8c',
  minimapFloor: '#2c3550',
  minimapUnseen: '#10141f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'lantern-maze.best';
