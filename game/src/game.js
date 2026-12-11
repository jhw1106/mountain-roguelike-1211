// game.js — the rules of the climb. One keyboard turn at a time:
// the player acts, every declared enemy intent resolves honestly, then
// the mountain acts (cold, wind, noise). No drawing, no DOM: this file
// runs headlessly in the play-test exactly as it runs in the browser.
import { PLAYER, GEAR } from './config.js';
import { buildWorld, idx, inBounds, W, H } from './worldgen.js';
import { makeFoe, planIntent, adjacent, dist } from './enemies.js';
import { createRandom } from './random.js';

export function createGame(seed) {
  const world = buildWorld(seed);
  const state = {
    world, seed, regionIndex: 0, maxRegion: 0, turn: 0, phase: 'climb', // climb|return|won|dead
    night: false, noise: 0, braced: false, bellCd: 0, flareCd: 0,
    sealsBroken: 0, beastWounds: 0, relicTaken: false,
    banner: '', log: [], kills: 0, shoves: 0, dodges: 0, gearFound: 0,
    player: {
      x: world.regions[0].entry.x + 1, y: world.regions[0].entry.y,
      hp: PLAYER.maxHp, maxHp: PLAYER.maxHp,
      stamina: PLAYER.maxStamina, warmth: PLAYER.maxWarmth,
      herbs: PLAYER.herbs, stones: PLAYER.stones, rations: PLAYER.rations,
      gear: new Set(), facing: { x: 1, y: 0 },
    },
    foes: world.regions.map((region, i) =>
      region.spawns.map((s) => makeFoe(s.kind, s.x, s.y, i))),
  };
  // The Beast dens in the summit ring whatever the quest: on a relic or
  // curse run it is a guardian you may fight, stun, or slip past.
  state.foes[8].push(makeFoe('beast', world.objective.x + 2, world.objective.y, 8));
  log(state, `Seed ${seed} (${world.seedName}). ${world.quest.title}.`);
  log(state, world.clue);
  log(state, 'Follow the pass east (>). Gear gates danger: take everything gold.');
  replan(state);
  return state;
}

export const regionOf = (state) => state.world.regions[state.regionIndex];
export const foesHere = (state) => state.foes[state.regionIndex].filter((f) => !f.fled && f.hp > 0);
export const tileAt = (state, x, y) =>
  inBounds(x, y) ? regionOf(state).tiles[idx(x, y)] : '#';
export const foeAt = (state, x, y) => foesHere(state).find((f) => f.x === x && f.y === y);

export function log(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

export function passable(state, x, y, who = 'player') {
  if (!inBounds(x, y)) return false;
  const t = tileAt(state, x, y);
  if (t === '#') return false;
  if (t === '%') return false;
  if (t === 'C') {
    if (who === 'player') return state.player.gear.has('rope');
    return ['goat', 'crow', 'wraith'].includes(who);
  }
  return true;
}

export function visionRadius(state) {
  const region = regionOf(state);
  let r = 15;
  if (region.biome === 'cave') r = state.player.gear.has('lantern') ? 9 : 3;
  if (state.night) r -= state.player.gear.has('lantern') ? 1 : 3;
  return Math.max(3, r);
}

export function inCover(state) {
  const p = state.player;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (tileAt(state, p.x + dx, p.y + dy) === 'T') return true;
  }
  return tileAt(state, p.x, p.y) === 'T';
}

export function refreshIntents(state) { replan(state); }

function replan(state) {
  for (const foe of foesHere(state)) {
    foe.intent = planIntent(foe, state.player, (x, y) => passable(state, x, y, foe.kind));
  }
}

/** The nearest foe with a dangerous declared intent, for the CHOICE panel. */
export function pressingThreat(state) {
  const rank = { charge: 0, lunge: 0, strike: 1, steal: 2, throw: 2, guard: 3, alarm: 4 };
  return foesHere(state)
    .filter((f) => f.intent.type in rank && dist(f, state.player) <= 6)
    .sort((a, b) => rank[a.intent.type] - rank[b.intent.type] ||
      dist(a, state.player) - dist(b, state.player))[0] || null;
}

