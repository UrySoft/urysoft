(() => {
  'use strict';
  const player = document.getElementById('widgery-promo-video');
  const label = document.getElementById('widgery-promo-title');
  const fallback = document.getElementById('widgery-promo-fallback');
  const open = document.getElementById('widgery-promo-direct');
  const start = document.getElementById('widgery-promo-play');
  if (!player || !label || !fallback || !open || !start) return;

  const copies = {
    ca: ['Widgery en acció', 'Obre el vídeo de Widgery', 'Reprodueix el vídeo de Widgery'],
    es: ['Widgery en acción', 'Abrir el vídeo de Widgery', 'Reproducir el vídeo de Widgery'],
    en: ['See Widgery in action', 'Open the Widgery video', 'Play the Widgery video']
  };
  const path = '/assets/apps/widgery/video/';
  let selected, video;
  function sync() {
    const current = document.documentElement.lang.toLowerCase().split('-')[0];
    const lang = Object.hasOwn(copies, current) ? current : 'en';
    if (lang === selected) return;
    selected = lang;
    video = path + 'widgery-' + lang + '-v1.mp4';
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

