/* IDK Command Palette - press Ctrl+K (Cmd+K on Mac) to jump to any app or command. */
(() => {
  const STYLE = `
.idk-palette-backdrop{position:fixed;inset:0;z-index:99998;background:rgba(8,10,18,.55);backdrop-filter:blur(3px);display:flex;justify-content:center;align-items:flex-start;padding:96px 16px 16px;}
.idk-palette-backdrop[hidden]{display:none;}
.idk-palette{width:min(620px,100%);max-height:70vh;display:flex;flex-direction:column;background:linear-gradient(160deg,rgba(24,27,40,.97),rgba(16,18,28,.97));border:1px solid rgba(255,255,255,.14);border-radius:16px;box-shadow:0 24px 64px rgba(0,0,0,.55);overflow:hidden;font-family:inherit;}
.idk-palette-input{border:0;border-bottom:1px solid rgba(255,255,255,.1);background:transparent;color:inherit;padding:14px 18px;font-size:16px;outline:none;}
.idk-palette-input::placeholder{color:rgba(255,255,255,.4);}
.idk-palette-list{list-style:none;margin:0;padding:6px;overflow-y:auto;flex:1;}
.idk-palette-item{display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:10px 12px;border:0;border-radius:10px;background:transparent;color:inherit;cursor:pointer;font-size:14px;}
.idk-palette-item.active{background:rgba(120,140,255,.22);}
.idk-palette-glyph{width:28px;height:28px;flex:0 0 28px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:rgba(255,255,255,.08);font-size:15px;}
.idk-palette-label{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.idk-palette-tag{font-size:11px;opacity:.55;text-transform:uppercase;letter-spacing:.06em;}
.idk-palette-empty{padding:18px;text-align:center;opacity:.6;font-size:13px;}
.idk-palette-foot{display:flex;gap:14px;padding:8px 14px;border-top:1px solid rgba(255,255,255,.08);font-size:11px;opacity:.55;}
`;

  const el = (tag, props = {}, children = []) => {
    const node = Object.assign(document.createElement(tag), props);
    children.forEach(child => node.append(child));
    return node;
  };

  const RECENTS_KEY = 'idkPaletteRecents';
  const readRecents = () => {
    try { return JSON.parse(localStorage.getItem(RECENTS_KEY) || '[]'); } catch { return []; }
  };
  const noteRecent = id => {
    const recents = [id, ...readRecents().filter(x => x !== id)].slice(0, 6);
    try { localStorage.setItem(RECENTS_KEY, JSON.stringify(recents)); } catch { /* storage full is fine */ }
  };

  const commands = () => ([
    { glyph: '⤓', title: 'Save workspace', tag: 'Command', run: () => window.OS?.saveWorkspace?.() },
    { glyph: '⤒', title: 'Restore workspace', tag: 'Command', run: () => window.OS?.restoreWorkspace?.() },
    { glyph: '⌫', title: 'Clear workspace', tag: 'Command', run: () => window.OS?.clearWorkspace?.() },
    { glyph: '∅', title: 'Clear activity history', tag: 'Command', run: () => window.OS?.clearActivity?.() },
    { glyph: '＋', title: 'New note', tag: 'Command', run: () => window.OS?.open?.('notes') }
  ]);

  const appEntries = () => Object.entries(window.APPS || {})
    .filter(([id, app]) => id !== 'player' && app && app.title)
    .map(([id, app]) => ({ id: 'app:' + id, glyph: app.glyph || '▣', title: app.title, tag: 'App', run: () => noteRecent(id) || window.OS?.open?.(id) }));

  const matches = (entry, words) => {
    const hay = (entry.title + ' ' + entry.tag + ' ' + (entry.id || '')).toLowerCase();
    return words.every(word => hay.includes(word));
  };

  let backdrop, input, listEl, activeIndex = 0, current = [];

  const setActive = index => {
    activeIndex = index;
    const items = [...listEl.querySelectorAll('.idk-palette-item')];
    items.forEach((item, i) => item.classList.toggle('active', i === index));
    items[index]?.scrollIntoView({ block: 'nearest' });
  };

  const render = () => {
    const words = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const recents = readRecents();
    const pool = [...appEntries(), ...commands()];
    current = pool.filter(entry => matches(entry, words));
    if (!words.length) {
      current.sort((a, b) => {
        const ra = recents.indexOf((a.id || '').replace('app:', '')) + 1 || 99;
        const rb = recents.indexOf((b.id || '').replace('app:', '')) + 1 || 99;
        return ra - rb;
      });
    }
    listEl.replaceChildren();
    if (!current.length) {
      listEl.append(el('li', { className: 'idk-palette-empty', textContent: 'Nothing matches that' }));
      return;
    }
    current.forEach((entry, i) => {
      const item = el('li');
      const button = el('button', { className: 'idk-palette-item', type: 'button' }, [
        el('span', { className: 'idk-palette-glyph', textContent: entry.glyph }),
        el('span', { className: 'idk-palette-label', textContent: entry.title }),
        el('span', { className: 'idk-palette-tag', textContent: entry.tag })
      ]);
      button.addEventListener('click', () => run(entry));
      button.addEventListener('pointerenter', () => setActive(i));
      item.append(button);
      listEl.append(item);
    });
    setActive(0);
  };

  const run = entry => {
    close();
    try { entry.run?.(); } catch (error) { window.OS?.notify?.('Command palette', 'That action failed to run.'); }
  };

  const close = () => { backdrop.hidden = true; input.value = ''; };

  const open = () => {
    backdrop.hidden = false;
    input.value = '';
    render();
    input.focus();
  };

  const toggle = () => (backdrop.hidden ? open() : close());

  const build = () => {
    const style = el('style', { textContent: STYLE });
    backdrop = el('div', { className: 'idk-palette-backdrop' });
    backdrop.hidden = true;
    backdrop.setAttribute('role', 'presentation');
    const palette = el('div', { className: 'idk-palette', role: 'dialog', 'aria-label': 'Command palette' });
    input = el('input', { className: 'idk-palette-input', type: 'text', placeholder: 'Search apps and commands…', 'aria-label': 'Search apps and commands' });
    listEl = el('ul', { className: 'idk-palette-list', role: 'listbox' });
    const foot = el('div', { className: 'idk-palette-foot' }, [
      el('span', { textContent: '↑↓ move' }),
      el('span', { textContent: '↵ open' }),
      el('span', { textContent: 'Esc close' }),
      el('span', { textContent: 'Ctrl+K toggle' })
    ]);
    palette.append(input, listEl, foot);
    backdrop.append(palette);
    backdrop.addEventListener('pointerdown', event => { if (event.target === backdrop) close(); });
    input.addEventListener('input', render);
    input.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown') { event.preventDefault(); setActive(Math.min(activeIndex + 1, current.length - 1)); }
      else if (event.key === 'ArrowUp') { event.preventDefault(); setActive(Math.max(activeIndex - 1, 0)); }
      else if (event.key === 'Enter') { event.preventDefault(); current[activeIndex] && run(current[activeIndex]); }
      else if (event.key === 'Escape') { event.preventDefault(); close(); }
    });
    document.body.append(style, backdrop);
  };

  const boot = () => {
    build();
    window.addEventListener('keydown', event => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.code === 'KeyK') {
        event.preventDefault();
        toggle();
      }
    });
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.IDKCommandPalette = { open, close, toggle };
})();
