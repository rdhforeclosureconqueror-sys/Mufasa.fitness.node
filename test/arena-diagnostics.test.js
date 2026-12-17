'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const diagnostics = require('../public/arena-diagnostics');

const bootstrap = () => ({protocolVersion: 1, roomId: 'lions_den', session: {id: 'private-session', expiresAt: '2030-01-01T00:10:00Z'},
  member: {id: 'private-member', displayName: 'Private Name'}, experience: {type: 'PUSH_UP_ARENA', challengeId: 'push_up'},
  avatar: {avatarId: 'a'.repeat(32), profileVersion: 'b'.repeat(32), format: 'glb', assetUrl: `/api/game/avatar/asset?version=${'b'.repeat(32)}`},
  avatarState: {status: 'AVAILABLE', fallback: 'DEFAULT_AVATAR'}});
const CLOCK = Date.parse('2030-01-01T00:00:00Z');
const row = (model, id) => model.snapshot().find(item => item.id === id);

function connected() {
  const model = diagnostics.create({now: () => CLOCK});
  for (const id of ['ARENA_SHELL', 'CONFIG', 'TICKET_PRESENT', 'SESSION_EXCHANGE', 'FRAGMENT_SCRUB', 'BOOTSTRAP', 'IDENTITY', 'CHALLENGE_CONTEXT', 'SESSION_LIFETIME', 'BUILD_PROBE', 'IFRAME_LOAD', 'GODOT_HANDSHAKE', 'AVATAR_DESCRIPTOR']) model.mark(id, 'PASS', 'REQUEST_STARTED');
  model.resetGame('launch-a');
  return model;
}
function evidence(stage, status = 'PASS', extra = {}) {
  return {type: 'POCKETPT_GODOT_BRIDGE', event: 'DIAGNOSTIC', protocolVersion: 1, diagnosticVersion: 1, requestId: 'launch-a', sequence: 1, stage, status, ...extra};
}
function multiplayer(extra = {}, sequence = 1) {
  return {type: 'POCKETPT_GODOT_BRIDGE', event: 'MULTIPLAYER_DIAGNOSTIC', protocolVersion: 1, diagnosticVersion: 1, requestId: 'launch-a', sequence, multiplayer: {
    connectionState: 'READY', roomId: 'lions_den', selfPresenceId: 'presence-a', localMemberId: 'member-a', roomPlayerCount: 2, remotePlayerCount: 1, remoteAvatarsLoaded: 1,
    stateSendAttempts: 12, stateSendSuccesses: 12, lastSentSeq: 12, statePacketsReceived: 11, lastReceivedSeq: 11, lastStateAgeMs: 43, roomReadyAgeMs: 2000, remoteMovementApplies: 11,
    reconnectCount: 0, connectionGeneration: 1, snapshotReceived: true, localPhysicallyMoving: true, remoteMovementExpected: true, remoteTargetsApplied: 11, remotePuppetMoves: 10, lastError: 'NONE', firstFailure: 'NONE', ...extra
  }};
}

test('multiplayer telemetry exposes the complete state replication chain', () => {
  const model = connected();
  assert.equal(model.acceptMultiplayer(multiplayer()), true);
  assert.deepEqual(model.multiplayerSnapshot(), {...multiplayer().multiplayer, firstFailure: 'NONE'});
  const report = model.report();
  for (const text of ['MULTIPLAYER', 'Connection: READY', 'Room: lions_den', 'Room players: 2', 'Remote players: 1', 'Remote avatars loaded: 1', 'Room ready age: 2000 ms', 'State send attempts: 12', 'State send successes: 12', 'Last sent seq: 12', 'State packets received: 11', 'Last received seq: 11', 'Last state age: 43 ms', 'Remote targets applied: 11', 'Remote movement expected: YES', 'Remote puppet moves: 10', 'Reconnects: 0', 'Connection generation: 1', 'MULTIPLAYER FIRST FAILURE: NONE']) assert.match(report, new RegExp(text));
});

test('multiplayer diagnostics select only the earliest proven replication failure', () => {
  const cases = [
    [{connectionState: 'CONNECTING', snapshotReceived: false, stateSendAttempts: 0, stateSendSuccesses: 0, statePacketsReceived: 0, remoteTargetsApplied: 0, remotePuppetMoves: 0}, 'MULTIPLAYER_SOCKET_NOT_READY'],
    [{snapshotReceived: false}, 'ROOM_SNAPSHOT_MISSING'],
    [{remotePlayerCount: 0, remoteAvatarsLoaded: 0}, 'REMOTE_PRESENCE_NOT_SPAWNED'],
    [{stateSendAttempts: 0, stateSendSuccesses: 0, lastSentSeq: 0}, 'LOCAL_STATE_NOT_PUBLISHING'],
    [{stateSendSuccesses: 11}, 'STATE_TRANSPORT_SEND_FAILED'],
    [{statePacketsReceived: 0, lastReceivedSeq: 0, lastStateAgeMs: null, roomReadyAgeMs: 1501, remoteTargetsApplied: 0, remotePuppetMoves: 0}, 'REMOTE_STATE_NOT_RECEIVED'],
    [{lastStateAgeMs: 1501}, 'REMOTE_STATE_STALE'],
    [{remoteTargetsApplied: 10}, 'REMOTE_STATE_NOT_APPLIED'],
    [{remoteMovementExpected: true, remotePuppetMoves: 0}, 'REMOTE_PUPPET_NOT_MOVING']
  ];
  for (const [change, expected] of cases) {
    const model = connected();
    assert.equal(model.acceptMultiplayer(multiplayer(change)), true);
    assert.equal(model.multiplayerSnapshot().firstFailure, expected);
  }
});

