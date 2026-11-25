// Pixel silhouettes are rasterized on the same integer grid as the terrain.
const ink = '#212b28';
const woodDark = '#4d362c';
const wood = '#976543';
const woodLight = '#d49a60';
const steelDark = '#506465';
const steel = '#97aaa0';
const steelLight = '#d6ddbd';

function rect(c, color, x, y, w = 1, h = 1) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

function poly(c, color, points) {
  const ys = points.map(p => p[1]);
  c.fillStyle = color;
  for (let y = Math.min(...ys); y < Math.max(...ys); y++) {
    const scan = y + 0.5;
    const cuts = [];
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [x1,y1] = points[j], [x2,y2] = points[i];
      if ((y1 > scan) !== (y2 > scan)) cuts.push(x1 + (scan-y1) * (x2-x1)/(y2-y1));
    }
    cuts.sort((a,b) => a-b);
    for (let i = 0; i < cuts.length; i += 2) {
      const left = Math.ceil(cuts[i]-0.5);
      c.fillRect(left, y, Math.ceil(cuts[i+1]-0.5)-left, 1);
    }
  }
}

function line(c, color, x, y, tx, ty, wide = 1) {
  const dx = Math.abs(tx-x), sx = x < tx ? 1 : -1;
  const dy = -Math.abs(ty-y), sy = y < ty ? 1 : -1;
  let err = dx + dy;
  c.fillStyle = color;
  while (true) {
    c.fillRect(x, y, wide, wide);
    if (x === tx && y === ty) break;
    const d = 2*err;
    if (d >= dy) { err += dy; x += sx; }
    if (d <= dx) { err += dx; y += sy; }
  }
}

function shadow(c, rx, ry, x = 1, y = 0) {
  c.fillStyle = 'rgba(13,27,20,.33)';
  for (let n = -ry; n <= ry; n++) {
    const w = Math.round(rx * Math.sqrt(1 - (n/(ry+0.3))**2));
    c.fillRect(x-w, y+n, w*2, 1);
  }
}

const cloth = {
  o: '#2a3029', s: '#674830', b: '#93613b', j: '#bb823e', y: '#dea34c',
  g: '#f2c05f', h: '#ffdc82', f: '#c79068', F: '#e8b787', k: '#664838',
  t: '#56604d', d: '#3e473e', p: '#303e39', l: '#6c7660', R:'#966444',
};

function pixels(c, rows, colors, ox, oy) {
  rows.forEach((row, iy) => {
    for (let ix = 0; ix < row.length; ix++) {
      const col = colors[row[ix]];
      if (col) rect(c, col, ox+ix, oy+iy);
    }
  });
}

const front = [
  '.....oooo.....',
  '...ooggjjoo...',
  '..oghhggyjjo..',
  '..oggyyyybjo..',
  '.osbbkkkssoo..',
  '.ojkFFFFfkso..',
  '..skkFfkFkso..',
  '..obffFffso...',
  '...oskkksoo...',
  '..oyggsyjsto..',
  '.oyygjyggbto..',
  '.ogjgbsyjjto..',
  '.oyjgjbyjbjo..',
  '.obgjybybsjo..',
  '.ofkgjbsbfko..',
  '..oojsbbyoo...',
  '...ossssoo....',
];
const back = [
  '.....oooo.....',
  '...ooggyjoo...',
  '..oghgggyyjo..',
  '..oggyyyyjjo..',
  '..oggyyyjbjo..',
  '..ojyyjjjbjo..',
  '..objjjbbs...',
  '...obbjbsoo...',
  '..ojysssbyo...',
  '.oyjttttltyo..',
  '.ogjltlltdjo..',
  '.oyjtdtdtdjo..',
  '.ojjtttttdbo..',
  '.objdllltdso..',
  '.okbdtttdbfo..',
  '..oosssbsoo...',
  '...ossssoo....',
];
const side = [
  '....ooooo.....',
  '...oggggyoo...',
  '..oghggyyyjo..',
  '..oggyyyyjbo..',
  '..ojyjjkssooo.',
  '..obbjjkFFfo..',
  '..osbbskFkoo..',
  '...osbbkFfk...',
  '..ootsbssk....',
  '.olttbygyjo...',
  '.otddbyygjjo..',
  '.ottddyggbjo..',
  '.oddtyjjbboo..',
  '..osdbjjsfko..',
  '...obbbjsooo..',
  '...osbbbso....',
  '....osssso....',
];

