/* IDK 10.0 Network Connections: a simulated Wi-Fi list (browsers cannot read the device's real Wi-Fi). */
(() => {
  'use strict';
  if (window.IDKNetworkConnections) return;

  const CSS = `
.idk-network-app{display:flex;flex-direction:column;gap:12px;padding:16px;font:inherit;color:var(--text,#e6edf7)}
.idk-network-head{display:flex;align-items:center;gap:10px}
.idk-network-head h2{margin:0;font-size:18px}
.idk-network-head small{display:block;opacity:.65;font-size:12px}
.idk-network-status{margin-left:auto;font-size:12px;opacity:.75}
.idk-network-list{display:flex;flex-direction:column;gap:6px;overflow:auto;flex:1;min-height:0}
.idk-network-row{display:flex;align-items:center;gap:12px;width:100%;border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:10px 12px;background:rgba(255,255,255,.05);color:inherit;text-align:left;font:inherit;cursor:pointer}
.idk-network-row:hover{background:rgba(120,180,255,.14)}
.idk-network-row.connected{border-color:rgba(110,220,150,.6);background:rgba(70,200,130,.12)}
.idk-network-ssid{font-weight:700}
.idk-network-meta{font-size:11px;opacity:.7}
.idk-network-bars{margin-left:auto;display:flex;align-items:flex-end;gap:2px;height:18px}
.idk-network-bars i{width:4px;border-radius:2px;background:rgba(255,255,255,.22)}
.idk-network-bars i.on{background:#7ef6a8}
.idk-network-note{font-size:11px;opacity:.6}
`;

  const POOL = [
    ['IDK-Home-5G', 'WPA2'], ['NETGEAR-Guest', 'Open'], ['FBI Surveillance Van 4', 'WPA3'],
    ['Pretty Fly for a Wi-Fi', 'WPA2'], ['The Promised LAN', 'WPA2'], ['TellMyWiFiLoveHer', 'WPA2'],
    ['Covfefe Hotspot', 'WEP'], ['Neighborhood-2.4G', 'WPA2'], ['Linksys-Office', 'WPA3'],
    ['HP-Printer-Direct', 'Open']
  ];

  function networks() {
    return POOL.map(([ssid, security], index) => ({
      ssid, security, signal: index === 0 ? 4 : 1 + Math.floor(Math.random() * 4)
    }));
  }

  function app() {
    const style = document.getElementById('idk-network-style');
    if (!style) { const tag = document.createElement('style'); tag.id = 'idk-network-style'; tag.textContent = CSS; document.head.append(tag); }
    const root = document.createElement('div');
    root.className = 'app idk-network-app';
    let list = networks();
    let connected = 'IDK-Home-5G';
    const head = document.createElement('div');
    head.className = 'idk-network-head';
    head.innerHTML = '<div><h2>Network Connections</h2><small>Wi-Fi networks in range</small></div>';
    const status = document.createElement('span');
    status.className = 'idk-network-status';
    head.append(status);
    const listBox = document.createElement('div');
    listBox.className = 'idk-network-list';
    const note = document.createElement('p');
    note.className = 'idk-network-note';
    note.textContent = 'Simulated network list. A browser page cannot read your device\'s real Wi-Fi, so IDK shows a sample set.';
    const refresh = document.createElement('button');
    refresh.type = 'button';
    refresh.className = 'btn tab';
    refresh.textContent = 'Refresh networks';
    refresh.onclick = () => { list = networks(); render(); };
    head.append(refresh);

    function render() {
      status.textContent = `Connected to ${connected}`;
      listBox.replaceChildren();
      list.forEach(network => {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'idk-network-row' + (network.ssid === connected ? ' connected' : '');
        const bars = document.createElement('span');
        bars.className = 'idk-network-bars';
        for (let level = 1; level <= 4; level += 1) {
          const bar = document.createElement('i');
          if (level <= network.signal) bar.className = 'on';
          bars.append(bar);
        }
        row.innerHTML = `<span class="idk-network-ssid"></span><span class="idk-network-meta"></span>`;
        row.querySelector('.idk-network-ssid').textContent = network.ssid + (network.ssid === connected ? ' · connected' : '');
        row.querySelector('.idk-network-meta').textContent = `${network.security} · signal ${network.signal}/4`;
        row.append(bars);
        row.onclick = () => {
          if (network.ssid === connected) return;
          row.querySelector('.idk-network-ssid').textContent = `${network.ssid} · connecting…`;
          setTimeout(() => { connected = network.ssid; render(); window.OS?.notify?.('Network', `Connected to ${network.ssid}.`, 'success'); }, 900);
        };
        listBox.append(row);
      });
    }

    root.append(head, listBox, note);
    render();
    return root;
  }

  function install(retry = 0) {
    if (typeof APPS === 'undefined') {
      if (retry < 10) setTimeout(() => install(retry + 1), 400);
      return;
    }
    if (!APPS.network) APPS.network = { title: 'Network Connections', glyph: '📶', desktop: false, dock: false, width: 720, height: 560, render: app };
  }

  window.IDKNetworkConnections = { app };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => install(), { once: true });
  else install();
})();