test('idle heartbeat traffic does not falsely report a frozen remote puppet', () => {
  const model = connected();
  assert.equal(model.acceptMultiplayer(multiplayer({localPhysicallyMoving: false, remoteMovementExpected: false, remotePuppetMoves: 0})), true);
  assert.equal(model.multiplayerSnapshot().firstFailure, 'NONE');
});

test('multiplayer telemetry is launch-correlated, generation-reset and monotonic', () => {
  const model = connected();
  assert.equal(model.acceptMultiplayer(multiplayer()), true);
  assert.equal(model.acceptMultiplayer(multiplayer({}, 1)), false);
  assert.equal(model.acceptMultiplayer({...multiplayer({}, 2), requestId: 'old-launch'}), false);
  assert.equal(model.acceptMultiplayer(multiplayer({connectionGeneration: 2, reconnectCount: 1, remotePlayerCount: 1}, 2)), true);
  model.resetGame('launch-b');
  assert.equal(model.multiplayerSnapshot().connectionState, 'NOT_REPORTED');
  assert.equal(model.acceptMultiplayer(multiplayer({}, 3)), false);
});

test('successful bridge and descriptor never imply avatar, walking, camera or challenge success', () => {
  const model = connected();
  assert.equal(model.summary().firstFailure, null);
  assert.equal(model.summary().next.id, 'GODOT_REPORTER');
  for (const id of ['AVATAR_DOWNLOAD', 'AVATAR_IMPORT', 'AVATAR_MOUNT', 'LOCOMOTION', 'BODY_DETECTOR', 'READY_GESTURE', 'REP_DETECTOR', 'TIMER', 'SCORE_PERSISTENCE', 'GHOST_PLAYBACK']) assert.notEqual(row(model, id).status, 'PASS');
});

test('personal calibration rows cannot be reported by Godot or substitute for exercise approval', () => {
  const model = connected();
  for (const id of ['POSE_TOP_CALIBRATION', 'POSE_BOTTOM_CALIBRATION', 'POSE_CYCLE_CALIBRATION']) assert.equal(model.acceptRuntime(evidence(id)), false);
  for (const id of ['CAMERA_PERMISSION','CAMERA_STREAM','BODY_DETECTOR','BODY_VISIBILITY','POSE_TOP_CALIBRATION','POSE_BOTTOM_CALIBRATION','POSE_CYCLE_CALIBRATION']) model.mark(id,'PASS','POSE_CYCLE_CAPTURED');
  assert.equal(row(model,'POSE_CYCLE_CALIBRATION').status,'PASS');
  for (const id of ['START_POSITION','READY_GESTURE','REP_DETECTOR','TIMER','SCORE_PERSISTENCE']) assert.notEqual(row(model,id).status,'PASS');
  model.mark('POSE_TOP_CALIBRATION','RUNNING','POSE_TOP_CAPTURING');
  assert.notEqual(row(model,'POSE_CYCLE_CALIBRATION').status,'PASS');
  model.mark('POSE_TOP_CALIBRATION','PASS','POSE_TOP_CAPTURED');
  model.mark('POSE_BOTTOM_CALIBRATION','FAIL','CALIBRATION_TIMEOUT');
  assert.equal(model.summary().firstFailure.id,'POSE_BOTTOM_CALIBRATION');
  assert.equal(row(model,'POSE_CYCLE_CALIBRATION').status,'BLOCKED');
});

test('earliest upstream failure takes priority and downstream checks become blocked', () => {
  const model = connected();
  model.mark('GODOT_HANDSHAKE', 'FAIL', 'HANDSHAKE_TIMEOUT');
  model.mark('BOOTSTRAP', 'FAIL', 'HTTP_401');
  assert.equal(model.summary().firstFailure.id, 'BOOTSTRAP');
  assert.equal(row(model, 'GODOT_HANDSHAKE').status, 'BLOCKED');
  assert.equal(row(model, 'IDENTITY').status, 'BLOCKED');
  assert.equal(row(model, 'BODY_DETECTOR').status, 'BLOCKED');
});

test('a real avatar failure remains visible without inventing prerequisite passes', () => {
  const model = connected();
  assert.equal(model.acceptRuntime(evidence('AVATAR_IMPORT', 'FAIL')), true);
  assert.equal(model.summary().firstFailure.id, 'AVATAR_IMPORT');
  assert.equal(row(model, 'AVATAR_DOWNLOAD').status, 'NOT_CONNECTED');
  assert.equal(row(model, 'AVATAR_MOUNT').status, 'BLOCKED');
});