function damagePlayer(state, amount, why) {
  let dmg = amount;
  if (state.braced) dmg = Math.max(0, dmg - 2);
  if (inCover(state) && dmg > 0) dmg = Math.max(0, dmg - 1);
  state.player.hp -= dmg;
  log(state, dmg > 0 ? `${why}: -${dmg} HP${state.braced ? ' (braced)' : ''}${inCover(state) ? ' (pine cover)' : ''}.`
    : `${why}: your brace/cover turns it aside.`);
  if (state.player.hp <= 0) {
    state.player.hp = 0;
    state.phase = 'dead';
    state.banner = 'THE MOUNTAIN KEEPS YOU';
    log(state, `Death ends the run in ${regionOf(state).name}, turn ${state.turn}.`);
  }
  return dmg;
}

function hurtFoe(state, foe, amount, why) {
  foe.hp -= amount;
  log(state, `${why} ${foe.name} (${foe.glyph}) -${amount} HP [${Math.max(0, foe.hp)}/${foe.maxHp}].`);
  if (foe.kind === 'beast' && amount > 0 && state.phase === 'climb') {
    state.beastWounds += 1;
    log(state, `Beast wounded ${state.beastWounds}/3${state.beastWounds >= 3 ? ' — it breaks and flees over the ridge!' : ''}`);
    if (state.beastWounds >= 3) {
      foe.fled = true;
      if (state.world.questKind === 'beast') completeQuest(state, 'The Beast is driven out.');
    }
  }
  if (foe.hp <= 0 && !foe.fled) {
    foe.fled = true; state.kills += 1;
    log(state, `${foe.name} is down. The pass is quieter.`);
    if (foe.kind === 'beast' && state.world.questKind === 'beast' && state.phase === 'climb') {
      completeQuest(state, 'The Beast is driven out.');
    }
  }
}

export function completeQuest(state, how) {
  if (state.phase !== 'climb') return;
  state.phase = 'return';
  state.night = true;
  state.banner = 'QUEST DONE — THE PASS HAS CHANGED. GET HOME (<)';
  log(state, `${how} Night falls early. Somewhere behind you, stone begins to move.`);
  // The return journey: avalanche rubble on old paths, the lake rises,
  // wolves hunt the back-trail, and every region is marked changed.
  const rng = createRandom(state.seed + 99991);
  state.world.regions.forEach((region, i) => {
    region.changed = true;
    let placed = 0; let guard = 0;
    while (placed < 9 && guard++ < 300) {
      const x = rng.range(3, W - 4); const y = rng.range(2, H - 3);
      const t = region.tiles[idx(x, y)];
      if (['.', ',', '*', '='].includes(t) &&
          Math.abs(x - region.entry.x) + Math.abs(y - region.entry.y) > 3 &&
          Math.abs(x - region.exit.x) + Math.abs(y - region.exit.y) > 3) {
        region.tiles[idx(x, y)] = '%'; placed++;
      }
    }
    if (region.biome === 'lake') {
      for (let n = 0; n < 40; n++) {
        const x = rng.range(3, W - 4); const y = rng.range(2, H - 3);
        if (region.tiles[idx(x, y)] === '=') region.tiles[idx(x, y)] = '~';
      }
    }
    if (i > 0 && i < 8) {
      state.foes[i].push(makeFoe('wolf', region.exit.x - 4, region.exit.y, i));
    }
  });
  log(state, 'Avalanche rubble (%) chokes old paths — pick breaks it. The lake has risen (~). Wolves hunt your back-trail.');
}

