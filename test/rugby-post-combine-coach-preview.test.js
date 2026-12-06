'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { randomUUID } = require('node:crypto');
const { createUserStore } = require('../src/repositories/userStore');
const { createAuthorizationResolver, parseAuthorizationConfig } = require('../src/lib/authorization');
const { createAssessmentCapture } = require('../src/rugby/assessmentCapture');
const { createDevelopmentPriorityService } = require('../src/rugby/developmentPriorityService');

const date = '2026-12-06';
const admin = { userId: 'coach', email: 'coach@example.test', provider: 'firebase', providerVerified: true };
const edge = 'Close or hold the edge on the team’s call';
const tackle = 'Track and tackle a wide runner';
const support = 'Hold width then time the support run';
const cover = 'Recover a kick behind';
const flanker = 'Run the assigned first-phase support line';
const readiness = { date, readiness: 'normal', injuryConcern: false, teamHighLoad: false };

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'combine-coach-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = createUserStore({ userDir: dir });
  store.ensureDirs();
  for (const userId of ['coach', 'wing', 'forward', 'other']) {
    store.saveUser({ userId, rugbyCheckins: [readiness] });
  }
  const options = {
    userStore: store, now: () => date + 'T16:00:00Z',
    authorizationResolver: createAuthorizationResolver(parseAuthorizationConfig({ ADMIN_EMAILS: admin.email }))
  };
  const capture = createAssessmentCapture(options);
  const service = createDevelopmentPriorityService(options);
  const registrations = new Map();
  function record(athlete, assessment, job, state, { position = 11, actor = admin, supersedes, ...context } = {}) {
    if (!registrations.has(assessment)) {
      const protocol = capture.configure(admin, { kind: 'candidate_capture', name: assessment,
        setup: 'Marked grass field and fixed starting positions. Coach records the observed task.', candidateId: assessment });
      registrations.set(assessment, protocol);
    }
    const protocol = registrations.get(assessment);
    return capture.record(actor, athlete, {
      protocolId: protocol.id, requestId: randomUUID(), date, trial: 1, pain: false,
      setupNotes: 'Watched the full drill with a fixed starting position.',
      ...(supersedes ? { supersedes } : {}),
      ...(protocol.category === 'physical' ? { value: state } : { observations: { development_state: state } }),
      context: {
        position, role: job, side: 'not_applicable', environment: 'field',
        pressure: 'controlled', readiness: 'normal', conditions: 'Marked lanes on dry grass',
        ...(protocol.category === 'physical' ? {} : {
          prompts: 'Cue as specified', behavior: 'Tracked the player', decision: 'Moved to the exit',
          execution: 'Stayed upright', outcome: 'Reached the edge'
        }),
        ...context
      }
    });
  }
  return { record, service, store, view: (athlete, match) => service.view(admin, athlete, match).postCombinePreview };
}

test('coach captures produce two blocks covering three wing jobs and retain separate maintenance and raw sprint baseline', t => {
  const f = fixture(t);
  const edgeResult = f.record('wing', 'reactive_tracking', edge, 'assisted');
  f.record('wing', 'reactive_tracking', tackle, 'assisted');
  f.record('wing', 'attack_decision', support, 'independent_controlled');
  f.record('wing', 'aerial_backfield', cover, 'independent_live', { pressure: 'live' });
  f.record('wing', 'sprint_40m', 'Chase the team’s kick in the assigned lane', 5.2);
  const [preview] = f.view('wing');
  assert.deepEqual(preview.priorities.map(group => group.tier), [1, 2]);
  assert.equal(preview.priorities[0].priority.field.name, 'Cover two gates');
  assert.equal(preview.priorities[1].priority.field.name, 'Read the picture and time the support line');
  assert.deepEqual(preview.priorities.flatMap(group => group.jobs.map(job => job.job)), [edge, tackle, support]);
  assert.equal(preview.priorities[0].jobs[0].evidenceId, edgeResult.id);
  assert.match(preview.priorities[0].jobs[0].scope, /before contact/);
  assert.equal(preview.maintenance[0].tier, 3);
  assert(preview.followUps.some(item => /baseline/.test(item.reason)));
  assert.equal(preview.trainingAuthorized, false);
  assert.deepEqual(f.view('other'), []);
});

test('forward observation routes to the recorded forward job and a corrected result replaces the original', t => {
  const f = fixture(t);
  const old = f.record('forward', 'attack_decision', flanker, 'assisted', { position: 6 });
  assert.equal(f.view('forward')[0].priorities[0].tier, 1);
  const corrected = f.record('forward', 'attack_decision', flanker, 'independent_live',
    { position: 6, pressure: 'live', supersedes: old.id });
  const [preview] = f.view('forward');
  assert.equal(preview.position, 6);
  assert.deepEqual(preview.priorities, []);
  assert.equal(preview.maintenance[0].jobs[0].evidenceId, corrected.id);
});

