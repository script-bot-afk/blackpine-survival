export const WORLD_LIMIT = 780;
export const riverX = y => 186 - 0.35 * y + 32 * Math.sin(y / 85 + .4) + 12 * Math.sin(y / 38 + .25);
export const riverWidth = y => 36 + 6 * Math.sin(y / 72) + 3 * Math.cos(y / 28);
export const isWater = (x, y) => Math.abs(x - riverX(y)) < riverWidth(y) / 2;

export const ITEMS = {
  hatchet: {name: 'Stone hatchet', description: 'Gather wood from trees and fallen logs.'},
  pickaxe: {name: 'Stone pickaxe', description: 'Break stone from boulders.'},
  torch: {name: 'Torch', description: 'Equip to light the forest after dusk.'},
  berries: {name: 'Wild berries', description: 'Eat a handful to restore 19 hunger and 4 water.'},
  bandage: {name: 'Bandage', description: 'Restore 28 health.'},
  wood: {name: 'Wood', description: 'Salvaged from pines and fallen logs.'},
  stone: {name: 'Stone', description: 'A sturdy material for camp construction.'},
  fiber: {name: 'Plant fiber', description: 'Gather from bushes, saplings and river reeds.'},
  campfire: {name: 'Campfire', description: 'A safe place to warm up and recover health.'},
  shelter: {name: 'Lean-to shelter', description: 'Rest through the night at your own woodland camp.'},
  waterskin: {name: 'Waterskin', description: 'Refill at the stream. Carries three drinks.'},
};
export const RECIPES = [
  {id:'campfire', name:'Campfire', description:'Build a fire to recover health and mark your camp.', cost:{wood:8,stone:4}},
  {id:'shelter', name:'Lean-to shelter', description:'Build a shelter where you can rest until morning.', cost:{wood:14,fiber:6}},
  {id:'bandage', name:'Bandage', description:'Weave plant fibers into a dressing that restores 28 health.', cost:{fiber:3}},
  {id:'waterskin', name:'Waterskin', description:'Carry three drinks. Fill it at the stream.', cost:{fiber:5,wood:2}},
];