function pickupAt(state) {
  const region = regionOf(state); const p = state.player;
  const item = region.items.find((it) => it.x === p.x && it.y === p.y);
  const t = tileAt(state, p.x, p.y);
  if (t === "'") { region.tiles[idx(p.x, p.y)] = '.'; p.herbs += 1; log(state, 'Picked a mountain herb (H heals 8).'); }
  if (t === ':') { region.tiles[idx(p.x, p.y)] = '.'; p.stones += 3; log(state, 'Gathered 3 throwing stones (T).'); }
  if (t === 'f') { p.warmth = PLAYER.maxWarmth; log(state, 'Campfire: warmth restored.'); }
  if (!item) return;
  if (item.kind === 'gear') {
    region.items = region.items.filter((it) => it !== item);
    p.gear.add(item.gear); state.gearFound += 1;
    const g = GEAR[item.gear];
    log(state, `GEAR: ${g.name} (${g.glyph}) — ${g.use}.`);
    state.banner = `GEAR FOUND: ${g.name.toUpperCase()}`;
  } else if (item.kind === 'herb') {
    region.items = region.items.filter((it) => it !== item); p.herbs += 1;
    log(state, 'Found a herb (H).');
  } else if (item.kind === 'ration') {
    region.items = region.items.filter((it) => it !== item); p.rations += 1;
    log(state, 'Found a ration (E: warmth + stamina).');
  } else if (item.kind === 'relic') {
    region.items = region.items.filter((it) => it !== item);
    state.relicTaken = true;
    completeQuest(state, 'You lift the Sun Relic (Ω). It is warm as a held hand.');
  } else if (item.kind === 'seal') {
    if (item.order === state.sealsBroken) {
      region.items = region.items.filter((it) => it !== item);
      state.sealsBroken += 1;
      log(state, `Seal ${state.sealsBroken}/3 breaks with a sound like ice.`);
      if (state.sealsBroken >= 3) completeQuest(state, 'The curse unthreads from the pass.');
    } else {
      log(state, `Wrong seal: the clue order is Shrine (6) → Hollow (8) → Summit (9). It bites!`);
      damagePlayer(state, 3, 'Seal backlash');
    }
  }
}

function enterRegion(state, index, fromEast) {
  state.regionIndex = index;
  state.maxRegion = Math.max(state.maxRegion, index);
  const region = regionOf(state);
  const gate = fromEast ? region.exit : region.entry;
  state.player.x = gate.x + (fromEast ? -1 : 1);
  state.player.y = gate.y;
  state.banner = `REGION ${index + 1}/9 — ${region.name.toUpperCase()}${region.changed ? ' (CHANGED)' : ''}`;
  log(state, `${region.name}: ${region.blurb}`);
  replan(state);
}

function attack(state, foe) {
  const p = state.player;
  let dmg = PLAYER.baseDamage + (p.gear.has('pick') ? 1 : 0) + (p.gear.has('axe') ? 2 : 0);
  if (foe.kind === 'bandit' && foe.guardDir) {
    const fromFront = Math.sign(p.x - foe.x) === foe.guardDir.x &&
      Math.sign(p.y - foe.y) === foe.guardDir.y;
    if (fromFront) {
      log(state, 'Bandit GUARDS your frontal strike — flank, shove (F) or throw (T) instead.');
      return;
    }
    dmg += 1; log(state, 'You strike past the guard, from the flank!');
  }
  if (foe.kind === 'wraith' && !p.gear.has('lantern') && !p.gear.has('bell')) {
    dmg = 1; log(state, 'Steel barely bites a wraith — you need lantern-light or the bell.');
  }
  if (foe.prone > 0 && p.gear.has('crampons')) { dmg += 1; log(state, 'Crampon kick on a prone foe!'); }
  if (inCover(state) && p.gear.has('cloak')) dmg += 1;
  hurtFoe(state, foe, dmg, 'You strike');
}

function movePlayer(state, dx, dy) {
  const p = state.player;
  p.facing = { x: dx, y: dy };
  const nx = p.x + dx; const ny = p.y + dy;
  const foe = foeAt(state, nx, ny);
  if (foe) { attack(state, foe); return true; }
  const t = tileAt(state, nx, ny);
  if (t === '%') {
    if (p.gear.has('pick')) {
      regionOf(state).tiles[idx(nx, ny)] = '.';
      state.noise += 1; log(state, 'Ice Pick breaks the rubble (%) — a shortcut, loudly.');
      return true;
    }
    log(state, 'Rubble (%) blocks you. The Ice Pick (Region 7) breaks it; look for a gap.');
    return false;
  }
  if (t === 'C' && !p.gear.has('rope')) {
    log(state, 'A chasm (C). The Climbing Rope (Region 2) crosses anywhere; the one-tile ledge is free and goat-haunted.');
    return false;
  }
  if (!passable(state, nx, ny)) { log(state, 'Rock. The mountain says no.'); return false; }
  p.x = nx; p.y = ny;
  // Ice slides you one more tile unless crampons bite.
  if ((t === '=' || t === '*') && !p.gear.has('crampons') && regionOf(state).biome !== 'summit') {
    const sx = p.x + dx; const sy = p.y + dy;
    if (passable(state, sx, sy) && !foeAt(state, sx, sy)) {
      p.x = sx; p.y = sy; log(state, 'Ice! You slide — crampons (Region 4) would stop this.');
    }
  }
  if (tileAt(state, p.x, p.y) === '^') { state.noise += 1; log(state, 'Scree (^) crunches: noise +1.'); }
  if (tileAt(state, p.x, p.y) === '~') { p.warmth = Math.max(0, p.warmth - 2); log(state, 'Cold water (~): warmth -2.'); }
  pickupAt(state);
  const here = tileAt(state, p.x, p.y);
  if (here === '>') {
    if (state.regionIndex < 8) enterRegion(state, state.regionIndex + 1, false);
    else log(state, 'The summit overlook. The only way on is back (<), all the way home.');
  } else if (here === '<') {
    if (state.regionIndex > 0) enterRegion(state, state.regionIndex - 1, true);
    else if (state.phase === 'return') {
      state.phase = 'won';
      state.banner = 'YOU ANSWERED THE MOUNTAIN — AND CAME HOME';
      log(state, `Victory in ${state.turn} turns. Quest: ${state.world.quest.title}.`);
    } else {
      log(state, 'The trailhead home (<). Not yet: the quest is unfinished.');
    }
  }
  return true;
}

