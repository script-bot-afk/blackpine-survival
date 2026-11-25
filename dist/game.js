import { createGame, ITEMS, RECIPES } from './survival.js';
import { drawItem } from './sprite-art.js';
import { drawMap } from './cartography.js';
import { createView } from './game-view.js';
import { createAudio } from './audio.js';
import { paintIcons } from './ui-icons.js';

const $ = id => document.getElementById(id);
const sound = createAudio();
const game = createGame({onEvent:handleEvent});
const s = game.state;
const view = createView($('terrain'),game);
const pressed = new Set();
const itemCounts = new Set(['berries','bandage','waterskin']);
let screen='', previousFocus=null, lastHud='', lastBar='', noticeUntil=0, note='';
let previousTime=0, lastRender=0, lastHudTime=-1, worldTime=0;
const icon = name => '<i data-icon="'+name+'" aria-hidden="true"></i>';
const gear = id => '<canvas width="32" height="32" class="menu-art" data-item="'+id+'" aria-hidden="true"></canvas>';

function paintItems(node) {
  for (const canvas of node.querySelectorAll('canvas[data-item]')) {
    drawItem(canvas.getContext('2d'),canvas.dataset.item,0,0,32);
  }
}

function handleEvent(event) {
  if(event.type==='death') { openPanel('death'); return; }
  sound.fx(event.item==='water'?'drink':event.type);
  if(event.type!=='select') {
    note=event.message;
    if(screen && $('dialog').querySelector('.dialog-note')) $('dialog').querySelector('.dialog-note').textContent=note;
    $('notification').textContent=note;
    noticeUntil=performance.now()+2400;
    $('notification').hidden=Boolean(screen);
  }
  lastHudTime=-1;
}

function updateHotbar() {
  const signature=[s.selected,...s.hotbar,s.inventory.bandage,s.inventory.berries,s.water].join('|');
  if(signature===lastBar) return;
  lastBar=signature;
  for(let i=0;i<6;i++) {
    const button=$('hotbar').children[i];
    const item=s.hotbar[i];
    button.classList.toggle('active',s.selected===i);
    button.setAttribute('aria-pressed',String(s.selected===i));
    button.setAttribute('aria-label','Slot '+(i+1)+', '+(ITEMS[item]?.name || 'Empty'));
    button.title=(ITEMS[item]?.name || 'Empty slot')+' ('+(i+1)+')';
    const canvas=button.querySelector('canvas');
    if(canvas.dataset.item!==(item||'')) {
      canvas.dataset.item=item||'';
      const c=canvas.getContext('2d');
      c.clearRect(0,0,32,32);
      if(item) drawItem(c,item,0,0,32);
    }
    button.querySelector('.quantity').textContent=itemCounts.has(item)?'×'+(item==='waterskin'?s.water:s.inventory[item]):'';
  }
  $('equipped').textContent=ITEMS[s.player.equipped]?.name || 'Empty hands';
}

function showHud() {
  const t=game.time();
  $('day').textContent='Day '+String(t.day).padStart(2,'0');
  $('clock').textContent=t.clock;
  $('weather-icon').dataset.icon=t.night?'moon':'sun';
  paintIcons($('day').parentElement);
  sound.setNight(t.night);
  const goal=game.objective();
  const signature=JSON.stringify(goal);
  if(signature!==lastHud) {
    lastHud=signature;$('objective-title').textContent=goal.title;
    $('objectives').innerHTML=goal.steps.map(step=>'<div class="objective-step'+(step.done?' done':'')+'"><span class="box" aria-hidden="true"></span><span>'+step.label+'</span><span class="count">'+step.current+'/'+step.needed+'</span></div>').join('');
  }
  document.querySelectorAll('[data-stat]').forEach(row=>{
    const value=Math.ceil(s.stats[row.dataset.stat]);
    row.querySelector('.meter b').style.width=value+'%';
    row.querySelector('strong').textContent=value;
  });
  updateHotbar();
  drawMap($('minimap'),game);
}

for(let i=0;i<6;i++) {
  const button=document.createElement('button');
  button.className='slot';
  button.innerHTML='<span class="slot-number">'+(i+1)+'</span><canvas class="item-art" width="32" height="32" aria-hidden="true"></canvas><span class="quantity"></span>';
  button.addEventListener('click',()=>{
    if(screen) return;
    if(s.selected===i&&itemCounts.has(s.hotbar[i])) game.use();
    else game.select(i);
    updateHotbar();
  });
  $('hotbar').append(button);
}

function recipeList() {
  return '<p class="dialog-sub">Craft supplies from your pack. Buildings are placed on open ground beside you.</p><div class="recipes">'+RECIPES.map(r=>{
    const owned=r.id==='waterskin'&&s.inventory.waterskin;
    const canBuild=!owned&&Object.entries(r.cost).every(([id,cost])=>s.inventory[id]>=cost);
    const costs=Object.entries(r.cost).map(([id,cost])=>ITEMS[id].name+' '+s.inventory[id]+'/'+cost);
    const build=r.id==='campfire'||r.id==='shelter';
    return '<div class="recipe">'+gear(r.id)+'<div class="recipe-info"><div class="menu-item-name">'+r.name+'</div><p>'+r.description+'</p><span class="recipe-cost">'+costs.join(' · ')+'</span></div><button class="recipe-btn" data-recipe="'+r.id+'"'+(canBuild?'':' disabled')+'>'+(owned?'Owned':build?'Build':'Craft')+'</button></div>';
  }).join('')+'</div>';
}

