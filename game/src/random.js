// random.js — one seeded stream for the whole run (mulberry32).
// The seed is printed on screen: the same seed always builds the same pass,
// the same quest, the same true clue and the same gear placement.

export function createRandom(seed) {
  let a = (seed >>> 0) || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int(n) { return Math.floor(next() * n); },
    range(lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); },
    pick(list) { return list[Math.floor(next() * list.length)]; },
    chance(p) { return next() < p; },
    shuffle(list) {
      const out = list.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}

/** A short human seed word, so runs can be named as well as numbered. */
export function seedWord(seed) {
  const heads = ['ASH', 'PINE', 'WOLF', 'ECHO', 'FROST', 'BELL', 'RIDGE', 'LAKE'];
  const tails = ['FALL', 'SONG', 'GATE', 'WIND', 'STONE', 'LIGHT', 'PATH', 'CROWN'];
  return `${heads[seed % heads.length]}-${tails[Math.floor(seed / 8) % tails.length]}-${seed % 1000}`;
}
