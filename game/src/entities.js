// entities.js — the living things: Wren the player, Gloomwolves, Emberwisps,
// ember flares, and the particles / floating texts that make hits and
// pickups read instantly. Pure simulation: no canvas, no DOM, so Node can
// import and test it.
import {
  WORLD_W,
  WORLD_H,
  PLAYER_SPEED,
  PLAYER_RADIUS,
  PLAYER_MAX_HEALTH,
  PLAYER_MAX_HUNGER,
  HUNGER_DRAIN_PER_S,
  HUNGER_DRAIN_NIGHT,
  STARVE_DAMAGE_PER_S,
  WOLF_DAMAGE,
  WOLF_ATTACK_COOLDOWN_S,
  WOLF_SPEED,
  WOLF_SPEED_DAY,
  WOLF_HP,
  WOLF_FEAR_RADIUS,
  SPEAR_DAMAGE,
  SPEAR_RANGE,
  SPEAR_SWING_S,
  SPEAR_LUNGE_PX,
  HIT_STOP_S,
  BITE_KNOCKBACK_PX,
  FLARE_EMBER_COST,
  FLARE_DURATION_S,
  FLARE_RADIUS,
  CAMPFIRE_WARM_RADIUS,
} from './config.js';
import { clamp, dist, range } from './random.js';
import {
  isNight,
  nearestCampfire,
  inPond,
  blockedByWall,
  clampToWorld,
} from './world.js';

export function makePlayer(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    facing: 1, // 1 right, -1 left
    health: PLAYER_MAX_HEALTH,
    hunger: PLAYER_MAX_HUNGER,
    walkPhase: 0,
    moving: false,
    swingT: 0, // spear swing timer
    swingAngle: 0,
    hitStopT: 0, // freeze timer after a spear hit lands
    hurtT: 0, // damage flash timer
    warm: false,
    dead: false,
    // inventory: item -> count. Spear/torch/bandage are items too.
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0, ember: 0 },
    selected: 'wood',
  };
}

export function makeWolf(x, y) {
  return {
    x,
    y,
    hp: WOLF_HP,
    maxHp: WOLF_HP,
    attackT: 0,
    state: 'stalk', // stalk | flee
    fleeT: 0,
    phase: Math.random() * Math.PI * 2,
    flashT: 0,
  };
}

export function makeWisp(x, y) {
  return { x, y, phase: Math.random() * Math.PI * 2, speed: 12 + Math.random() * 14 };
}

// A burning ember flare: a point of light that wolves will not approach.
export function makeFlare(x, y) {
  return { x, y, t: FLARE_DURATION_S, maxT: FLARE_DURATION_S };
}

export function makeParticles() {
  return [];
}

export function spawnBurst(particles, x, y, color, n, speed = 90) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.4 + Math.random() * 0.8);
    particles.push({
      kind: 'dot',
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 30,
      life: 0.5 + Math.random() * 0.4,
      maxLife: 0.9,
      color,
      size: 2 + Math.random() * 3,
    });
  }
}

export function spawnFloatText(particles, x, y, text, color) {
  particles.push({ kind: 'text', x, y, text, color, life: 1.1, maxLife: 1.1 });
}

export function stepParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    if (p.kind === 'dot') {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 140 * dt;
    } else {
      p.y -= 34 * dt;
    }
  }
}

// Shove the player away from a point (a wolf bite), unless a wall or pond
// is in the way. Returns the distance actually moved.
export function knockPlayer(world, player, fromX, fromY, amount) {
  const ox = player.x;
  const oy = player.y;
  const d = dist(player.x, player.y, fromX, fromY) || 1;
  const nx = (player.x - fromX) / d;
  const ny = (player.y - fromY) / d;
  const tx = player.x + nx * amount;
  const ty = player.y + ny * amount;
  const px = clampToWorld(tx, player.y).x;
  if (!inPond(world, px, player.y) && !blockedByWall(world, px, player.y, PLAYER_RADIUS)) {
    player.x = px;
  }
  const py = clampToWorld(player.x, ty).y;
  if (!inPond(world, player.x, py) && !blockedByWall(world, player.x, py, PLAYER_RADIUS)) {
    player.y = py;
  }
  return Math.hypot(player.x - ox, player.y - oy);
}

// Move the player by a normalized direction; handles ponds and walls.
export function movePlayer(world, player, dx, dy, dt) {
  if (player.dead) return;
  const len = Math.hypot(dx, dy);
  if (len < 0.01) {
    player.moving = false;
    player.vx = 0;
    player.vy = 0;
    return;
  }
  const nx = dx / len;
  const ny = dy / len;
  player.moving = true;
  player.walkPhase += dt * 11;
  if (Math.abs(nx) > 0.2) player.facing = nx > 0 ? 1 : -1;
  const step = PLAYER_SPEED * dt;
  const tryX = clampToWorld(player.x + nx * step, player.y).x;
  if (!inPond(world, tryX, player.y) && !blockedByWall(world, tryX, player.y, PLAYER_RADIUS)) {
    player.x = tryX;
  }
  const tryY = clampToWorld(player.x, player.y + ny * step).y;
  if (!inPond(world, player.x, tryY) && !blockedByWall(world, player.x, tryY, PLAYER_RADIUS)) {
    player.y = tryY;
  }
  player.vx = nx * PLAYER_SPEED;
  player.vy = ny * PLAYER_SPEED;
}