function facingOf(p) {
  const f = p.facing || p.direction || 'south';
  if (typeof f === 'object') {
    if (Math.abs(f.x) > Math.abs(f.y)) return f.x < 0 ? 'west' : 'east';
    return f.y < 0 ? 'north' : 'south';
  }
  return ({up:'north',down:'south',left:'west',right:'east'})[f] || f;
}

export function drawSurvivor(c, p, t = 0) {
  const dir = facingOf(p), mirror = dir === 'west';
  const walk = p.moving ? Math.sin(t*13) : 0;
  const bob = Math.abs(walk) > 0.7 ? -1 : 0;
  const swing = Number(p.swing) || 0;
  c.save();
  c.translate(Math.round(p.x), Math.round(p.y));
  shadow(c, 8, 2);
  if (mirror) c.scale(-1, 1);
  for (const [x, lift] of [[-4, walk > 0.3], [1, walk < -0.3]]) {
    const y = lift ? -2 : 0;
    rect(c, ink, x, -8+bob, 4, 8+y-bob);
    rect(c, '#44554d', x+1, -7+bob, 2, 4);
    rect(c, '#657063', x+1, -6+bob, 1, 2);
    rect(c, '#594438', x, -3+y, 4, 2);
    rect(c, '#8c6847', x+1, -3+y, 2);
    rect(c, '#29312c', x, -1+y, 5);
  }
  pixels(c, dir === 'north' ? back : dir === 'south' ? front : side, cloth, -7, -23+bob);
  const eq = p.equipped?.id || p.equipped || 'hatchet';
  if (dir !== 'north' || swing > 0) {
    const handX = 5, handY = -9+bob;
    const headX = swing > 0 ? handX + Math.round(Math.sin(swing*Math.PI)*5)+3 : 8;
    const headY = swing > 0 ? handY - 8 + Math.round(Math.sin(swing*Math.PI)*8) : -16+bob;
    if (['hatchet','pickaxe','torch'].includes(eq)) {
      line(c, ink, handX-1, handY+2, headX, headY, 2);
      line(c, woodLight, handX, handY+1, headX, headY);
      if (eq === 'hatchet') {
        poly(c, ink, [[headX-3,headY-2],[headX+1,headY-3],[headX+5,headY-1],[headX+4,headY+2],[headX,headY+2],[headX-2,headY]]);
        rect(c, steel, headX-2, headY-1, 5, 2);
        rect(c, steelLight, headX+2, headY, 2, 2);
      } else if (eq === 'pickaxe') {
        line(c, ink, headX-3,headY-1,headX+3,headY-1,2);
        line(c, steel, headX-4,headY,headX+2,headY-1);
        rect(c, steelLight, headX+3,headY);
        rect(c, steel, headX+4,headY+1);
      } else {
        rect(c, '#c6662b', headX-1, headY-3, 4,4);
        rect(c, '#ffac39', headX, headY-5, 2,5);
        rect(c, '#fff19b', headX+1, headY-2, 1,2);
      }
      rect(c, cloth.f, handX-1, handY, 2,2);
    }
  }
  c.restore();
}

