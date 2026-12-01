// shots.js — deterministic demo scenes for screenshots (?shot=1..4).
// One job: put the live game into its best, most complete state so a
// screenshot shows the whole survival game at a glance. These scenes only
// arrange state the player could reach by playing; the game still renders
// and simulates itself.
import { DAY_LENGTH_S } from './config.js';
import { makeWolf } from './entities.js';
import { addStructure } from './world.js';

function setTime(world, fraction) {
  world.time = fraction * DAY_LENGTH_S;
}

function stockInv(player, inv) {
  player.inv = { wood: 0, stone: 0, berry: 0, fiber: 0, ember: 0, ...inv };
}

function buildCamp(game, x, y, withWalls) {
  const { world, player } = game;
  player.x = x;
  player.y = y;
  const fire = addStructure(world, 'campfire', x + 90, y + 40);
  fire.fuel = 82;
  if (withWalls) {
    addStructure(world, 'wall', x - 90, y - 70);
    addStructure(world, 'wall', x - 20, y - 70);
    addStructure(world, 'wall', x + 50, y - 70);
    addStructure(world, 'wall', x - 90, y + 110);
    addStructure(world, 'wall', x + 150, y + 110);
  }
  addStructure(world, 'torch', x - 60, y + 60);
  return fire;
}

function placeWolves(game, spots) {
  for (const [x, y] of spots) game.wolves.push(makeWolf(x, y));
}

// Shot 1 (cover): deep night at a defended camp — campfire lit, palisade,
// torch, wolves circling the firelight, full inventory, spear in hand.
// Wren stands one step from the fire, so the character, the flame and a
// wolf all sit in the middle third of the shrunk cover.
export function shotNight(game) {
  const { world, player } = game;
  setTime(world, 0.86);
  world.weather = 'clear';
  buildCamp(game, 1280, 880, true);
  player.x = 1330;
  player.y = 905;
  stockInv(player, { wood: 9, stone: 6, berry: 7, fiber: 5, ember: 3, spear: 1, torch: 1 });
  player.health = 86;
  player.hunger = 64;
  placeWolves(game, [
    [1090, 700],
    [1560, 690],
    [1620, 1060],
  ]);
  game.camera.x = 1280;
  game.camera.y = 880;
}

// Shot 2: bright midday gathering — Wren chopping an emberwood tree beside
// a berry bush, sun high, inventory filling up. A campfire and a palisade
// already stand at the frame edge and a wolf waits at the treeline, so the
// day shot shows gathering AND building AND the threat, like every other.
export function shotDay(game) {
  const { world, player } = game;
  setTime(world, 0.2);
  world.weather = 'clear';
  player.x = 1280;
  player.y = 880;
  stockInv(player, { wood: 6, stone: 4, berry: 5, fiber: 3, ember: 1 });
  player.health = 100;
  player.hunger = 88;
  // Put an emberwood and a bush right in front of the player.
  world.nodes.push({ kind: 'emberwood', x: 1345, y: 830, hp: 4, maxHp: 4, sway: 0.4 });
  world.nodes.push({ kind: 'bush', x: 1200, y: 960, hp: 4, maxHp: 4, sway: 1.1 });
  world.nodes.push({ kind: 'tree', x: 1450, y: 960, hp: 4, maxHp: 4, sway: 2.0 });
  // Proof of building: a lit campfire and a palisade at the frame edge.
  const fire = addStructure(world, 'campfire', 1640, 1020);
  fire.fuel = 80;
  addStructure(world, 'wall', 1620, 700);
  // And the threat: one wolf at the treeline, watching.
  placeWolves(game, [[1760, 640]]);
  game.camera.x = 1280;
  game.camera.y = 880;
}

// Shot 3: dusk craft — the craft menu open, campfire lit, walls half built,
// a wolf at the treeline as the light fails.
export function shotCraft(game) {
  const { world, player } = game;
  setTime(world, 0.6);
  world.weather = 'clear';
  buildCamp(game, 1280, 880, true);
  stockInv(player, { wood: 12, stone: 8, berry: 6, fiber: 6, ember: 2, spear: 1 });
  player.health = 92;
  player.hunger = 71;
  placeWolves(game, [[950, 700]]);
  game.craftOpen = true;
  game.camera.x = 1280;
  game.camera.y = 880;
}

// Shot 4: rainy night, low hunger — fire flickering in the rain, a wolf
// close enough to bite, Wren hungry and hurt. The trade-off shot.
export function shotStorm(game) {
  const { world, player } = game;
  setTime(world, 0.8);
  world.weather = 'rain';
  world.weatherDuration = 999;
  buildCamp(game, 1280, 880, false);
  stockInv(player, { wood: 2, stone: 1, berry: 1, fiber: 2, ember: 0, spear: 1, torch: 1 });
  player.health = 41;
  player.hunger = 18;
  placeWolves(game, [
    [1420, 800],
    [1150, 1040],
  ]);
  game.camera.x = 1280;
  game.camera.y = 880;
}

export const SHOTS = { 1: shotNight, 2: shotDay, 3: shotCraft, 4: shotStorm };

export function applyShot(game, n) {
  const fn = SHOTS[n];
  if (!fn) return false;
  game.hideHint = true;
  fn(game);
  return true;
}
