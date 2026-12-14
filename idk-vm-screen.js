// IDK VM Screen: a real display window for the server-side virtual machines.
// Runs noVNC against the same-origin /api/vm WebSocket bridge, so the VM's
// actual screen lives inside the desktop instead of in a side panel.
(() => {
  'use strict';
  const API = '/api/vm';
  const RFB_URL = 'https://cdn.jsdelivr.net/npm/@novnc/novnc@1.5.0/core/rfb.js';
  let rfb = null;

  async function api(path, options) {
    const res = await fetch(API + path, options);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) throw new Error(data.error || ('HTTP ' + res.status));
    return data;
  }

  function app() {
    const root = document.createElement('div');
    root.className = 'app vm-screen-app';
    root.innerHTML = [
      '<div class="toolbar"><strong class="count">VM Screen</strong><span style="flex:1"></span>',
      '<span class="count" data-status>Loading virtual machines…</span>',
      '<select class="field" data-vm aria-label="Virtual machine"></select>',
      '<button class="btn tab" type="button" data-refresh>Refresh</button>',
      '<button class="btn tab" type="button" data-start>Start</button>',
      '<button class="btn tab" type="button" data-connect>Open screen</button>',
      '<button class="btn tab" type="button" data-fullscreen>Fullscreen</button></div>',
      '<div class="site-frame vm-screen-frame"><div class="vm-screen-target" data-target tabindex="0"></div></div>'
    ].join('');
    const status = root.querySelector('[data-status]');
    const select = root.querySelector('[data-vm]');
    const target = root.querySelector('[data-target]');
    target.style.cssText = 'width:100%;height:100%;background:#000;outline:none;';
    const stopRfb = () => { try { rfb && rfb.disconnect(); } catch (e) {} rfb = null; };

    const loadVms = async () => {
      try {
        const data = await api('/vms');
        const vms = data.vms || [];
        select.replaceChildren();
        if (!vms.length) { status.textContent = 'No virtual machines yet — create one in the VM manager or VM Center.'; return; }
        vms.forEach((vm, index) => {
          const option = document.createElement('option');
          option.value = vm.id;
          option.textContent = vm.name + ' · ' + vm.status;
          if (vm.status === 'running') option.selected = true;
          else if (index === 0 && !select.value) option.selected = true;
          select.append(option);
        });
        status.textContent = vms.length + (vms.length === 1 ? ' virtual machine' : ' virtual machines') + ' · pick one, start it, open the screen';
      } catch (error) {
        status.textContent = error.message || 'VM backend unavailable.';
      }
    };

    const start = async () => {
      const id = select.value; if (!id) return;
      status.textContent = 'Starting virtual machine…';
      try {
        await api('/vms/' + encodeURIComponent(id) + '/start', { method: 'POST' });
        status.textContent = 'Started — it may need a minute to boot before the screen shows anything.';
        await loadVms();
      } catch (error) {
        status.textContent = error.message || 'Start failed.';
      }
    };

    const connect = async () => {
      const id = select.value; if (!id) return;
      stopRfb();
      status.textContent = 'Connecting to the screen…';
      try {
        await api('/vms/' + encodeURIComponent(id) + '/console');
        const wsProtocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = wsProtocol + '//' + location.host + '/api/vm/vms/' + encodeURIComponent(id) + '/vnc';
        const mod = await import(RFB_URL);
        const RFB = mod.default;
        rfb = new RFB(target, wsUrl);
        rfb.scaleViewport = true;
        rfb.resizeSession = true;
        rfb.showDotCursor = true;
        rfb.addEventListener('connect', () => { status.textContent = 'Connected — click the screen to use your keyboard and mouse.'; target.focus(); });
        rfb.addEventListener('disconnect', () => { status.textContent = 'Disconnected from the screen.'; });
      } catch (error) {
        const message = error.message || 'Could not connect.';
        status.textContent = /not running/i.test(message) ? 'The VM is not running — press Start first.' : message;
      }
    };

    root.querySelector('[data-refresh]').onclick = () => { stopRfb(); loadVms(); };
    root.querySelector('[data-start]').onclick = start;
    root.querySelector('[data-connect]').onclick = connect;
    root.querySelector('[data-fullscreen]').onclick = () => {
      const frameEl = root.querySelector('.vm-screen-frame');
      if (frameEl) frameEl.requestFullscreen && frameEl.requestFullscreen().catch(() => {});
    };
    loadVms();
    return root;
  }

  function install() {
    if (typeof APPS === 'undefined') return;
    APPS['vm-screen'] = Object.assign({}, APPS['vm-screen'], { title: 'VM Screen', glyph: '🖥️', desktop: true, dock: false, width: 980, height: 660, render: app });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(install, 0), { once: true });
  else setTimeout(install, 0);
})();
