// main.js — boot, game state and the loop. One job: own the Game object,
// run one frame of simulation + input, and hand the state to render.js.
// No drawing code lives here.
import {
  VIEW_W,
  VIEW_H,
  DAY_LENGTH_S,
  GATHER_RANGE,
  GATHER_TIME_S,
  FLARE_THROW_RANGE,
  WOLF_HP,
} from './config.js';
import { makeWorld, advanceWorld, nearestNode, gatherHit, clockLabel, isNight, nearestCampfire } from './world.js';
import {
  makePlayer,
  makeWolf,
  makeWisp,
  makeParticles,
  spawnBurst,
  spawnFloatText,
  stepParticles,
  movePlayer,
  stepVitals,
  hurtPlayer,
  eatBerry,
  useBandage,
  throwFlare,
  stepFlares,
  spearSwing,
  stepWolves,
  spawnWolves,
  stepWisps,
} from './entities.js';
import { craft, addItems, stokeFire, relightFire, INVENTORY_ORDER } from './crafting.js';
import { makeInput, attachInput, moveDirection, makeCamera, updateCamera, cameraOffset } from './input.js';
import { drawWorld, drawHUD, drawTitle, drawGameOver } from './render.js';
import { sfx, ensureAudio } from './audio.js';
import { applyShot } from './shots.js';

export const WIN_DAY = 5;

export function makeGame(seed) {
  const world = makeWorld(seed);
  const player = makePlayer(1280, 880);
  const game = {
    world,
    player,
    wolves: [],
    wisps: [],
    flares: [], // burning ember flares, thrown with G
    particles: makeParticles(),
    camera: makeCamera(),
    input: makeInput(),
    state: 'title', // title | play | over
    won: false,
    craftOpen: false,
    toast: null,
    toastT: 0,
    t: 0,
    gatherT: 0,
    gatherNode: null,
    spawnAcc: { t: 0 },
    stats: { gathered: 0, crafted: 0, wolvesRepelled: 0, bites: 0, flaresThrown: 0 },
    wasNight: false,
    shotMode: 0,
  };
  game.camera.x = player.x;
  game.camera.y = player.y;
  for (let i = 0; i < 14; i++) {
    game.wisps.push(makeWisp(200 + Math.random() * 2160, 200 + Math.random() * 1360));
  }
  return game;
}

export function showToast(game, text) {
  game.toast = { text, t: 2.4 };
  game.toastT = 2.4;
}

function startGame(game) {
  game.state = 'play';
  ensureAudio();
  sfx.dawn();
}

// One simulation step. Pure enough to run headless in Node (input is a
// plain object; rendering is never called here).
export function stepGame(game, dt) {
  game.t += dt;
  if (game.state !== 'play') return;
  const { world, player, input } = game;

  // Hit-stop: after a spear hit lands, the world holds its breath for a
  // beat so the strike reads before anything moves again.
  if (player.hitStopT > 0) {
    player.hitStopT -= dt;
    stepParticles(game.particles, dt);
    return;
  }

  advanceWorld(world, dt);
  const night = isNight(world);
  if (night && !game.wasNight) {
    sfx.wolfHowl();
    showToast(game, 'Night falls — the Gloomwolves wake.');
  }
  if (!night && game.wasNight) {
    sfx.dawn();
    showToast(game, `Dawn of day ${world.day}. You survived the night.`);
    if (world.day > WIN_DAY) {
      game.won = true;
      game.state = 'over';
      sfx.gameover();
      return;
    }
  }
  game.wasNight = night;

  // Movement.
  const dir = moveDirection(input);
  movePlayer(world, player, dir.x, dir.y, dt);
  const off = cameraOffset(game.camera);
  updateCamera(game.camera, player, input.mouseX + off.x, input.mouseY + off.y, dt);

  // Vitals.
  const vital = stepVitals(world, player, dt);
  if (player.dead) {
    game.state = 'over';
    sfx.gameover();
    return;
  }
  if (vital === 'starving' && Math.random() < dt * 0.5) {
    showToast(game, 'Starving! Eat berries (E) or roast them by a fire.');
  }

  // Gathering: hold the mouse on a node to work it.
  const wx = input.mouseX + off.x;
  const wy = input.mouseY + off.y;
  if (input.mouseDown) {
    const node = nearestNode(world, wx, wy, GATHER_RANGE);
    const nearPlayer = node && Math.hypot(node.x - player.x, node.y - player.y) < 130;
    if (node && nearPlayer) {
      if (game.gatherNode !== node) {
        game.gatherNode = node;
        game.gatherT = 0;
      }
      game.gatherT += dt;
      if (Math.random() < dt * 8) {
        spawnBurst(game.particles, node.x, node.y - 10, '#d8c49a', 2, 50);
      }
      if (game.gatherT >= GATHER_TIME_S) {
        game.gatherT = 0;
        const yields = gatherHit(world, node);
        sfx.chop();
        if (yields) {
          addItems(player, yields);
          game.stats.gathered += 1;
          const label = Object.entries(yields).map(([k, v]) => `+${v} ${k}`).join(' ');
          spawnFloatText(game.particles, node.x, node.y - 30, label, '#ffd97a');
          sfx.pickup();
        }
        game.gatherNode = null;
      }
    } else {
      game.gatherNode = null;
      game.gatherT = 0;
    }
  } else {
    game.gatherNode = null;
    game.gatherT = 0;
  }

  // Click = spear swing when not gathering.
  if (input.clicked) {
    input.clicked = false;
    const node = nearestNode(world, wx, wy, GATHER_RANGE);
    const nearPlayer = node && Math.hypot(node.x - player.x, node.y - player.y) < 130;
    if (!nearPlayer && (player.inv.spear || 0) > 0) {
      sfx.swing();
      const hit = spearSwing(world, player, game.wolves, wx, wy, game.particles);
      if (hit) {
        sfx.hit();
        game.camera.shake = 7;
        if (game.wolves.every((w) => w.hp > 0)) game.stats.wolvesRepelled += 1;
      }
    }
  }

  // Hotkeys (edge-triggered through the key set + a per-frame latch).
  handleHotkeys(game);

  // Wolves.
  spawnWolves(world, player, game.wolves, dt, game.spawnAcc);
  const bites = stepWolves(world, player, game.wolves, game.particles, dt);
  if (bites > 0) {
    game.stats.bites += bites;
    game.camera.shake = 12;
    sfx.hurt();
    showToast(game, 'A Gloomwolf bit you! Get to the firelight!');
  }
  stepFlares(game.flares, dt);
  stepWisps(game.wisps, dt, game.t);
  stepParticles(game.particles, dt);
  if (game.toastT > 0) game.toastT -= dt;
}

