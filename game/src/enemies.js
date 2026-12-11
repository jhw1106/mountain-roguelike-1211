// enemies.js — the pass's inhabitants and, crucially, their telegraphed
// intents. Every foe declares what it will do next turn (a highlighted
// tile, a charge line, a guard stance), so an ordinary encounter is a
// real choice: step out, brace, shove into a hazard, throw, ring, hide.

export const FOES = {
  wolf:   { glyph: 'w', name: 'Pass Wolf', hp: 7, dmg: 3, color: '#c8d2e0',
    trait: 'Lunges 2 tiles in a line; pack-mates flank for +1' },
  goat:   { glyph: 'g', name: 'Cliff Goat', hp: 6, dmg: 3, color: '#e8dcc0',
    trait: 'Telegraphs a charge line; shove it off its line' },
  crow:   { glyph: 'c', name: 'Thief Crow', hp: 3, dmg: 1, color: '#9aa7ff',
    trait: 'Steals a herb or ration, then flees to the rocks' },
  bandit: { glyph: 'b', name: 'Pass Bandit', hp: 10, dmg: 3, color: '#ff9d76',
    trait: 'Guards frontally (no damage); flank, shove or throw' },
  wraith: { glyph: 'W', name: 'Shrine Wraith', hp: 8, dmg: 4, color: '#d8a7ff',
    trait: 'Only lantern-light, bell and salted steel bite it' },
  marmot: { glyph: 'm', name: 'Alarm Marmot', hp: 2, dmg: 0, color: '#d8b48a',
    trait: 'Runs screaming; noise +2 and the pack comes' },
  beast:  { glyph: 'B', name: 'Summit Beast', hp: 30, dmg: 5, color: '#ff5d5d',
    trait: 'Wound it 3 times to drive it off the mountain' },
};

let nextId = 1;
export function makeFoe(kind, x, y, regionIndex) {
  const base = FOES[kind];
  const scale = regionIndex >= 6 ? 2 : regionIndex >= 3 ? 1 : 0;
  return {
    id: nextId++, kind, glyph: base.glyph, name: base.name,
    x, y, hp: base.hp + scale, maxHp: base.hp + scale,
    dmg: base.dmg, color: base.color, trait: base.trait,
    intent: { type: 'stalk', label: 'stalking', tiles: [] },
    stunned: 0, prone: 0, guardDir: null, wounds: 0, fled: false,
  };
}

export const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export const adjacent = (a, b) => dist(a, b) === 1;

/** Tiles a charge/lunge would cross, for the red telegraph on the map. */
export function lineTiles(from, dx, dy, length) {
  const tiles = [];
  for (let i = 1; i <= length; i++) tiles.push({ x: from.x + dx * i, y: from.y + dy * i });
  return tiles;
}

/**
 * Decide (and declare) a foe's next action. Pure: reads the board through
 * `passable(x,y)` and returns an intent the renderer can draw and game.js
 * can resolve after the player acts. The declaration is always honest.
 */
export function planIntent(foe, player, passable) {
  if (foe.stunned > 0) return { type: 'stunned', label: 'STUNNED — free hit!', tiles: [] };
  if (foe.prone > 0) return { type: 'prone', label: 'PRONE — crampons kick +1', tiles: [] };
  const dx = Math.sign(player.x - foe.x);
  const dy = Math.sign(player.y - foe.y);
  const d = dist(foe, player);
  const sameRow = foe.y === player.y; const sameCol = foe.x === player.x;

  switch (foe.kind) {
    case 'wolf':
      if (d === 2 && (sameRow || sameCol)) {
        return { type: 'lunge', dx, dy, label: `LUNGE ${dirName(dx, dy)} — hits your tile!`,
          tiles: lineTiles(foe, dx, dy, 2) };
      }
      if (adjacent(foe, player)) return strike(foe, player, 'SNAP at your tile');
      return { type: 'stalk', label: 'circling for a lunge line', tiles: [] };
    case 'goat':
      if (d >= 2 && d <= 4 && (sameRow || sameCol)) {
        return { type: 'charge', dx, dy, label: `CHARGE ${dirName(dx, dy)} — leave the line!`,
          tiles: lineTiles(foe, dx, dy, d) };
      }
      if (adjacent(foe, player)) return strike(foe, player, 'BUTT at your tile');
      return { type: 'stalk', label: 'pawing the scree, lining up', tiles: [] };
    case 'crow':
      if (adjacent(foe, player)) {
        return { type: 'steal', label: 'STEAL from your pack, then flee!', tiles: [{ x: player.x, y: player.y }] };
      }
      return { type: 'stalk', label: 'eyeing your pack', tiles: [] };
    case 'bandit':
      if (d === 3 && (sameRow || sameCol)) {
        return { type: 'throw', label: 'THROW a stone at your tile', tiles: [{ x: player.x, y: player.y }] };
      }
      if (adjacent(foe, player)) {
        return foe.guardDir
          ? { type: 'guard', label: 'GUARDING front — flank/shove/throw!', tiles: [] }
          : strike(foe, player, 'CUT at your tile');
      }
      return { type: 'stalk', label: 'closing, blade low', tiles: [] };
    case 'wraith':
      if (adjacent(foe, player)) return strike(foe, player, 'CHILL DRAIN at your tile');
      if (d === 2) return { type: 'drift', label: 'drifting through stone toward you', tiles: [] };
      return { type: 'stalk', label: 'watching from the cold', tiles: [] };
    case 'marmot':
      return { type: 'alarm', label: 'SCREAM — noise +2, pack comes!', tiles: [] };
    case 'beast':
      if (d >= 2 && d <= 4 && (sameRow || sameCol)) {
        return { type: 'charge', dx, dy, label: `BEAST CHARGE ${dirName(dx, dy)} — move!`,
          tiles: lineTiles(foe, dx, dy, d) };
      }
      if (adjacent(foe, player)) return strike(foe, player, 'MAUL at your tile');
      return { type: 'stalk', label: 'pacing the stone ring', tiles: [] };
    default:
      return { type: 'stalk', label: 'watching', tiles: [] };
  }
}

function strike(foe, player, label) {
  return { type: 'strike', label, tiles: [{ x: player.x, y: player.y }] };
}

export function dirName(dx, dy) {
  const names = { '0,-1': 'N', '1,-1': 'NE', '1,0': 'E', '1,1': 'SE',
    '0,1': 'S', '-1,1': 'SW', '-1,0': 'W', '-1,-1': 'NW' };
  return names[`${dx},${dy}`] || '';
}
