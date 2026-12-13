'use strict';

for (const eventName of ['contextmenu', 'selectstart', 'dragstart', 'copy', 'cut']) {
  document.addEventListener(eventName, event => event.preventDefault());
}

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const storageKey = 'saint-stack-web-v1';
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
const styles = [
  { id: 'square', name: 'Cuadrado', price: 0, stage: 1 },
  { id: 'circle', name: 'Círculo', price: 150, stage: 0 },
  { id: 'pentagon', name: 'Pentágono', price: 250, stage: 3 },
  { id: 'triangle', name: 'Triángulo', price: 350, stage: 2 },
  { id: 'star', name: 'Estrella', price: 500, stage: 4 }
];
let save = { best: 0, gems: 0, unlocked: ['square'], style: 'square', sound: true, volume: 100, motion: true };
try {
  const stored = readProgress();
  if (stored) {
    for (const key of ['best', 'gems']) {
      if (Number.isFinite(stored[key]) && stored[key] >= 0) save[key] = Math.floor(stored[key]);
    }
    const owned = Array.isArray(stored.unlocked) ? stored.unlocked : [];
    save.unlocked = [...new Set(['square', ...styles.filter(s => owned.includes(s.id)).map(s => s.id)])];
    // Refund the retired color purchases once when migrating to the shape catalog.
    const retiredPrices = { aurora: 150, galaxy: 250, gold: 250 };
    for (const id of new Set(owned)) save.gems += retiredPrices[id] || 0;
    if (save.unlocked.includes(stored.style)) save.style = stored.style;
    for (const key of ['sound', 'motion']) if (typeof stored[key] === 'boolean') save[key] = stored[key];
    if (Number.isFinite(stored.volume)) save.volume = Math.max(0, Math.min(100, stored.volume));
  }
} catch { /* A fresh profile also works when storage is unavailable. */ }

if (window.launcher?.preview) {
  save.unlocked = styles.map(style => style.id);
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
  $('gems').textContent = save.gems;
  $('home-best').textContent = save.best;
}

