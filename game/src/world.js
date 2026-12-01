// world.js — the Vale itself: terrain, resource nodes, the day-night clock,
// weather, and every built structure (campfires, walls, torches).
// Pure simulation: no canvas, no DOM, so Node can import and test it.
import {
  WORLD_W,
  WORLD_H,
  DAY_LENGTH_S,
  DAYLIGHT_FRACTION,
  CAMPFIRE_FUEL_MAX,
  CAMPFIRE_FUEL_BURN_PER_S,
  YIELDS,
} from './config.js';
import { mulberry32, range, rangeInt, clamp, dist } from './random.js';

export const NODE_RADIUS = {
  tree: 26,
  emberwood: 26,
  rock: 24,
  bush: 22,
  grass: 16,
};

export function makeWorld(seed = 20261130) {
  const rng = mulberry32(seed);
  const world = {
    seed,
    time: 26, // seconds into the day cycle; starts mid-morning
    day: 1,
    weather: 'clear', // clear | rain | embers
    weatherT: 0,
    weatherDuration: 90,
    nodes: [],
    structures: [], // {kind:'campfire'|'wall'|'torch', x, y, fuel, lit}
    ponds: [],
    stumps: [],
  };

  // Two ponds the player must walk around.
  world.ponds.push({ x: 560, y: 420, rx: 190, ry: 120 });
  world.ponds.push({ x: 1980, y: 1290, rx: 220, ry: 130 });

  const farFromPond = (x, y, pad) =>
    world.ponds.every((p) => {
      const dx = (x - p.x) / (p.rx + pad);
      const dy = (y - p.y) / (p.ry + pad);
      return dx * dx + dy * dy > 1;
    });
  const farFromSpawn = (x, y) => dist(x, y, WORLD_W / 2, WORLD_H / 2) > 180;

  function scatter(kind, count, margin) {
    let placed = 0;
    let tries = 0;
    while (placed < count && tries < count * 30) {
      tries++;
      const x = range(rng, margin, WORLD_W - margin);
      const y = range(rng, margin, WORLD_H - margin);
      if (!farFromPond(x, y, 60) || !farFromSpawn(x, y)) continue;
      if (world.nodes.some((n) => dist(n.x, n.y, x, y) < 90)) continue;
      world.nodes.push({
        kind,
        x,
        y,
        hp: kind === 'rock' ? 3 : kind === 'grass' ? 1 : 4,
        maxHp: kind === 'rock' ? 3 : kind === 'grass' ? 1 : 4,
        sway: rng() * Math.PI * 2,
      });
      placed++;
    }
  }

  scatter('tree', 46, 90);
  scatter('emberwood', 12, 90);
  scatter('rock', 26, 90);
  scatter('bush', 24, 90);
  scatter('grass', 40, 70);

  return world;
}

// --- day / night -----------------------------------------------------------

export function timeOfDay(world) {
  return world.time / DAY_LENGTH_S; // 0..1
}

export function isNight(world) {
  return timeOfDay(world) >= DAYLIGHT_FRACTION;
}

// 0 = pitch dark, 1 = full daylight. Smooth dawn/dusk ramps.
export function daylight(world) {
  const t = timeOfDay(world);
  const dusk = 0.09; // length of each ramp, in cycle fraction
  if (t < DAYLIGHT_FRACTION - dusk) return 1;
  if (t < DAYLIGHT_FRACTION) return 1 - (t - (DAYLIGHT_FRACTION - dusk)) / dusk;
  if (t < 1 - dusk) return 0;
  return (t - (1 - dusk)) / dusk;
}

