'use strict';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const storageKey = 'saint-stack-web-v1';
const styles = [
  { id: 'neon', name: 'Neón', price: 0, colors: ['#20cfdf', '#428cf3', '#9660ed', '#df48cc'] },
  { id: 'aurora', name: 'Aurora', price: 150, colors: ['#69e7cd', '#57bfe5', '#8985ff', '#cea1f4'] },
  { id: 'galaxy', name: 'Galáctico', price: 250, colors: ['#8974ec', '#b25de8', '#e561c5', '#6963dd'] },
  { id: 'gold', name: 'Ámbar', price: 250, colors: ['#f3bf63', '#ef9961', '#ec7791', '#d975bf'] }
];
let save = { best: 0, gems: 0, unlocked: ['neon'], style: 'neon', sound: true, motion: true };
try {
  const stored = JSON.parse(localStorage.getItem(storageKey));
  if (stored) {
    for (const key of ['best', 'gems']) {
      if (Number.isFinite(stored[key]) && stored[key] >= 0) save[key] = Math.floor(stored[key]);
    }
    save.unlocked = ['neon', ...styles.filter(s => stored.unlocked?.includes(s.id)).map(s => s.id)];
    if (save.unlocked.includes(stored.style)) save.style = stored.style;
    for (const key of ['sound', 'motion']) if (typeof stored[key] === 'boolean') save[key] = stored[key];
  }
} catch { /* A fresh profile also works when storage is unavailable. */ }

