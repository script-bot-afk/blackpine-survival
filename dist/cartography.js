import { WORLD_LIMIT, riverX, riverWidth } from './survival.js';

const SIDE = 720;
const SPAN = 2 * WORLD_LIMIT;
const MAP_SCALE = SIDE / SPAN;
const mapViews = new WeakMap();
let relief;

const land = [
  [54, 68, 44], [60, 73, 46], [65, 78, 49], [73, 83, 53],
  [81, 90, 57], [88, 97, 62], [96, 101, 66], [103, 107, 69],
  [111, 113, 74], [118, 119, 80], [123, 124, 85], [132, 132, 90]
];

function mix(a, b, fraction) {
  return a + (b - a) * fraction;
}

function makeNoise(seed) {
  const field = new Float32Array(64 * 64);
  let state = seed;
  for (let i = 0; i < field.length; i++) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    field[i] = (state >>> 0) / 4294967296;
  }
  return (x, y) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = x - i;
    const fy = y - j;
    const t = fx * fx * (3 - 2 * fx);
    const u = fy * fy * (3 - 2 * fy);
    const row = (j & 63) * 64;
    const next = ((j + 1) & 63) * 64;
    return mix(
      mix(field[row + (i & 63)], field[row + ((i + 1) & 63)], t),
      mix(field[next + (i & 63)], field[next + ((i + 1) & 63)], t), u
    );
  };
}

function createRelief() {
  const paper = document.createElement('canvas');
  paper.width = paper.height = SIDE;
  const ctx = paper.getContext('2d');
  const raster = ctx.createImageData(SIDE, SIDE);
  const levels = new Uint8Array(SIDE * SIDE);
  const noise = makeNoise(72510321);
  for (let y = 0; y < SIDE; y++) {
    const wy = y / MAP_SCALE - WORLD_LIMIT;
    const mid = riverX(wy);
    const halfWidth = riverWidth(wy) / 2;
    for (let x = 0; x < SIDE; x++) {
      const wx = x / MAP_SCALE - WORLD_LIMIT;
      const idx = y * SIDE + x;
      const shore = Math.abs(wx - mid) - halfWidth;
      const macro = noise(wx / 285 + 13.45, wy / 285 + 8.11);
      const slope = noise(wx / 118 + 9.2, wy / 118 + 10.5);
      const relief = macro * .60 + slope * .31 + noise(wx / 46, wy / 46) * .09;
      const floodplain = Math.max(0, 1 - Math.abs(shore) / 47);
      const height = relief * 13.8 - floodplain * 1.2;
      const band = Math.min(land.length - 1, Math.max(0, Math.floor(height)));
      levels[idx] = band;

      let color = land[band];
      let ink = 0;
      if (shore < 0) {
        const depth = -shore / halfWidth;
        color = depth > .78 ? [53, 88, 81] : depth > .37 ? [61, 98, 89] : [75, 111, 95];
        ink = shore > -3 ? 13 : 0;
      } else if (shore < 3.8) {
        color = [142, 145, 101];
      } else {
        const left = x ? levels[idx - 1] : band;
        const up = y ? levels[idx - SIDE] : band;
        if (left !== band || up !== band) ink = band % 3 === 0 ? -13 : -6;
        const grain = Math.imul(x + 15011, y + 571) ^ Math.imul(x * 827 + y, 668265263);
        ink += ((grain >>> 26) % 5) - 2;
      }
      raster.data[idx * 4] = color[0] + ink;
      raster.data[idx * 4 + 1] = color[1] + ink;
      raster.data[idx * 4 + 2] = color[2] + ink;
      raster.data[idx * 4 + 3] = 255;
    }
  }
  ctx.putImageData(raster, 0, 0);
  return paper;
}

function atlasCoordinate(value) {
  return Math.round((value + WORLD_LIMIT) * MAP_SCALE);
}

function drawSurvey(entities) {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = SIDE;
  const ctx = sheet.getContext('2d');
  relief ||= createRelief();
  ctx.drawImage(relief, 0, 0);
  // Stipple the actual stands of timber. The symbols preserve the terrain contours beneath.
  for (const entity of entities) {
    const x = atlasCoordinate(entity.x);
    const y = atlasCoordinate(entity.y);
    if (entity.type === 'pine' || entity.type === 'sapling') {
      const crown = Math.max(3, Math.min(8, Math.round((entity.size || 1) * 5)));
      ctx.fillStyle = '#263e30';
      ctx.fillRect(x, y - crown, 1, 2);
      for (let step = 1; step < crown; step++) {
        const half = Math.ceil(step / 2);
        ctx.fillRect(x - half, y - crown + step, 2 * half + 1, 1);
      }
      ctx.fillStyle = '#3d5237';
      ctx.fillRect(x - 1, y - crown + 2, 1, 2);
      ctx.fillStyle = '#344831';
      ctx.fillRect(x, y, 1, 2);
    } else if (entity.type === 'rock') {
      ctx.fillStyle = '#767b60';
      ctx.fillRect(x - 1, y - 2, 3, 2);
      ctx.fillStyle = '#545f4c';
      ctx.fillRect(x - 2, y, 5, 1);
    }
  }
  return sheet;
}

