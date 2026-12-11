// worldgen.js — builds the seeded pass: nine connected regions, one quest,
// one true clue, and gear placed one region before the danger it answers.
// Pure data in, pure data out; game.js owns the rules that walk on it.
import { MAP, REGIONS, GEAR, QUESTS } from './config.js';
import { createRandom, seedWord } from './random.js';

export const W = MAP.w;
export const H = MAP.h;
export const idx = (x, y) => y * W + x;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

const SOLID = new Set(['#']);
export const isSolid = (ch) => SOLID.has(ch);

function blankRegion(rng, spec, index) {
  const tiles = new Array(W * H).fill(spec.ground);
  for (let x = 0; x < W; x++) { tiles[idx(x, 0)] = '#'; tiles[idx(x, H - 1)] = '#'; }
  for (let y = 0; y < H; y++) { tiles[idx(0, y)] = '#'; tiles[idx(W - 1, y)] = '#'; }
  // Rock clusters: the mountain's bones. Corridors are carved through after.
  const clusters = rng.range(9, 13);
  for (let c = 0; c < clusters; c++) {
    let x = rng.range(3, W - 4); let y = rng.range(2, H - 3);
    const size = rng.range(4, 11);
    for (let s = 0; s < size; s++) {
      if (inBounds(x, y) && x > 1 && x < W - 2) tiles[idx(x, y)] = '#';
      x += rng.range(-1, 1); y += rng.range(-1, 1);
      x = Math.max(2, Math.min(W - 3, x)); y = Math.max(1, Math.min(H - 2, y));
    }
  }
  return {
    index, name: spec.name, biome: spec.biome, tint: spec.tint,
    blurb: spec.blurb, cold: spec.cold, tiles,
    explored: new Array(W * H).fill(false),
    items: [], spawns: [], changed: false,
    entry: { x: 2, y: Math.floor(H / 2) },
    exit: { x: W - 3, y: Math.floor(H / 2) },
  };
}

function carve(region, from, to, ground) {
  // An L-shaped pass path, widened to two tiles so fights have room to move.
  let { x, y } = from;
  const step = () => {
    if (region.tiles[idx(x, y)] === '#') region.tiles[idx(x, y)] = ground;
    if (y + 1 < H - 1 && region.tiles[idx(x, y + 1)] === '#') region.tiles[idx(x, y + 1)] = ground;
  };
  while (x !== to.x) { step(); x += Math.sign(to.x - x); }
  while (y !== to.y) { step(); y += Math.sign(to.y - y); }
  step();
}

function scatter(rng, region, ch, count, keepClear) {
  let placed = 0; let guard = 0;
  while (placed < count && guard++ < 400) {
    const x = rng.range(2, W - 3); const y = rng.range(1, H - 2);
    const t = region.tiles[idx(x, y)];
    if (t === '#' || t === '<' || t === '>' || keepClear(x, y)) continue;
    region.tiles[idx(x, y)] = ch; placed++;
  }
}

function decorate(rng, region) {
  const clear = (x, y) =>
    (Math.abs(x - region.entry.x) + Math.abs(y - region.entry.y) < 3) ||
    (Math.abs(x - region.exit.x) + Math.abs(y - region.exit.y) < 3);
  switch (region.biome) {
    case 'pine':
      scatter(rng, region, 'T', 46, clear); scatter(rng, region, "'", 3, clear);
      region.tiles[idx(6, region.entry.y - 3)] = 'f';
      break;
    case 'scree':
      scatter(rng, region, '^', 60, clear); scatter(rng, region, 'T', 10, clear);
      scatter(rng, region, ':', 4, clear);
      break;
    case 'cave': {
      scatter(rng, region, '~', 16, clear); scatter(rng, region, ':', 3, clear);
      // A chasm wall across the cave: rope crosses anywhere, the narrow
      // ledge (one tile, goat country) is the free but dangerous way.
      const cx = 30; const ledgeY = rng.range(4, H - 5);
      for (let y = 1; y < H - 1; y++) region.tiles[idx(cx, y)] = 'C';
      region.tiles[idx(cx, ledgeY)] = '.';
      region.ledgeY = ledgeY;
      carve(region, region.entry, { x: cx - 1, y: ledgeY }, '.');
      carve(region, { x: cx + 1, y: ledgeY }, region.exit, '.');
      break;
    }
    case 'lake':
      scatter(rng, region, '~', 26, clear); scatter(rng, region, 'T', 12, clear);
      scatter(rng, region, "'", 2, clear);
      break;
    case 'ridge':
      scatter(rng, region, '^', 24, clear); scatter(rng, region, 'T', 8, clear);
      scatter(rng, region, ':', 4, clear);
      break;
    case 'shrine': {
      scatter(rng, region, 'T', 14, clear); scatter(rng, region, "'", 3, clear);
      for (const px of [14, 22, 30, 38]) for (const py of [5, 12, 19]) {
        region.tiles[idx(px, py)] = '#'; region.tiles[idx(px, py + 1)] = '#';
      }
      carve(region, region.entry, region.exit, '.');
      break;
    }
    case 'glacier': {
      scatter(rng, region, '~', 14, clear); scatter(rng, region, '^', 18, clear);
      // Rubble gate: the pick opens it anywhere; the icefall gap is free
      // and bites (cold water, falling stone, whatever hunts there).
      const gx = 32; const gapY = rng.range(3, 6);
      for (let y = 1; y < H - 1; y++) region.tiles[idx(gx, y)] = '%';
      region.tiles[idx(gx, gapY)] = '~';
      carve(region, region.entry, { x: gx - 1, y: gapY }, '*');
      carve(region, { x: gx + 1, y: gapY }, region.exit, '*');
      break;
    }
    case 'hollow':
      scatter(rng, region, 'T', 26, clear); scatter(rng, region, '^', 20, clear);
      scatter(rng, region, "'", 3, clear); scatter(rng, region, ':', 3, clear);
      region.tiles[idx(8, region.entry.y + 4)] = 'f';
      break;
    case 'summit': {
      scatter(rng, region, '^', 22, clear); scatter(rng, region, '~', 8, clear);
      // A cleared arena around the objective, ringed with standing stones.
      for (let y = 7; y <= 18; y++) for (let x = 30; x <= 42; x++) {
        if (region.tiles[idx(x, y)] === '#') region.tiles[idx(x, y)] = '*';
      }
      for (const [sx, sy] of [[30, 7], [36, 7], [42, 7], [30, 18], [36, 18], [42, 18], [30, 12], [42, 12]]) {
        region.tiles[idx(sx, sy)] = '#';
      }
      carve(region, region.entry, { x: 36, y: 12 }, '*');
      break;
    }
    default: break;
  }
}

