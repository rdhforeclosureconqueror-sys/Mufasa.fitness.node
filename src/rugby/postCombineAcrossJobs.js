'use strict';

const { listCombineJobs } = require('./combineJobCoverage');
const { reviewPostCombineTemplates } = require('./postCombineTemplateReview');
const { assembleSessionDraft } = require('./postCombineSessionDraft');

function workoutSignature(priority) {
  const { domain, gym, field } = priority;
  // Work only shares a block when the reviewed task, drills and primary lifts actually match.
  return JSON.stringify([
    domain, domain === 'strength' ? priority.assessmentId : null,
    priority.level, priority.route, priority.finding, field?.name, field?.task, field?.taskOptions,
    field?.drillOptions?.map(drill => drill.id), field?.nextAction,
    gym?.blocks.map(block => [block.purpose, block.exercise.exerciseId])
  ]);
}

function pairScore(groups, matchJob) {
  const jobs = new Set(), urgentJobs = new Set(), urgentNeeds = new Set(), directJobs = new Set(), needs = new Set();
  for (const group of groups) {
    for (const link of group.jobs) {
      jobs.add(link.job);
      const need = JSON.stringify([link.job, group.priority.domain, link.assessmentId]);
      if (link.tier === 1) {
        urgentJobs.add(link.job);
        urgentNeeds.add(need);
      }
      if (link.assessmentRole === 'job_guide') directJobs.add(link.job);
      needs.add(need);
    }
  }
  return [Number(urgentJobs.has(matchJob)), urgentJobs.size, urgentNeeds.size,
    Number(jobs.has(matchJob)), jobs.size, directJobs.size, needs.size];
}

function selectCoverage(groups, matchJob) {
  if (groups.length <= 1) return groups;
  let best = [], bestScore = [-1];
  for (const [index, first] of groups.entries()) {
    for (const second of groups.slice(index + 1)) {
      const pair = [first, second];
      const score = pairScore(pair, matchJob);
      const difference = score.findIndex((value, i) => value !== bestScore[i]);
      if (difference >= 0 && score[difference] > (bestScore[difference] ?? -1)) {
        best = pair;
        bestScore = score;
      }
    }
  }
  return best;
}

function groupWorkout(groups, job, priority) {
  const key = workoutSignature(priority);
  const tier = priority.developmentRating.tier;
  const group = groups.get(key) || { id: `${tier === 3 ? 'maintain' : 'work'}-${groups.size + 1}`, priority, tier, jobs: [] };
  if (tier < group.tier) {
    group.tier = tier;
    group.priority = priority;
  }
  const link = {
    job: job.job, phase: job.phase, tier, assessmentRole: priority.assessmentRole,
    assessmentId: priority.assessmentId, evidenceId: priority.evidenceId
  };
  if (!group.jobs.some(item => item.job === link.job && item.assessmentId === link.assessmentId &&
      item.evidenceId === link.evidenceId)) group.jobs.push(link);
  groups.set(key, group);
}

// Same-athlete evidence and job links must come from trusted coach reviews.
function reviewPostCombineAcrossJobs({ jobFindings, matchJob, ...input } = {}) {
  const jobs = listCombineJobs(input.position);
  if (!jobs.length || !Array.isArray(jobFindings)) throw Error('A position and reviewed job findings are required');
  const common = {
    position: input.position, coachApprovalRequired: true,
    trainingAuthorized: false, assignmentAuthorized: false
  };
  const held = reviewPostCombineTemplates({ ...input, job: jobs[0].job, findings: [] });
  if (held.state === 'hold' || held.state === 'refer') {
    return { ...common, state: held.state, reason: held.reason, priorities: [], maintenance: [],
      deferred: [], sessionDraft: { gym: [], field: [] } };
  }

  const improvement = new Map(), maintenance = new Map(), deferred = [];
  const reviewed = new Map();
  for (const entry of jobFindings) {
    const job = jobs.find(item => item.job === entry?.job);
    if (!job) {
      deferred.push({ job: entry?.job ?? null, reason: 'listed_position_job_required' });
      continue;
    }
    const result = reviewPostCombineTemplates({ ...input, job: job.job, findings: [entry.finding] });
    const priority = result.priorities[0] || result.maintenanceOptions[0];
    if (!priority?.developmentRating) {
      deferred.push({ job: job.job, assessmentId: entry.finding?.assessmentId ?? null,
        reason: result.deferred[0]?.reason || 'confirmed_development_rating_required' });
      continue;
    }
    const key = JSON.stringify([job.job, priority.assessmentId]);
    const entries = reviewed.get(key) || [];
    entries.push({ job, priority });
    reviewed.set(key, entries);
  }
  for (const entries of reviewed.values()) {
    const { job, priority } = entries[0];
    const tier = priority.developmentRating.tier;
    if (entries.some(entry => entry.priority.developmentRating.tier !== tier)) {
      deferred.push({ job: job.job, assessmentId: priority.assessmentId, reason: 'conflicting_reviewed_ratings' });
      continue;
    }
    for (const entry of entries) {
      groupWorkout(tier === 3 ? maintenance : improvement, entry.job, entry.priority);
    }
  }

  const matchTier = group => group.jobs.some(link => link.job === matchJob && link.tier === group.tier);
  const candidates = [...improvement.values()].sort((a, b) => a.tier - b.tier || Number(matchTier(b)) - Number(matchTier(a)));
  const priorities = selectCoverage(candidates, matchJob);
  const selected = new Set(priorities.map(group => group.id));
  // Both keys are needed when two distinct workouts share an assessment protocol.
  const blocks = priorities.map(group => ({
    ...group.priority, sessionKey: group.id,
    assessmentIds: [...new Set(group.jobs.map(link => link.assessmentId))]
  }));
  const endurance = new Set(['conditioning', 'repeat_effort']);
  const orderedField = blocks.filter(block => block.field)
    .sort((a, b) => Number(endurance.has(a.domain)) - Number(endurance.has(b.domain)));
  return {
    ...common,
    state: priorities.length ? 'template_review' : maintenance.size ? 'maintenance_review' : 'needs_evidence_or_template',
    priorities, maintenance: [...maintenance.values()],
    otherOptions: candidates.filter(group => !selected.has(group.id)), deferred,
    coveredJobs: [...new Set(priorities.flatMap(group => group.jobs.map(link => link.job)))],
    sessionDraft: assembleSessionDraft(blocks, orderedField.map(block => block.sessionKey))
  };
}

module.exports = { reviewPostCombineAcrossJobs };
