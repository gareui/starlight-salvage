// The whole game state in one object, built fresh per run: the ship, the six worlds
// with their runtime flags, the asteroids, the starfield, the discovery log and the
// mission timers. No drawing and no browser in here; the rules in world.js advance it.
import { BELT, FUEL, HARBOR, HULL, MISSION_TIME, WORLD, WORLD_DEFS } from './config.js';
import { randomRange } from './random.js';

/** How many log lines the panel keeps. */
export const LOG_KEEP = 6;

/** How long a discovery banner stays on screen, in seconds. */
export const BANNER_SECONDS = 2.8;

function makeStars(random, count, layer) {
  const stars = [];
  for (let index = 0; index < count; index += 1) {
    stars.push({
      x: random() * WORLD.width,
      y: random() * WORLD.height,
      size: 0.6 + random() * (layer === 0 ? 1.0 : layer === 1 ? 1.6 : 2.4),
      twinkle: random() * Math.PI * 2,
      layer,
    });
  }
  return stars;
}

function makeAsteroids(random) {
  const rocks = [];
  for (let index = 0; index < BELT.count; index += 1) {
    // A point inside the belt's ellipse, rejected until it lands in the ring.
    let x = 0;
    let y = 0;
    let tries = 0;
    do {
      const angle = random() * Math.PI * 2;
      const stretch = 0.35 + random() * 0.65;
      x = BELT.cx + Math.cos(angle) * BELT.rx * stretch;
      y = BELT.cy + Math.sin(angle) * BELT.ry * stretch;
      tries += 1;
    } while ((x < 2350 || x > 3150 || y < 950 || y > 1750) && tries < 12);
    const corners = 6 + Math.floor(random() * 4);
    const bumps = [];
    for (let c = 0; c < corners; c += 1) bumps.push(0.72 + random() * 0.5);
    rocks.push({
      x, y,
      radius: 10 + random() * 17,
      vx: randomRange(random, -22, 22),
      vy: randomRange(random, -16, 16),
      spin: randomRange(random, -0.5, 0.5),
      angle: random() * Math.PI * 2,
      corners, bumps,
    });
  }
  for (let index = 0; index < BELT.scattered; index += 1) {
    const corners = 6 + Math.floor(random() * 4);
    const bumps = [];
    for (let c = 0; c < corners; c += 1) bumps.push(0.72 + random() * 0.5);
    rocks.push({
      x: randomRange(random, 500, 3200),
      y: randomRange(random, 250, 2150),
      radius: 9 + random() * 12,
      vx: randomRange(random, -18, 18),
      vy: randomRange(random, -14, 14),
      spin: randomRange(random, -0.5, 0.5),
      angle: random() * Math.PI * 2,
      corners, bumps,
    });
  }
  return rocks;
}

/** A fresh state: ship parked at Harbor, nothing charted, clock full. */
export function createGameState(random) {
  const worlds = WORLD_DEFS.map((def) => ({
    ...def,
    scanned: false,
    charted: false,
    collected: false,
    artifactTaken: false,
    cacheRevealed: false,
  }));
  const state = {
    ship: {
      x: HARBOR.x, y: HARBOR.y + HARBOR.radius + 70,
      vx: 0, vy: 0, angle: -Math.PI / 2, thrusting: false,
      invulnerable: 0,
    },
    worlds,
    asteroids: makeAsteroids(random),
    stars: [...makeStars(random, 170, 0), ...makeStars(random, 110, 1), ...makeStars(random, 60, 2)],
    comet: { t: 0.15 },
    fuel: FUEL.start,
    hull: HULL.start,
    credits: 0,
    artifacts: 0,
    charted: 0,
    timeLeft: MISSION_TIME,
    elapsed: 0,
    scan: null,
    log: [],
    banner: null,
    navTarget: null,
    outcome: null,
    outcomeReason: '',
    dockPrompt: null,
    scanPrompt: null,
  };
  addLog(state, 'Contract accepted. Chart 6 worlds, recover 3 artifacts, come home.');
  return state;
}

/** Mission clock as M:SS. */
export function clockText(seconds) {
  const left = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

/** Mission elapsed time as T+MM:SS, the way the log stamps its lines. */
export function stampText(elapsed) {
  const total = Math.floor(elapsed);
  return `T+${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Add a line to the discovery log, stamped with the mission clock. */
export function addLog(state, text) {
  state.log.push({ stamp: stampText(state.elapsed), text });
  if (state.log.length > LOG_KEEP) state.log.splice(0, state.log.length - LOG_KEEP);
}

/** Raise the big centre banner for a discovery; it fades on its own. */
export function setBanner(state, text, sub) {
  state.banner = { text, sub: sub ?? '', left: BANNER_SECONDS };
}
