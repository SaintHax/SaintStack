'use strict';

for (const eventName of ['contextmenu', 'selectstart', 'dragstart', 'copy', 'cut']) {
  document.addEventListener(eventName, event => { if (!event.target.closest?.('#account input')) event.preventDefault(); });
}

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const storageKey = window.accountStorageKey || 'saint-stack-web-v1';
const backupStorageKey = storageKey + '-backup';
function readProgress() {
  for (const key of [storageKey, backupStorageKey]) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      if (value && Number.isSafeInteger(value.gems) && value.gems >= 0 &&
          Number.isSafeInteger(value.best) && value.best >= 0 && Array.isArray(value.unlocked)) return value;
    } catch { /* Try the local backup if the primary record is damaged. */ }
  }
  return null;
}
const timedStartSeconds = 5;
const modes = { classic: 'Clásico', ascent: 'Ascensión', turbo: 'Turbo', rotation: 'Rotación', timed: 'Contrareloj' };
const modeDetails = {
  timed: ['Empiezas con ' + timedStartSeconds + ' s · +1 s por perfecto', '#50ffd3', 'M9 2h6 M12 2v3 M18 7l2-2 M12 9v5l3 2 M21 14a9 9 0 1 1-18 0 9 9 0 1 1 18 0'],
  classic: ['Apila pisos a tu ritmo', '#55e8ff', 'M3 8 12 3 21 8 12 13Z M3 12l9 5 9-5 M3 16l9 5 9-5'],
  turbo: ['Velocidad y diamantes ×2', '#ffbc42', 'M14 2 4 14h7l-1 8 10-13h-7Z'],
  ascent: ['Velocidad y diamantes +20 % cada 25 pisos', '#52f5bf', 'M4 20l8-7 8 7 M4 12l8-7 8 7'],
  rotation: ['La cámara gira alrededor de la torre', '#ff42cb', 'M20 5v6h-6 M4 19v-6h6 M20 11a8 8 0 0 0-15-3 M4 13a8 8 0 0 0 15 3']
};
const records = {};
const personal = () => records[save.mode];
const upgrades = {
  recovery: {name:'Recuperación', prices:[75,250,650], values:[2,4,6], effect:'Al cuarto perfecto seguido, recupera parte del tamaño inicial.'},
  fortune: {name:'Fortuna', prices:[100,350,900], values:[5,10,15], effect:'Más diamantes por racha. Las fracciones se guardan entre partidas.'},
  aim: {name:'Puntería', prices:[200,600,1500], values:[2,4,6], effect:'Amplía el margen para conseguir un perfecto.'},
  resistance: {name:'Resistencia', prices:[175,500,1250], values:[2,4,6], effect:'Reduce la parte de la pieza que pierdes en cada corte.'},
  consistency: {name:'Constancia', prices:[100,300,750], values:[2,4,6], effect:'Probabilidad de mantener la racha tras un corte.'},
  ambition: {name:'Ambición', prices:[75,200,500], values:[3,5,10], gems:true, effect:'Premio al terminar si superas tu récord de pisos del modo.'},
  progress: {name:'Progreso', prices:[100,300,700], values:[1,2,3], gems:true, effect:'Diamantes extra por cada 50 pisos en una partida.'},
  luck: {name:'Suerte', prices:[125,400,900], values:[1,3,5], effect:'Probabilidad de duplicar una recompensa de racha.'},
  protection: {name:'Protección', prices:[200,600,1500], values:[2,4,6], effect:'Probabilidad de salvar una caída. Una vez por partida.'}
};
const bonus = key => upgrades[key].values[save[key]-1] || 0;
const activates = key => save[key] > 0 && Math.random()*100 < bonus(key);
let save = { ...Object.fromEntries(Object.keys(upgrades).map(k=>[k,0])), fortuneCredit: 0, theme: 'light', mode: 'classic', best: 0, bestPerfect: 0, gems: 0, unlocked: ['square'], style: 'square', sound: true, volume: 100, motion: true };
try {
  const stored = readProgress();
  if (stored) {
    save.goals = stored.goals;
    for (const key of ['best', 'bestPerfect', 'gems']) {
      if (Number.isFinite(stored[key]) && stored[key] >= 0) save[key] = Math.floor(stored[key]);
    }
    for (const key of [...Object.keys(upgrades),'fortuneCredit']) {
      const value = stored[key];
      if (Number.isInteger(value) && value >= 0 && value <= (key === 'fortuneCredit' ? 99 : 3)) save[key] = value;
    }
    if (stored.theme === 'dark' || stored.mode === 'dark') save.theme = 'dark';
    if (Object.hasOwn(modes,stored.mode)) save.mode = stored.mode;
    for (const id of [...Object.keys(modes), "dark", "precise", "ghost", "reverse", "gravity", "timed", "survival", "mirror"]) {
      const row = stored.records?.[id];
      if (row && [row.best,row.bestPerfect].every(n => Number.isSafeInteger(n) && n >= 0))
        records[id] = row;
    }
    if (Array.isArray(stored.unlocked)) save.unlocked = [...new Set(['square', ...stored.unlocked])];
    for (const key of ['sound', 'motion']) if (typeof stored[key] === 'boolean') save[key] = stored[key];
    if (Number.isFinite(stored.volume)) save.volume = Math.max(0, Math.min(100, stored.volume));
  }
} catch { /* A fresh profile also works when storage is unavailable. */ }