function tent(c, shelter) {
  const shade = shelter ? '#575b40' : '#873d2c';
  const panel = shelter ? '#747753' : '#bb603a';
  const mid = shelter ? '#858a62' : '#d37c47';
  const sun = shelter ? '#adb27c' : '#eca568';
  const deep = shelter ? '#454d38' : '#6e392b';
  shadow(c,26,5,2,-1);
  // A-frame ridge and the sloping side of the canvas.
  poly(c, '#33352b', [[-24,-3],[-9,-29],[7,-35],[11,-34],[26,-10],[26,-6],[8,1],[-24,0]]);
  poly(c, shade, [[-8,-28],[8,-34],[25,-8],[8,-1]]);
  poly(c, panel, [[-7,-28],[8,-33],[23,-10],[8,-4]]);
  poly(c, mid, [[-6,-28],[8,-33],[11,-28],[3,-24],[4,-20]]);
  poly(c, shade, [[0,-18],[9,-24],[17,-15],[10,-18],[6,-14],[8,-6]]);
  poly(c, mid, [[12,-26],[21,-12],[15,-16]]);
  poly(c, mid, [[4,-17],[8,-10],[8,-5]]);
  line(c, deep, 2,-30,16,-10);
  line(c, mid, 3,-30,7,-24);
  line(c, sun, -8,-29,7,-34);
  line(c, deep, 9,-2,24,-8);
  line(c, mid, 10,-4,24,-9);
  // Near gable, open flaps, canvas tiebacks, and visible bedroll.
  poly(c, mid, [[-24,-2],[-9,-28],[8,-1],[3,1]]);
  poly(c, deep, [[-19,-2],[-8,-24],[5,-1]]);
  poly(c, '#252d26', [[-17,-2],[-8,-23],[3,-1]]);
  poly(c, '#393c2e', [[-15,-2],[-8,-17],[-6,-5],[0,-2]]);
  poly(c, '#555448', [[-15,-2],[-9,-5],[-2,-4],[0,-2],[-7,-1]]);
  rect(c, '#7a7760', -10,-4,5);
  poly(c, panel, [[-24,-2],[-9,-28],[-12,-17],[-18,-9],[-19,-2]]);
  poly(c, sun, [[-23,-4],[-10,-26],[-13,-16],[-18,-10]]);
  poly(c, shade, [[-22,-2],[-17,-11],[-18,-6],[-20,-2]]);
  poly(c, sun, [[-9,-28],[-6,-24],[8,-2],[5,-2],[-3,-16],[-4,-13]]);
  poly(c, shade, [[-4,-16],[5,-4],[4,-1],[1,-1],[-3,-11]]);
  rect(c,'#e3c687',-18,-11,3);
  rect(c,'#dfb777',1,-9,3);
  line(c,'#aea37a',-22,-7,-29,0);
  line(c,'#b5a77d',23,-12,30,-6);
  line(c,'#8c8265',6,-6,14,3);
  rect(c,woodDark,-30,-1,2,4);
  rect(c,woodLight,-30,-1,2);
  rect(c,woodDark,29,-7,2,4);
  rect(c,woodDark,13,2,2,3);
  rect(c,woodLight,13,2,2);
}

function stone(c,x,y,w,light) {
  poly(c,'#313931',[[x,y+1],[x+1,y-1],[x+w-1,y-2],[x+w+1,y],[x+w,y+2],[x+1,y+2]]);
  rect(c,light ? '#9c9c80' : '#717762',x+1,y-1,w-2,2);
  rect(c,light ? '#b8b39a' : '#858975',x+1,y-1,2);
}

function fire(c,t,lit) {
  shadow(c,12,4,1,0);
  if (lit) {
    for (const [radius,a] of [[19,.033],[14,.055],[9,.09]]) {
      c.fillStyle = 'rgba(255,176,61,'+a+')';
      for (let y=-5;y<=5;y++) {
        const w = Math.round(radius*Math.sqrt(1-(y/5.4)**2));
        c.fillRect(-w,y-1,w*2,1);
      }
    }
  }
  stone(c,-7,-3,4,false); stone(c,-1,-4,4,false); stone(c,5,-3,4,true);
  line(c,'#43392c',-5,-3,5,1,3); line(c,'#70533a',-7,1,5,-3,3);
  line(c,'#bf8751',-6,1,3,-2);
  if (lit) {
    const f = Math.floor(t*6)%4;
    const top = [-10,-13,-11,-14][f];
    poly(c,'#a44829',[[-6,0],[-8,-4],[-6,-8],[-4,-6],[-1,-13],[1,-9],[3,-14],[3,-6],[6,-8],[6,-3],[4,1]]);
    poly(c,'#ec7130',[[-5,0],[-6,-4],[-4,-8],[-3,-6],[0,top],[1,-7],[3,-9],[4,-6],[3,0]]);
    poly(c,'#ffad3e',[[-4,0],[-4,-6],[-2,-5],[0,top+4],[1,-5],[3,-6],[3,-1],[1,1]]);
    poly(c,'#ffe48a',[[-2,0],[-2,-3],[0,-6],[0,-3],[2,-3],[1,0]]);
    for (let n=0;n<3;n++) {
      const p=(t*(0.53+n*.06)+n*.32)%1;
      const x=Math.round(-3+n*2-Math.sin(p*4+n)*2);
      rect(c,p>0.7?'#b89561':'#edac57',x,-8-Math.floor(p*12));
    }
  }
  stone(c,-9,-1,4,false); stone(c,6,0,4,true); stone(c,-6,2,4,true); stone(c,0,3,4,true);
}

