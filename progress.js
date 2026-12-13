'use strict';

function updateViewportHeight() {
  document.documentElement.style.setProperty('--viewport-height', (window.visualViewport?.height || innerHeight) + 'px');
}
updateViewportHeight();
window.visualViewport?.addEventListener('resize', updateViewportHeight);
window.addEventListener('resize', updateViewportHeight);
document.addEventListener('pointerdown', () => {
  navigator.storage?.persist?.().catch(() => {});
}, {once:true});
