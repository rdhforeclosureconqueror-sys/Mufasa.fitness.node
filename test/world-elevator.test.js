'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createWorldBridge } = require('../src/world/worldBridge');
const { ROOMS, getRoom, canEnterRoom } = require('../src/world/roomRegistry');

test('destination ids are stable, immutable and default deny', () => {
  assert.deepEqual(ROOMS.map(room => room.id), ['lions_den', 'community', 'rugby_den']);
  for (const room of ROOMS) {
    assert.ok(Object.isFrozen(room));
    assert.equal(getRoom(room.id), room);
    assert.equal(canEnterRoom(room, {}), false);
    assert.equal(canEnterRoom({...room, access:'paid'}, {userId:'a', paid:true}), false);
    assert.equal(canEnterRoom({...room, enabled:false}, {userId:'a'}), false);
  }
  assert.equal(getRoom('__proto__'), null);
  assert.equal(canEnterRoom(null, {userId:'a'}), false);
});

async function fixture(t, verified = true) {
  let clock = 1000, revoked = false, broken = false;
  const bridge = createWorldBridge({
    now: () => clock, secureCookie:false, isRevokedJti: id => revoked && id === 'source',
    canRecordPushupVideo: ({auth}) => auth.providerVerified && auth.jti === 'source' && auth.expiresAt > clock,
    avatarAssets: {
      isEnabled: () => true,
      getMemberAvatar(id) {
        assert.equal(id, 'member');
        if (broken) throw new Error('Unavailable');
        return {avatarModelUrl:'/api/me/avatar/assets/' + 'a'.repeat(32)};
      },
      requireOwnedAsset(id) { assert.equal(id, 'member'); return {glb:__filename}; }
    }
  });
  const app = express();
  app.use(express.json());
  bridge.register(app);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const auth = {userId:'member', jti:'source', expiresAt:100000, providerVerified:verified};
  const source = bridge.exchangeTicket(bridge.createTicket(auth, 'community').ticket);
  const cookie = bridge.constants.ARENA_COOKIE + '=' + source.credential;
  const request = (path, token = cookie, body, session = source.session.sessionId) =>
    fetch('http://127.0.0.1:' + server.address().port + '/api/game/' + path, {
      method:body ? 'POST' : 'GET', body:JSON.stringify(body),
      headers:{cookie:token, 'Content-Type':'application/json', 'X-Arena-Session':session}
    });
  return {request, cookie, advance:ms => clock += ms, revoke:() => revoked = true, fail:value => broken = value};
}

test('all six routes repeat with the same member, owned avatar and deadline', async t => {
  const f = await fixture(t);
  let cookie = f.cookie;
  const bootstrap = async () => (await (await f.request('bootstrap', cookie)).json()).data;
  const initial = await bootstrap();
  for (let cycle = 0; cycle < 3; cycle++) {
    for (const roomId of ['lions_den','rugby_den','community','rugby_den','lions_den','community']) {
      const before = await bootstrap();
      const directory = (await (await f.request('destinations', cookie)).json()).data;
      assert.equal(directory.currentRoom, before.roomId);
      assert.ok(directory.destinations.every(room => room.allowed));
      const post = ticket => f.request('transfer',cookie,{roomId,ticket,userId:'other',redirect:'https://invalid.example'},before.session.id);
      const issued = await post();
      assert.equal(issued.status,201);
      const {ticket,path} = (await issued.json()).data;
      assert.equal(path, '/arena/push-up?' + (roomId === 'lions_den' ? 'entry=release' : 'mode=' + roomId));
      assert.equal((await post()).status,409);
      assert.equal((await f.request('session-exchange',cookie,{ticket})).status,401);
      const [one,two] = await Promise.all([post(ticket),post(ticket)]);
      assert.deepEqual([one.status,two.status].sort(),[200,401]);
      assert.equal((await f.request('bootstrap',cookie)).status,401);
      cookie = (one.ok ? one : two).headers.get('set-cookie').split(';')[0];
      const after = await bootstrap();
      assert.notEqual(after.session.id,before.session.id);
      assert.equal(after.roomId,roomId);
      assert.equal(after.arrival,'elevator');
      assert.equal(after.session.expiresAt,initial.session.expiresAt);
      assert.deepEqual(after.member,initial.member);
      assert.deepEqual(after.avatar,initial.avatar);
      assert.equal(Boolean(after.internalPushupVideo),roomId === 'lions_den');
      f.advance(50);
    }
  }
});

test('expired, revoked, wrong-session and failed transfers fail closed and preserve viable source', async t => {
  const f = await fixture(t);
  const body = {roomId:'lions_den'};
  const post = data => f.request('transfer', f.cookie, data);
  assert.equal((await f.request('destinations','')).status,401);
  assert.equal((await f.request('transfer',f.cookie,body,'wrong')).status,403);
  for (const roomId of ['community','unknown','https://example.org',null]) assert.equal((await post({roomId})).status,422);
  const issue = async () => (await (await post(body)).json()).data.ticket;
  const ticket = await issue();
  assert.equal((await post({ticket,roomId:'rugby_den'})).status,409);
  f.advance(30001);
  assert.equal((await post({...body,ticket})).status,409);
  f.fail(true);
  assert.equal((await post({...body,ticket:await issue()})).status,503);
  f.fail(false);
  assert.equal((await f.request('bootstrap')).status,200);
  const retry = await issue();
  f.revoke();
  assert.equal((await post({...body,ticket:retry})).status,401);
  assert.equal((await f.request('destinations')).status,401);
  const expired = await fixture(t);
  expired.advance(100000);
  assert.equal((await expired.request('destinations')).status,401);
});

test('posted recording authority cannot replace source verification', async t => {
  const f = await fixture(t,false);
  const post = ticket => f.request('transfer',f.cookie,{roomId:'lions_den',ticket,providerVerified:true,internalPushupVideo:true});
  const result = await post((await (await post()).json()).data.ticket);
  const cookie = result.headers.get('set-cookie').split(';')[0];
  assert.equal((await (await f.request('bootstrap',cookie)).json()).data.internalPushupVideo, undefined);
});

test('packaged Web runtime matches the canonical manifest and branded shell', () => {
  const fs = require('node:fs');
  const crypto = require('node:crypto');
  const root = require('node:path').join(__dirname,'../public/game/push-up-arena');
  const manifest = require(root + '/pocketpt-world-build.json');
  assert.equal(manifest.producerHashVerification,'pass');
  for (const [ext,key] of Object.entries({html:'html',pck:'pck',js:'js',wasm:'wasm',png:'splash'})) {
    const bytes = fs.readFileSync(root + '/index.' + ext);
    assert.equal(bytes.length, manifest[key + 'Bytes']);
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),manifest[key + 'Sha256']);
    if (ext === 'html') {
      const html = bytes.toString();
      assert.match(html,/Milele Fit/);
      assert.ok(html.includes('"index.pck":' + manifest.pckBytes));
    }
  }
});