export function clockLabel(world) {
  // Map the cycle onto a 06:00 -> 06:00 clock.
  const mins = Math.floor(timeOfDay(world) * 24 * 60) + 6 * 60;
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

export function advanceWorld(world, dt) {
  world.time += dt;
  if (world.time >= DAY_LENGTH_S) {
    world.time -= DAY_LENGTH_S;
    world.day += 1;
    // A new day regrows a few nodes so the Vale never runs dry.
    regrow(world);
  }
  world.weatherT += dt;
  if (world.weatherT >= world.weatherDuration) {
    world.weatherT = 0;
    const roll = Math.random();
    if (world.weather === 'clear') {
      world.weather = roll < 0.45 ? 'rain' : roll < 0.75 ? 'embers' : 'clear';
      world.weatherDuration = world.weather === 'clear' ? 60 : 45 + Math.random() * 40;
    } else {
      world.weather = 'clear';
      world.weatherDuration = 70 + Math.random() * 60;
    }
  }
  // Campfires burn fuel; rain snuffs unprotected flames faster.
  for (const s of world.structures) {
    if (s.kind !== 'campfire' || !s.lit) continue;
    const burn = CAMPFIRE_FUEL_BURN_PER_S * (world.weather === 'rain' ? 1.5 : 1);
    s.fuel -= burn * dt;
    if (s.fuel <= 0) {
      s.fuel = 0;
      s.lit = false;
    }
  }
}

function regrow(world) {
  const rng = mulberry32(world.seed + world.day * 7919);
  const kinds = ['tree', 'bush', 'grass', 'rock'];
  for (let i = 0; i < 6; i++) {
    const kind = kinds[Math.floor(rng() * kinds.length)];
    const x = range(rng, 90, WORLD_W - 90);
    const y = range(rng, 90, WORLD_H - 90);
    if (world.nodes.some((n) => dist(n.x, n.y, x, y) < 90)) continue;
    if (world.ponds.some((p) => {
      const dx = (x - p.x) / (p.rx + 60);
      const dy = (y - p.y) / (p.ry + 60);
      return dx * dx + dy * dy <= 1;
    })) continue;
    world.nodes.push({
      kind,
      x,
      y,
      hp: kind === 'rock' ? 3 : kind === 'grass' ? 1 : 4,
      maxHp: kind === 'rock' ? 3 : kind === 'grass' ? 1 : 4,
      sway: rng() * Math.PI * 2,
    });
  }
}

// --- gathering -------------------------------------------------------------

export function nearestNode(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const n of world.nodes) {
    const d = dist(x, y, n.x, n.y);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

// One gather hit on a node. Returns the yield object when the node breaks.
export function gatherHit(world, node) {
  node.hp -= 1;
  if (node.hp > 0) return null;
  const i = world.nodes.indexOf(node);
  if (i >= 0) world.nodes.splice(i, 1);
  world.stumps.push({ x: node.x, y: node.y, kind: node.kind });
  if (world.stumps.length > 40) world.stumps.shift();
  return { ...YIELDS[node.kind] };
}

// --- structures ------------------------------------------------------------

export function addStructure(world, kind, x, y) {
  const s = { kind, x, y, fuel: kind === 'campfire' ? CAMPFIRE_FUEL_MAX : 0, lit: kind !== 'wall' };
  world.structures.push(s);
  return s;
}

export function nearestCampfire(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const s of world.structures) {
    if (s.kind !== 'campfire' || !s.lit) continue;
    const d = dist(x, y, s.x, s.y);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

export function feedFire(structure, wood) {
  if (structure.kind !== 'campfire') return 0;
  const room = CAMPFIRE_FUEL_MAX - structure.fuel;
  const fed = Math.min(room, wood * 25);
  structure.fuel += fed;
  if (fed > 0) structure.lit = true;
  return fed / 25; // wood actually consumed
}

export function inPond(world, x, y) {
  return world.ponds.some((p) => {
    const dx = (x - p.x) / p.rx;
    const dy = (y - p.y) / p.ry;
    return dx * dx + dy * dy <= 1;
  });
}

export function blockedByWall(world, x, y, radius) {
  for (const s of world.structures) {
    if (s.kind !== 'wall') continue;
    if (Math.abs(x - s.x) < 26 + radius && Math.abs(y - s.y) < 10 + radius) return true;
  }
  return false;
}

export function clampToWorld(x, y) {
  return {
    x: clamp(x, 40, WORLD_W - 40),
    y: clamp(y, 40, WORLD_H - 40),
  };
}
