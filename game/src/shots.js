// The screenshot scenes behind ?shot=start|play|scan|end. Each one plays the real
// rules forward from a fresh world, steered by a simple autopilot (point at the next
// uncharted world, burn when lined up, brake to arrive slow, scan before docking,
// run for Harbor when the tanks get low), so the frame is what a real game looks
// like and the same seed always gives the same frame.
import { HARBOR, SCAN, STEP } from './config.js';
import { EVENT_LOSE, EVENT_SCAN, EVENT_WIN, dockRangeOf } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const SCAN_PREROLL_SECONDS = 20;
const SCAN_LIMIT_SECONDS = 300;
const END_LIMIT_SECONDS = 600;
/** Refuel at Harbor once the tanks fall this low — early enough that the long
 * legs home never strand the ship. */
const LOW_FUEL = 55;

function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/** The next place to fly to: Harbor when the tanks are low or the contract is done. */
function pickTarget(state) {
  const ship = state.ship;
  const harborDist = Math.hypot(HARBOR.x - ship.x, HARBOR.y - ship.y);
  const done = state.charted === state.worlds.length && state.artifacts === 3;
  if (done) return HARBOR;
  if (state.fuel < LOW_FUEL && harborDist > dockRangeOf(HARBOR)) return HARBOR;
  let best = null;
  let bestDist = Infinity;
  for (const world of state.worlds) {
    if (world.charted) continue;
    const dist = Math.hypot(world.x - ship.x, world.y - ship.y);
    if (dist < bestDist) {
      best = world;
      bestDist = dist;
    }
  }
  if (best !== null) return best;
  // Everything charted but an artifact still missing (Hollow's deep cache):
  // go back to the world holding it.
  for (const world of state.worlds) {
    if (world.artifact && !world.artifactTaken) return world;
  }
  return HARBOR;
}

/** The nearest rock close ahead of the ship, or null. */
function rockAhead(state) {
  const ship = state.ship;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed < 30) return null;
  const vx = ship.vx / speed;
  const vy = ship.vy / speed;
  let best = null;
  let bestDist = Infinity;
  for (const rock of state.asteroids) {
    const dx = rock.x - ship.x;
    const dy = rock.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 200 || dist >= bestDist) continue;
    if ((dx * vx + dy * vy) / dist < 0.5) continue;
    best = rock;
    bestDist = dist;
  }
  return best;
}

/**
 * One step of control for the staged scenes. It never touches the screen; it just
 * flies the ship by the same rules a player has.
 */
export function autopilot(state) {
  const ship = state.ship;
  const control = { turn: 0, thrust: false, brake: false, scan: false, dock: false };
  if (state.outcome !== null) return control;

  // Hold still while a scan runs: drifting out of range would cancel it.
  if (state.scan !== null) {
    control.brake = true;
    return control;
  }

  const target = pickTarget(state);
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  const range = dockRangeOf(target);

  // Scan an unscanned world as soon as it is in range, before docking.
  if (target.id !== HARBOR.id && !target.scanned && dist < SCAN.range - 20) {
    control.scan = true;
    control.brake = true;
    return control;
  }
  // Dock once inside the ring (never dock Hollow before its cache is revealed).
  if (dist < range - 4) {
    if (target.id === HARBOR.id || target.scanned || !target.artifactHidden) {
      control.dock = true;
      control.brake = true;
      return control;
    }
  }

  // Dodge the rock ahead, if one is close: turn away from it and push past.
  const rock = rockAhead(state);
  if (rock !== null) {
    const rockAngle = Math.atan2(rock.y - ship.y, rock.x - ship.x);
    const diff = wrapAngle(rockAngle - ship.angle);
    if (Math.abs(diff) < 1.2) {
      control.turn = diff > 0 ? -1 : 1;
      control.thrust = true;
      return control;
    }
  }

  const wantAngle = Math.atan2(dy, dx);
  const angleDiff = wrapAngle(wantAngle - ship.angle);
  control.turn = clamp(angleDiff * 2.5, -1, 1);
  // Arrive slow: cap the speed by the distance left to the ring, so the ship
  // brakes early instead of screaming past its target and circling back.
  const arrive = Math.max(60, Math.min(300, (dist - range) * 0.9));
  if (speed > arrive) {
    control.brake = true;
  } else if (Math.abs(angleDiff) < 0.5 && speed < arrive * 0.85) {
    control.thrust = true;
  }
  return control;
}

/**
 * Set `world` to the named scene (start, play, scan or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'scan' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { turn: 0, thrust: false, brake: false, scan: false, dock: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }

  if (name === 'scan') {
    // Fly a while first, so the frame shows a game already under way — credits,
    // charted worlds and a full log — then catch the next scan as it lands.
    for (let index = 0; index < SCAN_PREROLL_SECONDS / STEP; index += 1) {
      const events = world.step(STEP, autopilot(world.state), false);
      if (events & (EVENT_WIN | EVENT_LOSE)) break;
    }
    for (let index = 0; index < SCAN_LIMIT_SECONDS / STEP; index += 1) {
      const events = world.step(STEP, autopilot(world.state), false);
      if (events & EVENT_SCAN) break;
      if (events & (EVENT_WIN | EVENT_LOSE)) break;
    }
    // Let the discovery banner land before the shutter.
    for (let index = 0; index < 0.4 / STEP; index += 1) {
      world.step(STEP, { turn: 0, thrust: false, brake: true, scan: false, dock: false }, false);
    }
    return { screen: SCREEN_PLAY, best: world.state.credits };
  }

  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    const events = world.step(STEP, autopilot(world.state), false);
    if (events & (EVENT_WIN | EVENT_LOSE)) break;
  }
  const over = world.state.outcome !== null;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.credits };
}
