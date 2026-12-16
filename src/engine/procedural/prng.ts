/**
 * Deterministic PRNG utilities (mulberry32).
 * Zero Math.random() allowed anywhere in procedural 3D generation.
 */

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(...values: (number | string)[]): number {
  let h = 2166136261 >>> 0;
  for (const val of values) {
    if (typeof val === 'number') {
      const n = Math.floor(val * 1000) >>> 0;
      h ^= n & 0xff;
      h = Math.imul(h, 16777619) >>> 0;
      h ^= (n >>> 8) & 0xff;
      h = Math.imul(h, 16777619) >>> 0;
      h ^= (n >>> 16) & 0xff;
      h = Math.imul(h, 16777619) >>> 0;
    } else {
      for (let i = 0; i < val.length; i++) {
        h ^= val.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
      }
    }
  }
  return h >>> 0;
}

export function createRng(...values: (number | string)[]): Rng {
  return mulberry32(hashSeed(...values));
}

export function rngRange(rng: Rng, min: number, max: number): number {
  return min + (max - min) * rng();
}

export function rngInt(rng: Rng, min: number, max: number): number {
  return Math.floor(rngRange(rng, min, max + 1));
}
