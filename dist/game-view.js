import { WORLD_LIMIT, isWater, riverX, riverWidth } from './survival.js';
import { drawGround, drawProp, drawPropShadow } from './world-art.js';
import { drawCamp, drawSurvivor } from './sprite-art.js';

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const campTypes = new Set(['tent', 'campfire', 'shelter', 'crate', 'wreck', 'station', 'workbench']);
const campSprites = new Map();
const shadowSprites = new Map();
const hitMasks = new Map();
const spriteWidth = 122;
const spriteHeight = 111;
const anchorX = 61;
const anchorY = 97;

function surface(width, height) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  return c;
}

function staticCamp(entity) {
  let sprite = campSprites.get(entity.type);
  if (sprite) return sprite;
  sprite = surface(spriteWidth, spriteHeight);
  const ctx = sprite.getContext('2d');
  drawCamp(ctx, { ...entity, x: anchorX, y: anchorY, size: 1 }, 0);
  campSprites.set(entity.type, sprite);
  return sprite;
}

function drawShadow(ctx, entity) {
  if (campTypes.has(entity.type)) return;
  let sprite = shadowSprites.get(entity.type);
  if (!sprite) {
    sprite = surface(84, 32);
    const c = sprite.getContext('2d');
    drawPropShadow(c, { ...entity, x: 32, y: 15, size: 1 });
    shadowSprites.set(entity.type, sprite);
  }
  const size = entity.size || 1;
  ctx.drawImage(sprite, Math.round(entity.x - 32 * size), Math.round(entity.y - 15 * size),
    Math.round(sprite.width * size), Math.round(sprite.height * size));
}

function drawEntity(ctx, entity, t) {
  if (entity.type === 'campfire') drawCamp(ctx, entity, t);
  else if (campTypes.has(entity.type)) {
    ctx.drawImage(staticCamp(entity), Math.round(entity.x) - anchorX, Math.round(entity.y) - anchorY);
  } else drawProp(ctx, entity, t);
}

function maskFor(entity) {
  const camp = campTypes.has(entity.type);
  const key = camp ? entity.type : entity.type + (Math.abs(entity.seed | 0) % 36);
  let mask = hitMasks.get(key);
  if (mask) return mask;
  let sprite;
  if (camp && entity.type !== 'campfire') sprite = staticCamp(entity);
  else {
    sprite = surface(spriteWidth, spriteHeight);
    const ctx = sprite.getContext('2d');
    const centered = { ...entity, x: anchorX, y: anchorY, size: 1 };
    if (camp) drawCamp(ctx, centered, 0);
    else drawProp(ctx, centered, 0);
  }
  const rgba = sprite.getContext('2d').getImageData(0, 0, spriteWidth, spriteHeight).data;
  mask = new Uint8Array(spriteWidth * spriteHeight);
  for (let i = 0; i < mask.length; i++) mask[i] = rgba[i * 4 + 3];
  hitMasks.set(key, mask);
  return mask;
}

function hit(entity, x, y) {
  if (entity.hidden || entity.depleted || entity.looted || entity.type === 'stump') return false;
  const scale = campTypes.has(entity.type) ? 1 : entity.size || 1;
  const dx = (x - entity.x) / scale;
  const dy = (y - entity.y) / scale;
  if (Math.abs(dx) > 48 || dy < -85 || dy > 5) return false;
  const px = Math.round(dx) + anchorX;
  const py = Math.round(dy) + anchorY;
  const mask = maskFor(entity);
  for (const n of [0, -1, 1, -spriteWidth, spriteWidth]) {
    if (mask[py * spriteWidth + px + n] > 125) return true;
  }
  return false;
}

function obscuresPlayer(entity, player) {
  if (entity.y < player.y) return false;
  const dx = Math.abs(entity.x - player.x);
  const dy = entity.y - player.y;
  if (entity.type === 'pine') {
    const size = entity.size || 1;
    return dy < 74 * size && dx < 8 + 23 * size * Math.max(.17, 1 - dy / (86 * size));
  }
  if (entity.type === 'wreck') return dx < 36 && dy < 32;
  if (entity.type === 'tent' || entity.type === 'shelter') return dx < 20 && dy < 28;
  return false;
}