test('out-of-order mount success waits for separately reported download and import', () => {
  const model = connected();
  model.acceptRuntime(evidence('AVATAR_MOUNT'));
  assert.equal(row(model, 'AVATAR_MOUNT').status, 'BLOCKED');
  model.acceptRuntime(evidence('AVATAR_DOWNLOAD', 'PASS', {sequence: 2}));
  assert.equal(row(model, 'AVATAR_MOUNT').status, 'BLOCKED');
  model.acceptRuntime(evidence('AVATAR_IMPORT', 'PASS', {sequence: 3}));
  assert.equal(row(model, 'AVATAR_MOUNT').status, 'PASS');
  assert.notEqual(row(model, 'LOCOMOTION').status, 'PASS');
});

test('a retry invalidates previous dependent success instead of reviving stale green rows', () => {
  const model = connected();
  ['AVATAR_DOWNLOAD', 'AVATAR_IMPORT', 'AVATAR_MOUNT', 'LOCOMOTION'].forEach((id, index) => model.acceptRuntime(evidence(id, 'PASS', {sequence: index + 1})));
  assert.equal(row(model, 'LOCOMOTION').status, 'PASS');
  model.acceptRuntime(evidence('AVATAR_DOWNLOAD', 'RUNNING', {sequence: 5}));
  model.acceptRuntime(evidence('AVATAR_DOWNLOAD', 'PASS', {sequence: 6}));
  assert.equal(row(model, 'AVATAR_IMPORT').status, 'NOT_CONNECTED');
  assert.notEqual(row(model, 'AVATAR_MOUNT').status, 'PASS');
  assert.notEqual(row(model, 'LOCOMOTION').status, 'PASS');
});

test('runtime reports require exact launch correlation, ordered sequence, version and stage ownership', () => {
  const model = connected();
  for (const extra of [{requestId: 'old-launch'}, {protocolVersion: '1'}, {diagnosticVersion: 2}, {sequence: 0}, {sequence: 1.5}, {sequence: Infinity}, {stage: 'IDENTITY'}, {stage: 'TIMER'}, {stage: 'SCORE_PERSISTENCE'}, {stage: 'BODY_DETECTOR'}, {status: 'GREEN'}, {event: 'READY'}]) assert.equal(model.acceptRuntime(evidence('AVATAR_DOWNLOAD', 'PASS', extra)), false);
  assert.equal(model.acceptRuntime(evidence('AVATAR_DOWNLOAD')), true);
  assert.equal(model.acceptRuntime(evidence('AVATAR_IMPORT')), false, 'duplicate sequence');
  model.resetGame('launch-b');
  assert.equal(model.acceptRuntime(evidence('AVATAR_IMPORT', 'PASS', {sequence: 2})), false);
  assert.equal(row(model, 'GODOT_REPORTER').status, 'NOT_CONNECTED');
});

test('failed or expired sessions and exit reject late runtime reports', () => {
  for (const stage of ['GODOT_HANDSHAKE', 'SESSION_LIFETIME']) {
    const model = connected();
    model.mark(stage, 'FAIL', 'HTTP_401');
    assert.equal(model.acceptRuntime(evidence('AVATAR_DOWNLOAD')), false);
  }
  const closed = connected();
  closed.close();
  assert.equal(closed.acceptRuntime(evidence('AVATAR_DOWNLOAD')), false);
});

test('fallback is explicit and never reports a personal mount as successful', () => {
  const model = connected();
  model.setFallback(true);
  model.mark('AVATAR_DESCRIPTOR', 'SKIP', 'FALLBACK_EXPECTED');
  assert.equal(model.acceptRuntime(evidence('AVATAR_MOUNT')), false);
  assert.equal(model.acceptRuntime(evidence('AVATAR_FALLBACK')), true);
  assert.equal(row(model, 'AVATAR_MOUNT').status, 'SKIP');
  assert.equal(row(model, 'AVATAR_FALLBACK').status, 'PASS');
  assert.equal(model.acceptRuntime(evidence('AVATAR_IMPORT', 'SKIP', {sequence: 2})), false);
});

test('origin, exact iframe source and protocol are all required', () => {
  const contentWindow = {};
  const frame = {contentWindow};
  const event = {origin: 'https://arena.example', source: contentWindow, data: {type: 'POCKETPT_GODOT_BRIDGE', event: 'READY', protocolVersion: 1}};
  assert.equal(diagnostics.isGameMessage(event, frame, event.origin), true);
  assert.equal(diagnostics.isGameMessage({...event, source: {}}, frame, event.origin), false);
  assert.equal(diagnostics.isGameMessage({...event, origin: 'https://other.example'}, frame, event.origin), false);
  assert.equal(diagnostics.isGameMessage({...event, data: {...event.data, protocolVersion: 2}}, frame, event.origin), false);
});

