// The ship's physics only: rotate, thrust, brake, drift and the gentle pull of
// nearby worlds. It knows nothing about screens, scans or scores — world.js decides
// those and calls this to move the ship.
import { FUEL, GRAVITY, HARBOR, SHIP, WORLD } from './config.js';

/**
 * One fixed step of ship motion. `control` is { turn (-1..1), thrust, brake }.
 * Returns true while the main engine is burning (for sound and the flame).
 */
export function stepShip(state, control, dt) {
  const ship = state.ship;
  ship.angle += control.turn * SHIP.turnRate * dt;

  let burning = false;
  if (control.thrust && state.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * SHIP.accel * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.accel * dt;
    state.fuel = Math.max(0, state.fuel - FUEL.thrustPerSecond * dt);
    burning = true;
  }
  if (control.brake) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 0) {
      const cut = Math.min(speed, SHIP.brake * dt);
      ship.vx -= (ship.vx / speed) * cut;
      ship.vy -= (ship.vy / speed) * cut;
    }
  }

  // Gravity: every world tugs the ship inside its reach, harder up close.
  for (const world of state.worlds) {
    const dx = world.x - ship.x;
    const dy = world.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0 && dist < GRAVITY.range) {
      const pull = GRAVITY.pull * (1 - dist / GRAVITY.range);
      ship.vx += (dx / dist) * pull * dt;
      ship.vy += (dy / dist) * pull * dt;
    }
  }

  // Light drag: the drift stays visible, the ship never runs away on its own.
  const drag = Math.exp(-SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;

  // Soft top speed.
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // The map has edges: bounce off them softly instead of leaving the system.
  if (ship.x < SHIP.radius) { ship.x = SHIP.radius; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD.width - SHIP.radius) { ship.x = WORLD.width - SHIP.radius; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < SHIP.radius) { ship.y = SHIP.radius; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD.height - SHIP.radius) { ship.y = WORLD.height - SHIP.radius; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // Worlds are solid: push the ship out of one it drifts into, and kill the
  // speed that carried it there, so a landing is a bump and not a trap.
  for (const body of [...state.worlds, HARBOR]) {
    const dx = ship.x - body.x;
    const dy = ship.y - body.y;
    const dist = Math.hypot(dx, dy);
    const min = body.radius + SHIP.radius;
    if (dist > 0 && dist < min) {
      ship.x = body.x + (dx / dist) * min;
      ship.y = body.y + (dy / dist) * min;
      const into = (ship.vx * dx + ship.vy * dy) / dist;
      if (into < 0) {
        ship.vx -= (dx / dist) * into * 1.4;
        ship.vy -= (dy / dist) * into * 1.4;
      }
    }
  }

  ship.thrusting = burning;
  if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);
  return burning;
}
