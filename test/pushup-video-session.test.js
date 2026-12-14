'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createApp} = require('../server');
const {createWorldBridge} = require('../src/world/worldBridge');

test('arena upload requires its bound internal session and current administrator role', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-submit-'));
  const env = {NODE_ENV:'test',AUTH_TOKEN_SECRET:'arena-upload-test-secret-32-characters',
    ENABLE_PUSHUP_VIDEO_EMAIL:'true',AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:'owner'};
  const previousEmails = process.env.ADMIN_EMAILS;
  process.env.ADMIN_EMAILS = 'owner@example.test';
  t.after(() => {if (previousEmails === undefined) delete process.env.ADMIN_EMAILS; else process.env.ADMIN_EMAILS = previousEmails;});
  const previous = process.env.AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS;
  process.env.AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS = 'owner';
  t.after(() => {if (previous === undefined) delete process.env.AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS; else process.env.AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS = previous;});
  const app = createApp({dataDir:dir,env});
  const bridge = createWorldBridge({secureCookie:false});
  app.locals.pocketPTWorldBridge = bridge;
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => {server.closeAllConnections();server.close();fs.rmSync(dir,{recursive:true,force:true});});
  const url = 'http://127.0.0.1:' + server.address().port + '/api/game/pushup-video-submissions';
  async function request({userId='owner', internal=true, room='lions_den', wrongId=false, cookie=true, expired=false, email} = {}) {
    const exchanged = bridge.exchangeTicket(bridge.createTicket({userId,email,jti:'active-token',expiresAt:Date.now()+(expired?-1:600000)},room,internal).ticket);
    return fetch(url,{method:'POST',headers:{'Content-Type':'application/json',
      'x-arena-session':wrongId?'other':exchanged.session.sessionId,
      ...(cookie?{Cookie:bridge.constants.ARENA_COOKIE+'='+exchanged.credential}:{})},body:'{}'});
  }
  for (const args of [{expired:true},{cookie:false},{wrongId:true},{internal:false},{room:'community'},{userId:'member'}]) {
    assert.equal((await request(args)).status,403);
  }
  assert.equal((await request({userId:'email-owner',email:'owner@example.test'})).status,400);
  const authorized = await request();
  assert.equal(authorized.status,400);
  assert.equal((await authorized.json()).error.code,'VALIDATION_ERROR');
});