test('shared guide, athlete self-report and mismatched pressure cannot create rated work, while trusted evidence still does', t => {
  const f = fixture(t);
  f.record('wing', 'reactive_tracking', edge, 'assisted');
  f.record('wing', 'attack_decision', support, 'assisted', { actor: { ...admin, userId: 'wing', email: 'wing@example.test' } });
  f.record('wing', 'aerial_backfield', cover, 'independent_live');
  const [preview] = f.view('wing');
  assert.deepEqual(preview.priorities[0].jobs.map(job => job.job), [edge]);
  assert.equal(preview.priorities.length, 1);
  assert.deepEqual(preview.maintenance, []);
  assert.equal(preview.followUps.length, 3);
});

test('referral blocks the preview and only verified admins can fetch the draft', t => {
  const f = fixture(t);
  f.record('wing', 'reactive_tracking', edge, 'assisted');
  f.store.updateUser('wing', user => ({ ...user, rugbyCheckins: [{ ...readiness, readiness: 'pain' }] }));
  const [preview] = f.view('wing');
  assert.equal(preview.state, 'refer');
  assert.deepEqual(preview.priorities, []);
  assert.throws(() => f.service.view({ ...admin, providerVerified: false }, 'wing'), /Admin required/);
});

test('contact evidence needs reported qualified supervision and appropriate pressure', t => {
  const f = fixture(t);
  const context = {
    supervisor: 'Coach', supervision: 'not_established', contactLevel: 'controlled',
    space: 'Marked field lane', prerequisites: 'demonstrated'
  };
  const unreviewed = f.record('wing', 'tackle_sequence', tackle, 'assisted', context);
  assert.deepEqual(f.view('wing')[0].priorities, []);
  assert.match(f.view('wing')[0].followUps[0].reason, /supervised contact/);
  f.record('wing', 'tackle_sequence', tackle, 'assisted', {
    ...context, supervision: 'qualified_reported', supersedes: unreviewed.id
  });
  const [preview] = f.view('wing');
  assert.equal(preview.priorities[0].priority.route, 'field_coach_review');
  assert.equal(preview.priorities[0].priority.field.nextAction.length > 0, true);
  assert.equal(preview.trainingAuthorized, false);
});

test('wing reads the cue but loses control in the cut, so the draft changes the work at the same tier', t => {
  const f = fixture(t);
  f.record('wing', 'reactive_tracking', edge, 'assisted', { trackingLimiter: 'late_read' });
  f.record('wing', 'reactive_tracking', tackle, 'assisted', { trackingLimiter: 'cut_control' });
  const [preview] = f.view('wing');
  assert.deepEqual(preview.priorities.map(group => group.tier), [1, 1]);
  assert.deepEqual(preview.priorities.map(group => group.priority.field.name), [
    'Cover two gates', 'Practice a controlled cut and exit'
  ]);
  assert.deepEqual(preview.priorities.map(group => group.jobs.length), [1, 1]);
  assert.match(preview.priorities[0].priority.retest, /first choice/i);
  assert.match(preview.priorities[1].priority.retest, /stable exit/i);
});

test('an unbenchmarked sprint flags the overall draft while the supported field observation still ranks', t => {
  const f = fixture(t);
  f.record('wing', 'reactive_tracking', edge, 'assisted');
  const sprint = f.record('wing', 'sprint_40m', 'Chase the team’s kick in the assigned lane', 5.2);
  const unlinkedSprint = f.record('wing', 'sprint_40m', edge, 5.2);
  const [preview] = f.view('wing');
  assert.equal(preview.priorities.length, 1);
  assert.equal(preview.followUps.find(item => item.evidenceId === sprint.id).mayChangeOrder, true);
  assert.equal(preview.followUps.find(item => item.evidenceId === unlinkedSprint.id).mayChangeOrder, undefined);
});

test('a confirmed match-critical flanker job displaces a broader block when two slots are full', t => {
  const f = fixture(t);
  const critical = 'Secure the ball at the breakdown';
  const defenceA = 'Cover the assigned opposition scrum exit';
  const defenceB = 'Shift across when play moves away';
  f.record('forward', 'attack_decision', flanker, 'assisted', { position: 6 });
  f.record('forward', 'defence_connection', defenceA, 'assisted', { position: 6 });
  f.record('forward', 'defence_connection', defenceB, 'assisted', { position: 6 });
  const firstBreakdown = f.record('forward', 'breakdown_decision', critical, 'assisted', {
    position: 6, supervisor: 'Coach', supervision: 'qualified_reported', contactLevel: 'controlled',
    space: 'Marked field zone', prerequisites: 'demonstrated'
  });
  const jobs = ([preview]) => preview.priorities.flatMap(group => group.jobs.map(job => job.job));
  const normal = f.view('forward');
  assert.deepEqual(jobs(normal), [flanker, defenceA, defenceB]);
  const targeted = f.view('forward', { position: 6, job: critical });
  assert.deepEqual(jobs(targeted), [critical, defenceA, defenceB]);
  assert.match(targeted[0].priorities[0].priority.field.setup, /no contact/);
  assert.deepEqual(jobs(f.view('forward', { position: 11, job: critical })), jobs(normal));
  f.record('forward', 'breakdown_decision', critical, 'independent_controlled', {
    position: 6, supervisor: 'Coach', supervision: 'qualified_reported', contactLevel: 'controlled',
    space: 'Marked field zone', prerequisites: 'demonstrated', supersedes: firstBreakdown.id
  });
  assert.deepEqual(jobs(f.view('forward', { position: 6, job: critical })), jobs(normal));
});