// Hunger, warmth, starvation. Returns 'starving' | 'warm' | 'ok'.
export function stepVitals(world, player, dt) {
  if (player.dead) return 'dead';
  const night = isNight(world);
  const drain = night ? HUNGER_DRAIN_NIGHT : HUNGER_DRAIN_PER_S;
  player.hunger = Math.max(0, player.hunger - drain * dt);
  const fire = nearestCampfire(world, player.x, player.y, CAMPFIRE_WARM_RADIUS);
  player.warm = !!fire;
  if (player.warm) player.hunger = Math.min(PLAYER_MAX_HUNGER, player.hunger + 0.35 * dt);
  if (player.hunger <= 0) {
    player.health -= STARVE_DAMAGE_PER_S * dt;
    if (player.health <= 0) {
      player.health = 0;
      player.dead = true;
      return 'dead';
    }
    return 'starving';
  }
  if (player.hurtT > 0) player.hurtT -= dt;
  if (player.swingT > 0) player.swingT -= dt;
  return player.warm ? 'warm' : 'ok';
}

export function hurtPlayer(player, amount, particles) {
  if (player.dead) return;
  player.health -= amount;
  player.hurtT = 0.45;
  if (particles) spawnBurst(particles, player.x, player.y - 10, '#ff5a3c', 10, 120);
  if (player.health <= 0) {
    player.health = 0;
    player.dead = true;
  }
}

export function eatBerry(player, cooked, particles) {
  const food = cooked ? 34 : 14;
  if (player.hunger >= PLAYER_MAX_HUNGER && !cooked) return false;
  if ((player.inv.berry || 0) < (cooked ? 2 : 1)) return false;
  player.inv.berry -= cooked ? 2 : 1;
  player.hunger = Math.min(PLAYER_MAX_HUNGER, player.hunger + food);
  if (particles) spawnFloatText(particles, player.x, player.y - 30, '+' + food + ' hunger', '#ffd97a');
  return true;
}

export function useBandage(player, particles) {
  if ((player.inv.bandage || 0) < 1) return false;
  if (player.health >= PLAYER_MAX_HEALTH) return false;
  player.inv.bandage -= 1;
  player.health = Math.min(PLAYER_MAX_HEALTH, player.health + 25);
  if (particles) spawnFloatText(particles, player.x, player.y - 30, '+25 health', '#8aff9a');
  return true;
}

// Throw an ember flare at (fx, fy): costs one ember shard, burns for
// FLARE_DURATION_S, and every wolf inside FLARE_RADIUS flees for as long.
// Returns {ok, message, scared} — scared is how many wolves turned tail.
export function throwFlare(world, player, wolves, flares, fx, fy, particles) {
  void world;
  if (player.dead) return { ok: false, message: '', scared: 0 };
  if ((player.inv.ember || 0) < FLARE_EMBER_COST) {
    return { ok: false, message: 'Need an ember shard to throw a flare.', scared: 0 };
  }
  player.inv.ember -= FLARE_EMBER_COST;
  flares.push(makeFlare(fx, fy));
  let scared = 0;
  for (const w of wolves) {
    if (dist(w.x, w.y, fx, fy) > FLARE_RADIUS) continue;
    w.state = 'flee';
    w.fleeT = Math.max(w.fleeT, FLARE_DURATION_S);
    scared++;
  }
  if (particles) {
    spawnBurst(particles, fx, fy - 6, '#ff7a1e', 16, 160);
    spawnFloatText(particles, fx, fy - 30, scared > 0 ? 'Flare! Wolves scatter!' : 'Flare lit', '#ffb347');
  }
  return { ok: true, message: scared > 0 ? 'Flare! The wolves scatter!' : 'Flare lit.', scared };
}

// Burn flares down; a spent flare leaves the game.
export function stepFlares(flares, dt) {
  for (let i = flares.length - 1; i >= 0; i--) {
    flares[i].t -= dt;
    if (flares[i].t <= 0) flares.splice(i, 1);
  }
}

