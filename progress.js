'use strict';

function validateProgressFile(text) {
  const file = JSON.parse(text);
  if (file.app !== 'SaintStack' || file.version !== 1 || !file.progress) throw Error('Formato no válido');
  const value = file.progress;
  if (!Number.isSafeInteger(value.gems) || value.gems < 0 ||
      !Number.isSafeInteger(value.best) || value.best < 0 || !Array.isArray(value.unlocked) ||
      value.unlocked.some(id => !styles.some(style => style.id === id))) throw Error('Progreso no válido');
  const unlocked = [...new Set(['square', ...value.unlocked])];
  return { ...save, gems: value.gems, best: value.best, unlocked,
    style: unlocked.includes(value.style) ? value.style : 'square' };
}
$('export-progress').onclick = async () => {
  persist();
  const data = JSON.stringify({app:'SaintStack',version:1,exportedAt:new Date().toISOString(),progress:save}, null, 2);
  const file = new File([data], 'SaintStack-progreso.json', {type:'application/json'});
  try {
    if (navigator.canShare?.({files:[file]})) {
      await navigator.share({files:[file],title:'Progreso de SaintStack'});
    } else {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }
  } catch (error) {
    if (error.name !== 'AbortError') notify('No se pudo exportar la copia. Inténtalo otra vez.');
  }
};
$('import-progress').onclick = () => $('progress-file').click();
$('progress-file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 100000) throw Error('Archivo demasiado grande');
    const imported = validateProgressFile(await file.text());
    if (!confirm(`Esta copia contiene ${imported.gems} diamantes y récord ${imported.best}. Sustituirá el progreso actual (${save.gems} diamantes y récord ${save.best}). ¿Restaurarla?`)) return;
    save = imported;
    persist();
    document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
    resetTower();
    display('home');
    notify('Progreso restaurado.');
  } catch { notify('La copia no es válida. Tu progreso no se ha cambiado.'); }
};
function updateViewportHeight() {
  document.documentElement.style.setProperty('--viewport-height', (window.visualViewport?.height || innerHeight) + 'px');
}
updateViewportHeight();
window.visualViewport?.addEventListener('resize', updateViewportHeight);
window.addEventListener('resize', updateViewportHeight);
document.addEventListener('pointerdown', () => {
  navigator.storage?.persist?.().catch(() => {});
}, {once:true});
