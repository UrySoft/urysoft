(() => {
  'use strict';
  const player = document.getElementById('foldery-promo-video');
  const label = document.getElementById('foldery-promo-title');
  const fallback = document.getElementById('foldery-promo-fallback');
  const open = document.getElementById('foldery-promo-direct');
  const start = document.getElementById('foldery-promo-play');
  if (!player || !label || !fallback || !open || !start) return;

  const copies = {
    ca: ['Foldery en acció', 'Obre el vídeo de Foldery', 'Reprodueix el vídeo de Foldery'],
    es: ['Foldery en acción', 'Abrir el vídeo de Foldery', 'Reproducir el vídeo de Foldery'],
    en: ['See Foldery in action', 'Open the Foldery video', 'Play the Foldery video']
  };
  const path = '/assets/apps/foldery/video/';
  let selected, video;
  function sync() {
    const current = document.documentElement.lang.toLowerCase().split('-')[0];
    const lang = Object.hasOwn(copies, current) ? current : 'en';
    if (lang === selected) return;
    selected = lang;
    video = path + 'foldery-' + lang + '-v1.mp4';
    const [title, direct, play] = copies[lang];
    label.textContent = title;
    fallback.textContent = open.textContent = direct;
    start.setAttribute('aria-label', play);
    player.lang = lang;
    fallback.href = open.href = video;
    player.poster = path + 'poster-' + lang + '-v1.webp';
    if (player.hasAttribute('src')) {
      player.pause();
      player.removeAttribute('src');
      player.load();
    }
    player.controls = false;
    start.hidden = false;
    open.hidden = true;
  }
  start.addEventListener('click', () => {
    const requested = video;
    player.controls = true;
    start.hidden = true;
    player.src = requested;
    player.play().catch(() => {
      if (requested === video && player.getAttribute('src') === requested) open.hidden = false;
    });
  });
  player.addEventListener('error', () => {
    if (player.hasAttribute('src')) open.hidden = false;
  });
  sync();
  new MutationObserver(sync).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['lang']
  });
})();
