// Everything the eye sees: the maze and its lantern light, the HUD, the minimap that
// fills as you explore, and the title, pause, hall-clear and results screens. The camera
// follows the lantern; darkness is a radial gradient punched out around the player.

import { CELL, FIELD, FONT, LEVELS, PALETTE, PLAYER } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_LEVEL = 'levelclear';
export const SCREEN_OVER = 'runover';

const WALL_T = 10;
/** The maze area starts below the 64 px HUD strip. */
const MAZE_TOP = 64;

function fmtTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let viewW = FIELD.width;
  let viewH = FIELD.height;
  let scale = 1;
  let camX = 0;
  let camY = 0;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    viewW = canvas.clientWidth || FIELD.width;
    viewH = canvas.clientHeight || FIELD.height;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = Math.min(viewW / FIELD.width, viewH / FIELD.height);
  }

  function camera(state) {
    const mazeW = state.cols * CELL;
    const mazeH = state.rows * CELL;
    const vw = FIELD.width;
    const vh = FIELD.height - 64;
    camX = Math.max(0, Math.min(mazeW - vw, state.player.x - vw / 2));
    camY = Math.max(0, Math.min(mazeH - vh, state.player.y - vh / 2));
    if (mazeW <= vw) camX = (mazeW - vw) / 2;
    if (mazeH <= vh) camY = (mazeH - vh) / 2;
  }

  /** Canvas pixels (the 1280x720 logical field) back to maze pixels, for click-to-move. */
  function screenToWorld(sx, sy) {
    const ox = (viewW - FIELD.width * scale) / 2;
    const oy = (viewH - FIELD.height * scale) / 2;
    const fx = (sx - ox) / scale;
    const fy = (sy - oy) / scale;
    return { x: fx + camX, y: fy - MAZE_TOP + camY };
  }

  function drawMaze(state, time, lit = false) {
    const x0 = Math.max(0, Math.floor(camX / CELL) - 1);
    const y0 = Math.max(0, Math.floor(camY / CELL) - 1);
    const x1 = Math.min(state.cols - 1, Math.ceil((camX + FIELD.width) / CELL) + 1);
    const y1 = Math.min(state.rows - 1, Math.ceil((camY + FIELD.height) / CELL) + 1);
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const px = x * CELL - camX;
        const py = y * CELL - camY + MAZE_TOP;
        const seen = state.visited[y * state.cols + x] === 1;
        ctx.fillStyle = seen ? PALETTE.floorSeen : (x + y) % 2 === 0 ? PALETTE.floor : PALETTE.floorAlt;
        ctx.fillRect(px, py, CELL, CELL);
        ctx.strokeStyle = 'rgba(0,0,0,0.18)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, CELL - 1, CELL - 1);
      }
    }
    // The exit: a green beacon you can spot across the dark.
    const exitPx = state.exit.x * CELL + CELL / 2 - camX;
    const exitPy = state.exit.y * CELL + CELL / 2 - camY + MAZE_TOP;
    const pulse = 0.75 + 0.25 * Math.sin(time * 3);
    const beam = ctx.createLinearGradient(0, exitPy - CELL * 2, 0, exitPy + CELL / 2);
    beam.addColorStop(0, 'rgba(57, 229, 133, 0)');
    beam.addColorStop(1, `rgba(57, 229, 133, ${0.35 * pulse})`);
    ctx.fillStyle = beam;
    ctx.fillRect(exitPx - 14, exitPy - CELL * 2, 28, CELL * 2.5);
    ctx.fillStyle = PALETTE.exit;
    ctx.beginPath();
    ctx.arc(exitPx, exitPy, 15 + 2 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.exitGlow;
    ctx.beginPath();
    ctx.arc(exitPx, exitPy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#06281a';
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXIT', exitPx, exitPy - 26);
    // Keys, embers and shut gates.
    for (const key of state.keys) {
      if (key.taken) continue;
      const kx = key.x * CELL + CELL / 2 - camX;
      const ky = key.y * CELL + CELL / 2 - camY + MAZE_TOP + Math.sin(time * 2 + key.x) * 2;
      drawKey(kx, ky, 1);
    }
    for (const ember of state.embers) {
      if (ember.taken) continue;
      const ex = ember.x * CELL + CELL / 2 - camX;
      const ey = ember.y * CELL + CELL / 2 - camY + MAZE_TOP;
      const flicker = 0.7 + 0.3 * Math.sin(time * 5 + ember.x * 2);
      ctx.fillStyle = `rgba(255, 154, 61, ${0.25 * flicker})`;
      ctx.beginPath();
      ctx.arc(ex, ey, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.ember;
      ctx.beginPath();
      ctx.arc(ex, ey, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const gate of state.gates) {
      const gx = gate.x * CELL - camX;
      const gy = gate.y * CELL - camY + MAZE_TOP;
      if (gate.open) {
        ctx.fillStyle = 'rgba(232, 163, 61, 0.25)';
        ctx.fillRect(gx + 4, gy + 4, CELL - 8, CELL - 8);
        continue;
      }
      ctx.fillStyle = PALETTE.gateDark;
      ctx.fillRect(gx + 3, gy + 3, CELL - 6, CELL - 6);
      ctx.fillStyle = PALETTE.gate;
      ctx.fillRect(gx + 7, gy + 3, 4, CELL - 6);
      ctx.fillRect(gx + CELL - 11, gy + 3, 4, CELL - 6);
      ctx.fillRect(gx + 3, gy + 7, CELL - 6, 4);
      ctx.fillRect(gx + 3, gy + CELL - 11, CELL - 6, 4);
      ctx.fillStyle = '#2a1c05';
      ctx.beginPath();
      ctx.arc(gx + CELL / 2, gy + CELL / 2, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Shades: purple wisps on patrol.
    for (const shade of state.shades) {
      const sx = shade.x - camX;
      const sy = shade.y - camY + MAZE_TOP;
      const wobble = Math.sin(time * 4 + shade.phase * 10) * 2;
      ctx.fillStyle = 'rgba(176, 108, 255, 0.25)';
      ctx.beginPath();
      ctx.arc(sx, sy + wobble, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.shade;
      ctx.beginPath();
      ctx.arc(sx, sy + wobble, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx - 4, sy + wobble - 3, 2.5, 0, Math.PI * 2);
      ctx.arc(sx + 4, sy + wobble - 3, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Walls: thick stone faces with a lit top edge, drawn last so they cap the maze.
    ctx.lineCap = 'square';
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const w = state.walls[y * state.cols + x];
        const px = x * CELL - camX;
        const py = y * CELL - camY + MAZE_TOP;
        ctx.strokeStyle = PALETTE.wallFace;
        ctx.lineWidth = WALL_T;
        if (w & 1) line(px, py, px + CELL, py);
        if (w & 2) line(px + CELL, py, px + CELL, py + CELL);
        if (w & 4) line(px, py + CELL, px + CELL, py + CELL);
        if (w & 8) line(px, py, px, py + CELL);
        ctx.strokeStyle = PALETTE.wallTop;
        ctx.lineWidth = 2;
        if (w & 1) line(px, py - WALL_T / 2 + 1, px + CELL, py - WALL_T / 2 + 1);
        if (w & 8) line(px - WALL_T / 2 + 1, py, px - WALL_T / 2 + 1, py + CELL);
      }
    }
    function line(ax, ay, bx, by) {
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
    // The lantern-bearer.
    const px = state.player.x - camX;
    const py = state.player.y - camY + MAZE_TOP;
    const bob = state.player.moving ? Math.sin(time * 14) * 1.5 : Math.sin(time * 2) * 1;
    const blink = state.invuln > 0 && Math.floor(time * 10) % 2 === 0;
    if (!blink) {
      ctx.fillStyle = 'rgba(255, 233, 168, 0.28)';
      ctx.beginPath();
      ctx.arc(px, py + bob, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.player;
      ctx.beginPath();
      ctx.arc(px, py + bob, PLAYER.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.playerCore;
      ctx.beginPath();
      ctx.arc(px, py + bob, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a2c07';
      ctx.beginPath();
      ctx.arc(px - 4, py + bob - 2, 2, 0, Math.PI * 2);
      ctx.arc(px + 4, py + bob - 2, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Darkness: everything outside the lantern's glow goes black. A lit scene (the
    // title screen) skips it, so the whole maze reads behind the title.
    if (!lit) {
      const dark = ctx.createRadialGradient(px, py, state.lightRadius * 0.45, px, py, state.lightRadius);
      dark.addColorStop(0, 'rgba(4, 6, 12, 0)');
      dark.addColorStop(0.75, 'rgba(4, 6, 12, 0.42)');
      dark.addColorStop(1, 'rgba(4, 6, 12, 0.88)');
      ctx.fillStyle = dark;
      ctx.fillRect(0, MAZE_TOP, FIELD.width, FIELD.height - MAZE_TOP);
    }
  }

  function drawKey(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = PALETTE.key;
    ctx.beginPath();
    ctx.arc(-4, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(0, -2, 12, 4);
    ctx.fillRect(8, 2, 3, 5);
    ctx.fillRect(12, 2, 3, 5);
    ctx.fillStyle = '#7a5c00';
    ctx.beginPath();
    ctx.arc(-4, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawMinimap(state) {
    const cols = state.cols;
    const rows = state.rows;
    const cell = Math.min(11, Math.floor(168 / Math.max(cols, rows)));
    const w = cols * cell;
    const h = rows * cell;
    const ox = FIELD.width - w - 16;
    const oy = 96;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(ox - 8, oy - 26, w + 16, h + 34);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.strokeRect(ox - 8.5, oy - 26.5, w + 16, h + 34);
    ctx.fillStyle = PALETTE.hud;
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('MINIMAP', ox - 8, oy - 10);
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const seen = state.visited[y * cols + x] === 1;
        ctx.fillStyle = seen ? PALETTE.minimapFloor : PALETTE.minimapUnseen;
        ctx.fillRect(ox + x * cell, oy + y * cell, cell - 1, cell - 1);
        if (seen) {
          const wall = state.walls[y * cols + x];
          ctx.fillStyle = PALETTE.minimapWall;
          if (wall & 1) ctx.fillRect(ox + x * cell, oy + y * cell, cell - 1, 1);
          if (wall & 8) ctx.fillRect(ox + x * cell, oy + y * cell, 1, cell - 1);
        }
      }
    }
    for (const key of state.keys) {
      if (key.taken) continue;
      if (state.visited[key.y * cols + key.x] !== 1) continue;
      ctx.fillStyle = PALETTE.key;
      ctx.fillRect(ox + key.x * cell + 1, oy + key.y * cell + 1, cell - 3, cell - 3);
    }
    if (state.exitFound) {
      ctx.fillStyle = PALETTE.exit;
      ctx.fillRect(ox + state.exit.x * cell, oy + state.exit.y * cell, cell - 1, cell - 1);
    }
    const px = ox + state.player.cellX * cell + cell / 2;
    const py = oy + state.player.cellY * cell + cell / 2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.player;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawHud(state, screen) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, FIELD.width, 64);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 64.5);
    ctx.lineTo(FIELD.width, 64.5);
    ctx.stroke();
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.ember;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('LANTERN MAZE', 16, 28);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText(state.levelName, 16, 48);
    const stats = [
      ['TIME', fmtTime(state.totalTime)],
      ['STEPS', String(state.steps)],
      ['KEYS', `${state.keysHeld} held · ${state.totalKeys} found`],
      ['HALL', `${state.level + 1} / ${LEVELS.length}`],
      ['SCORE', String(state.score)],
    ];
    let sx = 330;
    for (const [label, value] of stats) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `11px ${FONT}`;
      ctx.fillText(label, sx, 20);
      ctx.fillStyle = PALETTE.hud;
      ctx.font = `bold 19px ${FONT}`;
      ctx.fillText(value, sx, 46);
      sx += label === 'KEYS' ? 190 : 130;
    }
    // Dash energy bar.
    const bx = FIELD.width - 250;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `11px ${FONT}`;
    ctx.fillText('DASH — SHIFT', bx, 20);
    ctx.fillStyle = '#202739';
    ctx.fillRect(bx, 28, 150, 12);
    ctx.fillStyle = state.energy >= PLAYER.dashCost ? '#57c8ff' : '#3a6a86';
    ctx.fillRect(bx, 28, 150 * (state.energy / PLAYER.energyMax), 12);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(bx + 0.5, 28.5, 150, 12);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `11px ${FONT}`;
    ctx.fillText('WASD move · click to walk · P pause · R restart · M mute', 16, FIELD.height - 12);
    if (state.toastTimer > 0 && state.toast) {
      ctx.font = `bold 17px ${FONT}`;
      const tw = ctx.measureText(state.toast).width;
      ctx.fillStyle = 'rgba(10, 13, 22, 0.85)';
      ctx.fillRect((FIELD.width - tw) / 2 - 14, 76, tw + 28, 32);
      ctx.strokeStyle = PALETTE.gate;
      ctx.strokeRect((FIELD.width - tw) / 2 - 14.5, 76.5, tw + 28, 32);
      ctx.fillStyle = PALETTE.hud;
      ctx.textAlign = 'center';
      ctx.fillText(state.toast, FIELD.width / 2, 98);
      ctx.textAlign = 'left';
    }
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(4, 6, 12, 0.72)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      panel(300, 250, 680, 190, 'PAUSED', 'Take a breath. The dark waits.', 'Press P or Enter to keep going · R restarts the run');
    }
  }

  function panel(x, y, w, h, title, line1, line2) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hud;
    ctx.font = `bold 34px ${FONT}`;
    ctx.fillText(title, x + w / 2, y + 62);
    ctx.font = `17px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    if (line1) ctx.fillText(line1, x + w / 2, y + 100);
    if (line2) ctx.fillText(line2, x + w / 2, y + 132);
    ctx.textAlign = 'left';
  }

  function drawTitle(state, best, time) {
    drawMaze(state, time, true);
    ctx.fillStyle = 'rgba(4, 6, 12, 0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.ember;
    ctx.font = `bold 84px ${FONT}`;
    ctx.fillText('LANTERN MAZE', FIELD.width / 2, 218);
    ctx.fillStyle = PALETTE.hud;
    ctx.font = `26px ${FONT}`;
    ctx.fillText('Ember of the Deep Halls', FIELD.width / 2, 262);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `17px ${FONT}`;
    ctx.fillText('Five dark halls. One lantern. Find the keys, open the gates, reach the green EXIT.', FIELD.width / 2, 312);
    ctx.fillText('Shades patrol the dark — a touch costs 8 seconds and sends you back to the start.', FIELD.width / 2, 338);
    ctx.fillStyle = PALETTE.hud;
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText('WASD / arrows to move · click a corridor to walk there · SHIFT to dash', FIELD.width / 2, 396);
    ctx.fillText('P pause · R restart · M mute', FIELD.width / 2, 424);
    ctx.fillStyle = Math.floor(time * 2) % 2 === 0 ? PALETTE.exit : PALETTE.hud;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('Press ENTER or click to light the lantern', FIELD.width / 2, 486);
    if (best > 0) {
      ctx.fillStyle = PALETTE.key;
      ctx.font = `bold 17px ${FONT}`;
      ctx.fillText(`Best score so far: ${best}`, FIELD.width / 2, 528);
    }
    ctx.textAlign = 'left';
  }

  function drawLevelClear(state) {
    drawMaze(state, 0);
    ctx.fillStyle = 'rgba(4, 6, 12, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const last = state.level >= LEVELS.length - 1;
    panel(
      340, 230, 600, 230,
      last ? 'THE LAST HALL FALLS' : `${state.levelName.toUpperCase()} — CLEAR!`,
      last
        ? 'Every hall is lit. Your run is done — see how it scores.'
        : `Hall time ${fmtTime(state.levelTime)} · ${state.steps} steps so far · score ${state.score}`,
      last ? '' : 'The next hall is bigger, darker, and patrolled. Onward.',
    );
  }

  function drawRunOver(state, best) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.exit;
    ctx.font = `bold 58px ${FONT}`;
    ctx.fillText('THE MAZE IS LIT', FIELD.width / 2, 150);
    ctx.fillStyle = PALETTE.hud;
    ctx.font = `24px ${FONT}`;
    ctx.fillText('All five halls cleared — every gate opened, every shade outrun.', FIELD.width / 2, 196);
    const rows = [
      ['FINAL TIME', fmtTime(state.runTime)],
      ['STEPS', String(state.runSteps)],
      ['KEYS FOUND', String(state.totalKeys)],
      ['SHADE CATCHES', String(state.shadeHits)],
      ['FINAL SCORE', String(state.score)],
    ];
    let y = 268;
    for (const [label, value] of rows) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `17px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(label, FIELD.width / 2 - 20, y);
      ctx.fillStyle = label === 'FINAL SCORE' ? PALETTE.key : PALETTE.hud;
      ctx.font = `bold ${label === 'FINAL SCORE' ? 30 : 22}px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(value, FIELD.width / 2 + 20, y);
      y += label === 'FINAL SCORE' ? 58 : 46;
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.key;
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText(`Best score: ${Math.max(best, state.score)}`, FIELD.width / 2, y + 8);
    ctx.fillStyle = PALETTE.hud;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('Press R to run the maze again', FIELD.width / 2, y + 58);
    ctx.textAlign = 'left';
  }

  function draw(state, screen, best, time) {
    resize();
    ctx.setTransform(Math.min(2, window.devicePixelRatio || 1), 0, 0, Math.min(2, window.devicePixelRatio || 1), 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, viewW, viewH);
    const ox = (viewW - FIELD.width * scale) / 2;
    const oy = (viewH - FIELD.height * scale) / 2;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    if (screen === SCREEN_TITLE) {
      camera(state);
      drawTitle(state, best, time);
    } else if (screen === SCREEN_OVER) {
      drawRunOver(state, best);
    } else if (screen === SCREEN_LEVEL) {
      camera(state);
      drawLevelClear(state);
    } else {
      camera(state);
      drawMaze(state, time);
      drawMinimap(state);
      drawHud(state, screen);
    }
    ctx.restore();
  }

  return { draw, resize, screenToWorld, fmtTime };
}
