// input.js — keyboard, mouse and the camera. One job: turn raw browser
// events into the game's intent (move direction, clicks, hotkeys), and keep
// the camera on the player while showing danger before it arrives.
import { VIEW_W, VIEW_H, WORLD_W, WORLD_H } from './config.js';
import { clamp } from './random.js';

export function makeInput() {
  return {
    keys: new Set(),
    mouseX: VIEW_W / 2,
    mouseY: VIEW_H / 2,
    mouseDown: false,
    clicked: false, // consumed by the game loop once per frame
    clickX: 0,
    clickY: 0,
    rightClicked: false,
    wheel: 0,
  };
}

export function attachInput(input, canvas) {
  const down = (e) => {
    input.keys.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
  };
  const up = (e) => input.keys.delete(e.code);
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => input.keys.clear());

  const track = (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - r.left) / r.width) * VIEW_W;
    input.mouseY = ((e.clientY - r.top) / r.height) * VIEW_H;
  };
  canvas.addEventListener('mousemove', track);
  canvas.addEventListener('mousedown', (e) => {
    track(e);
    if (e.button === 0) {
      input.mouseDown = true;
      input.clicked = true;
      input.clickX = input.mouseX;
      input.clickY = input.mouseY;
    } else if (e.button === 2) {
      input.rightClicked = true;
    }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    input.wheel += Math.sign(e.deltaY);
    e.preventDefault();
  }, { passive: false });
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
  };
}

// WASD + arrows, normalized. Returns {x, y} in -1..1.
export function moveDirection(input) {
  let x = 0;
  let y = 0;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) x -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) x += 1;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) y -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) y += 1;
  const len = Math.hypot(x, y);
  return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
}

export function makeCamera() {
  return { x: WORLD_W / 2, y: WORLD_H / 2, shake: 0 };
}

// Follow the player with a lookahead toward the mouse, so the camera shows
// the danger before it arrives. Shake decays on its own.
export function updateCamera(camera, player, mouseWorldX, mouseWorldY, dt) {
  const lookX = (mouseWorldX - player.x) * 0.22;
  const lookY = (mouseWorldY - player.y) * 0.22;
  const tx = clamp(player.x + lookX, VIEW_W / 2 - 120, WORLD_W - VIEW_W / 2 + 120);
  const ty = clamp(player.y + lookY, VIEW_H / 2 - 120, WORLD_H - VIEW_H / 2 + 120);
  const k = 1 - Math.pow(0.001, dt);
  camera.x += (tx - camera.x) * k;
  camera.y += (ty - camera.y) * k;
  if (camera.shake > 0) camera.shake = Math.max(0, camera.shake - dt * 26);
}

export function cameraOffset(camera) {
  const s = camera.shake;
  const ox = s > 0 ? (Math.random() - 0.5) * s : 0;
  const oy = s > 0 ? (Math.random() - 0.5) * s : 0;
  return { x: camera.x - VIEW_W / 2 + ox, y: camera.y - VIEW_H / 2 + oy };
}
