(function () {
  'use strict';
  const diagnostics = window.PocketPTArenaDiagnostics;
  const status = document.getElementById('status');
  const message = document.getElementById('message');
  const game = document.getElementById('game');
  const exitArena = document.getElementById('exitArena');
  const arenaSearchParams = new URLSearchParams(location.search);
  const underwaterPreview = arenaSearchParams.get('preview') === 'underwater';
  const requestedUnderwaterVowel = (arenaSearchParams.get('vowel') || 'A').trim().toUpperCase();
  const underwaterVowel = ['A', 'E', 'I', 'O', 'U'].includes(requestedUnderwaterVowel) ? requestedUnderwaterVowel : 'A';
  const previewGameEntryPath = `/game/underwater-learning-preview/index.html?vowel=${encodeURIComponent(underwaterVowel)}`;
  if (!diagnostics) {
    message.textContent = 'Arena diagnostics could not load. Reload this page.';
    return;
  }
  let view;
  const model = diagnostics.create({onChange: () => view?.render()});
  view = diagnostics.mount({model, board: document.getElementById('bridgeDebugBoard'),
    toggle: document.getElementById('bridgeDebugToggle'), document, navigator, reload: () => location.reload()});
  const communityLounge = new URLSearchParams(location.search).get('mode') === 'community';
  const rugbyDen = arenaSearchParams.get('mode') === 'rugby_den';
  const expectedRoom = communityLounge ? 'community' : rugbyDen ? 'rugby_den' : 'lions_den';
  let returnTo = rugbyDen ? '/rugby.html' : communityLounge ? '/community-entrance.html' : '/push-up-challenge.html';
  let leaving = false;
  let disposed = false;
  let frameStarted = false;
  let frameLoaded = false;
  let readyReceived = false;
  let readyDocument = null;
  let expiresAt = 0;
  let requestId = null;
  let lastRequestedId = null;
  const timers = new Map();
  const requests = new Set();
  const mark = (id, state, code) => model.mark(id, state, code);
  const phone = window.PocketPTArenaPhoneUI?.mount({game, mark, evidence: value => model.setEvidence?.(value), send: data => {
    const stopping = data.action === 'STOP' || (data.action === 'SET_CONTEXT' && data.context === 'LOCKED');
    if (frameStarted && readyReceived && !disposed && !leaving && (Date.now() < expiresAt || stopping)) game.contentWindow.postMessage(data, location.origin);
  }});

  function cancelTimer(name) { clearTimeout(timers.get(name)); timers.delete(name); }
  function schedule(name, delay, callback) {
    cancelTimer(name);
    timers.set(name, setTimeout(() => { timers.delete(name); if (!disposed && !leaving) callback(); }, delay));
  }
  function showError(stage, code) {
    if (disposed || leaving) return;
    phone?.close();
    mark(stage, 'FAIL', code);
    status.style.display = 'grid';
    game.style.display = 'none';
    message.className = 'error';
    message.textContent = `${diagnostics.DETAILS[code]} Open Arena Diagnostics for the next step.`;
    view.setOpen(true);
  }
  function errorCode(error) {
    return Object.hasOwn(diagnostics.DETAILS, error?.safeCode) ? error.safeCode : 'NETWORK_ERROR';
  }
  async function jsonFetch(url, init = {}, timeoutMs = 20000) {
    const controller = new AbortController();
    requests.add(controller);
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {credentials: 'same-origin', cache: 'no-store',
        ...init, headers: {'Content-Type': 'application/json', ...(init.headers || {})}, signal: controller.signal});
      if (!response.ok) {
        const safeCode = [401, 403, 404, 409].includes(response.status) ? `HTTP_${response.status}` : 'HTTP_ERROR';
        throw {safeCode};
      }
      const result = await response.json().catch(() => { throw {safeCode: 'INVALID_PAYLOAD'}; });
      if (result?.ok !== true || !result.data) throw {safeCode: 'INVALID_PAYLOAD'};
      return result.data;
    } catch (error) {
      if (controller.signal.aborted) throw {safeCode: 'REQUEST_TIMEOUT'};
      throw error;
    } finally { clearTimeout(timeout); requests.delete(controller); }
  }
  function expireSession() {
    if (!expiresAt || Date.now() < expiresAt || disposed || leaving) return;
    mark('SESSION_LIFETIME', 'FAIL', 'SESSION_EXPIRED');
    phone?.close();
    model.close();
    cancelTimer('frame');
    cancelTimer('ready');
    view.setOpen(true);
  }
  function requestDiagnostics() {
    if (!readyReceived || !requestId || requestId === lastRequestedId || disposed || leaving || Date.now() >= expiresAt) return;
    lastRequestedId = requestId;
    game.contentWindow.postMessage({type: 'POCKETPT_GODOT_BRIDGE', event: 'DIAGNOSTICS_REQUEST',
      protocolVersion: 1, diagnosticVersion: 1, requestId}, location.origin);
  }
  function startGameGeneration() {
    phone?.reset();
    requestId = window.crypto.randomUUID();
    model.resetGame(requestId);
  }
  function waitForReady() {
    mark('GODOT_HANDSHAKE', 'RUNNING', 'REQUEST_STARTED');
    schedule('ready', 120000, () => {
      mark('GODOT_HANDSHAKE', 'FAIL', 'HANDSHAKE_TIMEOUT');
      view.setOpen(true);
    });
  }
  // The game reports cabin occupancy only. Credentials and tickets stay here.
  let arenaSessionId;
  let elevator;
  let travelling = false;
  function closeElevator() {
    if (!elevator || travelling) return;
    elevator.close();
    elevator.remove();
    elevator = null;
    (document.getElementById("arenaJoystick") || game).focus();
  }

  function roomPath(path) {
    if (typeof path !== 'string' || !/^\/arena\/push-up(?:\?(?:entry=release|mode=[a-z0-9_]+))?$/.test(path)) {
      throw new Error('Invalid room path');
    }
    return path;
  }

  async function openElevator() {
    if (elevator || travelling || !readyReceived || underwaterPreview) return;
    const panel = elevator = document.createElement('dialog');
    panel.setAttribute('aria-label', 'Milele Fit elevator');
    panel.style.cssText = 'box-sizing:border-box;width:min(92vw,390px);max-height:88dvh;overflow:auto;padding:18px;border:1px solid #c9ac68;border-radius:18px;background:#081b16;color:#fff;font:16px/1.4 system-ui;text-align:center';
    const heading = document.createElement('strong');
    heading.textContent = 'MILELE FIT  /  ELEVATOR';
    heading.style.color = '#edcd85';
    const feedback = document.createElement('p');
    feedback.setAttribute('role', 'status');
    feedback.textContent = 'Checking destinations…';
    const list = document.createElement('div');
    panel.append(heading, feedback, list);
    function button(label, action, disabled = false) {
      const element = document.createElement('button');
      element.type = 'button';
      element.style.cssText = 'width:100%;min-height:46px;margin:4px 0;padding:8px;border:1px solid #71927a;border-radius:10px;background:#214b36;color:#fff;font:inherit;cursor:pointer';
      element.textContent = label;
      element.disabled = disabled;
      if (disabled) element.style.background = '#24302e';
      element.onclick = action;
      list.append(element);
    }
    function cancel() {
      if (!communityLounge) button('Rugby training floors', () => {
        closeElevator();
        game.contentWindow.postMessage({type:'POCKETPT_GODOT_BRIDGE', protocolVersion:1, event:'ELEVATOR_TRAINING'}, location.origin);
      });
      button('Stay here', closeElevator);
    }
    panel.oncancel = event => { event.preventDefault(); closeElevator(); };
    document.body.append(panel);
    phone?.stopMovement?.();
    if (game.contentDocument?.pointerLockElement) game.contentDocument.exitPointerLock();
    document.exitPointerLock?.();
    panel.showModal();
    try {
      const directory = await jsonFetch('/api/game/destinations');
      if (panel !== elevator) return;
      const current = directory.destinations.find(room => room.id === expectedRoom);
      if (!current || directory.currentRoom !== expectedRoom) throw new Error('Room changed');
      feedback.textContent = 'You are in ' + current.name;
      for (const room of directory.destinations) {
        if (room === current || typeof room.id !== 'string' || !/^[a-z0-9_]+$/.test(room.id)) continue;
        const locked = room.allowed !== true;
        button(locked ? room.name + ' · Locked · ' + room.lockedReason : room.name, () => travel(room), locked);
      }
    } catch (error) {
      feedback.textContent = error.safeCode === 'HTTP_401' ? 'Session expired. Re-enter the world.' : 'Destinations unavailable. Step out and try again.';
    }
    cancel();

    async function travel(room) {
      if (travelling || panel !== elevator || room.allowed !== true) return;
      travelling = true;
      list.hidden = true;
      feedback.textContent = 'Travelling to ' + room.name + '…';
      const transfer = ticket => jsonFetch('/api/game/transfer', {
        method: 'POST', headers: {'X-Arena-Session': arenaSessionId},
        body: JSON.stringify({roomId: room.id, ticket})
      }, 10000);
      try {
        const path = roomPath(room.path);
        const shell = await fetch(path, {redirect:'error', cache:'no-store', signal:AbortSignal.timeout(10000)});
        if (!shell.ok || !(await shell.text()).includes('/arena-push-up.js?')) throw new Error('Shell unavailable');
        const build = await jsonFetch('/api/game/build', {}, 5000);
        if (!build.available || disposed || leaving) throw new Error('Build unavailable');
        const pending = await transfer();
        if (pending.path !== path || !pending.ticket) throw new Error('Invalid transfer');
        const result = await transfer(pending.ticket);
        if (result.roomId !== room.id || result.path !== path) throw new Error('Room mismatch');
        location.replace(path);
      } catch (error) {
        // The response may have been lost after the cookie rotated.
        try {
          const state = await jsonFetch('/api/game/destinations', {}, 5000);
          if (state.currentRoom === room.id) return location.replace(roomPath(state.currentPath));
        } catch (_) { /* Display a retry path if offline. */ }
        travelling = false;
        feedback.textContent = error.safeCode === 'HTTP_401' ? 'Session expired. Re-enter the world.' :
          error.safeCode === 'HTTP_409' ? 'Transfer pending. Try again in 30 seconds.' : 'Unable to travel. Stay here or try again.';
        list.hidden = false;
      }
    }
  }

  window.addEventListener('message', event => {
    if (!frameStarted || disposed || leaving || !diagnostics.isGameMessage(event, game, location.origin)) return;
    if (Date.now() >= expiresAt) { expireSession(); return; }
    const data = event.data;
    if (data.event === 'ELEVATOR_OPEN' || data.event === 'ELEVATOR_CLOSE') {
      if (Object.keys(data).length !== 3 || Array.isArray(data)) return;
      if (data.event === 'ELEVATOR_OPEN') openElevator();
      else closeElevator();
      return;
    }
    if (data.event === 'READY') {
      if (frameLoaded && readyDocument !== game.contentDocument) {
        startGameGeneration();
        readyReceived = false;
      }
      readyDocument = game.contentDocument;
      const firstReady = !readyReceived;
      readyReceived = true;
      cancelTimer('ready');
      mark('GODOT_HANDSHAKE', 'PASS', 'HANDSHAKE_READY');
      if (firstReady) {
        // Godot captures the canvas at startup. A captured pointer delivers
        // zero coordinates to the parent joystick on touch-capable browsers.
        if (!underwaterPreview && game.contentDocument?.pointerLockElement) game.contentDocument.exitPointerLock();
        requestDiagnostics();
        phone?.connect();
      }
    } else if (data.event === 'ERROR') {
      phone?.close();
      const sessionError = data.code === 'ARENA_SESSION_INVALID';
      mark(sessionError ? 'SESSION_LIFETIME' : 'GODOT_HANDSHAKE', 'FAIL', sessionError ? 'HTTP_401' : 'GAME_ERROR');
      readyReceived = false;
      cancelTimer('ready');
      if (sessionError) model.close();
      view.setOpen(true);
    } else if (data.event === 'DIAGNOSTIC' && model.acceptRuntime(data) && model.summary().firstFailure) {
      view.setOpen(true);
    } else if (data.event === 'MULTIPLAYER_DIAGNOSTIC') {
      const accepted = model.acceptMultiplayer(data);
      if (accepted && !['NONE', 'NOT_REPORTED'].includes(model.multiplayerSnapshot().firstFailure)) view.setOpen(true);
    } else phone?.accept(data);
  });
  async function endArenaSessionAndReturn(destination) {
    if (leaving) return;
    phone?.close();
    leaving = true;
    for (const timer of timers.values()) clearTimeout(timer);
    for (const request of requests) request.abort();
    model.close();
    mark('SESSION_LIFETIME', 'WAITING', 'SESSION_CLOSED');
    mark('EXIT_REVOKE', 'RUNNING', 'EXIT_STARTED');
    try {
      const result = await jsonFetch('/api/game/session', {method: 'DELETE', keepalive: true}, 5000);
      mark('EXIT_REVOKE', result.ended === true ? 'PASS' : 'FAIL', result.ended === true ? 'EXIT_OK' : 'INVALID_PAYLOAD');
    } catch (error) { mark('EXIT_REVOKE', 'FAIL', errorCode(error)); }
    finally { location.assign(destination || returnTo); }
  }
  document.addEventListener('click', event => {
    const link = event.target.closest?.('[data-arena-exit]');
    if (!link) return;
    event.preventDefault();
    endArenaSessionAndReturn(returnTo);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) expireSession(); else phone?.suspend(); });
  window.addEventListener('pagehide', () => {
    phone?.close();
    disposed = true;
    model.close();
    for (const timer of timers.values()) clearTimeout(timer);
    for (const request of requests) request.abort();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      mark('BOOTSTRAP', 'FAIL', 'PAGE_RESTORED');
      view.setOpen(true);
    }
  });

  async function start() {
    mark('ARENA_SHELL', 'PASS', 'PAGE_LOADED');
    mark('CONFIG', 'RUNNING', 'REQUEST_STARTED');
    let config;
    try {
      config = await jsonFetch('/api/game/config');
      if (disposed || leaving) return;
      if (config.protocolVersion !== 1) throw {safeCode: 'INVALID_PAYLOAD'};
      if (config.returnUrl) {
        const target = new URL(config.returnUrl, location.origin);
        if (!['https:', 'http:'].includes(target.protocol) || target.username || target.password || target.pathname !== '/push-up-challenge.html') throw {safeCode: 'INVALID_PAYLOAD'};
        if (!communityLounge && !rugbyDen) returnTo = target.href;
        exitArena.href = returnTo;
      }
      mark('CONFIG', 'PASS', 'CONFIG_VALID');
    } catch (error) { showError('CONFIG', errorCode(error)); return; }
    const params = new URLSearchParams(location.hash.replace(/^#/, ''));
    const ticket = params.get('ticket');
    if (ticket) {
      mark('TICKET_PRESENT', 'PASS', 'TICKET_FOUND');
      mark('SESSION_EXCHANGE', 'RUNNING', 'REQUEST_STARTED');
      try {
        const exchange = await jsonFetch('/api/game/session-exchange', {method: 'POST', body: JSON.stringify({ticket})});
        if (disposed || leaving) return;
        if (exchange.ready !== true || exchange.roomId !== expectedRoom) throw {safeCode: 'INVALID_PAYLOAD'};
        mark('SESSION_EXCHANGE', 'PASS', 'EXCHANGE_OK');
      } catch (error) { showError('SESSION_EXCHANGE', errorCode(error)); return; }
      finally {
        history.replaceState(null, document.title, location.pathname + location.search);
        mark('FRAGMENT_SCRUB', 'PASS', 'FRAGMENT_CLEARED');
      }
    } else {
      mark('TICKET_PRESENT', 'SKIP', 'EXISTING_SESSION');
      mark('SESSION_EXCHANGE', 'SKIP', 'EXISTING_SESSION');
      // Clear even an empty/unrecognized fragment; it is never diagnostic data.
      if (location.hash) history.replaceState(null, document.title, location.pathname + location.search);
      mark('FRAGMENT_SCRUB', 'SKIP', 'NO_FRAGMENT');
    }
    mark('BOOTSTRAP', 'RUNNING', 'REQUEST_STARTED');
    let bootstrap;
    try {
      bootstrap = await jsonFetch('/api/game/bootstrap');
      if (disposed || leaving) return;
    } catch (error) { showError('BOOTSTRAP', errorCode(error)); return; }
    if (bootstrap.roomId !== expectedRoom) { showError('BOOTSTRAP', 'INVALID_PAYLOAD'); return; }
    const checked = diagnostics.inspectBootstrap(bootstrap);
    if (checked.failure === 'BOOTSTRAP') { showError('BOOTSTRAP', 'INVALID_PAYLOAD'); return; }
    mark('BOOTSTRAP', 'PASS', 'BOOTSTRAP_VALID');
    if (checked.failure === 'IDENTITY') { showError('IDENTITY', 'INVALID_PAYLOAD'); return; }
    mark('IDENTITY', 'PASS', 'MEMBER_VALID');
    if (checked.failure === 'CHALLENGE_CONTEXT') { showError('CHALLENGE_CONTEXT', 'INVALID_PAYLOAD'); return; }
    mark('CHALLENGE_CONTEXT', 'PASS', 'CONTEXT_VALID');
    if (!communityLounge && !rugbyDen && !underwaterPreview && arenaSearchParams.get('entry') === 'release' && bootstrap.internalPushupVideo === true) {
      phone?.enableVideoCompetition(bootstrap.session.id, bootstrap.experimentalPushupCounter===true);
    }
    if (checked.failure === 'SESSION_LIFETIME') { showError('SESSION_LIFETIME', checked.expired ? 'SESSION_EXPIRED' : 'INVALID_PAYLOAD'); return; }
    expiresAt = checked.expiresAt;
    mark('SESSION_LIFETIME', 'PASS', 'SESSION_CURRENT');
    schedule('expiry', Math.min(expiresAt - Date.now(), 2147483647), expireSession);
    if (checked.failure === 'AVATAR_DESCRIPTOR') mark('AVATAR_DESCRIPTOR', 'FAIL', 'INVALID_PAYLOAD');
    else {
      mark('AVATAR_DESCRIPTOR', checked.fallback ? 'SKIP' : 'PASS', checked.fallback ? 'FALLBACK_EXPECTED' : 'DESCRIPTOR_VALID');
      model.setFallback(checked.fallback);
    }
    mark('BUILD_PROBE', 'RUNNING', 'REQUEST_STARTED');
    try {
      const build = await jsonFetch('/api/game/build');
      if (disposed || leaving) return;
      if (build.available !== true || build.entryPath !== '/game/push-up-arena/index.html' || build.protocolVersion !== 1) throw {safeCode: 'INVALID_PAYLOAD'};
      mark('BUILD_PROBE', 'PASS', 'BUILD_AVAILABLE');
    } catch (error) { showError('BUILD_PROBE', errorCode(error)); return; }
    arenaSessionId = bootstrap.session.id;
    if (!underwaterPreview) window.mileleElevatorVersion = 1;
    frameStarted = true;
    startGameGeneration();
    mark('IFRAME_LOAD', 'RUNNING', 'REQUEST_STARTED');
    schedule('frame', 120000, () => { mark('IFRAME_LOAD', 'FAIL', 'FRAME_TIMEOUT'); view.setOpen(true); });
    game.onload = () => {
      if (disposed || leaving) return;
      cancelTimer('frame');
      if (frameLoaded && readyDocument !== game.contentDocument) {
        readyReceived = false;
        startGameGeneration();
        mark('GODOT_HANDSHAKE', 'WAITING', 'FRAME_RELOADED');
      }
      frameLoaded = true;
      status.style.display = 'none';
      game.style.display = 'block';
      mark('IFRAME_LOAD', 'PASS', 'FRAME_LOADED');
      // READY can precede the load event. Never overwrite that success with a wait.
      if (!readyReceived) waitForReady();
      else requestDiagnostics();
    };
    game.onerror = () => { mark('IFRAME_LOAD', 'FAIL', 'NETWORK_ERROR'); view.setOpen(true); };
    game.src = communityLounge ? '/game/push-up-arena/index.html?room=community' : rugbyDen ? '/game/push-up-arena/index.html?room=rugby_den' : underwaterPreview ? previewGameEntryPath : '/game/push-up-arena/index.html';
    if (!underwaterPreview && arenaSearchParams.get('perf') === '1') {
      const diagnosticEntry = new URL(game.src, location.origin);
      diagnosticEntry.searchParams.set('perf', '1');
      game.src = diagnosticEntry.href;
    }
  }
  start().catch(() => showError('ARENA_SHELL', 'PAGE_ERROR'));
})();
