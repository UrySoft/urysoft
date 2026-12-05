(() => {
  'use strict';
  const player = document.getElementById('nexomesh-promo-video');
  const label = document.getElementById('nexomesh-promo-title');
  const fallback = document.getElementById('nexomesh-promo-fallback');
  const open = document.getElementById('nexomesh-promo-direct');
  const start = document.getElementById('nexomesh-promo-play');
  if (!player || !label || !fallback || !open || !start) return;

  const copies = {
    ca: ['NexoMesh en acció', 'Obre el vídeo de NexoMesh', 'Reprodueix el vídeo de NexoMesh'],
    es: ['NexoMesh en acción', 'Abrir el vídeo de NexoMesh', 'Reproducir el vídeo de NexoMesh'],
    en: ['See NexoMesh in action', 'Open the NexoMesh video', 'Play the NexoMesh video']
  };
  const path = '/assets/apps/nexomesh/video/';
  let selected, video;
  function sync() {
    const current = document.documentElement.lang.toLowerCase().split('-')[0];
    const lang = Object.hasOwn(copies, current) ? current : 'en';
    if (lang === selected) return;
    selected = lang;
    video = path + 'nexomesh-' + lang + '-v1.mp4';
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



