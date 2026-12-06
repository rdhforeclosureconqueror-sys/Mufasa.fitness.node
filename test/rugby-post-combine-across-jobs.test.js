'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { buildCombineJobCoverage, listCombineJobs } = require('../src/rugby/combineJobCoverage');
const { reviewPostCombineAcrossJobs: review } = require('../src/rugby/postCombineAcrossJobs');
const { protocols } = require('../data/rugby/full-xv-assessments/assessment-candidates.v1.json');
const { profiles } = require('../data/rugby/full-xv-assessments/position-profiles.v1.json');

const edge = 'Close or hold the edge on the team’s call';
const tackle = 'Track and tackle a wide runner';
const support = 'Hold width then time the support run';
const finish = 'Finish in the assigned wide channel';
const chase = 'Chase the team’s kick in the assigned lane';
const wing = { position: 11, season: 'in_season', readiness: { status: 'REVIEW_REQUIRED' },
  equipment: ['dumbbell'], fieldResources: ['cones', 'ladder'] };
function record(assessmentId, role, position = 11) {
  const candidate = protocols.find(item => item.id === assessmentId);
  return { id: assessmentId, date: '2026-12-06', context: { position, role },
    protocol: { candidateId: assessmentId, candidateVersion: 1, candidateSnapshot: candidate } };
}

function reviewInput(rows) {
  const developmentReferences = [];
  const jobFindings = rows.map(([job, assessmentId, tier, stages]) => {
    const evidenceId = `test-${assessmentId}`;
    const protocol = protocols.find(item => item.id === assessmentId);
    const methodId = `synthetic-method-${assessmentId}`;
    let rule, measurement;
    if (protocol.mode === 'physical') {
      const [{ id: metricId, unit }] = protocol.metrics;
      rule = { type: 'numeric', metricId, unit, better: 'lower', buildBoundary: 6, maintainBoundary: 5,
        uncertainty: 0.1, uncertaintyBasis: 'Fictional threshold for coverage test' };
      measurement = { unit, value: { 1: 7, 2: 5.5, 3: 4 }[tier] };
    } else {
      rule = { type: 'observation', tiers: { assisted: 1, independent_controlled: 2, independent_live: 3 } };
      measurement = { state: { 1: 'assisted', 2: 'independent_controlled', 3: 'independent_live' }[tier] };
    }
    developmentReferences.push({
      id: `fixture-${developmentReferences.length}`, version: 1, position: 11, job, assessmentId,
      protocolVersion: 1, approved: true, methodId, ...rule
    });
    return { job, finding: {
      assessmentId, evidenceId, protocolVersion: 1, qualifiedReview: true, currentEvidence: true, jobLinked: true,
      level: 'intermediate', limiter: assessmentId === 'reactive_tracking' ? 'reaction' : assessmentId === 'tackle_sequence' ? 'skill' : 'capacity',
      ...(stages ? { tackleStages: stages } : {}),
      developmentEvidence: { evidenceId, methodId, comparable: true, ...measurement }
    } };
  });
  return { ...wing, developmentReferences, jobFindings };
}

test('all XV job rows are visible and direct assessment guides resolve inside their position menus', () => {
  const all = profiles.flatMap(profile => {
    const jobs = listCombineJobs(profile.number);
    assert.equal(jobs.length, 10);
    assert.equal(jobs.filter(job => job.phase === 'Attack').length, 5);
    return jobs;
  });
  assert.equal(all.length, 150);
  assert.equal(all.filter(job => job.assessmentId).length, 142);
  assert.equal(all.filter(job => !job.assessmentId).length, 8);
});

test('shared assessment evidence does not automatically become a direct record for every job', () => {
  const [coverage] = buildCombineJobCoverage({ primary: 11 }, [
    record('attack_decision', support), record('sprint_40m', chase), record('tackle_sequence', tackle, 6)
  ]);
  assert(coverage.sharedGuides.find(group => group.assessmentId === 'attack_decision').jobs.length > 1);
  assert.equal(coverage.jobs.find(job => job.job === support).evidence[0].relationship, 'direct_job_record');
  assert.equal(coverage.jobs.find(job => job.job === finish).evidence[0].relationship, 'coach_link_required');
  assert.equal(coverage.jobs.find(job => job.job === chase).assessmentId, null);
  assert.equal(coverage.jobs.find(job => job.job === chase).evidence[0].relationship, 'coach_link_required');
  assert.deepEqual(coverage.jobs.find(job => job.job === tackle).evidence, []);
});

test('one shared reaction block plus a distinct speed block cover three jobs with two priorities', () => {
  const plan = review(reviewInput([
    [edge, 'reactive_tracking', 1], [tackle, 'reactive_tracking', 1],
    [chase, 'sprint_40m', 2],
    [edge, 'cod_505_left', 2],
    [support, 'acceleration_10m', 3]
  ]));
  assert.deepEqual(plan.priorities.map(item => item.priority.domain), ['reactive_agility', 'speed']);
  assert.deepEqual(plan.coveredJobs, [edge, tackle, chase]);
  assert.equal(plan.priorities[0].jobs.length, 2);
  assert.equal(plan.maintenance.length, 1);
  assert.equal(plan.otherOptions[0].priority.domain, 'braking_cod');
  assert.equal(plan.sessionDraft.field.filter(task => task.name === 'Cover two gates').length, 1);
  assert.equal(plan.assignmentAuthorized, false);
});

test('distinct tackle stages stay distinct and a missing rating or job claim stays in coach review', () => {
  const input = reviewInput([
    [tackle, 'tackle_sequence', 1, ['tracking']],
    [edge, 'tackle_sequence', 1, ['preparation']],
    [chase, 'sprint_40m', 2]
  ]);
  input.jobFindings.push({ ...input.jobFindings[0], job: 'Invented role' });
  input.developmentReferences.pop();
  const plan = review(input);
  assert.equal(plan.priorities.length, 2);
  assert.equal(plan.sessionDraft.field.length, 2);
  assert.notEqual(plan.sessionDraft.field[0].task, plan.sessionDraft.field[1].task);
  assert.deepEqual(plan.deferred.map(item => item.reason), ['development_rating_unavailable', 'listed_position_job_required']);
  const held = review({ ...input, readiness: { status: 'REFER' } });
  assert.equal(held.state, 'refer');
  assert.deepEqual(held.sessionDraft, { gym: [], field: [] });
});

test('conflicting ratings for a single job and assessment require a coach decision', () => {
  const input = reviewInput([[chase, 'sprint_40m', 1], [chase, 'sprint_40m', 3]]);
  input.developmentReferences.pop();
  const plan = review(input);
  assert.deepEqual(plan.priorities, []);
  assert.deepEqual(plan.maintenance, []);
  assert.deepEqual(plan.deferred, [{ job: chase, assessmentId: 'sprint_40m', reason: 'conflicting_reviewed_ratings' }]);
});
