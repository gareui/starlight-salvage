// Every tuning number, colour and place in one place. The playfield is a fixed
// 1280x720 logical view; the world itself is a much larger star map (WORLD) and the
// camera follows the ship, so no rule below depends on the window size.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 3400, height: 2400 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Mission clock: 6 minutes on the clock from launch to contract close. */
export const MISSION_TIME = 360;

export const SHIP = {
  radius: 13,
  /** Thrust acceleration, units per second squared. */
  accel: 210,
  /** Turn rate, radians per second. */
  turnRate: 3.4,
  /** How hard the brake (S / down) slows the ship. */
  brake: 320,
  /** Soft top speed; drag keeps the ship under it. */
  maxSpeed: 320,
  /** Light drag so the drift is visible but the ship stays controllable. */
  drag: 0.1,
};

export const FUEL = {
  start: 100,
  max: 100,
  /** Fuel burned per second of thrust. */
  thrustPerSecond: 4,
  /** Fuel a scan costs. */
  scanCost: 2,
  /** Salvaged propellant a docked world yields. */
  dockBonus: 10,
};

export const HULL = { start: 100, max: 100, asteroidHit: 12 };

/** How close the ship must be to scan a world, and how long a scan takes. */
export const SCAN = { range: 430, seconds: 2 };

/** Gravity: a world pulls the ship inside this radius, up to GRAVITY_PULL. */
export const GRAVITY = { range: 520, pull: 55 };

export const SCORE = {
  artifactBonus: 150,
  /** Credits per second left on the clock when the contract closes. */
  timeBonusPerSecond: 2,
};

/** The six chartable worlds. Docking one charts it and salvages its resource;
 * three of them hide an alien artifact (Hollow's is a deep cache: scan first). */
export const WORLD_DEFS = [
  {
    id: 'ember', name: 'EMBER', kind: 'lava', x: 1150, y: 470, radius: 54,
    color: '#e2583e', dark: '#7e2418', resource: 'Titanium', credits: 220, artifact: false,
    blurb: 'A lava world, still cooling from its birth.',
  },
  {
    id: 'tide', name: 'TIDE', kind: 'ocean', x: 1980, y: 380, radius: 62,
    color: '#3f8fd2', dark: '#17456e', resource: 'Brine ice', credits: 180, artifact: false,
    blurb: 'One ocean, no shore, and ice worth selling.',
  },
  {
    id: 'hollow', name: 'HOLLOW', kind: 'mine', x: 2680, y: 720, radius: 48,
    color: '#b08d57', dark: '#5d4423', resource: 'Nickel ore', credits: 200, artifact: true, artifactHidden: true,
    blurb: 'A mined-out rock. Something glints deep below.',
  },
  {
    id: 'glimmer', name: 'GLIMMER', kind: 'ice', x: 2980, y: 1520, radius: 58,
    color: '#a8d8e8', dark: '#4a7d92', resource: 'Star crystals', credits: 260, artifact: false,
    blurb: 'Crystals grow here like frost on a window.',
  },
  {
    id: 'vigil', name: 'VIGIL', kind: 'station', x: 2320, y: 1980, radius: 44,
    color: '#c9a86a', dark: '#6e5626', resource: 'Old salvage', credits: 120, artifact: true,
    blurb: 'A derelict station, crew long gone, cargo intact.',
  },
  {
    id: 'pale-gate', name: 'PALE GATE', kind: 'gate', x: 1120, y: 1980, radius: 66,
    color: '#9b8fd0', dark: '#4a3f7d', resource: 'Gate relics', credits: 300, artifact: true,
    blurb: 'Nobody built the gate. Nobody admits it either.',
  },
];

/** Home base: docking here refuels the ship; docking here with the contract done wins. */
export const HARBOR = { id: 'harbor', name: 'HARBOR STATION', x: 420, y: 1200, radius: 46 };

/** The asteroid belt: a diagonal band of drifting rocks between Hollow and Glimmer. */
export const BELT = { cx: 2600, cy: 1350, rx: 720, ry: 430, count: 20, scattered: 6 };

/** One comet crosses the map on a fixed diagonal, over and over. */
export const COMET = { period: 50, x0: 3450, y0: 150, x1: -50, y1: 2250 };

export const PALETTE = {
  backdrop: '#05070f',
  space: '#0a0e1e',
  panel: 'rgba(10, 16, 32, 0.82)',
  panelEdge: '#2b3a5e',
  text: '#e8eefc',
  muted: '#93a1c0',
  dim: '#5c6b8c',
  gold: '#f2c94c',
  fuel: '#4fc3f7',
  hull: '#7ee081',
  danger: '#e5534b',
  ship: '#f4f6fb',
  shipAccent: '#ff8c42',
  log: '#b9c6e4',
  target: '#f2c94c',
  scan: '#7ee0d2',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best credits are kept between visits (this browser only). */
export const BEST_KEY = 'starlight-salvage.best';