function crate(c) {
  shadow(c,10,3,1,-1);
  poly(c,ink,[[-9,-10],[-3,-14],[10,-12],[10,-2],[4,1],[-9,-1]]);
  poly(c,wood,[[-8,-9],[3,-7],[3,0],[-8,-2]]);
  poly(c,'#79563a',[[4,-7],[9,-10],[9,-3],[4,-1]]);
  poly(c,'#b68c59',[[-8,-10],[-3,-13],[9,-11],[3,-8]]);
  line(c,'#6f573c',-4,-12,5,-10);
  line(c,'#c89a66',-7,-8,2,-7);
  line(c,'#5e4634',-8,-5,1,-4);
  line(c,'#d5ac6b',-7,-3,1,-7,2);
  rect(c,'#535849',-7,-8); rect(c,'#535849',1,-7); rect(c,'#535849',7,-5);
}

function station(c) {
  shadow(c,13,3);
  rect(c,woodDark,-10,-7,3,8); rect(c,woodDark,8,-8,3,8);
  rect(c,wood,-9,-5,1,5); rect(c,wood,9,-6,1,5);
  poly(c,ink,[[-13,-11],[-6,-15],[13,-12],[13,-8],[6,-5],[-13,-8]]);
  poly(c,woodLight,[[-12,-11],[-6,-14],[12,-12],[5,-8]]);
  line(c,wood, -11,-9,5,-7,2);
  line(c,steelDark,-5,-13,-1,-15,2); rect(c,steel,-5,-13,3);
}