function ripple(ctx, left, top, w, h, t) {
  const start = Math.floor((top - 3) / 11);
  const end = Math.ceil((top + h + 3) / 11);
  for (let row = start; row <= end; row++) {
    const seed = Math.sin(row * 47.734 + 1.38);
    const cycle = (t * .40 + seed + 2) % 1;
    const y = Math.round(row * 11 + seed * 3 + cycle * 1.5);
    const mid = riverX(y);
    if (mid < left - 30 || mid > left + w + 30) continue;
    const x = Math.round(mid + seed * riverWidth(y) * .34 + cycle * 2);
    const wave = Math.sin(cycle * Math.PI);
    ctx.fillStyle = 'rgba(161,196,161,' + (.13 + wave * .29) + ')';
    ctx.fillRect(x, y, Math.round(2 + wave * 5), 1);
    if (wave > .70) {
      ctx.fillStyle = 'rgba(169,199,169,.26)';
      ctx.fillRect(x - 2, y + 1, 3, 1);
    }
  }
}

function glow(ctx, x, y, radius, strength, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, 'rgba(' + color + ',' + strength + ')');
  g.addColorStop(.36, 'rgba(' + color + ',' + (strength * .63) + ')');
  g.addColorStop(1, 'rgba(' + color + ',0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function survivorMarker(ctx, x, y, t) {
  x = Math.round(x); y = Math.round(y - 30 - Math.sin(t * 2.1) * .7);
  ctx.fillStyle = 'rgba(21,52,44,.93)';
  ctx.fillRect(x - 4, y - 1, 9, 2);
  ctx.fillRect(x - 2, y + 1, 5, 2);
  ctx.fillRect(x - 1, y + 3, 3, 1);
  ctx.fillStyle = '#a7ead1';
  ctx.fillRect(x - 3, y, 2, 1); ctx.fillRect(x + 2, y, 2, 1);
  ctx.fillRect(x - 1, y + 1, 3, 1); ctx.fillRect(x, y + 2, 1, 1);
}

