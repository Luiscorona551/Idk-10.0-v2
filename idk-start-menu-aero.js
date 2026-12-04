/* IDK 10.0 Windows 7-style start menu: orb, white program pane, glass user pane. */
(() => {
  'use strict';

  const CSS = `
#start-toggle{width:46px;height:46px;padding:0;border:0;border-radius:50%;background:radial-gradient(circle at 50% 118%,#1b3f7e 0 42%,#0d2350 62%,#0a1b3e 100%);box-shadow:0 0 0 2px rgba(255,255,255,.28),0 4px 12px rgba(2,8,26,.55),inset 0 0 10px rgba(0,10,40,.6);transition:box-shadow .25s ease,transform .15s ease;justify-content:center;overflow:hidden}
#start-toggle .start-mark,#start-toggle > span:last-child:not(.idk-orb){display:none}
#start-toggle .idk-orb{position:relative;display:grid;place-items:center;width:100%;height:100%;border-radius:50%;overflow:hidden}
#start-toggle .idk-orb img{width:32px;height:32px;border-radius:8px;padding:3px;box-sizing:border-box;background:linear-gradient(180deg,#ffffff,#dfe9f5);box-shadow:0 0 0 2px rgba(255,255,255,.7),0 1px 3px rgba(2,8,26,.55),0 0 12px rgba(64,214,255,.4);position:relative;z-index:2}
#start-toggle .idk-orb::before{content:"";position:absolute;left:-10%;right:-10%;bottom:-30%;height:85%;border-radius:50%;background:radial-gradient(ellipse at 50% 100%,rgba(64,238,255,.95),rgba(38,170,255,.45) 55%,transparent 75%);opacity:0;transform:translateY(14px);transition:opacity .3s ease,transform .3s ease}
#start-toggle .idk-orb::after{content:"";position:absolute;left:8%;right:8%;top:4%;height:44%;border-radius:50% 50% 42% 42%;background:linear-gradient(180deg,rgba(255,255,255,.5),rgba(255,255,255,.04));opacity:.55;transition:opacity .3s ease}
#start-toggle:hover,#start-toggle[aria-expanded="true"]{transform:translateY(-2px);background:radial-gradient(circle at 50% 118%,#1b3f7e 0 42%,#0d2350 62%,#0a1b3e 100%);box-shadow:0 0 0 2px rgba(255,255,255,.35),0 0 18px 4px rgba(64,214,255,.55),0 6px 16px rgba(2,8,26,.6),inset 0 0 10px rgba(0,10,40,.5)}
@keyframes idk-orb-glow{0%,100%{box-shadow:0 0 0 2px rgba(255,255,255,.35),0 0 16px 4px rgba(64,214,255,.5),0 6px 16px rgba(2,8,26,.6),inset 0 0 10px rgba(0,10,40,.5)}50%{box-shadow:0 0 0 2px rgba(255,255,255,.5),0 0 26px 9px rgba(64,214,255,.85),0 6px 16px rgba(2,8,26,.6),inset 0 0 12px rgba(0,10,40,.4)}}
#start-toggle:hover,#start-toggle[aria-expanded="true"]{animation:idk-orb-glow 1.8s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){#start-toggle:hover,#start-toggle[aria-expanded="true"]{animation:none}}
#start-toggle:hover .idk-orb::before,#start-toggle[aria-expanded="true"] .idk-orb::before{opacity:1;transform:translateY(0)}
#start-toggle:hover .idk-orb::after{opacity:.95}
#start-menu.idk-w7{right:16px;bottom:70px;display:flex;width:min(560px,calc(100% - 32px));max-height:min(620px,74vh);padding:0;overflow:hidden;border-radius:10px 10px 4px 4px;border:1px solid rgba(150,196,255,.6);background:linear-gradient(160deg,rgba(34,64,120,.9),rgba(12,28,62,.93));box-shadow:0 0 0 1px rgba(255,255,255,.32) inset,0 24px 64px rgba(2,8,24,.6);backdrop-filter:blur(16px) saturate(1.2)}
#start-menu.idk-w7 .start-heading,#start-menu.idk-w7 .recent-heading{display:none}
.idk-w7-left{flex:1.15;min-width:0;display:flex;flex-direction:column;background:linear-gradient(180deg,#ffffff,#f2f6fb);border-radius:10px 0 0 0;border-right:1px solid rgba(255,255,255,.5);box-shadow:inset -1px 0 0 rgba(20,50,100,.15)}
.idk-w7-list{flex:1;min-height:0;overflow:auto;padding:8px 6px 4px}
#start-menu.idk-w7 #start-recent{display:grid;grid-template-columns:1fr;gap:2px;margin:0 4px 6px}
#start-menu.idk-w7 #start-apps{display:grid;grid-template-columns:1fr;gap:2px;max-height:352px;overflow:auto;padding:0 4px}
#start-menu.idk-w7.all-programs #start-apps{max-height:none}
#start-menu.idk-w7 .start-app{border:0;border-radius:6px;padding:8px 10px;color:#1c3a63;background:transparent;box-shadow:none}
#start-menu.idk-w7 .start-app:hover{background:linear-gradient(180deg,#e8f2ff,#cfe4fb);box-shadow:inset 0 0 0 1px rgba(150,196,255,.6),0 1px 2px rgba(30,60,110,.2);transform:none}
#start-menu.idk-w7 .start-app-glyph{filter:drop-shadow(0 1px 1px rgba(20,40,80,.35))}
#start-menu.idk-w7 .recent-app{border:0;border-radius:6px;color:#1c3a63;background:transparent}
#start-menu.idk-w7 .recent-app:hover{background:linear-gradient(180deg,#e8f2ff,#cfe4fb)}
#start-menu.idk-w7 .recent-empty{color:#7d92ad}
.idk-w7-divider{height:1px;margin:6px 12px;background:linear-gradient(90deg,rgba(120,160,210,0),rgba(120,160,210,.6),rgba(120,160,210,0))}
.idk-w7-bottom{padding:6px 10px 10px}
.idk-w7-allprograms{display:flex;align-items:center;gap:7px;width:100%;border:0;border-radius:6px;padding:8px 10px;background:transparent;color:#1c3a63;font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.idk-w7-allprograms:hover{background:linear-gradient(180deg,#e8f2ff,#cfe4fb)}
.idk-w7-allprograms .arrow{transition:transform .15s ease}
#start-menu.idk-w7.all-programs .idk-w7-allprograms .arrow{transform:rotate(90deg)}
.idk-w7-search{position:relative;display:flex;align-items:center;margin-top:6px}
#start-menu.idk-w7 #start-search{flex:1;width:auto;margin:0;border:1px solid rgba(110,150,200,.7);border-radius:3px;padding:7px 30px 7px 10px;background:linear-gradient(180deg,#eef3f9,#ffffff 4px);box-shadow:inset 0 2px 3px rgba(30,60,110,.25);color:#1c3a63;font-size:13px}
#start-menu.idk-w7 #start-search::placeholder{color:#8aa0bb;font-style:italic}
#start-menu.idk-w7 #start-search::after{content:"|";color:#1c3a63}
.idk-w7-search .idk-w7-mag{position:absolute;right:8px;width:18px;height:18px;border-radius:50%;border:2px solid #2b6fc2;pointer-events:none}
.idk-w7-search .idk-w7-mag::after{content:"";position:absolute;left:11px;top:13px;width:7px;height:2px;background:#2b6fc2;transform:rotate(45deg)}
.idk-w7-right{flex:.85;min-width:0;display:flex;flex-direction:column;padding:12px 12px 10px;color:#fff}
.idk-w7-user{position:relative;display:flex;align-items:center;gap:9px;margin:-2px -4px 10px;padding:8px;border-radius:8px;background:linear-gradient(180deg,rgba(255,255,255,.16),rgba(255,255,255,.05));box-shadow:inset 0 0 0 1px rgba(255,255,255,.28)}
.idk-w7-avatar{flex:0 0 44px;width:44px;height:44px;border-radius:6px;display:grid;place-items:center;font-size:24px;background:radial-gradient(circle at 50% 30%,#ffb45e,#e07820 70%,#a34d0c);box-shadow:inset 0 0 0 2px rgba(255,255,255,.75),inset 0 -6px 10px rgba(120,50,0,.35),0 2px 6px rgba(10,20,50,.4)}
.idk-w7-user strong{font-size:13px;font-weight:600;text-shadow:0 1px 2px rgba(4,12,32,.6);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.idk-w7-links{display:flex;flex-direction:column;gap:2px;margin-top:2px}
.idk-w7-link{display:block;width:100%;text-align:left;border:0;border-radius:6px;padding:7px 9px;background:transparent;color:#fff;font:inherit;font-size:13px;text-shadow:0 1px 2px rgba(4,12,32,.55);cursor:pointer}
.idk-w7-link:hover{background:linear-gradient(180deg,rgba(120,200,255,.35),rgba(70,150,235,.28));box-shadow:inset 0 0 0 1px rgba(255,255,255,.35)}
.idk-w7-power{margin-top:auto;display:flex;align-items:stretch;border-radius:5px;overflow:hidden;box-shadow:0 2px 8px rgba(4,12,32,.45),inset 0 0 0 1px rgba(255,255,255,.4)}
.idk-w7-shutdown{flex:1;border:0;padding:9px 12px;background:linear-gradient(180deg,rgba(255,255,255,.28),rgba(255,255,255,.08));color:#fff;font:inherit;font-size:13px;font-weight:600;text-shadow:0 1px 2px rgba(4,12,32,.6);cursor:pointer}
.idk-w7-shutdown:hover{background:linear-gradient(180deg,rgba(130,205,255,.45),rgba(80,160,240,.35))}
.idk-w7-power-arrow{border:0;width:34px;background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,.06));color:#fff;font-size:12px;cursor:pointer;border-left:1px solid rgba(255,255,255,.35)}
.idk-w7-power-arrow:hover{background:linear-gradient(180deg,rgba(130,205,255,.45),rgba(80,160,240,.35))}
.idk-w7-power-menu{position:absolute;right:14px;bottom:64px;min-width:130px;border-radius:8px;border:1px solid rgba(150,196,255,.6);background:rgba(16,32,66,.96);box-shadow:0 14px 40px rgba(2,8,24,.55);padding:4px;display:flex;flex-direction:column;gap:2px;z-index:5}
.idk-w7-power-menu button{border:0;border-radius:5px;padding:8px 10px;background:transparent;color:#fff;font:inherit;font-size:12.5px;text-align:left;cursor:pointer}
.idk-w7-power-menu button:hover{background:rgba(120,180,255,.28)}
#start-menu.idk-w7[hidden]{display:none!important}
#start-menu.idk-w7{position:absolute}
@media (max-width:640px){#start-menu.idk-w7{flex-direction:column}#start-menu.idk-w7 .idk-w7-right{flex-direction:row;align-items:center}}
`;

  const linkTargets = [
    ['Documents', 'files'],
    ['Pictures', 'viewer'],
    ['Music', 'music'],
    ['Games', 'games'],
    ['Computer', 'files'],
    ['Control Panel', 'settings']
  ];

  function apply() {
    const menu = document.getElementById('start-menu');
    const toggle = document.getElementById('start-toggle');
    if (!menu || !toggle || menu.dataset.idkW7 === 'true') return false;
    menu.dataset.idkW7 = 'true';
    menu.classList.add('idk-w7');

    const style = document.createElement('style');
    style.id = 'idk-w7-start-style';
    style.textContent = CSS;
    document.head.append(style);

    // Orb: the blue Idk logo with the hover glow animation.
    if (!toggle.querySelector('.idk-orb')) {
      toggle.innerHTML = '<span class="idk-orb"><img src="official-flag.jpg" alt=""></span>';
      toggle.setAttribute('aria-label', 'Start');
      toggle.title = 'Start';
    }

    // Left white pane: recent + apps + All Programs + search.
    const search = document.getElementById('start-search');
    const recent = document.getElementById('start-recent');
    const apps = document.getElementById('start-apps');
    const heading = menu.querySelector('.start-heading');
    const recentHeading = menu.querySelector('.recent-heading');
    const left = document.createElement('div');
    left.className = 'idk-w7-left';
    const list = document.createElement('div');
    list.className = 'idk-w7-list';
    if (recentHeading) list.append(recentHeading);
    if (recent) list.append(recent);
    if (apps) list.append(apps);
    const divider = document.createElement('div');
    divider.className = 'idk-w7-divider';
    const bottom = document.createElement('div');
    bottom.className = 'idk-w7-bottom';
    const allPrograms = document.createElement('button');
    allPrograms.type = 'button';
    allPrograms.className = 'idk-w7-allprograms';
    allPrograms.innerHTML = '<span class="arrow">▸</span><span>All Programs</span>';
    allPrograms.onclick = () => menu.classList.toggle('all-programs');
    const searchWrap = document.createElement('div');
    searchWrap.className = 'idk-w7-search';
    if (search) {
      search.placeholder = 'Search programs and files';
      searchWrap.append(search);
      const mag = document.createElement('span');
      mag.className = 'idk-w7-mag';
      searchWrap.append(mag);
    }
    bottom.append(allPrograms, searchWrap);
    left.append(list, divider, bottom);

    // Right glass pane: user avatar, system links, shutdown split button.
    const right = document.createElement('div');
    right.className = 'idk-w7-right';
    const userName = window.IDKAccount?.user?.username || 'IDK user';
    const user = document.createElement('div');
    user.className = 'idk-w7-user';
    user.innerHTML = `<span class="idk-w7-avatar" aria-hidden="true">🌺</span><strong></strong>`;
    user.querySelector('strong').textContent = userName;
    const links = document.createElement('div');
    links.className = 'idk-w7-links';
    const closeMenu = () => { menu.hidden = true; toggle.setAttribute('aria-expanded', 'false'); };
    const openApp = id => { closeMenu(); window.OS?.open?.(id); };
    const profile = document.createElement('button');
    profile.type = 'button';
    profile.className = 'idk-w7-link';
    profile.textContent = userName;
    profile.onclick = () => openApp('settings');
    links.append(profile);
    linkTargets.forEach(([label, id]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'idk-w7-link';
      button.textContent = label;
      button.onclick = () => openApp(id);
      links.append(button);
    });
    const power = document.createElement('div');
    power.className = 'idk-w7-power';
    const shutdown = document.createElement('button');
    shutdown.type = 'button';
    shutdown.className = 'idk-w7-shutdown';
    shutdown.textContent = 'Shut down';
    const arrow = document.createElement('button');
    arrow.type = 'button';
    arrow.className = 'idk-w7-power-arrow';
    arrow.textContent = '▸';
    arrow.setAttribute('aria-label', 'More power options');
    power.append(shutdown, arrow);
    const powerMenu = document.createElement('div');
    powerMenu.className = 'idk-w7-power-menu';
    powerMenu.hidden = true;
    const powerAction = (label, run) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.onclick = () => { powerMenu.hidden = true; closeMenu(); run(); };
      return button;
    };
    const restart = () => window.location.replace('index.html?shutdown=1');
    const sleep = () => {
      const shade = document.createElement('div');
      shade.style.cssText = 'position:fixed;inset:0;z-index:2147483900;background:#000;opacity:0;transition:opacity .5s ease;display:grid;place-items:center;color:rgba(255,255,255,.5);font-family:system-ui;font-size:14px';
      shade.textContent = 'Click anywhere to wake';
      document.body.append(shade);
      requestAnimationFrame(() => { shade.style.opacity = '1'; });
      shade.onclick = () => { shade.style.opacity = '0'; setTimeout(() => shade.remove(), 520); };
    };
    powerMenu.append(powerAction('Restart', restart), powerAction('Sleep', sleep));
    arrow.onclick = event => { event.stopPropagation(); powerMenu.hidden = !powerMenu.hidden; };
    shutdown.onclick = restart;
    right.append(user, links, power, powerMenu);

    if (heading) heading.remove();
    menu.replaceChildren(left, right);
    return true;
  }

  const boot = () => { if (!apply()) setTimeout(apply, 700); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 300), { once: true });
  else setTimeout(boot, 300);
})();