function wreck(c) {
  const outline = '#38413c', underside = '#697269', seam = '#90978a';
  const aluminum = '#b7b9a6', sun = '#dad7bb', glint = '#e9e2c7';
  const rust = '#9b5843', orange = '#c87c58', moss = '#788450';
  // Shadows sit beneath the near wing and the bowed belly of the aircraft.
  poly(c,'rgba(22,32,23,.35)',[[-40,-28],[-25,-32],[14,-22],[31,-17],[39,-11],[32,-6],[13,-9],[-5,-14],[-17,1],[-30,0],[-15,-16],[-29,-22]]);
  // Port wing. A bite out of its outer edge leaves three exposed spars.
  poly(c,outline,[[0,-24],[16,-46],[19,-48],[22,-46],[24,-47],[26,-44],[31,-42],[27,-36],[14,-20]]);
  poly(c,underside,[[2,-24],[17,-45],[20,-46],[29,-42],[25,-36],[13,-21]]);
  poly(c,aluminum,[[3,-26],[17,-45],[21,-45],[28,-42],[13,-24]]);
  poly(c,sun,[[3,-26],[17,-45],[21,-45],[18,-42],[8,-28]]);
  poly(c,orange,[[13,-38],[16,-42],[25,-39],[22,-36]]);
  line(c,seam,12,-34,19,-31);
  line(c,seam,24,-40,16,-29);
  rect(c,glint,18,-44,3); rect(c,aluminum,20,-40,2);
  rect(c,outline,27,-43,2); rect(c,underside,29,-44,2);
  // Tailplane and tall, swept vertical fin.
  poly(c,outline,[[-39,-34],[-35,-36],[-29,-34],[-23,-40],[-17,-38],[-22,-29],[-30,-23],[-41,-23],[-43,-25],[-35,-29]]);
  poly(c,aluminum,[[-39,-33],[-34,-35],[-29,-32],[-23,-38],[-19,-37],[-23,-30],[-31,-25],[-40,-24],[-41,-25],[-33,-29]]);
  poly(c,underside,[[-40,-25],[-30,-26],[-22,-31],[-25,-27],[-31,-24],[-40,-24]]);
  // Wheel legs and the one visible, slightly flattened tyre.
  line(c,outline,10,-17,16,-9,2);
  line(c,aluminum,11,-16,16,-10);
  poly(c,outline,[[14,-10],[17,-11],[20,-9],[20,-6],[18,-4],[14,-4],[12,-6],[12,-8]]);
  rect(c,'#565e55',14,-9,4,4); rect(c,'#989989',15,-8,2,2);
  // The nose has sunk lower than the tail. Its lower edge is in green shade.
  poly(c,outline,[[-36,-34],[-32,-35],[-25,-33],[-6,-31],[4,-31],[14,-28],[22,-22],[33,-19],[37,-15],[38,-11],[34,-8],[27,-8],[18,-11],[5,-14],[-10,-20],[-23,-26],[-35,-29]]);
  poly(c,underside,[[-35,-33],[-31,-34],[-8,-30],[3,-30],[14,-27],[21,-21],[32,-18],[36,-15],[36,-11],[32,-9],[25,-10],[14,-13],[1,-17],[-12,-22],[-24,-27],[-34,-30]]);
  poly(c,aluminum,[[-35,-33],[-32,-34],[-7,-30],[4,-30],[13,-27],[20,-22],[32,-18],[35,-15],[33,-12],[25,-12],[8,-16],[-7,-21],[-20,-26],[-33,-31]]);
  poly(c,sun,[[-34,-33],[-32,-34],[-6,-30],[5,-29],[12,-27],[18,-23],[9,-24],[-6,-26],[-21,-29]]);
  poly(c,rust,[[-33,-31],[-19,-27],[-4,-24],[9,-21],[19,-18],[31,-16],[34,-14],[27,-14],[16,-16],[2,-20],[-13,-24],[-25,-28]]);
  line(c,orange,-28,-30,-18,-27);
  line(c,orange,-15,-26,-1,-23);
  line(c,orange,18,-18,29,-16);
  rect(c,aluminum,-17,-26,2); rect(c,aluminum,1,-22,2); rect(c,aluminum,25,-16,2);
  poly(c,outline,[[-34,-32],[-39,-42],[-38,-45],[-31,-44],[-24,-34],[-19,-31],[-24,-30]]);
  poly(c,aluminum,[[-33,-33],[-38,-42],[-37,-44],[-32,-43],[-25,-34],[-21,-32],[-25,-31]]);
  poly(c,orange,[[-37,-43],[-32,-42],[-29,-39],[-35,-39]]);
  line(c,sun,-35,-38,-32,-34); rect(c,glint,-38,-43,2);
  // Ribbed cowling, weathered roof, and fractured teal cabin windows.
  poly(c,sun,[[19,-21],[23,-21],[32,-18],[34,-15],[28,-16],[22,-17]]);
  line(c,seam,25,-19,23,-13);
  rect(c,seam,27,-13,2); rect(c,seam,30,-12,2);
  poly(c,outline,[[1,-28],[6,-28],[13,-26],[20,-21],[18,-18],[10,-20],[3,-22],[-1,-24]]);
  poly(c,'#476769',[[1,-27],[6,-27],[10,-26],[8,-22],[3,-23],[0,-25]]);
  poly(c,'#729698',[[1,-27],[6,-27],[4,-24],[1,-25]]);
  poly(c,'#5c8183',[[11,-25],[13,-25],[18,-21],[17,-19],[10,-21],[9,-22]]);
  line(c,'#9cb6ad',11,-25,16,-22);
  rect(c,'#c4cfba',13,-23); rect(c,'#9aada5',12,-22); rect(c,'#9aada5',13,-21);
  line(c,seam,8,-19,6,-16); rect(c,underside,5,-19,2);
  // Near wing, its leading edge running out from the high-mounted wing root.
  poly(c,outline,[[-4,-28],[6,-25],[3,-20],[-15,-1],[-19,1],[-28,-2],[-28,-4],[-17,-17]]);
  poly(c,underside,[[-4,-27],[5,-25],[2,-20],[-16,-2],[-20,0],[-27,-3],[-15,-18]]);
  poly(c,aluminum,[[-4,-27],[4,-25],[1,-21],[-16,-3],[-19,-2],[-26,-4],[-15,-18]]);
  poly(c,sun,[[-4,-27],[0,-26],[-5,-20],[-17,-8],[-25,-4],[-16,-16]]);
  line(c,glint,-5,-26,-22,-7);
  poly(c,orange,[[-21,-10],[-18,-13],[-11,-9],[-14,-6]]);
  rect(c,sun,-17,-11,2); rect(c,aluminum,-15,-9);
  line(c,seam,0,-24,-17,-6);
  line(c,seam,-13,-17,-7,-14);
  line(c,seam,-23,-6,-17,-4);
  for (const [x,y] of [[-2,-25],[-6,-21],[-10,-17],[-16,-11],[-20,-7],[-29,-32],[21,-17],[28,-17]]) rect(c,'#929989',x,y);
  // Bent propeller and damp grass up against the engine.
  line(c,outline,33,-22,40,-5,2);
  line(c,'#929582',34,-21,36,-16);
  line(c,'#788476',39,-9,41,-6);
  rect(c,orange,33,-23,2,3); rect(c,underside,36,-15,3,4); rect(c,sun,36,-15,2,2);
  for (const [x,y,w] of [[-34,-31,3],[-24,-28,2],[-19,-4,3],[27,-10,4],[32,-11,3],[37,-8,3]]) {
    rect(c,moss,x,y,w); rect(c,'#919660',x+1,y-1);
  }
  line(c,'#68794b',34,-8,31,-12); line(c,'#85905b',35,-8,37,-13);
  line(c,'#576c44',37,-7,40,-11); rect(c,'#a2a46c',39,-11,2);
}

