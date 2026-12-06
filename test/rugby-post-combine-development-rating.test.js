'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { reviewPostCombineTemplates: review } = require('../src/rugby/postCombineTemplateReview');

const flanker = {
  position: 6, job: 'Tackle and reload', season: 'in_season',
  readiness: { status: 'REVIEW_REQUIRED' }, equipment: ['barbell', 'dumbbell'], fieldResources: ['cones']
};
const prop = { ...flanker, position: 1, job: 'Set the loosehead side on own scrum' };
const wing = { ...flanker, position: 11, job: 'Track and tackle a wide runner' };
const approvedFixture = (athlete, assessmentId, rule) => ({
  id: `synthetic-${assessmentId}`, version: 1, assessmentId, protocolVersion: 1,
  position: athlete.position, job: athlete.job, approved: true,
  methodId: `fictional-coach-method-${assessmentId}`, ...rule
});
const sprint = approvedFixture(flanker, 'acceleration_10m', {
  type: 'numeric', metricId: 'time', better: 'lower', unit: 'seconds',
  buildBoundary: 2.10, maintainBoundary: 1.95, uncertainty: 0.03,
  uncertaintyBasis: 'Synthetic margin to exercise the decision bands. No population standard.'
});
const strength = approvedFixture(prop, 'lower_strength', {
  type: 'numeric', metricId: 'external_load', better: 'higher', unit: 'kg',
  buildBoundary: 22, maintainBoundary: 28, uncertainty: 1,
  uncertaintyBasis: 'Synthetic margin to exercise a high-is-better protocol.'
});
const control = approvedFixture(prop, 'single_leg_control', {
  type: 'observation', tiers: { assisted: 1, independent_controlled: 2, repeatable_under_pressure: 3 }
});
const reactive = approvedFixture(wing, 'reactive_tracking', {
  type: 'observation', tiers: { assisted: 1, independent_controlled: 2, repeatable_under_pressure: 3 }
});
const finding = (reference, measurement, overrides = {}) => {
  const evidenceId = `fixture-${reference.assessmentId}`;
  return {
    assessmentId: reference.assessmentId, protocolVersion: 1, evidenceId, level: 'intermediate',
    qualifiedReview: true, currentEvidence: true, jobLinked: true, limiter: 'capacity',
    developmentEvidence: { evidenceId, methodId: reference.methodId, comparable: true, ...measurement },
    ...overrides
  };
};
const time = value => ({ value, unit: 'seconds' });
const run = (athlete, reference, evidence, patch = {}) => review({
  ...athlete, developmentReferences: [reference], findings: [finding(reference, evidence)], ...patch
});

test('the same fictional flanker test routes clear 1, 2 and 3 and holds the borderline result', () => {
  for (const [value, tier, focus] of [[2.21, 1, 'main_focus'], [2.02, 2, 'build']]) {
    const plan = run(flanker, sprint, time(value));
    assert.equal(plan.priorities[0].developmentRating.tier, tier);
    assert.equal(plan.priorities[0].developmentRating.focus, focus);
    assert.equal(plan.priorities[0].developmentRating.basis.value, value);
    assert.equal(plan.priorities[0].level, 'intermediate');
    assert(plan.sessionDraft.field.length);
    assert.equal(plan.assignmentAuthorized, false);
  }
  const maintain = run(flanker, sprint, time(1.88));
  assert.equal(maintain.state, 'maintenance_review');
  assert.equal(maintain.maintenanceOptions[0].developmentRating.tier, 3);
  assert.equal(maintain.maintenanceOptions[0].gym.workingSetTarget, null);
  assert.deepEqual(maintain.sessionDraft, { gym: [], field: [] });
  const borderline = run(flanker, sprint, time(2.09));
  assert.equal(borderline.deferred[0].developmentRating.reason, 'near_rating_boundary');
  assert.deepEqual(borderline.sessionDraft, { gym: [], field: [] });
});

