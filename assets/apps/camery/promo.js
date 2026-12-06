(() => {
  'use strict';
  const player = document.getElementById('camery-promo-video');
  const label = document.getElementById('camery-promo-title');
  const fallback = document.getElementById('camery-promo-fallback');
  const open = document.getElementById('camery-promo-direct');
  const start = document.getElementById('camery-promo-play');
  if (!player || !label || !fallback || !open || !start) return;

  const copies = {
    ca: ['Camery en acció', 'Obre el vídeo de Camery', 'Reprodueix el vídeo de Camery'],
    es: ['Camery en acción', 'Abrir el vídeo de Camery', 'Reproducir el vídeo de Camery'],
    en: ['See Camery in action', 'Open the Camery video', 'Play the Camery video']
  };
  const path = '/assets/apps/camery/video/';
  let selected, video;
  function sync() {
    const current = document.documentElement.lang.toLowerCase().split('-')[0];
    const lang = Object.hasOwn(copies, current) ? current : 'en';
    if (lang === selected) return;
    selected = lang;
    video = path + 'camery-' + lang + '-v1.mp4';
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