const SPAWNS = {
  pine:   [['wolf', 2], ['marmot', 1]],
  scree:  [['goat', 2], ['crow', 1], ['marmot', 1]],
  cave:   [['goat', 1], ['bandit', 1], ['crow', 1]],
  lake:   [['wolf', 2], ['goat', 1], ['crow', 1]],
  ridge:  [['goat', 2], ['bandit', 1], ['crow', 1]],
  shrine: [['wraith', 2], ['bandit', 1]],
  glacier:[['wolf', 2], ['wraith', 1], ['goat', 1]],
  hollow: [['wolf', 3], ['bandit', 1], ['marmot', 1]],
  summit: [['wolf', 1], ['wraith', 1]],
};

function placeSpawns(rng, region) {
  for (const [kind, count] of SPAWNS[region.biome]) {
    for (let i = 0; i < count; i++) {
      for (let tries = 0; tries < 80; tries++) {
        const x = rng.range(8, W - 4); const y = rng.range(2, H - 3);
        const t = region.tiles[idx(x, y)];
        if (t === '#' || t === 'C' || t === '%' || t === '~') continue;
        if (region.spawns.some((s) => s.x === x && s.y === y)) continue;
        region.spawns.push({ kind, x, y }); break;
      }
    }
  }
}

/** Build the whole run from a seed. Returns regions, quest and the true clue. */
export function buildWorld(seed) {
  const rng = createRandom(seed);
  const questKind = rng.pick(['relic', 'curse', 'beast']);
  const regions = REGIONS.map((spec, i) => {
    const region = blankRegion(rng, spec, i);
    region.entry.y = rng.range(6, H - 7);
    region.exit.y = rng.range(6, H - 7);
    carve(region, region.entry, region.exit, spec.ground);
    decorate(rng, region);
    region.tiles[idx(region.entry.x, region.entry.y)] = '<';
    region.tiles[idx(region.exit.x, region.exit.y)] = i === 8 ? '>' : '>';
    placeSpawns(rng, region);
    return region;
  });

  // Gear: one piece per listed region, on a carved side-path so it is
  // always reachable, never hidden behind the danger it answers.
  for (const [key, gear] of Object.entries(GEAR)) {
    const region = regions[gear.region];
    const spot = { x: rng.range(12, 24), y: rng.range(3, H - 4) };
    carve(region, region.entry, spot, REGIONS[gear.region].ground);
    if (region.tiles[idx(spot.x, spot.y)] === '<') spot.x += 2;
    region.items.push({ kind: 'gear', gear: key, x: spot.x, y: spot.y });
  }
  // Supplies: herbs and rations ($) tucked along the way.
  for (const region of regions) {
    for (let i = 0; i < 2; i++) {
      const x = rng.range(6, W - 6); const y = rng.range(2, H - 3);
      if (region.tiles[idx(x, y)] !== '#') {
        region.items.push({ kind: i ? 'ration' : 'herb', x, y });
      }
    }
  }

  const summit = regions[8];
  const objective = { x: 36, y: 12 };
  let clue = '';
  if (questKind === 'relic') {
    summit.items.push({ kind: 'relic', x: objective.x, y: objective.y });
    clue = 'TRUE CLUE: the Sun Relic (Ω) rests in the Summit stone ring (Region 9). The bell stills its guardians.';
  } else if (questKind === 'curse') {
    const sealRegions = [5, 7, 8];
    sealRegions.forEach((ri, order) => {
      const region = regions[ri];
      const spot = ri === 8 ? objective : { x: rng.range(26, 38), y: rng.range(4, H - 5) };
      carve(region, region.entry, spot, REGIONS[ri].ground);
      region.items.push({ kind: 'seal', order, x: spot.x, y: spot.y });
    });
    clue = 'TRUE CLUE: seals (§) in order — Shrine (6), Hollow (8), Summit (9). Out of order, a seal bites.';
  } else {
    clue = 'TRUE CLUE: the Beast (B) dens in the Summit ring (Region 9). Wound it 3x; shove onto scree, ring the bell.';
  }

  return {
    seed, seedName: seedWord(seed), regions, questKind,
    quest: QUESTS[questKind], clue, objective,
  };
}
