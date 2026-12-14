// Fresh Ultraviolet client for IDK 10.0.
// This module owns one proxy initialization path and never removes/reloads
// Ultraviolet globals that another app may already be using.
const PROXY = (() => {
  let initPromise = null;
  let connection = null;

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const absolute = new URL(src, location.href).href;
      const existing = [...document.scripts].find(script => script.src === absolute);
      if (existing) {
        if (
          existing.dataset.idkLoaded === 'true' ||
          (src === '/uv/uv.bundle.js' && window.Ultraviolet) ||
          (src === '/uv/uv.config.js' && window.__uv$config) ||
          (src === '/baremux/index.js' && window.BareMux?.BareMuxConnection)
        ) return resolve();
        existing.addEventListener('load', () => {
          existing.dataset.idkLoaded = 'true';
          resolve();
        }, { once: true });
        existing.addEventListener('error', () => reject(new Error(`Could not load ${src}.`)), { once: true });
        return;
      }

      const script = document.createElement('script');
      script.src = src;
      script.async = false;
      script.addEventListener('load', () => {
        script.dataset.idkLoaded = 'true';
        resolve();
      }, { once: true });
      script.addEventListener('error', () => {
        script.remove();
        reject(new Error(`Could not load ${src}. Check the IDK server.`));
      }, { once: true });
      document.head.appendChild(script);
    });
  }

  async function status() {
    try {
      const response = await fetch('/api/status', { cache: 'no-store', credentials: 'same-origin' });
      return response.ok ? await response.json() : {};
    } catch {
      return {};
    }
  }

  // Probe whether this host lets a WebSocket through. Several free container
  // hosts (SnapDeploy, Back4App free tiers) reject WebSocket upgrades at their
  // edge, so the proxy falls back to the Bare transport over plain HTTP.
  function probeWebSocket(url) {
    return new Promise((resolve) => {
      let settled = false;
      let socket = null;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { if (socket) socket.close(); } catch {}
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false), 5000);
      try {
        socket = new WebSocket(url);
      } catch {
        clearTimeout(timer);
        return resolve(false);
      }
      socket.onopen = () => finish(true);
      socket.onerror = () => finish(false);
      socket.onclose = () => finish(false);
    });
  }

  async function backendAvailable() {
    return (await status()).proxy === true;
  }

  async function chatAvailable() {
    return (await status()).chat === true;
  }

  async function serverScope() {
    try {
      const response = await fetch('/api/browser/scope', {
        cache: 'no-store',
        credentials: 'same-origin'
      });
      return response.ok ? await response.json() : {};
    } catch {
      return {};
    }
  }

  async function init() {
    if (!window.isSecureContext) {
      throw new Error('The proxy requires HTTPS (or localhost).');
    }
    if (!('serviceWorker' in navigator)) {
      throw new Error('This browser does not support service workers.');
    }

    // Ultraviolet's bundle must exist before uv.config.js evaluates.
    await loadScript('/uv/uv.bundle.js');
    await loadScript('/uv/uv.config.js');
    await loadScript('/baremux/index.js');

    if (!window.Ultraviolet) throw new Error('Ultraviolet failed to load.');
    if (!window.__uv$config) throw new Error('Ultraviolet configuration failed to load.');
    if (!window.BareMux?.BareMuxConnection) throw new Error('BareMux failed to load.');

    const scope = __uv$config.prefix;
    const swURL = new URL(__uv$config.sw, location.href);
    swURL.searchParams.set('idk', Date.now().toString());
    let registration;
    try {
      registration = await navigator.serviceWorker.register(swURL.href, {
        scope,
        updateViaCache: 'none'
      });
    } catch (firstError) {
      // A stale/broken UV worker can survive a redeploy. Remove only the
      // registration for the IDK proxy scope, then retry once with a clean
      // worker registration.
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations
        .filter(item => item.scope === new URL(scope, location.href).href || item.active?.scriptURL === new URL(__uv$config.sw, location.href).href)
        .map(item => item.unregister()));
      registration = await navigator.serviceWorker.register(__uv$config.sw, {
        scope,
        updateViaCache: 'none'
      }).catch(() => { throw firstError; });
    }

    if (registration.scope !== new URL(scope, location.href).href) {
      throw new Error('The Ultraviolet service worker registered with the wrong scope.');
    }

    await registration.update().catch(() => {});

    // Wait for installation/activation, but never wait for the top-level
    // desktop page to become controlled because its URL is outside /uv/service/.
    const deadline = Date.now() + 10000;
    while (!registration.active && Date.now() < deadline) {
      await sleep(50);
    }
    if (!registration.active) {
      throw new Error('The Ultraviolet service worker did not activate.');
    }

    // Give a newly activated worker a moment to become the controller for
    // proxy-scope frames before the browser navigation starts.
    if (!navigator.serviceWorker.controller) {
      await new Promise(resolve => {
        const timer = setTimeout(resolve, 1500);
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          clearTimeout(timer);
          resolve();
        }, { once: true });
      });
    }

    connection = new BareMux.BareMuxConnection('/baremux/worker.js');
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wisp = `${protocol}//${location.host}/wisp/`;
    if (await probeWebSocket(wisp)) {
      await connection.setTransport('/epoxy/index.mjs', [{ wisp }]);
    } else {
      // WebSocket upgrades are blocked at this host's edge: switch to the Bare
      // transport, which carries every proxied request as a plain HTTP call.
      const bareUrl = `${location.protocol}//${location.host}/bare/`;
      await connection.setTransport('/baremod/index.mjs', [bareUrl]);
    }

    return true;
  }

  async function ensureReady() {
    if (!initPromise) {
      initPromise = init().catch(error => {
        initPromise = null;
        connection = null;
        throw error;
      });
    }
    return initPromise;
  }

  function reset() {
    initPromise = null;
    connection = null;
  }

  function normalize(input) {
    const value = String(input ?? '').trim();
    if (/^https?:\/\//i.test(value)) return value;
    if (/^[^\s.]+\.[^\s]{2,}$/.test(value)) return `https://${value}`;
    return `https://duckduckgo.com/?q=${encodeURIComponent(value)}`;
  }

  async function encode(input) {
    const target = normalize(input);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await ensureReady();
        return __uv$config.prefix + __uv$config.encodeUrl(target);
      } catch (error) {
        reset();
        if (attempt === 1) throw error;
        await sleep(150);
      }
    }
  }

  return { encode, backendAvailable, chatAvailable, serverScope, status, reset };
})();

