// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 logical view is scaled to fit the window and centred; inside it the
// camera follows the ship across a 3400x2400 star map. Flat shapes, gradients and
// canvas text for the HUD, the log, the minimap and the panels.
import { COMET, FONT, HARBOR, PALETTE, SCAN, VIEW, WORLD } from './config.js';
import { dockRangeOf } from './world.js';
import { clockText } from './state.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_HOWTO = 'howto';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Deterministic 0..1 from an integer, for a world's surface details. */
function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const camera = { x: 0, y: 0 };
  const fonts = new Map();

  // Fixed distant stars, drawn in screen space so the sky never feels empty.
  const skyStars = [];
  {
    let seed = 1234567;
    const next = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let i = 0; i < 90; i += 1) {
      skyStars.push({ x: next() * VIEW.width, y: next() * VIEW.height, size: 0.6 + next() * 1.4, phase: next() * Math.PI * 2 });
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${weight ?? ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.fillText(value, x, y);
  }

  function bar(x, y, w, h, frac, color, bg) {
    context.fillStyle = bg;
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  }

  function drawSkyStars(elapsed) {
    for (const star of skyStars) {
      const twinkle = 0.45 + 0.35 * Math.sin(elapsed * 1.7 + star.phase);
      context.globalAlpha = twinkle;
      context.fillStyle = '#dfe8ff';
      context.fillRect(star.x, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  function drawWorldStars(state) {
    for (const star of state.stars) {
      const twinkle = 0.5 + 0.4 * Math.sin(state.elapsed * 1.3 + star.twinkle);
      context.globalAlpha = twinkle * (0.5 + star.layer * 0.2);
      context.fillStyle = '#e6ecff';
      context.fillRect(star.x, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  function drawComet(state) {
    const t = state.comet.t;
    const x = COMET.x0 + (COMET.x1 - COMET.x0) * t;
    const y = COMET.y0 + (COMET.y1 - COMET.y0) * t;
    const dx = COMET.x1 - COMET.x0;
    const dy = COMET.y1 - COMET.y0;
    const len = Math.hypot(dx, dy);
    const ux = dx / len;
    const uy = dy / len;
    const grad = context.createLinearGradient(x, y, x - ux * 180, y - uy * 180);
    grad.addColorStop(0, 'rgba(190, 225, 255, 0.9)');
    grad.addColorStop(1, 'rgba(190, 225, 255, 0)');
    context.strokeStyle = grad;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x - ux * 180, y - uy * 180);
    context.stroke();
    context.fillStyle = '#eaf4ff';
    context.beginPath();
    context.arc(x, y, 4, 0, Math.PI * 2);
    context.fill();
  }

  function drawWorldBody(world, index, elapsed) {
    const { x, y, radius } = world;
    const grad = context.createRadialGradient(x - radius * 0.35, y - radius * 0.4, radius * 0.1, x, y, radius);
    grad.addColorStop(0, world.color);
    grad.addColorStop(1, world.dark);
    context.fillStyle = grad;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();

    context.save();
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.clip();
    if (world.kind === 'lava') {
      context.strokeStyle = 'rgba(255, 190, 90, 0.85)';
      context.lineWidth = 2.5;
      for (let i = 0; i < 6; i += 1) {
        const a = hash(index * 10 + i) * Math.PI * 2;
        const r0 = radius * (0.2 + hash(index * 10 + i + 50) * 0.5);
        context.beginPath();
        context.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
        context.lineTo(x + Math.cos(a + 0.7) * (r0 + radius * 0.3), y + Math.sin(a + 0.7) * (r0 + radius * 0.3));
        context.stroke();
      }
    } else if (world.kind === 'ocean') {
      context.strokeStyle = 'rgba(210, 235, 255, 0.5)';
      context.lineWidth = 3;
      for (let i = 0; i < 4; i += 1) {
        const yy = y - radius * 0.6 + i * radius * 0.4;
        context.beginPath();
        context.arc(x, yy, radius * 0.75, 0.15 * Math.PI, 0.85 * Math.PI);
        context.stroke();
      }
      context.fillStyle = 'rgba(240, 248, 255, 0.85)';
      context.beginPath();
      context.arc(x, y - radius * 0.82, radius * 0.3, 0, Math.PI * 2);
      context.fill();
    } else if (world.kind === 'mine') {
      context.fillStyle = 'rgba(0, 0, 0, 0.28)';
      for (let i = 0; i < 7; i += 1) {
        const a = hash(index * 10 + i) * Math.PI * 2;
        const r0 = radius * (0.15 + hash(index * 10 + i + 30) * 0.6);
        context.beginPath();
        context.arc(x + Math.cos(a) * r0, y + Math.sin(a) * r0, radius * (0.1 + hash(i + 3) * 0.12), 0, Math.PI * 2);
        context.fill();
      }
    } else if (world.kind === 'ice') {
      context.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      context.lineWidth = 1.5;
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2 + hash(index + i) * 0.5;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x + Math.cos(a) * radius, y + Math.sin(a) * radius);
        context.stroke();
      }
      context.fillStyle = 'rgba(255, 255, 255, 0.75)';
      context.beginPath();
      context.arc(x - radius * 0.3, y - radius * 0.35, radius * 0.16, 0, Math.PI * 2);
      context.fill();
    } else if (world.kind === 'station') {
      context.strokeStyle = '#e8e2d0';
      context.lineWidth = 4;
      context.beginPath();
      context.arc(x, y, radius * 0.62, 0, Math.PI * 2);
      context.stroke();
      context.lineWidth = 3;
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2 + elapsed * 0.15;
        context.beginPath();
        context.moveTo(x + Math.cos(a) * radius * 0.2, y + Math.sin(a) * radius * 0.2);
        context.lineTo(x + Math.cos(a) * radius * 0.95, y + Math.sin(a) * radius * 0.95);
        context.stroke();
      }
      const blink = Math.floor(elapsed * 2) % 2 === 0;
      context.fillStyle = blink ? '#ff5d5d' : '#7a2020';
      context.beginPath();
      context.arc(x, y - radius * 0.62, 3.5, 0, Math.PI * 2);
      context.fill();
    } else if (world.kind === 'gate') {
      context.strokeStyle = 'rgba(220, 205, 255, 0.9)';
      context.lineWidth = 5;
      context.beginPath();
      context.arc(x, y, radius * 0.8, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = 'rgba(155, 143, 208, 0.7)';
      context.lineWidth = 2;
      for (let i = 0; i < 3; i += 1) {
        context.beginPath();
        context.arc(x, y, radius * (0.3 + i * 0.18), elapsed * 0.4 + i, elapsed * 0.4 + i + Math.PI * 1.2);
        context.stroke();
      }
    }
    context.restore();

    // Name tag under the world, plus a marker once it is charted.
    context.textBaseline = 'alphabetic';
    text(world.name, x, y + radius + 22, 17, world.charted ? PALETTE.gold : PALETTE.text, 'center', '600 ');
    if (world.charted) text('✓ CHARTED', x, y + radius + 42, 13, PALETTE.gold, 'center');
    else if (world.scanned) text('SCANNED', x, y + radius + 42, 13, PALETTE.scan, 'center');
  }

  function drawHarbor(elapsed) {
    const { x, y, radius } = HARBOR;
    context.strokeStyle = '#c9d4ea';
    context.lineWidth = 4;
    context.beginPath();
    context.arc(x, y, radius * 0.55, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = '#2b3a5e';
    context.beginPath();
    context.arc(x, y, radius * 0.55, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#8fa3cc';
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(x - radius, y);
    context.lineTo(x + radius, y);
    context.stroke();
    context.fillStyle = '#f2c94c';
    context.beginPath();
    context.arc(x - radius, y, 5, 0, Math.PI * 2);
    context.arc(x + radius, y, 5, 0, Math.PI * 2);
    context.fill();
    const blink = Math.floor(elapsed * 2) % 2 === 0;
    context.fillStyle = blink ? '#7ee081' : '#2c5a2e';
    context.beginPath();
    context.arc(x, y, 5, 0, Math.PI * 2);
    context.fill();
    context.textBaseline = 'alphabetic';
    text(HARBOR.name, x, y + radius + 22, 17, PALETTE.text, 'center', '600 ');
    text('HOME · REFUEL', x, y + radius + 42, 13, PALETTE.scan, 'center');
  }

  function drawAsteroids(state) {
    for (const rock of state.asteroids) {
      context.fillStyle = '#6d7486';
      context.strokeStyle = '#3a4054';
      context.lineWidth = 2;
      context.beginPath();
      for (let i = 0; i < rock.corners; i += 1) {
        const a = rock.angle + (i / rock.corners) * Math.PI * 2;
        const r = rock.radius * rock.bumps[i];
        const px = rock.x + Math.cos(a) * r;
        const py = rock.y + Math.sin(a) * r;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.stroke();
    }
  }

  function drawShip(state) {
    const ship = state.ship;
    if (ship.invulnerable > 0 && Math.floor(ship.invulnerable * 10) % 2 === 0) return;
    const sx = ship.x;
    const sy = ship.y;
    context.save();
    context.translate(sx, sy);
    context.rotate(ship.angle);
    if (ship.thrusting) {
      const flick = 12 + 8 * Math.abs(Math.sin(state.elapsed * 31));
      context.fillStyle = '#ff9a3c';
      context.beginPath();
      context.moveTo(-11, 5);
      context.lineTo(-11 - flick, 0);
      context.lineTo(-11, -5);
      context.closePath();
      context.fill();
    }
    context.fillStyle = PALETTE.ship;
    context.strokeStyle = PALETTE.shipAccent;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(18, 0);
    context.lineTo(-11, 10);
    context.lineTo(-6, 0);
    context.lineTo(-11, -10);
    context.closePath();
    context.fill();
    context.stroke();
    context.fillStyle = PALETTE.shipAccent;
    context.beginPath();
    context.arc(4, 0, 3.5, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawNavLine(state) {
    const target = state.navTarget;
    if (!target) return;
    const ship = state.ship;
    context.strokeStyle = 'rgba(242, 201, 76, 0.55)';
    context.lineWidth = 2;
    context.setLineDash([10, 8]);
    context.beginPath();
    context.moveTo(ship.x, ship.y);
    context.lineTo(target.x, target.y);
    context.stroke();
    context.setLineDash([]);
    context.strokeStyle = PALETTE.target;
    context.beginPath();
    context.arc(target.x, target.y, target.radius + 12, 0, Math.PI * 2);
    context.stroke();
  }

  /** The gold target label, drawn in screen space after the world is painted. */
  function drawTargetLabel(state) {
    const target = state.navTarget;
    if (!target) return;
    const dist = Math.round(Math.hypot(target.x - state.ship.x, target.y - state.ship.y));
    text(`TARGET ${target.name} · ${dist}u`, VIEW.width / 2, 84, 18, PALETTE.target, 'center', '600 ');
  }

  function drawScanRing(state) {
    const scan = state.scan;
    if (!scan) return;
    const { world } = scan;
    const wx = world.x;
    const wy = world.y;
    context.strokeStyle = PALETTE.scan;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(wx, wy, world.radius + 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * scan.progress);
    context.stroke();
    context.fillStyle = PALETTE.scan;
    text('SCANNING…', wx, wy - world.radius - 14, 16, PALETTE.scan, 'center', '600 ');
  }

  function drawPrompts(state) {
    const ship = state.ship;
    const sx = ship.x;
    const sy = ship.y;
    let line = 0;
    if (state.dockPrompt) {
      const name = state.dockPrompt.id === HARBOR.id ? HARBOR.name : state.dockPrompt.name;
      text(`SPACE — DOCK ${name}`, sx, sy - 44 - line * 24, 18, PALETTE.gold, 'center', '700 ');
      line += 1;
    }
    if (state.scanPrompt) {
      text(`E — SCAN ${state.scanPrompt.name}`, sx, sy - 44 - line * 24, 18, PALETTE.scan, 'center', '700 ');
    }
  }

  function drawHud(state, muted) {
    context.fillStyle = 'rgba(5, 8, 18, 0.72)';
    context.fillRect(0, 0, VIEW.width, 58);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, 58, VIEW.width, 1);
    context.textBaseline = 'alphabetic';

    text('FUEL', 18, 24, 14, PALETTE.muted, 'left', '600 ');
    bar(18, 30, 150, 12, state.fuel / 100, state.fuel < 20 ? PALETTE.danger : PALETTE.fuel, '#1c2740');
    text(String(Math.ceil(state.fuel)), 174, 42, 16, state.fuel < 20 ? PALETTE.danger : PALETTE.text, 'left', '600 ');

    text('HULL', 218, 24, 14, PALETTE.muted, 'left', '600 ');
    bar(218, 30, 110, 12, state.hull / 100, PALETTE.hull, '#1c2740');
    text(`${Math.ceil(state.hull)}%`, 334, 42, 16, PALETTE.text, 'left', '600 ');

    text(`CREDITS ${state.credits.toLocaleString('en-US')} cr`, 500, 38, 20, PALETTE.gold, 'center', '700 ');
    text(`TIME ${clockText(state.timeLeft)}`, 660, 38, 20, state.timeLeft < 60 ? PALETTE.danger : PALETTE.text, 'center', '700 ');
    text(`CHARTED ${state.charted}/6`, 820, 38, 20, PALETTE.text, 'center', '700 ');
    text(`ARTIFACTS ${state.artifacts}/3`, 980, 38, 20, state.artifacts === 3 ? PALETTE.gold : PALETTE.text, 'center', '700 ');

    context.fillStyle = 'rgba(28, 39, 64, 0.9)';
    context.fillRect(VIEW.width - 88, 12, 70, 34);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(VIEW.width - 88, 12, 70, 34);
    text(muted ? 'MUTED ✕' : 'SOUND ♪', VIEW.width - 53, 35, 13, PALETTE.muted, 'center', '600 ');
  }

  function drawLog(state) {
    const x = 16;
    const y = VIEW.height - 178;
    const w = 470;
    const h = 142;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x, y, w, h);
    text('DISCOVERY LOG', x + 14, y + 22, 14, PALETTE.muted, 'left', '700 ');
    context.textBaseline = 'alphabetic';
    const lines = state.log.slice(-5);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const alpha = 0.55 + (0.45 * (i + 1)) / lines.length;
      context.globalAlpha = alpha;
      text(`${line.stamp}  ${line.text}`, x + 14, y + 46 + i * 20, 14, PALETTE.log, 'left');
    }
    context.globalAlpha = 1;
  }

  function drawMinimap(state) {
    const w = 210;
    const h = 140;
    const x = VIEW.width - w - 16;
    const y = VIEW.height - h - 16;
    const scale = Math.min(w / WORLD.width, h / WORLD.height);
    const ox = x + (w - WORLD.width * scale) / 2;
    const oy = y + (h - WORLD.height * scale) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x, y, w, h);
    text('MAP', x + 10, y + 18, 12, PALETTE.muted, 'left', '700 ');
    for (const world of state.worlds) {
      context.fillStyle = world.charted ? PALETTE.gold : world.color;
      context.beginPath();
      context.arc(ox + world.x * scale, oy + world.y * scale, world.charted ? 4 : 3.5, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = '#7ee0d2';
    context.fillRect(ox + HARBOR.x * scale - 3, oy + HARBOR.y * scale - 3, 6, 6);
    context.fillStyle = PALETTE.ship;
    context.save();
    context.translate(ox + state.ship.x * scale, oy + state.ship.y * scale);
    context.rotate(state.ship.angle);
    context.beginPath();
    context.moveTo(6, 0);
    context.lineTo(-4, 3.5);
    context.lineTo(-4, -3.5);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawBanner(state) {
    const banner = state.banner;
    if (!banner) return;
    const fade = Math.min(1, banner.left / 0.5);
    context.globalAlpha = fade;
    context.fillStyle = 'rgba(5, 8, 18, 0.78)';
    const w = 640;
    const h = 92;
    const x = (VIEW.width - w) / 2;
    const y = 108;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.gold;
    context.strokeRect(x, y, w, h);
    text(banner.text, VIEW.width / 2, y + 42, 30, PALETTE.gold, 'center', '800 ');
    text(banner.sub, VIEW.width / 2, y + 72, 17, PALETTE.text, 'center');
    context.globalAlpha = 1;
  }

  function drawHints() {
    text('W/↑ thrust · A/D steer · S brake · E scan · SPACE dock · P pause · M mute · Click a world to target it', VIEW.width / 2, VIEW.height - 14, 14, PALETTE.dim, 'center');
  }

  function button(id, label, x, y, w, h, primary) {
    context.fillStyle = primary ? PALETTE.gold : 'rgba(28, 39, 64, 0.9)';
    context.fillRect(x, y, w, h);
    context.strokeStyle = primary ? '#c9a227' : PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    text(label, x + w / 2, y + h / 2 + 8, 22, primary ? '#14100a' : PALETTE.text, 'center', '700 ');
    return { id, x, y, w, h };
  }

  function drawPanel(title, lines, prompt, buttons) {
    const width = 780;
    const height = 150 + lines.length * 32 + (buttons ? 86 : 46);
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = 'rgba(5, 8, 18, 0.66)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    context.textBaseline = 'alphabetic';
    text(title, VIEW.width / 2, y + 64, 40, PALETTE.gold, 'center', '800 ');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], VIEW.width / 2, y + 116 + i * 32, 19, PALETTE.muted, 'center');
    }
    const regions = [];
    if (buttons) {
      const total = buttons.reduce((sum, b) => sum + b.w + 20, -20);
      let bx = VIEW.width / 2 - total / 2;
      for (const b of buttons) {
        regions.push(button(b.id, b.label, bx, y + height - 74, b.w, 54, b.primary));
        bx += b.w + 20;
      }
    } else if (prompt) {
      text(prompt, VIEW.width / 2, y + height - 34, 20, PALETTE.gold, 'center');
    }
    return regions;
  }

  const TITLE_LINES = [
    'Chart six dead worlds. Recover three alien artifacts. Come home.',
    'Scan a world to learn what it hides — then dock to salvage it.',
    'Fuel burns when you thrust. The clock never stops. The belt bites.',
  ];
  const HOWTO_LINES = [
    'GOAL — Chart all 6 worlds, recover 3 artifacts, dock at Harbor Station before 6:00 runs out.',
    'FLY — W / ↑ thrust · A / D steer · S brake. Drift is real: plan your burns.',
    'SCAN — Press E near a world (430u). A scan reveals its resource — and hidden caches.',
    'DOCK — Press SPACE inside a world’s ring to salvage it. Docking also tops up fuel.',
    'SURVIVE — Asteroids cost 12 hull. Empty tanks or an empty clock end the contract.',
    'TARGET — Click any world to mark it; the gold line shows the way. M mutes the sound.',
  ];

  /** Paint one frame and return this screen's clickable regions (logical coords). */
  function draw(state, screen, best, muted) {
    // Camera: Harbor and the parked ship sit left of the title panel on the
    // title, so the backdrop shows the game instead of empty space; follow the
    // ship everywhere else.
    if (screen === SCREEN_TITLE || screen === SCREEN_HOWTO) {
      camera.x = Math.max(0, Math.min(WORLD.width - VIEW.width, 270 + Math.sin(state.elapsed * 0.05) * 40));
      camera.y = Math.max(0, Math.min(WORLD.height - VIEW.height, 676));
    } else {
      camera.x = Math.max(0, Math.min(WORLD.width - VIEW.width, state.ship.x - VIEW.width / 2));
      camera.y = Math.max(0, Math.min(WORLD.height - VIEW.height, state.ship.y - VIEW.height / 2));
    }

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.fillStyle = PALETTE.space;
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    drawSkyStars(state.elapsed);

    context.save();
    context.translate(-camera.x, -camera.y);
    drawWorldStars(state);
    drawComet(state);
    for (const world of state.worlds) {
      context.strokeStyle = 'rgba(232, 238, 252, 0.14)';
      context.lineWidth = 1.5;
      context.setLineDash([6, 8]);
      context.beginPath();
      context.arc(world.x, world.y, dockRangeOf(world), 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
    }
    state.worlds.forEach((world, index) => drawWorldBody(world, index, state.elapsed));
    drawHarbor(state.elapsed);
    drawAsteroids(state);
    drawShip(state);
    drawNavLine(state);
    drawScanRing(state);
    drawPrompts(state);
    context.restore();
    drawTargetLabel(state);

    if (screen === SCREEN_TITLE) {
      const regions = drawPanel('STARLIGHT SALVAGE', TITLE_LINES, null, [
        { id: 'play', label: '▶  LAUNCH', w: 220, primary: true },
        { id: 'howto', label: 'HOW TO PLAY', w: 220, primary: false },
      ]);
      text(`Best haul: ${best.toLocaleString('en-US')} cr`, VIEW.width / 2, VIEW.height / 2 + 188, 17, PALETTE.muted, 'center');
      text('W/↑ thrust · A/D steer · E scan · SPACE dock · P pause · M mute', VIEW.width / 2, VIEW.height / 2 + 216, 15, PALETTE.dim, 'center');
      return regions;
    }

    drawHud(state, muted);
    drawLog(state);
    drawMinimap(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawBanner(state);

    if (screen === SCREEN_PLAY) {
      drawHints();
      return [{ id: 'mute', x: VIEW.width - 88, y: 12, w: 70, h: 34 }];
    }
    if (screen === SCREEN_HOWTO) {
      return drawPanel('HOW TO PLAY', HOWTO_LINES, null, [
        { id: 'back', label: '◀  BACK', w: 200, primary: true },
      ]);
    }
    if (screen === SCREEN_PAUSED) {
      return drawPanel('PAUSED', ['The Reach waits. Your fuel does not — but the clock is stopped.'], 'Press P to resume', null);
    }
    // Over: win or lose, with the haul.
    const won = state.outcome === 'win';
    const title = won ? 'CONTRACT COMPLETE' : state.outcomeReason === 'adrift' ? 'ADRIFT' : state.outcomeReason === 'hull' ? 'HULL BREACH' : 'CONTRACT EXPIRED';
    const lines = [
      won ? 'All six worlds charted. All three artifacts home. The Reach is yours.' : state.outcomeReason === 'adrift' ? 'The tanks ran dry far from Harbor.' : state.outcomeReason === 'hull' ? 'The belt took the Kestrel apart.' : 'The window closed with the work undone.',
      `Credits banked: ${state.credits.toLocaleString('en-US')} cr   ·   Worlds charted: ${state.charted}/6   ·   Artifacts: ${state.artifacts}/3`,
      `Time left: ${clockText(state.timeLeft)}   ·   Hull: ${Math.ceil(state.hull)}%   ·   Best haul: ${best.toLocaleString('en-US')} cr`,
    ];
    return drawPanel(title, lines, null, [
      { id: 'again', label: '↻  FLY AGAIN', w: 220, primary: true },
    ]);
  }

  /** Map a canvas-relative CSS-pixel click to logical 1280x720 coordinates. */
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) * (canvas.width / rect.width) - view.x) / view.scale,
      y: ((clientY - rect.top) * (canvas.height / rect.height) - view.y) / view.scale,
    };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toLogical, view, camera };
}