export function drawCamp(c,e,t=0) {
  c.save();
  c.translate(Math.round(e.x),Math.round(e.y));
  switch (e.type || e.kind) {
    case 'tent': tent(c,false); break;
    case 'shelter': tent(c,true); break;
    case 'campfire': case 'fire': fire(c,t,e.lit !== false); break;
    case 'crate': crate(c); break;
    case 'wreck': wreck(c); break;
    case 'station': case 'workbench': station(c); break;
  }
  c.restore();
}

function handle(c, topX, topY, bottomX, bottomY) {
  poly(c, '#362d27', [[topX-1,topY-2],[topX+3,topY],[bottomX+4,bottomY],[bottomX+1,bottomY+2],[bottomX-2,bottomY]]);
  line(c, '#855338', bottomX, bottomY-1, topX, topY, 3);
  line(c, '#b8804e', bottomX, bottomY-1, topX, topY, 2);
  line(c, '#d1a46a', bottomX+1, bottomY-4, topX-1, topY+4);
  line(c, '#735039', bottomX-1, bottomY-1, bottomX+1, bottomY, 2);
}

function axeIcon(c) {
  handle(c,20,7,6,27);
  poly(c, ink, [[13,6],[16,3],[20,5],[22,3],[25,4],[26,7],[29,9],[28,14],[25,17],[20,14],[17,11],[14,10]]);
  poly(c, steelDark, [[14,7],[17,4],[21,6],[23,4],[25,7],[28,9],[27,14],[25,16],[19,12],[17,10],[15,10]]);
  poly(c, steel, [[15,7],[17,5],[22,7],[24,6],[27,9],[26,12],[22,11],[19,9]]);
  poly(c, '#c1cfbd', [[24,8],[28,9],[27,13],[25,16],[22,14],[24,12]]);
  rect(c, '#e4e9ce', 26, 9, 2, 3);
  rect(c, steelLight, 25, 13, 2);
  line(c, '#51422f', 17, 9, 20, 11, 2);
  line(c, '#d0b780', 16, 10, 19, 12);
  line(c, '#9a865a', 15, 12, 18, 14);
  rect(c, woodLight, 20, 5);
}

function pickIcon(c) {
  handle(c,19,8,6,27);
  poly(c, ink, [[3,8],[7,4],[13,3],[19,5],[23,7],[26,11],[28,16],[29,23],[26,20],[23,15],[19,12],[17,13],[14,10],[10,8]]);
  poly(c, steelDark, [[4,7],[9,4],[13,4],[20,6],[24,9],[27,14],[28,20],[25,15],[21,12],[17,10],[11,8]]);
  poly(c, steel, [[5,7],[9,5],[14,5],[20,7],[24,9],[26,13],[23,11],[18,9],[12,7]]);
  line(c, steelLight, 8,5,13,4);
  line(c, '#c5d0b9', 23,10,26,13);
  poly(c, '#7f6a4b', [[17,6],[20,6],[21,8],[18,12],[15,10]]);
  line(c, '#bea276', 17,7,20,8);
  line(c, '#d9c291', 16,9,18,10);
}

function torchIcon(c) {
  handle(c,18,14,10,28);
  poly(c, '#49382a', [[11,14],[12,10],[17,9],[23,12],[21,18],[17,21],[12,18]]);
  poly(c, '#ae7040', [[12,14],[14,10],[22,12],[20,16],[17,19],[13,18]]);
  poly(c, '#a8452c', [[13,13],[11,10],[13,5],[15,8],[18,1],[20,6],[24,3],[23,9],[25,10],[22,15],[17,17]]);
  poly(c, '#e77c34', [[13,12],[13,7],[15,9],[18,3],[19,10],[23,6],[22,12],[20,15],[16,16]]);
  poly(c, '#ffbc56', [[15,13],[16,8],[18,6],[18,10],[21,9],[20,13],[18,15]]);
  rect(c, '#ffedaf',17,11,2,4);
  line(c, '#5b4734',12,15,19,18,2);
  line(c, '#ceb079',12,15,19,17);
  line(c, '#c19a62',13,18,17,19);
}