(async () => {
  if (document.readyState === 'loading') {
    await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
  }

  const files = [
    '/idk-gaming-cloud.css', '/idk-batch-fourteen.css',
    '/idk-batch-fourteen.js', '/idk-batch-sixteen.js', '/idk-release-batch.css',
    '/idk-release-next.js', '/idk-redesign.css', '/idk-redesign.js',
    '/idk-all-six.css', '/idk-all-six.js', '/idk-rooms.css', '/idk-rooms.js',
    '/idk-calls-friendly.css', '/idk-calls-friendly.js', '/idk-nonchat-suite.css',
    '/idk-nonchat-suite.js', '/idk-os-expansion.css', '/idk-os-expansion.js'
  ];

  for (const src of files) {
    try {
      if (src.endsWith('.css')) {
        const existing = [...document.querySelectorAll('link[rel="stylesheet"]')]
          .find(link => new URL(link.href, location.href).pathname === src);
        if (!existing) {
          const link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = src;
          document.head.appendChild(link);
        }
      } else {
        await loadOptionalScript(src);
      }
    } catch (error) {
      console.warn(`IDK optional module failed to load: ${src}`, error);
    }
  }
})();

function loadOptionalScript(src) {
  return new Promise((resolve, reject) => {
    const existing = [...document.scripts]
      .find(script => new URL(script.src, location.href).pathname === src);
    if (existing) return resolve();

    const script = document.createElement('script');
    script.src = src;
    script.addEventListener('load', resolve, { once: true });
    script.addEventListener('error', reject, { once: true });
    document.head.appendChild(script);
  });
}