const SAVE_KEY = 'blackpine.survival.1';
const START_MINUTES = 8 * 60 + 24;
const REACH = 32;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const regionKey = (x, y) => Math.floor(x / 48) + ',' + Math.floor(y / 48);
const HOTBAR = ['hatchet','pickaxe','torch','berries','bandage',null];
const INITIAL_STOCK = {wood:0,stone:0,fiber:0,hatchet:1,pickaxe:1,torch:1,berries:3,bandage:1,waterskin:0};
const HARVEST = {
  pine: {item:'wood', amount:4, tool:'hatchet', hits:3, label:'Chop pine'},
  log: {item:'wood', amount:4, tool:'hatchet', hits:2, label:'Gather wood'},
  rock: {item:'stone', amount:3, tool:'pickaxe', hits:3, label:'Mine stone'},
  bush: {item:'fiber', amount:2, hits:1, label:'Gather fiber'},
  sapling: {item:'fiber', amount:2, hits:1, label:'Gather fiber'},
  reed: {item:'fiber', amount:3, hits:1, label:'Gather reeds'},
  berry: {item:'berries', amount:3, hits:1, label:'Pick berries'},
};

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function generateWorld() {
  const random = seededRandom(0x67c0ffee), entities = [], regions = new Map();
  function near(x,y,r) {
    for(let ix=Math.floor((x-r)/48);ix<=Math.floor((x+r)/48);ix++) {
      for(let iy=Math.floor((y-r)/48);iy<=Math.floor((y+r)/48);iy++) {
        if(regions.get(ix+','+iy)?.some(e=>Math.hypot(e.x-x,e.y-y)<r)) return true;
      }
    }
    return false;
  }
  function add(type,x,y,size=1,id='w'+entities.length) {
    const entity={id,type,x:Math.round(x),y:Math.round(y),size,seed:Math.floor(random()*65536)};
    entities.push(entity);
    const key=regionKey(x,y);
    if(!regions.has(key)) regions.set(key,[]);
    regions.get(key).push(entity);
  }

  add('tent',-65,-14,1,'trail-tent');
  add('campfire',-30,-6,1,'trail-fire');
  add('crate',-86,-3,.95,'trail-crate');
  add('log',27,8,.93,'trail-log');
  add('rock',64,-19,.92,'trail-rock');
  add('berry',-2,-46,.9,'trail-berries');
  add('bush',41,45,.85,'trail-fiber');
  add('stump',-105,37,.9);
  add('rock',-142,42,.78);
  add('log',79,-91,.85);
  add('berry',-111,-57,1);
  add('pine',-125,-19,1.16);
  add('pine',107,40,1.05);
  add('pine',-96,110,1.12);
  add('pine',107,-64,.96);
  add('pine',-25,-79,1.13);
  add('sapling',-65,54,.80);
  add('wreck',33,-76,1,'trail-wreck');

  // Jittered, clustered trees leave glades and trails between denser stands.
  for(let row=-25;row<=25;row++) for(let col=-25;col<=25;col++) {
    const x=col*32+(random()-.5)*24, y=row*32+(random()-.5)*25;
    if(Math.abs(x)>WORLD_LIMIT+18||Math.abs(y)>WORLD_LIMIT+18) continue;
    const bank=Math.abs(x-riverX(y))-riverWidth(y)/2;
    if(bank < -1 || Math.hypot(x,y)<35) continue;
    const clearing=((x+12)/139)**2 + ((y+6)/86)**2;
    const pattern=(Math.sin(x/90+y/82)+Math.cos(y/78-x/169)+2)/4;
    const trail=Math.abs(y-25-Math.sin(x/84)*36)<12;
    const odds=clearing<1.1 ? 0 : (trail?.15:.39+pattern*.47);
    const crashClearing=((x-33)/75)**2 + ((y+57)/68)**2 < 1;
    if(bank>11 && random()<odds && !crashClearing && !near(x,y,21)) {
      add('pine',x,y,.78+random()*.55);
    } else if(random() < (clearing < 1.1 ? .10 : .29) && !near(x,y,20)) {
      const pick=random(), type=bank<12?'reed':pick<.20?'rock':pick<.38?'bush':pick<.51?'stump':pick<.67?'sapling':pick<.81?'berry':'log';
      add(type,x,y,.73+random()*.45);
    }
  }
  for(let y=-WORLD_LIMIT;y<WORLD_LIMIT;y+=12+random()*21) {
    const side=random()<.5?-1:1;
    const x=riverX(y)+side*(riverWidth(y)/2+random()*6);
    if(Math.abs(x)<WORLD_LIMIT && !near(x,y,10)) add('reed',x,y,.75+random()*.3);
  }
  return entities;
}

const obstacleRadius = e => {
  if(e.depleted) return 0;
  const radii={pine:4.2,rock:6.2,tent:9,shelter:9,crate:6,wreck:9};
  return (radii[e.type]||0)*e.size;
};

function newState() {
  return {
    player:{x:0,y:0,facing:'south',moving:false,walkTime:0,actionTime:0,swing:0,equipped:'hatchet'},
    entities:generateWorld(), inventory:{...INITIAL_STOCK}, stats:{health:100,hunger:84,thirst:72},
    selected:0, hotbar:[...HOTBAR], minutes:START_MINUTES, paused:false, dead:false,
    progress:{wood:0,stone:0,fiber:0,berries:0,rested:0,campfire:0,shelter:0}, water:0,
  };
}

function readSave(storage) {
  try {
    const raw = storage?.getItem(SAVE_KEY);
    if(!raw) return null;
    const s=JSON.parse(raw);
    if(s.version!==1||!Number.isFinite(s.player?.x)||!Number.isFinite(s.player?.y)||!Number.isFinite(s.minutes)) return null;
    return s;
  } catch { return null; }
}

