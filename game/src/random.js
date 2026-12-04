// A small seeded random number generator: the same seed gives the same system,
// which is what makes the screenshot scenes repeatable. A 32-bit integer hash that
// folds its state every call and returns a float in [0, 1).

export function createSeededRandom(seed) {
  let state = seed | 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick a value in [min, max) from a seeded random. */
export function randomRange(random, min, max) {
  return min + random() * (max - min);
}
