// Seeded randomness for EMBERTHREAD. Every maze, ember and warden patrol is
// derived from one integer seed, so a run can be replayed exactly with ?seed=.

/** Hash a string or number into a 32-bit unsigned integer. */
export function hashSeed(value) {
  const text = String(value);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A small fast PRNG (mulberry32) with the helpers maze generation wants. */
export function makeRng(seed) {
  let state = hashSeed(seed) || 1;
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    /** Float in [min, max). */
    range(min, max) {
      return min + next() * (max - min);
    },
    /** Integer in [min, max] inclusive. */
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    /** True with the given probability. */
    chance(p) {
      return next() < p;
    },
    /** A random element of a non-empty array. */
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
    /** In-place Fisher-Yates shuffle; returns the same array. */
    shuffle(items) {
      for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
      }
      return items;
    },
  };
}

/** Read an integer query parameter, or return the fallback. */
export function queryInt(params, name, fallback) {
  const raw = params.get(name);
  if (raw === null) return fallback;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) ? value : fallback;
}