test('copied reports contain only allowlisted details, never arbitrary runtime payloads', () => {
  const model = connected();
  const privateText = 'Bearer secret-token ticket=private-ticket private.person@example.com private-member private-session';
  assert.equal(model.mark('BOOTSTRAP', 'FAIL', privateText), false);
  assert.equal(model.acceptRuntime(evidence('AVATAR_IMPORT', 'FAIL', {message: privateText, cookie: privateText, keypoints: [{x: 0.314159}]})), true);
  const report = model.report();
  for (const value of ['secret-token', 'private-ticket', 'private.person', 'private-member', 'private-session', '0.314159']) assert.equal(report.includes(value), false);
  assert.match(report, /AVATAR_IMPORT/);
  assert.match(report, /FIRST FAILURE/);
});

test('physical calibration report exposes every camera-to-TOP first-failure boundary', () => {
  const model = diagnostics.create();
  const evidence = {latestPoseAgeMs:12,moveNetFrameCount:20,arenaPoseFrameCount:19,calibrationFrameCount:8,selectedSide:'left',usableCoreJoints:['shoulder','elbow','wrist','hip'],missingCoreJoints:[],supportMissing:['ankle'],calibrationStage:'CAPTURE_TOP',lastReadyTranscript:'Ready.',readyCommandMatched:true,readyHandlerEntered:true,beginReadyCaptureResult:true,captureAttemptCount:1,captureRejectReason:'STABLE_HOLD_PENDING',stablePoseDurationMs:440,topReferenceStored:false,lastBackendRequestPurpose:null};
  assert.equal(model.setEvidence(evidence), true);
  const report = model.report();
  for (const key of Object.keys(evidence)) assert.match(report, new RegExp(`${key}:`));
  assert.match(report, /usableCoreJoints: shoulder,elbow,wrist,hip/);
  assert.match(report, /supportMissing: ankle/);
  assert.match(report, /captureRejectReason: STABLE_HOLD_PENDING/);
});

function panel(navigator) {
  const nodes = [];
  const document = {activeElement: null, createElement(tag) {
    const node = {tag, children: [], events: {}, attributes: {}, dataset: {}, textContent: '', hidden: false,
      append(...children) {for (const child of children) {child.parentElement = this; this.children.push(child);}},
      replaceChildren() {for (const child of this.children) child.parentElement = null; this.children = [];},
      setAttribute(name, value) {this.attributes[name] = value;}, addEventListener(name, callback) {this.events[name] = callback;},
      focus() {
        for (let ancestor = this; ancestor; ancestor = ancestor.parentElement) if (ancestor.hidden) return;
        document.activeElement = this;
      }, select() {this.selected = true;}};
    nodes.push(node);
    return node;
  }};
  const model = connected();
  const board = document.createElement('aside');
  board.hidden = true;
  const toggle = document.createElement('button');
  const view = diagnostics.mount({model, board, toggle, document, navigator, reload() {}});
  // Model keyboard bubbling from the focused element and native Enter activation.
  // Calling the board handler directly would hide missing focus transfer on open.
  function press(key) {
    const target = document.activeElement;
    assert.ok(target, 'A control must have focus before a keyboard event');
    const event = {key, target, defaultPrevented: false, preventDefault() {this.defaultPrevented = true;}};
    for (let node = target; node; node = node.parentElement) node.events.keydown?.(event);
    if (key === 'Enter' && target.tag === 'button' && !event.defaultPrevented) target.events.click?.();
    return event;
  }
  return {model, board, toggle, view, nodes, document, press, button: text => nodes.find(node => node.tag === 'button' && node.textContent === text)};
}

test('copy fallback exposes a selectable report when clipboard access is absent or denied', async () => {
  for (const navigator of [{}, {clipboard: {writeText: async () => {throw new Error('denied');}}}]) {
    const ui = panel(navigator);
    ui.view.setOpen(true);
    await ui.button('Copy Debug Report').events.click();
    const textarea = ui.nodes.find(node => node.tag === 'textarea');
    assert.equal(textarea.hidden, false);
    assert.equal(textarea.readOnly, true);
    assert.ok(ui.document.activeElement === textarea);
    assert.equal(textarea.selected, true);
    assert.equal(textarea.value, ui.model.report());
    assert.equal(ui.nodes.some(node => node.textContent === 'Report copied.'), false);
  }
});

test('successful copy reports clipboard success without exposing the manual fallback', async () => {
  let copied;
  const ui = panel({clipboard: {writeText: async text => {copied = text;}}});
  ui.view.setOpen(true);
  await ui.button('Copy Debug Report').events.click();
  assert.equal(copied, ui.model.report());
  assert.equal(ui.nodes.some(node => node.textContent === 'Report copied.'), true);
  assert.equal(ui.nodes.find(node => node.tag === 'textarea').hidden, true);
});