const chevron = [
  '....o....',
  '...oco...',
  '...oco...',
  '..occco..',
  '..occco..',
  '.occccco.',
  '.occocco.',
  'ooo...ooo'
];

function drawPlayer(ctx, x, y, facing, expanded) {
  const angles = { north: 0, east: Math.PI / 2, south: Math.PI, west: -Math.PI / 2 };
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(angles[facing] || 0);
  const scale = expanded ? 2 : 1;
  ctx.scale(scale, scale);
  for (let row = 0; row < chevron.length; row++) {
    for (let col = 0; col < chevron[row].length; col++) {
      const mark = chevron[row][col];
      if (mark === '.') continue;
      ctx.fillStyle = mark === 'c' ? '#b6ffe9' : '#24483c';
      ctx.fillRect(col - 4, row - 4, 1, 1);
    }
  }
  ctx.restore();
}

function drawCampSymbol(ctx, x, y, fire, expanded) {
  const rows = fire ? ['...x..', '..xx..', '.xxxx.', 'xxoxxx', 'xxooox', '.oooo.']
    : ['...x....', '..xyx...', '..xyyx..', '.xyyyyx.', '.xyxxyx.', 'xyyxxxyx', 'xxxxxxxx'];
  const scale = expanded ? 2 : 1;
  const left = Math.round(x) - 4 * scale;
  const top = Math.round(y) - 4 * scale;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      const mark = rows[r][c];
      if (mark === '.') continue;
      ctx.fillStyle = mark === 'x' ? '#493e2e' : mark === 'o' ? '#ffc67a' : '#eda462';
      ctx.fillRect(left + c * scale, top + r * scale, scale, scale);
    }
  }
}

function northArrow(ctx, x, y, expanded) {
  const s = expanded ? 2 : 1;
  const shape = ['.x..x.', '.xx.x.', '.xx.x.', '.x.xx.', '.x..x.', '......', '..x...', '.xxx..', 'xxxxx.'];
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (shape[r][c] !== 'x') continue;
      ctx.fillStyle = '#314436';
      ctx.fillRect(x + c * s + s, y + r * s + s, s, s);
      ctx.fillStyle = '#e4e6b9';
      ctx.fillRect(x + c * s, y + r * s, s, s);
    }
  }
}

function drawGrid(ctx, width, height, projectX, projectY, expanded) {
  const spacing = expanded ? 156 : 104;
  const alpha = expanded ? .14 : .11;
  ctx.fillStyle = `rgba(202,214,164,${alpha})`;
  const first = Math.ceil(-WORLD_LIMIT / spacing) * spacing;
  for (let n = first; n <= WORLD_LIMIT; n += spacing) {
    const sx = projectX(n);
    const sy = projectY(n);
    if (sx >= 0 && sx < width) ctx.fillRect(sx, 0, 1, height);
    if (sy >= 0 && sy < height) ctx.fillRect(0, sy, width, 1);
  }
}

/** Draw an area map into a CSS-sized canvas. The large map fits the entire playable region. */
export function drawMap(canvas, game, { expanded = false } = {}) {
  if (!canvas || !game?.state) return;
  const { entities, player } = game.state;
  const width = Math.min(800, Math.max(36, Math.round((canvas.clientWidth || 160) / (expanded ? 1.35 : 1.5))));
  const height = Math.min(700, Math.max(36, Math.round((canvas.clientHeight || 140) / (expanded ? 1.35 : 1.5))));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  let view = mapViews.get(canvas);
  if (!view || view.entities !== entities || view.count !== entities.length) {
    view = { entities, count: entities.length, sheet: drawSurvey(entities), signature: '' };
    mapViews.set(canvas, view);
  }
  const scale = expanded ? Math.min(width, height) / (SPAN + 80) : Math.min(width, height) / 330;
  const cx = expanded ? 0 : Math.round(player.x * scale) / scale;
  const cy = expanded ? 0 : Math.round(player.y * scale) / scale;
  const projectX = x => Math.round((x - cx) * scale + width / 2);
  const projectY = y => Math.round((y - cy) * scale + height / 2);
  const key = [width,height,expanded,Math.round(cx * scale),Math.round(cy * scale),projectX(player.x),projectY(player.y),player.facing].join('/');
  if (view.signature === key) return;
  view.signature = key;

  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#303c31';
  ctx.fillRect(0, 0, width, height);
  const x0 = projectX(-WORLD_LIMIT);
  const y0 = projectY(-WORLD_LIMIT);
  ctx.drawImage(view.sheet, x0, y0, projectX(WORLD_LIMIT) - x0, projectY(WORLD_LIMIT) - y0);
  drawGrid(ctx, width, height, projectX, projectY, expanded);
  for (const entity of entities) {
    if (entity.type !== 'tent' && !(entity.owner === 'player' && (entity.type === 'shelter' || entity.type === 'campfire'))) continue;
    const x = projectX(entity.x);
    const y = projectY(entity.y);
    if (x < -10 || y < -10 || x > width + 10 || y > height + 10) continue;
    drawCampSymbol(ctx, x, y, entity.type === 'campfire', expanded);
  }
  drawPlayer(ctx, projectX(player.x), projectY(player.y), player.facing, expanded);
  northArrow(ctx, width - (expanded ? 23 : 11), expanded ? 8 : 5, expanded);
}