/** Call tick with elapsed seconds and a movement vector in screen coordinates. */
export function createGame({onEvent=()=>{}, storage}={}) {
  if(storage===undefined) { try {storage=globalThis.localStorage;} catch {storage=null;} }
  const state=newState();
  let index, byId, route=[], pendingId=null, elapsed=0, lastSave=0, actionReadyAt=0;
  let modifications=new Map(), constructions=[];
  const emit=(type,message,more={})=>onEvent({type,message,...more});
  function updateIndex() {
    index=new Map(); byId=new Map();
    for(const e of state.entities) {
      byId.set(e.id,e);
      const key=regionKey(e.x,e.y);
      if(!index.has(key)) index.set(key,[]);
      index.get(key).push(e);
    }
  }
  function nearby(x,y,r) {
    const result=[];
    for(let i=Math.floor((x-r)/48);i<=Math.floor((x+r)/48);i++)
      for(let j=Math.floor((y-r)/48);j<=Math.floor((y+r)/48);j++)
        for(const e of index.get(i+','+j)||[])
          if(!e.hidden && Math.hypot(e.x-x,e.y-y)<=r) result.push(e);
    return result;
  }
  function restore(data) {
    if(!data) return;
    const numeric=(value,fallback,min,max)=>Number.isFinite(value)?clamp(value,min,max):fallback;
    for(const [key,value] of Object.entries(state.inventory)) state.inventory[key]=numeric(data.inventory?.[key],value,0,999999);
    for(const [key,value] of Object.entries(state.progress)) state.progress[key]=numeric(data.progress?.[key],value,0,999999);
    for(const [key,value] of Object.entries(state.stats)) state.stats[key]=numeric(data.stats?.[key],value,0,100);
    state.player.x=numeric(data.player.x,0,-WORLD_LIMIT,WORLD_LIMIT);
    state.player.y=numeric(data.player.y,0,-WORLD_LIMIT,WORLD_LIMIT);
    if(['north','south','east','west'].includes(data.player.facing)) state.player.facing=data.player.facing;
    state.minutes=Math.max(0,data.minutes);
    state.water=numeric(data.water,0,0,3);
    state.dead=state.stats.health<=0;
    if(state.inventory.waterskin) state.hotbar[5]='waterskin';
    state.selected=Math.floor(numeric(data.selected,0,0,5));
    state.player.equipped=state.hotbar[state.selected];
    if(Array.isArray(data.changes)) for(const record of data.changes) {
      if(!Array.isArray(record)) continue;
      const [id,patch]=record, e=byId.get(id);
      if(e && patch && typeof patch==='object') {
        const change={};
        if(Number.isFinite(patch.hits)) change.hits=patch.hits;
        if(Number.isFinite(patch.regrowAt)) change.regrowAt=patch.regrowAt;
        if(patch.depleted) change.depleted=true;
        if(patch.hidden) change.hidden=true;
        if(patch.type==='stump') change.type='stump';
        if(patch.looted) change.looted=true;
        if(typeof patch.originalType==='string' && HARVEST[patch.originalType]) change.originalType=patch.originalType;
        Object.assign(e,change); modifications.set(id,change);
      }
    }
    if(Array.isArray(data.buildings)) for(const e of data.buildings) {
      if(e && ['campfire','shelter'].includes(e.type) && Number.isFinite(e.x) && Number.isFinite(e.y) && typeof e.id==='string' && !byId.has(e.id)) {
        const building={id:e.id,type:e.type,x:e.x,y:e.y,size:1,seed:constructions.length+42,owner:'player'};
        constructions.push(building); state.entities.push(building);
      }
    }
    updateIndex();
  }
  function save(announce=false) {
    try {
      if(!storage) throw new Error('Storage unavailable');
      storage.setItem(SAVE_KEY,JSON.stringify({
        version:1, player:{x:state.player.x,y:state.player.y,facing:state.player.facing}, minutes:state.minutes,
        inventory:state.inventory,stats:state.stats,selected:state.selected,water:state.water,progress:state.progress,
        changes:[...modifications],buildings:constructions,
      }));
      lastSave=elapsed;
      if(announce) emit('save','Expedition saved.');
      return true;
    } catch {
      if(announce) emit('notice','This browser could not save your expedition.');
      return false;
    }
  }
  function change(e,patch) {
    Object.assign(e,patch);
    modifications.set(e.id,{...modifications.get(e.id),...patch});
  }
  function regrow() {
    for(const [id,patch] of modifications) {
      if(!patch.regrowAt || state.minutes<patch.regrowAt) continue;
      const e=byId.get(id);
      e.type=e.originalType; delete e.hits; delete e.depleted; delete e.hidden; delete e.regrowAt; delete e.originalType;
      modifications.delete(id);
    }
  }
  function direction(dx,dy) {
    if(Math.abs(dx)+Math.abs(dy)<.01) return;
    state.player.facing=Math.abs(dx)>Math.abs(dy)?(dx>0?'east':'west'):(dy>0?'south':'north');
  }
  const clockPart = value => String(Math.floor(value)).padStart(2,'0');
  function time() {
    const mins=state.minutes%1440, day=1+Math.floor(state.minutes/1440);
    const dusk=clamp((mins-17.5*60)/140,0,1), dawn=1-clamp((mins-4.6*60)/110,0,1);
    return {day,clock:clockPart(mins/60)+':'+clockPart(mins%60),night:mins<360||mins>=1170,darkness:Math.max(dusk,dawn)};
  }
  function objective() {
    const p=state.progress;
    const step=(label,n,needed)=>({label,current:Math.min(n,needed),needed,done:n>=needed});
    if(!p.campfire) return {title:'Establish a camp',steps:[step('Gather wood',p.wood,8),step('Collect stone',p.stone,4),step('Build a campfire',p.campfire,1)]};
    if(!p.shelter) return {title:'Build a shelter',steps:[step('Stockpile wood',state.inventory.wood,14),step('Gather plant fiber',state.inventory.fiber,6),step('Build a lean-to',p.shelter,1)]};
    if(!p.rested) return {title:'Settle in',steps:[step('Rest in your shelter',p.rested,1)]};
    return {title:'Live off the land',steps:[step('Gather wild berries',p.berries,9),step('Reach day three',time().day,3)]};
  }
  function label(e) {
    if(e.hidden||e.depleted) return '';
    if(HARVEST[e.type]) return HARVEST[e.type].label;
    if(e.type==='crate') return e.looted?'':'Search supply crate';
    if(e.type==='wreck') return e.looted?'':'Salvage wreckage';
    if(e.type==='campfire') return 'Warm by the fire';
    if(e.type==='shelter') return 'Rest until morning';
    if(e.type==='tent') return 'Inspect trail shelter';
    return '';
  }
  function riverTarget() {
    const p=state.player, bank=Math.abs(p.x-riverX(p.y))-riverWidth(p.y)/2;
    if(bank>9) return null;
    return {entity:{type:'water',id:'water',x:p.x,y:p.y},label:state.inventory.waterskin?'Drink & refill':'Drink water'};
  }
  function target() {
    const {x,y}=state.player, near=nearby(x,y,REACH).filter(e=>label(e));
    near.sort((a,b)=>distance(state.player,a)-distance(state.player,b));
    return near.length?{entity:near[0],label:label(near[0])}:riverTarget();
  }
  const blocked=(x,y)=>Math.abs(x)>WORLD_LIMIT||Math.abs(y)>WORLD_LIMIT||nearby(x,y,15).some(e=>distance(e,{x,y})<obstacleRadius(e));
  function lineClear(a,b) {
    if(Math.abs(b.x)>WORLD_LIMIT || Math.abs(b.y)>WORLD_LIMIT) return false;
    const dx=b.x-a.x,dy=b.y-a.y,lengthSq=dx*dx+dy*dy;
    if(!lengthSq) return !blocked(b.x,b.y);
    const candidates=nearby((a.x+b.x)/2,(a.y+b.y)/2,Math.sqrt(lengthSq)/2+12);
    for(const e of candidates) {
      const radius=obstacleRadius(e);
      if(!radius) continue;
      const t=clamp(((e.x-a.x)*dx+(e.y-a.y)*dy)/lengthSq,0,1);
      if(Math.hypot(a.x+t*dx-e.x,a.y+t*dy-e.y)<radius+.1) return false;
    }
    return true;
  }
  // The coarse navigation grid is searched only when a direct walk crosses a solid prop.
  function findRoute(goal) {
    const start=state.player, step=12, grid=p=>({x:Math.round(p.x/step),y:Math.round(p.y/step)});
    if(lineClear(start,goal)) return [goal];
    const center=grid(start), last=grid(goal), key=(x,y)=>x+','+y;
    const candidates=[];
    for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++) candidates.push({x:center.x+dx,y:center.y+dy});
    candidates.sort((a,b)=>distance(start,{x:a.x*step,y:a.y*step})-distance(start,{x:b.x*step,y:b.y*step}));
    const first=candidates.find(c=>lineClear(start,{x:c.x*step,y:c.y*step}));
    if(!first) return [];
    const queue=[first], visited=new Map([[key(first.x,first.y),null]]);
    let end=null, best=first, bestDist=distance(first,last);
    for(let head=0;head<queue.length && head<10000;head++) {
      const cell=queue[head], d=distance(cell,last);
      if(d<bestDist) {best=cell;bestDist=d;}
      if(d<2 && lineClear({x:cell.x*step,y:cell.y*step},goal)) {end=cell;break;}
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]) {
        const x=cell.x+dx,y=cell.y+dy,k=key(x,y);
        if(visited.has(k)) continue;
        if(!lineClear({x:cell.x*step,y:cell.y*step},{x:x*step,y:y*step})) continue;
        const next={x,y}; visited.set(k,cell); queue.push(next);
      }
    }
    const points=end?[goal]:[];
    for(let cur=end||best;cur;cur=visited.get(key(cur.x,cur.y))) points.push({x:cur.x*step,y:cur.y*step});
    points.reverse();
    if(points.length && distance(start,points[0])<.01) points.shift();
    return points;
  }
  function walkTo(x,y) {
    if(state.paused||state.dead||!Number.isFinite(x)||!Number.isFinite(y)) return;
    pendingId=null;
    const goal={x:clamp(x,-WORLD_LIMIT+1,WORLD_LIMIT-1),y:clamp(y,-WORLD_LIMIT+1,WORLD_LIMIT-1)};
    route=findRoute(goal);
  }
  function drink() {
    if(!riverTarget()) {emit('notice','Walk to the stream to refill.'); return false;}
    state.stats.thirst=100;
    if(state.inventory.waterskin) state.water=3;
    emit('gather',state.inventory.waterskin?'Water restored · Waterskin filled':'Fresh water · Thirst restored',{item:'water'});
    save(); return true;
  }
  function harvest(e) {
    const h=HARVEST[e.type], amount=h.tool && h.tool!==state.player.equipped ? 1 : h.amount;
    state.inventory[h.item]+=amount;
    if(h.item in state.progress) state.progress[h.item]+=amount;
    const hits=(e.hits||0)+1;
    if(hits>=h.hits) {
      const patch={hits,depleted:true,originalType:e.type,regrowAt:state.minutes+(e.type==='pine'?2300:800)};
      if(e.type==='pine') patch.type='stump';
      else patch.hidden=true;
      change(e,patch);
    } else change(e,{hits});
    emit('gather','+'+amount+' '+ITEMS[h.item].name.toLowerCase(),{item:h.item,amount,entity:e});
  }
  function perform(e) {
    if(elapsed<actionReadyAt || !label(e)) return false;
    actionReadyAt=elapsed+.27;
    state.player.actionTime=elapsed; state.player.swing=1;
    direction(e.x-state.player.x,e.y-state.player.y);
    if(HARVEST[e.type]) harvest(e);
    else if(e.type==='crate') {
      change(e,{looted:true}); state.inventory.fiber+=2; state.inventory.berries+=1; state.progress.fiber+=2;
      emit('gather','Found 2 plant fiber and wild berries',{item:'fiber',amount:2});
    } else if(e.type==='wreck') {
      change(e,{looted:true}); state.inventory.stone+=2; state.inventory.fiber+=2;
      state.progress.stone+=2; state.progress.fiber+=2;
      emit('gather','Salvaged 2 stone and 2 plant fiber',{item:'stone',amount:2});
    } else if(e.type==='campfire') {
      const amount=Math.min(100-state.stats.health,12);
      state.stats.health+=amount;
      emit('notice',amount>0?'You warm up and recover health.':'The fire is warm. You feel rested.');
    } else if(e.type==='shelter') {
      state.minutes=(Math.floor(state.minutes/1440)+1)*1440+420;
      state.stats.health=Math.min(100,state.stats.health+24);
      state.stats.hunger=Math.max(1,state.stats.hunger-9);state.stats.thirst=Math.max(1,state.stats.thirst-12);
      state.progress.rested++; regrow();
      emit('notice','Morning breaks · Day '+time().day);
    } else if(e.type==='tent') emit('notice','An abandoned trail shelter. Build a lean-to to rest here.');
    save(); return true;
  }
  function interact(id) {
    if(state.paused||state.dead) return false;
    const e=id ? (id==='water'?riverTarget()?.entity:byId.get(id)) : target()?.entity;
    if(e?.type==='water') return drink();
    if(!e||!label(e)) {emit('notice','Move closer to a resource or the stream.');return false;}
    if(distance(e,state.player)>REACH+1) {
      const a=Math.atan2(state.player.y-e.y,state.player.x-e.x);
      for(const offset of [0,.75,-.75,1.5,-1.5,Math.PI]) {
        const x=e.x+Math.cos(a+offset)*20,y=e.y+Math.sin(a+offset)*20;
        if(!blocked(x,y)) {walkTo(x,y);pendingId=e.id;return true;}
      }
      return false;
    }
    pendingId=null; route=[]; return perform(e);
  }
  function select(index) {
    if(state.dead||!Number.isInteger(index)||index<0||index>5) return false;
    state.selected=index; state.player.equipped=state.hotbar[index];
    emit('select',ITEMS[state.player.equipped]?.name||'Empty hands',{item:state.player.equipped});
    save(); return true;
  }
  function use() {
    if(state.paused||state.dead) return false;
    const item=state.player.equipped,stats=state.stats,stock=state.inventory;
    if(item==='waterskin') {
      if(riverTarget()) return drink();
      if(!state.water) {emit('notice','Your waterskin is empty. Refill it at the stream.');return false;}
      if(stats.thirst>=99.5) {emit('notice','You are fully hydrated.');return false;}
      state.water--; stats.thirst=Math.min(100,stats.thirst+32); emit('notice','Drank from the waterskin.');
    } else if(item==='berries'||item==='bandage') {
      if(!stock[item]) {emit('notice','No '+ITEMS[item].name.toLowerCase()+' left.');return false;}
      const stat=item==='berries'?'hunger':'health';
      if(stats[stat]>=99.5) {emit('notice',item==='berries'?'You are already full.':'You are at full health.');return false;}
      stock[item]--; stats[stat]=Math.min(100,stats[stat]+(item==='berries'?19:28));
      if(item==='berries') stats.thirst=Math.min(100,stats.thirst+4);
      emit('notice',item==='berries'?'Ate wild berries · Hunger restored':'Applied bandage · Health restored');
    } else return interact();
    save();return true;
  }
  function buildSpot() {
    const p=state.player;
    for(const r of [29,41,54]) for(const [dx,dy] of [[1,0],[-1,0],[0,-1],[0,1],[.7,-.7],[-.7,.7],[-.7,-.7],[.7,.7]]) {
      const x=Math.round(p.x+dx*r),y=Math.round(p.y+dy*r);
      if(Math.abs(x)>WORLD_LIMIT-8||Math.abs(y)>WORLD_LIMIT-8||isWater(x,y)) continue;
      if(!nearby(x,y,20).some(e=>!e.depleted && e.type!=='reed')) return {x,y};
    }
    return null;
  }
  function craft(id) {
    if(state.dead) return false;
    const recipe=RECIPES.find(r=>r.id===id); if(!recipe) return false;
    if(id==='waterskin' && state.inventory.waterskin) {emit('notice','You already carry a waterskin.');return false;}
    if(Object.entries(recipe.cost).some(([key,n])=>state.inventory[key]<n)) {emit('notice','Gather the missing materials first.');return false;}
    const building=id==='campfire'||id==='shelter',spot=building?buildSpot():null;
    if(building && !spot) {emit('notice','Find an open patch of dry ground to build.');return false;}
    for(const [key,n] of Object.entries(recipe.cost)) state.inventory[key]-=n;
    if(building) {
      const e={id:'camp-'+constructions.length,type:id,...spot,size:1,seed:constructions.length+42,owner:'player'};
      constructions.push(e);state.entities.push(e);state.progress[id]++;updateIndex();
    } else {
      state.inventory[id]++;
      if(id==='waterskin') state.hotbar[5]='waterskin';
    }
    emit('craft',(building?'Built ':'Crafted ')+recipe.name.toLowerCase(),{item:id});
    save();return true;
  }
  function pause(value=true) {
    state.paused=Boolean(value);
    if(state.paused) {state.player.moving=false;route=[];pendingId=null;save();}
  }
  function restart() {
    Object.assign(state,newState());modifications.clear();constructions=[];elapsed=0;lastSave=0;actionReadyAt=0;route=[];pendingId=null;
    updateIndex();save();emit('notice','A new expedition begins.');
  }
  function tick(dt,input={}) {
    if(state.paused||state.dead||!Number.isFinite(dt)||dt<=0) return;
    dt=Math.min(dt,.12);elapsed+=dt;state.minutes+=dt*2.2;
    const p=state.player,stats=state.stats;
    let dx=input.x||0,dy=input.y||0,auto=false;
    if(dx||dy) {route=[];pendingId=null;}
    else if(route.length) {
      auto=true;
      while(route.length && distance(p,route[0])<.01) route.shift();
      if(route.length) {dx=route[0].x-p.x;dy=route[0].y-p.y;}
    }
    const len=Math.hypot(dx,dy),sprinting=Boolean(input.sprint&&len);
    p.moving=false;
    if(len) {
      const speed=(sprinting?65:43)*(isWater(p.x,p.y)?.56:1);
      const travel=auto?Math.min(len,speed*dt):speed*dt;
      const mx=dx/len*travel,my=dy/len*travel;
      direction(dx,dy);
      if(!blocked(p.x+mx,p.y+my)) {p.x+=mx;p.y+=my;p.moving=true;}
      else {
        if(mx&&!blocked(p.x+mx,p.y)) {p.x+=mx;p.moving=true;}
        if(my&&!blocked(p.x,p.y+my)) {p.y+=my;p.moving=true;}
      }
      if(p.moving) p.walkTime+=dt*(sprinting?1.5:1);
      else if(auto) {route=[];pendingId=null;}
    }
    if(pendingId) {
      const e=byId.get(pendingId);
      if(e && distance(p,e)<=REACH-2) {pendingId=null;route=[];perform(e);}
      else if(!route.length) pendingId=null;
    }
    p.swing=Math.max(0,p.swing-dt*3.6);
    stats.hunger=Math.max(0,stats.hunger-dt*(sprinting?.115:.052));
    stats.thirst=Math.max(0,stats.thirst-dt*(sprinting?.18:.08));
    if(!stats.hunger||!stats.thirst) stats.health=Math.max(0,stats.health-dt*.56);
    if(stats.health<=0) {
      state.dead=true;p.moving=false;route=[];pendingId=null;save();emit('death','Your expedition has ended.');
    } else if(elapsed-lastSave>=10) {regrow();save();lastSave=elapsed;}
  }
  updateIndex();restore(readSave(storage));
  return {state,tick,walkTo,interact,use,select,craft,pause,save,restart,target,time,objective,nearby};
}
