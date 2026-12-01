// render.js — everything the eye sees: the Vale, its creatures, the fire
// light, the weather, and the HUD in the same hand-drawn ember style.
// One job: draw a game state. It never changes the state.
import { VIEW_W, VIEW_H, PALETTE, ITEM_DEFS, RECIPES, CAMPFIRE_LIGHT_RADIUS, TORCH_LIGHT_RADIUS } from './config.js';
import { daylight, isNight, clockLabel, timeOfDay } from './world.js';
import { INVENTORY_ORDER } from './crafting.js';
import { cameraOffset } from './input.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, bg = 'rgba(0,0,0,0.55)') {
  ctx.fillStyle = bg;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = fill;
    roundRect(ctx, x + 2, y + 2, Math.max(4, (w - 4) * Math.min(1, frac)), h - 4, (h - 4) / 2);
    ctx.fill();
  }
}

export function drawWorld(ctx, game, camera, t) {
  const off = cameraOffset(camera);
  const { world } = game;
  const day = daylight(world);
  ctx.save();
  ctx.translate(-off.x, -off.y);

  // Ground: warm grass that cools into night blue.
  const g = ctx.createLinearGradient(0, 0, 0, 1760);
  if (day > 0.6) {
    g.addColorStop(0, '#7ba657');
    g.addColorStop(1, '#5d8a44');
  } else if (day > 0.15) {
    g.addColorStop(0, '#8a7a4e');
    g.addColorStop(1, '#6b5f3c');
  } else {
    g.addColorStop(0, '#33402f');
    g.addColorStop(1, '#26301f');
  }
  ctx.fillStyle = g;
  ctx.fillRect(off.x - 20, off.y - 20, VIEW_W + 40, VIEW_H + 40);

  // Soft dirt patches for texture.
  ctx.fillStyle = 'rgba(120, 90, 50, 0.25)';
  for (let i = 0; i < 26; i++) {
    const px = ((i * 733) % 2560) + 40;
    const py = ((i * 451) % 1760) + 40;
    ctx.beginPath();
    ctx.ellipse(px, py, 60 + (i % 5) * 14, 34 + (i % 3) * 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ponds.
  for (const p of world.ponds) {
    ctx.fillStyle = day > 0.15 ? PALETTE.water : PALETTE.waterNight;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx - 8, p.ry - 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Old stumps where nodes were gathered.
  for (const s of world.stumps) {
    ctx.fillStyle = '#6b4a2a';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a6a45';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Structures: walls under, campfires over, torches last.
  for (const s of world.structures) {
    if (s.kind === 'wall') drawWall(ctx, s);
  }
  for (const s of world.structures) {
    if (s.kind === 'campfire') drawCampfire(ctx, s, t);
  }
  for (const s of world.structures) {
    if (s.kind === 'torch') drawTorch(ctx, s, t);
  }

  // Resource nodes.
  for (const n of world.nodes) drawNode(ctx, n, t, day);

  // Wisps (harmless ember moths) drift at night.
  for (const w of game.wisps) {
    const glow = 0.55 + 0.45 * Math.sin(w.phase * 2.2);
    ctx.fillStyle = `rgba(255, 217, 122, ${0.35 + glow * 0.5})`;
    ctx.beginPath();
    ctx.arc(w.x, w.y + Math.sin(w.phase) * 4, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wolves, then the player, then particles on top.
  for (const w of game.wolves) drawWolf(ctx, w, t);
  drawPlayer(ctx, game.player, t, game);
  for (const p of game.particles) drawParticle(ctx, p);
  // Burning flares glow above the ground, under the dark.
  for (const f of game.flares) drawFlare(ctx, f, t);

  ctx.restore();

  // Night darkness + firelight, drawn in screen space.
  drawLighting(ctx, game, camera, day, t);
  // Rain streaks over everything.
  if (world.weather === 'rain') drawRain(ctx, t);
  if (world.weather === 'embers') drawEmberDrift(ctx, t);
}

function drawNode(ctx, n, t, day) {
  const sway = Math.sin(t * 1.2 + n.sway) * 0.05;
  ctx.save();
  ctx.translate(n.x, n.y);
  ctx.rotate(sway);
  if (n.kind === 'tree' || n.kind === 'emberwood') {
    const ember = n.kind === 'emberwood';
    ctx.fillStyle = PALETTE.treeTrunk;
    ctx.fillRect(-4, -6, 8, 18);
    ctx.fillStyle = ember ? PALETTE.emberwood : PALETTE.tree;
    ctx.beginPath();
    ctx.arc(0, -22, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-14, -10, 15, 0, Math.PI * 2);
    ctx.arc(14, -10, 15, 0, Math.PI * 2);
    ctx.fill();
    if (ember) {
      ctx.fillStyle = `rgba(255, 170, 60, ${0.5 + 0.3 * Math.sin(t * 3 + n.sway)})`;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(-12 + i * 6, -26 + ((i * 7) % 12), 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Hit points as small notches on the trunk.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < n.hp; i++) ctx.fillRect(-9 + i * 7, 8, 4, 3);
  } else if (n.kind === 'rock') {
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath();
    ctx.moveTo(-22, 8);
    ctx.lineTo(-10, -16);
    ctx.lineTo(10, -18);
    ctx.lineTo(22, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c9ccd2';
    ctx.beginPath();
    ctx.moveTo(-10, -16);
    ctx.lineTo(10, -18);
    ctx.lineTo(4, -4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < n.hp; i++) ctx.fillRect(-9 + i * 7, 10, 4, 3);
  } else if (n.kind === 'bush') {
    ctx.fillStyle = PALETTE.bush;
    ctx.beginPath();
    ctx.arc(-10, -4, 13, 0, Math.PI * 2);
    ctx.arc(10, -4, 13, 0, Math.PI * 2);
    ctx.arc(0, -12, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.berryDot;
    for (let i = 0; i < n.hp; i++) {
      ctx.beginPath();
      ctx.arc(-12 + i * 8, -14 + ((i * 5) % 8), 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (n.kind === 'grass') {
    ctx.strokeStyle = '#a8b545';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10, 6);
    ctx.quadraticCurveTo(-12, -8, -8, -14);
    ctx.moveTo(0, 6);
    ctx.quadraticCurveTo(0, -10, 2, -16);
    ctx.moveTo(10, 6);
    ctx.quadraticCurveTo(12, -8, 8, -14);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWall(ctx, s) {
  ctx.fillStyle = '#7a5230';
  roundRect(ctx, s.x - 26, s.y - 12, 52, 22, 4);
  ctx.fill();
  ctx.fillStyle = '#8f6538';
  for (let i = 0; i < 4; i++) ctx.fillRect(s.x - 22 + i * 13, s.y - 16, 5, 26);
  ctx.fillStyle = '#5d3d20';
  ctx.beginPath();
  ctx.moveTo(s.x - 26, s.y - 12);
  ctx.lineTo(s.x + 26, s.y - 12);
  ctx.lineTo(s.x + 26, s.y - 8);
  ctx.lineTo(s.x - 26, s.y - 8);
  ctx.closePath();
  ctx.fill();
}

function drawCampfire(ctx, s, t) {
  // Stone ring.
  ctx.fillStyle = '#7d838c';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(s.x + Math.cos(a) * 20, s.y + Math.sin(a) * 14, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Log teepee.
  ctx.strokeStyle = '#5d3d20';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(s.x - 10, s.y + 6);
  ctx.lineTo(s.x, s.y - 8);
  ctx.moveTo(s.x + 10, s.y + 6);
  ctx.lineTo(s.x, s.y - 8);
  ctx.stroke();
  if (!s.lit) {
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COLD — needs ember + wood', s.x, s.y - 30);
    return;
  }
  // Flame: three flickering tongues, grown ~30% so the fire reads even
  // when the cover is shrunk to a contact sheet.
  const fl = Math.sin(t * 9 + s.x) * 3;
  for (const [r, col, h] of [[21, PALETTE.fireEdge, 34], [14, PALETTE.fireMid, 26], [8, PALETTE.fireCore, 17]]) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(s.x + fl * 0.3, s.y - h / 2, r * 0.7, h / 2 + Math.sin(t * 7 + r) * 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Fuel bar.
  bar(ctx, s.x - 20, s.y + 22, 40, 6, s.fuel / 100, '#ff8a2a');
}

function drawTorch(ctx, s, t) {
  ctx.strokeStyle = '#5d3d20';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(s.x, s.y + 10);
  ctx.lineTo(s.x, s.y - 10);
  ctx.stroke();
  const fl = Math.sin(t * 11 + s.y) * 2;
  ctx.fillStyle = PALETTE.fireMid;
  ctx.beginPath();
  ctx.ellipse(s.x + fl * 0.3, s.y - 16, 6, 9 + Math.sin(t * 8) * 1.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.fireCore;
  ctx.beginPath();
  ctx.arc(s.x, s.y - 15, 3, 0, Math.PI * 2);
  ctx.fill();
}

// A burning ember flare: white-hot core, orange halo, sparks rising.
function drawFlare(ctx, f, t) {
  const life = Math.max(0, f.t / f.maxT);
  const flick = 0.75 + 0.25 * Math.sin(t * 23 + f.x);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(f.x, f.y - 6, 2, f.x, f.y - 6, 46 * flick);
  glow.addColorStop(0, `rgba(255, 220, 140, ${0.85 * life})`);
  glow.addColorStop(0.5, `rgba(255, 122, 30, ${0.45 * life})`);
  glow.addColorStop(1, 'rgba(255, 122, 30, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(f.x, f.y - 6, 46 * flick, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = PALETTE.flareCore;
  ctx.beginPath();
  ctx.arc(f.x, f.y - 6, 6 + Math.sin(t * 17) * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a5a20';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(f.x, f.y + 8);
  ctx.lineTo(f.x, f.y - 4);
  ctx.stroke();
  ctx.restore();
}

function drawWolf(ctx, w, t) {
  const bob = Math.sin(w.phase) * 2;
  ctx.save();
  ctx.translate(w.x, w.y + bob);
  const flash = w.flashT > 0;
  ctx.fillStyle = flash ? '#e8e8e8' : PALETTE.wolf;
  // Body, head, ears, tail, legs.
  ctx.beginPath();
  ctx.ellipse(0, -6, 22, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-20, -8);
  ctx.lineTo(-32, -14 + Math.sin(t * 5 + w.phase) * 3);
  ctx.lineTo(-20, -2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(18, -14, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(10, -22);
  ctx.lineTo(14, -30);
  ctx.lineTo(19, -22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2c3038';
  ctx.fillRect(-14, 4, 5, 8);
  ctx.fillRect(-2, 4, 5, 8);
  ctx.fillRect(10, 4, 5, 8);
  // Glowing eyes — the tell in the dark.
  ctx.fillStyle = PALETTE.wolfEye;
  ctx.beginPath();
  ctx.arc(21, -16, 2.4, 0, Math.PI * 2);
  ctx.arc(15, -17, 2.4, 0, Math.PI * 2);
  ctx.fill();
  // HP bar when hurt.
  if (w.hp < w.maxHp) bar(ctx, -18, -36, 36, 5, w.hp / w.maxHp, '#ff5a3c');
  ctx.restore();
}

function drawPlayer(ctx, player, t, game) {
  const p = player;
  const bob = p.moving ? Math.sin(p.walkPhase) * 2 : Math.sin(t * 2) * 1;
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.4);
  if (p.hurtT > 0 && Math.floor(t * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak body.
  ctx.fillStyle = PALETTE.playerCloak;
  ctx.beginPath();
  ctx.moveTo(-11, 10);
  ctx.quadraticCurveTo(-13, -6, 0, -10);
  ctx.quadraticCurveTo(13, -6, 11, 10);
  ctx.closePath();
  ctx.fill();
  // Head + hood + lantern glow on the chest.
  ctx.fillStyle = '#f0c98a';
  ctx.beginPath();
  ctx.arc(0, -14, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.playerCloak;
  ctx.beginPath();
  ctx.arc(0, -15, 10, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#2b2b2b';
  ctx.beginPath();
  ctx.arc(3 * p.facing, -14, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(255, 217, 122, ${0.6 + 0.3 * Math.sin(t * 4)})`;
  ctx.beginPath();
  ctx.arc(0, 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Spear in hand while swinging.
  if (p.swingT > 0 && (p.inv.spear || 0) > 0) {
    const prog = 1 - p.swingT / 0.32;
    const ang = p.swingAngle - 1.2 + prog * 2.4;
    ctx.strokeStyle = '#d8c49a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * 10, Math.sin(ang) * 10 - 4);
    ctx.lineTo(Math.cos(ang) * 52, Math.sin(ang) * 52 - 4);
    ctx.stroke();
    ctx.fillStyle = '#c9ccd2';
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * 58, Math.sin(ang) * 58 - 4);
    ctx.lineTo(Math.cos(ang) * 48, Math.sin(ang) * 48 - 4 + 5);
    ctx.lineTo(Math.cos(ang) * 48, Math.sin(ang) * 48 - 4 - 5);
    ctx.closePath();
    ctx.fill();
  } else if ((p.inv.spear || 0) > 0) {
    ctx.strokeStyle = '#d8c49a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(10 * p.facing, -6);
    ctx.lineTo(16 * p.facing, -26);
    ctx.stroke();
  }
  ctx.restore();
  void game;
}

function drawParticle(ctx, p) {
  if (p.kind === 'text') {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.text, p.x, p.y);
    ctx.globalAlpha = 1;
  } else {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawLighting(ctx, game, camera, day, t) {
  const { world, player } = game;
  const dark = 1 - day;
  if (dark <= 0.02 && world.weather !== 'rain') return;
  const off = cameraOffset(camera);
  // Darkness overlay with holes cut at every light source.
  const lightCanvas = drawLighting._c || (drawLighting._c = document.createElement('canvas'));
  lightCanvas.width = VIEW_W;
  lightCanvas.height = VIEW_H;
  const lc = lightCanvas.getContext('2d');
  lc.clearRect(0, 0, VIEW_W, VIEW_H);
  // Night floor lifted a little (0.82 -> 0.74) so trees and Wren stay
  // readable when the cover is shrunk to a contact sheet.
  const alpha = Math.min(0.74, dark * 0.9 + (world.weather === 'rain' ? 0.08 : 0));
  lc.fillStyle = `rgba(8, 10, 28, ${alpha})`;
  lc.fillRect(0, 0, VIEW_W, VIEW_H);
  lc.globalCompositeOperation = 'destination-out';
  const holes = [];
  for (const s of world.structures) {
    if (s.kind === 'campfire' && s.lit) holes.push([s.x - off.x, s.y - off.y, CAMPFIRE_LIGHT_RADIUS + Math.sin(t * 6 + s.x) * 12]);
    if (s.kind === 'torch') holes.push([s.x - off.x, s.y - off.y, TORCH_LIGHT_RADIUS]);
  }
  holes.push([player.x - off.x, player.y - off.y, (player.inv.torch || 0) > 0 ? 150 : 95]);
  for (const f of game.flares) {
    holes.push([f.x - off.x, f.y - off.y, 210 + Math.sin(t * 19 + f.x) * 10]);
  }
  for (const w of game.wisps) holes.push([w.x - off.x, w.y - off.y, 26]);
  for (const [hx, hy, hr] of holes) {
    const grad = lc.createRadialGradient(hx, hy, 8, hx, hy, hr);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(0.7, 'rgba(0,0,0,0.75)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    lc.fillStyle = grad;
    lc.beginPath();
    lc.arc(hx, hy, hr, 0, Math.PI * 2);
    lc.fill();
  }
  lc.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
  // Warm tint around fires so the light feels like fire, not a hole.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of world.structures) {
    if (s.kind === 'campfire' && s.lit) {
      const grad = ctx.createRadialGradient(s.x - off.x, s.y - off.y, 10, s.x - off.x, s.y - off.y, 190);
      grad.addColorStop(0, 'rgba(255, 150, 50, 0.20)');
      grad.addColorStop(1, 'rgba(255, 150, 50, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(s.x - off.x, s.y - off.y, 190, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawRain(ctx, t) {
  ctx.strokeStyle = 'rgba(180, 200, 230, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 70; i++) {
    const x = ((i * 197 + t * 340) % (VIEW_W + 60)) - 30;
    const y = ((i * 131 + t * 620) % (VIEW_H + 40)) - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 6, y + 16);
  }
  ctx.stroke();
}

function drawEmberDrift(ctx, t) {
  for (let i = 0; i < 40; i++) {
    const x = ((i * 271 + t * 40) % (VIEW_W + 40)) - 20;
    const y = ((i * 173 + t * 22) % (VIEW_H + 40)) - 20;
    const a = 0.25 + 0.35 * Math.abs(Math.sin(t * 2 + i));
    ctx.fillStyle = `rgba(255, 160, 60, ${a})`;
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

// --- HUD -------------------------------------------------------------------

export function drawHUD(ctx, game, input, craftOpen, toast) {
  const { world, player } = game;
  const night = isNight(world);
  ctx.save();
  // Top bar.
  ctx.fillStyle = PALETTE.hudBg;
  roundRect(ctx, 12, 12, 420, 86, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBERFALL VALE', 26, 36);
  ctx.font = '14px sans-serif';
  ctx.fillStyle = night ? '#ffb3a0' : '#ffe9a8';
  const phase = night ? 'NIGHT — wolves hunt' : 'DAY — gather & build';
  ctx.fillText(`Day ${world.day}  ·  ${clockLabel(world)}  ·  ${phase}`, 26, 58);
  ctx.fillStyle = world.weather === 'rain' ? '#9fc4e8' : world.weather === 'embers' ? '#ffb347' : '#c8d8a8';
  ctx.fillText(world.weather === 'rain' ? 'Rain — fires burn faster' : world.weather === 'embers' ? 'Ember wind — glowing drift' : 'Clear skies', 26, 80);

  // Vital bars, right side of the top bar.
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('♥ HEALTH', 452, 30);
  bar(ctx, 452, 36, 190, 14, player.health / 100, player.health < 30 ? '#ff5a3c' : '#e4574f');
  ctx.fillText('🍖 HUNGER', 452, 68);
  bar(ctx, 452, 74, 190, 14, player.hunger / 100, player.hunger < 25 ? '#ff9a3c' : '#d8a03c');
  if (player.warm) {
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('🔥 Warm by the fire', 660, 48);
  }
  if (player.hunger <= 0) {
    ctx.fillStyle = '#ff5a3c';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('STARVING!', 660, 70);
  }

  // Day/night dial, top-right.
  const cx = VIEW_W - 52;
  const cy = 54;
  ctx.fillStyle = PALETTE.hudBg;
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f5e6c8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.stroke();
  const frac = timeOfDay(world);
  const ang = -Math.PI / 2 + frac * Math.PI * 2;
  ctx.fillStyle = night ? '#c9d4ff' : '#ffd23c';
  ctx.beginPath();
  ctx.arc(cx + Math.cos(ang) * 22, cy + Math.sin(ang) * 22, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DAY', cx, cy + 48);

  // Off-screen wolf warnings: arrows at the screen edge point at danger.
  for (const w of game.wolves) {
    const sx = w.x - cameraOffset(game.camera).x;
    const sy = w.y - cameraOffset(game.camera).y;
    if (sx > -20 && sx < VIEW_W + 20 && sy > -20 && sy < VIEW_H + 20) continue;
    const ex = Math.max(24, Math.min(VIEW_W - 24, sx));
    const ey = Math.max(110, Math.min(VIEW_H - 24, sy));
    ctx.fillStyle = '#ff5a3c';
    ctx.beginPath();
    ctx.moveTo(ex, ey - 10);
    ctx.lineTo(ex + 8, ey + 6);
    ctx.lineTo(ex - 8, ey + 6);
    ctx.closePath();
    ctx.fill();
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('WOLF', ex, ey + 20);
  }

  // Inventory bar, bottom centre.
  const slot = 62;
  const bw = INVENTORY_ORDER.length * slot + 12;
  const bx = (VIEW_W - bw) / 2;
  const by = VIEW_H - 78;
  ctx.fillStyle = PALETTE.hudBg;
  roundRect(ctx, bx, by, bw, 66, 10);
  ctx.fill();
  INVENTORY_ORDER.forEach((item, i) => {
    const x = bx + 6 + i * slot;
    const def = ITEM_DEFS[item];
    ctx.fillStyle = player.selected === item ? 'rgba(255, 179, 71, 0.35)' : 'rgba(255,255,255,0.08)';
    roundRect(ctx, x, by + 6, 56, 54, 8);
    ctx.fill();
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.arc(x + 28, by + 26, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(player.inv[item] || 0), x + 28, by + 52);
    ctx.font = '10px sans-serif';
    ctx.fillStyle = '#d8cdb2';
    ctx.fillText(def.name.split(' ')[0], x + 28, by + 16);
  });

  // Craft menu.
  if (craftOpen) drawCraftMenu(ctx, game);
  // Context hint near the cursor.
  drawHint(ctx, game, input);
  // Toast message.
  if (toast && toast.t > 0) {
    ctx.globalAlpha = Math.min(1, toast.t);
    ctx.fillStyle = PALETTE.hudBg;
    const tw = ctx.measureText(toast.text).width + 28;
    roundRect(ctx, (VIEW_W - tw) / 2, VIEW_H - 150, tw, 30, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(toast.text, VIEW_W / 2, VIEW_H - 130);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawCraftMenu(ctx, game) {
  const ids = Object.keys(RECIPES);
  const w = 460;
  const h = 34 + ids.length * 46;
  const x = VIEW_W - w - 16;
  const y = 110;
  ctx.fillStyle = PALETTE.hudBg;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CRAFT  (Q to close · 1-6 to build · G flare: 1 ember)', x + 16, y + 24);
  ids.forEach((id, i) => {
    const r = RECIPES[id];
    const ry = y + 34 + i * 46;
    const afford = Object.entries(r.cost).every(([it, n]) => (game.player.inv[it] || 0) >= n);
    ctx.fillStyle = afford ? '#f5e6c8' : '#9a8f78';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`${i + 1} · ${r.name}`, x + 16, ry + 16);
    const cost = Object.entries(r.cost).map(([it, n]) => `${ITEM_DEFS[it].name} ${game.player.inv[it] || 0}/${n}`).join('  ');
    ctx.font = '12px sans-serif';
    ctx.fillText(cost + (r.needsFire ? '  · needs lit campfire' : ''), x + 16, ry + 34);
  });
}

function drawHint(ctx, game, input) {
  if (game.hideHint) return; // staged screenshots hide the cursor hint
  const { player, world } = game;
  const off = cameraOffset(game.camera);
  const wx = input.mouseX + off.x;
  const wy = input.mouseY + off.y;
  let hint = '';
  // Nearest node under the cursor.
  let best = null;
  let bestD = 60;
  for (const n of world.nodes) {
    const d = Math.hypot(n.x - wx, n.y - wy);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  if (best) {
    const names = { tree: 'Pine tree — click to chop', emberwood: 'Emberwood — click to chop', rock: 'Flint rock — click to mine', bush: 'Sunberry bush — click to pick', grass: 'Meadow grass — click to cut' };
    hint = names[best.kind] || '';
  } else if (Math.hypot(player.x - wx, player.y - wy) < 60) {
    hint = 'WASD move · Click gather / attack · E eat · F stoke fire · G flare · Q craft';
  }
  if (!hint) return;
  ctx.fillStyle = 'rgba(24, 18, 12, 0.8)';
  const tw = ctx.measureText(hint).width + 20;
  roundRect(ctx, input.mouseX + 14, input.mouseY + 12, tw, 24, 6);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(hint, input.mouseX + 24, input.mouseY + 29);
}

export function drawTitle(ctx, t) {
  ctx.fillStyle = '#1a120c';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Ember glow background.
  for (let i = 0; i < 60; i++) {
    const x = ((i * 211 + t * 12) % (VIEW_W + 40)) - 20;
    const y = ((i * 137 + t * 30) % (VIEW_H + 40)) - 20;
    ctx.fillStyle = `rgba(255, ${140 + (i % 60)}, 60, ${0.12 + 0.1 * Math.abs(Math.sin(t + i))})`;
    ctx.beginPath();
    ctx.arc(x, y, 2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('EMBERFALL VALE', VIEW_W / 2, 240);
  ctx.fillStyle = '#f5e6c8';
  ctx.font = '22px Georgia, serif';
  ctx.fillText('A survival game — gather by day, survive the night', VIEW_W / 2, 292);
  ctx.font = '17px sans-serif';
  ctx.fillStyle = '#d8cdb2';
  const lines = [
    'WASD / arrows — move    ·    Mouse — gather, chop, attack',
    'E — eat a sunberry    ·    F — stoke the campfire    ·    4 — bandage',
    'G — throw an ember flare (1 ember): wolves scatter for 6 seconds',
    'Q — craft: campfire, torch, spear, palisade, roast berries',
    'Wolves fear campfire light. Rain burns your fire faster.',
    'Cooked berries feed you more. A warm fire slows your hunger.',
    'Survive 5 nights. The Vale keeps what it takes.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, VIEW_W / 2, 352 + i * 30));
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('— Click to begin —', VIEW_W / 2, 600);
  ctx.fillStyle = '#9a8f78';
  ctx.font = '14px sans-serif';
  ctx.fillText('An original game. No network, no libraries — just canvas and code.', VIEW_W / 2, 660);
}

export function drawGameOver(ctx, game, t) {
  ctx.fillStyle = 'rgba(10, 6, 4, 0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5a3c';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText(game.won ? 'THE VALE IS YOURS' : 'THE VALE CLAIMS YOU', VIEW_W / 2, 300);
  ctx.fillStyle = '#f5e6c8';
  ctx.font = '20px sans-serif';
  ctx.fillText(
    game.won
      ? `You survived ${game.world.day} nights and kept the fire alive.`
      : `You fell on day ${game.world.day}. The wolves keep the Vale tonight.`,
    VIEW_W / 2, 350,
  );
  ctx.font = '17px sans-serif';
  ctx.fillStyle = '#d8cdb2';
  ctx.fillText(`Gathered: ${game.stats.gathered}  ·  Crafted: ${game.stats.crafted}  ·  Wolves driven off: ${game.stats.wolvesRepelled}`, VIEW_W / 2, 400);
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('— Click to try again —', VIEW_W / 2, 480);
  void t;
}
