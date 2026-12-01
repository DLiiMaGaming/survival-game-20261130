// crafting.js — inventory, recipes and building. One job: turn gathered
// resources into the things that keep Wren alive, and say why a craft fails.
import { RECIPES, ITEM_DEFS } from './config.js';
import { addStructure, nearestCampfire, feedFire } from './world.js';

export const INVENTORY_ORDER = ['wood', 'stone', 'berry', 'fiber', 'ember', 'spear', 'torch', 'bandage'];

export function invCount(player, item) {
  return player.inv[item] || 0;
}

export function addItems(player, yields) {
  for (const [item, n] of Object.entries(yields)) {
    player.inv[item] = (player.inv[item] || 0) + n;
  }
}

export function canAfford(player, cost) {
  return Object.entries(cost).every(([item, n]) => (player.inv[item] || 0) >= n);
}

export function missingFor(player, cost) {
  return Object.entries(cost)
    .filter(([item, n]) => (player.inv[item] || 0) < n)
    .map(([item, n]) => ITEM_DEFS[item].name + ' ' + (player.inv[item] || 0) + '/' + n);
}

// Try a recipe. Returns {ok, message}. Placed structures go into the world.
export function craft(world, player, recipeId, placeX, placeY) {
  const recipe = RECIPES[recipeId];
  if (!recipe) return { ok: false, message: 'Unknown recipe.' };
  if (!canAfford(player, recipe.cost)) {
    return { ok: false, message: 'Need ' + missingFor(player, recipe.cost).join(', ') + '.' };
  }
  if (recipe.needsFire && !nearestCampfire(world, player.x, player.y, 170)) {
    return { ok: false, message: 'Roast berries only beside a lit campfire.' };
  }
  for (const [item, n] of Object.entries(recipe.cost)) player.inv[item] -= n;

  if (recipeId === 'campfire' || recipeId === 'wall') {
    addStructure(world, recipeId, placeX, placeY);
    return { ok: true, message: recipe.name + ' built!' };
  }
  if (recipeId === 'torch') {
    player.inv.torch = (player.inv.torch || 0) + 1;
    return { ok: true, message: 'Torch crafted. It lights your steps.' };
  }
  if (recipeId === 'spear') {
    player.inv.spear = (player.inv.spear || 0) + 1;
    return { ok: true, message: 'Spear crafted. Click to strike!' };
  }
  if (recipeId === 'bandage') {
    player.inv.bandage = (player.inv.bandage || 0) + 1;
    return { ok: true, message: 'Bandage crafted. Press 4 to use it.' };
  }
  if (recipeId === 'cookedBerry') {
    player.hunger = Math.min(100, player.hunger + 34);
    return { ok: true, message: 'Roasted berries: +34 hunger.' };
  }
  return { ok: true, message: recipe.name + ' crafted!' };
}

// Feed one wood into the nearest lit campfire. Returns wood used (0 or 1).
export function stokeFire(world, player) {
  const fire = nearestCampfire(world, player.x, player.y, 170);
  if (!fire) return { ok: false, message: 'No lit campfire nearby.' };
  if ((player.inv.wood || 0) < 1) return { ok: false, message: 'No pinewood to burn.' };
  const used = feedFire(fire, 1);
  if (used > 0) {
    player.inv.wood -= 1;
    return { ok: true, message: 'Fire stoked. +25 fuel.' };
  }
  return { ok: false, message: 'The fire is already full.' };
}

// Relight a dead campfire with one ember + one wood.
export function relightFire(world, player) {
  const dead = world.structures.find(
    (s) => s.kind === 'campfire' && !s.lit && Math.hypot(s.x - player.x, s.y - player.y) < 170,
  );
  if (!dead) return { ok: false, message: 'No cold campfire nearby.' };
  if ((player.inv.ember || 0) < 1 || (player.inv.wood || 0) < 1) {
    return { ok: false, message: 'Relight needs 1 ember shard + 1 pinewood.' };
  }
  player.inv.ember -= 1;
  player.inv.wood -= 1;
  dead.lit = true;
  dead.fuel = 50;
  return { ok: true, message: 'The campfire catches again!' };
}
