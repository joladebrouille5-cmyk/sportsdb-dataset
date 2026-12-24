export interface Rng {
  seed: number;
  next(): number;
  /** Integer in [min, max], both ends included. */
  int(min: number, max: number): number;
  chance(p: number): boolean;
  pick<T>(a: readonly T[]): T;
  weighted<T>(a: readonly T[], w: (t: T) => number): T;
  shuffle<T>(a: readonly T[]): T[];
  normal(mean?: number, sd?: number): number;
  /** Knuth's method: fine for the small means the game uses. */
  poisson(mean: number): number;
  /** Independent stream seeded from this seed and a label; does not advance this one. */
  fork(label: string): Rng;
}

/** Hashes the parts (joined with a separator) into an unsigned 32-bit integer (FNV-1a). */
export function hashSeed(...parts: (string | number)[]): number {
  const text = parts.join("\u001f");
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function makeRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng: Rng = {
    seed,
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    chance: (p) => next() < p,
    pick: (a) => {
      if (a.length === 0) throw new Error("pick: tableau vide");
      return a[Math.floor(next() * a.length)]!;
    },
    weighted: (a, w) => {
      if (a.length === 0) throw new Error("weighted: tableau vide");
      const total = a.reduce((sum, t) => sum + w(t), 0);
      if (!(total > 0)) throw new Error("weighted: poids total nul");
      let r = next() * total;
      for (const t of a) {
        r -= w(t);
        if (r < 0) return t;
      }
      return a[a.length - 1]!;
    },
    shuffle: (a) => {
      const out = [...a];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j]!, out[i]!];
      }
      return out;
    },
    normal: (mean = 0, sd = 1) => {
      const u = 1 - next(); // in (0, 1]
      const v = next();
      return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    poisson: (mean) => {
      const limit = Math.exp(-mean);
      let k = 0;
      let p = next();
      while (p > limit) {
        k++;
        p *= next();
      }
      return k;
    },
    fork: (label) => makeRng(hashSeed(seed, label)),
  };
  return rng;
}
