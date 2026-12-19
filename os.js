const OS = (() => {
  const desktop = document.getElementById('desktop');
  const iconLayer = document.getElementById('icons');
  const windowLayer = document.getElementById('windows');
  const dock = document.getElementById('dock');
  const busyCursor = document.getElementById('busy-cursor');
  const template = document.getElementById('window-template');
  const startToggle = document.getElementById('start-toggle');
  const startMenu = document.getElementById('start-menu');
  const startSearch = document.getElementById('start-search');
  const startApps = document.getElementById('start-apps');
  const startRecent = document.getElementById('start-recent');
  const notifications = document.getElementById('notifications');
  const notificationToggle = document.getElementById('notification-toggle');
  const notificationCount = document.getElementById('notification-count');
  const notificationsPanel = document.getElementById('notifications-panel');
  const notificationList = document.getElementById('notification-list');
  const notificationsClear = document.getElementById('notifications-clear');
  const clockTime = document.getElementById('clock-time');
  const clockDate = document.getElementById('clock-date');
  const clockWeek = document.getElementById('clock-week');
  const echoCompanion = document.getElementById('echo-companion');

  const open = new Map();
  let zIndex = 10;
  let spawnOffset = 0;
  let loadingCount = 0;
  let unreadNotifications = 0;
  let workspaceSaveTimer = null;
  let restoringWorkspace = false;
  const WORKSPACE_KEY = 'idkWorkspace';
  const ACTIVITY_KEY = 'idkActivityHistory';
  const notificationHistory = (() => {
    const saved = store.get(ACTIVITY_KEY, []);
    return Array.isArray(saved) ? saved.filter(item => item && item.title && item.message).slice(0, 50) : [];
  })();

  function persistActivity() {
    store.set(ACTIVITY_KEY, notificationHistory);
  }

  function setLoading(loading) {
    loadingCount = Math.max(0, loadingCount + (loading ? 1 : -1));
    desktop.classList.toggle('loading', loadingCount > 0);
    desktop.setAttribute('aria-busy', String(loadingCount > 0));
    busyCursor?.classList.toggle('show', loadingCount > 0);
  }

  function loadingView(title) {
    const view = document.createElement('div');
    view.className = 'loading-state';
    view.setAttribute('role', 'status');
    view.setAttribute('aria-live', 'polite');
    view.append(
      Object.assign(document.createElement('span'), { className: 'loading-orbit', 'aria-hidden': 'true' }),
      Object.assign(document.createElement('strong'), { textContent: title }),
      Object.assign(document.createElement('span'), { className: 'loading-dots', textContent: 'Please wait' })
    );
    return view;
  }

  function closeStart() {
    if (!startMenu) return;
    startMenu.hidden = true;
    startToggle?.setAttribute('aria-expanded', 'false');
  }

  function notify(title, message, kind = 'info') {
    if (!notifications) return;
    const item = { title, message, kind, at: Date.now() };
    notificationHistory.unshift(item);
    notificationHistory.splice(30);
    persistActivity();
    window.dispatchEvent(new CustomEvent('idk-activity', { detail: item }));
    unreadNotifications += 1;
    renderNotifications();
    const toast = document.createElement('article');
    toast.className = `notification ${kind}`;
    const close = document.createElement('button');
    close.className = 'notification-close';
    close.type = 'button';
    close.setAttribute('aria-label', 'Dismiss notification');
    close.textContent = '×';
    close.addEventListener('click', () => toast.remove());
    toast.append(
      Object.assign(document.createElement('strong'), { textContent: title }),
      Object.assign(document.createElement('p'), { textContent: message }),
      close
    );
    notifications.append(toast);
    setTimeout(() => toast.remove(), 5200);
  }

  function renderNotifications() {
    if (notificationCount) {
      notificationCount.textContent = String(unreadNotifications);
      notificationCount.hidden = unreadNotifications === 0;
    }
    if (!notificationList) return;
    notificationList.replaceChildren();
    if (!notificationHistory.length) {
      notificationList.append(Object.assign(document.createElement('div'), { className: 'empty-state', textContent: 'You are all caught up.' }));
      return;
    }
    notificationHistory.forEach(item => {
      const entry = document.createElement('article');
      entry.className = `notification-center-item ${item.kind}`;
      entry.append(
        Object.assign(document.createElement('strong'), { textContent: item.title }),
        Object.assign(document.createElement('p'), { textContent: item.message }),
        Object.assign(document.createElement('time'), { textContent: new Date(item.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) })
      );
      notificationList.append(entry);
    });
  }

  notificationToggle?.addEventListener('click', event => {
    event.stopPropagation();
    const opening = notificationsPanel?.hidden;
    if (notificationsPanel) notificationsPanel.hidden = !opening;
    notificationToggle.setAttribute('aria-expanded', String(Boolean(opening)));
    if (opening) { unreadNotifications = 0; renderNotifications(); }
  });
  function clearActivity() {
    notificationHistory.length = 0;
    unreadNotifications = 0;
    persistActivity();
    renderNotifications();
    window.dispatchEvent(new Event('idk-activity-cleared'));
  }

  notificationsClear?.addEventListener('click', clearActivity);
  document.addEventListener('pointerdown', event => {
    if (notificationsPanel && !notificationsPanel.contains(event.target) && event.target !== notificationToggle) {
      notificationsPanel.hidden = true;
      notificationToggle?.setAttribute('aria-expanded', 'false');
    }
  });
  renderNotifications();

  window.addEventListener('pointermove', event => {
    if (!busyCursor) return;
    busyCursor.style.left = `${event.clientX + 14}px`;
    busyCursor.style.top = `${event.clientY + 14}px`;
  });

  function focus(win) {
    closeStart();
    window.TV?.restore(win);
    windowLayer.querySelectorAll('.window.focused').forEach(other => other.classList.remove('focused'));
    win.style.zIndex = ++zIndex;
    win.classList.add('focused');
    win.classList.remove('minimized');
    scheduleWorkspaceSave();
  }

  function workspaceSnapshot() {
    return [...open.entries()]
      .filter(([key]) => !key.includes(':') && APPS[key] && !APPS[key].multi)
      .map(([appId, win]) => ({
        appId,
        left: win.style.left,
        top: win.style.top,
        width: win.style.width,
        height: win.style.height,
        classes: ['minimized', 'maximized', 'snapped-left', 'snapped-right'].filter(name => win.classList.contains(name))
      }));
  }

  function saveWorkspace() {
    workspaceSaveTimer = null;
    if (restoringWorkspace) return;
    store.set(WORKSPACE_KEY, workspaceSnapshot());
  }

  function scheduleWorkspaceSave() {
    if (restoringWorkspace) return;
    clearTimeout(workspaceSaveTimer);
    workspaceSaveTimer = setTimeout(saveWorkspace, 120);
  }

  function applyWorkspaceState(win, state) {
    const value = (property, fallback) => {
      const parsed = Number.parseFloat(state[property]);
      return Number.isFinite(parsed) ? parsed : fallback;
    };
    const width = Math.min(Math.max(320, value('width', 640)), Math.max(320, desktop.clientWidth - 20));
    const height = Math.min(Math.max(220, value('height', 420)), Math.max(220, desktop.clientHeight - 100));
    const left = Math.min(Math.max(0, value('left', 24)), Math.max(0, desktop.clientWidth - width - 20));
    const top = Math.min(Math.max(0, value('top', 24)), Math.max(0, desktop.clientHeight - height - 84));
    win.style.left = `${left}px`;
    win.style.top = `${top}px`;
    win.style.width = `${width}px`;
    win.style.height = `${height}px`;
    ['minimized', 'maximized', 'snapped-left', 'snapped-right'].forEach(name => win.classList.toggle(name, Array.isArray(state.classes) && state.classes.includes(name)));
  }

  async function restoreWorkspace({ quiet = false } = {}) {
    if (restoringWorkspace) return 0;
    const saved = store.get(WORKSPACE_KEY, []);
    const items = Array.isArray(saved)
      ? saved.filter(item => item && APPS[item.appId] && !APPS[item.appId].multi && !APPS[item.appId].action)
      : [];
    if (!items.length) {
      if (!quiet) notify('Workspace', 'There is no saved workspace to restore.');
      return 0;
    }

    restoringWorkspace = true;
    let restored = 0;
    try {
      for (const item of items) {
        if (open.has(item.appId)) {
          applyWorkspaceState(open.get(item.appId), item);
          restored += 1;
          continue;
        }
        await launch(item.appId, { workspace: item });
        const win = open.get(item.appId);
        if (win) {
          applyWorkspaceState(win, item);
          restored += 1;
        }
      }
    } finally {
      restoringWorkspace = false;
      saveWorkspace();
    }
    if (!quiet) notify('Workspace', `${restored} app${restored === 1 ? '' : 's'} restored.`);
    return restored;
  }

  function clearWorkspace() {
    store.set(WORKSPACE_KEY, []);
    notify('Workspace', 'Saved workspace cleared.');
  }

  function place(win, width, height) {
    const maxW = Math.min(width, desktop.clientWidth - 40);
    const maxH = Math.min(height, desktop.clientHeight - 120);
    win.style.width = `${maxW}px`;
    win.style.height = `${maxH}px`;
    win.style.left = `${Math.max(12, (desktop.clientWidth - maxW) / 2 + spawnOffset)}px`;
    win.style.top = `${Math.max(12, (desktop.clientHeight - maxH) / 2 - 30 + spawnOffset)}px`;
    spawnOffset = (spawnOffset + 26) % 104;
  }

  function snap(win, side) {
    win.classList.remove('maximized', 'snapped-left', 'snapped-right');
    if (side === 'max') win.classList.add('maximized');
    if (side === 'left') win.classList.add('snapped-left');
    if (side === 'right') win.classList.add('snapped-right');
  }

  function cycleSnap(win) {
    if (win.classList.contains('snapped-left')) return snap(win, 'right');
    if (win.classList.contains('snapped-right')) return snap(win, 'max');
    if (win.classList.contains('maximized')) return snap(win, 'free');
    snap(win, 'left');
  }

  function drag(win, handle) {
    let snapPreview = null;
    let snapTarget = null;

    const ensureSnapPreview = () => {
      if (snapPreview) return snapPreview;
      snapPreview = document.createElement('div');
      snapPreview.className = 'idk-snap-preview';
      snapPreview.setAttribute('aria-hidden', 'true');
      desktop.append(snapPreview);
      return snapPreview;
    };

    const clearSnapPreview = () => {
      snapPreview?.classList.remove('show', 'left', 'right', 'max');
      snapTarget = null;
    };

    const updateSnapPreview = (clientX, clientY) => {
      const rect = desktop.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const edge = Math.min(96, Math.max(64, desktop.clientWidth * 0.08));
      let target = null;
      if (y <= edge) target = 'max';
      else if (x <= edge) target = 'left';
      else if (x >= desktop.clientWidth - edge) target = 'right';

      snapTarget = target;
      const preview = ensureSnapPreview();
      preview.classList.remove('show', 'left', 'right', 'max');
      if (!target) return;
      preview.classList.add('show', target);
    };

    handle.addEventListener('pointerdown', event => {
      if (event.target.closest('.ctrl')) return;
      focus(win);
      const rect = win.getBoundingClientRect();
      const desktopRect = desktop.getBoundingClientRect();
      const offsetX = event.clientX - rect.left;
      const offsetY = event.clientY - rect.top;
      let lastX = event.clientX;
      let lastY = event.clientY;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      const move = e => {
        lastX = e.clientX;
        lastY = e.clientY;
        win.classList.remove('maximized', 'snapped-left', 'snapped-right');
        updateSnapPreview(e.clientX, e.clientY);
        const nextLeft = e.clientX - desktopRect.left - offsetX;
        const nextTop = e.clientY - desktopRect.top - offsetY;
        win.style.left = `${Math.min(Math.max(0, nextLeft), Math.max(0, desktop.clientWidth - rect.width))}px`;
        win.style.top = `${Math.min(Math.max(0, nextTop), Math.max(0, desktop.clientHeight - rect.height))}px`;
      };
      const finish = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        const target = snapTarget;
        clearSnapPreview();
        if (target) snap(win, target);
        scheduleWorkspaceSave();
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    });
  }

  function resize(win, handle) {
    handle.addEventListener('pointerdown', event => {
      event.preventDefault();
      focus(win);
      const rect = win.getBoundingClientRect();
      const desktopRect = desktop.getBoundingClientRect();
      const left = rect.left - desktopRect.left;
      const top = rect.top - desktopRect.top;
      const move = e => {
        const maxWidth = Math.max(320, desktop.clientWidth - left);
        const maxHeight = Math.max(220, desktop.clientHeight - top);
        win.style.width = `${Math.min(maxWidth, Math.max(320, e.clientX - rect.left))}px`;
        win.style.height = `${Math.min(maxHeight, Math.max(220, e.clientY - rect.top))}px`;
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        scheduleWorkspaceSave();
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });
  }

  function markDock() {
    dock.querySelectorAll('.dock-btn').forEach(btn => {
      const id = btn.dataset.app;
      const running = open.has(id) || [...open.keys()].some(key => key.startsWith(`${id}:`));
      btn.classList.toggle('running', running);
    });
  }

  function buildDockMedia() {
    let audioState = window.IDK_AUDIO_STATE || { playing: false, audio: null, name: '' };
    const media = document.createElement('div');
    media.className = 'dock-media';
    media.title = 'Music controls';
    const toggle = document.createElement('button');
    toggle.className = 'dock-media-btn';
    toggle.type = 'button';
    toggle.setAttribute('aria-label', 'Play music');
    const previous = document.createElement('button');
    previous.className = 'dock-media-btn';
    previous.type = 'button';
    previous.textContent = '|<';
    previous.setAttribute('aria-label', 'Previous song');
    const next = document.createElement('button');
    next.className = 'dock-media-btn';
    next.type = 'button';
    next.textContent = '>|';
    next.setAttribute('aria-label', 'Next song');
    const stop = document.createElement('button');
    stop.className = 'dock-media-btn';
    stop.type = 'button';
    stop.textContent = '■';
    stop.setAttribute('aria-label', 'Stop music');
    const volume = document.createElement('input');
    volume.className = 'dock-media-volume';
    volume.type = 'range';
    volume.min = '0';
    volume.max = '1';
    volume.step = '.01';
    volume.value = '1';
    volume.setAttribute('aria-label', 'Music volume');
    const label = document.createElement('span');
    label.className = 'dock-media-label';
    label.textContent = 'Music idle';

    const update = event => {
      audioState = { ...audioState, ...(event.detail || {}) };
      const audio = audioState.audio;
      const youtube = audioState.type === 'youtube';
      const active = Boolean((audio && (audio.currentSrc || audio.src)) || youtube || audioState.track);
      toggle.textContent = active && audioState.playing ? '❚❚' : '▶';
      toggle.setAttribute('aria-label', active && audioState.playing ? 'Pause music' : 'Play music');
      previous.disabled = !active;
      next.disabled = !active;
      volume.value = String(audio ? audio.volume : audioState.volume ?? 1);
      volume.disabled = youtube;
      label.textContent = audioState.name && audioState.name !== 'Nothing loaded yet.'
        ? audioState.name
        : 'Music idle';
    };
    toggle.addEventListener('click', () => {
      const audio = audioState.audio;
      const active = Boolean((audio && (audio.currentSrc || audio.src)) || audioState.type === 'youtube' || audioState.track);
      if (window.IDK_MUSIC_PLAYER && active) {
        window.IDK_MUSIC_PLAYER.toggle();
        return;
      }
      if (!audio || !active) {
        launch('music');
        return;
      }
      if (audioState.type === 'youtube') window.dispatchEvent(new CustomEvent('idk-youtube-control', { detail: { action: 'toggle' } }));
      else if (audio.paused) audio.play().catch(() => {});
      else audio.pause();
    });
    stop.addEventListener('click', () => {
      if (window.IDK_MUSIC_PLAYER) window.IDK_MUSIC_PLAYER.stop();
      else if (audioState.type === 'youtube') window.dispatchEvent(new CustomEvent('idk-youtube-control', { detail: { action: 'stop' } }));
      else if (audioState.audio) { audioState.audio.pause(); audioState.audio.currentTime = 0; }
    });
    previous.addEventListener('click', () => window.IDK_MUSIC_PLAYER?.previous());
    next.addEventListener('click', () => window.IDK_MUSIC_PLAYER?.next());
    volume.addEventListener('input', () => {
      if (audioState.audio) audioState.audio.volume = Number(volume.value);
    });
    window.addEventListener('idk-audio-state', update);
    update({ detail: audioState });
    media.append(previous, toggle, next, stop, volume, label);
    dock.append(media);
  }

  function saveDesktopOrder() {
    store.set('desktopOrder', [...iconLayer.querySelectorAll('.desktop-icon:not(.desktop-file-icon)')].map(icon => icon.dataset.app).filter(Boolean));
  }

  function makeIconDraggable(icon) {
    let moved = false;
    let suppressClick = false;
    let startX = 0;
    let startY = 0;

    const finish = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      icon.classList.remove('dragging');
      iconLayer.classList.remove('dragging');
      if (moved) {
        suppressClick = true;
        saveDesktopOrder();
      }
    };
    const move = event => {
      if (!moved && Math.hypot(event.clientX - startX, event.clientY - startY) < 8) return;
      moved = true;
      icon.classList.add('dragging');
      iconLayer.classList.add('dragging');
      const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('.desktop-icon');
      if (!target || target === icon || target.classList.contains('tv-desktop') || target.parentElement !== iconLayer) return;
      const rect = target.getBoundingClientRect();
      const before = event.clientY < rect.top + rect.height / 2;
      iconLayer.insertBefore(icon, before ? target : target.nextSibling);
    };

    icon.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      moved = false;
      startX = event.clientX;
      startY = event.clientY;
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    });
    icon.addEventListener('click', event => {
      if (suppressClick) {
        suppressClick = false;
        event.preventDefault();
        return;
      }
      launch(icon.dataset.app);
    });
  }

  function orderedDesktopApps() {
    const order = store.get('desktopOrder', []);
    const rank = new Map(Array.isArray(order) ? order.map((id, index) => [id, index]) : []);
    return Object.entries(APPS)
      .filter(([, app]) => app.desktop)
      .sort(([first], [second]) => {
        if (first === 'extras' && second !== 'extras') return -1;
        if (second === 'extras' && first !== 'extras') return 1;
        return (rank.get(first) ?? Number.MAX_SAFE_INTEGER) - (rank.get(second) ?? Number.MAX_SAFE_INTEGER);
      });
  }

  async function launch(appId, opts = {}) {
    const app = APPS[appId];
    if (!app) return;

    if (window.IDKPermissions?.can && !window.IDKPermissions.can(appId, 'open')) {
      notify('App permissions', `${app.title} is blocked. Allow it in App Permissions to open it.`);
      return;
    }

    if (appId !== 'player') {
      const recent = store.get('recentApps', []);
      store.set('recentApps', [appId, ...(Array.isArray(recent) ? recent : []).filter(id => id !== appId)].slice(0, 6));
      document.dispatchEvent(new Event('idk-recent-changed'));
    }

    if (app.action) {
      app.action();
      return;
    }

    if (!app.multi && open.has(appId)) {
      focus(open.get(appId));
      return;
    }

    const win = template.content.firstElementChild.cloneNode(true);
    const key = app.multi ? `${appId}:${Date.now()}` : appId;
    win.dataset.app = appId;
    win.dataset.windowKey = key;
    const titlebar = win.querySelector('.titlebar');
    const content = win.querySelector('.content');
    win.querySelector('.title').textContent = opts.title || app.title;
    place(win, opts.width || app.width || 720, opts.height || app.height || 520);
    if (opts.workspace) applyWorkspaceState(win, opts.workspace);
    windowLayer.append(win);
    focus(win);
    drag(win, titlebar);
    resize(win, win.querySelector('.resizer'));

    const snapButton = document.createElement('button');
    snapButton.className = 'ctrl snap';
    snapButton.type = 'button';
    snapButton.title = 'Snap window';
    snapButton.setAttribute('aria-label', 'Snap window');
    snapButton.textContent = '◧';
    snapButton.addEventListener('click', () => { cycleSnap(win); scheduleWorkspaceSave(); });
    titlebar.querySelector('.controls')?.insertBefore(snapButton, titlebar.querySelector('.close'));

    open.set(key, win);
    markDock();

    win.addEventListener('pointerdown', () => focus(win), true);
    win.querySelector('.close').addEventListener('click', () => {
      window.TV?.release(win);
      content.firstElementChild?.cleanup?.();
      const frame = content.querySelector('iframe');
      if (frame && frame.src.startsWith('blob:')) URL.revokeObjectURL(frame.src);
      win.remove();
      open.delete(key);
      markDock();
      scheduleWorkspaceSave();
    });
    win.querySelector('.min').addEventListener('click', () => {
      window.TV?.minimize(win);
      win.classList.add('minimized');
      scheduleWorkspaceSave();
    });
    win.querySelector('.max').addEventListener('click', () => {
      win.classList.remove('snapped-left', 'snapped-right');
      win.classList.toggle('maximized');
      scheduleWorkspaceSave();
    });
    titlebar.addEventListener('dblclick', event => {
      if (event.target.closest('.ctrl')) return;
      win.classList.remove('snapped-left', 'snapped-right');
      win.classList.toggle('maximized');
      scheduleWorkspaceSave();
    });

    content.replaceChildren(loadingView(`Opening ${app.title}`));
    content.setAttribute('aria-busy', 'true');

    setLoading(true);
    try {
      const view = await app.render(opts);
      content.replaceChildren(view);
    } catch (err) {
      content.replaceChildren(Object.assign(document.createElement('div'), {
        className: 'empty-state',
        textContent: err.message
      }));
    } finally {
      content.removeAttribute('aria-busy');
      setLoading(false);
    }
  }

  function timezoneOffsetMinutes(zone, date = new Date()) {
    try {
      const part = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' })
        .formatToParts(date)
        .find(item => item.type === 'timeZoneName')?.value || 'GMT';
      const match = part.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
      if (!match) return 0;
      return (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3] || 0));
    } catch (e) {
      return 0;
    }
  }

  function datePartsInTimezone(date, timeZone) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone, year: 'numeric', month: 'numeric', day: 'numeric'
    }).formatToParts(date);
    return Object.fromEntries(parts
      .filter(part => ['year', 'month', 'day'].includes(part.type))
      .map(part => [part.type, Number(part.value)]));
  }

  function isoWeekNumber(date, timeZone) {
    const parts = datePartsInTimezone(date, timeZone);
    const thursday = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
    const weekday = thursday.getUTCDay() || 7;
    thursday.setUTCDate(thursday.getUTCDate() + 4 - weekday);
    const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
    return Math.ceil((((thursday - yearStart) / 86400000) + 1) / 7);
  }

  function tickClock() {
    const timezone = store.get('timezone', '');
    const daylightSaving = store.get('timezoneDST', true);
    let now = new Date();
    let timeZone = timezone || undefined;
    if (timezone && daylightSaving === false) {
      const offset = Number(store.get('timezoneOffset', timezoneOffsetMinutes(timezone))) || 0;
      now = new Date(now.getTime() + offset * 60000);
      timeZone = 'UTC';
    }
    const use24 = store.get('clock24', false);
    clockTime.textContent = now.toLocaleTimeString([], {
      hour: use24 ? '2-digit' : 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: !use24,
      timeZone
    });
    clockDate.textContent = now.toLocaleDateString([], {
      weekday: 'long', month: 'long', day: 'numeric',
      timeZone
    });
    clockWeek.textContent = `Week ${String(isoWeekNumber(now, timeZone)).padStart(2, '0')}`;
  }

  function desktopFiles() {
    return [...iconLayer.querySelectorAll('.desktop-file-icon')];
  }

  function syncDesktopFiles() {
    if (!window.IDKFiles?.getFiles) return [];
    const files = window.IDKFiles.getFiles().filter(item => item && item.type === 'file' && !item.trashed);
    const existing = new Map(desktopFiles().map(icon => [icon.dataset.fileId, icon]));
    files.forEach(file => {
      let icon = existing.get(file.id);
      if (!icon) {
        icon = document.createElement('button');
        icon.className = 'desktop-icon desktop-file-icon';
        icon.type = 'button';
        icon.dataset.fileId = file.id;
        icon.dataset.fileName = file.name;
        icon.dataset.app = 'files';
        icon.innerHTML = '<span class="glyph">📄</span><span class="label"></span>';
        makeIconDraggable(icon);
        iconLayer.append(icon);
      }
      icon.querySelector('.label').textContent = file.name;
      icon.dataset.fileName = file.name;
      icon.title = file.name;
      existing.delete(file.id);
    });
    existing.forEach(icon => icon.remove());
    return files;
  }

  function organizeDesktopFiles() {
    const files = desktopFiles().sort((a, b) => a.dataset.fileName.localeCompare(b.dataset.fileName, undefined, { numeric: true, sensitivity: 'base' }));
    files.forEach(icon => iconLayer.append(icon));
    files.forEach(icon => icon.classList.remove('desktop-file-sorted'));
    files.forEach((icon, index) => setTimeout(() => icon.classList.add('desktop-file-sorted'), index * 25));
    saveDesktopOrder();
    notify('Desktop organized', 'Your desktop files are now in alphabetical order.', 'success');
  }

  function showEchoQuestion(anchor, message, actions) {
    document.querySelector('.idk-echo-question')?.remove();
    const card = document.createElement('section');
    card.className = 'idk-echo-question';
    card.setAttribute('role', 'dialog');
    card.innerHTML = '<strong>IDK Echo</strong><p></p><div class="idk-echo-actions"></div>';
    card.querySelector('p').textContent = message;
    const actionsEl = card.querySelector('.idk-echo-actions');
    actions.forEach(action => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = action.label;
      button.addEventListener('click', () => {
        card.remove();
        action.run();
      });
      actionsEl.append(button);
    });
    desktop.append(card);
    const rect = anchor?.getBoundingClientRect();
    const desktopRect = desktop.getBoundingClientRect();
    const x = rect ? Math.min(rect.right + 14, desktopRect.right - 300) : desktopRect.left + 24;
    const y = rect ? Math.max(desktopRect.top + 24, Math.min(rect.top, desktopRect.bottom - 170)) : desktopRect.top + 120;
    card.style.left = Math.max(12, x - desktopRect.left) + 'px';
    card.style.top = Math.max(12, y - desktopRect.top) + 'px';
    requestAnimationFrame(() => card.classList.add('show'));
  }

  function openEchoExperience() {
    const files = syncDesktopFiles();
    if (files.length) {
      const names = files.slice(0, 6).map(file => file.name).join(', ');
      const anchor = desktopFiles()[0] || echoCompanion;
      showEchoQuestion(
        anchor,
        files.length === 1
          ? `I found 1 file: ${names}. Want me to organize your desktop?`
          : `I found ${files.length} files: ${names}. Want me to organize them in alphabetical order?`,
        [
          {
            label: files.length === 1 ? 'Organize' : 'Yes, organize',
            run: () => files.length > 1 ? organizeDesktopFiles() : notify('Desktop organized', 'Your desktop is ready.', 'success')
          },
          { label: 'No thanks', run: () => {} }
        ]
      );
      return;
    }

    const anchor = echoCompanion;
    showEchoQuestion(anchor, 'What can I help you with?', [
      { label: 'Tell me a joke', run: () => notify('IDK Echo', 'Why did the computer go to the doctor? It had a byte of a problem. 😄') },
      { label: 'Fun fact', run: () => notify('IDK Echo', 'A group of flamingos is called a flamboyance. 🦩') },
      { label: 'Organize desktop', run: () => organizeDesktopApps() }
    ]);
  }

  function organizeDesktopApps() {
    const apps = [...iconLayer.querySelectorAll('.desktop-icon:not(.desktop-file-icon):not(.tv-desktop)')];
    apps.sort((a, b) => a.querySelector('.label')?.textContent.localeCompare(b.querySelector('.label')?.textContent, undefined, { sensitivity: 'base' }));
    apps.forEach(icon => iconLayer.append(icon));
    saveDesktopOrder();
    notify('Desktop organized', 'Your apps are now in alphabetical order.', 'success');
  }

  function setupDesktopImport() {
    const importButton = document.getElementById('desktop-import');
    const input = document.getElementById('desktop-import-input');
    if (!importButton || !input) return;
    importButton.addEventListener('click', () => input.click());
    input.addEventListener('change', async () => {
      if (input.files?.length && window.IDKFiles?.importFiles) {
        await window.IDKFiles.importFiles(input.files);
        syncDesktopFiles();
        input.value = '';
      }
    });
    desktop.addEventListener('dragover', event => {
      event.preventDefault();
      desktop.classList.add('file-drop-active');
    });
    desktop.addEventListener('dragleave', event => {
      if (!desktop.contains(event.relatedTarget)) desktop.classList.remove('file-drop-active');
    });
    desktop.addEventListener('drop', async event => {
      event.preventDefault();
      desktop.classList.remove('file-drop-active');
      if (event.dataTransfer?.files?.length && window.IDKFiles?.importFiles) {
        await window.IDKFiles.importFiles(event.dataTransfer.files);
        syncDesktopFiles();
      }
    });
    window.addEventListener('idk-data-changed', event => {
      if (event.detail?.type === 'files') syncDesktopFiles();
    });
  }

  function setupEchoCompanion() {
    if (!echoCompanion) return;
    echoCompanion.addEventListener('click', openEchoExperience);
  }

  function buildStartMenu() {
    if (!startToggle || !startMenu || !startApps) return;
    const renderRecent = () => {
      if (!startRecent) return;
      const recent = store.get('recentApps', []).filter(id => APPS[id] && id !== 'player').slice(0, 4);
      startRecent.replaceChildren();
      if (!recent.length) {
        startRecent.append(Object.assign(document.createElement('span'), { className: 'recent-empty', textContent: 'No apps used yet' }));
        return;
      }
      recent.forEach(id => {
        const app = APPS[id];
        const button = document.createElement('button');
        button.className = 'recent-app';
        button.type = 'button';
        button.innerHTML = `<span class="recent-app-glyph">${app.glyph}</span><span>${app.title}</span>`;
        button.addEventListener('click', () => { closeStart(); launch(id); });
        startRecent.append(button);
      });
    };
    const render = () => {
      const query = startSearch.value.trim().toLowerCase();
      startApps.replaceChildren();
      Object.entries(APPS)
        .filter(([id, app]) => id !== 'player' && (!query || app.title.toLowerCase().includes(query)))
        .forEach(([id, app]) => {
          const button = document.createElement('button');
          button.className = `start-app${app.danger ? ' danger' : ''}`;
          button.type = 'button';
          button.innerHTML = `<span class="start-app-glyph">${app.glyph}</span><span>${app.title}</span>`;
          button.addEventListener('click', () => { closeStart(); launch(id); });
          startApps.append(button);
        });
       if (!startApps.children.length) startApps.append(Object.assign(document.createElement('div'), { className: 'empty-state', textContent: 'No apps found.' }));
      renderRecent();
    };
    startSearch.addEventListener('input', render);
    document.addEventListener('idk-recent-changed', renderRecent);
    startToggle.addEventListener('click', event => {
      event.stopPropagation();
      const opening = startMenu.hidden;
      startMenu.hidden = !opening;
      startToggle.setAttribute('aria-expanded', String(opening));
      if (opening) { render(); startSearch.focus(); }
    });
    document.addEventListener('pointerdown', event => {
      if (!startMenu.contains(event.target) && event.target !== startToggle) closeStart();
    });
    window.addEventListener('keydown', event => {
      if ((event.ctrlKey || event.metaKey) && event.code === 'Space') {
        event.preventDefault();
        startToggle.click();
      }
      if (event.key === 'Escape') closeStart();
      if ((event.ctrlKey || event.metaKey) && event.altKey && event.code === 'KeyR') {
        event.preventDefault();
        restoreWorkspace();
      }
      if ((event.ctrlKey || event.metaKey) && event.altKey && event.code === 'Space') {
        event.preventDefault();
        launch('run');
      }
    });
    render();
    renderRecent();
  }

  function configureIconColumns() {
    if (!iconLayer) return;
    const mobile = window.matchMedia('(max-width: 700px)').matches;
    const rows = mobile ? 4 : 6;
    const rowHeight = mobile ? 92 : 106;
    iconLayer.style.gridTemplateRows = `repeat(${rows}, ${rowHeight}px)`;
    iconLayer.style.gridAutoFlow = 'column';
    iconLayer.style.gridAutoColumns = mobile ? '82px' : '92px';
    iconLayer.style.width = `calc(100vw - ${mobile ? 40 : 40}px)`;
    iconLayer.style.maxWidth = `calc(100vw - ${mobile ? 40 : 40}px)`;
    iconLayer.style.maxHeight = `calc(100vh - ${mobile ? 132 : 150}px)`;
    iconLayer.style.overflowX = 'auto';
    iconLayer.style.overflowY = 'hidden';
  }

  function build() {
    configureIconColumns();
    orderedDesktopApps().forEach(([id, app]) => {
      const icon = document.createElement('button');
      icon.className = 'desktop-icon';
      icon.type = 'button';
      icon.dataset.app = id;
      icon.innerHTML = `<span class="glyph">${app.glyph}</span><span class="label">${app.title}</span>`;
      if (id === 'tv') window.TV?.mount(icon);
      if (id !== 'tv') makeIconDraggable(icon);
      iconLayer.append(icon);
    });
    Object.entries(APPS).forEach(([id, app]) => {
      if (app.dock === false) return;

      const btn = document.createElement('button');
      btn.className = 'dock-btn';
      btn.type = 'button';
      btn.dataset.app = id;
      btn.title = app.title;
      btn.setAttribute('aria-label', app.title);
      if (app.danger) btn.classList.add('danger');
      btn.innerHTML = app.glyph;
      btn.addEventListener('click', () => launch(id));
      dock.append(btn);
    });
    buildDockMedia();

    const savedWallpaper = store.get('wallpaper', DEFAULT_WALLPAPER);
    applyWallpaper(savedWallpaper);
    applyTheme(store.get('theme', 'midnight'));
    if (window.IDKBackgroundTheme?.applyChoice) window.IDKBackgroundTheme.applyChoice(store.get('idkUIColorTheme', 'auto'), savedWallpaper);
    applyIconSize(store.get('iconSize', 'normal'));
    applyDockPosition(store.get('dockPosition', 'bottom'));
    applyMotion(store.get('motion', 'on'));
    setupEchoCompanion();
    setupDesktopImport();
    syncDesktopFiles();
    buildStartMenu();
    tickClock();
    setInterval(tickClock, 1000);
    window.addEventListener('resize', configureIconColumns);
    window.addEventListener('beforeunload', saveWorkspace);
    const params = new URLSearchParams(location.search);
    if (params.get('room') || location.hash === '#chat') setTimeout(() => launch('chat'), 0);
    else if (store.get(WORKSPACE_KEY, []).length) setTimeout(() => restoreWorkspace({ quiet: true }), 0);
  }

  build();
  return {
    open: launch,
    focus,
    tickClock,
    setLoading,
    notify,
     restoreWorkspace,
     saveWorkspace,
     clearWorkspace,
    clearActivity,
    getActivityHistory: () => notificationHistory.map(item => ({ ...item }))
  };
})();

window.OS = OS;