function shove(state) {
  const p = state.player;
  const foe = foeAt(state, p.x + p.facing.x, p.y + p.facing.y);
  if (!foe) { log(state, 'Shove (F): no foe in your facing tile. Move toward one first.'); return false; }
  if (p.stamina < 2) { log(state, 'Too winded to shove (brace . to recover stamina).'); return false; }
  p.stamina -= 2; state.shoves += 1;
  const nx = foe.x + p.facing.x; const ny = foe.y + p.facing.y;
  const t = tileAt(state, nx, ny);
  if (passable(state, nx, ny, foe.kind) && !foeAt(state, nx, ny)) {
    foe.x = nx; foe.y = ny;
    if (t === '~') { foe.prone = 1; hurtFoe(state, foe, 3, 'Shoved into cold water!'); }
    else if (t === '^') { foe.prone = 1; hurtFoe(state, foe, 2, 'Shoved onto scree!'); }
    else if (t === 'f') { hurtFoe(state, foe, 4, 'Shoved into the fire!'); }
    else hurtFoe(state, foe, 1 + (p.gear.has('axe') ? 1 : 0), 'You shove');
    foe.guardDir = null;
  } else {
    hurtFoe(state, foe, 2, 'Shoved into the rock!');
    foe.guardDir = null;
  }
  return true;
}

function throwStone(state) {
  const p = state.player;
  if (p.stones <= 0) { log(state, 'No stones left (gather at : piles).'); return false; }
  p.stones -= 1; state.noise += 1;
  for (let i = 1; i <= 5; i++) {
    const x = p.x + p.facing.x * i; const y = p.y + p.facing.y * i;
    if (tileAt(state, x, y) === '#') break;
    const foe = foeAt(state, x, y);
    if (foe) {
      foe.guardDir = null;
      hurtFoe(state, foe, 2, 'Stone cracks');
      log(state, 'The crack of stone draws eyes — noise +1, guards broken.');
      return true;
    }
  }
  log(state, 'The stone clatters away: noise +1, a lure for stalkers.');
  return true;
}

function stepToward(state, foe, tx, ty) {
  const options = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const x = foe.x + dx; const y = foe.y + dy;
    if (!passable(state, x, y, foe.kind) && !(foe.kind === 'wraith' && tileAt(state, x, y) === '#')) continue;
    if (foeAt(state, x, y)) continue;
    if (x === state.player.x && y === state.player.y) continue;
    options.push({ x, y, d: Math.max(Math.abs(tx - x), Math.abs(ty - y)) });
  }
  options.sort((a, b) => a.d - b.d);
  if (options.length && options[0].d < Math.max(Math.abs(tx - foe.x), Math.abs(ty - foe.y))) {
    foe.x = options[0].x; foe.y = options[0].y;
  }
}

