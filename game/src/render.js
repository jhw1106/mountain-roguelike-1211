// render.js — drawing only: coloured ASCII glyphs, a dense status panel,
// telegraphed danger tiles in red, and the CHOICE box that names the
// tactical options in an ordinary encounter. Readable shrunk, by design.
import { VIEW, MAP, PANEL, PALETTE, GEAR, REGIONS, CONTROLS } from './config.js';
import { regionOf, foesHere, tileAt, visionRadius, pressingThreat, inCover, score, outcomeText } from './game.js';
import { idx, W, H } from './worldgen.js';

const TILE_COLORS = {
  '#': PALETTE.rock, T: PALETTE.pine, '~': PALETTE.water, '^': PALETTE.scree,
  f: PALETTE.fire, '<': PALETTE.good, '>': PALETTE.gold, '%': '#b08968',
  C: '#7dd3fc', '=': PALETTE.ice, '*': PALETTE.snow, '.': '#a8b39a',
  ',': '#c2b280', "'": PALETTE.good, ':': '#d6c7a8',
};

function wrap(ctx, text, maxWidth) {
  const words = text.split(' '); const lines = []; let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) { lines.push(line); line = word; }
    else line = trial;
  }
  if (line) lines.push(line);
  return lines;
}

function panelBox(ctx, x, y, w, h, title, edge) {
  ctx.fillStyle = PALETTE.panel; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = edge || PALETTE.panelEdge; ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  if (title) {
    ctx.fillStyle = PALETTE.gold; ctx.font = 'bold 17px monospace';
    ctx.fillText(title, x + 12, y + 24);
  }
}