// Before modes had separate records, Classic and Dark shared one pair.
for (const id of Object.keys(modes)) {
  const legacy = id === 'classic';
  records[id] ??= {best: legacy ? save.best : 0, bestPerfect: legacy ? save.bestPerfect : 0};
}
if (records.dark) {
  for (const key of ['best','bestPerfect']) records.classic[key] = Math.max(records.classic[key],records.dark[key]);
  delete records.dark;
}
save.records = records;
if (window.launcher?.preview) {
  $('install-help').hidden = true;
}

let storageNoticeShown = false;
function persist() {
  try {
    const data = JSON.stringify(save);
    localStorage.setItem(storageKey, data);
    localStorage.setItem(backupStorageKey, data);
  }
  catch {
    if (!storageNoticeShown) {
      storageNoticeShown = true;
      notify('El navegador no permite guardar el progreso en este dispositivo.');
    }
  }
  window.queueCloudSave?.(save);
  $('gems').textContent = save.gems;
  $('home-best').textContent = personal().best;
  $('home-perfect').textContent = personal().bestPerfect;
}

let state = 'home';
let blocks = [];
let current;
const initialSize = 2;
let perfectCount = 0;
let score = 0;
const timer=$('countdown');
let remaining=timedStartSeconds*1000, lastTick=null;
function showTime(){
  const text=(Math.ceil(remaining/100)/10).toFixed(1).replace('.',',')+' s';
  if(timer.textContent!==text)timer.textContent=text;
  timer.classList.toggle('urgent',remaining<=3000);
}
function tickClock(){
  if(state!=='playing'||save.mode!=='timed')return true;
  const now=performance.now();
  if(lastTick!==null)remaining=Math.max(0,remaining-(now-lastTick));
  lastTick=document.hidden||document.querySelector('dialog[open]')?null:now;
  showTime();
  if(remaining>0)return true;
  end();
  return false;
}
const clockObserver=new MutationObserver(tickClock);
document.querySelectorAll('dialog').forEach(d=>clockObserver.observe(d,{attributes:true,attributeFilter:['open']}));
document.addEventListener('visibilitychange',tickClock);
function updateStats() {
  $('stage').textContent = modes[save.mode] + (save.mode === 'ascent' ? ' · ' + (100 + ascentBonus()) + ' %' : save.mode === 'turbo' ? ' · ◆ ×2' : '');
  $('score').textContent = score;
  $('perfect-count').textContent = perfectCount;
  $('run-gems').textContent = earned;
}
let combo = 0;
let earned = 0;
let shieldUsed = false;
function payoutPercent() {
  if (save.mode === 'turbo') return 200;
  return save.mode === 'ascent' ? 100 + ascentBonus() : 100;
}
function award(base, streak = false) {
  if (!base) return 0;
  // All percentage products are exact hundredths at the current level steps.
  const rate = streak ? 100 + bonus('fortune') : 100;
  const credit = save.fortuneCredit + Math.round(base * payoutPercent() * rate / 100);
  const amount = Math.floor(credit / 100);
  save.fortuneCredit = credit % 100;
  save.gems += amount;
  earned += amount;
  goals.addGems(amount);
  playEffect('coin');
  return amount;
}
let phase = -1;
let movementDirection = 1;
const travelDistance = 3.5 * (2 / 3);
function ascentBonus() { return Math.floor(score / 25) * 20; }
function difficultySpeed() {
  if (save.mode === 'ascent') return 1 + ascentBonus() / 100;
  return (save.mode === 'turbo' ? 2 : 1) * (1 + score / 180 + combo / 30);
}
// Rotate the camera basis only. Collisions remain in world coordinates.
let angle = 0, rightX = 1, rightZ = -1;
function viewX(x,z) { return rightX*x + rightZ*z; }
function viewDepth(x,z) { return -rightZ*x + rightX*z; }
let axis = 'z';
let previousTime = 0;
let width = 0;
let height = 0;
let camera = 0;
let audio;
let noticeTimer;
let perfectPulses = [];
let fragments = [];
let growth = [];
let endingTime = 0;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function notify(message) {
  $('notice').textContent = message;
  $('notice').classList.add('visible');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => $('notice').classList.remove('visible'), 2600);
}
const soundFiles = {"streak2":{"file":"streak2.mp3","volume":1,"rate":1},"streak3":{"file":"streak3.mp3","volume":1,"rate":1},"streak4":{"file":"streak4.mp3","volume":1,"rate":1},"streak5":{"file":"streak5.mp3","volume":1,"rate":1},"streak1":{"file":"streak1.mp3","volume":1,"rate":1},"streak6":{"file":"streak6.mp3","volume":1,"rate":1},"streak7":{"file":"streak7.mp3","volume":1,"rate":1},"brick":{"file":"brick.mp3","volume":1,"rate":1},"gameover":{"file":"gameover.mp3","volume":1,"rate":1},"grow":{"file":"grow.wav","volume":0.56,"rate":1.18},"coin":{"file":"coin.mp3","volume":1,"rate":1}};
const soundBuffers = new Map();
const soundReady = (async () => {
 try {
  audio = new (window.AudioContext || window.webkitAudioContext)();
  await Promise.all(Object.entries(soundFiles).map(async ([name, info]) => {
   const response = await fetch('assets/audio/' + info.file);
   if (!response.ok) throw new Error('Audio no disponible');
   soundBuffers.set(name, await audio.decodeAudioData(await response.arrayBuffer()));
  }));
 } catch { notify('No se pudieron cargar todos los sonidos. Prueba Actualizar juego.'); }
})();
function unlockAudio() { if (audio?.state === 'suspended') audio.resume().catch(() => {}); }
document.addEventListener('pointerdown', unlockAudio, {capture:true});
document.addEventListener('keydown', unlockAudio, {capture:true});
function playEffect(name) {
 if (!save.sound || save.volume === 0 || !soundBuffers.has(name)) return;
 unlockAudio();
 const info = soundFiles[name];
 const source = audio.createBufferSource();
 const gain = audio.createGain();
 source.buffer = soundBuffers.get(name);
 source.playbackRate.value = info.rate;
 gain.gain.value = Math.min(1, info.volume * save.volume / 100);
 source.connect(gain).connect(audio.destination);
 source.onended = () => { source.disconnect(); gain.disconnect(); };
 source.start();
}
function sound(perfect = false) {
 playEffect('brick');
 if (perfect) playEffect('streak' + Math.min(combo, 7));
}
function color(index) {
  // Advance around the spectrum for each layer; keep hex for side shading.
  const hue = (185 + index * 17) % 360;
  const saturation = .76;
  const lightness = .59;
  const amplitude = saturation * Math.min(lightness, 1 - lightness);
  const channel = offset => {
    const position = (offset + hue / 30) % 12;
    const value = lightness - amplitude * Math.max(-1, Math.min(position - 3, 9 - position, 1));
    return Math.round(255 * value).toString(16).padStart(2, '0');
  };
  return '#' + channel(0) + channel(8) + channel(4);
}
function resetTower() {
  document.querySelector('.mode-name').textContent = modes[save.mode];
  $('result-title').textContent = modes[save.mode].toUpperCase();
  const r = initialSize / 2;
  const outline = [[-r,-r],[r,-r],[r,r],[-r,r]];
  const xs = outline.map(point=>point[0]), zs = outline.map(point=>point[1]);
  const w = Math.max(...xs)-Math.min(...xs), d = Math.max(...zs)-Math.min(...zs);
  blocks = Array.from({ length: 5 }, (_, i) => ({ x: 0, z: 0, w, d, level: i, color: color(i), outline: outline.map(point=>[...point]) }));
  shieldUsed = false;
  score = combo = perfectCount = earned = 0;
  perfectPulses = [];
  fragments = [];
  growth = [];
  endingTime = 0;
  axis = 'z';
  camera = 0;
  angle = 0;
  spawn();
}
function spawn() {
  const top = blocks[blocks.length - 1];
  current = { ...top, level: top.level + 1, color: color(score + 5) };
  // In this camera projection, negative Z enters from upper right,
  // and negative X enters from upper left. Both start behind the tower.
  phase = -1;
  movementDirection = 1;
  current[axis] = top[axis] + phase * travelDistance;
}
function display(next) {
  state = next;
  applyWebUpdate();
  $('home').hidden = next !== 'home';
  $('playing').hidden = next !== 'playing';
  $('results').hidden = next !== 'results';
}
function start(reset = true) {
  if (reset) resetTower();
  remaining=timedStartSeconds*1000;
  lastTick=performance.now();
  timer.hidden=save.mode!=='timed';
  showTime();
  updateStats();
  $('combo').textContent = '';
  display('playing');
  canvas.focus({preventScroll:true});
}
function end() {
  playEffect('gameover');
  goals.finish();
  if (score > personal().best) award(bonus('ambition'));
  goals.refreshBadge();
  personal().best = Math.max(personal().best, score);
  personal().bestPerfect = Math.max(personal().bestPerfect, perfectCount);
  save.best = Math.max(save.best, score);
  save.bestPerfect = Math.max(save.bestPerfect, perfectCount);
  persist();
  window.flushCloud?.();
  $('result-score').textContent = score;
  $('result-perfect').textContent = perfectCount;
  $('best-perfect').textContent = personal().bestPerfect;
  $('result-best').textContent = personal().best;
  $('earned').textContent = earned;
  clearTimeout(noticeTimer);
  $('notice').classList.remove('visible');
  state = 'ending';
  endingTime = 0;
  $('playing').hidden = true;
}
function drop() {
  if (state !== 'playing' || document.hidden || document.querySelector('dialog[open]') || !tickClock()) return;
  const top = blocks[blocks.length - 1];
  const dimension = axis === 'x' ? 'w' : 'd';
  const delta = current[axis] - top[axis];
  const perfect = Math.abs(delta) < .09 * (1 + bonus('aim') / 100);
  const overlap = top[dimension] - Math.abs(delta);
  if (!perfect && overlap <= 0) {
    fragments.push({ original: { ...current }, kept: null, age: 0, direction: Math.sign(delta), axis });
    if (!shieldUsed && activates('protection')) {
      shieldUsed = true;
      combo = 0;
      $('combo').textContent = '¡Protección activada!';
      playEffect('brick');
      spawn();
      return;
    }
    end();
    return;
  }
  if (perfect) {
    current[axis] = top[axis];
    const placementSpeed = difficultySpeed();
    const pulseBlock = { ...current, outline: current.outline.map(point => [...point]) };
    combo++;
    perfectCount++;
    if(save.mode==='timed'){remaining+=1000;showTime()}
    const baseReward = combo >= 7 ? 3 : combo >= 5 ? 2 : combo >= 3 ? 1 : 0;
    const lucky = baseReward > 0 && activates('luck');
    const reward = award(baseReward * (lucky ? 2 : 1), true);
    const recovery = combo >= 5 ? .2 : combo === 4 ? initialSize * save.recovery * .02 : 0;
    const grows = recovery > 0 && Math.min(current.w, current.d) < initialSize - 1e-5;
    if (grows) {
      const from = current.outline.map(point => [...point]);
      const nextWidth = Math.min(initialSize, current.w + recovery);
      const nextDepth = Math.min(initialSize, current.d + recovery);
      current.outline = from.map(([x,z]) => [x * nextWidth / current.w, z * nextDepth / current.d]);
      current.w = nextWidth;
      current.d = nextDepth;
      playEffect('grow');
      growth.push({ from, to: current.outline, age: 0, duration: .5 / placementSpeed, block: null });
    }
    $('combo').replaceChildren();
    const heading = document.createElement('strong');
    heading.textContent = save.mode==='timed'?'¡Perfecto! +1 s':'¡Perfecto!';
    const detail = document.createElement('span');
    detail.textContent = 'Racha de ' + combo +
      (reward ? ' · +' + reward + ' ◆' + (lucky ? ' · Suerte ×2' : '') : ' · ' + (3 - combo) + ' para el bonus');
    $('combo').append(heading, detail);
    if (grows) {
      const growth = document.createElement('span');
      growth.textContent = '¡La plataforma crece!';
      $('combo').append(growth);
    }
    $('combo').getAnimations().forEach(animation => animation.cancel());
    if (!reducedMotion) {
      $('combo').animate(
        [{ transform: 'scale(.9)', opacity: .4 }, { transform: 'scale(1.08)', opacity: 1 }, { transform: 'scale(1)', opacity: 1 }],
        { duration: 320, easing: 'ease-out' }
      );
    }
    perfectPulses.push({ block: pulseBlock, age: 0, expands: grows });
  } else {
    const held = combo > 0 && activates('consistency');
    if (!held) combo = 0;
    $('combo').textContent = held ? 'Racha protegida · ' + combo : '';
    current[axis] -= delta * bonus('resistance') / 100;
    const original = { ...current };
    const coordinate = axis === 'x' ? 0 : 1;
    const boundary = top[axis] + Math.sign(delta) * top[dimension] / 2 - current[axis];
    const keep = clipOutline(current.outline, coordinate, boundary, delta > 0);
    const removed = clipOutline(current.outline, coordinate, boundary, delta < 0);
    const xs = keep.map(point => point[0]);
    const zs = keep.map(point => point[1]);
    const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const centerZ = (Math.min(...zs) + Math.max(...zs)) / 2;
    current.x += centerX;
    current.z += centerZ;
    current.w = Math.max(...xs) - Math.min(...xs);
    current.d = Math.max(...zs) - Math.min(...zs);
    current.outline = keep.map(([x,z]) => [x - centerX, z - centerZ]);
    fragments.push({ original: { ...original, outline: removed }, age: 0, direction: Math.sign(delta), axis });
  }
  blocks.push({ ...current });
  for (const animation of growth) {
    if (!animation.block) animation.block = blocks[blocks.length - 1];
  }
  if (blocks.length > 35) blocks.shift();
  if ((score + 1) % 10 === 0) {
    const floorReward = award(1);
    const line = document.createElement('span');
    line.textContent = (score + 1) + ' pisos · +' + floorReward + ' ◆';
    $('combo').append(line);
  }
  if ((score + 1) % 50 === 0 && save.progress) {
    const extra = award(bonus('progress'));
    notify('Progreso · +' + extra + ' ◆');
  }
  score++;
  goals.floor(perfect);
  persist();
  updateStats();
  sound(perfect);
  axis = axis === 'x' ? 'z' : 'x';
  spawn();
}