let state = 'home';
let blocks = [];
let current;
let score = 0;
let combo = 0;
let earned = 0;
let phase = -1;
let movementDirection = 1;
const travelDistance = 3.5 * (2 / 3);
function difficultySpeed() { return 1 + score / 180 + combo / 30; }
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
let stage = 0;
const stageNames = ['Círculo', 'Cuadrado', 'Triángulo', 'Pentágono', 'Estrella'];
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
  stage = styles.find(style => style.id === save.style).stage;
  const outline = stageOutline(stage, 2, 2);
  const xs = outline.map(point=>point[0]), zs = outline.map(point=>point[1]);
  const w = Math.max(...xs)-Math.min(...xs), d = Math.max(...zs)-Math.min(...zs);
  blocks = Array.from({ length: 5 }, (_, i) => ({ x: 0, z: 0, w, d, level: i, color: color(i), outline: outline.map(point=>[...point]) }));
  score = combo = earned = 0;
  perfectPulses = [];
  fragments = [];
  growth = [];
  endingTime = 0;
  axis = 'z';
  camera = 0;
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
  $('score').textContent = '0';
  $('stage').textContent = stageNames[stage];
  $('combo').textContent = '';
  display('playing');
  canvas.focus({preventScroll:true});
}
function end() {
  playEffect('gameover');
  save.best = Math.max(save.best, score);
  persist();
  $('result-score').textContent = score;
  $('result-best').textContent = save.best;
  $('earned').textContent = earned;
  clearTimeout(noticeTimer);
  $('notice').classList.remove('visible');
  state = 'ending';
  endingTime = 0;
  $('playing').hidden = true;
}
function drop() {
  if (state !== 'playing' || document.querySelector('dialog[open]')) return;
  const top = blocks[blocks.length - 1];
  const dimension = axis === 'x' ? 'w' : 'd';
  const delta = current[axis] - top[axis];
  const perfect = Math.abs(delta) < 0.135 * (2 / 3);
  const overlap = top[dimension] - Math.abs(delta);
  if (overlap <= 0 && !perfect) {
    fragments.push({ original: { ...current }, kept: null, age: 0, direction: Math.sign(delta), axis });
    end();
    return;
  }
  if (perfect) {
    current[axis] = top[axis];
    const placementSpeed = difficultySpeed();
    const pulseBlock = { ...current, outline: current.outline.map(point => [...point]) };
    combo++;
    const reward = combo >= 7 ? 3 : combo >= 5 ? 2 : combo >= 3 ? 1 : 0;
    save.gems += reward;
    earned += reward;
    if (reward) playEffect('coin');
    const grows = combo >= 5 && Math.max(current.w,current.d) < 2.7 - .00001;
    if (combo >= 5) {
      const from = current.outline.map(point => [...point]);
      const factor = Math.min(1 + .2 / Math.max(current.w,current.d), 2.7 / Math.max(current.w,current.d));
      const nextWidth = current.w * factor;
      const nextDepth = current.d * factor;
      current.outline = from.map(([x,z]) => [x * nextWidth / current.w, z * nextDepth / current.d]);
      current.w = nextWidth;
      current.d = nextDepth;
      if (grows) playEffect('grow');
      if (grows) growth.push({ from, to: current.outline, age: 0, duration: .5 / placementSpeed, block: null });
    }
    $('combo').replaceChildren();
    const heading = document.createElement('strong');
    heading.textContent = '¡Perfecto!';
    const detail = document.createElement('span');
    detail.textContent = 'Racha de ' + combo +
      (reward ? ' · +' + reward + ' ◆' : ' · ' + (3 - combo) + ' para el bonus');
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
    perfectPulses.push({ block: pulseBlock, age: 0, expands: combo >= 5 });
    persist();
  } else {
    const original = { ...current };
    combo = 0;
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
    $('combo').textContent = '';
  }
  blocks.push({ ...current });
  for (const animation of growth) {
    if (!animation.block) animation.block = blocks[blocks.length - 1];
  }
  if (blocks.length > 35) blocks.shift();
  score++;
  $('score').textContent = score;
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
function circleOutline(radius) {
  return Array.from({length: 192}, (_, index) => {
    const angle = index / 192 * Math.PI * 2;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  });
}
function stageOutline(stage, w, d) {
  if (stage === 0) return circleOutline(1).map(([x,z]) => [x*w/2,z*d/2]);
  if (stage === 1) return [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]];
  const count = stage === 2 ? 3 : stage === 3 ? 5 : 10;
  const points = Array.from({length:count}, (_, index) => {
    const angle = -Math.PI * 3 / 4 + index / count * Math.PI * 2;
    const radius = stage === 4 && index % 2 ? .46 : 1;
    return [Math.cos(angle)*radius,Math.sin(angle)*radius];
  });
  const xs=points.map(p=>p[0]), zs=points.map(p=>p[1]);
  const minX=Math.min(...xs), maxX=Math.max(...xs), minZ=Math.min(...zs), maxZ=Math.max(...zs);
  const scale = Math.min(w/(maxX-minX),d/(maxZ-minZ));
  return points.map(([x,z])=>[(x-(minX+maxX)/2)*scale,(z-(minZ+maxZ)/2)*scale]);
}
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
    return [baseX + (positionX + rotatedX - positionZ - rotatedZ) * scale,
      baseY + (positionX + rotatedX + positionZ + rotatedZ) * scale * .47 -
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
  const sideColor = 'rgb(' + rgb.join(',') + ')';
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
  face(top, block.color);
  ctx.strokeStyle = '#ffffff22';
  ctx.lineWidth = .7;
  ctx.stroke();
  ctx.restore();
}
function drawFragment(fragment, baseX, baseY, scale) {
  blockShape(fragment.original, baseX, baseY, scale, fragment);
}

