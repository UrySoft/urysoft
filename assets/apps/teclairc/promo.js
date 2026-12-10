(() => {
  'use strict';
  const player = document.getElementById('tecla-promo-video');
  const label = document.getElementById('tecla-promo-title');
  const fallback = document.getElementById('tecla-promo-fallback');
  const open = document.getElementById('tecla-promo-direct');
  const start = document.getElementById('tecla-promo-play');
  if (!player || !label || !fallback || !open || !start) return;

  const copies = {
    ca: ['TeclaIRC en acció', 'Obre el vídeo de TeclaIRC', 'Reprodueix el vídeo de TeclaIRC'],
    es: ['TeclaIRC en acción', 'Abrir el vídeo de TeclaIRC', 'Reproducir el vídeo de TeclaIRC'],
    en: ['See TeclaIRC in action', 'Open the TeclaIRC video', 'Play the TeclaIRC video']
  };
  const path = '/assets/apps/teclairc/video/';
  let selected, video;
  function sync() {
    const current = document.documentElement.lang.toLowerCase().split('-')[0];
    const lang = Object.hasOwn(copies, current) ? current : 'en';
    if (lang === selected) return;
    selected = lang;
    video = path + 'TeclaIRC-Demo-' + lang.toUpperCase() + '.mp4';
    const [title, direct, play] = copies[lang];
    label.textContent = title;
    fallback.textContent = open.textContent = direct;
    start.setAttribute('aria-label', play);
    player.lang = lang;
    fallback.href = open.href = video;
    player.poster = path + 'TeclaIRC-Poster-' + lang.toUpperCase() + '.webp';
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



