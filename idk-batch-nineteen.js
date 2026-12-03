(() => {
  'use strict';
  if (window.IDKBatchNineteen) return;

  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const notify = (title, message, kind = 'info') => window.OS?.notify?.(title, message, kind);

  async function localVault() { return window.IDKBatchEighteen?.getEncryptedRecord?.() || null; }

  function vaultPane() {
    const root = document.createElement('section');
    root.innerHTML = '<h2>Vault</h2><p class="idk-security-note">The Vault lives in this browser only, protected by your passphrase. It never leaves this device.</p><div class="idk-security-grid" data-summary></div><div class="idk-security-actions"><button class="btn" data-refresh>Refresh status</button></div><p class="idk-security-note" data-status></p>';
    const summary = root.querySelector('[data-summary]'), status = root.querySelector('[data-status]');
    const render = (local) => {
      summary.innerHTML = `<article><strong>${esc(local ? 'Encrypted record present' : 'No local Vault')}</strong><small>Browser storage</small></article><article><strong>Local only</strong><small>This device</small></article>`;
    };
    const refresh = async () => { try { status.textContent = 'Checking encrypted Vault status…'; render(await localVault()); status.textContent = 'Local Vault status loaded.'; } catch (error) { status.textContent = error.message; } };
    root.querySelector('[data-refresh]').onclick = refresh;
    refresh();
    return root;
  }

  async function wipeLocalDevice() {
    document.body.insertAdjacentHTML('beforeend', '<section class="idk-remote-lock" id="idk-remote-lock"><div><strong>Wipe requested</strong><span>This browser is clearing local IDK data now.</span></div></section>');
    try { window.IDKBatchEighteen?.lock?.(''); } catch {}
    try { localStorage.clear(); sessionStorage.clear(); } catch {}
    try { const databases = await indexedDB.databases?.() || []; await Promise.all(databases.map(database => database.name ? new Promise(resolve => { const request = indexedDB.deleteDatabase(database.name); request.onsuccess = request.onerror = request.onblocked = resolve; }) : Promise.resolve())); } catch {}
    location.reload();
  }

  function pollCommands() { /* Remote device commands were part of the account system and are retired. */ }

  function installStyle() { if (document.querySelector('link[href="idk-batch-nineteen.css"]')) return; const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = 'idk-batch-nineteen.css'; document.head.append(link); }
  function installDesktopBatch() { if (!document.querySelector('link[href^="idk-batch-twentyone.css"]')) { const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = 'idk-batch-twentyone.css?v=21'; document.head.append(link); } if (!document.querySelector('link[href^="idk-batch-twentyone.css"]')) return; }

  function securityApp(opts = {}) {
    const root = document.createElement('div'); root.className = 'app idk-security-batch19';
    root.innerHTML = '<aside class="idk-security-nav"><strong>Security Center</strong><small>Local security</small><nav data-nav></nav></aside><main class="idk-security-main" data-pane></main>';
    const pane = root.querySelector('[data-pane]'), nav = root.querySelector('[data-nav]'), views = { vault: ['Vault', vaultPane] };
    const render = tab => { pane.replaceChildren(views[tab]?.[1]?.() || vaultPane()); nav.querySelectorAll('button').forEach(item => item.classList.toggle('active', item.dataset.tab === tab)); };
    Object.entries(views).forEach(([id, [label]]) => { const button = document.createElement('button'); button.type = 'button'; button.dataset.tab = id; button.textContent = label; button.onclick = () => render(id); nav.append(button); });
    render(opts.tab || 'vault');
    return root;
  }

  function open(tab = 'vault') { if (typeof APPS !== 'undefined' && APPS.security && window.OS?.open) window.OS.open('security', { tab }); }
  function install() {
    installStyle();
    installDesktopBatch();
    if (typeof APPS !== 'undefined') APPS.security ||= { title: 'Security Center', glyph: '◈', desktop: false, dock: false, width: 980, height: 720, render: securityApp };
  }

  window.IDKBatchNineteen = { open, securityApp, pollCommands, wipeLocalDevice };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true }); else install();
})();
