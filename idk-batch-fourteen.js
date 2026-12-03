(() => {
  'use strict';
  if (window.IDKBatchFourteen) return;

  const read = (key, fallback) => { try { const value = localStorage.getItem(key); return value === null ? fallback : JSON.parse(value); } catch { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const notify = (title, message, kind = 'info') => window.OS?.notify?.(title, message, kind);
  const button = (label, action, className = 'btn') => { const node = document.createElement('button'); node.type = 'button'; node.className = className; node.textContent = label; node.onclick = action; return node; };
  const diagnostic = (type, detail = {}) => window.IDKCallRuntime?.record?.(type, detail);
  const catalog = () => window.IDKDesktopWidgets?.catalog?.() || [
    { id: 'weather', label: 'Weather', icon: '☁' }, { id: 'news', label: 'News', icon: '▤' },
    { id: 'calendar', label: 'Calendar events', icon: '□' }, { id: 'stocks', label: 'Stock prices', icon: '↗' },
    { id: 'sports', label: 'Sports scores', icon: '★' }
  ];
  const closeWindow = root => root.closest('.window')?.querySelector('.close')?.click();

  function widgetLibraryApp() {
    const root = document.createElement('div'); root.className = 'app idk-widget-library';
    root.innerHTML = '<header class="idk-control-head"><div><span class="idk-flow-kicker">IDK DESKTOP</span><h2>Widget Library</h2><p>Choose live information to pin to your desktop. You can drag, resize, refresh, or remove widgets at any time.</p></div><span class="idk-control-badge">LOCAL LAYOUT</span></header><div class="idk-library-grid" data-list></div><div class="idk-flow-actions"><button class="btn" data-open>Open desktop widgets</button><button class="btn tab" data-refresh>Refresh widgets</button></div>';
    const list = root.querySelector('[data-list]');
    const render = () => {
      const active = read('idkDesktopWidgets', []);
      const favoriteWidgets = read('idkFavoriteWidgets', []); list.replaceChildren(...catalog().sort((a, b) => Number(favoriteWidgets.includes(b.id)) - Number(favoriteWidgets.includes(a.id))).map(item => {
        const card = document.createElement('article'); card.className = 'idk-library-card';
        const isActive = active.some(value => value?.type === item.id);
        card.innerHTML = `<span class="idk-library-icon">${esc(item.icon)}</span><div><strong>${esc(item.label)}</strong><small>${isActive ? 'Already on your desktop' : 'Live data · drag or click to place'}</small></div>`;
        card.append(button(isActive ? 'On desktop' : 'Add widget', () => { if (!isActive) { window.IDKDesktopWidgets?.add?.(item.id, 34 + active.length * 18, 92 + active.length * 18); render(); } }, `btn ${isActive ? 'tab' : ''}`));
        return card;
      }));
    };
    root.querySelector('[data-open]').onclick = () => window.IDKDesktopWidgets?.open?.();
    root.querySelector('[data-refresh]').onclick = () => window.IDKDesktopWidgets?.refresh?.();
    render(); return root;
  }

  function personalizationApp() {
    const saved = { region: '', state: '', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', interests: '', theme: 'midnight', motion: 'on', aiMode: 'cloud', contrast: false, favorites: [], ...read('idkPersonalization', {}) };
    const root = document.createElement('div'); root.className = 'app idk-personalization';
    root.innerHTML = '<header class="idk-control-head"><div><span class="idk-flow-kicker">OPTIONAL SETUP</span><h2>Make IDK yours</h2><p>These choices stay on this device and can be changed later. Skip anything you do not want to answer.</p></div><span class="idk-control-badge">YOU CHOOSE</span></header><div class="idk-personal-grid"><label>Country or region<input class="field" data-region maxlength="64" placeholder="Optional"></label><label>State or province<input class="field" data-state maxlength="64" placeholder="Optional"></label><label>Time zone<select class="field" data-timezone></select></label><label>Interests<input class="field" data-interests maxlength="180" placeholder="news, sports, markets"></label><label>Theme<select class="field" data-theme><option value="midnight">Midnight</option><option value="neon">Neon</option><option value="sunset">Sunset</option><option value="mono">Monochrome</option><option value="ocean">Ocean</option><option value="forest">Forest</option><option value="candy">Candy</option></select></label><label>AI mode<select class="field" data-ai><option value="cloud">Cloud AI</option><option value="local">Local AI</option><option value="offline">Offline AI</option></select></label><label>Motion<select class="field" data-motion><option value="on">Motion on</option><option value="off">Reduce motion</option></select></label><label class="idk-check-row"><input type="checkbox" data-contrast> High contrast</label></div><section class="idk-control-card"><strong>Favorite widgets</strong><p>Favorites appear first in the Widget Library. You can still add any widget later.</p><div class="idk-favorite-grid" data-favorites></div></section><p class="idk-control-status" data-status></p><div class="idk-flow-actions"><button class="btn" data-save>Save choices</button><button class="btn tab" data-skip>Skip for now</button></div>';
    const timezone = root.querySelector('[data-timezone]');
    ['UTC', Intl.DateTimeFormat().resolvedOptions().timeZone, 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Asia/Tokyo', 'Australia/Sydney'].filter((value, index, values) => value && values.indexOf(value) === index).forEach(value => timezone.append(new Option(value, value)));
    root.querySelector('[data-region]').value = saved.region; root.querySelector('[data-state]').value = saved.state; timezone.value = saved.timezone; root.querySelector('[data-interests]').value = Array.isArray(saved.interests) ? saved.interests.join(', ') : saved.interests; root.querySelector('[data-theme]').value = saved.theme; root.querySelector('[data-ai]').value = saved.aiMode; root.querySelector('[data-motion]').value = saved.motion; root.querySelector('[data-contrast]').checked = Boolean(saved.contrast);
    const favorites = root.querySelector('[data-favorites]');
    catalog().forEach(item => { const label = document.createElement('label'); label.innerHTML = `<input type="checkbox" value="${esc(item.id)}" ${saved.favorites.includes(item.id) ? 'checked' : ''}><span>${esc(item.icon)} ${esc(item.label)}</span>`; favorites.append(label); });
    root.querySelector('[data-save]').onclick = () => {
      const next = { region: root.querySelector('[data-region]').value.trim(), state: root.querySelector('[data-state]').value.trim(), timezone: timezone.value, interests: root.querySelector('[data-interests]').value.split(',').map(value => value.trim()).filter(Boolean).slice(0, 12), theme: root.querySelector('[data-theme]').value, aiMode: root.querySelector('[data-ai]').value, motion: root.querySelector('[data-motion]').value, contrast: root.querySelector('[data-contrast]').checked, favorites: [...favorites.querySelectorAll('input:checked')].map(input => input.value) };
      write('idkPersonalization', next); write('idkLocation', { region: next.region, state: next.state }); write('timezone', next.timezone); write('theme', next.theme); write('motion', next.motion); write('idkHighContrast', next.contrast); write('idkFavoriteWidgets', next.favorites); window.IDKAIControls?.setMode?.(next.aiMode); document.getElementById('desktop')?.setAttribute('data-theme', next.theme); document.getElementById('desktop')?.setAttribute('data-motion', next.motion); document.body.classList.toggle('idk-high-contrast', next.contrast); root.querySelector('[data-status]').textContent = 'Your choices are saved on this device.'; notify('Personalization', 'Your IDK preferences were saved.', 'success'); window.dispatchEvent(new CustomEvent('idk-personalization-changed', { detail: next }));
    };
    root.querySelector('[data-skip]').onclick = () => closeWindow(root);
    return root;
  }

  function callsApp(options = {}) {
    const initialTarget = options.target || null, initialInvite = options.invite || window.IDKPendingCallInvite || null;
    window.IDKPendingCallInvite = null;
    const root = document.createElement('div'); root.id = 'idk-calls-app'; root.className = 'app idk-calls-app';
    root.innerHTML = '<header class="idk-control-head"><div><span class="idk-flow-kicker">IDK CALLS</span><h2>Call a friend</h2><p>Choose an accepted friend to start a private voice call. Video is optional and stays off until you enable it.</p></div><div class="idk-call-preferences"><label><input type="checkbox" data-video-preference> Start with video</label><span class="idk-control-badge">VOICE FIRST</span></div></header><div class="idk-call-intro"><strong>Private by default</strong><span>Calls use peer-to-peer media, are not recorded, and only use your microphone or camera after you choose to call.</span></div><div class="idk-call-status" data-status>Checking your friends…</div><section class="idk-call-current" data-current hidden><div class="idk-call-peer"><span class="idk-call-avatar" data-avatar>?</span><div><strong data-peer>Not connected</strong><small data-call-state>Preparing call</small></div></div><audio data-audio autoplay playsinline></audio><video data-video autoplay playsinline hidden></video><div class="idk-call-actions"><button class="btn" data-enable-audio hidden>Enable audio</button><button class="btn" data-mute>Mute mic</button><button class="btn" data-video-toggle>Turn video on</button><button class="btn danger" data-end>End call</button></div></section><section class="idk-call-incoming" data-incoming hidden><strong data-incoming-title>Incoming call</strong><p data-incoming-copy></p><div class="idk-call-actions"><button class="btn" data-accept>Accept call</button><button class="btn tab" data-reject>Decline</button></div></section><section class="idk-call-section"><div class="idk-call-section-head"><div><strong>Choose a friend</strong><small>Calls are only available to accepted friends.</small></div><button class="btn tab" data-reload>Refresh</button></div><label class="idk-call-search"><span>Find a friend</span><input class="field" data-friend-search type="search" placeholder="Search accepted friends" aria-label="Search accepted friends"></label><div class="idk-call-friends" data-friends></div></section><section class="idk-call-section"><div class="idk-call-section-head"><strong>Recent calls</strong><small>History syncs with your IDK account when signed in.</small></div><div class="idk-call-history" data-history></div></section>';
    const status = root.querySelector('[data-status]'), friendsList = root.querySelector('[data-friends]'), friendSearch = root.querySelector('[data-friend-search]'), current = root.querySelector('[data-current]'), incoming = root.querySelector('[data-incoming]'), audio = root.querySelector('[data-audio]'), video = root.querySelector('[data-video]'), history = root.querySelector('[data-history]'), videoPreference = root.querySelector('[data-video-preference]'), enableAudio = root.querySelector('[data-enable-audio]');
    let friends = [], socket = null, socketReady = null, pc = null, stream = null, call = null, connected = false, videoEnabled = false, reconnectTimer = 0, reconnectAttempts = 0, iceRestarts = 0, iceRestartTimer = 0;
    const pendingCandidates = [];
    const playRemoteAudio = async () => {
      if (!audio?.srcObject) return false;
      audio.autoplay = true;
      audio.playsInline = true;
      audio.muted = false;
      audio.volume = 1;
      try {
        await audio.play();
        if (enableAudio) enableAudio.hidden = true;
        return true;
      } catch (error) {
        if (enableAudio) enableAudio.hidden = false;
        diagnostic('remote-audio-blocked', { message: error?.message || 'Playback was blocked.' });
        return false;
      }
    };
    const attachRemoteMedia = event => {
      const remote = event.streams?.[0] || new MediaStream([event.track]);
      audio.srcObject = remote;
      video.srcObject = remote;
      video.hidden = !remote.getVideoTracks?.().length;
      playRemoteAudio();
      diagnostic('remote-track', { video: Boolean(remote.getVideoTracks?.().length), audio: Boolean(remote.getAudioTracks?.().length) });
    };
    const flushCandidates = () => {
      if (!pc?.remoteDescription || !pendingCandidates.length) return;
      const candidates = pendingCandidates.splice(0);
      candidates.forEach(candidate => pc.addIceCandidate(candidate).catch(error => diagnostic('ice-candidate-failed', { message: error?.message || 'Candidate rejected.' })));
    };
    const queueCandidate = candidate => {
      if (!candidate) return;
      if (!pc) return pendingCandidates.push(candidate);
      if (!pc.remoteDescription) return pendingCandidates.push(candidate);
      pc.addIceCandidate(candidate).catch(error => diagnostic('ice-candidate-failed', { message: error?.message || 'Candidate rejected.' }));
    };
    const setStatus = value => { status.textContent = value; };
    const record = entry => { const items = read('idkCallHistory', []); write('idkCallHistory', [{ ...entry, at: Date.now() }, ...items].slice(0, 20)); renderHistory(); window.IDKAccount?.sync?.(); };
    const renderHistory = () => { const items = read('idkCallHistory', []); history.replaceChildren(...(items.length ? items.slice(0, 8).map(item => { const row = document.createElement('div'); row.className = 'idk-call-history-row'; row.innerHTML = `<span>${item.missed ? 'Missed' : item.direction === 'outgoing' ? 'Outgoing' : 'Incoming'}</span><strong>${esc(item.name || 'IDK friend')}</strong><time>${new Date(item.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time>`; return row; }) : [Object.assign(document.createElement('p'), { className: 'idk-control-status', textContent: 'No calls yet.' })])); };
    const renderCall = () => { current.hidden = !call || call.incoming; incoming.hidden = !call?.incoming; if (call) { root.querySelector('[data-peer]').textContent = call.target.name; root.querySelector('[data-avatar]').textContent = call.target.name.slice(0, 1).toUpperCase(); root.querySelector('[data-call-state]').textContent = connected ? 'Connected · private voice call' : call.incoming ? 'Waiting for your answer' : 'Ringing…'; if (call.incoming) root.querySelector('[data-incoming-copy]').textContent = `${call.target.name} is calling you.`; } };
    const clean = () => { clearTimeout(iceRestartTimer); pc?.close(); pc = null; pendingCandidates.length = 0; stream?.getTracks().forEach(track => track.stop()); stream = null; audio.srcObject = null; video.srcObject = null; video.hidden = true; connected = false; iceRestarts = 0; call = null; renderCall(); };
    const sendCall = (action, payload = {}) => { if (!socket || socket.readyState !== WebSocket.OPEN || !call) return; socket.send(JSON.stringify({ type: 'call', action, callId: call.id, targetUserId: call.target.id, payload })); };
    const ensureSocket = () => {
      if (socket?.readyState === WebSocket.OPEN) return Promise.resolve();
      if (socketReady) return socketReady;
      socketReady = new Promise((resolve, reject) => {
        const protocol = location.protocol === 'https:' ? 'wss' : 'ws'; socket = new WebSocket(`${protocol}://${location.host}/chat`);
        socket.onopen = () => { diagnostic('socket-open'); reconnectAttempts = 0; socket.send(JSON.stringify({ type: 'join', name: window.IDKAccount?.user?.username || read('idkMessengerProfile', {}).name || 'IDK user', room: read('idkMessengerProfile', {}).room || 'general' })); resolve(); };
        socket.onerror = () => { diagnostic('socket-error'); reject(new Error('The call service is unavailable.')); };
        socket.onclose = event => { diagnostic('socket-close', { code: event.code, reason: event.reason || '' }); socketReady = null; if (!call) return; setStatus('Call service disconnected. Reconnecting…'); if (reconnectAttempts < 3) { reconnectAttempts += 1; reconnectTimer = setTimeout(() => ensureSocket().then(() => { if (call && !connected && call.offer) sendCall('invite', { sdp: call.offer }); }).catch(() => {}), reconnectAttempts * 1200); } };
        socket.onmessage = event => { let data; try { data = JSON.parse(event.data); } catch { return; } handleSignal(data); };
      });
      return socketReady;
    };
    const ensureMedia = async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser does not provide microphone access. Calls require HTTPS and a browser with microphone support.');
      // Let the browser be the source of truth for microphone/camera permission. A stale
      // IDK permission toggle must not silently prevent a real WebRTC media request.
      if (stream) {
        const audioTracks = stream.getAudioTracks();
        if (!audioTracks.length || audioTracks.every(track => track.readyState === 'ended')) {
          stream.getTracks().forEach(track => track.stop());
          stream = null;
        } else {
          audioTracks.forEach(track => { track.enabled = true; });
        }
      }
      if (!stream) {
        stream = await navigator.mediaDevices.getUserMedia({
          // Request the microphone without browser-specific constraint requirements.
          // Enhancement constraints are applied afterward when the browser supports them.
          audio: true,
          video: videoEnabled
        });
        const acquiredAudio = stream.getAudioTracks()[0];
        try {
          await acquiredAudio.applyConstraints({ echoCancellation: true, noiseSuppression: true, autoGainControl: true });
        } catch {
          // Keep the microphone active even when a browser does not support one of these constraints.
        }
      }
      const audioTracks = stream.getAudioTracks();
      if (!audioTracks.length) throw new Error('No microphone track was provided. Allow microphone access and try again.');
      audioTracks.forEach(track => { track.enabled = true; });
      if (audioTracks[0].readyState !== 'live') { stream.getTracks().forEach(track => track.stop()); stream = null; return ensureMedia(); }
      diagnostic('local-audio-ready', { tracks: audioTracks.length, enabled: audioTracks.every(track => track.enabled) });
      return stream;
    };
    const createPeer = () => { pc = new RTCPeerConnection({ iceServers: window.IDKCallRuntime?.iceServers || [{ urls: ['stun:stun.l.google.com:19302'] }] }); diagnostic('peer-created', { iceServers: pc.getConfiguration().iceServers?.length || 0 }); stream?.getTracks().forEach(track => pc.addTrack(track, stream));
      const audioSender = pc.getSenders().find(sender => sender.track?.kind === 'audio');
      const microphoneTrack = stream?.getAudioTracks?.()[0];
      if (audioSender && microphoneTrack) {
        microphoneTrack.enabled = true;
        audioSender.replaceTrack(microphoneTrack).catch(() => {});
      }
      diagnostic('local-senders', { audio: pc.getSenders().filter(sender => sender.track?.kind === 'audio').length, video: pc.getSenders().filter(sender => sender.track?.kind === 'video').length }); pc.onicecandidate = event => { if (event.candidate) sendCall('signal', { candidate: event.candidate }); }; pc.ontrack = attachRemoteMedia; pc.oniceconnectionstatechange = () => { if (!pc) return; diagnostic('ice-state', { state: pc.iceConnectionState }); if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') setStatus('Network interrupted. Trying to reconnect…'); }; pc.onconnectionstatechange = async () => { if (!pc) return; connected = pc.connectionState === 'connected'; diagnostic('connection-state', { state: pc.connectionState }); if (connected) { try { const live = stream?.getAudioTracks?.().find(track => track.readyState === 'live'); if (live) { live.enabled = true; const sender = pc.getSenders().find(item => item.track?.kind === 'audio' || item.track === null); if (sender) await sender.replaceTrack(live); } } catch {} setStatus('Connected · voice is live'); await playRemoteAudio(); } if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') { setStatus('Network interrupted. Trying to reconnect…'); clearTimeout(iceRestartTimer); iceRestartTimer = setTimeout(async () => { if (!pc || !call || iceRestarts >= 2) return; try { iceRestarts += 1; pc.restartIce?.(); const offer = await pc.createOffer({ iceRestart: true }); await pc.setLocalDescription(offer); sendCall('signal', { sdp: pc.localDescription }); diagnostic('ice-restart', { attempt: iceRestarts }); } catch (error) { diagnostic('ice-restart-failed', { message: error?.message || 'unknown' }); } }, 1200); } renderCall(); }; };
    const start = async target => {
      const friend = friends.find(item => item.id === target?.id) || target; if (!friend?.id) return setStatus('Choose an accepted friend first.');
      if (!friends.some(item => item.id === friend.id)) return setStatus('Calls are limited to accepted friends shown here.');
      try {
        videoEnabled = videoPreference.checked;
        await window.IDKCallRuntime?.loadCallConfig?.();
        await ensureSocket();
        await ensureMedia();
        call = { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, target: { id: friend.id, name: friend.username || friend.name || 'Friend' }, incoming: false, direction: 'outgoing', startedAt: Date.now(), signalReady: false, localCandidates: [] };
        diagnostic('call-start', { direction: 'outgoing', video: videoEnabled });
        createPeer();
        pc.addEventListener('signalingstatechange', flushCandidates);
        pc.onicecandidate = event => { if (event.candidate) { if (call.signalReady) sendCall('signal', { candidate: event.candidate }); else call.localCandidates.push(event.candidate); } };
        renderCall();
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        call.offer = pc.localDescription;
        sendCall('invite', { sdp: pc.localDescription });
        call.signalReady = true;
        call.localCandidates.splice(0).forEach(candidate => sendCall('signal', { candidate }));
        setStatus(`Calling ${call.target.name}…`);
      } catch (error) { diagnostic('call-start-failed', { message: error?.message || 'unknown' }); clean(); setStatus(error.message || 'Could not start the call.'); }
    };
     const accept = async () => { if (!call?.incoming) return; try { videoEnabled = videoPreference.checked; await window.IDKCallRuntime?.loadCallConfig?.(); await ensureSocket(); await ensureMedia(); call.signalReady = false; call.localCandidates = []; createPeer(); pc.addEventListener('track', attachRemoteMedia); pc.addEventListener('signalingstatechange', flushCandidates); pc.onicecandidate = event => { if (event.candidate) { if (call.signalReady) sendCall('signal', { candidate: event.candidate }); else call.localCandidates.push(event.candidate); } }; await pc.setRemoteDescription(call.offer); flushCandidates(); call.incoming = false; call.direction = 'incoming'; call.startedAt = Date.now(); diagnostic('call-accept', { video: videoEnabled }); renderCall(); const answer = await pc.createAnswer(); await pc.setLocalDescription(answer); sendCall('accept', { sdp: pc.localDescription }); call.signalReady = true; call.localCandidates.splice(0).forEach(candidate => sendCall('signal', { candidate })); setStatus(`Connecting to ${call.target.name}…`); } catch (error) { diagnostic('call-accept-failed', { message: error?.message || 'unknown' }); setStatus(error.message || 'Could not accept the call.'); clean(); } };
    const end = (remote = false) => { if (!call) return; if (!remote) sendCall('end'); diagnostic('call-end', { remote, connected }); record({ name: call.target.name, missed: !connected, direction: call.direction || (call.incoming ? 'incoming' : 'outgoing'), duration: connected && call.startedAt ? Math.max(0, Date.now() - call.startedAt) : 0 }); clean(); setStatus(remote ? 'Call ended.' : 'Call ended.'); };
    function handleSignal(data) {
      if (data.type === 'call' && data.action === 'invite') { if (!friends.some(item => item.id === data.fromUserId)) return; call = { id: data.callId, target: { id: data.fromUserId, name: data.fromName || 'Friend' }, incoming: true, direction: 'incoming', offer: data.payload?.sdp }; renderCall(); notify('Incoming IDK call', `${data.fromName || 'A friend'} is calling you.`, 'success'); return; }
      if (data.type !== 'call' || !call || data.callId !== call.id) return;
       if (data.action === 'accept' && pc && data.payload?.sdp) pc.setRemoteDescription(data.payload.sdp).then(() => { flushCandidates(); diagnostic('remote-answer'); }).catch(() => setStatus('The call answer was not valid.'));
       else if (data.action === 'signal' && data.payload?.candidate) queueCandidate(data.payload.candidate);
       else if (data.action === 'signal' && data.payload?.sdp && pc) pc.setRemoteDescription(data.payload.sdp).then(async () => { flushCandidates(); diagnostic('remote-renegotiation', { type: data.payload.sdp.type }); if (data.payload.sdp.type === 'offer') { const answer = await pc.createAnswer(); await pc.setLocalDescription(answer); sendCall('signal', { sdp: pc.localDescription }); } }).catch(() => setStatus('The reconnect handshake was not valid.'));
      else if (data.action === 'reject') { record({ name: call.target.name, missed: true, direction: 'outgoing' }); clean(); setStatus(`${call.target.name} declined the call.`); }
      else if (data.action === 'end') end(true);
      else if (data.action === 'expired') { diagnostic('call-expired'); record({ name: call.target.name, missed: !connected, direction: call.direction || 'incoming' }); clean(); setStatus('The call expired. Start a new call when ready.'); }
      else if (data.action === 'error') { clean(); setStatus(data.text || 'The call could not start.'); }
    }
    const renderFriends = () => { const query = friendSearch.value.trim().toLowerCase(); const visible = friends.filter(friend => !query || String(friend.username || friend.name || '').toLowerCase().includes(query)); friendsList.replaceChildren(...(visible.length ? visible.map(friend => { const row = document.createElement('div'); row.className = 'idk-call-friend'; row.dataset.friendId = friend.id; row.innerHTML = `<span class="idk-call-avatar">${esc((friend.username || '?').slice(0, 1).toUpperCase())}</span><div class="idk-call-friend-copy"><strong>${esc(friend.username || friend.name || 'Friend')}</strong><small>Available for an IDK call</small></div>`; row.append(button('Start call', () => start(friend), 'btn')); return row; }) : [Object.assign(document.createElement('p'), { className: 'idk-control-status', textContent: query ? 'No accepted friend matches that search.' : 'No accepted friends yet. Add friends first.' })])); };
    const load = async () => { try { const data = await fetch('/api/friends', { credentials: 'same-origin' }).then(response => response.json()); if (!data.ok) throw new Error(data.error || 'IDK Calls are unavailable right now.'); friends = data.friends || []; renderFriends(); setStatus(friends.length ? `${friends.length} accepted friend${friends.length === 1 ? '' : 's'} available.` : 'No accepted friends yet.'); if (initialInvite) handleSignal(initialInvite); if (initialTarget) start(initialTarget); } catch (error) { friends = []; renderFriends(); friendsList.replaceChildren(Object.assign(document.createElement('p'), { className: 'idk-control-status', textContent: error.message })); setStatus(error.message); } };
    if (enableAudio) enableAudio.onclick = async () => { const ok = await playRemoteAudio(); if (ok) setStatus('Audio enabled · you can hear your friend now.'); };
    root.querySelector('[data-accept]').onclick = accept; root.querySelector('[data-reject]').onclick = () => { if (call) { sendCall('reject'); record({ name: call.target.name, missed: true, direction: 'incoming' }); } clean(); setStatus('Call declined.'); }; root.querySelector('[data-end]').onclick = () => end(); root.querySelector('[data-mute]').onclick = event => { const muted = stream?.getAudioTracks().some(track => !track.enabled); stream?.getAudioTracks().forEach(track => { track.enabled = muted; }); event.currentTarget.textContent = muted ? 'Mute mic' : 'Unmute mic'; }; root.querySelector('[data-video-toggle]').onclick = event => { const tracks = stream?.getVideoTracks() || []; if (!tracks.length) return setStatus('Start the next call with video enabled.'); const enabled = tracks.some(track => track.enabled); tracks.forEach(track => { track.enabled = !enabled; }); event.currentTarget.textContent = enabled ? 'Turn video on' : 'Turn video off'; }; videoPreference.onchange = () => { videoEnabled = videoPreference.checked; }; friendSearch.oninput = renderFriends; root.querySelector('[data-reload]').onclick = load;
    renderHistory(); load();
    root.cleanup = () => { clearTimeout(reconnectTimer); if (call) sendCall('end'); clean(); socket?.close(); socket = null; socketReady = null; };
    return root;
  }

  let pendingTarget = null;
  function openCalls(options = {}) { const pending = read('idkPendingCall', null); if (pending) { window.IDKPendingCallInvite = pending; localStorage.removeItem('idkPendingCall'); } pendingTarget = options.target || pendingTarget; window.OS?.open?.('calls', { ...(pendingTarget ? { target: pendingTarget } : {}), ...(options.invite ? { invite: options.invite } : {}) }); }
  function installMessengerCalls() {
    const sync = (root, target) => { const heading = root.querySelector('[data-pane="dm"] .idk-live-heading'); if (!heading || heading.querySelector('[data-idk-call]')) return; const callButton = button('Call', () => openCalls({ target: callButton._target }), 'idk-chat-call'); callButton.dataset.idkCall = 'true'; heading.append(callButton); callButton._target = target; callButton.hidden = !target?.userId; };
    window.addEventListener('idk-messenger-target', event => document.querySelectorAll('.idk-live-messenger').forEach(root => { const callButton = root.querySelector('[data-idk-call]'); if (callButton) { callButton._target = event.detail; callButton.hidden = !event.detail?.userId; } else sync(root, event.detail); }));
    const observer = new MutationObserver(() => document.querySelectorAll('.idk-live-messenger').forEach(root => sync(root, null))); observer.observe(document.body, { childList: true, subtree: true });
  }
  function install() {
    if (typeof APPS !== 'undefined') {
      APPS.widgetLibrary ||= { title: 'Widget Library', glyph: '▦', desktop: false, dock: false, width: 760, height: 610, render: widgetLibraryApp };
      APPS.personalization ||= { title: 'Personalization', glyph: '✦', desktop: false, dock: false, width: 760, height: 650, render: personalizationApp };
      APPS.calls ||= { title: 'IDK Calls', glyph: '☎', desktop: true, dock: false, width: 620, height: 680, render: callsApp };
    }
    document.getElementById('idk-batch-fourteen-launcher')?.remove();
    const launcher = button('☎', () => openCalls(), 'idk-batch-fourteen-launcher'); launcher.id = 'idk-batch-fourteen-launcher'; launcher.title = 'IDK Calls'; launcher.setAttribute('aria-label', 'IDK Calls'); document.body.append(launcher);
    installMessengerCalls();
  }
  window.IDKPersonalization = { open: () => window.OS?.open?.('personalization') };
  window.IdkCalls = { open: openCalls, start: target => openCalls({ target }) };
  window.IDKBatchFourteen = { widgetLibraryApp, personalizationApp, callsApp };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true }); else install();
})();
