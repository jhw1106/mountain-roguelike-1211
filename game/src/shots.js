// shots.js — the four screenshot scenes behind ?shot=encounter|gear|return|end.
// Each stages a real game state through the same state the rules use
// (real generated region, real foes with real declared intents, real gear),
// so the frame is what playing actually looks like at that moment.
import { createGame, completeQuest, log, refreshIntents } from './game.js';
import { makeFoe } from './enemies.js';
import { idx } from './worldgen.js';

function give(state, gearKeys) {
  for (const key of gearKeys) state.player.gear.add(key);
  state.gearFound = gearKeys.length;
}

function place(state, regionIndex, x, y) {
  state.regionIndex = regionIndex;
  state.player.x = x; state.player.y = y;
  const region = state.world.regions[regionIndex];
  // The adventurer has crossed this region: explored memory shows it all,
  // dimmed beyond current vision exactly as in play.
  region.explored.fill(true);
}

function clearAround(state, cx, cy, r) {
  const region = state.world.regions[state.regionIndex];
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r - 3; x <= cx + r + 3; x++) {
    if (x > 0 && y > 0 && x < 45 && y < 25 && region.tiles[idx(x, y)] === '#') {
      region.tiles[idx(x, y)] = region.biome === 'lake' ? '=' : '.';
    }
  }
}

export function stageShot(name, seed) {
  const state = createGame(seed);
  if (name === 'encounter') {
    // Cover: Frozen Lake, an ordinary encounter with three honest
    // telegraphs at once — wolf lunge, goat charge, bandit guard.
    give(state, ['lantern', 'rope', 'crampons']);
    place(state, 3, 22, 13); clearAround(state, 22, 13, 5);
    const region = state.world.regions[3];
    region.tiles[idx(24, 13)] = '~'; region.tiles[idx(25, 13)] = '~';
    region.tiles[idx(21, 12)] = 'T'; region.tiles[idx(20, 14)] = 'T';
    state.foes[3] = [
      makeFoe('wolf', 20, 13, 3),   // 2 west: LUNGE east onto @
      makeFoe('goat', 22, 9, 3),    // 4 north: CHARGE south down the column
      makeFoe('bandit', 23, 14, 3), // adjacent: guarding
      makeFoe('crow', 27, 10, 3),
    ];
    state.foes[3][2].guardDir = { x: -1, y: -1 };
    state.player.hp = 19; state.player.stamina = 8; state.player.warmth = 14;
    state.turn = 87; state.noise = 2; state.kills = 3; state.dodges = 4;
    state.banner = 'REGION 4/9 — FROZEN LAKE · THREE INTENTS, ONE CHOICE';
    log(state, 'Wolf lunges east, goat charges south, bandit guards.');
    log(state, 'Step NW into pines, brace, or shove the bandit into the lake (~).');
  } else if (name === 'gear') {
    // The Glacier rubble gate, pick in hand, clue and gear panel legible.
    give(state, ['lantern', 'rope', 'crampons', 'cloak', 'bell', 'pick']);
    place(state, 6, 29, 13); clearAround(state, 29, 13, 4);
    state.foes[6] = [makeFoe('wraith', 26, 10, 6), makeFoe('wolf', 35, 16, 6)];
    state.player.hp = 21; state.player.warmth = 11; state.turn = 164;
    state.banner = 'REGION 7/9 — THE GLACIER · PICK OPENS THE RUBBLE GATE (%)';
    log(state, 'GEAR: Ice Pick (/) — break rubble (%), or risk the icefall gap.');
    log(state, 'Bell (R) stills wraiths; crampons stop the slide.');
  } else if (name === 'return') {
    // Quest done: night, avalanche rubble, risen lake, wolves behind you.
    give(state, ['lantern', 'rope', 'crampons', 'cloak', 'bell', 'pick', 'axe']);
    state.relicTaken = true;
    // Drive the real completion path so the pass really changes:
    // night falls, avalanche rubble scatters, the lake rises, wolves spawn.
    completeQuest(state, 'You lift the Sun Relic (Ω).');
    place(state, 3, 24, 13); clearAround(state, 24, 13, 5);
    const region = state.world.regions[3];
    for (const [x, y] of [[18, 11], [19, 15], [28, 12], [30, 15], [21, 17], [27, 9]]) {
      region.tiles[idx(x, y)] = '%';
    }
    for (const [x, y] of [[20, 13], [26, 14], [23, 16], [29, 11]]) {
      region.tiles[idx(x, y)] = '~';
    }
    state.foes[3] = [makeFoe('wolf', 22, 13, 3), makeFoe('wolf', 27, 10, 3),
      makeFoe('goat', 24, 8, 3)];
    state.player.hp = 15; state.player.warmth = 9; state.turn = 231;
    state.banner = 'QUEST DONE — THE PASS HAS CHANGED. GET HOME (<)';
    log(state, 'Avalanche rubble (%) chokes the old path. The lake has risen (~).');
    log(state, 'Night, and wolves hunt your back-trail. Region 4/9, heading home.');
  } else if (name === 'end') {
    give(state, ['lantern', 'rope', 'crampons', 'cloak', 'bell', 'pick', 'axe']);
    place(state, 0, 5, 13);
    state.phase = 'won'; state.night = true; state.relicTaken = true;
    state.world.regions.forEach((region) => { region.changed = true; });
    state.maxRegion = 8; state.turn = 268; state.kills = 11; state.dodges = 17; state.shoves = 6;
    state.player.hp = 13;
    state.banner = 'YOU ANSWERED THE MOUNTAIN — AND CAME HOME';
    log(state, 'Victory: the Sun Relic is home, the pass settles behind you.');
  }
  refreshIntents(state);
  return state;
}
