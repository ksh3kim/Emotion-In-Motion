// 페이지 전환 — 떠날 때는 고른 곳으로 빨려 들어가듯 확대되며 다음 장면의 색으로 덮이고,
// 도착하면 그 색이 가운데로 오므라들며 장면이 펼쳐집니다. (모양은 css/style.css 의 .warp)
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const LEAVE_MS = reduced ? 250 : 760;
const warp = document.querySelector('.warp');
const baseColor = document.body.style.getPropertyValue('--wc');

// 첫 장면이 그려진 뒤 부르면 덮개가 걷힘
export function arrive() {
  requestAnimationFrame(() => document.body.classList.add('ready'));
}

export function leave(href, { x = window.innerWidth / 2, y = window.innerHeight / 2, color } = {}) {
  if (document.body.classList.contains('leaving')) return;
  const s = document.body.style;
  if (warp) warp.style.transition = 'none';
  s.setProperty('--wx', `${x}px`);
  s.setProperty('--wy', `${y}px`);
  if (color) s.setProperty('--wc', color);
  if (warp) { void warp.offsetWidth; warp.style.transition = ''; }
  document.body.classList.add('leaving');
  window.dispatchEvent(new CustomEvent('eim:leave'));
  setTimeout(() => { location.href = href; }, LEAVE_MS);
}

export function bindLinks(root = document) {
  root.querySelectorAll('a[href]').forEach((a) => {
    a.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      leave(a.href, { color: a.dataset.color });
    });
  });
}

// 뒤로 가기로 돌아왔을 때 (브라우저가 저장해 둔 화면) 덮개를 다시 걷음
window.addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  document.body.classList.remove('leaving');
  document.body.style.removeProperty('--wx');
  document.body.style.removeProperty('--wy');
  if (baseColor) document.body.style.setProperty('--wc', baseColor);
});
