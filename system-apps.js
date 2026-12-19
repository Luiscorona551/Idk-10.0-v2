window.SYSTEM_APPS = (() => {
  const FILES_KEY = 'idkFileSystem';
  const NOTES_KEY = 'idkNotes';
  const NOTES_PAIR_KEY = 'idkNotesPair';
  const FILE_DB = 'idkFileBlobs';
  const FILE_STORE = 'files';
  const AI_ENDPOINT_KEY = 'idkAIEndpoint';
  const AI_MODEL_KEY = 'idkAIModel';
  const AI_COMPANION_NAME = 'IDK Echo';
  let fileDBPromise;

  const ui = (tag, props = {}, children = []) => {
    const node = Object.assign(document.createElement(tag), props);
    Object.entries(props).filter(([key]) => key.startsWith('aria-') || key.startsWith('data-')).forEach(([key, value]) => node.setAttribute(key, String(value)));
    children.forEach(child => node.append(child));
    return node;
  };

  const read = (key, fallback) => {
    try {
      const value = localStorage.getItem(key);
      return value === null ? fallback : JSON.parse(value);
    } catch (error) {
      return fallback;
    }
  };

  const write = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) { /* storage unavailable */ }
  };

  const friendlyAIError = error => {
    const message = String(error?.message || error || 'Unknown AI error');
    if (/429|quota|rate limit|resource exhausted/i.test(message)) return 'Cloud AI has reached its usage limit. Try Local AI or Offline AI, or try again later.';
    if (/401|403|api key|unauthorized|forbidden/i.test(message)) return 'Cloud AI credentials are not available. Ask the IDK owner to check the server AI settings, or choose Local AI.';
    if (/503|502|504|unavailable|failed to fetch|network/i.test(message)) return 'Cloud AI is temporarily unavailable. Your local IDK data is safe; try Local AI or Offline AI.';
    return message;
  };

   const openFileDB = () => {
     if (!window.indexedDB) return Promise.reject(new Error('Browser file storage is unavailable.'));
     if (fileDBPromise) return fileDBPromise;
     fileDBPromise = new Promise((resolve, reject) => {
       const database = window.IDKProfileStorage?.dbName?.() || FILE_DB;
       const request = window.indexedDB.open(database, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(FILE_STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not open file storage.'));
    });
    return fileDBPromise;
  };

  const storeBlob = async (id, blob) => {
    const db = await openFileDB();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(FILE_STORE, 'readwrite');
      transaction.objectStore(FILE_STORE).put(blob, id);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error('Could not save file.'));
    });
  };

  const loadBlob = async id => {
    const db = await openFileDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(FILE_STORE, 'readonly');
      const request = transaction.objectStore(FILE_STORE).get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('Could not read file.'));
    });
  };

  const deleteBlob = async id => {
    if (!window.indexedDB) return;
    const db = await openFileDB();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(FILE_STORE, 'readwrite');
      transaction.objectStore(FILE_STORE).delete(id);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error('Could not remove file.'));
    });
  };

  const blobFor = async entry => {
    if (entry.storage === 'indexeddb') return loadBlob(entry.id);
    if (typeof entry.content === 'string') return new Blob([entry.content], { type: entry.mime || 'text/plain' });
    return null;
  };

  const formatBytes = size => {
    if (!Number.isFinite(size)) return 'Unknown size';
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    if (size < 1024 * 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
    return `${(size / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  };

  const isTextFile = entry => entry.text === true || (entry.mime || '').startsWith('text/') || /\.(txt|md|json|csv|log|xml|html?|css|js|ts|jsx|tsx|yaml|yml|ini|conf|svg)$/i.test(entry.name);

  function initialFiles() {
    const folders = ['Desktop', 'Downloads', 'Documents', 'Pictures', 'Music', 'Videos'];
    return [
      ...folders.map(name => ({ id: name.toLowerCase(), name, type: 'folder', parent: '', updated: Date.now() })),
      { id: 'welcome', name: 'Welcome.txt', type: 'file', parent: '', updated: Date.now(), content: 'Welcome to IDK 10.0.\n\nThis is your local file system.', mime: 'text/plain', text: true }
    ];
  }

  function getFiles() {
    const files = read(FILES_KEY, null);
    if (Array.isArray(files) && files.length) {
      let changed = false;
      ['Desktop', 'Downloads', 'Documents', 'Pictures', 'Music', 'Videos'].forEach(name => {
        if (!files.some(item => item.type === 'folder' && item.parent === '' && item.name.toLowerCase() === name.toLowerCase())) {
          files.push({ id: name.toLowerCase(), name, type: 'folder', parent: '', updated: Date.now() });
          changed = true;
        }
      });
      if (changed) write(FILES_KEY, files);
      return files;
    }
    const seeded = initialFiles();
    write(FILES_KEY, seeded);
    return seeded;
  }

  async function importFileEntries(files, parent = '', target = null) {
    const entries = target || getFiles();
    const list = Array.from(files || []);
    const transfer = window.IDKTransfer?.begin?.({
      count: list.length,
      from: 'Your computer',
      to: parent ? `IDK Files / ${parent}` : 'IDK Files'
    });
    if (transfer) transfer.onCancel = () => { transfer.cancelled = true; };
    let imported = 0;
    for (const [index, file] of list.entries()) {
      if (transfer?.cancelled) break;
      const id = `${file.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}-${index}`;
      const entry = {
        id, name: file.name, type: 'file', parent,
        updated: Date.now(), size: file.size, mime: file.type || 'application/octet-stream',
        storage: 'indexeddb', text: isTextFile({ name: file.name, mime: file.type })
      };
      transfer?.step?.(index + 1, list.length, file.name);
      await storeBlob(entry.id, file);
      entries.push(entry);
      imported += 1;
    }
    const cancelled = Boolean(transfer?.cancelled);
    transfer?.finish?.(cancelled ? 'Cancelled' : undefined);
    write(FILES_KEY, entries);
    window.dispatchEvent(new CustomEvent('idk-data-changed', { detail: { type: 'files', key: FILES_KEY } }));
    if (list.length) window.OS?.notify('Files', cancelled ? 'Import cancelled.' : `${imported} file${imported === 1 ? '' : 's'} imported.`);
    return entries;
  }

  function writeTextFile(name, content, parent = '', mime = 'text/plain') {
    const files = getFiles();
    const safeName = String(name || 'Untitled.txt').trim() || 'Untitled.txt';
    const existing = files.find(item => item.type === 'file' && item.parent === parent && item.name === safeName);
    const entry = existing || { id: `${safeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`, name: safeName, type: 'file', parent, mime: 'text/plain', text: true };
    entry.content = String(content ?? '');
    entry.mime = mime;
    entry.storage = 'local';
    entry.size = new Blob([entry.content]).size;
    entry.updated = Date.now();
    if (!existing) files.push(entry);
    write(FILES_KEY, files);
    window.dispatchEvent(new CustomEvent('idk-data-changed', { detail: { type: 'files', key: FILES_KEY, entry } }));
    return entry;
  }

  async function writeBlobFile(name, blob, parent = '', mime = '', forcedId = '') {
    const files = getFiles();
    const safeName = String(name || 'Transferred file').trim() || 'Transferred file';
    const existing = files.find(item => item.type === 'file' && item.parent === parent && item.name === safeName);
    const entry = existing || { id: forcedId || `${safeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`, name: safeName, type: 'file', parent };
    entry.name = safeName;
    entry.parent = parent;
    entry.mime = mime || blob?.type || 'application/octet-stream';
    entry.size = Number(blob?.size || 0);
    entry.text = isTextFile(entry);
    entry.storage = 'indexeddb';
    entry.updated = Date.now();
    delete entry.content;
    await storeBlob(entry.id, blob);
    if (!existing) files.push(entry);
    write(FILES_KEY, files);
    window.dispatchEvent(new CustomEvent('idk-data-changed', { detail: { type: 'files', key: FILES_KEY, entry } }));
    return entry;
  }

  async function removeFileEntries(targets = []) {
    const entries = getFiles();
    const ids = new Set(targets.map(item => item?.id).filter(Boolean));
    for (const entry of entries.filter(item => ids.has(item.id))) {
      if (entry.storage === 'indexeddb') await deleteBlob(entry.id).catch(() => {});
    }
    const remaining = entries.filter(item => !ids.has(item.id));
    write(FILES_KEY, remaining);
    window.dispatchEvent(new CustomEvent('idk-data-changed', { detail: { type: 'files', key: FILES_KEY } }));
    return remaining;
  }

  const visibleFiles = () => getFiles().filter(item => !item.trashed);

  const trashSubtreeIds = (entries, rootId, out = new Set()) => {
    out.add(rootId);
    entries.forEach(item => { if (item.parent === rootId && !out.has(item.id)) trashSubtreeIds(entries, item.id, out); });
    return out;
  };

  function getTrash() {
    const entries = getFiles();
    const trashedIds = new Set(entries.filter(item => item.trashed).map(item => item.id));
    return entries.filter(item => item.trashed && (!item.parent || !trashedIds.has(item.parent)));
  }

  function trashEntries(targets = []) {
    const entries = getFiles();
    const now = Date.now();
    const ids = new Set();
    targets.map(item => item?.id).filter(Boolean).forEach(id => {
      const entry = entries.find(item => item.id === id);
      if (entry && !entry.trashed) trashSubtreeIds(entries, id, ids);
    });
    let count = 0;
    ids.forEach(id => {
      if (id === 'recycle-bin') return;
      const entry = entries.find(item => item.id === id);
      if (!entry || entry.trashed) return;
      entry.trashed = true;
      entry.trashedAt = entry.trashedAt || now;
      entry.trashedFrom = entry.trashedFrom ?? entry.parent;
      count += 1;
    });
    if (count) {
      write(FILES_KEY, entries);
      window.dispatchEvent(new CustomEvent('idk-data-changed', { detail: { type: 'files', key: FILES_KEY } }));
    }
    return count;
  }

  function restoreFromTrash(targets = []) {
    const entries = getFiles();
    let restored = 0;
    targets.map(item => item?.id).filter(Boolean).forEach(id => {
      const entry = entries.find(item => item.id === id);
      if (!entry || !entry.trashed) return;
      const home = entry.trashedFrom ?? '';
      trashSubtreeIds(entries, id).forEach(childId => {
        const child = entries.find(item => item.id === childId);
        if (!child) return;
        child.trashed = false;
        delete child.trashedAt;
        delete child.trashedFrom;
      });
      const parent = home ? entries.find(item => item.id === home) : null;
      entry.parent = home && parent && !parent.trashed ? home : '';
      restored += 1;
    });
    if (restored) {
      write(FILES_KEY, entries);
      window.dispatchEvent(new CustomEvent('idk-data-changed', { detail: { type: 'files', key: FILES_KEY } }));
    }
    return restored;
  }

  async function purgeFromTrash(targets = []) {
    const entries = getFiles();
    const ids = new Set();
    targets.map(item => item?.id).filter(Boolean).forEach(id => {
      const entry = entries.find(item => item.id === id);
      if (entry && entry.trashed) trashSubtreeIds(entries, id, ids);
    });
    if (!ids.size) return 0;
    for (const entry of entries.filter(item => ids.has(item.id))) {
      if (entry.storage === 'indexeddb') await deleteBlob(entry.id).catch(() => {});
    }
    write(FILES_KEY, entries.filter(item => !ids.has(item.id)));
    window.dispatchEvent(new CustomEvent('idk-data-changed', { detail: { type: 'files', key: FILES_KEY } }));
    return ids.size;
  }

  async function emptyTrash() {
    return purgeFromTrash(getTrash());
  }

  function recycleBinApp() {
    const root = ui('div', { className: 'system-app idk-recycle-app' });
    const heading = ui('header', { className: 'app-heading' }, [
      ui('div', {}, [
        ui('h2', { textContent: 'Recycle Bin' }),
        ui('p', { textContent: 'Deleted files and folders land here. Restore them or empty the bin.' })
      ])
    ]);
    const emptyButton = ui('button', { className: 'btn tab', type: 'button', textContent: 'Empty Recycle Bin' });
    const list = ui('div', { className: 'idk-recycle-list', role: 'list' });
    const status = ui('span', { className: 'count', 'aria-live': 'polite' });
    const bar = ui('div', { className: 'idk-recycle-bar' }, [status, emptyButton]);

    const render = () => {
      const items = getTrash();
      list.replaceChildren();
      emptyButton.disabled = items.length === 0;
      status.textContent = items.length ? `${items.length} item${items.length === 1 ? '' : 's'} in the bin` : 'The bin is empty';
      if (!items.length) {
        list.append(ui('div', { className: 'empty-state', textContent: 'The Recycle Bin is empty. Files you delete will show up here first.' }));
        return;
      }
      items.forEach(item => {
        const restore = ui('button', { className: 'btn tab', type: 'button', textContent: 'Restore' });
        const purge = ui('button', { className: 'btn tab', type: 'button', textContent: 'Delete permanently' });
        restore.addEventListener('click', () => {
          const restored = restoreFromTrash([item]);
          window.OS?.notify('Recycle Bin', restored ? `${item.name} restored.` : 'Could not restore that item.', restored ? 'success' : 'danger');
          render();
        });
        purge.addEventListener('click', async () => {
          if (!window.confirm(`Permanently delete ${item.name}? This cannot be undone.`)) return;
          const purged = await purgeFromTrash([item]);
          if (purged) window.OS?.notify('Recycle Bin', `${item.name} permanently deleted.`);
          render();
        });
        list.append(ui('article', { className: 'idk-recycle-row', role: 'listitem' }, [
          ui('span', { className: 'idk-recycle-glyph', textContent: item.type === 'folder' ? '\ud83d\udcc1' : '\ud83d\udcc4' }),
          ui('div', { className: 'idk-recycle-copy' }, [
            ui('strong', { textContent: item.name }),
            ui('small', { textContent: `${item.type === 'folder' ? 'Folder' : 'File'} · deleted ${item.trashedAt ? formatDate(item.trashedAt) : 'earlier'}` })
          ]),
          restore,
          purge
        ]));
      });
    };

    emptyButton.addEventListener('click', async () => {
      const items = getTrash();
      if (!items.length) return;
      if (!window.confirm(`Permanently delete ${items.length} item${items.length === 1 ? '' : 's'}? This cannot be undone.`)) return;
      const purged = await emptyTrash();
      window.OS?.notify('Recycle Bin', purged ? `Emptied the Recycle Bin (${purged} item${purged === 1 ? '' : 's'}).` : 'The Recycle Bin is already empty.');
      render();
    });
    window.addEventListener('idk-data-changed', () => { if (root.isConnected) render(); });
    root.append(heading, list, bar);
    render();
    return root;
  }

  function formatDate(timestamp) {
    return new Date(timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  }

  function filesApp() {
    const root = ui('div', { className: 'system-app files-app' });
    const entries = getFiles();
    entries.forEach(folder => {
      if (folder.type !== 'folder') return;
      const seen = new Set();
      let cursor = folder.id;
      let steps = 0;
      while (cursor && steps < 512) {
        if (seen.has(cursor)) { folder.parent = ''; break; }
        seen.add(cursor);
        cursor = entries.find(item => item.id === cursor)?.parent || '';
        steps += 1;
      }
    });
    let current = '';
    const history = [''];
    let historyIndex = 0;
    let view = 'list';
    let sortKey = 'name';
    let sortDirection = 'asc';
    const selected = new Set();

    const back = ui('button', { className: 'btn tab', type: 'button', textContent: 'Back', hidden: true });
    const forward = ui('button', { className: 'btn tab', type: 'button', textContent: 'Forward', hidden: true });
    const path = ui('span', { className: 'system-path', textContent: 'C:\\IDK' });
    const search = ui('input', { className: 'field file-search', type: 'search', placeholder: 'Search files…', 'aria-label': 'Search files' });
    const newFolder = ui('button', { className: 'btn tab', type: 'button', textContent: 'New folder' });
    const newFile = ui('button', { className: 'btn tab', type: 'button', textContent: 'New text file' });
    const viewToggle = ui('button', { className: 'btn tab', type: 'button', textContent: 'Grid view', 'aria-pressed': 'false' });
    const uploadButton = ui('button', { className: 'btn tab', type: 'button', textContent: 'Import files' });
    const upload = ui('input', { type: 'file', hidden: true, multiple: true });
    const selectAll = ui('button', { className: 'btn tab', type: 'button', textContent: 'Select all' });
    const bulkMove = ui('button', { className: 'btn tab', type: 'button', textContent: 'Move selected', disabled: true });
    const bulkDelete = ui('button', { className: 'btn tab', type: 'button', textContent: 'Delete selected', disabled: true });
    const sortButton = ui('button', { className: 'btn tab', type: 'button', textContent: 'Sort: Name A–Z' });
    const selectionCount = ui('span', { className: 'count file-selection-count', textContent: '0 selected', 'aria-live': 'polite' });
    const body = ui('div', { className: 'file-list' });

    const persist = () => {
      write(FILES_KEY, entries);
      window.dispatchEvent(new CustomEvent('idk-data-changed', { detail: { type: 'files', key: FILES_KEY } }));
    };
    const idFor = name => `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;
    let previewURL = '';

    const clearPreview = () => {
      if (previewURL) URL.revokeObjectURL(previewURL);
      previewURL = '';
    };

    const updateNavigation = () => {
      back.hidden = historyIndex === 0;
      forward.hidden = historyIndex >= history.length - 1;
      back.disabled = historyIndex === 0;
      forward.disabled = historyIndex >= history.length - 1;
    };

    const navigate = next => {
      if (next === current) return;
      history.splice(historyIndex + 1);
      history.push(next);
      historyIndex = history.length - 1;
      current = next;
      renderFolder();
    };

    root.addEventListener('idk-files-navigate', event => {
      const name = String(event.detail?.name || '').trim().toLowerCase();
      if (!name || name === 'home') return navigate('');
      const folder = entries.find(item => item.type === 'folder' && item.parent === '' && item.name.toLowerCase() === name);
      if (folder) navigate(folder.id);
      else window.OS?.notify('Files', `${event.detail?.name || 'That location'} is not created yet.`);
    });

    const removeEntry = entry => {
      const moved = trashEntries([entry]);
      if (!moved) return;
      selected.delete(entry.id);
      window.OS?.notify('Files', `${entry.name} moved to the Recycle Bin.`);
      renderFolder();
    };

    const renameEntry = entry => {
      const name = window.prompt('New file name', entry.name);
      if (!name?.trim()) return;
      entry.name = name.trim();
      entry.updated = Date.now();
      persist();
      renderFolder();
    };

    const copyEntry = async entry => {
      if (entry.type === 'folder') return window.OS?.notify('Files', 'Copying folders is not available yet.');
      const source = await blobFor(entry);
      if (!source) return window.OS?.notify('Files', 'That file is no longer available.');
      const copy = { ...entry, id: `${entry.id}-copy-${Date.now()}`, name: `Copy of ${entry.name}`, parent: current, updated: Date.now() };
      if (entry.storage === 'indexeddb') await storeBlob(copy.id, source);
      entries.push(copy);
      persist();
      window.OS?.notify('Files', `${entry.name} copied.`);
      renderFolder();
    };

    const moveEntry = entry => {
      const folders = entries.filter(item => item.type === 'folder' && item.id !== entry.id);
      const destination = window.prompt(`Move to a folder name, or leave blank for C:\\IDK root.\nAvailable: ${folders.map(item => item.name).join(', ') || 'none'}`, current ? entries.find(item => item.id === current)?.name || '' : '');
      if (destination === null) return;
      const folder = folders.find(item => item.name.toLowerCase() === destination.trim().toLowerCase());
      if (destination.trim() && !folder) return window.OS?.notify('Files', 'That folder was not found.');
      if (folder && entry.type === 'folder' && isDescendant(folder.id, entry.id)) return window.OS?.notify('Files', 'A folder cannot be moved inside itself.');
      entry.parent = folder?.id || '';
      entry.updated = Date.now();
      persist();
      window.OS?.notify('Files', `${entry.name} moved.`);
      renderFolder();
    };

    const visibleEntries = () => {
      const query = search.value.trim().toLowerCase();
      return entries.filter(item => item.parent === current && !item.trashed && (!query || item.name.toLowerCase().includes(query)));
    };

    const isDescendant = (folderId, parentId) => {
      let cursor = folderId;
      const seen = new Set();
      let steps = 0;
      while (cursor && steps < 512) {
        if (seen.has(cursor)) return false;
        seen.add(cursor);
        if (cursor === parentId) return true;
        cursor = entries.find(item => item.id === cursor)?.parent || '';
        steps += 1;
      }
      return false;
    };

    let dragEntries = [];

    const nameForMove = (entry, parent) => {
      const clash = base => entries.some(item => item.id !== entry.id && item.parent === parent && item.name.toLowerCase() === base.toLowerCase());
      if (!clash(entry.name)) return entry.name;
      const dot = entry.name.lastIndexOf('.');
      const stem = dot > 0 ? entry.name.slice(0, dot) : entry.name;
      const ext = dot > 0 ? entry.name.slice(dot) : '';
      let index = 2;
      while (clash(`${stem} (${index})${ext}`)) index += 1;
      return `${stem} (${index})${ext}`;
    };

    const moveWithAnimation = async (targets, destinationId) => {
      const list = targets.filter(entry => entries.some(item => item.id === entry.id));
      if (!list.length) return;
      const destination = destinationId ? entries.find(item => item.id === destinationId) : null;
      if (destination && list.some(entry => entry.type === 'folder' && isDescendant(destination.id, entry.id))) return window.OS?.notify('Files', 'A folder cannot be moved inside itself.');
      const fromName = current ? entries.find(item => item.id === current)?.name || 'C:\\IDK' : 'C:\\IDK';
      const toName = destination?.name || 'C:\\IDK';
      const transfer = window.IDKTransfer?.begin?.({ count: list.length, name: list.length === 1 ? list[0].name : `${list.length} items`, from: fromName, to: toName });
      if (transfer) transfer.onCancel = () => { transfer.cancelled = true; };
      let moved = 0;
      for (const [index, entry] of list.entries()) {
        if (transfer?.cancelled) break;
        transfer?.step?.(index + 1, list.length, entry.name);
        await new Promise(resolve => setTimeout(resolve, 170));
        entry.name = nameForMove(entry, destinationId || '');
        entry.parent = destinationId || '';
        entry.updated = Date.now();
        if (selected.has(entry.id)) selected.delete(entry.id);
        moved += 1;
      }
      const cancelled = Boolean(transfer?.cancelled);
      transfer?.finish?.(cancelled ? 'Cancelled' : undefined);
      persist();
      renderFolder();
      if (list.length) window.OS?.notify('Files', cancelled ? `Moved ${moved} of ${list.length} item${moved === 1 ? '' : 's'} before cancelling.` : `${moved} item${moved === 1 ? '' : 's'} moved to ${toName}.`, 'success');
    };

    const syncSelectionControls = visible => {
      selected.forEach(id => { if (!entries.some(item => item.id === id)) selected.delete(id); });
      const count = selected.size;
      selectionCount.textContent = `${count} selected`;
      bulkMove.disabled = count === 0;
      bulkDelete.disabled = count === 0;
      selectAll.disabled = visible.length === 0;
      selectAll.textContent = visible.length && visible.every(item => selected.has(item.id)) ? 'Clear selection' : 'Select all';
      selectAll.setAttribute('aria-pressed', String(Boolean(visible.length && visible.every(item => selected.has(item.id)))));
    };

    const sortLabel = () => {
      const name = sortKey === 'updated' ? 'Updated' : sortKey === 'size' ? 'Size' : 'Name';
      return `Sort: ${name} ${sortDirection === 'asc' ? (sortKey === 'size' ? 'smallest first' : 'A–Z') : (sortKey === 'size' ? 'largest first' : 'Z–A')}`;
    };

    const sortVisible = items => items.sort((a, b) => {
      const folderOrder = Number(b.type === 'folder') - Number(a.type === 'folder');
      if (folderOrder) return folderOrder;
      const value = item => sortKey === 'updated' ? Number(item.updated || 0) : sortKey === 'size' ? Number(item.size ?? item.content?.length ?? 0) : item.name.toLowerCase();
      const first = value(a), second = value(b);
      if (first === second) return a.name.localeCompare(b.name);
      const result = first > second ? 1 : -1;
      return sortDirection === 'asc' ? result : -result;
    });

    const bulkRemove = () => {
      const chosen = entries.filter(item => selected.has(item.id));
      if (!chosen.length) return;
      const moved = trashEntries(chosen);
      selected.clear();
      window.OS?.notify('Files', moved ? `${moved} item${moved === 1 ? '' : 's'} moved to the Recycle Bin.` : 'Nothing needed to be moved.', moved ? 'success' : undefined);
      renderFolder();
    };

    const bulkMoveEntries = () => {
      const chosen = entries.filter(item => selected.has(item.id));
      if (!chosen.length) return;
      const folders = entries.filter(item => item.type === 'folder' && !selected.has(item.id));
      const destination = window.prompt(`Move selected items to a folder name, or leave blank for C:\\IDK root.\nAvailable: ${folders.map(item => item.name).join(', ') || 'none'}`, current ? entries.find(item => item.id === current)?.name || '' : '');
      if (destination === null) return;
      const folder = folders.find(item => item.name.toLowerCase() === destination.trim().toLowerCase());
      if (destination.trim() && !folder) return window.OS?.notify('Files', 'That folder was not found.');
      if (folder && chosen.some(entry => entry.type === 'folder' && isDescendant(folder.id, entry.id))) return window.OS?.notify('Files', 'A folder cannot be moved inside itself.');
      chosen.forEach(entry => { entry.parent = folder?.id || ''; entry.updated = Date.now(); });
      selected.clear();
      persist();
      window.OS?.notify('Files', `${chosen.length} item${chosen.length === 1 ? '' : 's'} moved.`, 'success');
      renderFolder();
    };

    const downloadBlob = (blob, name) => {
      if (!blob) return;
      const href = URL.createObjectURL(blob);
      const link = ui('a', { href, download: name });
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    };

    const openEditor = async entry => {
      clearPreview();
      path.textContent = `C:\\IDK\\${entry.name}`;
      back.hidden = forward.hidden = true;
      search.hidden = newFolder.hidden = newFile.hidden = uploadButton.hidden = selectAll.hidden = bulkMove.hidden = bulkDelete.hidden = sortButton.hidden = viewToggle.hidden = selectionCount.hidden = true;
      body.replaceChildren(ui('div', { className: 'empty-state', textContent: 'Opening file…' }));
      try {
        const blob = await blobFor(entry);
        if (!blob) throw new Error('This file is no longer available. Import it again.');
        if (/\\.url$/i.test(entry.name)) {
          const shortcutText = await blob.text();
          const target = shortcutText.match(/^URL=(https?:\/\/[^\r\n]+)/im)?.[1]?.trim();
          if (!target) throw new Error('This web shortcut does not contain a valid URL.');
          window.OS?.open?.('proxy', { title: entry.name.replace(/\\.url$/i, '') + ' — Browser', url: target });
          return;
        }
        const backToFiles = ui('button', { className: 'btn tab', type: 'button', textContent: 'Back to folder' });
        backToFiles.addEventListener('click', renderFolder);
        if (!isTextFile(entry)) {
          const download = ui('button', { className: 'btn', type: 'button', textContent: 'Download file' });
          download.addEventListener('click', () => downloadBlob(blob, entry.name));
          const rename = ui('button', { className: 'btn tab', type: 'button', textContent: 'Rename' });
          rename.addEventListener('click', () => {
            const name = window.prompt('New file name', entry.name);
            if (!name?.trim()) return;
            entry.name = name.trim();
            entry.updated = Date.now();
            persist();
            openEditor(entry);
          });
          const remove = ui('button', { className: 'btn tab', type: 'button', textContent: 'Delete' });
          remove.addEventListener('click', () => removeEntry(entry));
          previewURL = URL.createObjectURL(blob);
          const preview = entry.mime?.startsWith('image/')
            ? ui('img', { className: 'file-image-preview', src: previewURL, alt: entry.name })
            : entry.mime === 'application/pdf'
              ? ui('iframe', { className: 'file-pdf-preview', src: previewURL, title: entry.name })
              : ui('div', { className: 'file-preview-icon', textContent: '📦' });
          body.replaceChildren(ui('div', { className: 'file-preview' }, [
            preview,
            ui('h3', { textContent: entry.name }),
            ui('p', { textContent: `${entry.mime || 'Unknown type'} · ${formatBytes(entry.size ?? blob.size)} · ${formatDate(entry.updated)}` }),
             ui('div', { className: 'file-preview-actions' }, [backToFiles, download, rename, remove])
          ]));
          return;
        }

        const area = ui('textarea', { className: 'file-editor', spellcheck: false, value: await blob.text() });
        const save = ui('button', { className: 'btn', type: 'button', textContent: 'Save' });
        const download = ui('button', { className: 'btn tab', type: 'button', textContent: 'Download' });
        const rename = ui('button', { className: 'btn tab', type: 'button', textContent: 'Rename' });
        const remove = ui('button', { className: 'btn tab', type: 'button', textContent: 'Delete' });
        const status = ui('span', { className: 'count', textContent: formatDate(entry.updated) });
        save.addEventListener('click', async () => {
          const updatedBlob = new Blob([area.value], { type: entry.mime || 'text/plain' });
          if (entry.storage === 'indexeddb') await storeBlob(entry.id, updatedBlob);
          else entry.content = area.value;
          entry.size = updatedBlob.size;
          entry.updated = Date.now();
          persist();
          status.textContent = 'Saved just now';
        });
        download.addEventListener('click', () => downloadBlob(new Blob([area.value], { type: entry.mime || 'text/plain' }), entry.name));
        rename.addEventListener('click', () => {
          const name = window.prompt('New file name', entry.name);
          if (!name?.trim()) return;
          entry.name = name.trim();
          entry.updated = Date.now();
          persist();
          path.textContent = `C:\\IDK\\${entry.name}`;
          status.textContent = 'Renamed just now';
        });
        remove.addEventListener('click', () => removeEntry(entry));
        body.replaceChildren(ui('div', { className: 'file-editor-bar' }, [backToFiles, save, download, rename, remove, status]), area);
      } catch (error) {
        body.replaceChildren(ui('div', { className: 'empty-state', textContent: error.message }));
      }
    };

    const renderFolder = () => {
      clearPreview();
      path.textContent = current ? `C:\\IDK\\${entries.find(item => item.id === current)?.name || ''}` : 'C:\\IDK';
      updateNavigation();
      search.hidden = newFolder.hidden = newFile.hidden = uploadButton.hidden = selectAll.hidden = bulkMove.hidden = bulkDelete.hidden = sortButton.hidden = viewToggle.hidden = selectionCount.hidden = false;
      viewToggle.hidden = false;
      viewToggle.textContent = view === 'list' ? 'Grid view' : 'List view';
      viewToggle.setAttribute('aria-pressed', String(view === 'grid'));
      sortButton.textContent = sortLabel();
      body.dataset.view = view;
      body.replaceChildren();
      const visible = sortVisible(visibleEntries());
      syncSelectionControls(visible);
      if (current) {
        const parentName = entries.find(item => item.id === current)?.name || '';
        const upRow = ui('div', { className: 'file-entry file-entry-up', role: 'button', tabIndex: 0, textContent: `⬆ Drop here to move items up to C:\\IDK (out of ${parentName})` });
        upRow.addEventListener('dragover', event => {
          if (!dragEntries.length) return;
          event.preventDefault();
          event.stopPropagation();
          upRow.classList.add('drop-target');
        });
        upRow.addEventListener('dragleave', event => { if (!upRow.contains(event.relatedTarget)) upRow.classList.remove('drop-target'); });
        upRow.addEventListener('drop', event => {
          event.preventDefault();
          event.stopPropagation();
          upRow.classList.remove('drop-target');
          if (!dragEntries.length) return;
          const moving = [...dragEntries];
          dragEntries = [];
          moveWithAnimation(moving, '');
        });
        body.append(upRow);
      }
      if (!visible.length) {
        body.append(ui('div', { className: 'empty-state', textContent: 'This folder is empty.' }));
        return;
      }
       visible.forEach(entry => {
          const row = ui('div', { className: 'file-entry', role: 'button', tabIndex: 0 });
          const checkbox = ui('input', { className: 'file-entry-check', type: 'checkbox', checked: selected.has(entry.id), 'aria-label': `Select ${entry.name}` });
          const open = ui('button', { className: 'btn tab file-entry-open', type: 'button', textContent: 'Open' });
          const actions = ui('span', { className: 'file-entry-actions' });
          const action = (text, handler) => { const button = ui('button', { className: 'btn tab', type: 'button', textContent: text }); button.addEventListener('click', event => { event.stopPropagation(); handler(); }); return button; };
          checkbox.addEventListener('click', event => event.stopPropagation());
          checkbox.addEventListener('change', () => { if (checkbox.checked) selected.add(entry.id); else selected.delete(entry.id); row.classList.toggle('selected', checkbox.checked); syncSelectionControls(visible); });
          row.classList.toggle('selected', selected.has(entry.id));
          row.draggable = true;
          row.addEventListener('dragstart', event => {
            const group = selected.has(entry.id) && selected.size > 1 ? entries.filter(item => selected.has(item.id)) : [entry];
            dragEntries = group;
            try { event.dataTransfer.effectAllowed = 'copyMove'; } catch {}
            try { event.dataTransfer.setData('text/plain', group.map(item => item.name).join(', ')); } catch {}
            row.classList.add('dragging');
          });
          row.addEventListener('dragend', () => {
            row.classList.remove('dragging');
            dragEntries = [];
            body.querySelectorAll('.drop-target').forEach(node => node.classList.remove('drop-target'));
          });
          if (entry.type === 'folder') {
            row.addEventListener('dragover', event => {
              const external = Array.from(event.dataTransfer?.types || []).includes('Files');
              if (!dragEntries.length && !external) return;
              event.preventDefault();
              event.stopPropagation();
              try { event.dataTransfer.dropEffect = dragEntries.length ? 'move' : 'copy'; } catch {}
              row.classList.add('drop-target');
            });
            row.addEventListener('dragleave', event => { if (!row.contains(event.relatedTarget)) row.classList.remove('drop-target'); });
            row.addEventListener('drop', event => {
              event.preventDefault();
              event.stopPropagation();
              row.classList.remove('drop-target');
              const files = Array.from(event.dataTransfer?.files || []);
              if (files.length) {
                importFileEntries(files, entry.id, entries).then(() => renderFolder()).catch(error => window.alert(`Import failed: ${error.message}`));
                return;
              }
              if (!dragEntries.length) return;
              const moving = [...dragEntries];
              dragEntries = [];
              moveWithAnimation(moving.filter(item => item.id !== entry.id), entry.id);
            });
          }

          row.append(
            checkbox,
            ui('span', { className: 'file-entry-icon', textContent: entry.type === 'folder' ? '📁' : '📄' }),
           ui('span', { className: 'file-entry-name' }, [
             ui('strong', { textContent: entry.name }),
             ui('small', { textContent: entry.type === 'folder' ? 'Folder' : `${formatDate(entry.updated)} · ${entry.mime || 'Text file'} · ${formatBytes(entry.size ?? entry.content?.length)}` })
           ]),
           actions
         );
          const openEntry = () => {
             if (entry.type === 'folder') navigate(entry.id); else if (!window.IDKFileAssociations?.open?.(entry)) openEditor(entry);
          };
         open.addEventListener('click', event => { event.stopPropagation(); openEntry(); });
         row.addEventListener('dblclick', openEntry);
         row.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openEntry(); } });
         actions.append(open, action('Rename', () => renameEntry(entry)), action('Copy', () => copyEntry(entry)), action('Move', () => moveEntry(entry)), action('Delete', () => removeEntry(entry)));
         body.append(row);
      });
    };

    back.addEventListener('click', () => {
      if (historyIndex > 0) {
        historyIndex -= 1;
        current = history[historyIndex];
        renderFolder();
      }
    });
    forward.addEventListener('click', () => {
      if (historyIndex < history.length - 1) {
        historyIndex += 1;
        current = history[historyIndex];
        renderFolder();
      }
    });
    viewToggle.addEventListener('click', () => { view = view === 'list' ? 'grid' : 'list'; renderFolder(); });
    selectAll.addEventListener('click', () => {
      const visible = visibleEntries();
      const allSelected = visible.length && visible.every(item => selected.has(item.id));
      visible.forEach(item => allSelected ? selected.delete(item.id) : selected.add(item.id));
      renderFolder();
    });
    bulkMove.addEventListener('click', bulkMoveEntries);
    bulkDelete.addEventListener('click', bulkRemove);
    sortButton.addEventListener('click', () => {
      const sequence = ['name', 'updated', 'size'];
      if (sortDirection === 'asc') sortDirection = 'desc';
      else { sortDirection = 'asc'; sortKey = sequence[(sequence.indexOf(sortKey) + 1) % sequence.length]; }
      renderFolder();
    });
    search.addEventListener('input', renderFolder);
    newFolder.addEventListener('click', () => {
      const name = window.prompt('Folder name');
      if (!name?.trim()) return;
      entries.push({ id: idFor(name), name: name.trim(), type: 'folder', parent: current, updated: Date.now() });
      persist();
      renderFolder();
    });
    newFile.addEventListener('click', () => {
      const name = window.prompt('Text file name', 'New file.txt');
      if (!name?.trim()) return;
      const entry = { id: idFor(name), name: name.trim(), type: 'file', parent: current, updated: Date.now(), size: 0, mime: 'text/plain', text: true, content: '' };
      entries.push(entry);
      persist();
      openEditor(entry);
    });
    uploadButton.addEventListener('click', () => upload.click());
    upload.addEventListener('change', async () => {
      const files = Array.from(upload.files || []);
      if (!files.length) return;
      uploadButton.disabled = true;
      try {
         await importFileEntries(files, current, entries);
         renderFolder();
      } catch (error) {
        window.alert(`Import failed: ${error.message}`);
      } finally {
        uploadButton.disabled = false;
        upload.value = '';
      }
    });
    body.addEventListener('dragover', event => { event.preventDefault(); root.classList.add('drop-active'); });
    body.addEventListener('dragleave', event => { if (!body.contains(event.relatedTarget)) root.classList.remove('drop-active'); });
    body.addEventListener('drop', event => {
      event.preventDefault();
      root.classList.remove('drop-active');
      const files = Array.from(event.dataTransfer?.files || []);
      if (!files.length) return;
      const transfer = new DataTransfer();
      files.forEach(file => transfer.items.add(file));
      upload.files = transfer.files;
      upload.dispatchEvent(new Event('change', { bubbles: true }));
    });

    root.tabIndex = 0;
    root.addEventListener('keydown', event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        (event.shiftKey ? newFolder : newFile).click();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        search.focus();
      }
      if (event.key === 'Backspace' && event.target === root && historyIndex > 0) back.click();
    });
    root.append(ui('div', { className: 'system-toolbar file-toolbar' }, [back, forward, path, search, ui('span', { className: 'toolbar-spacer' }), selectionCount, selectAll, bulkMove, bulkDelete, sortButton, viewToggle, newFolder, newFile, uploadButton, upload]), body);
    renderFolder();
    return root;
  }

  function notesApp() {
    const root = ui('div', { className: 'system-app notes-app' });
    const status = ui('span', { className: 'count', textContent: 'Saved locally' });
    const saved = read(NOTES_PAIR_KEY, null);
    const notes = Array.isArray(saved) && saved.length === 2
      ? saved
      : [{ title: 'Notepad 1', text: read(NOTES_KEY, '') }, { title: 'Notepad 2', text: '' }];
    const persist = () => {
      write(NOTES_PAIR_KEY, notes);
      write(NOTES_KEY, notes[0].text);
      status.textContent = 'Saved locally';
    };
    let activeNote = 0;
    const saveToFiles = () => {
      const note = notes[activeNote];
      const files = read(FILES_KEY, []);
      const name = `${(note.title || `Notepad ${activeNote + 1}`).trim() || `Notepad ${activeNote + 1}`}.txt`;
      const existing = files.find(file => file.type === 'file' && file.parent === '' && file.name === name);
      const entry = existing || { id: `note-${Date.now()}`, name, type: 'file', parent: '', mime: 'text/plain', text: true, content: '' };
      entry.content = note.text || '';
      entry.size = new Blob([entry.content]).size;
      entry.updated = Date.now();
      if (!existing) files.push(entry);
      write(FILES_KEY, files);
      status.textContent = `Saved to Files as ${name}`;
      window.OS?.notify('Notes', `${name} saved to Files.`);
    };
    const clearAll = ui('button', { className: 'btn tab', type: 'button', textContent: 'Clear both' });
    const saveFile = ui('button', { className: 'btn tab', type: 'button', textContent: 'Save active to Files' });
    saveFile.addEventListener('click', saveToFiles);
    clearAll.addEventListener('click', () => {
      if ((!notes[0].text && !notes[1].text) || window.confirm('Clear both notepads?')) {
        notes.forEach(note => { note.text = ''; });
        root.querySelectorAll('.notes-area').forEach(area => { area.value = ''; });
        persist();
        status.textContent = 'Cleared';
      }
    });

    const grid = ui('div', { className: 'notes-grid' });
    notes.forEach((note, index) => {
      const title = ui('input', { className: 'notes-title', type: 'text', value: note.title || `Notepad ${index + 1}`, 'aria-label': `Notepad ${index + 1} title` });
      const area = ui('textarea', { className: 'notes-area', placeholder: `Write in ${note.title || `Notepad ${index + 1}`}…` });
      area.value = note.text || '';
      const clear = ui('button', { className: 'btn tab', type: 'button', textContent: 'Clear' });
      area.addEventListener('focus', () => { activeNote = index; });
      title.addEventListener('focus', () => { activeNote = index; });
      title.addEventListener('input', () => { note.title = title.value; persist(); });
      area.addEventListener('input', () => { note.text = area.value; persist(); });
      clear.addEventListener('click', () => {
        if (!area.value || window.confirm(`Clear ${title.value || `Notepad ${index + 1}`}?`)) {
          area.value = '';
          note.text = '';
          persist();
        }
      });
      grid.append(ui('section', { className: 'notepad-card' }, [
        ui('div', { className: 'notepad-toolbar' }, [title, clear]), area
      ]));
    });
    root.addEventListener('keydown', event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        persist();
        saveToFiles();
      }
    });
    root.append(ui('div', { className: 'system-toolbar' }, [ui('strong', { textContent: 'Notes · 2 notepads' }), ui('span', { className: 'toolbar-spacer' }), status, saveFile, clearAll]), grid);
    return root;
  }

  function calculatorApp() {
    const root = ui('div', { className: 'system-app calculator-app' });
    const display = ui('input', { className: 'calculator-display', type: 'text', readonly: true, value: '' });
    let expression = '';
    const render = () => { display.value = expression || '0'; };
    const calculate = () => {
      if (!expression || !/^[0-9+*/%().\s-]+$/.test(expression)) return;
      try {
        const value = Function(`"use strict"; return (${expression})`)();
        if (!Number.isFinite(value)) throw new Error('Not a number');
        expression = String(Number(value.toFixed(10)));
      } catch { expression = ''; display.value = 'Error'; return; }
      render();
    };
    const buttons = ['C', '⌫', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '(', ')', '='];
    const grid = ui('div', { className: 'calculator-grid' });
    buttons.forEach(label => {
      const button = ui('button', { className: `calc-key${label === '=' ? ' calc-equals' : ''}`, type: 'button', textContent: label });
      button.addEventListener('click', () => {
        if (label === 'C') expression = '';
        else if (label === '⌫') expression = expression.slice(0, -1);
        else if (label === '=') return calculate();
        else expression += ({ '÷': '/', '×': '*', '−': '-' }[label] || label);
        render();
      });
      grid.append(button);
    });
    root.addEventListener('keydown', event => {
      if (/^[0-9+*/%().-]$/.test(event.key)) expression += event.key;
      else if (event.key === 'Enter') calculate();
      else if (event.key === 'Backspace') expression = expression.slice(0, -1);
      else if (event.key === 'Escape') expression = '';
      else return;
      render();
    });
    root.tabIndex = 0;
    root.append(display, grid);
    render();
    setTimeout(() => root.focus(), 0);
    return root;
  }

  function aiApp() {
    const root = ui('div', { className: 'system-app ai-app' });
    const log = ui('div', { className: 'ai-log' });
     const endpoint = ui('input', { className: 'field', type: 'text', value: read(AI_ENDPOINT_KEY, '/api/ai'), placeholder: 'Server AI route or custom endpoint' });
     const model = ui('input', { className: 'field', type: 'text', value: read(AI_MODEL_KEY, 'gpt-4o-mini'), placeholder: 'Model' });
     const key = ui('input', { className: 'field', type: 'password', placeholder: 'Optional one-time API key' });
     const mode = ui('select', { className: 'field ai-mode', 'aria-label': 'AI mode' });
    [['chat', 'Chat'], ['code', 'Code'], ['image', 'Image']].forEach(([value, label]) => mode.append(ui('option', { value, textContent: label })));
    const prompt = ui('textarea', { className: 'ai-prompt', placeholder: 'Ask an everyday question...', rows: 2 });
    const send = ui('button', { className: 'btn', type: 'button', textContent: 'Ask' });
     const status = ui('span', { className: 'count', textContent: 'Ready' });
      const history = [{ role: 'system', content: `You are ${AI_COMPANION_NAME}, the IDK AI companion. Be clear, practical, concise, and honest about uncertainty.` }];
      const keyNote = ui('span', { className: 'ai-key-note', textContent: 'Checking server key…' });
      const identity = ui('div', { className: 'ai-identity' }, [
        ui('img', { className: 'ai-companion-flag', src: 'official-flag.jpg', alt: 'Official IDK flag' }),
        ui('span', { className: 'ai-identity-copy' }, [
          ui('strong', { textContent: AI_COMPANION_NAME }),
          ui('span', { textContent: 'IDK AI companion' })
        ])
      ]);

    const addMessage = (role, text, type = 'text') => {
      const row = ui('div', { className: `ai-line ${role}${type === 'image' ? ' ai-line-image' : ''}` }, [ui('span', { className: 'ai-line-label', textContent: role === 'user' ? 'You' : AI_COMPANION_NAME })]);
      if (type === 'code') {
        const code = ui('pre', {}, [ui('code', { textContent: text })]);
        const copy = ui('button', { className: 'btn tab', type: 'button', textContent: 'Copy code' });
        const download = ui('a', { className: 'btn tab', href: `data:text/plain;charset=utf-8,${encodeURIComponent(text)}`, download: 'idk-ai-code.txt', textContent: 'Download' });
        copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; } catch { window.prompt('Copy this code', text); } });
        row.append(code, ui('div', { className: 'ai-code-actions' }, [copy, download]));
      } else if (type === 'image') {
        row.append(ui('img', { src: text, alt: 'AI generated image' }), ui('a', { className: 'btn tab', href: text, download: 'idk-ai-image.png', textContent: 'Download image' }));
      } else {
        row.append(ui('p', { textContent: text }));
      }
      log.append(row);
      log.scrollTop = log.scrollHeight;
    };
     addMessage('assistant', `${AI_COMPANION_NAME} is ready. Choose Chat, Code, or Image mode. The server key is used automatically when configured.`);

     fetch('/api/ai/status', { cache: 'no-store' })
       .then(response => response.ok ? response.json() : Promise.reject(new Error('unavailable')))
      .then(data => { keyNote.textContent = data.configured ? `Server key ready · ${data.model} · ${data.provider || 'provider ready'}` : 'Set AI_API_KEY on the server, or use a one-time key.'; })
       .catch(() => { keyNote.textContent = 'Server AI route unavailable · custom endpoint still works.'; });

    const ask = async () => {
      const text = prompt.value.trim();
      if (!text || send.disabled) return;
       const url = endpoint.value.trim();
       if (!url) return;
       const selectedMode = mode.value;
       const serverRoute = url === '/api/ai' || url === `${location.origin}/api/ai`;
       if (!serverRoute && !key.value.trim()) {
         addMessage('assistant', 'Add an API key above for a custom endpoint. It is used only for this window.');
         return;
       }
      if (selectedMode !== 'image') history.push({ role: 'user', content: text });
      addMessage('user', text);
      prompt.value = '';
      send.disabled = true;
      status.textContent = selectedMode === 'image' ? 'Creating image...' : 'Thinking...';
      try {
         const messages = selectedMode === 'code'
           ? [history[0], { role: 'system', content: 'You are an expert coding assistant. Return clear, complete code with a short explanation only when useful. Never claim code was executed.' }, ...history.slice(1)]
           : history;
         const body = serverRoute
           ? selectedMode === 'image'
             ? { mode: selectedMode, model: model.value.trim() || 'gpt-image-1', prompt: text, apiKey: key.value.trim() || undefined }
             : { mode: selectedMode, model: model.value.trim() || 'gpt-4o-mini', messages, apiKey: key.value.trim() || undefined }
           : selectedMode === 'image'
             ? { model: model.value.trim() || 'gpt-image-1', prompt: text, n: 1, size: '1024x1024' }
             : { model: model.value.trim() || 'gpt-4o-mini', messages, temperature: 0.7 };
         const imageEndpoint = url.replace(/\/chat\/completions\/?$/i, '/images/generations');
         const requestURL = serverRoute ? url : selectedMode === 'image' ? imageEndpoint : url;
         const headers = { 'content-type': 'application/json' };
         if (!serverRoute) headers.authorization = `Bearer ${key.value.trim()}`;
         const response = await fetch(requestURL, {
           method: 'POST',
           headers,
           body: JSON.stringify(body)
         });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error?.message || `Request failed (${response.status})`);
        if (selectedMode === 'image') {
          const image = data.data?.[0];
          const imageURL = image?.url || (image?.b64_json ? `data:image/png;base64,${image.b64_json}` : '');
          if (!imageURL) throw new Error('The AI returned no image.');
          addMessage('assistant', imageURL, 'image');
        } else {
          const answer = data.choices?.[0]?.message?.content || data.output_text;
          if (!answer) throw new Error('The AI returned no answer.');
          history.push({ role: 'assistant', content: answer });
          addMessage('assistant', answer, selectedMode === 'code' ? 'code' : 'text');
        }
        status.textContent = 'Ready';
       } catch (error) {
         addMessage('assistant', friendlyAIError(error));
        status.textContent = 'Connection error';
      } finally {
        send.disabled = false;
        prompt.focus();
      }
    };
     endpoint.addEventListener('change', () => write(AI_ENDPOINT_KEY, endpoint.value.trim()));
    model.addEventListener('change', () => write(AI_MODEL_KEY, model.value.trim()));
    mode.addEventListener('change', () => {
      const imageMode = mode.value === 'image';
      prompt.placeholder = imageMode ? 'Describe the image to create...' : mode.value === 'code' ? 'Describe the code to create...' : 'Ask an everyday question...';
      send.textContent = imageMode ? 'Generate' : mode.value === 'code' ? 'Create code' : 'Ask';
      if (imageMode && model.value === 'gpt-4o-mini') model.value = 'gpt-image-1';
      if (!imageMode && model.value === 'gpt-image-1') model.value = 'gpt-4o-mini';
    });
    send.addEventListener('click', ask);
    prompt.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); ask(); } });

     root.append(
       identity,
        ui('div', { className: 'ai-config' }, [endpoint, model, mode, key, keyNote]),
      log,
      ui('div', { className: 'ai-composer' }, [prompt, send, status])
    );
    return root;
  }

  function terminalApp() {
    const root = ui('div', { className: 'system-app dos-app' });
    const output = ui('div', { className: 'dos-output' });
    const input = ui('input', { className: 'dos-input', type: 'text', spellcheck: false, autocomplete: 'off' });
    const prompt = ui('span', { className: 'dos-prompt', textContent: 'C:\\IDK>' });
    let current = '';
    const aliases = { file: 'files', files: 'files', note: 'notes', notes: 'notes', calc: 'calculator', calculator: 'calculator', calendar: 'calendar', todo: 'todo', 'to-do': 'todo', images: 'viewer', viewer: 'viewer', stopwatch: 'stopwatch', timer: 'stopwatch', weather: 'weather', ai: 'ai', apps: 'apps', search: 'search', paint: 'paint', speaker: 'speaker', terminal: 'terminal', games: 'games', movies: 'movies', music: 'music', soundboard: 'soundboard', settings: 'settings', roblox: 'roblox', browser: 'proxy', proxy: 'proxy' };
    const web = {
      facebook: ['Facebook', 'https://www.facebook.com/'], instagram: ['Instagram', 'https://www.instagram.com/'], tiktok: ['TikTok', 'https://www.tiktok.com/'], youtube: ['YouTube', 'https://www.youtube.com/'], spotify: ['Spotify', 'https://open.spotify.com/'], twitter: ['Twitter', 'https://twitter.com/'], reddit: ['Reddit', 'https://www.reddit.com/'], discord: ['Discord', 'https://discord.com/app'], twitch: ['Twitch', 'https://www.twitch.tv/'], 'internet archive': ['Internet Archive', 'https://archive.org/']
    };
    const print = text => { output.append(ui('div', { className: 'dos-line', textContent: text })); output.scrollTop = output.scrollHeight; };
     const open = target => {
      const name = target.trim().toLowerCase();
      if (web[name]) { OS.open('proxy', { title: `${web[name][0]} — Browser`, url: web[name][1] }); return; }
      const id = aliases[name] || (typeof APPS !== 'undefined' && Object.keys(APPS).find(key => key === name || APPS[key].title.toLowerCase() === name));
      if (id) OS.open(id); else print(`Bad command or file name: ${target}`);
    };
     const path = () => current ? `C:\\IDK\\${getFiles().filter(item => !item.trashed).find(item => item.id === current)?.name || ''}` : 'C:\\IDK';
     const run = async command => {
       const value = command.trim();
       if (!value) return;
       print(`${path()}>${value}`);
       const [raw, ...rest] = value.split(/\s+/);
       const cmd = raw.toLowerCase();
       const arg = rest.join(' ');
       if (cmd === 'help' || cmd === '?') print('HELP  DIR  CD <folder>  CAT <file>  OPEN <name>  START <name>  COLOR <name>  NOTES  FILES  CALC  CALENDAR  TODO  IMAGES  TIMER  WEATHER  AI  PAINT  SPEAKER  SEARCH  CLS  VER  DATE  TIME  ECHO <text>');
       else if (cmd === 'dir' || cmd === 'ls' || cmd === 'apps') {
         const items = getFiles().filter(item => !item.trashed && item.parent === current).map(item => item.type === 'folder' ? `<DIR> ${item.name}` : item.name);
         print(cmd === 'apps' ? 'Apps  Search  Files  Notes  Calculator  Calendar  To-do  Images  Stopwatch  Speaker  Paint  Weather  AI  Terminal  Games  Movies  Music  Soundboard  Browser  Settings' : (items.join('\\n') || 'Directory is empty.'));
       }
       else if (cmd === 'cd') {
         if (!arg || arg === '.') return;
         if (arg === '..') current = getFiles().filter(item => !item.trashed).find(item => item.id === current)?.parent || '';
         else {
           const folder = getFiles().filter(item => !item.trashed).find(item => item.type === 'folder' && item.parent === current && item.name.toLowerCase() === arg.toLowerCase());
           if (!folder) return print(`The system cannot find the path specified: ${arg}`);
           current = folder.id;
         }
         prompt.textContent = `${path()}>`;
       }
       else if (cmd === 'cat' || cmd === 'type') {
         const file = getFiles().filter(item => !item.trashed).find(item => item.type === 'file' && item.parent === current && item.name.toLowerCase() === arg.toLowerCase());
         if (!file) print(`File not found: ${arg}`);
         else if (typeof file.content === 'string') print(file.content || '(empty file)');
         else if (file.storage === 'indexeddb') {
           try { print(await blobFor(file).then(blob => blob ? blob.text() : '(file unavailable)')); }
           catch { print('(file unavailable)'); }
         } else print('(binary file)');
       }
       else if (cmd === 'color') {
         const color = arg.toLowerCase();
         const palette = { black: '#071329', blue: '#0b2a55', green: '#09291e', purple: '#25134d', amber: '#3c2705' };
         root.style.setProperty('--dos-accent', palette[color] || color || '#071329');
       }
       else if (cmd === 'open' || cmd === 'start') arg ? open(arg) : print('Usage: OPEN <app>');
      else if (aliases[cmd]) open(cmd);
      else if (cmd === 'cls' || cmd === 'clear') output.replaceChildren();
      else if (cmd === 'ver') print('IDK 10.0 terminal');
      else if (cmd === 'date') print(new Date().toLocaleDateString());
      else if (cmd === 'time') print(new Date().toLocaleTimeString());
      else if (cmd === 'echo') print(arg);
      else print(`Bad command or file name: ${raw}`);
    };
     input.addEventListener('keydown', event => { if (event.key === 'Enter') { run(input.value); input.value = ''; } });
    print('IDK 10.0 Terminal');
    print('(C) IDK Systems. Type HELP for a list of commands.');
     root.append(output, ui('div', { className: 'dos-input-row' }, [prompt, input]));
    setTimeout(() => input.focus(), 0);
    return root;
  }

  function paintApp() {
    const root = ui('div', { className: 'system-app paint-app' });
    const canvas = ui('canvas', { className: 'paint-canvas', width: 1200, height: 720, tabindex: '0' });
    const tool = ui('select', { className: 'field paint-tool', 'aria-label': 'Paint tool' });
    [['pencil', 'Pencil'], ['eraser', 'Eraser'], ['line', 'Line'], ['rectangle', 'Rectangle'], ['ellipse', 'Ellipse'], ['fill', 'Fill canvas'], ['eyedropper', 'Eyedropper']].forEach(([value, label]) => tool.append(ui('option', { value, textContent: label })));
    const color = ui('input', { className: 'paint-color', type: 'color', value: '#17224a', 'aria-label': 'Paint color' });
    const backgroundColor = ui('input', { className: 'paint-color', type: 'color', value: '#ffffff', 'aria-label': 'Canvas background color' });
    const size = ui('input', { className: 'paint-size', type: 'range', min: '1', max: '72', value: '8', 'aria-label': 'Brush size' });
    const sizeLabel = ui('span', { className: 'paint-size-label', textContent: '8 px' });
    const opacity = ui('input', { className: 'paint-size', type: 'range', min: '10', max: '100', value: '100', 'aria-label': 'Brush opacity' });
    const opacityLabel = ui('span', { className: 'paint-size-label', textContent: '100%' });
    const fillMode = ui('select', { className: 'field paint-fill-mode', 'aria-label': 'Shape style' });
    [['outline', 'Outline'], ['solid', 'Solid']].forEach(([value, label]) => fillMode.append(ui('option', { value, textContent: label })));
    const gridToggle = ui('input', { type: 'checkbox', 'aria-label': 'Show canvas grid' });
    const palette = ui('div', { className: 'paint-palette', 'aria-label': 'Quick colors' });
    ['#17224a', '#e94f64', '#ff9f43', '#f6c344', '#7ef6a8', '#55d6ff', '#ff71c8', '#ffffff', '#111827'].forEach(value => {
      const swatch = ui('button', { className: 'paint-swatch', type: 'button', title: value, 'aria-label': `Use ${value}` });
      swatch.style.backgroundColor = value;
      swatch.addEventListener('click', () => { color.value = value; tool.value = 'pencil'; });
      palette.append(swatch);
    });
    const undo = ui('button', { className: 'btn tab', type: 'button', textContent: 'Undo', disabled: true });
    const redo = ui('button', { className: 'btn tab', type: 'button', textContent: 'Redo', disabled: true });
    const clear = ui('button', { className: 'btn tab', type: 'button', textContent: 'Clear' });
    const importButton = ui('button', { className: 'btn tab', type: 'button', textContent: 'Import image' });
    const importInput = ui('input', { type: 'file', accept: 'image/*', hidden: true });
    const filename = ui('input', { className: 'field paint-filename', type: 'text', value: 'idk-painting', 'aria-label': 'PNG file name' });
    const save = ui('button', { className: 'btn', type: 'button', textContent: 'Save PNG' });
    const status = ui('span', { className: 'count', textContent: 'Ready' });
    const ctx = canvas.getContext('2d');
    const shapeTools = ['line', 'rectangle', 'ellipse'];
    const maxHistory = 30;
    let drawing = false;
    let start = null;
    let snapshot = null;
    let history = [];
    let historyIndex = -1;

    const background = () => {
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
      canvas.style.backgroundColor = backgroundColor.value;
    };
    const updateHistoryButtons = () => {
      undo.disabled = historyIndex <= 0;
      redo.disabled = historyIndex >= history.length - 1;
    };
    const commit = label => {
      history = history.slice(0, historyIndex + 1);
      history.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
      if (history.length > maxHistory) history.shift();
      historyIndex = history.length - 1;
      updateHistoryButtons();
      status.textContent = label;
    };
    const restore = index => {
      if (!history[index]) return;
      historyIndex = index;
      ctx.putImageData(history[historyIndex], 0, 0);
      updateHistoryButtons();
      status.textContent = historyIndex === 0 ? 'Blank canvas' : 'Canvas restored';
    };
    const point = event => {
      const rect = canvas.getBoundingClientRect();
      return { x: (event.clientX - rect.left) * canvas.width / rect.width, y: (event.clientY - rect.top) * canvas.height / rect.height };
    };
    const style = () => {
      ctx.lineWidth = Number(size.value);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = Number(opacity.value) / 100;
      ctx.strokeStyle = color.value;
      ctx.fillStyle = color.value;
      ctx.globalCompositeOperation = tool.value === 'eraser' ? 'destination-out' : 'source-over';
    };
    const drawShape = pointValue => {
      const width = pointValue.x - start.x;
      const height = pointValue.y - start.y;
      ctx.beginPath();
      if (tool.value === 'line') { ctx.moveTo(start.x, start.y); ctx.lineTo(pointValue.x, pointValue.y); ctx.stroke(); }
      if (tool.value === 'rectangle') fillMode.value === 'solid' ? ctx.fillRect(start.x, start.y, width, height) : ctx.strokeRect(start.x, start.y, width, height);
      if (tool.value === 'ellipse') {
        ctx.ellipse(start.x + width / 2, start.y + height / 2, Math.abs(width / 2), Math.abs(height / 2), 0, 0, Math.PI * 2);
        fillMode.value === 'solid' ? ctx.fill() : ctx.stroke();
      }
    };
    const draw = event => {
      if (!drawing || !start) return;
      const pointValue = point(event);
      style();
      if (shapeTools.includes(tool.value)) {
        ctx.putImageData(snapshot, 0, 0);
        drawShape(pointValue);
      } else {
        ctx.lineTo(pointValue.x, pointValue.y);
        ctx.stroke();
      }
    };
    const pickColor = event => {
      const pixel = ctx.getImageData(point(event).x, point(event).y, 1, 1).data;
      if (pixel[3] === 0) return;
      color.value = `#${[pixel[0], pixel[1], pixel[2]].map(value => value.toString(16).padStart(2, '0')).join('')}`;
      tool.value = 'pencil';
      status.textContent = 'Color picked';
    };
    canvas.addEventListener('pointerdown', event => {
      event.preventDefault();
      const pointValue = point(event);
      if (tool.value === 'eyedropper') { pickColor(event); return; }
      if (tool.value === 'fill') {
        ctx.save();
        ctx.globalAlpha = Number(opacity.value) / 100;
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = color.value;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
        commit('Canvas filled');
        return;
      }
      drawing = true;
      start = pointValue;
      snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
      canvas.setPointerCapture?.(event.pointerId);
      style();
      ctx.beginPath();
      ctx.moveTo(pointValue.x, pointValue.y);
      if (!shapeTools.includes(tool.value)) ctx.lineTo(pointValue.x + .01, pointValue.y + .01), ctx.stroke();
    });
    canvas.addEventListener('pointermove', draw);
    const end = event => {
      if (!drawing) return;
      draw(event);
      drawing = false;
      start = snapshot = null;
      commit('Saved in this window');
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    size.addEventListener('input', () => { sizeLabel.textContent = `${size.value} px`; });
    opacity.addEventListener('input', () => { opacityLabel.textContent = `${opacity.value}%`; });
    backgroundColor.addEventListener('change', () => {
      canvas.style.backgroundColor = backgroundColor.value;
      status.textContent = 'Background changed';
    });
    gridToggle.addEventListener('change', () => root.classList.toggle('show-grid', gridToggle.checked));
    undo.addEventListener('click', () => restore(historyIndex - 1));
    redo.addEventListener('click', () => restore(historyIndex + 1));
    clear.addEventListener('click', () => { background(); commit('Canvas cleared'); });
    importButton.addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', () => {
      const file = importInput.files?.[0];
      if (!file) return;
      const image = new Image();
      const source = URL.createObjectURL(file);
      image.onload = () => {
        background();
        const scale = Math.min(canvas.width / image.width, canvas.height / image.height, 1);
        const width = image.width * scale;
        const height = image.height * scale;
        ctx.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
        URL.revokeObjectURL(source);
        commit(`Imported ${file.name}`);
      };
      image.onerror = () => { URL.revokeObjectURL(source); status.textContent = 'Could not import that image'; };
      image.src = source;
      importInput.value = '';
    });
    save.addEventListener('click', () => {
      const safeName = filename.value.trim().replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '') || 'idk-painting';
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = canvas.width;
      exportCanvas.height = canvas.height;
      const exportContext = exportCanvas.getContext('2d');
      exportContext.fillStyle = backgroundColor.value;
      exportContext.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
      exportContext.drawImage(canvas, 0, 0);
      const link = ui('a', { href: exportCanvas.toDataURL('image/png'), download: `${safeName}.png` });
      link.click();
      status.textContent = 'PNG downloaded';
    });
    root.addEventListener('keydown', event => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === 'z') { event.preventDefault(); restore(event.shiftKey ? historyIndex + 1 : historyIndex - 1); }
      if (event.key.toLowerCase() === 'y') { event.preventDefault(); restore(historyIndex + 1); }
    });
    background();
    commit('Ready');
    root.append(
      ui('div', { className: 'paint-toolbar' }, [
        ui('div', { className: 'paint-control-row' }, [
          ui('label', { className: 'paint-control' }, [ui('span', { textContent: 'Tool' }), tool]),
          ui('label', { className: 'paint-control' }, [ui('span', { textContent: 'Color' }), color]),
          ui('label', { className: 'paint-control' }, [ui('span', { textContent: 'Background' }), backgroundColor]),
          ui('label', { className: 'paint-control' }, [ui('span', { textContent: 'Size' }), size, sizeLabel]),
          ui('label', { className: 'paint-control' }, [ui('span', { textContent: 'Opacity' }), opacity, opacityLabel]),
          ui('label', { className: 'paint-control' }, [ui('span', { textContent: 'Shapes' }), fillMode]),
          ui('label', { className: 'paint-check' }, [gridToggle, ui('span', { textContent: 'Grid' })])
        ]),
        ui('div', { className: 'paint-action-row' }, [
          palette,
          undo,
          redo,
          clear,
          importButton,
          importInput,
          filename,
          save,
          status
        ])
      ]),
      ui('div', { className: 'paint-stage' }, [canvas])
    );
    return root;
  }

  window.IDKFileAssociations = {
    open(entry) {
      if (entry?.mime !== 'application/x-idk-browser-url' || typeof entry.content !== 'string' || !entry.content.trim()) return false;
      const url = entry.content.trim();
      const popup = window.open(url, '_blank', 'noopener');
      if (!popup) window.OS?.notify?.('Files', 'Allow pop-ups to open the saved browser page.', 'warning');
      return true;
    }
  };

  window.IDKFiles = {
    importFiles: importFileEntries,
    openLocation: name => document.querySelector('.files-app')?.dispatchEvent(new CustomEvent('idk-files-navigate', { detail: { name } })),
    writeTextFile,
    writeBlobFile,
    getFiles,
    visibleFiles,
    getTrash,
    trash: trashEntries,
    restoreTrash: restoreFromTrash,
    purgeTrash: purgeFromTrash,
    emptyTrash,
    removeEntries: removeFileEntries
  };

  function webAgentApp() {
    const root = ui('div', { className: 'system-app web-agent-app' });
    const log = ui('div', { className: 'web-agent-log', role: 'log', 'aria-live': 'polite' });
    const prompt = ui('textarea', { className: 'web-agent-prompt', rows: 2, placeholder: 'Ask Echo anything, or say “open Games”, “organize desktop”, “list my files”…' });
    const send = ui('button', { className: 'btn', type: 'button', textContent: 'Ask Echo' });
    const status = ui('span', { className: 'count', textContent: 'Ready' });

    const add = (role, text) => {
      log.append(ui('article', { className: `web-agent-message ${role}` }, [
        ui('strong', { textContent: role === 'user' ? 'You' : AI_COMPANION_NAME }),
        ui('p', { textContent: text })
      ]));
      log.scrollTop = log.scrollHeight;
    };

    const organizeDesktop = () => {
      const icons = [...document.querySelectorAll('#icons .desktop-icon')];
      icons.sort((a, b) => (a.querySelector('.label')?.textContent || '').localeCompare(b.querySelector('.label')?.textContent || '', undefined, { sensitivity: 'base' }));
      const layer = document.getElementById('icons');
      icons.forEach(icon => layer?.append(icon));
      window.OS?.notify?.('IDK Echo', 'Desktop organized alphabetically.', 'success');
      return 'Done — I organized the desktop alphabetically.';
    };

    const askEchoAI = async question => {
      const fileNames = getFiles().filter(item => item.type === 'file' && item.parent === '').slice(0, 12).map(item => item.name);
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mode: 'chat',
          messages: [
            { role: 'system', content: 'You are IDK Echo, the web agent inside the IDK 10.0 desktop. Answer clearly and briefly in plain text. Desktop actions such as opening apps, organizing the desktop, and listing files are handled by the local command layer, so never claim you performed an OS action yourself.' },
            { role: 'user', content: `${question}\n\nDesktop context: ${fileNames.length ? `Files on the desktop: ${fileNames.join(', ')}.` : 'No files on the desktop yet.'}` }
          ]
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message || 'The AI service is unavailable right now.');
      return data.choices?.[0]?.message?.content || data.output_text || 'I could not get an answer from the AI service.';
    };

    const localAction = value => {
      const text = String(value || '').trim();
      const lower = text.toLowerCase();
      if (/\b(joke|funny)\b/.test(lower)) return 'Why did the computer get cold? It left its Windows open. 😄';
      if (/\b(fun fact|fact)\b/.test(lower)) return 'Fun fact: the first computer mouse was made of wood.';
      if (/\b(organize|sort)\b.*\bdesktop\b/.test(lower)) return organizeDesktop();
      if (/\b(list|show)\b.*\bfiles?\b/.test(lower)) {
        const files = getFiles().filter(item => item.type === 'file' && item.parent === '').slice(0, 20);
        return files.length ? `I found ${files.length} desktop file${files.length === 1 ? '' : 's'}: ${files.map(item => item.name).join(', ')}.` : 'There are no files on the desktop right now.';
      }
      const open = lower.match(/\b(?:open|launch|start)\s+(.+)$/);
      if (open) {
        const aliases = { browser: 'proxy', files: 'files', file: 'files', settings: 'settings', notes: 'notes', note: 'notes', games: 'games', music: 'music', movies: 'movies', calendar: 'calendar', terminal: 'terminal', paint: 'paint', ai: 'ai' };
        const target = aliases[open[1].trim()] || open[1].trim();
        if (window.OS?.open) { window.OS.open(target); return `Opened ${open[1].trim()}.`; }
      }
      if (/^(help|what can you do)\??$/.test(lower)) return 'I can open IDK apps, inspect your local IDK Files, organize the desktop, tell jokes, and share fun facts.';
      return null;
    };

    const ask = async () => {
      const text = prompt.value.trim();
      if (!text) return;
      add('user', text); prompt.value = ''; send.disabled = true; status.textContent = 'Thinking…';
      try {
        const result = localAction(text);
        if (result) { add('assistant', result); status.textContent = 'Ready'; return; }
        add('assistant', await askEchoAI(text));
        status.textContent = 'Ready';
      } catch (error) {
        add('assistant', error?.message || 'I could not complete that action.');
        status.textContent = 'Ready';
      } finally { send.disabled = false; prompt.focus(); }
    };

    send.onclick = ask;
    prompt.onkeydown = event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); ask(); } };
    add('assistant', 'Hi! I’m IDK Echo. I can help you work with your IDK desktop and Files.');
    root.append(
      ui('header', { className: 'web-agent-header' }, [
        ui('div', {}, [ui('strong', { textContent: 'IDK Web Agent' }), ui('span', { textContent: 'Contextual desktop assistant' })]),
        status
      ]),
      log,
      ui('div', { className: 'web-agent-composer' }, [prompt, send])
    );
    return root;
  }

  return { files: filesApp, notes: notesApp, calculator: calculatorApp, ai: aiApp, agent: webAgentApp, terminal: terminalApp, paint: paintApp, recycleBin: recycleBinApp, importFiles: importFileEntries, writeTextFile, writeBlobFile, readBlob: blobFor, getFiles, visibleFiles, getTrash, trash: trashEntries, restoreTrash: restoreFromTrash, purgeTrash: purgeFromTrash, emptyTrash, removeEntries: removeFileEntries, resetFileDB: () => { fileDBPromise?.then(db => db.close()).catch(() => {}); fileDBPromise = null; } };
})();
