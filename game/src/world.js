// The game's rules and state, with no drawing and no browser in it: the mission
// clock, fuel and hull, scanning and docking, asteroids, the comet, the discovery
// log and the win/lose calls. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react without the world knowing about
// screens or sound. The ship's own motion lives in ship.js.
import { COMET, FUEL, HARBOR, HULL, SCAN, SCORE, SHIP } from './config.js';
import { createGameState, addLog, setBanner } from './state.js';
import { stepShip } from './ship.js';

export const EVENT_SCAN = 1;
export const EVENT_DOCK = 2;
export const EVENT_ARTIFACT = 4;
export const EVENT_HIT = 8;
export const EVENT_WIN = 16;
export const EVENT_LOSE = 32;
export const EVENT_DISCOVERY = 64;

/** How close the ship must be to dock with a world or the Harbor. */
export function dockRangeOf(body) {
  return body.radius + 36;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The nearest unscanned world inside scan range, or null. */
export function scanTarget(state) {
  let best = null;
  let bestDist = Infinity;
  for (const world of state.worlds) {
    if (world.scanned) continue;
    const dist = distance(state.ship.x, state.ship.y, world.x, world.y);
    if (dist < SCAN.range && dist < bestDist) {
      best = world;
      bestDist = dist;
    }
  }
  return best;
}

/** The nearest body (world or Harbor) inside dock range, or null. */
export function dockTarget(state) {
  const ship = state.ship;
  let best = null;
  let bestDist = Infinity;
  for (const body of [...state.worlds, HARBOR]) {
    const dist = distance(ship.x, ship.y, body.x, body.y);
    if (dist < dockRangeOf(body) && dist < bestDist) {
      best = body;
      bestDist = dist;
    }
  }
  return best;
}

export function createWorld(random) {
  const state = createGameState(random);
  let adriftSeconds = 0;
  let cometLogged = false;

  function reset() {
    const fresh = createGameState(random);
    for (const key of Object.keys(fresh)) state[key] = fresh[key];
    adriftSeconds = 0;
    cometLogged = false;
  }

  function lose(reason) {
    state.outcome = 'lose';
    state.outcomeReason = reason;
    if (reason === 'adrift') {
      addLog(state, 'Fuel exhausted — the Kestrel drifts, dark and silent.');
      setBanner(state, 'ADRIFT', 'Out of fuel, out of time, out of luck.');
    } else if (reason === 'hull') {
      addLog(state, 'Hull integrity zero — the Kestrel breaks apart.');
      setBanner(state, 'HULL BREACH', 'The Kestrel did not survive the belt.');
    } else {
      addLog(state, 'Mission clock expired — the contract is void.');
      setBanner(state, 'CONTRACT EXPIRED', 'The window closed with the work undone.');
    }
    return EVENT_LOSE;
  }

  function win() {
    const bonus = Math.floor(state.timeLeft) * SCORE.timeBonusPerSecond;
    state.credits += bonus;
    state.outcome = 'win';
    state.outcomeReason = 'contract';
    addLog(state, `Contract complete — ${bonus} cr time bonus. Welcome home, Rook.`);
    setBanner(state, 'CONTRACT COMPLETE', `${state.credits} credits banked. The Reach is charted.`);
    return EVENT_WIN;
  }

  function finishScan() {
    const scan = state.scan;
    const world = scan.world;
    state.scan = null;
    world.scanned = true;
    let events = EVENT_SCAN;
    if (world.artifactHidden) {
      world.cacheRevealed = true;
      addLog(state, `Scanned ${world.name} — ${world.resource}, ${world.credits} cr. Deep cache detected!`);
      setBanner(state, 'DEEP CACHE DETECTED', `${world.name} hides an artifact. Dock to recover it.`);
      events |= EVENT_DISCOVERY;
    } else if (world.artifact) {
      addLog(state, `Scanned ${world.name} — ${world.resource}, ${world.credits} cr. Artifact signature found!`);
      setBanner(state, 'ARTIFACT SIGNATURE', `${world.name} holds an alien artifact.`);
      events |= EVENT_DISCOVERY;
    } else {
      addLog(state, `Scanned ${world.name} — ${world.resource}, ${world.credits} cr.`);
      setBanner(state, `${world.name} SCANNED`, `${world.resource} · ${world.credits} cr — dock to salvage it.`);
    }
    return events;
  }

  function dockAt(body) {
    let events = EVENT_DOCK;
    if (body.id === HARBOR.id) {
      if (state.charted === state.worlds.length && state.artifacts === 3) return win();
      state.fuel = FUEL.max;
      addLog(state, 'Docked at Harbor Station — tanks full, hull patched.');
      return events;
    }
    const world = body;
    const wasCollected = world.collected;
    if (!wasCollected) {
      world.collected = true;
      world.charted = true;
      state.charted += 1;
      state.credits += world.credits;
      state.fuel = Math.min(FUEL.max, state.fuel + FUEL.dockBonus);
      addLog(state, `Docked ${world.name} — ${world.resource} salvaged, +${world.credits} cr. (${state.charted}/6 charted)`);
    }
    if (world.artifact && !world.artifactTaken) {
      if (world.artifactHidden && !world.cacheRevealed) {
        addLog(state, `Something glints deep below ${world.name} — scan this world first.`);
        return events;
      }
      world.artifactTaken = true;
      state.artifacts += 1;
      state.credits += SCORE.artifactBonus;
      addLog(state, `Artifact recovered on ${world.name}! (${state.artifacts}/3)`);
      setBanner(state, 'ARTIFACT RECOVERED', `${state.artifacts} of 3 alien artifacts secured.`);
      events |= EVENT_ARTIFACT | EVENT_DISCOVERY;
    } else if (wasCollected) {
      addLog(state, `${world.name} is stripped bare — nothing left to salvage.`);
    }
    return events;
  }

  /**
   * One fixed step. `control` is { turn, thrust, brake, scan, dock } with scan/dock
   * as one-shot presses. With `harmless` set (the title screen's backdrop) the
   * rocks drift and the comet crosses, but nothing is timed, spent or lost.
   */
  function step(dt, control, harmless) {
    let events = 0;
    const ship = state.ship;

    // The comet crosses on its own clock, in every mode.
    state.comet.t += dt / COMET.period;
    if (state.comet.t >= 1) state.comet.t -= 1;
    if (!harmless && !cometLogged && state.comet.t < 0.2) {
      cometLogged = true;
      addLog(state, 'Comet K-77 sighted, crossing the Reach.');
    }

    for (const rock of state.asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      if (rock.x < 20 || rock.x > 3380) rock.vx = -rock.vx;
      if (rock.y < 20 || rock.y > 2380) rock.vy = -rock.vy;
    }

    if (state.banner !== null) {
      state.banner.left -= dt;
      if (state.banner.left <= 0) state.banner = null;
    }
    if (harmless) {
      // The backdrop still lives: stars twinkle on the visual clock, nothing else moves.
      state.elapsed += dt;
      return events;
    }
    if (state.outcome !== null) return events;

    state.elapsed += dt;
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      return lose('time');
    }

    // Fuel gone: the ship coasts on what it has. Three seconds of dead drift
    // with no rescue and the mission ends adrift.
    if (state.fuel <= 0) {
      adriftSeconds += dt;
      if (adriftSeconds >= 3) return lose('adrift');
    } else {
      adriftSeconds = 0;
    }

    stepShip(state, control, dt);

    // Scanning: hold still-ish inside range for SCAN.seconds; drift out and it fails.
    if (state.scan !== null) {
      const scan = state.scan;
      const dist = distance(ship.x, ship.y, scan.world.x, scan.world.y);
      if (dist > SCAN.range + 40) {
        state.scan = null;
        addLog(state, 'Scan lost — drifted out of range.');
      } else {
        scan.progress += dt / SCAN.seconds;
        if (scan.progress >= 1) events |= finishScan();
      }
    } else if (control.scan) {
      const target = scanTarget(state);
      if (target !== null) {
        if (state.fuel < FUEL.scanCost) {
          addLog(state, 'Not enough fuel to run a scan.');
        } else {
          state.fuel -= FUEL.scanCost;
          state.scan = { world: target, progress: 0 };
          addLog(state, `Scanning ${target.name}…`);
        }
      }
    }

    if (control.dock) {
      const target = dockTarget(state);
      if (target !== null) {
        if (state.scan !== null) state.scan = null;
        events |= dockAt(target);
        if (events & EVENT_WIN) return events;
      }
    }

    // Prompts for the renderer: what the ship could usefully do from right here.
    // A stripped world offers no dock prompt unless its artifact is still aboard.
    const dockable = dockTarget(state);
    state.dockPrompt = dockable !== null
      && (dockable.id === HARBOR.id || !dockable.collected || (dockable.artifact && !dockable.artifactTaken))
      ? dockable : null;
    state.scanPrompt = state.scan === null ? scanTarget(state) : null;

    // Asteroids: a hit costs hull and throws the ship clear.
    if (ship.invulnerable === 0) {
      for (const rock of state.asteroids) {
        const dist = distance(ship.x, ship.y, rock.x, rock.y);
        if (dist >= rock.radius + SHIP.radius) continue;
        state.hull = Math.max(0, state.hull - HULL.asteroidHit);
        ship.invulnerable = 1.2;
        const push = Math.max(1, dist);
        const nx = (ship.x - rock.x) / push;
        const ny = (ship.y - rock.y) / push;
        ship.x = rock.x + nx * (rock.radius + SHIP.radius + 4);
        ship.y = rock.y + ny * (rock.radius + SHIP.radius + 4);
        const into = ship.vx * nx + ship.vy * ny;
        if (into < 0) {
          ship.vx -= nx * into * 2;
          ship.vy -= ny * into * 2;
        }
        addLog(state, `Asteroid strike! Hull ${state.hull}.`);
        events |= EVENT_HIT;
        if (state.hull <= 0) return lose('hull');
        break;
      }
    }

    return events;
  }

  reset();
  return { state, reset, step };
}