function resolveFoes(state) {
  const p = state.player;
  for (const foe of foesHere(state)) {
    if (state.phase === 'dead' || state.phase === 'won') return;
    if (dist(foe, p) > 13) continue; // asleep / unaware
    const intent = foe.intent;
    if (foe.stunned > 0) { foe.stunned -= 1; continue; }
    if (foe.prone > 0) { foe.prone -= 1; continue; }
    switch (intent.type) {
      case 'strike': {
        const target = intent.tiles[0];
        if (p.x === target.x && p.y === target.y) {
          let dmg = foe.dmg;
          if (foe.kind === 'wolf' &&
              foesHere(state).some((o) => o !== foe && o.kind === 'wolf' && adjacent(o, p))) {
            dmg += 1; log(state, 'Pack flank: +1 damage.');
          }
          damagePlayer(state, dmg, `${foe.name} hits`);
        } else {
          state.dodges += 1;
          log(state, `${foe.name} strikes the tile you left — dodged by moving.`);
        }
        break;
      }
      case 'lunge': case 'charge': {
        const tiles = intent.tiles;
        let hit = false;
        for (const tile of tiles) {
          if (p.x === tile.x && p.y === tile.y) { hit = true; break; }
          if (!passable(state, tile.x, tile.y, foe.kind) || foeAt(state, tile.x, tile.y)) break;
          foe.x = tile.x; foe.y = tile.y;
        }
        if (hit) {
          damagePlayer(state, foe.dmg + 1, `${foe.name} ${intent.type} connects`);
          const px = p.x + intent.dx; const py = p.y + intent.dy;
          if (passable(state, px, py) && !foeAt(state, px, py)) { p.x = px; p.y = py; }
        } else {
          state.dodges += 1;
          log(state, `${foe.name} ${intent.type}s past you — the telegraph was honest.`);
          if (tileAt(state, foe.x, foe.y) === '^') { foe.prone = 1; log(state, 'It skids prone on scree!'); }
        }
        break;
      }
      case 'throw': {
        const target = intent.tiles[0];
        if (p.x === target.x && p.y === target.y) damagePlayer(state, 2, 'Bandit stone hits');
        else { state.dodges += 1; log(state, 'The bandit stone cracks where you stood.'); }
        break;
      }
      case 'steal': {
        if (adjacent(foe, p)) {
          if (p.herbs > 0) { p.herbs -= 1; log(state, 'Thief Crow steals a herb and flees!'); }
          else if (p.rations > 0) { p.rations -= 1; log(state, 'Thief Crow steals a ration and flees!'); }
          else log(state, 'Thief Crow finds nothing worth stealing.');
          foe.fled = true;
        } else stepToward(state, foe, p.x, p.y);
        break;
      }
      case 'guard':
        foe.guardDir = { x: Math.sign(p.x - foe.x), y: Math.sign(p.y - foe.y) };
        log(state, 'Bandit guards toward you — frontal strikes will fail.');
        break;
      case 'alarm': {
        if (dist(foe, p) <= 5) {
          state.noise += 2;
          log(state, 'Alarm Marmot screams: noise +2!');
          if (state.noise >= 4 && foesHere(state).length < 8) {
            const wolf = makeFoe('wolf', Math.max(2, p.x - 8), p.y, state.regionIndex);
            state.foes[state.regionIndex].push(wolf);
            log(state, 'A wolf answers the alarm from the rocks.');
            state.noise = 1;
          }
          foe.fled = true;
        } else stepToward(state, foe, 2, foe.y);
        break;
      }
      case 'drift': case 'stalk': default:
        if (foe.kind === 'marmot') stepToward(state, foe, 2, foe.y);
        else stepToward(state, foe, p.x, p.y);
        if (foe.kind === 'bandit' && adjacent(foe, p) && !foe.guardDir) {
          foe.guardDir = { x: Math.sign(p.x - foe.x), y: Math.sign(p.y - foe.y) };
        }
        break;
    }
  }
}

function mountainActs(state) {
  const p = state.player; const region = regionOf(state);
  if (state.bellCd > 0) state.bellCd -= 1;
  if (state.flareCd > 0) state.flareCd -= 1;
  if (state.turn % 4 === 0 && region.cold > 0) {
    const drain = p.gear.has('cloak') ? Math.max(0, region.cold - 1) : region.cold;
    p.warmth = Math.max(0, p.warmth - drain);
    if (drain > 0) log(state, `Altitude cold (${region.name}): warmth -${drain}${p.gear.has('cloak') ? ' (cloak helps)' : ''}.`);
  }
  if (p.warmth <= 0) damagePlayer(state, 1, 'Freezing');
  if (region.biome === 'ridge' && state.turn % 3 === 0) {
    if (p.gear.has('cloak')) log(state, 'Wind gusts — your Wind Cloak holds you fast.');
    else if (state.braced) log(state, 'Wind gusts — braced, you hold.');
    else {
      const dir = state.turn % 6 === 0 ? 1 : -1;
      if (passable(state, p.x, p.y + dir) && !foeAt(state, p.x, p.y + dir)) {
        p.y += dir; log(state, `Wind Ridge gust pushes you ${dir > 0 ? 'south' : 'north'}! (cloak/brace stops this)`);
        pickupAt(state);
      }
    }
  }
  if (state.turn % 3 === 0 && state.noise > 0) state.noise -= 1;
  p.stamina = Math.min(PLAYER.maxStamina, p.stamina + 1);
}