/** Scene coordinates are in logical game pixels. point() returns CSS pixels for DOM labels. */
export function createView(canvas, game) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const dusk = surface(1, 1);
  const dimmer = dusk.getContext('2d');
  let width = 1, height = 1, left = 0, top = 0, cssW = 1, cssH = 1;
  let camera = null, lastTime = null, marker = null, visible = [];
  let vignette = null;

  function size() {
    cssW = Math.max(1, canvas.clientWidth);
    cssH = Math.max(1, canvas.clientHeight);
    const portrait = cssW < 650 && cssH > cssW;
    const magnify = portrait ? clamp(cssW / 215, 1.55, 2.15) : clamp(Math.max(cssW / 600, cssH / 350), 1.65, 3.4);
    width = Math.max(1, Math.round(cssW / magnify));
    height = Math.max(1, Math.round(cssH / magnify));
    if (canvas.width === width && canvas.height === height && vignette) return;
    canvas.width = dusk.width = width; canvas.height = dusk.height = height;
    ctx.imageSmoothingEnabled = false;
    const corners = ctx.createRadialGradient(width * .48, height * .46, Math.min(width, height) * .18,
      width * .48, height * .46, Math.hypot(width, height) * .62);
    corners.addColorStop(0, 'rgba(13,35,26,0)');
    corners.addColorStop(.70, 'rgba(13,35,26,.045)');
    corners.addColorStop(1, 'rgba(13,35,26,.21)');
    vignette = corners;
  }

  function frame(t) {
    size();
    const p = game.state.player;
    const targetX = clamp(p.x, -WORLD_LIMIT + width / 2, WORLD_LIMIT - width / 2);
    const targetY = clamp(p.y - height * .045, -WORLD_LIMIT + height / 2, WORLD_LIMIT - height / 2);
    if (!camera) camera = { x: targetX, y: targetY };
    const dt = lastTime === null ? 0 : clamp(t - lastTime, 0, .12);
    const follow = 1 - Math.exp(-dt * 11);
    camera.x += (targetX - camera.x) * follow;
    camera.y += (targetY - camera.y) * follow;
    left = Math.round(camera.x - width / 2);
    top = Math.round(camera.y - height / 2);
    lastTime = t;
  }

  function drawDestination(t) {
    if (!marker) return;
    const age = Math.max(0, t - marker.time);
    if (age > .98) { marker = null; return; }
    const x = Math.round(marker.x), y = Math.round(marker.y);
    const r = Math.round(5 + age * 5);
    ctx.fillStyle = 'rgba(188,238,198,' + ((1 - age) * .89) + ')';
    ctx.fillRect(x - r, y, 3, 1); ctx.fillRect(x + r - 2, y, 3, 1);
    ctx.fillRect(x - 1, y - Math.round(r * .49), 3, 1);
    ctx.fillRect(x - 1, y + Math.round(r * .49), 3, 1);
  }

  function lighting(lights, darkness, t) {
    if (darkness > 0) {
      dimmer.clearRect(0, 0, width, height);
      dimmer.fillStyle = 'rgba(9,17,36,' + (darkness * .76) + ')';
      dimmer.fillRect(0, 0, width, height);
      dimmer.globalCompositeOperation = 'destination-out';
      for (const light of lights) glow(dimmer, light.x - left, light.y - top, light.radius, .94, '0,0,0');
      dimmer.globalCompositeOperation = 'source-over';
      ctx.drawImage(dusk, 0, 0);
    }
    for (const light of lights) {
      const flicker = 1 + .035 * Math.sin(t * 5.3 + light.x) + .025 * Math.sin(t * 8.1);
      glow(ctx, light.x - left, light.y - top, light.radius * flicker * (.46 + darkness * .54), .075 + darkness * .16, '255,171,60');
    }
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
  }

  function render(t = 0) {
    frame(t);
    const { player, entities } = game.state;
    const darkness = game.time().darkness;
    const lights = [];
    visible = entities.filter(e => !e.hidden && e.x >= left - 55 && e.x <= left + width + 55 &&
      e.y >= top - 12 && e.y <= top + height + 110).sort((a, b) => a.y - b.y);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawGround(ctx, camera, width, height, game.state);
    ctx.save();
    ctx.translate(-left, -top);
    ripple(ctx, left, top, width, height, t);
    for (const entity of visible) drawShadow(ctx, entity);
    let drawn = false;
    for (const entity of visible) {
      if (!drawn && entity.y >= player.y) { drawSurvivor(ctx, player, t); drawn = true; }
      if (obscuresPlayer(entity, player)) ctx.globalAlpha = .34;
      drawEntity(ctx, entity, t);
      ctx.globalAlpha = 1;
      if (entity.type === 'campfire' && entity.lit !== false) lights.push({ x: entity.x, y: entity.y - 4, radius: 61 });
    }
    if (!drawn) drawSurvivor(ctx, player, t);
    if (isWater(player.x, player.y) && player.moving) {
      const r = 4 + Math.round((player.walkTime * 7) % 5);
      ctx.fillStyle = 'rgba(151,189,165,.55)';
      ctx.fillRect(Math.round(player.x) - r, Math.round(player.y), 2, 1);
      ctx.fillRect(Math.round(player.x) + r - 1, Math.round(player.y) + 1, 2, 1);
    }
    if (player.equipped === 'torch') lights.push({ x: player.x + (player.facing === 'west' ? -7 : 7), y: player.y - 15, radius: 77 });
    ctx.restore();
    lighting(lights, darkness, t);
    ctx.save();
    ctx.translate(-left, -top);
    drawDestination(t);
    survivorMarker(ctx, player.x, player.y, t);
    ctx.restore();
  }

  function pointer(event) {
    const rect = canvas.getBoundingClientRect();
    const x = left + (event.clientX - rect.left) * width / rect.width;
    const y = top + (event.clientY - rect.top) * height / rect.height;
    let entity = null;
    for (let i = visible.length - 1; i >= 0; i--) {
      if (hit(visible[i], x, y)) { entity = visible[i]; break; }
    }
    return { x, y, entity };
  }
  function point(x, y) {
    return { x: (x - left) * cssW / width, y: (y - top) * cssH / height };
  }
  function mark(x, y) { marker = { x, y, time: lastTime ?? 0 }; }
  function reset() { camera = null; lastTime = null; marker = null; visible = []; }
  return { render, pointer, point, mark, reset };
}
