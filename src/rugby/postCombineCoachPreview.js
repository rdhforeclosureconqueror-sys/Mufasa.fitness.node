'use strict';

const reference = require('../../data/rugby/full-xv-assessments/post-combine-observation-reference.v1.json');
const { protocols, sources } = require('../../data/rugby/full-xv-assessments/assessment-candidates.v1.json');
const { evidenceDomain } = require('./assessmentExerciseIntelligence');
const { reviewPostCombineAcrossJobs } = require('./postCombineAcrossJobs');

const byProtocol = new Map(protocols.map(protocol => [protocol.id, protocol]));
const bySource = new Map([...sources, ...reference.sources].map(source => [source.id, source]));
const fieldEnvironments = new Set(['field', 'training', 'match']);
const domainLimiters = { reactive_agility: 'reaction', movement: 'capacity', braking_cod: 'capacity' };
const normalize = value => value?.trim().toLowerCase();

function previewPosition(coverage, records, readiness, matchJob) {
  const jobFindings = [], developmentReferences = [], followUps = [];
  const proof = new Map(), seen = new Set();
  for (const record of records) {
    const context = record.context;
    if (context?.position !== coverage.position || !evidenceDomain(record)) continue;
    const job = coverage.jobs.find(job => normalize(context.role) === normalize(job.job));
    const protocol = byProtocol.get(record.protocol.candidateId);
    if (!job || !protocol) continue;
    const { id: assessmentId, name, version: protocolVersion } = protocol;
    const key = JSON.stringify([job.job, assessmentId]);
    if (seen.has(key)) continue;
    seen.add(key);
    const supporting = reference.supportingLinks.find(link => link.assessmentId === assessmentId &&
      link.positions.includes(coverage.position) && link.jobs.includes(job.job));
    const followUp = (reason, extra = {}) => followUps.push({ job: job.job, assessment: name, evidenceId: record.id, reason, ...extra });
    if (record.pain !== false || !['normal', 'fresh'].includes(context.readiness)) {
      followUp('Review readiness and pain before using this finding.');
      continue;
    }
    if (job.assessmentId !== assessmentId && !supporting) {
      followUp('Confirm how this assessment relates to the job.');
      continue;
    }
    if (protocol.mode === 'physical') {
      followUp('Keep this result as a baseline until there is a supported rating reference for the job and test setup.', {
        mayChangeOrder: true, measurement: record.value, unit: record.unit
      });
      continue;
    }
    if (record.source !== 'admin_recorded' || !record.protocol.localProcedureReview?.actorId ||
        !record.protocol.localProcedureReview.note || !record.protocol.id) {
      followUp('Use a coach-recorded observation under the registered procedure.');
      continue;
    }
    const state = record.observations?.development_state;
    const acceptedPressure = Object.hasOwn(reference.requiredPressure, state) ? reference.requiredPressure[state] : [];
    if (!acceptedPressure.includes(context.pressure) || !fieldEnvironments.has(context.environment)) {
      followUp('Observe the job on the field with recorded practice pressure before rating it.');
      continue;
    }
    if (protocol.contact && (context.supervision !== 'qualified_reported' ||
        context.prerequisites !== 'demonstrated' || !['controlled', 'live'].includes(context.contactLevel) ||
        (reference.tiers[state] === 3 && context.contactLevel !== 'live'))) {
      followUp('Review supervised contact and prerequisites before rating this job.');
      continue;
    }
    const methodId = record.protocol.id;
    const evidenceId = record.id;
    const trackingLimiter = assessmentId === 'reactive_tracking' &&
      ['late_read', 'cut_control'].includes(context.trackingLimiter) && reference.tiers[state] < 3 ? context.trackingLimiter : undefined;
    if (assessmentId === 'reactive_tracking' && !trackingLimiter && reference.tiers[state] < 3) {
      followUp('During the next tracking drill, record the first choice and the ability to control the cut separately.', { mayChangeOrder: true });
    }
    developmentReferences.push({
      id: reference.id, version: reference.version, approved: true, type: 'observation',
      position: coverage.position, job: job.job, assessmentId, protocolVersion, methodId, tiers: reference.tiers
    });
    jobFindings.push({ job: job.job, finding: {
      assessmentId, protocolVersion, evidenceId, currentEvidence: true, qualifiedReview: true, jobLinked: true,
      level: 'beginner', limiter: domainLimiters[protocol.domain] || 'skill',
      ...(trackingLimiter ? { trackingLimiter } : {}),
      developmentEvidence: { evidenceId, methodId, state, comparable: true }
    } });
    proof.set(evidenceId, {
      assessment: name, date: record.date, method: record.protocol.localProcedureReview.note, state,
      scope: supporting?.scope || job.observe, rubric: reference.authority,
      sources: [...new Set([...protocol.sourceIds, ...(supporting?.sourceIds || [])])].map(id => bySource.get(id)).filter(Boolean)
    });
  }
  const draft = reviewPostCombineAcrossJobs({
    position: coverage.position, season: 'in_season', readiness, equipment: [],
    jobFindings, developmentReferences, matchJob
  });
  const attachProof = group => ({
    ...group,
    jobs: group.jobs.map(link => ({ ...link, ...proof.get(link.evidenceId) }))
  });
  return {
    position: coverage.position, name: coverage.name, state: draft.state, reason: draft.reason, matchJob,
    priorities: draft.priorities.map(attachProof), maintenance: draft.maintenance.map(attachProof),
    otherOptions: (draft.otherOptions || []).map(attachProof), followUps,
    unresolved: draft.deferred.map(item => ({
      job: item.job, assessment: byProtocol.get(item.assessmentId)?.name || 'Assessment',
      reason: item.reason
    })),
    trainingAuthorized: false
  };
}

function buildPostCombineCoachPreview(coverage, evidence, readiness, match = {}) {
  const ordered = [...evidence].sort((a, b) => b.date.localeCompare(a.date) ||
    String(b.recordedAt || '').localeCompare(String(a.recordedAt || '')) || b.trial - a.trial);
  return coverage.map(position => {
    const matchJob = match.position === position.position && position.jobs.some(job => job.job === match.job) ? match.job : null;
    return previewPosition(position, ordered, readiness, matchJob);
  });
}

module.exports = { buildPostCombineCoachPreview };