test('keyboard opening focuses Close so Escape closes the panel and returns focus to the toggle', () => {
  const ui = panel({});
  ui.toggle.focus();
  assert.ok(ui.document.activeElement === ui.toggle);
  assert.equal(ui.press('Escape').defaultPrevented, false);
  assert.equal(ui.board.hidden, true);

  ui.press('Enter');
  assert.equal(ui.board.hidden, false);
  assert.equal(ui.toggle.attributes['aria-expanded'], 'true');
  assert.ok(ui.document.activeElement === ui.button('Close'), 'Opening must move focus to Close');
  assert.equal(ui.press('Escape').defaultPrevented, true);
  assert.equal(ui.board.hidden, true);
  assert.equal(ui.toggle.attributes['aria-expanded'], 'false');
  assert.ok(ui.document.activeElement === ui.toggle, 'Escape must return focus to the toggle');

  ui.press('Enter');
  assert.ok(ui.document.activeElement === ui.button('Close'));
  ui.press('Enter');
  assert.equal(ui.board.hidden, true);
  assert.equal(ui.toggle.attributes['aria-expanded'], 'false');
  assert.ok(ui.document.activeElement === ui.toggle, 'Close must return focus to the toggle');
});

test('repeated open requests preserve focus on Copy and the manual-copy report', async () => {
  const ui = panel({});
  ui.toggle.focus();
  ui.press('Enter');
  const copy = ui.button('Copy Debug Report');
  copy.focus();
  ui.view.setOpen(true);
  assert.ok(ui.document.activeElement === copy, 'An already open panel must not steal focus');

  await copy.events.click();
  const textarea = ui.nodes.find(node => node.tag === 'textarea');
  assert.ok(ui.document.activeElement === textarea);
  ui.view.render();
  ui.view.setOpen(true);
  assert.ok(ui.document.activeElement === textarea, 'Diagnostic updates must preserve manual-copy focus');
  assert.equal(textarea.selected, true);
  assert.equal(ui.press('Escape').defaultPrevented, true);
  assert.equal(ui.board.hidden, true);
  assert.ok(ui.document.activeElement === ui.toggle);
});

test('bootstrap validation distinguishes identity, experience, expiry and avatar descriptor failures', () => {
  const data = bootstrap();
  assert.deepEqual(diagnostics.inspectBootstrap(data, CLOCK), {expiresAt: CLOCK + 600000, fallback: false});
  assert.equal(diagnostics.inspectBootstrap({...data, protocolVersion: 2}, CLOCK).failure, 'BOOTSTRAP');
  assert.equal(diagnostics.inspectBootstrap({...data, member: {}}, CLOCK).failure, 'IDENTITY');
  assert.equal(diagnostics.inspectBootstrap({...data, experience: {type: 'OTHER'}}, CLOCK).failure, 'CHALLENGE_CONTEXT');
  assert.equal(diagnostics.inspectBootstrap({...data, session: {expiresAt: 'invalid'}}, CLOCK).failure, 'SESSION_LIFETIME');
  assert.equal(diagnostics.inspectBootstrap(data, CLOCK + 600000).failure, 'SESSION_LIFETIME');
  for (const assetUrl of ['https://other.example/avatar.glb', data.avatar.assetUrl + '&token=secret', '/api/game/avatar/asset?version=' + 'c'.repeat(32)]) {
    assert.equal(diagnostics.inspectBootstrap({...data, avatar: {...data.avatar, assetUrl}}, CLOCK).failure, 'AVATAR_DESCRIPTOR');
  }
  assert.deepEqual(diagnostics.inspectBootstrap({...data, avatar: null, avatarState: {status: 'FALLBACK', fallback: 'DEFAULT_AVATAR'}}, CLOCK), {expiresAt: CLOCK + 600000, fallback: true});
});

