export function mulberry32(seed) {
  let state = Number(seed) >>> 0;
  return function nextRandom() {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function rand(rng, min, max) {
  return min + rng() * (max - min);
}

export function pick(rng, items) {
  if (!items.length) return undefined;
  return items[Math.floor(rng() * items.length)];
}

export function chance(rng, probability) {
  return rng() < Math.max(0, Math.min(1, probability));
}
