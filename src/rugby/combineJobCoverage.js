'use strict';

const positionJobs = require('../../public/rugby-position-jobs');
const { profiles } = require('../../data/rugby/full-xv-assessments/position-profiles.v1.json');
const { protocols } = require('../../data/rugby/full-xv-assessments/assessment-candidates.v1.json');
const { evidenceDomain } = require('./assessmentExerciseIntelligence');

const profilesByNumber = new Map(profiles.map(profile => [profile.number, profile]));
const protocolsById = new Map(protocols.map(protocol => [protocol.id, protocol]));
const builtinIds = new Map(protocols.filter(protocol => protocol.liveBuiltinId)
  .map(protocol => [protocol.liveBuiltinId, protocol.id]));
const allowedAssessments = profile => new Set([...profile.assessmentIds, ...Object.values(profile.alternatives || {}).flat()]);
const normalize = value => typeof value === 'string' ? value.trim().toLowerCase() : '';

function listCombineJobs(position) {
  const profile = profilesByNumber.get(position);
  if (!profile) return [];
  const allowed = allowedAssessments(profile);
  return Object.entries(positionJobs[position]).flatMap(([phase, jobs]) =>
    jobs.map(job => ({
      ...job, phase,
      assessmentId: allowed.has(job.assessment) && protocolsById.has(job.assessment) ? job.assessment : null
    }))
  );
}

function buildCombineJobCoverage(positions, evidence) {
  const positionNumbers = [...new Set([
    positions?.primary, positions?.secondary, ...evidence.map(record => record.context?.position)
  ])].filter(position => profilesByNumber.has(position));
  const records = evidence.flatMap(record => {
    if (!evidenceDomain(record)) return [];
    const assessmentId = record.protocol.candidateId || builtinIds.get(record.protocol.id);
    if (!protocolsById.has(assessmentId)) return [];
    return [{ record, assessmentId }];
  });

  return positionNumbers.map(position => {
    const profile = profilesByNumber.get(position);
    const allowed = allowedAssessments(profile);
    const jobs = listCombineJobs(position).map(job => {
      const matches = records.flatMap(({ record, assessmentId }) => {
        if (!allowed.has(assessmentId)) return [];
        const samePosition = record.context?.position === position;
        const exactJob = samePosition && normalize(record.context?.role) === normalize(job.job);
        if (!exactJob && (assessmentId !== job.assessmentId ||
            !(samePosition || record.context?.position == null))) return [];
        return [{
          evidenceId: record.id, assessmentId, date: record.date, assessment: protocolsById.get(assessmentId).name,
          relationship: exactJob && assessmentId === job.assessmentId ? 'direct_job_record' : 'coach_link_required'
        }];
      });
      return {
        job: job.job, phase: job.phase, observe: job.observe, assessmentId: job.assessmentId,
        assessment: protocolsById.get(job.assessmentId)?.name || null, evidence: matches
      };
    });
    const byGuide = new Map();
    for (const job of jobs) {
      if (!job.assessmentId) continue;
      const group = byGuide.get(job.assessmentId) || [];
      group.push({ job: job.job, phase: job.phase });
      byGuide.set(job.assessmentId, group);
    }
    const sharedGuides = [...byGuide].filter(([, group]) => group.length > 1)
      .map(([assessmentId, group]) => ({ assessmentId, assessment: protocolsById.get(assessmentId).name, jobs: group }));
    return { position, name: profile.name, jobs, sharedGuides };
  });
}

module.exports = { buildCombineJobCoverage, listCombineJobs };