// Run the actual arena launcher against controlled HTTP responses and browser
// lifecycle events. No production account, webcam, GLB or result store is used.
async function launch(options = {}) {
  const events = new Map();
  const documentEvents = new Map();
  const nodes = new Map(['status', 'message', 'game', 'exitArena', 'bridgeDebugBoard', 'bridgeDebugToggle', 'underwaterTools', 'underwaterVowelSelect'].map(id => [id, {id, style: {}, textContent: '', hidden: true, value: '', events: {}, addEventListener(name, callback) {this.events[name] = callback;}}]));
  const game = nodes.get('game');
  const outgoing = [];
  game.contentWindow = {postMessage: (data, origin) => outgoing.push({data, origin})};
  game.contentDocument = {};
  const calls = [];
  const timerCallbacks = new Map();
  let timerId = 0;
  let model;
  let open = false;
  let clock = CLOCK;
  const location = {origin: 'https://arena.example', href: `https://arena.example/arena/push-up${options.search || ''}`, pathname: '/arena/push-up', search: options.search || '', hash: options.hash || '', assign: value => {location.assigned = value;}, reload: () => {location.reloaded = true;}};
  const context = {
    document: {getElementById: id => nodes.get(id), title: 'Arena', hidden: false, addEventListener: (name, cb) => documentEvents.set(name, cb)},
    location, history: {replaceState: () => {location.hash = ''; calls.push({url: 'fragment-cleared'});}}, navigator: {},
    URL, URLSearchParams, AbortController,
    Date: class extends Date { static now() { return clock; } },
    setTimeout: (cb, ms) => {timerCallbacks.set(++timerId, {cb, ms}); return timerId;}, clearTimeout: id => timerCallbacks.delete(id),
    fetch: async (url, init) => {
      calls.push({url, init});
      if (options.hangUrl === url) return new Promise((resolve, reject) => init.signal.addEventListener('abort', () => reject(new Error('request_aborted'))));
      let data;
      if (url === '/api/game/config') data = {protocolVersion: 1, returnUrl: 'https://pocket.example/push-up-challenge.html'};
      if (url === '/api/game/session-exchange') data = {ready: true, roomId: 'lions_den'};
      if (url === '/api/game/bootstrap') data = options.bootstrap || bootstrap();
      if (url === '/api/game/build') data = {protocolVersion: 1, available: true, entryPath: '/game/push-up-arena/index.html'};
      if (url === '/api/game/session') data = {ended: true};
      const status = options.failUrl === url ? (options.failStatus || 401) : 200;
      return {ok: status === 200, status, json: async () => options.invalidUrl === url ? {ok: true} : {ok: status === 200, data, error: {message: 'Bearer do-not-copy private.person@example.com'}}};
    }
  };
  if (options.elevator) {
    const element = () => ({
      style:{}, children:[], append(...items){this.children.push(...items);},
      showModal(){}, close(){}, remove(){}, setAttribute(){}
    });
    context.document.createElement = element;
    context.document.body = {append(panel){options.elevator.panel = panel;}};
    context.AbortSignal = AbortSignal;
    context.location.replace = path => {location.replaced = path;};
    const original = context.fetch;
    context.fetch = async (url, init) => {
      const response = await original(url, init);
      const path = '/arena/push-up?mode=community';
      const data = url === '/api/game/destinations' ? {currentRoom:'lions_den',destinations:[
        {id:'lions_den',name:'Gym'}, {id:'community',name:'Lounge',allowed:true,path},
        {id:'private',name:'Private',allowed:false,lockedReason:'Invitation required'}
      ]} : url === '/api/game/transfer' ? {path,ticket:'server-ticket',roomId:'community'} : null;
      if (data) response.json = async () => ({ok:true,data});
      if (url === path) response.text = async () => '/arena-push-up.js?v=1';
      return response;
    };
  }
  let uuid = 0;
  context.window = {crypto: {randomUUID: () => `launch-${++uuid}`}, addEventListener: (name, cb) => events.set(name, cb),
    PocketPTArenaPhoneUI: options.phone ? {mount: () => options.phone} : undefined,
    PocketPTArenaDiagnostics: {...diagnostics, create: settings => {model = diagnostics.create({...settings, now: () => clock}); return model;},
      mount: () => ({render() {}, setOpen(value) {open = value;}})}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/arena-push-up.js'), 'utf8'), context);
  await new Promise(resolve => setImmediate(resolve));
  return {model, calls, outgoing, nodes, game, location, timers: timerCallbacks, open: () => open,
    message: (data, source = game.contentWindow, origin = location.origin) => events.get('message')({data, source, origin}),
    pageEvent: (name, event) => events.get(name)?.(event),
    visibility(hidden) {context.document.hidden = hidden; documentEvents.get('visibilitychange')?.();},
    advance(ms) {clock += ms; documentEvents.get('visibilitychange')?.();},
    async exit() {documentEvents.get('click')({target: {closest: () => nodes.get('exitArena')}, preventDefault() {}}); await new Promise(resolve => setImmediate(resolve));}
  };
}
const ready = {type: 'POCKETPT_GODOT_BRIDGE', event: 'READY', protocolVersion: 1};

test('actual launcher preserves ticket exchange ordering, no-store cookie auth and the existing game URL', async () => {
  const app = await launch({hash: '#ticket=one-use-private'});
  assert.deepEqual(app.calls.map(call => call.url), ['/api/game/config', '/api/game/session-exchange', 'fragment-cleared', '/api/game/bootstrap', '/api/game/build']);
  assert.equal(app.location.hash, '');
  assert.equal(app.game.src, '/game/push-up-arena/index.html');
  for (const call of app.calls.filter(call => call.init)) {
    assert.equal(call.init.credentials, 'same-origin');
    assert.equal(call.init.cache, 'no-store');
    assert.equal(call.init.headers.Authorization, undefined);
  }
  assert.equal(app.model.report().includes('one-use-private'), false);
});
test('underwater launcher forwards each supported vowel into the Godot iframe', async () => {
  for (const vowel of ['A', 'E', 'I', 'O', 'U']) {
    const app = await launch({search: `?preview=underwater&vowel=${vowel}`});
    assert.equal(app.game.src, `/game/underwater-learning-preview/index.html?vowel=${vowel}`);
  }
});

test('legacy outer-shell underwater selector stays removed while preview routing remains available', async () => {
  const app = await launch({search: '?preview=underwater&vowel=A'});
  assert.equal(app.game.src, '/game/underwater-learning-preview/index.html?vowel=A');
  assert.equal(app.nodes.get('underwaterTools').hidden, true);
  assert.equal(app.nodes.get('underwaterVowelSelect').events.change, undefined);
  const production = await launch();
  assert.equal(production.game.src, '/game/push-up-arena/index.html');
});

test('underwater launcher defaults missing or invalid vowel selections to A', async () => {
  for (const search of ['?preview=underwater', '?preview=underwater&vowel=Y', '?preview=underwater&vowel=']) {
    const app = await launch({search});
    assert.equal(app.game.src, '/game/underwater-learning-preview/index.html?vowel=A');
  }
});

test('vowel query alone can never replace the production push-up arena', async () => {
  const app = await launch({search: '?vowel=U'});
  assert.equal(app.game.src, '/game/push-up-arena/index.html');
});

test('actual launcher retains early READY after iframe load and rejects another same-origin window', async () => {
  const app = await launch();
  app.message(ready, {});
  assert.notEqual(row(app.model, 'GODOT_HANDSHAKE').status, 'PASS');
  app.message(ready);
  app.game.onload();
  assert.equal(row(app.model, 'GODOT_HANDSHAKE').status, 'PASS');
  assert.equal(app.outgoing.length, 1);
  assert.equal(app.outgoing[0].origin, 'https://arena.example');
  assert.equal(app.outgoing[0].data.event, 'DIAGNOSTICS_REQUEST');
  assert.equal(row(app.model, 'GODOT_REPORTER').status, 'NOT_CONNECTED');
});

test('actual launcher reports failed bootstrap as first failure and never starts the game', async () => {
  const app = await launch({failUrl: '/api/game/bootstrap'});
  assert.equal(app.model.summary().firstFailure.id, 'BOOTSTRAP');
  assert.equal(app.game.src, undefined);
  assert.equal(app.open(), true);
  assert.equal(app.model.report().includes('do-not-copy'), false);
});

test('failed ticket exchange still clears the launch fragment', async () => {
  const app = await launch({hash: '#ticket=secret', failUrl: '/api/game/session-exchange'});
  assert.equal(app.model.summary().firstFailure.id, 'SESSION_EXCHANGE');
  assert.equal(app.location.hash, '');
  assert.equal(app.game.src, undefined);
});

test('malformed build response fails at the build boundary rather than showing a blank game', async () => {
  const app = await launch({invalidUrl: '/api/game/build'});
  assert.equal(app.model.summary().firstFailure.id, 'BUILD_PROBE');
  assert.equal(app.game.src, undefined);
});

test('a stalled bootstrap request has a bounded timeout and never launches the game', async () => {
  const app = await launch({hangUrl: '/api/game/bootstrap'});
  const timeout = [...app.timers.values()].find(item => item.ms === 20000);
  assert.ok(timeout);
  timeout.cb();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.model.summary().firstFailure.id, 'BOOTSTRAP');
  assert.equal(row(app.model, 'BOOTSTRAP').code, 'REQUEST_TIMEOUT');
  assert.equal(app.game.src, undefined);
});