let storageNoticeShown = false;
function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify(save)); }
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
let phase = -Math.PI / 2;
let axis = 'x';
let previousTime = 0;
let width = 0;
let height = 0;
let camera = 0;
let audio;
let noticeTimer;
let perfectPulse = 0;
let fragments = [];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function notify(message) {
  $('notice').textContent = message;
  $('notice').classList.add('visible');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => $('notice').classList.remove('visible'), 2600);
}
function sound(perfect = false) {
  if (!save.sound) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = perfect ? 660 + Math.min(combo, 10) * 55 : 330;
    gain.gain.setValueAtTime(0.055, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.16);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + 0.17);
  } catch { /* Gameplay remains available without audio. */ }
}
function color(index) {
  const palette = styles.find(s => s.id === save.style).colors;
  return palette[index % palette.length];
}
function resetTower() {
  blocks = Array.from({ length: 5 }, (_, i) => ({ x: 0, z: 0, w: 2, d: 2, level: i, color: color(i) }));
  score = combo = earned = 0;
  perfectPulse = 0;
  fragments = [];
  axis = 'x';
  camera = 0;
  spawn();
}
function spawn() {
  const top = blocks[blocks.length - 1];
  current = { ...top, level: top.level + 1, color: color(score + 5) };
  phase = -Math.PI / 2;
  current[axis] = top[axis] - 2.8;
}
function display(next) {
  state = next;
  $('home').hidden = next !== 'home';
  $('playing').hidden = next !== 'playing';
  $('results').hidden = next !== 'results';
}
function start() {
  resetTower();
  $('score').textContent = '0';
  $('combo').textContent = '';
  display('playing');
  sound();
}
function end() {
  save.best = Math.max(save.best, score);
  persist();
  $('result-score').textContent = score;
  $('result-best').textContent = save.best;
  $('earned').textContent = earned;
  display('results');
  $('replay').focus({ preventScroll: true });
}
function drop() {
  if (state !== 'playing' || document.querySelector('dialog[open]')) return;
  const top = blocks[blocks.length - 1];
  const dimension = axis === 'x' ? 'w' : 'd';
  const delta = current[axis] - top[axis];
  const perfect = Math.abs(delta) < 0.075;
  const overlap = top[dimension] - Math.abs(delta);
  if (overlap <= 0) {
    fragments.push({ original: { ...current }, kept: null, age: 0, direction: Math.sign(delta), axis });
    end();
    return;
  }
  if (perfect) {
    current[axis] = top[axis];
    combo++;
    const reward = Math.floor(combo / 3);
    save.gems += reward;
    earned += reward;
    const grows = combo >= 5 && current.w < 2;
    if (combo >= 5) {
      current.w = Math.min(2, current.w + 0.08);
      current.d = Math.min(2, current.d + 0.08);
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
    perfectPulse = 1;
    persist();
  } else {
    const original = { ...current };
    combo = 0;
    current.w = overlap;
    current.d = overlap;
    current[axis] = top[axis] + delta / 2;
    fragments.push({ original, kept: { ...current }, age: 0, direction: Math.sign(delta), axis });
    $('combo').textContent = '';
  }
  blocks.push({ ...current });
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
function blockShape(block, baseX, baseY, scale) {
  const x = baseX + (block.x - block.z) * scale;
  const y = baseY + (block.x + block.z) * scale * 0.30 - (block.level * 0.22 - camera) * scale;
  const radius = block.w * scale;
  const depth = scale * 0.22;
  const verticalRadius = radius * 0.42;
  ctx.beginPath();
  ctx.ellipse(x, y + depth, radius, verticalRadius, 0, 0, Math.PI);
  ctx.lineTo(x - radius, y);
  ctx.ellipse(x, y, radius, verticalRadius, 0, Math.PI, 0, true);
  ctx.closePath();
  ctx.fillStyle = block.color;
  ctx.fill();
  ctx.fillStyle = '#00000050';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y, radius, verticalRadius, 0, 0, Math.PI * 2);
  ctx.fillStyle = block.color;
  ctx.fill();
  ctx.strokeStyle = '#ffffff22';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawFragment(fragment, baseX, baseY, scale) {
  const { original, kept, age, direction } = fragment;
  const screenDirection = direction * (fragment.axis === 'x' ? 1 : -1);
  const x = baseX + (original.x - original.z) * scale + screenDirection * age * scale * 1.3;
  const y = baseY + (original.x + original.z) * scale * .30 -
    (original.level * .22 - camera) * scale + (age * age * 6 - age * .45) * scale;
  const radius = original.w * scale;
  const cutX = kept ? ((kept.x - kept.z) - (original.x - original.z)) * scale : 0;
  const cutY = kept ? ((kept.x + kept.z) - (original.x + original.z)) * scale * .30 : 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(screenDirection * age * .85);
  ctx.globalAlpha = Math.min(1, Math.max(0, (1.4 - age) / .4));
  // The cutout follows the retained disc, leaving the detached curved segment.
  const drawFace = (offset, fill) => {
    ctx.beginPath();
    ctx.ellipse(0, offset, radius, radius * .42, 0, 0, Math.PI * 2);
    if (kept) {
      ctx.moveTo(cutX + kept.w * scale, cutY + offset);
      ctx.ellipse(cutX, cutY + offset, kept.w * scale, kept.w * scale * .42, 0, 0, Math.PI * 2);
    }
    ctx.fillStyle = fill;
    ctx.fill('evenodd');
  };
  drawFace(scale * .22, original.color);
  drawFace(scale * .22, '#00000066');
  drawFace(0, original.color);
  ctx.restore();
}

function frame(time) {
  const dt = Math.min((time - previousTime) / 1000 || 0, 0.04);
  previousTime = time;
  const paused = document.hidden || Boolean(document.querySelector('dialog[open]'));
  if (!paused) {
    fragments.forEach(fragment => { fragment.age += dt; });
    fragments = fragments.filter(fragment => fragment.age < 1.4);
  }
  if (!paused && (state === 'playing' || state === 'home')) {
    phase += dt * (state === 'home' ? 0.45 : Math.min(1.2 + score * 0.025, 2.5));
    current[axis] = blocks[blocks.length - 1][axis] + Math.sin(phase) * 2.8;
  }
  const targetCamera = Math.max(0, (blocks[blocks.length - 1].level - 5) * 0.22);
  perfectPulse = Math.max(0, perfectPulse - dt * 1.8);
  camera += (targetCamera - camera) * Math.min(1, dt * 5);
  ctx.clearRect(0, 0, width, height);
  const landscape = height < 560 && width >= 600;
  const scale = Math.min(width * (landscape ? 0.075 : 0.12), height * 0.085, 66);
  const baseX = width * (landscape ? 0.70 : 0.5);
  const baseY = height * (landscape ? 0.67 : height < 650 ? 0.58 : 0.64);
  blocks.forEach(block => blockShape(block, baseX, baseY, scale));
  fragments.forEach(fragment => drawFragment(fragment, baseX, baseY, scale));
  if (perfectPulse > 0) {
    const top = blocks[blocks.length - 1];
    const x = baseX + (top.x - top.z) * scale;
    const y = baseY + (top.x + top.z) * scale * 0.30 - (top.level * 0.22 - camera) * scale;
    const radius = top.w * scale + (1 - perfectPulse) * 26;
    ctx.beginPath();
    ctx.ellipse(x, y, radius, radius * .42, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(170,255,255,' + perfectPulse + ')';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  if (state !== 'results') blockShape(current, baseX, baseY, scale);
  requestAnimationFrame(frame);
}

$('play').onclick = start;
$('replay').onclick = start;
$('drop').onclick = drop;
canvas.addEventListener('pointerdown', event => {
  if (event.isPrimary && event.button === 0) { event.preventDefault(); drop(); }
});
document.addEventListener('keydown', event => {
  if (event.code !== 'Space' || event.repeat || /BUTTON|INPUT|A/.test(document.activeElement.tagName)) return;
  if (state === 'playing') { event.preventDefault(); drop(); }
});
$('home-button').onclick = () => { resetTower(); display('home'); $('play').focus(); };
$('settings-button').onclick = () => $('settings').showModal();
$('styles-button').onclick = () => { renderShop(); $('shop').showModal(); };
document.querySelectorAll('.close').forEach(button => button.onclick = () => button.closest('dialog').close());
$('sound').checked = save.sound;
$('motion').checked = save.motion && !reducedMotion;
document.body.classList.toggle('still', !$('motion').checked);
$('sound').onchange = () => { save.sound = $('sound').checked; persist(); sound(); };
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
    swatch.className = 'swatch';
    swatch.style.setProperty('--swatch', 'linear-gradient(135deg,' + style.colors[0] + ',' + style.colors[2] + ')');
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
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  $('install').hidden = false;
});
$('install').onclick = async () => {
  if (!installPrompt) return;
  await installPrompt.prompt();
  installPrompt = null;
  $('install').hidden = true;
};
window.addEventListener('appinstalled', () => { $('install').hidden = true; });
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {
    notify('El modo sin conexión estará disponible cuando se pueda guardar el juego.');
  }));
}
document.addEventListener('visibilitychange', () => { previousTime = performance.now(); });
persist();
resetTower();
resize();
requestAnimationFrame(frame);