/** One full turn. `action`: {type:'move',dx,dy} | {type:'brace'|'shove'|'throw'|'bell'|'flare'|'herb'|'eat'|'wait'} */
export function act(state, action) {
  if (state.phase === 'won' || state.phase === 'dead') return state;
  const p = state.player;
  state.braced = false;
  let spent = false;
  switch (action.type) {
    case 'move': spent = movePlayer(state, action.dx, action.dy); break;
    case 'brace':
      state.braced = true;
      p.stamina = Math.min(PLAYER.maxStamina, p.stamina + 3);
      log(state, 'You brace: -2 damage taken, stamina +3, wind cannot move you.');
      spent = true; break;
    case 'wait': log(state, 'You wait, watching the intents change.'); spent = true; break;
    case 'shove': spent = shove(state); break;
    case 'throw': spent = throwStone(state); break;
    case 'bell': {
      if (!p.gear.has('bell')) { log(state, 'No bell yet (Ruined Shrine, Region 6).'); break; }
      if (state.bellCd > 0) { log(state, `Bell still ringing (${state.bellCd} turns).`); break; }
      state.bellCd = 5; state.noise += 3;
      let n = 0;
      for (const foe of foesHere(state)) {
        if (dist(foe, p) <= 3) { foe.stunned = Math.max(foe.stunned, 1); n++; }
      }
      log(state, `Shrine Bell rings: ${n} foe(s) stunned, noise +3. Power, at a price.`);
      spent = true; break;
    }
    case 'flare': {
      if (!p.gear.has('lantern')) { log(state, 'No lantern yet (Trailhead Pines, Region 1).'); break; }
      if (state.flareCd > 0) { log(state, `Lantern flare recharging (${state.flareCd}).`); break; }
      state.flareCd = 6;
      let n = 0;
      for (const foe of foesHere(state)) {
        if (dist(foe, p) <= 4 && foe.kind !== 'bandit') { foe.stunned = Math.max(foe.stunned, 1); n++; }
      }
      log(state, `Lantern flare blinds ${n} beast(s). Wraiths hate this light.`);
      spent = true; break;
    }
    case 'herb':
      if (p.herbs <= 0) { log(state, 'No herbs.'); break; }
      p.herbs -= 1; p.hp = Math.min(p.maxHp, p.hp + 8);
      log(state, 'Herb poultice: +8 HP.'); spent = true; break;
    case 'eat':
      if (p.rations <= 0) { log(state, 'No rations.'); break; }
      p.rations -= 1; p.warmth = PLAYER.maxWarmth; p.stamina = PLAYER.maxStamina;
      log(state, 'You eat: warmth and stamina restored.'); spent = true; break;
    default: break;
  }
  if (!spent) { replan(state); return state; }
  state.turn += 1;
  resolveFoes(state);
  if (state.phase !== 'dead' && state.phase !== 'won') mountainActs(state);
  replan(state);
  return state;
}

export function score(state) {
  return state.gearFound * 100 + state.kills * 40 + state.dodges * 15 +
    state.shoves * 20 + (state.phase === 'won' ? 1000 : 0) +
    (state.phase === 'return' ? 400 : 0) + state.player.hp * 5 - state.turn;
}

export function outcomeText(state) {
  if (state.phase === 'won') return `Quest complete: ${state.world.quest.title}. Home by lantern-light.`;
  if (state.phase === 'dead') return `Died in ${regionOf(state).name} (Region ${state.regionIndex + 1}/9) on turn ${state.turn}.`;
  if (state.phase === 'return') return 'Quest done. The changed pass still stands between you and home.';
  return 'The climb continues.';
}
