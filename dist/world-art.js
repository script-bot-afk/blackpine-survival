import { riverX, riverWidth } from './survival.js';

const TILE = 96;
const terrainTiles = new Map();
const spriteCache = new Map();
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function hash(x, y, salt = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(salt, 1442695041) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}

function random(seed) {
  let n = seed | 0;
  return () => {
    n = Math.imul(1664525, n) + 1013904223 | 0;
    return (n >>> 0) / 4294967296;
  };
}

function noise(x, y, step, salt) {
  x /= step;
  y /= step;
  const i = Math.floor(x), j = Math.floor(y);
  let tx = x - i, ty = y - j;
  tx *= tx * (3 - 2 * tx);
  ty *= ty * (3 - 2 * ty);
  const a = hash(i, j, salt), b = hash(i + 1, j, salt);
  const c = hash(i, j + 1, salt), d = hash(i + 1, j + 1, salt);
  return a + (b - a) * tx + ((c - a) * (1 - tx) + (d - b) * tx) * ty;
}

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function rect(c, col, x, y, w, h) {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

// Scanline silhouettes keep the hand-pixelled edges intact at every display scale.
function shape(c, color, points) {
  const p = points.map(([x, y]) => [Math.round(x), Math.round(y)]);
  let lo = Infinity, hi = -Infinity;
  for (const [, y] of p) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
  c.fillStyle = color;
  for (let y = lo; y < hi; y++) {
    const row = y + .5, hits = [];
    for (let i = 0; i < p.length; i++) {
      const [ax, ay] = p[i], [bx, by] = p[(i + 1) % p.length];
      if ((ay > row) === (by > row)) continue;
      hits.push(ax + (row - ay) * (bx - ax) / (by - ay));
    }
    hits.sort((a, b) => a - b);
    for (let i = 1; i < hits.length; i += 2) {
      const left = Math.ceil(hits[i - 1] - .5);
      c.fillRect(left, y, Math.ceil(hits[i] - .5) - left, 1);
    }
  }
}

function line(c, col, x0, y0, x1, y1, thickness = 1) {
  x0 = Math.round(x0); x1 = Math.round(x1);
  y0 = Math.round(y0); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
  const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  c.fillStyle = col;
  for (;;) {
    c.fillRect(x0, y0, thickness, thickness);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

function oval(c, col, x, y, rx, ry) {
  c.fillStyle = col;
  for (let i = -Math.ceil(ry); i <= ry; i++) {
    const reach = Math.round(rx * Math.sqrt(Math.max(0, 1 - (i / ry) ** 2)));
    c.fillRect(Math.round(x - reach), Math.round(y + i), reach * 2 + 1, 1);
  }
}

const RGB = hex => [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
const moss = ['304733','384e34','405535','495d36','54663a','616e3e','717b42','828748','92924f','a19c5a'].map(RGB);
const soil = ['514c36','5d5438','6a5d3c','7b6943','8d774a','9e8455','b19060'].map(RGB);
const bank = ['56634d','73795d','8d896b','a69770','b8a77f','ccbc91'].map(RGB);
const water = ['1c464d','20585e','276968','347e79','458c80','5c9a8c','76ae9c','a2c3a6'].map(RGB);
const pick = (ramp, n) => ramp[clamp(Math.floor(n * ramp.length), 0, ramp.length - 1)];
const dither = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function trail(x, y) {
  const shift = Math.sin(x / 43 + 1) * 8 + Math.sin(x / 17) * 3;
  const path = Math.abs(y - (x * .19 + shift + 10)) + Math.max(0, x - 112) * .9 + Math.max(0, -x - 230) * .45;
  const fork = Math.abs(x - (-43 - y * .43 + 9 * Math.sin(y / 28))) + Math.max(0, -3 - y) * .6 + Math.max(0, y - 140) * .4;
  return Math.min(path, fork);
}

function grass(c, x, y, r, bright) {
  const p = bright ? ['#546139','#7f8644','#a6a657'] : ['#3d5135','#5f733e','#7f8a49'];
  const count = 3 + (r() * 5 | 0);
  for (let n = 0; n < count; n++) {
    const dx = r() * 7 - 3, ht = 2 + r() * 4;
    line(c, p[n === 0 ? 2 : n % 2], x + dx, y - r() * 2, x + dx + (dx < 0 ? -1 : 1) * r() * 2, y - ht);
  }
}

function fern(c, x, y, r, light = false) {
  const p = light ? ['#394d33','#62763b','#8b9447','#afb05a'] : ['#2e4935','#46663d','#668447','#81994e'];
  for (let n = 0; n < 6; n++) {
    const angle = -Math.PI * (.04 + (n + r() * .45) / 6.1);
    const len = 6 + r() * 6, dx = Math.cos(angle) * len, dy = Math.sin(angle) * len * .72;
    line(c, p[1], x, y, x + dx, y + dy);
    for (let s = .27; s < .96; s += .19) {
      const px = x + dx * s, py = y + dy * s;
      const blade = 2.2 * (1 - s * .65);
      line(c, p[n % 3 ? 2 : 1], px, py, px - dy / len * blade, py - blade * .9);
      rect(c, p[n % 2 ? 2 : 3], px + dy / len * blade, py - 1, 2, 1);
    }
  }
}

function groundTile(tx, ty) {
  const key = tx + ',' + ty;
  if (terrainTiles.has(key)) return terrainTiles.get(key);
  const canvas = makeCanvas(TILE, TILE), c = canvas.getContext('2d');
  const data = c.createImageData(TILE, TILE);
  const pixels = data.data, ox = tx * TILE, oy = ty * TILE;
  for (let py = 0, i = 0; py < TILE; py++) {
    const y = oy + py, center = riverX(y), width = riverWidth(y) * .5;
    for (let px = 0; px < TILE; px++, i += 4) {
      const x = ox + px;
      const fine = noise(x, y, 4, 53), medium = noise(x, y, 16, 17), broad = noise(x, y, 70, 32);
      const detail = dither[(x & 3) + (y & 3) * 4] / 15 - .5;
      const edge = Math.abs(x - center) - width;
      let color;
      if (edge < 0) {
        const shallow = Math.pow(clamp(1 + edge / width, 0, 1), 2);
        const current = .7 * noise(x, y * 2.4, 14, 62) + .3 * medium;
        const reflectedSky = clamp((noise(x+y*.24,y,45,78)-.45)*3.1,0,1);
        color = pick(water, .14 + current * .42 + shallow * .29 + reflectedSky * .17 + detail * .04);
        if (edge > -1.7 && medium > .3) color = pick(water, .75 + fine * .16);
      } else if (edge < 2.1 + medium * 6 && fine + medium > .47) {
        color = pick(bank, .09 + .49 * fine + .48 * medium + detail * .065);
      } else {
        const clearing = .20 * Math.max(0, 1 - Math.hypot((x + 15) / 145, (y + 12) / 90));
        const glade = clamp((noise(x*.8-y*.43,y*.72,33,97)-.40)*3.0,0,1);
        const v = -.06 + .47 * broad + .22 * medium + .13 * fine + glade * .23 + clearing + detail * .022;
        const path = trail(x, y);
        const trampled = path < (2 + medium * 8 + broad * 2) && fine * .33 + medium * .37 + (1 - path / 13) * .5 > .69;
        color = trampled ? pick(soil, v * .97 + fine * .03) : pick(moss, v);
      }
      pixels[i] = color[0]; pixels[i+1] = color[1]; pixels[i+2] = color[2]; pixels[i+3] = 255;
    }
  }
  c.putImageData(data, 0, 0);

  // Scatter across tile boundaries so grass and banks never reveal the tile grid.
  const CELL = 8;
  const ix = Math.floor(ox / CELL), iy = Math.floor(oy / CELL);
  for (let j = iy - 2; j <= iy + TILE / CELL + 1; j++) for (let i = ix - 2; i <= ix + TILE / CELL + 1; i++) {
    const r = random(hash(i, j, 72) * 4294967295);
    const x = Math.floor((i + r()) * CELL), y = Math.floor((j + r()) * CELL);
    const px = x - ox, py = y - oy, option = r();
    const edge = Math.abs(x - riverX(y)) - riverWidth(y) * .5;
    if (edge < -2) {
      if (option < .16) {
        const tint = r() > .58 ? '#a2c8b3' : '#72a99b';
        const width = 3 + r() * 7;
        rect(c, tint, px, py, width, 1);
        if (r() > .35) {
          rect(c, '#518e87', px + width - 1, py - 1, 3, 1);
          rect(c, '#588f83', px - 3, py + 2, 3 + r()*3, 1);
        }
      }
      if (edge > -11 && option > .79) {
        const rad = option > .94 ? 3 + r()*3 : 1 + r()*2;
        oval(c, '#315851', px + 1, py + 1, rad + 1, rad*.54);
        if (rad >= 3) {
          rect(c, '#7c9e8a', px - rad - 1, py, 2, 1);
          rect(c, '#608778', px - rad + 1, py + 2, rad + 1, 1);
        }
        shape(c, '#536a60', [[px-rad,py],[px-rad*.5,py-rad*.7],[px+rad*.33,py-rad],[px+rad,py-1],[px+rad*.7,py+1],[px-1,py+1]]);
        shape(c, '#849182', [[px-rad,py],[px-rad*.5,py-rad*.7],[px+rad*.33,py-rad],[px+1,py-1],[px-1,py-1]]);
      }
    } else if (edge < 7) {
      if (option < .57) {
        const size = 1 + (r() * 3 | 0);
        oval(c, '#505e50', px, py, size + 1, size);
        rect(c, '#838971', px - size, py - 1, size + 1, 1);
        if (r() > .5) rect(c, '#a3a48a', px - size, py - 2, size, 1);
      } else if (option > .93) {
        if (edge > .5 && r() > .56) {
          c.save(); c.translate(px,py); reeds(c,r); c.restore();
        } else grass(c, px, py, r, true);
      }
    } else {
      const bright = noise(x, y, 64, 32) > .48;
      if (trail(x, y) < 6) {
        if (option > .8) rect(c, '#89804e', px, py, r() * 2 + 1, 1);
        continue;
      }
      if (option < .15) grass(c, px, py, r, bright);
      else if (option < .176) fern(c, px, py, r, bright);
      else if (option < .208) {
        const stone = r() > .5;
        oval(c, stone ? '#495a3d' : '#665737', px, py, 2, 1);
        rect(c, stone ? '#839071' : '#8e7947', px - 1, py - 1, 2, 1);
      } else if (option < .221 && bright) {
        for (let a = 0; a < 3; a++) {
          const dx = r() * 4, dy = r() * 4;
          rect(c, '#546b38', px + dx, py + dy, 1, 3);
          rect(c, '#c4bb74', px + dx, py + dy, 2, 1);
        }
      } else if (option < .235) {
        const dx = 3 + r() * 5, dy = (r() - .5) * 5;
        line(c, '#4b5035', px, py, px + dx, py + dy);
        line(c, '#7c714a', px + 1, py - 1, px + dx - 1, py + dy - 1);
        line(c, '#605b3a', px + dx * .6, py + dy * .6, px + dx * .5 + 2, py + dy * .6 - 2);
      } else if (option < .241) {
        const count=1 + Math.floor(r()*3);
        for(let n=0;n<count;n++){
          const dx=(r()-.5)*6, dy=r()*4;
          rect(c,'#a5966a',px+dx,py+dy,1,2);
          rect(c,'#976441',px+dx-1,py+dy-1,3,1);
          rect(c,'#d89b59',px+dx,py+dy-2,2,1);
        }
      } else if (option < .49) {
        rect(c, bright ? '#748047' : '#556b3e', px, py, 2, 1);
        if (r() > .7) rect(c, bright ? '#748047' : '#556b3e', px + 3, py - 1, 1, 1);
      }
    }
  }
  // Wildflower colonies return in the same glades on every visit.
  for (const [cx,cy,count] of [[-109,18,12],[-21,37,10],[74,-11,14],[134,57,9],[-71,-76,10],[19,91,9]]) {
    if (cx<ox-14 || cy<oy-9 || cx>ox+TILE+14 || cy>oy+TILE+9) continue;
    const r=random(cx*113+cy);
    for (let i=0;i<count;i++) {
      const dx=(r()-.5)*21, dy=(r()-.5)*7+dx*.19, xx=cx-ox+dx, yy=cy-oy+dy;
      line(c,'#718044',xx,yy+2,xx-1,yy-2);
      rect(c,i%3?'#d6ce93':'#e5dbab',xx-2,yy-3,3,1);
      rect(c,'#aca760',xx-1,yy-2,2,1);
    }
  }
  if (terrainTiles.size > 160) terrainTiles.delete(terrainTiles.keys().next().value);
  terrainTiles.set(key, canvas);
  return canvas;
}

export function drawGround(ctx, camera, w, h) {
  const left = Math.round(camera.x - w / 2), top = Math.round(camera.y - h / 2);
  const x1 = Math.floor(left / TILE), y1 = Math.floor(top / TILE);
  ctx.imageSmoothingEnabled = false;
  for (let y = y1; y * TILE < top + h; y++) for (let x = x1; x * TILE < left + w; x++) {
    ctx.drawImage(groundTile(x, y), x * TILE - left, y * TILE - top);
  }
}

const needles = [
  ['#142f2e','#1d3b32','#294b37','#3b5d3c','#527444','#789050','#9ba45c'],
  ['#1a322b','#253e2f','#344e32','#4b6438','#657c3e','#8d9750','#adb164'],
  ['#143334','#1b4039','#264e3f','#386547','#4d7b50','#759758','#97aa66'],
  ['#21372c','#2a4430','#37573a','#4c6b3d','#698448','#89994e','#a9aa5c']
];

function pineBranch(c, r, pal, x, y, dx, dy, girth, light) {
  const len = Math.max(2, Math.hypot(dx, dy));
  const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
  const at = (t, a) => [x + dx * t + nx * a, y + dy * t + ny * a];
  const outline = [at(-.10, 0), at(.14, -girth * .54), at(.10, -girth * .85),
    at(.42, -girth * .66), at(.31, -girth), at(.63, -girth * .65), at(.60, -girth * .83),
    at(.85, -girth * .38), at(.81, -girth * .54), at(1.13, .1), at(.83, girth*.34),
    at(.94, girth * .56), at(.62, girth * .62), at(.67, girth * .94),
    at(.35, girth * .72), at(.38, girth), at(.08, girth * .70)];
  shape(c, pal[light < .25 ? 0 : 1], outline.map(([bx, by]) => [bx, by + 1]));
  shape(c, pal[light < .15 ? 1 : light < .50 ? 2 : 3], outline);
  const face = [at(.03, -.04), at(.24, -girth*.48), at(.18, -girth*.73),
    at(.49, -girth*.34), at(.43, -girth*.58), at(.77, -girth * .28),
    at(.72, -girth*.46), at(1.02, 0), at(.68,girth*.13), at(.52, 0),
    at(.34, girth*.23), at(.24, girth*.05), at(.12,girth*.18)];
  shape(c, pal[light < .2 ? 2 : light < .43 ? 3 : 4], face);
  for (let i = 0; i < 1 + len / 3; i++) {
    const t = .25 + r() * .61, cross = (r() - .6) * girth;
    const [bx, by] = at(t, cross), [ex, ey] = at(t + .13, cross - 1 - r() * 2);
    line(c, pal[clamp(Math.floor(light * 3.5 + (i % 3 === 0 ? 3.4 : 2.3)), 1, 6)], bx, by, ex, ey);
  }
}

// Open-grown pines carry their foliage in irregular fans above a long, warm trunk.
function oldPine(c, r, p) {
  const h=51+r()*25, bend=(r()-.5)*9, side=r()>.5?1:-1;
  const crown=(x,y,w,ht,bright)=>{
    const at=pts=>pts.map(([a,b])=>[x+a*w,y+b*ht]);
    const silhouette=[[-1,.45],[-.86,.14],[-.95,.18],[-.64,-.10],[-.68,-.25],[-.42,-.30],[-.24,-.58],[-.18,-.47],[.05,-.79],[.25,-.46],[.45,-.47],[.64,-.21],[.74,-.24],[.94,.08],[.80,.07],[1,.33],[.72,.36],[.79,.50],[.46,.42],[.45,.63],[.15,.49],[-.05,.69],[-.21,.49],[-.48,.61],[-.54,.45],[-.81,.51]];
    shape(c,p[0],at(silhouette));
    shape(c,p[bright?3:2],at(silhouette.slice(0,17).concat([[.67,.17],[.43,.31],[.22,.23],[.01,.47],[-.12,.30],[-.39,.46],[-.39,.31],[-.66,.41],[-.62,.27]])));
    shape(c,p[bright?4:3],at([[-.9,.21],[-.63,-.04],[-.58,-.22],[-.38,-.18],[-.23,-.46],[-.16,-.39],[.03,-.68],[.19,-.44],[.35,-.33],[.17,-.28],[.35,-.05],[.10,-.15],[-.04,.03],[-.08,-.08],[-.25,.15],[-.25,.02],[-.51,.20],[-.44,.05],[-.66,.20]]));
    for(let i=0;i<w*.45;i++){
      const dx=(r()-.61)*w*1.2,dy=(r()-.44)*ht*.61;
      line(c,p[i%4===0?5:4],x+dx,y+dy,x+dx-2-r()*2,y+dy+1);
    }
  };
  const bark='#70553b',shade='#3d3e30',lit='#a17a4c';
  shape(c,shade,[[-5,1],[-3,-7],[-2,-h*.38],[bend-3,-h*.61],[bend+1,-h*.55],[3,-h*.32],[3,-5],[7,1],[2,0],[0,2],[-2,0]]);
  line(c,bark,-1,-3,0,-h*.40,2);
  line(c,lit,-2,-4,-1,-h*.31);
  line(c,shade,0,-h*.38,bend,-h*.74,3);
  line(c,bark,0,-h*.38,bend-1,-h*.73);
  const fans=[
    [-.95*side,.38,10,8],[.88*side,.46,12,9],[-.70*side,.59,12,10],
    [.72*side,.68,12,10],[-.43*side,.77,14,10],[.28*side,.89,13,10],[-.12*side,.96,8,7]
  ];
  for(let i=0;i<fans.length;i++){
    const [extent,level,w,ht]=fans[i],cx=extent*(16+r()*6)+bend*level,cy=-h*level;
    const fromX=bend*level*.8,fromY=cy+6+r()*5;
    line(c,shade,fromX,fromY,cx,cy+1,2);
    line(c,bark,fromX,fromY,cx,cy);
    line(c,bark,cx*.75,cy+4,cx*.85,cy-2);
    crown(cx,cy,w*(.82+r()*.3),ht,i>2 || extent<0);
  }
}

function pine(c, r, variant=0) {
  const p = needles[Math.floor(r() * needles.length)];
  if (variant%7===0 || variant%7===2) {oldPine(c,r,p);return;}
  const slender=variant%4===1;
  const height = 55 + r() * 22 + (slender?5:0), radius = (slender?14:19) + r() * 6, lean = r() * 6 - 3;
  // A visibly tapered trunk and exposed roots anchor the lower branches.
  shape(c, '#3e3c2d', [[-3,-22],[3,-22],[4,-3],[8,0],[3,-1],[1,2],[-2,1],[-6,2],[-3,-3]]);
  shape(c, '#705b3d', [[-2,-21],[1,-19],[1,-3],[-3,0],[-2,-5]]);
  rect(c, '#8b7150', -2, -9, 1, 6);
  const bottom = slender ? -18 : -11, tiers=slender?6:7+r()*2|0;
  for (let tier = 0; tier < tiers; tier++) {
    const frac = tier / tiers, cy = bottom - frac * (height + bottom);
    const cx = Math.sin(frac * 3.2) * lean;
    const rad = radius * (1 - .83 * frac) * (.78 + r() * .30);
    const lengthY = (slender?11:14) * (1 - frac * .65);
    const offset = r() * .70, branches = [];
    for (let n = 0; n < 9; n++) {
      const a = n * Math.PI * 2 / 9 + offset + r() * .19;
      branches.push({a, z: Math.sin(a)});
    }
    branches.sort((a,b) => a.z-b.z);
    for (const {a, z} of branches) {
      const side = Math.cos(a), reach = rad * (.85 + r() * .26);
      const dx = side * reach;
      const dy = lengthY * (.35 + z * .53) + Math.abs(side) * (lengthY * .16);
      const lit = clamp(.27 - side * .47 - z * .15 + frac * .22 + r() * .12, .03, .98);
      pineBranch(c, r, p, cx, cy - 5, dx, dy + 5, (3.5 + rad * .09) * (.7 + r() * .45), lit);
    }
  }
  shape(c, p[2], [[lean-1,-height-2],[lean+2,-height+4],[lean+1,-height+5],[lean+5,-height+10],[lean,-height+8],[lean-3,-height+11],[lean-1,-height+6],[lean-4,-height+7]]);
  line(c, p[5], lean-1, -height-2, lean-1, -height+2);
  line(c, p[4], lean-1, -height+2, lean-3, -height+6);
}

function boulder(c, r, x = 0, y = 0, s = 1) {
  const scale = pts => pts.map(([px, py]) => [x + px*s, y + py*s]);
  const v = Math.floor(r()*4) - 2;
  const a = [-14,-7], b = [-8+v,-15], d = [2,-18+v], e = [10,-14], f = [14+v,-7], g = [13,-2], h = [5,1], j = [-6,1], k = [-14,-2];
  const mid = [4+v,-9];
  shape(c,'#3b4541',scale([a,b,d,e,f,g,h,j,k]));
  shape(c,'#737b70',scale([a,b,d,e,mid,[-5,-7],k]));
  shape(c,'#8c9580',scale([b,d,e,[4,-12],[-2,-12],[-8,-9],a]));
  shape(c,'#a5aa8c',scale([b,d,[3,-16+v],[-4,-13],[-9,-12]]));
  shape(c,'#606b61',scale([[-6,-7],mid,[5,-2],j,k]));
  shape(c,'#515d55',scale([mid,e,f,[8,-4],[5,-2]]));
  shape(c,'#424e47',scale([[8,-4],f,g,h,[5,-2]]));
  line(c,'#69766a',x-9*s,y-6*s,x-5*s,y-8*s);
  line(c,'#657161',x+4*s,y-9*s,x+6*s,y-8*s);
  for(let n=0;n<8;n++){
    const xx=x+(-8+r()*13)*s, yy=y+(-12+r()*6)*s;
    rect(c, n%3 ? '#829077':'#a3a38a', xx,yy,1+r()*2,1);
  }
  // Lichen stays close to the sunny facet.
  if(r()>.33) {
    rect(c,'#86916d',x-9*s,y-10*s,4*s,2*s);
    rect(c,'#a4ab7d',x-8*s,y-11*s,2*s,1*s);
  }
}

function shrub(c, r, berries) {
  const p = ['#283f30','#365037','#47653a','#607843','#778a49','#92a055'];
  for(let k=0;k<3;k++) line(c,'#5a4e33',(k-1)*3,0,(k-1)*5,-7-r()*4);
  const lobes = [[-7,-4,4],[-5,-8,5],[1,-11,5],[6,-8,4],[9,-4,3],[1,-5,6],[-4,-3,4],[5,-3,3]];
  for(const [x,y,s] of lobes){
    oval(c,p[0],x,y+1,s,s*.65);
    oval(c,p[1],x,y,s,s*.73);
    oval(c,p[2],x-1,y-1,s*.86,s*.57);
    for(let n=0;n<s*2;n++){
      const dx=(r()-.5)*s*1.4,dy=(r()-.55)*s*.85;
      rect(c,p[3+(r()*3|0)],x+dx,y+dy,1+r()*2,1);
    }
  }
  if(berries) for(let k=0;k<10;k++){
    const x=(r()-.5)*15,y=-3-r()*7;
    rect(c,'#713e36',x,y,2,2);
    rect(c,k%3?'#b56754':'#db9270',x,y,1,1);
  }
}

function stump(c, r) {
  shape(c,'#463e30',[[-6,-7],[5,-8],[6,-2],[9,1],[4,1],[1,2],[-2,1],[-8,2],[-5,-2]]);
  shape(c,'#72563d',[[-5,-7],[2,-7],[2,-1],[-2,0],[-5,1]]);
  line(c,'#93704b',-4,-6,-4,-2); line(c,'#594434',0,-6,-1,-1);
  oval(c,'#473e2d',0,-8,6,3); oval(c,'#b28d56',0,-8,5,2);
  rect(c,'#d1a774',-4,-9,5,1); rect(c,'#7d603e',-1,-8,3,1);
}

function fallenLog(c,r){
  const a=[-15,1], b=[-12,-6], d=[12,-13], e=[16,-10], f=[14,-5], g=[-10,4];
  shape(c,'#463e30',[a,b,d,e,f,g]);
  shape(c,'#785a3d',[b,d,e,[-11,-2]]);
  line(c,'#9b7750',-12,-5,10,-12); line(c,'#594b39',-7,0,12,-7);
  line(c,'#8d704a',-8,-4,6,-8);
  line(c,'#504335',2,-8,1,-13,2); rect(c,'#ad8d59',1,-13,2,1);
  oval(c,'#4f4231',-12,-1,4,5); oval(c,'#a7814f',-12,-1,3,4);
  line(c,'#c29d64',-13,-3,-12,-4); rect(c,'#725a3c',-12,-2,1,3);
  for(let n=0;n<7;n++)rect(c,n%2?'#7a8250':'#979756',-4+r()*13,-6-r()*3,2,1);
}

function reeds(c,r){
  for(let i=0;i<7;i++){
    const x=(r()-.5)*7,y=r()*3,h=7+r()*7;
    line(c,i%2?'#6c7941':'#909154',x,y,x+(x*.7),-h);
    if(i%3===0)rect(c,'#775f3b',x+x*.7,-h-1,2,4);
  }
}

function buildSprite(type, variant) {
  const canvas = makeCanvas(80,96), c=canvas.getContext('2d');
  c.translate(40,85);
  const r=random(variant*2953+82753);
  switch(type){
    case 'pine': pine(c,r,variant);break;
    case 'rock':
      if(variant%3===0)boulder(c,r,-8,-2,.50);
      boulder(c,r,2,0,.86+r()*.40);
      if(variant%3===1)boulder(c,r,12,1,.34);
      break;
    case 'berry': shrub(c,r,true);break;
    case 'bush': shrub(c,r,false);break;
    case 'log': fallenLog(c,r);break;
    case 'stump': stump(c,r);break;
    case 'reed': reeds(c,r);break;
    case 'sapling': c.scale(.38,.42);pine(c,r);break;
    case 'fern': fern(c,0,0,r,true);break;
  }
  return canvas;
}

function propSize(entity){return Number.isFinite(entity.size) ? entity.size : 1;}
export function drawPropShadow(ctx, entity) {
  const s=propSize(entity), x=Math.round(entity.x), y=Math.round(entity.y);
  if(entity.type==='pine'||entity.type==='sapling'){
    const k=s*(entity.type==='sapling'?.4:1);
    const pts=[[-13,-1],[-10,-4],[-4,-6],[0,-8],[6,-7],[8,-9],[13,-6],[22,-6],[18,-3],[29,-1],[24,0],[33,4],[23,4],[26,7],[17,6],[14,9],[9,6],[3,7],[0,3],[-8,3]];
    shape(ctx,'rgba(16,37,33,.37)',pts.map(([px,py])=>[x+px*k,y+py*k]));
    oval(ctx,'rgba(23,43,35,.23)',x+3*k,y,12*k,4*k);
  }else{
    const rad=({rock:14,bush:10,berry:10,log:15,stump:7,reed:4})[entity.type];
    if(rad)oval(ctx,'rgba(28,42,34,.31)',x+2*s,y,rad*s,Math.max(1,rad*s*.27));
  }
}

export function drawProp(ctx, entity) {
  const variant=Math.abs(entity.seed|0)%36, key=entity.type+variant;
  let sprite=spriteCache.get(key);
  if(!sprite){sprite=buildSprite(entity.type,variant);spriteCache.set(key,sprite);}
  const scale=propSize(entity);
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(sprite,Math.round(entity.x-40*scale),Math.round(entity.y-85*scale),Math.round(80*scale),Math.round(96*scale));
}
