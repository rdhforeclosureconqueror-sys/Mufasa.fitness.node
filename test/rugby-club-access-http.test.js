'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomBytes, randomUUID, scryptSync } = require('node:crypto');

test('club sign-in isolates coaching and player records through capture, review, priorities and rotation', async t => {
  const env = {
    NODE_ENV: 'test',
    AUTH_TOKEN_SECRET: 'throwaway-rugby-club-test-signing-secret',
    LOGIN_SEED_EMAIL: 'club-owner@example.invalid',
    PILOT_LOGIN_PASSWORD: 'throwaway owner login only',
    AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS: 'pilot_admin',
    AUTH_TEST_LOGIN_FIXTURE_ENABLED: 'true',
    MEMBERSHIP_GATE_TEST_ENFORCED: 'true'
  };
  const prior = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  const { createWorldBridgeApp } = require('../world-bridge-server');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'milele-club-'));
  let activationVerifier;
  let server;
  let base;
  async function start() {
    server = createWorldBridgeApp({ dataDir, env: { ...process.env, RUGBY_QUINNS_COACH_VERIFIER: activationVerifier } }).listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject));
    base = 'http://127.0.0.1:' + server.address().port;
  }
  async function stop() {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
  }
  t.after(async () => {
    await stop();
    fs.rmSync(dataDir, { force: true, recursive: true });
    for (const [key, value] of Object.entries(prior)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  await start();

  async function request(route, { token, body, method = body ? 'POST' : 'GET', expected = 200 } = {}) {
    const response = await fetch(base + route, {
      method,
      headers: { ...(token && { authorization: 'Bearer ' + token }), ...(body && { 'content-type': 'application/json' }) },
      body: body && JSON.stringify(body)
    });
    const payload = await response.json();
    assert.equal(response.status, expected, method + ' ' + route + ' ' + JSON.stringify(payload.error));
    return payload.data ?? payload;
  }
  const owner = (await request('/api/auth/login', {
    body: { email: env.LOGIN_SEED_EMAIL, password: env.PILOT_LOGIN_PASSWORD }
  })).token;
  const clubLogin = '/api/auth/rugby-club/login';
  const config = { name: 'Dallas Harlequins', coachUsername: 'quinns-coaches', password: 'throwaway coaching fixture' };
  const coachLogin = { slug: 'quinns', role: 'coach', username: config.coachUsername, secret: config.password };
  await request('/api/admin/rugby-clubs/quinns', { body: config, method: 'PUT', expected: 401 });
  await request('/api/admin/rugby-clubs/quinns', { token: owner, body: config, method: 'PUT' });
  await request('/api/admin/rugby-clubs/other-club', {
    token: owner, body: { ...config, name: 'Other Club', password: 'throwaway other staff fixture' }, method: 'PUT'
  });
  const coach = (await request(clubLogin, { body: coachLogin })).token;
  const otherCoach = (await request(clubLogin, {
    body: { ...coachLogin, slug: 'other-club', secret: 'throwaway other staff fixture' }
  })).token;

  const me = await request('/api/auth/me', { token: coach });
  assert.equal(me.user.role, 'user');
  assert.equal(me.user.rugbyClub.role, 'coach');
  assert.equal(me.user.rugbyClub.slug, 'quinns');
  for (const route of ['/api/admin/workspace', '/api/admin/diagnostics/summary', '/api/admin/members',
    '/api/admin/rugby/policy-preview', '/api/admin/launch-readiness', '/api/admin/rugby-clubs/other-club']) {
    await request(route, { token: coach, expected: 403 });
  }
  await request('/api/rugby/playbook', { token: coach });
  await request('/api/me/nutrition/daily-goals', { token: coach });
  await request('/api/me/independent-workouts', { token: coach });
  await request('/api/yoga/catalogue', { token: coach, expected: 402 });
  await request('/api/rugby/club/team-code', { token: coach, method: 'PUT', body: { code: config.password }, expected: 400 });
  const code = 'throwaway player team phrase';
  await request('/api/rugby/club/team-code', { token: coach, method: 'PUT', body: { code } });

  const add = { name: 'Player One', requestId: randomUUID() };
  const player = await request('/api/rugby/club/players', { token: coach, body: add, expected: 201 });
  await request('/api/rugby/club/players', { token: coach, body: add, expected: 409 });
  const otherPlayer = await request('/api/rugby/club/players', {
    token: otherCoach, body: { name: 'Other Player', requestId: randomUUID() }, expected: 201
  });
  const list = await request('/api/admin/rugby/athlete-reviews', { token: coach });
  assert.deepEqual(list, [{ name: add.name, athleteId: player.athleteId }]);
  const roster = await request('/api/rugby/club/roster', { token: coach });
  assert.deepEqual(roster.players, list);
  assert.ok(!JSON.stringify(roster).includes(player.playerKey));

  const playerLogin = { slug: 'quinns', role: 'player', username: player.playerKey, secret: code };
  await request(clubLogin, { body: { ...playerLogin, username: player.athleteId }, expected: 401 });
  await request(clubLogin, { body: { ...playerLogin, slug: 'other-club' }, expected: 401 });
  const athlete = (await request(clubLogin, { body: playerLogin })).token;
  assert.equal((await request('/api/auth/me', { token: athlete })).user.id, player.athleteId);
  await request('/api/rugby/club/roster', { token: athlete, expected: 403 });
  await request('/api/admin/rugby/athlete-reviews', { token: athlete, expected: 403 });

  const reviewPath = athleteId => '/api/admin/rugby/athlete-reviews/' + athleteId + '?stageId=BM-01';
  const playerRoute = '/api/admin/rugby/athletes/' + player.athleteId;
  const otherRoute = '/api/admin/rugby/athletes/' + otherPlayer.athleteId;
  const capture = { requestId: randomUUID(), protocolId: 'sprint_10m', date: new Date().toISOString().slice(0, 10),
    trial: 1, value: 2.1, pain: false, setupNotes: 'Standing start on dry grass with hand timing.' };
  await request(reviewPath(otherPlayer.athleteId), { token: coach, expected: 404 });
  await request(otherRoute + '/assessment-records', { token: coach, body: capture, expected: 404 });
  await request(otherRoute + '/development-priorities', { token: coach, expected: 404 });
  await request('/api/rugby/club/players/' + otherPlayer.athleteId + '/sign-in-id', { token: coach, method: 'POST', expected: 404 });
  assert.deepEqual((await request(reviewPath(player.athleteId), { token: coach })).developmentAssessments, []);
  const saved = await request(playerRoute + '/assessment-records', { token: coach, body: capture, expected: 201 });
  assert.equal(saved.source, 'admin_recorded');
  assert.equal((await request('/api/me/rugby/assessment-records', { token: athlete }))[0].id, saved.id);
  assert.equal((await request(reviewPath(player.athleteId), { token: coach })).developmentAssessments[0].id, saved.id);
  const priority = await request(playerRoute + '/development-priorities', {
    token: coach, expected: 201, body: { requestId: randomUUID(), domain: 'acceleration', priorityType: 'needs_more_evidence',
      evidenceIds: [saved.id], exerciseIds: [], finding: 'Check acceleration technique.', rationale: 'Repeat the timing procedure.',
      alternative: 'Different starting technique.', retestPlan: 'Repeat on the same surface with the same timer.' }
  });
  assert.equal(priority.trainingAuthorized, false);
  const custom = await request('/api/admin/rugby/assessment-catalog', {
    token: coach, expected: 201, body: { kind: 'physical_test', name: 'Quinns field test', setup: 'Start from a marked cone.', unit: 'seconds' }
  });
  const catalog = '/api/me/rugby/assessment-catalog';
  assert.ok((await request(catalog, { token: athlete })).protocols.some(item => item.id === custom.id));
  assert.ok(!(await request(catalog, { token: otherCoach })).protocols.some(item => item.id === custom.id));

  const impersonationFixture = await request('/api/auth/login', {
    body: { email: 'placeholder@example.invalid', password: 'fixture', testUserId: player.athleteId, testRole: 'user' }
  });
  await request('/api/me/rugby/assessment-records', { token: impersonationFixture.token, expected: 401 });
  const nextCode = 'replacement player team phrase';
  await request('/api/rugby/club/team-code', { token: coach, method: 'PUT', body: { code: nextCode } });
  await request('/api/auth/me', { token: athlete, expected: 401 });
  await request(clubLogin, { body: playerLogin, expected: 401 });
  const current = (await request(clubLogin, { body: { ...playerLogin, secret: nextCode } })).token;
  const replaced = await request('/api/rugby/club/players/' + player.athleteId + '/sign-in-id', { token: coach, method: 'POST' });
  await request('/api/auth/me', { token: current, expected: 401 });
  const file = fs.readFileSync(path.join(dataDir, 'ops', 'rugby-clubs', 'quinns.json'), 'utf8');
  for (const secret of [code, nextCode, config.password, player.playerKey, replaced.playerKey]) assert.ok(!file.includes(secret));

  await stop();
  await start();
  const renewed = (await request(clubLogin, { body: { ...playerLogin, username: replaced.playerKey, secret: nextCode } })).token;
  assert.equal((await request('/api/me/rugby/assessment-records', { token: renewed }))[0].id, saved.id);
  assert.equal((await request(playerRoute + '/development-priorities', { token: coach })).priorities[0].id, priority.id);
  await request('/api/admin/rugby-clubs/quinns', {
    token: owner, body: { ...config, password: 'replacement coaching password' }, method: 'PUT'
  });
  await request('/api/auth/me', { token: coach, expected: 401 });
  const newCoach = (await request(clubLogin, { body: { ...coachLogin, secret: 'replacement coaching password' } })).token;
  assert.deepEqual((await request('/api/rugby/club/roster', { token: newCoach })).players, list);

  // A deploy activates the existing club in place. Rotating the password later
  // must survive a subsequent start with the same deployment configuration.
  const activationPassword = 'temporary-test-credential';
  const salt = randomBytes(16).toString('hex');
  activationVerifier = salt + ':' + scryptSync(activationPassword, salt, 64, {
    N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024
  }).toString('hex');
  await stop();
  await start();
  await request('/api/auth/me', { token: newCoach, expected: 401 });
  const activeLogin = { role: 'coach', clubName: 'DALLASharleQUINS', secret: activationPassword };
  const activeCoach = (await request(clubLogin, { body: activeLogin })).token;
  const switched = await request('/api/auth/me', { token: activeCoach });
  assert.equal(switched.user.id, me.user.id);
  assert.deepEqual((await request('/api/rugby/club/roster', { token: activeCoach })).players, list);
  assert.equal((await request('/api/me/rugby/assessment-records', { token: renewed }))[0].id, saved.id);
  await request('/api/admin/workspace', { token: activeCoach, expected: 403 });
  await request(clubLogin, { body: { ...activeLogin, secret: activationPassword.toUpperCase() }, expected: 401 });
  await request('/api/admin/rugby-clubs/quinns', {
    token: owner, body: { ...config, password: 'post-activation coaching password' }, method: 'PUT'
  });

  await stop();
  await start();
  await request(clubLogin, { body: activeLogin, expected: 401 });
  const rotated = (await request(clubLogin, { body: { ...activeLogin, secret: 'post-activation coaching password' } })).token;
  assert.deepEqual((await request('/api/rugby/club/roster', { token: rotated })).players, list);
  const otherByName = (await request(clubLogin, { body: { role: 'coach', clubName: 'OTHER-CLUB', secret: 'throwaway other staff fixture' } })).token;
  assert.deepEqual((await request('/api/rugby/club/roster', { token: otherByName })).players, [otherPlayer].map(({ athleteId, name }) => ({ athleteId, name })));
});
