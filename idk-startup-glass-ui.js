(() => {
  if (new URLSearchParams(window.location.search).get('booted') === '1') return;
  const loader = document.getElementById('idk-startup-loader');
  if (!loader) return;
  const bar = document.getElementById('idk-w2k-bar');
  const segments = [];
  if (bar) {
    for (let i = 0; i < 36; i++) {
      const seg = document.createElement('i');
      bar.appendChild(seg);
      segments.push(seg);
    }
  }
  let ready = false;
  let started = performance.now();

  // Startup sound: play once; if the browser blocks autoplay, resume on first interaction
  const chime = new Audio('idk-startup-sound.mp3');
  chime.volume = 0.7;
  chime.play().catch(() => {
    const resume = () => { chime.play().catch(() => {}); };
    window.addEventListener('pointerdown', resume, { once: true });
    window.addEventListener('keydown', resume, { once: true });
  });

  let filled = 0;
  const fill = setInterval(() => {
    if (ready) { clearInterval(fill); return; }
    segments[filled]?.classList.add('on');
    filled += 1;
    if (filled >= segments.length) clearInterval(fill);
  }, 72);

  const finish = () => {
    if (ready) return;
    ready = true;
    clearInterval(fill);
    segments.forEach(s => s.classList.add('on'));
    loader.classList.add('ready');
    setTimeout(() => loader.remove(), 700);
  };

  const boot = async () => {
    await Promise.race([
      Promise.all([
        Promise.all([...document.images].map(img => img.complete ? Promise.resolve() : new Promise(resolve => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
          setTimeout(resolve, 1800);
        }))),
        document.fonts?.ready || Promise.resolve()
      ]),
      new Promise(resolve => setTimeout(resolve, 4500))
    ]);
    const elapsed = performance.now() - started;
    await new Promise(resolve => setTimeout(resolve, Math.max(0, 3400 - elapsed)));
    requestAnimationFrame(() => requestAnimationFrame(finish));
  };

  if (document.readyState === 'complete') boot();
  else window.addEventListener('load', boot, { once: true });
})();