function berryCluster(c) {
  line(c,'#423e2d',13,19,21,4,2);
  line(c,'#6f774b',13,18,21,4);
  poly(c, '#3c513b', [[17,11],[10,10],[6,4],[12,4],[17,6]]);
  poly(c, '#759058', [[16,9],[10,8],[8,5],[12,5]]);
  rect(c, '#adc57a',10,5,3);
  poly(c, '#445b3f', [[18,10],[20,5],[28,5],[25,10],[20,12]]);
  poly(c, '#93a963', [[19,9],[22,6],[26,6],[23,9]]);
  const berry = (x,y,light) => {
    poly(c, '#452e32', [[x+2,y],[x+6,y],[x+9,y+3],[x+8,y+8],[x+5,y+10],[x+1,y+8],[x-1,y+5],[x,y+2]]);
    poly(c, light?'#bf5757':'#a94750', [[x+2,y+1],[x+6,y+1],[x+8,y+3],[x+7,y+7],[x+4,y+9],[x+1,y+7],[x,y+4]]);
    rect(c,light?'#ee9380':'#d87e70',x+1,y+2,3,2);
    rect(c,'#873e48',x+6,y+6,2,2);
    rect(c,'#634344',x+4,y+7,2);
  };
  berry(10,10,false); berry(18,12,true); berry(4,16,true); berry(12,20,false);
}

function bandageIcon(c) {
  // A strip hanging from the near edge of the rolled linen.
  poly(c,'#55584d',[[8,16],[19,15],[24,17],[23,22],[29,24],[28,27],[22,28],[16,24],[12,22],[5,22]]);
  poly(c,'#bcbea2',[[9,17],[23,17],[22,22],[28,25],[27,27],[23,27],[18,23],[12,21],[6,21]]);
  line(c,'#e3e2c2',19,23,24,25,2);
  poly(c,'#495247',[[5,10],[15,5],[22,5],[26,9],[26,17],[20,21],[11,24],[5,22],[3,18],[3,13]]);
  poly(c,'#c9ccad',[[6,10],[16,6],[22,6],[25,9],[25,15],[21,18],[13,21],[8,18]]);
  poly(c,'#e5e4c8',[[7,10],[17,6],[21,6],[24,9],[14,13],[10,13]]);
  poly(c,'#9da78f',[[14,16],[25,11],[25,16],[21,18],[13,21]]);
  line(c,'#9eaa91',18,7,21,10);
  line(c,'#b4bda3',16,8,19,11);
  poly(c,'#a9ad92',[[5,11],[10,10],[14,12],[16,16],[15,20],[12,23],[7,23],[4,20],[3,16]]);
  poly(c,'#e5e4c7',[[5,12],[10,11],[13,13],[15,17],[14,20],[11,22],[7,21],[5,19],[4,15]]);
  poly(c,'#9aa18a',[[6,14],[10,13],[13,15],[13,19],[10,21],[7,20],[6,17]]);
  rect(c,'#c9cdb1',7,15,4,4);
  rect(c,'#777f70',9,16,2,2);
  rect(c,'#f5efd2',6,12,3);
}

function logIcon(c) {
  poly(c,ink,[[3,15],[20,5],[25,5],[29,9],[29,14],[12,26],[7,27],[2,22]]);
  poly(c,'#74513a',[[4,15],[20,6],[25,6],[28,9],[28,14],[12,25],[7,26],[3,21]]);
  poly(c,'#b07c50',[[6,15],[20,7],[25,7],[26,9],[12,18]]);
  line(c,'#c49863',11,16,23,8);
  line(c,'#916242',12,20,25,12,2);
  line(c,'#563f31',14,22,26,14);
  poly(c,'#d69d60',[[4,16],[8,14],[12,16],[14,20],[12,24],[8,26],[4,23],[2,19]]);
  poly(c,'#8c6544',[[5,17],[8,16],[11,17],[12,20],[10,23],[7,23],[5,21]]);
  rect(c,'#d3a36b',6,18,4,4); rect(c,'#a1744e',7,19,2,2);
}