function inventoryList() {
  const resources=['wood','stone','fiber'];
  const gearIds=s.hotbar.filter(Boolean);
  return '<p class="dialog-sub">Your tools, provisions, and gathered materials.</p><div class="bag-grid">'+[...gearIds,...resources].map(id=>{
    const inBar=s.hotbar.includes(id);
    const isEquipped=id===s.player.equipped;
    return '<div class="bag-row" title="'+ITEMS[id].description+'">'+gear(id)+'<div><div class="menu-item-name">'+ITEMS[id].name+'</div><span class="qty">×'+s.inventory[id]+'</span> '+(inBar?'<button data-equip="'+id+'">'+(isEquipped?'Equipped':'Equip')+'</button>':'')+'</div></div>';
  }).join('')+'</div><div class="dialog-actions"><button class="dialog-btn" data-open="crafting">'+icon('hammer')+'Open crafting</button></div>';
}

const panelInfo={
  inventory:['Inventory','bag'],crafting:['Crafting','hammer'],map:['Pinewood Basin','map'],
  pause:['Game paused','pause'],help:['Field controls','help'],restart:['Start a new expedition?','flag'],death:['Expedition ended','flag']
};

function contents(name) {
  if(name==='inventory') return inventoryList();
  if(name==='crafting') return recipeList();
  if(name==='map') return '<canvas id="large-map" class="expanded-map" width="420" height="300" aria-label="Map of the basin, your position and camps"></canvas><div class="legend"><span><b></b>You</span><span><b class="camp-key"></b>Camp</span><span><b class="water-key"></b>Water</span></div>';
  if(name==='help') {
    const controls=[['Move','W A S D / Arrows'],['Sprint','Shift + Move'],['Move or gather','Click / Tap'],['Interact with nearby objects','E'],['Use equipped item','Space'],['Choose hotbar slot','1 – 6'],['Inventory / Crafting','Tab / C'],['Area map / Pause','M / Esc']];
    return '<div class="controls-list">'+controls.map(([label,key])=>'<div><span>'+label+'</span><kbd>'+key+'</kbd></div>').join('')+'</div>';
  }
  if(name==='restart') return '<p class="dialog-sub">Starting over replaces this browser’s saved expedition.</p><div class="dialog-actions"><button class="dialog-btn" data-open="pause">Keep expedition</button><button class="dialog-btn" data-action="restart">Start new expedition</button></div>';
  if(name==='death') return '<p class="dialog-sub">You reached day '+game.time().day+' in Pinewood Basin. On your next expedition, gather berries and visit the stream to keep your vitals up.</p><div class="dialog-actions"><button class="dialog-btn primary" data-action="restart">Start new expedition</button></div>';
  return '<p class="pause-stats">Pinewood Basin · Day '+game.time().day+' · '+game.time().clock+'</p><div class="dialog-actions"><button class="dialog-btn primary" data-action="close">Resume game</button><button class="dialog-btn" data-action="save">Save game</button><button class="dialog-btn" data-open="help">Controls</button><button class="dialog-btn" data-open="restart">New expedition</button></div>';
}

function renderPanel() {
  const title=panelInfo[screen];
  $('dialog').innerHTML='<div class="dialog-head"><h2 id="dialog-title">'+icon(title[1])+title[0]+'</h2>'+(screen==='death'?'':'<button class="close-dialog" data-action="close" aria-label="Close menu">'+icon('close')+'</button>')+'</div>'+contents(screen)+'<div class="dialog-note" aria-live="polite"></div>';
  $('dialog').querySelector('.dialog-note').textContent=note;
  paintItems($('dialog'));paintIcons($('dialog'));
  if(screen==='map') drawMap($('large-map'),game,{expanded:true});
  document.querySelectorAll('.tools [data-open]').forEach(b=>b.classList.toggle('active',b.dataset.open===screen));
}

function openPanel(name) {
  if(s.dead) name='death';
  if(!screen) previousFocus=document.activeElement;
  screen=name;note='';pressed.clear();game.pause(true);sound.suspend(true);
  $('notification').hidden=true;$('world-prompt').hidden=true;$('dialog-layer').hidden=false;
  renderPanel();
  $('dialog').focus({preventScroll:true});
}

function closePanel() {
  if(s.dead){openPanel('death');return;}
  screen='';note='';noticeUntil=0;$('dialog-layer').hidden=true;
  document.querySelectorAll('.tools .active').forEach(b=>b.classList.remove('active'));
  pressed.clear();game.pause(false);sound.suspend(false);
  if(previousFocus?.isConnected&&previousFocus!==document.body) previousFocus.focus({preventScroll:true});
  else $('terrain').focus({preventScroll:true});
  previousFocus=null;
  showHud();
}

function togglePanel(name) { if(screen===name) closePanel();else openPanel(name); }