function bar(ctx, x, y, w, label, value, max, color) {
  ctx.font = 'bold 16px monospace'; ctx.fillStyle = PALETTE.ink;
  ctx.fillText(`${label} ${value}/${max}`, x, y + 14);
  ctx.fillStyle = '#26303f'; ctx.fillRect(x + 134, y, w - 134, 15);
  ctx.fillStyle = color;
  ctx.fillRect(x + 134, y, Math.max(0, (w - 134) * (value / max)), 15);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width; canvas.height = VIEW.height;

  function drawMap(state) {
    const region = regionOf(state); const p = state.player;
    const radius = visionRadius(state);
    // Danger tiles: every honest telegraph, painted red under the glyphs.
    const danger = new Map();
    for (const foe of foesHere(state)) {
      for (const t of foe.intent.tiles) danger.set(`${t.x},${t.y}`, foe);
    }
    ctx.fillStyle = state.night ? '#0a0f1e' : '#101722';
    ctx.fillRect(MAP.x - 6, MAP.y - 6, W * MAP.tileW + 12, H * MAP.tileH + 12);
    ctx.strokeStyle = region.tint; ctx.lineWidth = 2;
    ctx.strokeRect(MAP.x - 6, MAP.y - 6, W * MAP.tileW + 12, H * MAP.tileH + 12);
    ctx.font = 'bold 20px monospace'; ctx.textBaseline = 'middle';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const d = Math.max(Math.abs(x - p.x), Math.abs(y - p.y));
      const visible = d <= radius;
      if (visible) region.explored[idx(x, y)] = true;
      if (!visible && !region.explored[idx(x, y)]) continue;
      const px = MAP.x + x * MAP.tileW; const py = MAP.y + y * MAP.tileH;
      if (visible && danger.has(`${x},${y}`)) {
        ctx.fillStyle = PALETTE.dangerBg; ctx.fillRect(px, py, MAP.tileW, MAP.tileH);
      }
      let ch = region.tiles[idx(x, y)];
      let color = TILE_COLORS[ch] || PALETTE.dim;
      if (ch === '.' || ch === ',' || ch === '=' || ch === '*') {
        // Deterministic shade variation so ice/snow/grass read as terrain,
        // not wallpaper: same tile, same shade, every frame.
        const shade = ((x * 31 + y * 17 + state.seed) % 5) / 5;
        ctx.globalAlpha = (visible ? 1 : 0.32) * (0.55 + shade * 0.45);
        color = ch === '=' || ch === '*' ? TILE_COLORS[ch] : region.tint;
        ctx.fillStyle = color;
        ctx.fillText(ch, px + 1, py + MAP.tileH / 2 + 1);
        ctx.globalAlpha = 1;
        continue;
      }
      ctx.globalAlpha = visible ? 1 : 0.32;
      ctx.fillStyle = color;
      ctx.fillText(ch, px + 1, py + MAP.tileH / 2 + 1);
      ctx.globalAlpha = 1;
    }
    // Items: gold gear, violet seals, the relic itself.
    for (const item of region.items) {
      const d = Math.max(Math.abs(item.x - p.x), Math.abs(item.y - p.y));
      if (d > radius && !region.explored[idx(item.x, item.y)]) continue;
      const px = MAP.x + item.x * MAP.tileW; const py = MAP.y + item.y * MAP.tileH;
      const glyph = item.kind === 'gear' ? GEAR[item.gear].glyph
        : item.kind === 'relic' ? 'Ω' : item.kind === 'seal' ? '§'
        : item.kind === 'herb' ? "'" : '$';
      ctx.fillStyle = item.kind === 'seal' ? PALETTE.violet : PALETTE.gold;
      ctx.fillText(glyph, px + 1, py + MAP.tileH / 2 + 1);
    }
    // Foes with their intent mark: ! means "this will hurt next turn".
    for (const foe of foesHere(state)) {
      const d = Math.max(Math.abs(foe.x - p.x), Math.abs(foe.y - p.y));
      if (d > radius) continue;
      const px = MAP.x + foe.x * MAP.tileW; const py = MAP.y + foe.y * MAP.tileH;
      ctx.fillStyle = foe.color;
      ctx.fillText(foe.glyph, px + 1, py + MAP.tileH / 2 + 1);
      const hot = ['strike', 'lunge', 'charge', 'steal', 'throw'].includes(foe.intent.type);
      if (hot || foe.stunned > 0 || foe.prone > 0) {
        ctx.font = 'bold 13px monospace';
        ctx.fillStyle = foe.stunned > 0 || foe.prone > 0 ? PALETTE.cyan : PALETTE.danger;
        ctx.fillText(foe.stunned > 0 ? 'z' : foe.prone > 0 ? '_' : '!', px + 10, py + 6);
        ctx.font = 'bold 20px monospace';
      }
      if (foe.hp < foe.maxHp) {
        ctx.fillStyle = PALETTE.danger;
        ctx.fillRect(px, py + MAP.tileH - 3, MAP.tileW * Math.max(0, foe.hp / foe.maxHp), 3);
      }
    }
    // The adventurer, unmissable.
    const px = MAP.x + p.x * MAP.tileW; const py = MAP.y + p.y * MAP.tileH;
    ctx.fillStyle = '#f5eeda'; ctx.fillRect(px - 1, py, MAP.tileW + 2, MAP.tileH);
    ctx.fillStyle = '#111'; ctx.fillText('@', px + 1, py + MAP.tileH / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }

  function drawHeader(state) {
    ctx.fillStyle = PALETTE.bg; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.ink; ctx.font = 'bold 34px monospace';
    ctx.fillText('WHEN THE MOUNTAIN CALLS', 16, 40);
    ctx.font = '16px monospace'; ctx.fillStyle = PALETTE.dim;
    ctx.fillText('an original ASCII roguelike · nine regions · one @ · keyboard turns', 16, 60);
    // Original ASCII summit art, drawn in code (credited in the panel).
    ctx.font = 'bold 15px monospace'; ctx.fillStyle = PALETTE.cyan;
    const art = ['   /\\   ', '  /  \\  ', ' / /\\ \\ ', '/_/  \\_\\'];
    art.forEach((row, i) => ctx.fillText(row, 560, 22 + i * 16));
    const region = regionOf(state);
    ctx.font = 'bold 17px monospace'; ctx.fillStyle = region.tint;
    ctx.fillText(`REGION ${state.regionIndex + 1}/9 · ${region.name}${region.changed ? ' · CHANGED' : ''}${state.night ? ' · NIGHT' : ''}`, PANEL.x, 34);
    ctx.font = '16px monospace'; ctx.fillStyle = PALETTE.dim;
    ctx.fillText(`SEED ${state.seed} (${state.world.seedName}) · TURN ${state.turn} · SCORE ${score(state)}`, PANEL.x, 58);
    if (state.banner) {
      ctx.font = 'bold 17px monospace'; ctx.fillStyle = PALETTE.gold;
      ctx.fillText(state.banner.slice(0, 68), 16, 80);
    }
  }

  function drawPanel(state) {
    const x = PANEL.x; const w = PANEL.w; const p = state.player;
    let y = MAP.y - 6;
    // Quest + true clue.
    panelBox(ctx, x, y, w, 112, `QUEST: ${state.world.quest.title}  [${state.phase.toUpperCase()}]`);
    ctx.font = '14.5px monospace'; ctx.fillStyle = PALETTE.ink;
    let ly = y + 44;
    for (const line of wrap(ctx, state.world.quest.goal, w - 24).slice(0, 2)) {
      ctx.fillText(line, x + 12, ly); ly += 18;
    }
    ctx.fillStyle = PALETTE.cyan;
    for (const line of wrap(ctx, state.world.clue, w - 24).slice(0, 2)) {
      ctx.fillText(line, x + 12, ly); ly += 18;
    }
    y += 118;
    // Status bars + supplies.
    panelBox(ctx, x, y, w, 112, `ADVENTURER @${inCover(state) ? ' · PINE COVER (-1 dmg)' : ''}`);
    bar(ctx, x + 12, y + 32, w - 24, 'HP', p.hp, p.maxHp, p.hp > 8 ? PALETTE.good : PALETTE.danger);
    bar(ctx, x + 12, y + 53, w - 24, 'STAMINA', p.stamina, 10, PALETTE.gold);
    bar(ctx, x + 12, y + 74, w - 24, 'WARMTH', p.warmth, 20, PALETTE.cyan);
    ctx.font = 'bold 14.5px monospace'; ctx.fillStyle = PALETTE.ink;
    ctx.fillText(`herbs(H) ${p.herbs} · stones(T) ${p.stones} · rations(E) ${p.rations} · NOISE ${state.noise}${state.noise >= 3 ? ' !' : ''}`, x + 12, y + 104);
    y += 118;
    // The tactical choice, named. This is the heart of every encounter.
    const threat = pressingThreat(state);
    panelBox(ctx, x, y, w, 104, threat ? '⚠ ORDINARY ENCOUNTER — YOUR CHOICE' : 'THE PASS AHEAD',
      threat ? PALETTE.danger : PALETTE.panelEdge);
    ly = y + 46;
    if (threat) {
      ctx.font = 'bold 15.5px monospace'; ctx.fillStyle = PALETTE.danger;
      ctx.fillText(`${threat.name} (${threat.glyph}) HP ${threat.hp}: ${threat.intent.label}`.slice(0, 60), x + 12, ly); ly += 20;
      ctx.fillStyle = PALETTE.ink; ctx.font = '14.5px monospace';
      const options = 'CHOICE: step out of the red · brace (.) · shove (F) into hazard · throw (T)' +
        (p.gear.has('bell') ? ' · ring bell (R)' : '') + (p.gear.has('lantern') ? ' · flare (L)' : '') +
        ' · hide in pines';
      for (const line of wrap(ctx, options, w - 24).slice(0, 2)) { ctx.fillText(line, x + 12, ly); ly += 18; }
    } else {
      ctx.fillStyle = PALETTE.ink; ctx.font = '14.5px monospace';
      const near = foesHere(state).filter((f) => Math.abs(f.x - p.x) + Math.abs(f.y - p.y) <= 14);
      const lines = near.length
        ? near.slice(0, 3).map((f) => `${f.glyph} ${f.name} HP ${f.hp} — ${f.intent.label}`)
        : ['No foe near. Follow > east; gold glyphs are gear,', '§ seals, Ω the relic, < the way home.'];
      for (const line of lines) { ctx.fillText(line.slice(0, 62), x + 12, ly); ly += 19; }
    }
    y += 110;
    // Gear: what you carry, what it opens, what is still ahead.
    panelBox(ctx, x, y, w, 142, 'GEAR — FOUND IN THE PASS, GATES DANGER');
    ctx.font = '13.5px monospace'; ly = y + 42;
    for (const [key, gear] of Object.entries(GEAR)) {
      const have = p.gear.has(key);
      ctx.fillStyle = have ? PALETTE.gold : PALETTE.faint;
      ctx.fillText(`${have ? '✓' : '·'} ${gear.glyph} ${gear.name} (R${gear.region + 1})`, x + 12, ly);
      ctx.fillStyle = have ? PALETTE.ink : PALETTE.dim;
      ctx.fillText(gear.use.slice(0, 32), x + 228, ly);
      ly += 14.5;
    }
    y += 148;
    // Nine-region pass map.
    panelBox(ctx, x, y, w, 96, 'THE PASS — 9 CONNECTED REGIONS');
    ctx.font = 'bold 14px monospace';
    REGIONS.forEach((spec, i) => {
      const bx = x + 12 + (i % 3) * 164; const by = y + 44 + Math.floor(i / 3) * 20;
      const here = i === state.regionIndex;
      ctx.fillStyle = here ? PALETTE.gold : i < state.regionIndex ? PALETTE.good : PALETTE.dim;
      ctx.fillText(`${here ? '@' : i + 1} ${spec.name.slice(0, 14)}${i === 8 ? ' Ω' : ''}`, bx, by);
    });
    y += 102;
    ctx.font = '13px monospace'; ctx.fillStyle = PALETTE.dim;
    ctx.fillText('Art & code: original ASCII glyphs by @jh-w, drawn in code.', x + 4, y + 4);
    ctx.fillText('No external/itch.io art pack used; no library. MIT.', x + 4, y + 21);
  }

  function drawBottom(state) {
    const y = MAP.y + H * MAP.tileH + 20;
    ctx.font = '15px monospace'; ctx.fillStyle = PALETTE.ink;
    state.log.slice(-3).forEach((line, i) => {
      ctx.globalAlpha = 0.55 + i * 0.22;
      ctx.fillText(`> ${line}`.slice(0, 80), 16, y + i * 18);
    });
    ctx.globalAlpha = 1;
    ctx.font = '14px monospace'; ctx.fillStyle = PALETTE.dim;
    CONTROLS.forEach((line, i) => ctx.fillText(line, PANEL.x, y - 4 + i * 16));
  }

  function drawEnd(state) {
    if (state.phase !== 'won' && state.phase !== 'dead') return;
    const w = 720; const h = 330; const x = (VIEW.width - w) / 2; const y = 200;
    ctx.fillStyle = '#080a10'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = state.phase === 'won' ? PALETTE.gold : PALETTE.danger;
    ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = state.phase === 'won' ? PALETTE.gold : PALETTE.danger;
    ctx.font = 'bold 34px monospace';
    ctx.fillText(state.phase === 'won' ? '★ QUEST COMPLETE ★' : '† THE MOUNTAIN KEEPS YOU †', VIEW.width / 2, y + 58);
    ctx.fillStyle = PALETTE.ink; ctx.font = '18px monospace';
    ctx.fillText(outcomeText(state), VIEW.width / 2, y + 96);
    ctx.font = '16px monospace'; ctx.fillStyle = PALETTE.dim;
    const rows = [
      `Seed ${state.seed} (${state.world.seedName}) · ${state.world.quest.title}`,
      `Turns ${state.turn} · Regions reached ${(state.maxRegion ?? state.regionIndex) + 1}/9 · Gear ${state.gearFound}/7`,
      `Foes down ${state.kills} · Dodges ${state.dodges} · Shoves ${state.shoves} · HP left ${state.player.hp}`,
      `FINAL SCORE ${score(state)}`,
      '',
      'Press N for a new seed — a new quest, clue and pass.',
    ];
    rows.forEach((row, i) => ctx.fillText(row, VIEW.width / 2, y + 140 + i * 28));
    ctx.textAlign = 'left';
  }

  return {
    draw(state, showHelp) {
      drawHeader(state);
      drawMap(state);
      drawPanel(state);
      drawBottom(state);
      if (showHelp) {
        ctx.fillStyle = 'rgba(8,10,16,0.94)'; ctx.fillRect(240, 130, 800, 520);
        ctx.strokeStyle = PALETTE.gold; ctx.strokeRect(240, 130, 800, 520);
        ctx.fillStyle = PALETTE.ink; ctx.font = '16px monospace';
        const lines = [
          'HOW TO PLAY — WHEN THE MOUNTAIN CALLS', '',
          'Cross 9 seeded regions (>) to the Summit, finish the one',
          'quest your seed chose, then return home (<) through a pass',
          'that has CHANGED: night, avalanche rubble, risen lake, wolves.',
          '',
          'Every foe telegraphs its next move in red. An ordinary',
          'encounter is a choice: step out, brace (.), shove (F) into',
          'water/scree/fire, throw a stone (T), ring the bell (R),',
          'flare the lantern (L), or take pine cover (T tiles).',
          '',
          'Gear gates danger: lantern=cave, rope=chasm, crampons=ice,',
          'cloak=wind, bell=wraiths, pick=rubble, axe=damage. Each',
          'danger also has a free, risky way past. Death ends the run.',
          '', 'Press ? or Esc to close.',
        ];
        lines.forEach((line, i) => ctx.fillText(line, 280, 176 + i * 26));
      }
      drawEnd(state);
    },
  };
}