function rockIcon(c) {
  poly(c,ink,[[2,18],[7,11],[15,6],[22,7],[28,14],[29,21],[23,25],[10,27],[3,24]]);
  poly(c,'#69756c',[[3,18],[8,12],[15,7],[22,8],[27,14],[28,20],[22,24],[10,26],[4,23]]);
  poly(c,'#a5b2a0',[[4,18],[8,12],[15,8],[22,9],[20,14],[13,19]]);
  poly(c,'#889789',[[14,19],[21,14],[22,9],[26,15],[26,18],[19,21]]);
  poly(c,'#526158',[[4,21],[13,22],[21,19],[27,17],[27,20],[21,24],[10,25]]);
  line(c,'#bbc6b1',10,12,15,9);
  line(c,'#abb49f',5,20,9,21);
}

function fiberIcon(c) {
  const stems=[
    [5,6,21,25,'#849456'],[10,3,21,24,'#a6a25d'],[14,5,22,25,'#a2a868'],
    [19,6,22,25,'#8a9c60'],[22,9,23,25,'#778e55'],[4,13,22,24,'#7c8953'],
  ];
  for(const [x,y,tx,ty,col] of stems) {
    line(c,'#3d4d36',x,y,tx,ty,2);
    line(c,col,x,y,tx,ty);
    rect(c,col,x-1,y+1,2,4);
  }
  line(c,'#b8ae72',7,9,17,21);
  line(c,'#9c7648',17,18,22,16,3);
  line(c,'#d8b77c',17,19,23,17);
  line(c,'#644e35',19,21,23,19);
  line(c,'#bfac73',20,24,22,28);
  line(c,'#8e8958',23,23,25,27);
}

function waterIcon(c) {
  poly(c,'#283b37',[[16,3],[23,12],[26,18],[25,23],[22,27],[17,29],[11,28],[7,24],[6,20],[7,16]]);
  poly(c,'#4e918f',[[16,5],[22,13],[25,18],[24,23],[21,26],[16,28],[11,26],[8,23],[7,19],[9,15]]);
  poly(c,'#81beb1',[[16,7],[19,12],[13,18],[11,23],[9,21],[9,17]]);
  rect(c,'#cce3c5',10,18,2,4);
}

function waterskinIcon(c) {
  line(c,'#ab8351',18,9,24,18);
  line(c,'#ccc09a',23,14,25,18);
  poly(c, '#41382e', [[12,9],[17,7],[21,8],[21,13],[25,17],[26,22],[23,26],[18,28],[11,28],[6,25],[5,21],[8,15],[12,13]]);
  poly(c, '#956547', [[13,10],[18,8],[20,9],[19,13],[24,18],[25,22],[22,25],[17,27],[11,27],[7,24],[6,21],[9,16],[13,14]]);
  poly(c, '#b9875b', [[13,14],[17,13],[20,16],[19,19],[15,22],[10,24],[8,22],[9,18]]);
  line(c,'#d3a77b',10,19,12,16);
  line(c,'#76513d',10,25,17,26); line(c,'#c2966c',19,24,22,22);
  poly(c, '#53685b', [[11,8],[17,5],[20,7],[19,10],[14,12],[12,11]]);
  poly(c,'#aaa985',[[12,8],[17,6],[19,7],[14,10]]);
  poly(c, '#785138', [[13,5],[17,3],[19,5],[19,7],[15,9],[13,7]]);
  line(c,'#cca16a',14,5,17,4);
}

const iconRenderers = {
  hatchet: axeIcon, axe: axeIcon, pickaxe: pickIcon, torch: torchIcon,
  berries: berryCluster, berry: berryCluster, bandage:bandageIcon,
  wood:logIcon, log:logIcon, stone:rockIcon, rock:rockIcon,
  fiber:fiberIcon, fibre:fiberIcon, water:waterIcon, waterskin:waterskinIcon,
  campfire(c) { c.translate(16,21); fire(c,0,true); },
  shelter(c) { c.translate(16,24); c.scale(0.49,0.49); tent(c,true); },
  tent(c) { c.translate(16,24); c.scale(0.49,0.49); tent(c,false); },
  crate(c) { c.translate(15,23); crate(c); }
};
const iconCache = new Map();

export function drawItem(c, item, x, y, size = 32) {
  const id = typeof item === 'string' ? item : item?.id;
  const render = iconRenderers[id];
  if (typeof render !== 'function') return;
  if (!iconCache.has(id)) {
    const tile = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(32,32) : document.createElement('canvas');
    tile.width = tile.height = 32;
    render(tile.getContext('2d'));
    iconCache.set(id,tile);
  }
  c.save();
  c.imageSmoothingEnabled = false;
  c.drawImage(iconCache.get(id),Math.round(x),Math.round(y),size,size);
  c.restore();
}