function resize() {
  const bounds = canvas.getBoundingClientRect();
  width = bounds.width;
  height = bounds.height;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}
new ResizeObserver(resize).observe(canvas);
function clipOutline(points, coordinate, boundary, less) {
  const output = [];
  const inside = point => less ? point[coordinate] <= boundary : point[coordinate] >= boundary;
  for (let i = 0; i < points.length; i++) {
    const from = points[i];
    const to = points[(i + 1) % points.length];
    const fromInside = inside(from);
    const toInside = inside(to);
    if (fromInside) output.push([...from]);
    if (fromInside !== toInside) {
      const t = (boundary - from[coordinate]) / (to[coordinate] - from[coordinate]);
      output.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]);
    }
  }
  return output;
}
function face(points, color) {
  ctx.beginPath();
  points.forEach(([x,y], index) => index ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}
function blockShape(block, baseX, baseY, scale, fall = null) {
  const age = fall?.age || 0;
  const spin = age * (fall?.direction || 0) * 1.8;
  const positionX = block.x + (fall?.axis === 'x' ? age * fall.direction * 1.4 : 0);
  const positionZ = block.z + (fall?.axis === 'z' ? age * fall.direction * 1.4 : 0);
  const elevation = block.level * .22 - camera - (age * age * 5 - age * .3);
  const project = ([x,z], lower) => {
    const rotatedX = x * Math.cos(spin) - z * Math.sin(spin);
    const rotatedZ = x * Math.sin(spin) + z * Math.cos(spin);
    const tilt = Math.sin(age * 2.4) * rotatedX;
    return [baseX + viewX(positionX + rotatedX, positionZ + rotatedZ) * scale,
      baseY + viewDepth(positionX + rotatedX, positionZ + rotatedZ) * scale * .47 -
        (elevation + tilt - lower) * scale];
  };
  const outline = block.visualOutline || block.outline;
  const top = outline.map(point => project(point, 0));
  const bottom = outline.map(point => project(point, .22));
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, (1.8 - age) / .3));
  // Fill each continuous visible side once, avoiding antialiased seams
  // between the small faces of curved pieces and their falling fragments.
  const rgb = block.color.match(/[a-f0-9]{2}/gi).map(channel => Math.round(parseInt(channel,16)*.68));
  const dark = save.theme === 'dark';
  const sideColor = dark ? '#030409' : 'rgb(' + rgb.join(',') + ')';
  const visible = top.map((point, i) => top[(i + 1) % top.length][0] < point[0]);
  const start = visible.findIndex(value => !value);
  let chain = [];
  const fillSide = () => {
    if (chain.length > 1) face([
      ...chain.map(i => top[i]), ...chain.slice().reverse().map(i => bottom[i])
    ], sideColor);
    chain = [];
  };
  for (let step = 1; step <= top.length; step++) {
    const i = (start + step) % top.length;
    if (visible[i]) {
      if (!chain.length) chain.push(i);
      chain.push((i + 1) % top.length);
    } else fillSide();
  }
  fillSide();
  face(top, dark ? '#080911' : block.color);
  if (dark) {
    visible.forEach((show,i) => {
      if (!show) return;
      const j = (i+1) % top.length;
      ctx.moveTo(...top[i]);
      ctx.lineTo(...bottom[i]);
      ctx.lineTo(...bottom[j]);
      ctx.lineTo(...top[j]);
    });
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ctx.shadowColor = block.color;
    ctx.shadowBlur = Math.min(14, scale * .17);
    ctx.lineWidth = Math.max(1.6, Math.min(3, scale * .04));
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ffffff88';
    ctx.lineWidth = .65;
  } else {
    ctx.strokeStyle = '#ffffff22';
    ctx.lineWidth = .7;
  }
  ctx.stroke();
  ctx.restore();
}
function drawFragment(fragment, baseX, baseY, scale) {
  blockShape(fragment.original, baseX, baseY, scale, fragment);
}

