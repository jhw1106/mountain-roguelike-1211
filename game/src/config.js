// config.js — every tuning number, name and colour for When the Mountain Calls.
// The whole game is drawn as coloured ASCII glyphs on one 1280x800 canvas:
// a 46x26 tile map on the left, a dense status panel on the right, a log below.

export const VIEW = { width: 1280, height: 800 };
export const MAP = { w: 46, h: 26, x: 14, y: 92, tileW: 16, tileH: 24 };
export const PANEL = { x: 762, w: 504 };

export const PLAYER = {
  maxHp: 24, maxStamina: 10, maxWarmth: 20,
  baseDamage: 3, herbs: 2, stones: 6, rations: 2,
};

// The nine regions of the pass, west trailhead to summit, in walking order.
// `gate` names the danger that shapes the region; `gear` is found one region
// before the danger that needs it, so the pass teaches before it tests.
export const REGIONS = [
  { name: 'Trailhead Pines', biome: 'pine', ground: '.', tint: '#9fd49a', cold: 0,
    blurb: 'Smoke, pine resin, and the last warm fire.' },
  { name: 'Scree Slope', biome: 'scree', ground: ',', tint: '#d8c49a', cold: 0,
    blurb: 'Loose stone talks. Everything here hears you.' },
  { name: 'Echo Cave', biome: 'cave', ground: '.', tint: '#a8b8d8', cold: 1,
    blurb: 'Dark, dripping, and wider than it sounds.' },
  { name: 'Frozen Lake', biome: 'lake', ground: '=', tint: '#aee6f5', cold: 2,
    blurb: 'Black ice over black water. It sings underfoot.' },
  { name: 'Wind Ridge', biome: 'ridge', ground: '.', tint: '#cfd8dc', cold: 2,
    blurb: 'The wind edits your plans every third turn.' },
  { name: 'Ruined Shrine', biome: 'shrine', ground: '.', tint: '#e6c8f0', cold: 1,
    blurb: 'Bells with no ropes. Something still rings them.' },
  { name: 'The Glacier', biome: 'glacier', ground: '*', tint: '#dff4ff', cold: 3,
    blurb: 'Old ice, new cracks, and rubble like a locked door.' },
  { name: 'Beast Hollow', biome: 'hollow', ground: '.', tint: '#f0b49a', cold: 2,
    blurb: 'Bones sorted by size. Not by the wind.' },
  { name: 'The Summit', biome: 'summit', ground: '*', tint: '#ffffff', cold: 3,
    blurb: 'The mountain is listening. Finish it, then run home.' },
];

// Gear found in the pass. Each piece opens a danger and adds a verb:
// a decision, not just a bigger number.
export const GEAR = {
  lantern:  { glyph: '(', name: 'Storm Lantern', region: 0,
    use: 'Lights the cave; flare (L) blinds beasts' },
  rope:     { glyph: '&', name: 'Climbing Rope', region: 1,
    use: 'Cross chasms (C) instead of the goat ledge' },
  crampons: { glyph: ']', name: 'Iron Crampons', region: 3,
    use: 'No sliding on ice; +1 kick vs prone foes' },
  cloak:    { glyph: '[', name: 'Wind Cloak', region: 4,
    use: 'Wind cannot push you; strike from cover +1' },
  bell:     { glyph: '!', name: 'Shrine Bell', region: 5,
    use: 'Ring (R): stuns nearby foes, but noise +3' },
  pick:     { glyph: '/', name: 'Ice Pick', region: 6,
    use: 'Break rubble (%); +1 damage, digs shortcuts' },
  axe:      { glyph: ')', name: 'Ice Axe', region: 7,
    use: '+2 damage; shoves (F) hit like a landslide' },
};

export const QUESTS = {
  relic: {
    title: 'RECOVER THE RELIC',
    goal: 'Take the Sun Relic (Ω) from the Summit, then return to the trailhead (<).',
  },
  curse: {
    title: 'BREAK THE CURSE',
    goal: 'Break the three seals (§) in clue order, then return to the trailhead (<).',
  },
  beast: {
    title: 'DRIVE OUT THE BEAST',
    goal: 'Wound the Summit Beast (B) three times to drive it off, then return (<).',
  },
};

export const PALETTE = {
  bg: '#0d1117', panel: '#131a24', panelEdge: '#2e3d52',
  ink: '#e8e3d3', dim: '#8b98a8', faint: '#46536a',
  gold: '#ffd166', danger: '#ff5d5d', dangerBg: '#5a1620',
  good: '#7ee787', cyan: '#6ee7e0', violet: '#d8a7ff',
  rock: '#5b6b82', pine: '#3f9e57', water: '#2e7fd9', ice: '#bfe9ff',
  fire: '#ffb347', scree: '#c9a86a', snow: '#eef6ff',
};

export const CONTROLS = [
  'Move/attack  arrows · WASD · numpad diagonals',
  'Brace .   Shove F   Throw stone T   Bell R',
  'Lantern L   Herb H   Eat E   Wait Space',
  'New seed N   Help ?   (bump a foe to strike)',
];