test('bounded missing READY is diagnosed and a genuine late READY can recover', async () => {
  const app = await launch();
  app.game.onload();
  const wait = [...app.timers.values()].find(item => item.ms === 120000);
  assert.ok(wait);
  wait.cb();
  assert.equal(app.model.summary().firstFailure.id, 'GODOT_HANDSHAKE');
  app.message(ready);
  assert.equal(row(app.model, 'GODOT_HANDSHAKE').status, 'PASS');
});

test('expiry and browser back-cache restore invalidate previous live success', async () => {
  const app = await launch();
  app.game.onload();
  app.message(ready);
  app.advance(600000);
  assert.equal(app.model.summary().firstFailure.id, 'SESSION_LIFETIME');
  assert.equal(row(app.model, 'GODOT_HANDSHAKE').status, 'BLOCKED');
  assert.equal(row(app.model, 'IDENTITY').status, 'BLOCKED');
  assert.equal(row(app.model, 'BODY_DETECTOR').status, 'BLOCKED');
  const restored = await launch();
  restored.game.onload();
  restored.message(ready);
  restored.pageEvent('pagehide', {});
  restored.pageEvent('pageshow', {persisted: true});
  assert.equal(restored.model.summary().firstFailure.id, 'BOOTSTRAP');
  assert.equal(row(restored.model, 'IDENTITY').status, 'BLOCKED');
});

test('iframe replacement clears old runtime evidence and keeps READY-before-load for the new document', async () => {
  const app = await launch();
  app.game.onload();
  app.message(ready);
  const oldId = app.outgoing.at(-1).data.requestId;
  app.message(evidence('AVATAR_DOWNLOAD', 'PASS', {requestId: oldId}));
  assert.equal(row(app.model, 'AVATAR_DOWNLOAD').status, 'PASS');
  app.game.contentDocument = {};
  app.message(ready);
  app.game.onload();
  assert.equal(row(app.model, 'GODOT_HANDSHAKE').status, 'PASS');
  assert.notEqual(row(app.model, 'AVATAR_DOWNLOAD').status, 'PASS');
  assert.equal(row(app.model, 'GODOT_REPORTER').status, 'NOT_CONNECTED');
  assert.notEqual(app.outgoing.at(-1).data.requestId, oldId);
  app.message(evidence('AVATAR_DOWNLOAD', 'PASS', {requestId: oldId, sequence: 2}));
  assert.notEqual(row(app.model, 'AVATAR_DOWNLOAD').status, 'PASS');
});

