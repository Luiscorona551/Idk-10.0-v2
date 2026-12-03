/* IDK Transfer Window: the folder-to-folder flying paper copy dialog. */
(() => {
  'use strict';
  if (window.IDKTransfer) return;

  const CSS = `
.idk-tw-window{position:fixed;left:50%;top:44%;transform:translate(-50%,-50%);width:min(460px,calc(100vw - 40px));z-index:2147483400;background:linear-gradient(180deg,#f6fbff,#e8f1fb 60%,#dcebfa);border:1px solid rgba(28,64,120,.55);border-radius:10px 10px 8px 8px;box-shadow:0 0 0 1px rgba(255,255,255,.65) inset,0 20px 54px rgba(6,18,44,.45);font-family:"Segoe UI",system-ui,sans-serif;color:#123;overflow:hidden}
.idk-tw-titlebar{display:flex;align-items:center;gap:8px;padding:7px 10px;background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(168,205,244,.42) 52%,rgba(104,158,224,.5));border-bottom:1px solid rgba(70,110,170,.35)}
.idk-tw-titlebar img{width:16px;height:16px;border-radius:3px}
.idk-tw-titlebar strong{font-size:12.5px;font-weight:600;color:#1c3a63}
.idk-tw-close{margin-left:auto;border:0;width:24px;height:20px;border-radius:4px;background:linear-gradient(180deg,#fff,#e2e9f2);color:#234;cursor:pointer;font-size:12px;line-height:1}
.idk-tw-close:hover{background:#e35b5b;color:#fff}
.idk-tw-stage{position:relative;height:132px;margin:10px 14px 2px;overflow:hidden}
.idk-tw-folder{position:absolute;bottom:8px;width:118px;height:66px}
.idk-tw-folder .back{position:absolute;left:0;right:0;bottom:0;height:52px;border-radius:4px 8px 4px 4px;background:linear-gradient(180deg,#f2d488,#e3b95c);box-shadow:inset 0 2px 0 rgba(255,255,255,.55)}
.idk-tw-folder .front{position:absolute;left:2px;right:2px;bottom:0;height:44px;border-radius:3px 6px 6px 6px;background:linear-gradient(180deg,#ffd97e,#e8b954);box-shadow:inset 0 1px 0 rgba(255,255,255,.6),0 2px 5px rgba(60,40,0,.25);transform:perspective(160px) rotateX(24deg);transform-origin:bottom}
.idk-tw-folder .tab{position:absolute;top:-8px;left:6px;width:44px;height:14px;border-radius:6px 8px 0 0;background:linear-gradient(180deg,#f7d98b,#e6bc5e)}
.idk-tw-folder .hole{position:absolute;left:10px;right:10px;bottom:8px;height:26px;border-radius:4px;background:linear-gradient(180deg,#b98a2e,#a97a24);opacity:.55}
.idk-tw-folder.src{left:12px}
.idk-tw-folder.dst{right:12px}
.idk-tw-flyer{position:absolute;left:96px;top:64px;width:36px;height:44px;animation:idk-tw-x 1.5s cubic-bezier(.45,.05,.55,.95) infinite}
.idk-tw-paper{position:absolute;inset:0;background:linear-gradient(180deg,#fff,#f3f6fb);border-radius:2px;box-shadow:0 3px 8px rgba(20,40,80,.28);animation:idk-tw-arc 1.5s cubic-bezier(.45,.05,.55,.95) infinite}
.idk-tw-paper::before{content:"";position:absolute;inset:8px 6px 10px;background:repeating-linear-gradient(180deg,#b9c8dd 0 1.5px,transparent 1.5px 7px);opacity:.8}
.idk-tw-paper::after{content:"";position:absolute;top:0;right:0;border-style:solid;border-width:0 12px 12px 0;border-color:transparent #dbe4f0 transparent transparent;filter:drop-shadow(-1px 1px 1px rgba(60,80,120,.35))}
.idk-tw-trail{position:absolute;inset:0;background:linear-gradient(90deg,transparent,rgba(255,255,255,.75));filter:blur(3px);opacity:.8;animation:idk-tw-trail 1.5s linear infinite}
@keyframes idk-tw-x{0%{transform:translateX(0) }55%{transform:translateX(118px)}62%{transform:translateX(132px)}100%{transform:translateX(132px);opacity:0}}
@keyframes idk-tw-arc{0%{transform:translateY(26px) rotate(-14deg)}50%{transform:translateY(-34px) rotate(4deg)}62%{transform:translateY(6px) rotate(10deg)}72%{transform:translateY(30px) rotate(12deg);opacity:1}80%{opacity:0}100%{transform:translateY(30px);opacity:0}}
@keyframes idk-tw-trail{0%{opacity:0}35%{opacity:.8}62%{opacity:.35}100%{opacity:0}}
.idk-tw-details{padding:6px 16px 2px;font-size:12.5px;color:#1d3d66}
.idk-tw-file{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.idk-tw-paths{opacity:.75;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.idk-tw-bar{height:16px;margin:10px 16px 4px;border-radius:3px;border:1px solid rgba(70,110,170,.5);background:linear-gradient(180deg,#f2f6fb,#dce6f2);box-shadow:inset 0 1px 2px rgba(30,60,110,.35);overflow:hidden}
.idk-tw-fill{height:100%;width:0%;border-radius:2px;background:repeating-linear-gradient(90deg,#54d426 0 7px,#69e63c 7px 8px,#3fbf1a 8px 14px);box-shadow:0 0 6px rgba(90,220,60,.55) inset;transition:width .25s ease}
.idk-tw-meta{display:flex;justify-content:space-between;align-items:center;padding:4px 16px 12px;font-size:11.5px;color:#33517c}
.idk-tw-cancel{border:1px solid rgba(70,110,170,.6);border-radius:4px;padding:4px 14px;background:linear-gradient(180deg,#fff,#e3ebf5);color:#1c3a63;font-size:12px;cursor:pointer}
.idk-tw-cancel:hover{background:linear-gradient(180deg,#fff,#d7e5f5)}
.idk-tw-done .idk-tw-fill{background:linear-gradient(180deg,#5fd42e,#3aa714)}
`;

  let active = null;

  function ensureStyle() {
    if (document.getElementById('idk-transfer-style')) return;
    const style = document.createElement('style');
    style.id = 'idk-transfer-style';
    style.textContent = CSS;
    document.head.append(style);
  }

  function begin(options = {}) {
    ensureStyle();
    if (active) active.finish('Replaced by a new transfer.', true);
    const count = Math.max(Number(options.count) || 1, 1);
    const name = options.name || (count === 1 ? 'Transferring file…' : `${count} files`);
    const from = options.from || 'Source';
    const to = options.to || 'Destination';

    const root = document.createElement('section');
    root.className = 'idk-tw-window';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Copying files');
    root.innerHTML = `
      <header class="idk-tw-titlebar"><img src="official-flag.jpg" alt=""><strong>Copying…</strong><button class="idk-tw-close" type="button" aria-label="Cancel copy">×</button></header>
      <div class="idk-tw-stage" aria-hidden="true">
        <div class="idk-tw-folder src"><span class="tab"></span><span class="back"></span><span class="hole"></span><span class="front"></span></div>
        <div class="idk-tw-flyer"><span class="idk-tw-trail"></span><span class="idk-tw-paper"></span></div>
        <div class="idk-tw-folder dst"><span class="tab"></span><span class="back"></span><span class="hole"></span><span class="front"></span></div>
      </div>
      <div class="idk-tw-details"><div class="idk-tw-file"></div><div class="idk-tw-paths"></div></div>
      <div class="idk-tw-bar"><div class="idk-tw-fill"></div></div>
      <div class="idk-tw-meta"><span class="idk-tw-eta">Calculating time remaining…</span><button class="idk-tw-cancel" type="button">Cancel</button></div>`;
    document.body.append(root);

    const fileLabel = root.querySelector('.idk-tw-file');
    const paths = root.querySelector('.idk-tw-paths');
    const fill = root.querySelector('.idk-tw-fill');
    const eta = root.querySelector('.idk-tw-eta');
    const close = root.querySelector('.idk-tw-close');
    const cancel = root.querySelector('.idk-tw-cancel');
    fileLabel.textContent = name;
    paths.textContent = `From '${from}' to '${to}'`;

    const controller = { cancelled: false, closed: false, started: Date.now(), lastProgress: 0, lastTime: Date.now(), rate: 0 };
    const closeSoon = delay => { if (controller.closed) return; controller.closed = true; setTimeout(() => root.remove(), delay); };

    const render = fraction => {
      const value = Math.max(0, Math.min(1, Number(fraction) || 0));
      fill.style.width = `${Math.round(value * 100)}%`;
      const now = Date.now();
      if (value > controller.lastProgress + 0.0001) {
        const rate = (value - controller.lastProgress) / Math.max(now - controller.lastTime, 1);
        controller.rate = controller.rate ? controller.rate * 0.6 + rate * 0.4 : rate;
        controller.lastProgress = value; controller.lastTime = now;
        const remaining = (1 - value) / Math.max(controller.rate, 1e-6);
        eta.textContent = remaining > 1 ? `About ${Math.ceil(remaining / 1000)} second${Math.ceil(remaining / 1000) === 1 ? '' : 's'} remaining` : 'Almost done…';
      }
    };

    controller.step = (index, total, currentName) => {
      if (controller.cancelled || controller.closed) return;
      if (currentName) fileLabel.textContent = currentName;
      render((Math.max(Number(index) || 0, 0) - 1 + 0.5) / Math.max(Number(total) || count, 1));
    };
    controller.setProgress = render;
    controller.finish = (message, instant) => {
      fill.style.width = '100%';
      eta.textContent = message || 'Done';
      cancel.textContent = 'Close';
      root.classList.add('idk-tw-done');
      closeSoon(instant ? 120 : 1400);
    };
    controller.fail = message => { eta.textContent = message || 'Transfer failed'; cancel.textContent = 'Close'; closeSoon(2600); };
    const doCancel = () => {
      if (controller.closed) return;
      if (controller.cancelled || fill.style.width === '100%') { controller.closed = true; root.remove(); return; }
      controller.cancelled = true;
      eta.textContent = 'Cancelled';
      root.classList.add('idk-tw-done');
      closeSoon(900);
      controller.onCancel?.();
    };
    close.onclick = doCancel;
    cancel.onclick = () => { if (cancel.textContent === 'Close') { controller.closed = true; root.remove(); } else doCancel(); };
    controller.onCancel = null;
    active = controller;
    return controller;
  }

  window.IDKTransfer = { begin };
})();