// Spear swing: Wren steps into the swing (lunge), damages the first wolf
// inside range and arc, and the hit freezes everything for a beat
// (hit-stop) so the strike reads. Returns true when a wolf was hit.
export function spearSwing(world, player, wolves, aimX, aimY, particles) {
  if (player.swingT > 0 || player.dead) return false;
  if ((player.inv.spear || 0) < 1) return false;
  player.swingT = SPEAR_SWING_S;
  player.swingAngle = Math.atan2(aimY - player.y, aimX - player.x);
  let hit = null;
  for (const w of wolves) {
    const d = dist(player.x, player.y, w.x, w.y);
    if (d > SPEAR_RANGE + 18) continue;
    const ang = Math.atan2(w.y - player.y, w.x - player.x);
    let diff = Math.abs(ang - player.swingAngle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < 1.1) {
      hit = w;
      break;
    }
  }
  // The lunge: a step toward the swing, walls and ponds respected.
  const lx = Math.cos(player.swingAngle);
  const ly = Math.sin(player.swingAngle);
  const tx = clampToWorld(player.x + lx * SPEAR_LUNGE_PX, player.y).x;
  if (!inPond(world, tx, player.y) && !blockedByWall(world, tx, player.y, PLAYER_RADIUS)) {
    player.x = tx;
  }
  const ty = clampToWorld(player.x, player.y + ly * SPEAR_LUNGE_PX).y;
  if (!inPond(world, player.x, ty) && !blockedByWall(world, player.x, ty, PLAYER_RADIUS)) {
    player.y = ty;
  }
  if (hit) {
    hit.hp -= SPEAR_DAMAGE;
    hit.flashT = 0.2;
    hit.fleeT = 1.4; // a solid hit sends the wolf running
    hit.state = 'flee';
    player.hitStopT = HIT_STOP_S;
    if (particles) {
      spawnBurst(particles, hit.x, hit.y - 8, '#ff8a2a', 12, 140);
      spawnFloatText(particles, hit.x, hit.y - 30, '-' + SPEAR_DAMAGE, '#ff8a2a');
    }
    return true;
  }
  return false;
}

// Wolf AI: stalk the player, keep out of campfire light, flee after a hit
// or a flare, bite when close. Returns the number of bites landed this step.
export function stepWolves(world, player, wolves, particles, dt) {
  let bites = 0;
  const night = isNight(world);
  const speed = night ? WOLF_SPEED : WOLF_SPEED_DAY;
  for (let i = wolves.length - 1; i >= 0; i--) {
    const w = wolves[i];
    if (w.hp <= 0) {
      if (particles) spawnBurst(particles, w.x, w.y, '#5a5f6a', 16, 110);
      wolves.splice(i, 1);
      continue;
    }
    if (w.flashT > 0) w.flashT -= dt;
    if (w.attackT > 0) w.attackT -= dt;
    w.phase += dt * 6;
    const dPlayer = dist(w.x, w.y, player.x, player.y);
    const fire = nearestCampfire(world, w.x, w.y, WOLF_FEAR_RADIUS);
    let mx = 0;
    let my = 0;
    if (w.state === 'flee') {
      w.fleeT -= dt;
      const away = Math.atan2(w.y - player.y, w.x - player.x);
      mx = Math.cos(away);
      my = Math.sin(away);
      if (w.fleeT <= 0) w.state = 'stalk';
    } else if (fire) {
      // Circle the firelight, looking for a gap — never walk into it.
      const away = Math.atan2(w.y - fire.y, w.x - fire.x);
      const tangent = away + Math.PI / 2;
      mx = Math.cos(tangent) * 0.7 + Math.cos(away) * 0.5;
      my = Math.sin(tangent) * 0.7 + Math.sin(away) * 0.5;
    } else if (!player.dead) {
      mx = (player.x - w.x) / (dPlayer || 1);
      my = (player.y - w.y) / (dPlayer || 1);
    }
    const len = Math.hypot(mx, my) || 1;
    const nx = w.x + (mx / len) * speed * dt;
    const ny = w.y + (my / len) * speed * dt;
    if (!inPond(world, nx, w.y) && !blockedByWall(world, nx, w.y, 14)) w.x = nx;
    if (!inPond(world, w.x, ny) && !blockedByWall(world, w.x, ny, 14)) w.y = ny;
    const p = clampToWorld(w.x, w.y);
    w.x = p.x;
    w.y = p.y;
    if (!player.dead && dPlayer < 34 && w.attackT <= 0 && w.state !== 'flee') {
      w.attackT = WOLF_ATTACK_COOLDOWN_S;
      hurtPlayer(player, WOLF_DAMAGE, particles);
      knockPlayer(world, player, w.x, w.y, BITE_KNOCKBACK_PX);
      bites++;
    }
  }
  return bites;
}

// Night spawner: more wolves on later nights, fewer by day.
export function spawnWolves(world, player, wolves, dt, spawnAcc) {
  const night = isNight(world);
  const cap = night ? Math.min(1 + world.day, 5) : 1;
  const interval = night ? Math.max(10 - world.day, 5) : 40;
  spawnAcc.t += dt;
  if (wolves.length < cap && spawnAcc.t >= interval) {
    spawnAcc.t = 0;
    const ang = Math.random() * Math.PI * 2;
    const r = 620 + Math.random() * 220;
    const p = clampToWorld(player.x + Math.cos(ang) * r, player.y + Math.sin(ang) * r);
    wolves.push(makeWolf(p.x, p.y));
  }
  return spawnAcc;
}

export function stepWisps(wisps, dt, t) {
  for (const w of wisps) {
    w.phase += dt;
    w.x += Math.cos(w.phase * 0.7) * w.speed * dt;
    w.y += Math.sin(w.phase * 0.9) * w.speed * dt - 6 * dt;
    w.x = clamp(w.x, 60, WORLD_W - 60);
    w.y = clamp(w.y, 60, WORLD_H - 60);
    void t;
  }
}