test('exit uses canonical cookie-scoped revocation and blocks late game messages', async () => {
  const app = await launch();
  app.game.onload();
  app.message(ready);
  await app.exit();
  const request = app.calls.find(call => call.url === '/api/game/session');
  assert.equal(request.init.method, 'DELETE');
  assert.equal(request.init.keepalive, true);
  assert.equal(request.init.credentials, 'same-origin');
  assert.equal(app.location.assigned, 'https://pocket.example/push-up-challenge.html');
  assert.equal(row(app.model, 'EXIT_REVOKE').status, 'PASS');
  app.message(ready);
  assert.notEqual(row(app.model, 'GODOT_HANDSHAKE').status, 'PASS');
});

test('phone controls inherit exact frame isolation and arena lifecycle cleanup', async () => {
  const calls = [];
  const phone = Object.fromEntries(['reset', 'connect', 'accept', 'close', 'suspend'].map(name => [name, (...args) => calls.push({name, args})]));
  const app = await launch({phone});
  app.message(ready);
  assert.equal(calls.filter(x => x.name === 'connect').length, 1);
  const flow = {...ready, event: 'ARENA_FLOW_CAPABILITIES', flowVersion: 1};
  app.message(flow, {}, 'https://arena.example');
  app.message(flow, app.game.contentWindow, 'https://other.example');
  assert.equal(calls.some(x => x.name === 'accept'), false);
  app.message(flow); assert.equal(calls.filter(x => x.name === 'accept').length, 1);
  app.visibility(true); assert.equal(calls.at(-1).name, 'suspend');
  app.visibility(false); app.advance(600001); assert.equal(calls.at(-1).name, 'close');
  const count = calls.length; app.message(flow); assert.equal(calls.filter(x => x.name === 'accept').length, 1);
  assert.ok(calls.length >= count);
});

test('frame replacement and exit close or reset the phone coordinator', async () => {
  const calls = [];
  const phone = Object.fromEntries(['reset', 'connect', 'accept', 'close', 'suspend'].map(name => [name, () => calls.push(name)]));
  const app = await launch({phone}); app.message(ready); app.game.onload();
  const before = calls.filter(x => x === 'reset').length;
  app.game.contentDocument = {}; app.game.onload();
  assert.equal(calls.filter(x => x === 'reset').length, before + 1);
  await app.exit(); assert.equal(calls.at(-1), 'close');
});

test('elevator requires the trusted game, shows locks, and sends one bound transfer pair', async () => {
  const elevator = {};
  const app = await launch({elevator});
  app.message(ready);
  const open = {...ready,event:'ELEVATOR_OPEN'};
  app.message(open,{});
  app.message(open,app.game.contentWindow,'https://other.example');
  app.message({...open,roomId:'community'});
  assert.equal(elevator.panel,undefined);
  app.message(open);
  app.message(open);
  await new Promise(resolve=>setImmediate(resolve));
  const [,feedback,list] = elevator.panel.children;
  assert.match(feedback.textContent,/Gym/);
  const [travel,locked] = list.children;
  assert.equal(locked.disabled,true);
  assert.match(locked.textContent,/Invitation required/);
  await Promise.all([travel.onclick(),travel.onclick()]);
  const transfers = app.calls.filter(call=>call.url === '/api/game/transfer');
  assert.deepEqual(transfers.map(call=>JSON.parse(call.init.body)),[{roomId:'community'},{roomId:'community',ticket:'server-ticket'}]);
  assert.ok(transfers.every(call=>call.init.headers['X-Arena-Session'] === 'private-session'));
  assert.equal(app.location.replaced,'/arena/push-up?mode=community');
  assert.ok(!JSON.stringify(app.outgoing).includes('server-ticket'));
});

test('failed destination shell keeps controls available and issues no transfer ticket', async () => {
  const elevator = {};
  const app = await launch({elevator,failUrl:'/arena/push-up?mode=community',failStatus:503});
  app.message(ready);
  app.message({...ready,event:'ELEVATOR_OPEN'});
  await new Promise(resolve=>setImmediate(resolve));
  const list = elevator.panel.children[2];
  await list.children[0].onclick();
  assert.equal(list.hidden,false);
  assert.equal(app.location.replaced,undefined);
  assert.ok(!app.calls.some(call=>call.url === '/api/game/transfer'));
});

test('READY frees the captured canvas so the browser joystick receives real coordinates', async () => {
  const app = await launch();
  let released = 0;
  app.game.contentDocument = {pointerLockElement:{}, exitPointerLock(){released++;}};
  app.message(ready,{});
  assert.equal(released,0);
  app.message(ready);
  assert.equal(released,1);
});