function handleHotkeys(game) {
  const { input, player, world } = game;
  const pressed = (code) => {
    if (!input.keys.has(code)) return false;
    input.keys.delete(code);
    return true;
  };
  if (pressed('KeyQ')) game.craftOpen = !game.craftOpen;
  if (pressed('KeyE')) {
    if (!eatBerry(player, false, game.particles)) {
      showToast(game, 'No sunberries to eat. Pick a bush!');
      sfx.fail();
    } else sfx.eat();
  }
  if (pressed('KeyF')) {
    const r = stokeFire(world, player);
    if (r.ok) {
      sfx.fire();
      showToast(game, r.message);
    } else {
      const r2 = relightFire(world, player);
      showToast(game, r2.ok ? r2.message : r.message);
      if (r2.ok) sfx.fire();
      else sfx.fail();
    }
  }
  // G — throw an ember flare toward the cursor: 1 ember shard, wolves
  // inside its light scatter for 6 s. Ember for safety, or ember to relight.
  if (pressed('KeyG')) {
    const off = cameraOffset(game.camera);
    const wx = input.mouseX + off.x;
    const wy = input.mouseY + off.y;
    const dx = wx - player.x;
    const dy = wy - player.y;
    const d = Math.hypot(dx, dy) || 1;
    const reach = Math.min(d, FLARE_THROW_RANGE);
    const fx = player.x + (dx / d) * reach;
    const fy = player.y + (dy / d) * reach;
    const r = throwFlare(world, player, game.wolves, game.flares, fx, fy, game.particles);
    showToast(game, r.message);
    if (r.ok) {
      game.stats.flaresThrown += 1;
      sfx.fire();
    } else sfx.fail();
  }
  if (pressed('Digit4')) {
    if (!useBandage(player, game.particles)) {
      showToast(game, 'No bandage, or already healthy. Craft one (Q).');
      sfx.fail();
    }
  }
  if (pressed('KeyM')) {
    import('./audio.js').then((m) => showToast(game, m.toggleMute() ? 'Sound off.' : 'Sound on.'));
  }
  // Craft shortcuts 1-6 while the menu is open.
  if (game.craftOpen) {
    const ids = ['campfire', 'torch', 'spear', 'wall', 'cookedBerry', 'bandage'];
    for (let i = 0; i < ids.length; i++) {
      if (pressed('Digit' + (i + 1))) {
        const off = cameraOffset(game.camera);
        const wx = input.mouseX + off.x;
        const wy = input.mouseY + off.y;
        const px = ids[i] === 'campfire' || ids[i] === 'wall'
          ? Math.max(90, Math.min(2470, player.x + 90))
          : player.x;
        const py = ids[i] === 'campfire' || ids[i] === 'wall'
          ? Math.max(90, Math.min(1670, player.y + 40))
          : player.y;
        void wx;
        void wy;
        const r = craft(world, player, ids[i], px, py);
        showToast(game, r.message);
        if (r.ok) {
          game.stats.crafted += 1;
          sfx.craft();
        } else sfx.fail();
      }
    }
  }
  // Inventory selection with [ ] or number keys 7-0 is unnecessary: the
  // bar shows counts; selection follows the last gathered item.
}

// --- browser boot --------------------------------------------------------

export function boot() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(location.search);
  const shot = parseInt(params.get('shot') || '0', 10);
  const seed = parseInt(params.get('seed') || '20261130', 10);
  const game = makeGame(seed);
  attachInput(game.input, canvas);
  window.__emberfall = game; // playtest/debug handle (read-only inspection)

  if (shot > 0) {
    applyShot(game, shot);
    game.state = 'play';
    game.shotMode = shot;
    // Let the scene settle (fire flicker, wolf drift) before a screenshot.
    for (let i = 0; i < 45; i++) stepGame(game, 1 / 60);
    document.title = 'Emberfall Vale — shot ' + shot;
  }

  canvas.addEventListener('mousedown', () => {
    if (game.state === 'title') startGame(game);
    else if (game.state === 'over') {
      const fresh = makeGame(seed + Math.floor(Math.random() * 1000));
      Object.assign(game, fresh);
      attachInput(game.input, canvas);
      game.state = 'play';
    }
  });

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (game.state === 'play') stepGame(game, dt);
    else game.t += dt;
    if (game.state === 'title') drawTitle(ctx, game.t);
    else if (game.state === 'over') {
      drawWorld(ctx, game, game.camera, game.t);
      drawGameOver(ctx, game, game.t);
    } else {
      drawWorld(ctx, game, game.camera, game.t);
      drawHUD(ctx, game, game.input, game.craftOpen, game.toastT > 0 ? { text: game.toast.text, t: game.toastT } : null);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return game;
}

if (typeof window !== 'undefined' && document.getElementById('game')) {
  boot();
}
