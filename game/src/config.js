// config.js — tuning, palette and recipes for Emberfall Vale.
// One job: every number the game balances on lives here, so tuning never
// hides inside the simulation code.
export const WORLD_W = 2560;
export const WORLD_H = 1760;
export const VIEW_W = 1280;
export const VIEW_H = 800;

// A full day lasts 240 seconds of play: 150 s daylight, 90 s night.
export const DAY_LENGTH_S = 240;
export const DAYLIGHT_FRACTION = 0.625; // first 62.5% of the cycle is day

export const PLAYER_SPEED = 215; // px per second
export const PLAYER_RADIUS = 16;
export const PLAYER_MAX_HEALTH = 100;
export const PLAYER_MAX_HUNGER = 100;
export const HUNGER_DRAIN_PER_S = 0.55; // hunger drains slowly all day
export const HUNGER_DRAIN_NIGHT = 0.9; // cold nights burn more
export const STARVE_DAMAGE_PER_S = 2.5; // health lost while hunger is 0
export const WOLF_DAMAGE = 12;
export const WOLF_ATTACK_COOLDOWN_S = 1.1;
export const WOLF_SPEED = 132;
export const WOLF_SPEED_DAY = 88; // wolves are sluggish and rare by day
export const WOLF_HP = 30;
export const WOLF_FEAR_RADIUS = 190; // wolves keep out of campfire light
export const SPEAR_DAMAGE = 15;
export const SPEAR_RANGE = 64;
export const SPEAR_SWING_S = 0.32;
export const SPEAR_LUNGE_PX = 60; // Wren steps into the swing
export const HIT_STOP_S = 0.09; // freeze on a spear hit, so it lands
export const BITE_KNOCKBACK_PX = 48; // Wren is shoved when bitten
export const GATHER_RANGE = 78;
export const GATHER_TIME_S = 0.55;

// An ember flare (G) costs one ember shard, burns 6 s, and scares every
// wolf inside its radius off — ember for safety, or ember for relight.
export const FLARE_EMBER_COST = 1;
export const FLARE_DURATION_S = 6;
export const FLARE_RADIUS = 280;
export const FLARE_THROW_RANGE = 220; // how far Wren can throw one

export const CAMPFIRE_FUEL_MAX = 100;
export const CAMPFIRE_FUEL_BURN_PER_S = 0.45;
export const CAMPFIRE_LIGHT_RADIUS = 300;
export const CAMPFIRE_WARM_RADIUS = 150;
export const TORCH_LIGHT_RADIUS = 130;

export const BERRY_FOOD = 14;
export const COOKED_BERRY_FOOD = 34;
export const COOK_TIME_S = 4;

// What a node yields when fully gathered.
export const YIELDS = {
  tree: { wood: 3 },
  emberwood: { wood: 2, ember: 1 },
  rock: { stone: 3 },
  bush: { berry: 4 },
  grass: { fiber: 2 },
};

// Recipes: cost in inventory counts, and what they make.
export const RECIPES = {
  campfire: {
    name: 'Campfire',
    cost: { wood: 5, stone: 3 },
    desc: 'Light + warmth. Wolves fear it. Burns wood as fuel.',
  },
  torch: {
    name: 'Torch',
    cost: { wood: 2, ember: 1 },
    desc: 'Portable light. Wolves keep a little distance.',
  },
  spear: {
    name: 'Spear',
    cost: { wood: 3, stone: 2 },
    desc: 'Click to strike. 15 damage, keeps wolves off you.',
  },
  wall: {
    name: 'Palisade',
    cost: { wood: 4 },
    desc: 'A wooden wall. Wolves must walk around it.',
  },
  cookedBerry: {
    name: 'Roast berries',
    cost: { berry: 2 },
    needsFire: true,
    desc: 'Cook by a campfire. +34 hunger instead of +14.',
  },
  bandage: {
    name: 'Fiber bandage',
    cost: { fiber: 3 },
    desc: 'Press 4 to use. Restores 25 health.',
  },
};

export const ITEM_DEFS = {
  wood: { name: 'Pinewood', color: '#b07a3e' },
  stone: { name: 'Flintstone', color: '#9aa0a8' },
  berry: { name: 'Sunberry', color: '#e4574f' },
  fiber: { name: 'Meadow fiber', color: '#c9b458' },
  ember: { name: 'Ember shard', color: '#ff9a3c' },
  spear: { name: 'Spear', color: '#d8c49a' },
  torch: { name: 'Torch', color: '#ffb347' },
  bandage: { name: 'Bandage', color: '#e8e0c8' },
};

export const PALETTE = {
  grassDay: '#6f9e4f',
  grassDusk: '#7d7a4a',
  grassNight: '#2c3a2e',
  dirt: '#8a6a45',
  water: '#3f7d8c',
  waterNight: '#1e3a4a',
  tree: '#2f6b34',
  treeTrunk: '#6b4a2a',
  emberwood: '#c96a1e',
  rock: '#8d9299',
  bush: '#3f7d3a',
  berryDot: '#e4574f',
  player: '#f2c14e',
  playerCloak: '#7a4a2b',
  wolf: '#3a3f4a',
  wolfEye: '#ff5a3c',
  wisp: '#ffd97a',
  fireCore: '#ffd23c',
  fireMid: '#ff8a2a',
  fireEdge: '#e2481f',
  flareCore: '#fff3c4',
  flareGlow: '#ff7a1e',
  hudBg: 'rgba(24, 18, 12, 0.78)',
  hudText: '#f5e6c8',
  hudAccent: '#ffb347',
};