test('strength and balance use their own reviewed rules instead of inheriting speed cutoffs', () => {
  const plan = review({
    ...prop, developmentReferences: [strength, control],
    findings: [finding(control, { state: 'independent_controlled' }), finding(strength, { value: 19, unit: 'kg' })]
  });
  assert.deepEqual(plan.priorities.map(item => [item.domain, item.developmentRating.tier]), [['strength', 1], ['movement', 2]]);
  assert.equal(plan.priorities[0].developmentRating.referenceId, 'synthetic-lower_strength');
  assert.equal(plan.priorities[1].developmentRating.referenceId, 'synthetic-single_leg_control');
  assert.equal(run(prop, strength, { value: 24, unit: 'kg' }).priorities[0].developmentRating.tier, 2);
  assert.equal(run(prop, strength, { value: 30, unit: 'kg' }).maintenanceOptions[0].developmentRating.tier, 3);
  assert.equal(run(prop, control, { state: 'not_assessed' }).deferred[0].developmentRating.reason, 'rated_observation_required');
});

test('a fictional broad-jump rubric also distinguishes a power gap from maintenance', () => {
  const power = approvedFixture(wing, 'broad_jump', {
    type:'numeric', metricId:'distance', unit:'cm', better:'higher',
    buildBoundary:200, maintainBoundary:220, uncertainty:4,
    uncertaintyBasis:'Synthetic broad-jump margin used only by this test.'
  });
  const gap = run(wing, power, { value:188, unit:'cm' });
  assert.equal(gap.priorities[0].domain,'power');
  assert.equal(gap.priorities[0].developmentRating.tier,1);
  assert(gap.sessionDraft.field[0].drillOptions.some(option=>option.id==='standing_long_jump'));
  assert.equal(run(wing, power, { value:210, unit:'cm' }).priorities[0].developmentRating.tier,2);
  assert.equal(run(wing, power, { value:230, unit:'cm' }).maintenanceOptions[0].developmentRating.tier,3);
});

test('maintenance cannot displace the two improvement slots and ties keep reviewed input order', () => {
  const speed = approvedFixture(wing, 'sprint_40m', { ...sprint, id:'synthetic-wing-speed',
    assessmentId:'sprint_40m', position:wing.position, job:wing.job, methodId:'fictional-wing-sprint',
    buildBoundary:6.1, maintainBoundary:5.8 });
  const cuts = approvedFixture(wing, 'cod_505_left', { ...sprint, id:'synthetic-wing-505',
    assessmentId:'cod_505_left', position:wing.position, job:wing.job, methodId:'fictional-wing-505',
    buildBoundary:2.7, maintainBoundary:2.4 });
  const plan = review({
    ...wing, developmentReferences:[speed, cuts, reactive], findings:[
      finding(speed, time(5.7)),
      finding(reactive, { state:'assisted' }, { limiter:'reaction' }),
      finding(cuts, time(2.82))
    ]
  });
  assert.deepEqual(plan.priorities.map(item=>item.assessmentId),['reactive_tracking','cod_505_left']);
  assert.equal(plan.maintenanceOptions[0].assessmentId,'sprint_40m');
  assert(!plan.sharedFieldSessionOrder.includes('sprint_40m'));
});

test('missing, mismatched and unsafe evidence cannot yield a rated draft', () => {
  const numeric = time(2.21);
  for (const [patch, why] of [
    [{ developmentReferences: [] }, 'approved_job_reference_required'],
    [{ developmentReferences: [{...sprint, approved:false}] }, 'approved_job_reference_required'],
    [{ developmentReferences: [sprint, {...sprint,id:'second'}] }, 'ambiguous_reference'],
    [{ developmentReferences: [{...sprint,job:'Hold inside support'}] }, 'approved_job_reference_required'],
    [{ findings:[finding(sprint,{...numeric,methodId:'unmatched'})] }, 'comparable_evidence_required'],
    [{ findings:[finding(sprint,{...numeric,evidenceId:'wrong-record'})] }, 'comparable_evidence_required'],
    [{ findings:[finding(sprint,{value:2.21,unit:'kg'})] }, 'valid_measurement_and_reference_required']
  ]) {
    const plan = run(flanker, sprint, numeric, patch);
    assert.equal(plan.deferred[0].developmentRating.reason, why);
    assert.equal(plan.priorities.length, 0);
  }
  for (const status of ['HOLD','REFER']) {
    const plan = run(flanker, sprint, numeric, { readiness:{status} });
    assert.equal(plan.priorities.length, 0);
    assert.equal(plan.maintenanceOptions.length, 0);
  }
  const stale=run(flanker,sprint,numeric,{findings:[finding(sprint,numeric,{currentEvidence:false})]});
  assert.equal(stale.deferred[0].reason,'current_reviewed_finding_required');
});