function frame(time) {
  tickClock();
  const dt = Math.min((time - previousTime) / 1000 || 0, 0.25);
  previousTime = time;
  const paused = document.hidden || Boolean(document.querySelector('dialog[open]'));
  if (!paused) {
    fragments.forEach(fragment => { fragment.age += dt; });
    fragments = fragments.filter(fragment => fragment.age < 1.8);
  }
  if (!paused && (state === 'playing' || state === 'home')) {
    phase += movementDirection * dt * 1.5 * difficultySpeed();
    if (save.mode === 'rotation') angle = (angle + dt * Math.PI / 12) % (2 * Math.PI);
    while (phase > 1 || phase < -1) {
      if (phase > 1) { phase = 2 - phase; movementDirection = -1; }
      else { phase = -2 - phase; movementDirection = 1; }
    }
    current[axis] = blocks[blocks.length - 1][axis] + phase * travelDistance;
  }
  if (!paused) {
    growth = growth.filter(animation => {
      animation.age += dt;
      const progress = Math.min(1, animation.age / animation.duration);
      if (progress === 1) { delete animation.block.visualOutline; return false; }
      animation.block.visualOutline = animation.from.map(([x,z], i) => [
        x + (animation.to[i][0] - x) * progress,
        z + (animation.to[i][1] - z) * progress
      ]);
      return true;
    });
  }
  if (!paused && state === 'ending') {
    endingTime += dt;
    if (endingTime >= 1.35) {
      display('results');
      $('replay').focus({preventScroll:true});
    }
  }
  const finished = state === 'results' || state === 'ending';
  const targetCamera = finished ? blocks[0].level * .22 : Math.max(0, (blocks[blocks.length - 1].level - 5) * .22);
  if (!paused) {
    perfectPulses.forEach(pulse => { pulse.age += dt; });
    perfectPulses = perfectPulses.filter(pulse => pulse.age < 1);
  }
  camera += (targetCamera - camera) * Math.min(1, dt * 5);
  // Keep the camera within one floor even when many pieces land per second.
  if (!finished) camera = Math.max(camera, targetCamera - .22);
  ctx.clearRect(0, 0, width, height);
  rightX = Math.cos(angle) - Math.sin(angle);
  rightZ = -Math.cos(angle) - Math.sin(angle);
  const landscape = height < 560 && width >= 600;
  const baseX = width * (landscape ? .70 : .5);
  // On phones, let incoming pieces enter from the edges while keeping the tower in view.
  const phone = width <= 600 || (landscape && width <= 960);
  const topBlock = blocks[blocks.length - 1];
  const towerExtent = Math.max(...blocks.flatMap(block => block.outline.map(([x,z]) => Math.abs(viewX(block.x + x, block.z + z)))));
  // Reserve the full orbit so the zoom stays steady during rotation.
  const movingExtent = save.mode === 'rotation'
    ? Math.SQRT2 * (travelDistance + Math.max(...current.outline.map(([x,z]) => Math.hypot(topBlock.x+x,topBlock.z+z))))
    : Math.abs(topBlock.x - topBlock.z) + travelDistance +
    Math.max(...current.outline.map(([x,z]) => Math.abs(x-z)));
  const fitScale = (Math.min(baseX, width-baseX) - 16) / Math.max(towerExtent, finished || phone ? 0 : movingExtent, 1);
  let scale = Math.min(width * (landscape ? .09 : .16), height * .11, 92, fitScale) * (finished ? Math.min(1, 13 / blocks.length) : 1);
  if (phone && !finished) {
    const verticalLimit = landscape ? .137 : state === 'home' ? .113 : .102;
    scale = Math.min(width * .145, height * verticalLimit, fitScale);
  }
  let baseY = height * (finished ? .70 : landscape ? .67 : width <= 600 ? (state === 'playing' ? .67 : .60) : height < 650 ? .58 : .64);
  ctx.save();
  if (state === 'playing') {
    const hud = document.querySelector('.score').getBoundingClientRect();
    const edge = (landscape && hud.right < baseX - scale * 2 ? 80 : hud.bottom + 12) - canvas.getBoundingClientRect().top;
    const depth = Math.max(...current.outline.map(([x,z]) => Math.SQRT2 * Math.hypot(x,z)));
    const offset = (current.level*.22-camera) + .47 * (depth + travelDistance * (save.mode==='rotation'?Math.SQRT2:1) - viewDepth(topBlock.x,topBlock.z));
    const room = Math.max(1,height-edge);
    scale = Math.min(scale,room/Math.max(1,offset+1.25));
    baseY = Math.max(baseY,edge+offset*scale);
    ctx.beginPath();
    ctx.rect(0,edge,width,room);
    ctx.clip();
  }

  if (state === 'results') {
    const canvasTop = canvas.getBoundingClientRect().top;
    const statsBottom = $('results').querySelector('.stats').getBoundingClientRect().bottom - canvasTop;
    const replayTop = $('replay').getBoundingClientRect().top - canvasTop;
    const regionTop = landscape ? 88 : statsBottom + 20;
    const regionBottom = landscape ? height - 24 : replayTop - 20;
    const projectedY = blocks.flatMap(block => block.outline.flatMap(([x,z]) => {
      const top = viewDepth(block.x + x, block.z + z) * .47 - (block.level * .22 - camera);
      return [top, top + .22];
    }));
    const minY = Math.min(...projectedY), maxY = Math.max(...projectedY);
    scale = Math.min(scale, Math.max(1, regionBottom-regionTop) / Math.max(.01, maxY-minY));
    baseY = (regionTop + regionBottom) / 2 - (minY + maxY) * scale / 2;
  }
  blocks.forEach(block => blockShape(block, baseX, baseY, scale));
  fragments.forEach(fragment => drawFragment(fragment, baseX, baseY, scale));
  for (const pulse of perfectPulses) {
    const perfectPulse = 1 - pulse.age;
    const top = pulse.block;
    const x = baseX + viewX(top.x,top.z) * scale;
    const y = baseY + viewDepth(top.x,top.z) * scale * .47 - (top.level * 0.22 - camera) * scale;
    const expansion = 1 + (pulse.expands ? pulse.age * .55 : 0);
    ctx.beginPath();
    top.outline.forEach(([px,pz], index) => {
      const sx = x + viewX(px,pz)*scale*expansion;
      const sy = y + viewDepth(px,pz)*scale*.47*expansion;
      index ? ctx.lineTo(sx,sy) : ctx.moveTo(sx,sy);
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(190,255,255,' + perfectPulse + ')';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 12 * perfectPulse;
    ctx.stroke();
    ctx.shadowBlur = 0;
    for (let i=0;i<8;i++) {
      const angle=i/8*Math.PI*2;
      const distance=(1-perfectPulse)*60+18;
      ctx.fillStyle='rgba(190,255,255,'+perfectPulse+')';
      ctx.fillRect(x+Math.cos(angle)*distance,y+Math.sin(angle)*distance*.5-(1-perfectPulse)*25,3,3);
    }
  }
  if (!finished) blockShape(current, baseX, baseY, scale);
  ctx.restore();
  requestAnimationFrame(frame);
}

$('replay').onclick = () => start();
function interactWithTower() {
  if (document.querySelector('dialog[open]')) return;
  if (state === 'home') start(false);
  drop();
}
canvas.addEventListener('pointerdown', event => {
  if (event.isPrimary && event.button === 0) { event.preventDefault(); interactWithTower(); }
});
document.addEventListener('keydown', event => {
  if (event.target.closest?.('#account')) return;
  if (!['Space', 'F1'].includes(event.code)) return;
  if (event.code === 'F1') event.preventDefault();
  if (!['home', 'playing'].includes(state) || document.querySelector('dialog[open]')) return;
  if (/^(BUTTON|INPUT|A)$/.test(document.activeElement.tagName)) return;
  event.preventDefault();
  if (!event.repeat) interactWithTower();
});
$('home-button').onclick = () => { resetTower(); display('home'); canvas.focus({preventScroll:true}); };
function showUpgrades(pending = '') {
  const scroll = $('upgrade-list').scrollTop;
  $('balance').textContent = '◆ ' + save.gems.toLocaleString('es-ES');
  $('upgrade-list').replaceChildren();
  for (const [key,item] of Object.entries(upgrades)) {
    const level = save[key], price = item.prices[level];
    const section = document.createElement('section');
    section.innerHTML = '<h3>'+item.name+'<small>Nivel '+level+' / 3</small></h3><p>'+item.effect+'</p>';
    const track = document.createElement('div');
    track.className = 'levels';
    item.prices.forEach((cost,i)=>{
      const part = document.createElement('span');
      part.className = i < level ? 'owned' : '';
      part.textContent = '+' + item.values[i] + (item.gems ? ' ◆' : ' %');
      track.append(part);
    });
    const button = document.createElement('button');
    button.setAttribute('aria-label',item.name + (price ? (pending === key ? ' · Confirmar ' : ' · Comprar ') + price + ' diamantes' : ' · Nivel máximo'));
    button.disabled = !price || save.gems < price;
    button.className = button.disabled ? '' : 'primary';
    button.textContent = !price ? 'Nivel máximo' :
      (pending === key ? 'Confirmar' : 'Subir al nivel '+(level+1))+' · '+price+' ◆';
    button.onclick = () => {
      if (!price || save.gems < price || save[key] !== level) return;
      if (pending !== key) {
        $('purchase-note').textContent = 'Compra permanente para todos los modos.';
        showUpgrades(key);
        return;
      }
      save.gems -= price;
      save[key]++;
      persist();
      window.flushCloud?.();
      playEffect('coin');
      $('purchase-note').textContent = item.name+' · Nivel '+save[key]+' desbloqueado';
      showUpgrades();
    };
    section.append(track,button);
    $('upgrade-list').append(section);
  }
  $('upgrade-list').scrollTop = scroll;
}
$('wallet').onclick = () => {
  $('purchase-note').textContent = 'Mejoras permanentes para todos los modos.';
  showUpgrades();
  $('upgrades').showModal();
};
$('upgrades').onclose = () => canvas.focus({preventScroll:true});
$('settings-button').onclick = () => $('settings').showModal();
$('styles-button').onclick = () => { renderShop(); $('shop').showModal(); };
document.querySelectorAll('.close').forEach(button => button.onclick = () => button.closest('dialog').close());
const themeButtons = document.querySelectorAll('[data-theme]');
function updateTheme() {
  for (const button of themeButtons) button.setAttribute('aria-pressed',button.dataset.theme === save.theme);
}
for (const button of themeButtons) button.onclick = () => {
  save.theme = button.dataset.theme;
  updateTheme();
  persist();
};
updateTheme();
$('sound').checked = save.sound;
function updateVolume() {
  $('volume').value = save.volume;
  $('volume').disabled = !save.sound;
  $('volume-value').textContent = save.volume + ' %';
  $('volume').setAttribute('aria-valuetext', save.volume + ' por ciento');
}
updateVolume();
$('volume').oninput = () => { save.volume = Number($('volume').value); updateVolume(); persist(); };
$('volume').onchange = () => sound();
$('motion').checked = save.motion && !reducedMotion;
document.body.classList.toggle('still', !$('motion').checked);
$('sound').onchange = () => { save.sound = $('sound').checked; updateVolume(); persist(); sound(); };
$('motion').onchange = () => {
  save.motion = $('motion').checked;
  document.body.classList.toggle('still', !save.motion);
  persist();
};
function renderShop() {
  const list = $('style-list');
  list.replaceChildren();
  for (const [id,name] of Object.entries(modes)) {
    const button = document.createElement('button');
    button.className = 'mode-card ' + id;
    button.setAttribute('aria-pressed', save.mode === id);
    const [description,accent,path] = modeDetails[id];
    button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="'+accent+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>' +
      '<span>'+name+'<small>'+description+'</small></span><b aria-hidden="true">✓</b>';
    button.onclick = () => {
      save.mode = id;
      persist();
      resetTower();
      $('shop').close();
    };
    list.append(button);
  }
}

for (let i = 0; i < 32; i++) {
  const mote = document.createElement('i');
  mote.style.cssText = 'left:' + (i * 37.7 % 100) + '%;top:' + (i * 23.3 % 100) + '%;--color:' +
    (i % 2 ? '#ee31fa' : '#00eaff') + ';--time:' + (8 + i % 9) + 's;animation-delay:-' + (i % 13) + 's';
  $('motes').append(mote);
}
let installPrompt;
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isAppleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function updateInstallControls() {
  const installed = isInstalled() || window.launcher?.preview;
  $('install').hidden = installed || !installPrompt;
  $('install-help').hidden = installed || Boolean(installPrompt);
  $('install-help').textContent = isAppleMobile
    ? 'Para instalarlo, abre Compartir y elige Añadir a pantalla de inicio.'
    : 'Puedes instalar el juego desde el menú de tu navegador, si está disponible.';
}
updateInstallControls();
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  updateInstallControls();
});
$('install').onclick = async () => {
  if (!installPrompt) return;
  await installPrompt.prompt();
  installPrompt = null;
  updateInstallControls();
};
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  $('install').hidden = true;
  $('install-help').hidden = true;
});
let updatePending = false;
let updateReloading = false;
function applyWebUpdate() {
 if (!updatePending || updateReloading || state === 'playing' || state === 'ending') return;
 updateReloading = true;
 location.reload();
}
if ('serviceWorker' in navigator && ['https:', 'http:'].includes(location.protocol)) {
 navigator.serviceWorker.addEventListener('controllerchange', () => {
  updatePending = true;
  applyWebUpdate();
 });
 window.addEventListener('load', async () => {
  try {
   const registration = await navigator.serviceWorker.register('./sw.js', {updateViaCache:'none'});
   await registration.update();
  } catch { /* Offline play uses the installed cache. */ }
 });
}
$('refresh-game').onclick = async () => {
 const button = $('refresh-game');
 button.disabled = true;
 button.textContent = 'Actualizando…';
 try {
  persist();
  if (['https:', 'http:'].includes(location.protocol)) {
   await fetch('./index.html', {cache:'no-store'}).then(response => {if (!response.ok) throw Error();});
   const registrations = await navigator.serviceWorker?.getRegistrations() || [];
   const scope = new URL('./', location.href).href;
   await Promise.all(registrations.filter(r => r.scope === scope).map(r => r.unregister()));
   if ('caches' in window) await Promise.all((await caches.keys()).filter(k=>k.startsWith('saint-stack-')).map(k=>caches.delete(k)));
  }
  location.reload();
 } catch {
  button.disabled = false;
  button.textContent = 'Actualizar juego';
  notify('Necesitas conexión para actualizar. Tu progreso está guardado.');
 }
};

document.addEventListener('visibilitychange', () => { previousTime = performance.now(); });
const goals = createGoals();
window.setupAccount?.();
persist();
resetTower();
resize();
requestAnimationFrame(frame);