function frame(time) {
  const dt = Math.min((time - previousTime) / 1000 || 0, 0.25);
  previousTime = time;
  const paused = document.hidden || Boolean(document.querySelector('dialog[open]'));
  if (!paused) {
    fragments.forEach(fragment => { fragment.age += dt; });
    fragments = fragments.filter(fragment => fragment.age < 1.8);
  }
  if (!paused && (state === 'playing' || state === 'home')) {
    phase += movementDirection * dt * 1.5 * (state === 'home' ? 1 : difficultySpeed());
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
  ctx.clearRect(0, 0, width, height);
  const landscape = height < 560 && width >= 600;
  const baseX = width * (landscape ? 0.70 : 0.5);
  // Fit the whole travel path, including grown shapes, in narrow viewports.
  const topBlock = blocks[blocks.length - 1];
  const towerExtent = Math.max(...blocks.flatMap(block => block.outline.map(([x,z]) => Math.abs(block.x + x - block.z - z))));
  const movingExtent = Math.abs(topBlock.x - topBlock.z) + travelDistance +
    Math.max(...current.outline.map(([x,z]) => Math.abs(x-z)));
  const fitScale = (Math.min(baseX, width-baseX) - 16) / Math.max(towerExtent, finished ? 0 : movingExtent, 1);
  let scale = Math.min(width * (landscape ? .09 : .16), height * .11, 92, fitScale) * (finished ? Math.min(1, 13 / blocks.length) : 1);
  let baseY = height * (finished ? .70 : landscape ? .67 : width <= 600 ? .60 : height < 650 ? .58 : .64);
  if (state === 'results') {
    const canvasTop = canvas.getBoundingClientRect().top;
    const statsBottom = $('results').querySelector('.stats').getBoundingClientRect().bottom - canvasTop;
    const replayTop = $('replay').getBoundingClientRect().top - canvasTop;
    const regionTop = landscape ? 88 : statsBottom + 20;
    const regionBottom = landscape ? height - 24 : replayTop - 20;
    const projectedY = blocks.flatMap(block => block.outline.flatMap(([x,z]) => {
      const top = (block.x + x + block.z + z) * .47 - (block.level * .22 - camera);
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
    const x = baseX + (top.x - top.z) * scale;
    const y = baseY + (top.x + top.z) * scale * .47 - (top.level * 0.22 - camera) * scale;
    const expansion = 1 + (pulse.expands ? pulse.age * .55 : 0);
    ctx.beginPath();
    top.outline.forEach(([px,pz], index) => {
      const sx = x + (px-pz)*scale*expansion;
      const sy = y + (px+pz)*scale*.47*expansion;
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
  if (state !== 'results' && state !== 'ending') blockShape(current, baseX, baseY, scale);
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
  if (!['Space', 'F1'].includes(event.code)) return;
  if (event.code === 'F1') event.preventDefault();
  if (!['home', 'playing'].includes(state) || document.querySelector('dialog[open]')) return;
  if (/^(BUTTON|INPUT|A)$/.test(document.activeElement.tagName)) return;
  event.preventDefault();
  if (!event.repeat) interactWithTower();
});
$('home-button').onclick = () => { resetTower(); display('home'); canvas.focus({preventScroll:true}); };
$('settings-button').onclick = () => $('settings').showModal();
$('styles-button').onclick = () => { renderShop(); $('shop').showModal(); };
document.querySelectorAll('.close').forEach(button => button.onclick = () => button.closest('dialog').close());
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
  $('style-list').replaceChildren();
  styles.forEach(style => {
    const owned = save.unlocked.includes(style.id);
    const row = document.createElement('div');
    row.className = 'style-option';
    const swatch = document.createElement('span');
    swatch.className = 'swatch shape-' + style.id;

    const label = document.createElement('div');
    label.textContent = style.name;
    const description = document.createElement('small');
    description.textContent = owned ? 'Disponible' : style.price + ' diamantes';
    label.append(description);
    const button = document.createElement('button');
    button.textContent = save.style === style.id ? 'Elegido' : owned ? 'Elegir' : 'Desbloquear';
    button.disabled = save.style === style.id || (!owned && save.gems < style.price);
    button.onclick = () => {
      if (!save.unlocked.includes(style.id)) {
        if (save.gems < style.price) return;
        save.gems -= style.price;
        save.unlocked.push(style.id);
      }
      save.style = style.id;
      persist();
      resetTower();
      renderShop();
    };
    row.append(swatch, label, button);
    $('style-list').append(row);
  });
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
persist();
resetTower();
resize();
requestAnimationFrame(frame);

if (window.launcher?.preview) { renderShop(); $('shop').showModal(); }