document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b) {if(e.target===$('dialog-layer')&&screen!=='death') closePanel();return;}
  if(b.dataset.open) {togglePanel(b.dataset.open);return;}
  if(b.dataset.recipe) {
    const id=b.dataset.recipe;
    game.craft(id);renderPanel();showHud();
    const next=$('dialog').querySelector('[data-recipe="'+id+'"]:not(:disabled)');
    (next||$('dialog')).focus({preventScroll:true});
  } else if(b.dataset.equip) {game.select(s.hotbar.indexOf(b.dataset.equip));closePanel();}
  else if(b.dataset.action==='close') closePanel();
  else if(b.dataset.action==='save') game.save(true);
  else if(b.dataset.action==='restart') {
    game.restart();view.reset();closePanel();
  }
});

$('sound').addEventListener('click',async()=>{
  const enabled=await sound.toggle();
  $('sound').setAttribute('aria-pressed',String(enabled));
  $('sound').querySelector('i').dataset.icon=enabled?'sound-on':'sound-off';
  $('sound').querySelector('span').textContent='Sound '+(enabled?'on':'off');
  paintIcons($('sound'));
});

const shortcuts={KeyC:'crafting',KeyI:'inventory',KeyM:'map',KeyP:'pause',Slash:'help'};
const movement=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','ShiftLeft','ShiftRight']);
document.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey) return;
  const code=e.code;
  if(code==='Escape') {e.preventDefault();if(!e.repeat) screen?closePanel():openPanel('pause');return;}
  if(code==='Tab'&&screen) {
    const targets=[...$('dialog').querySelectorAll('button:not(:disabled)')];
    if(!targets.length) {e.preventDefault();return;}
    const index=targets.indexOf(document.activeElement);
    if(index===-1 || (e.shiftKey&&index===0) || (!e.shiftKey&&index===targets.length-1)) {
      e.preventDefault();targets[e.shiftKey?targets.length-1:0].focus();
    }
    return;
  }
  if(code==='Tab'||shortcuts[code]) {
    e.preventDefault();if(!e.repeat) togglePanel(code==='Tab'?'inventory':shortcuts[code]);return;
  }
  if(screen) return;
  if(movement.has(code)) {e.preventDefault();pressed.add(code);return;}
  if(code==='Space'&&document.activeElement?.matches('button:not(.slot)')) return;
  if(code==='KeyE'||code==='Space'||/^Digit[1-6]$/.test(code)) {
    e.preventDefault();
    if(e.repeat) return;
    if(code==='KeyE') game.interact();
    else if(code==='Space') game.use();
    else game.select(Number(code.slice(-1))-1);
    showHud();
  }
});
document.addEventListener('keyup',e=>pressed.delete(e.code));
window.addEventListener('blur',()=>{pressed.clear();game.save();});
window.addEventListener('pagehide',()=>game.save());
document.addEventListener('visibilitychange',()=>{
  pressed.clear();
  if(document.hidden) game.save();
  previousTime=0;
});
$('touch-use').addEventListener('click',()=>{game.use();showHud();});

$('terrain').addEventListener('pointerdown',e=>{
  if(e.button!==0||screen) return;
  $('terrain').focus({preventScroll:true});
  const {x,y,entity}=view.pointer(e);
  if(entity) {game.interact(entity.id);view.mark(entity.x,entity.y);}
  else {game.walkTo(x,y);view.mark(x,y);}
});
$('terrain').addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse'&&!screen) $('terrain').style.cursor=view.pointer(e).entity?'pointer':'crosshair';
});

function prompt() {
  const target=screen?null:game.target();
  const box=$('world-prompt');
  if(!target){box.hidden=true;return;}
  const pos=view.point(s.player.x,s.player.y+10);
  box.style.left=pos.x+'px';box.style.top=pos.y+'px';
  if(box.lastElementChild.textContent!==target.label) box.lastElementChild.textContent=target.label;
  box.hidden=false;
}

function loop(ms) {
  requestAnimationFrame(loop);
  if(document.hidden) return;
  if(!previousTime) previousTime=ms;
  const dt=Math.min(.09,(ms-previousTime)/1000);
  previousTime=ms;
  const held=(a,b)=>Number(pressed.has(a)||pressed.has(b));
  if(!s.paused&&!s.dead){
    game.tick(dt,{x:held('KeyD','ArrowRight')-held('KeyA','ArrowLeft'),y:held('KeyS','ArrowDown')-held('KeyW','ArrowUp'),sprint:pressed.has('ShiftLeft')||pressed.has('ShiftRight')});
    worldTime+=dt;
  }
  if(ms-lastRender>=30) {view.render(worldTime);prompt();lastRender=ms;}
  if(lastHudTime<0||ms-lastHudTime>240) {showHud();lastHudTime=ms;}
  if(!screen&&ms>=noticeUntil) $('notification').hidden=true;
}
window.addEventListener('resize',()=>{if(screen==='map') drawMap($('large-map'),game,{expanded:true});});
paintIcons();showHud();view.render(0);prompt();
if(s.dead) openPanel('death');
requestAnimationFrame(loop);
