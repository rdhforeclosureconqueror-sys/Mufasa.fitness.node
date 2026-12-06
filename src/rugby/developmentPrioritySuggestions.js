'use strict';

const { evidenceDomain } = require('./assessmentExerciseIntelligence');
const menus = require('../../data/rugby/full-xv-assessments/development-links.v1.json');
const positionJobs = require('../../public/rugby-position-jobs');

const menuByDomain = new Map(menus.links.map(menu => [menu.domain, menu]));
const label = value => value.replaceAll('_', ' ');

function directJobEvidence(record, assessmentId) {
  const { position, role } = record.context || {};
  if (!Number.isInteger(position) || !positionJobs[position] || typeof role !== 'string') return false;
  return Object.values(positionJobs[position]).flat().some(job =>
    job.assessment === assessmentId && job.job.toLowerCase() === role.trim().toLowerCase());
}

function suggestDevelopmentPriorities(evidence, savedPriorities, readiness) {
  const saved = new Set(savedPriorities.filter(item => item.evidenceCurrent)
    .flatMap(item => item.evidenceIds.map(id => `${item.domain}:${id}`)));
  const seen = new Set();
  const suggestions = [];
  const ordered = [...evidence].sort((a, b) => b.date.localeCompare(a.date) ||
    String(b.recordedAt || '').localeCompare(String(a.recordedAt || '')) ||
    b.trial - a.trial || b.id.localeCompare(a.id));
  for (const record of ordered) {
    const domain = evidenceDomain(record);
    const menu = menuByDomain.get(domain);
    if (!menu) continue;
    const assessmentId = record.protocol.candidateId || record.protocol.id;
    const key = [assessmentId, record.context?.position, record.context?.role?.trim().toLowerCase(), record.context?.side].join(':');
    const direct = directJobEvidence(record, assessmentId);
    if (seen.has(key)) continue;
    seen.add(key);
    if (saved.has(`${domain}:${record.id}`)) continue;

    const state = record.observations?.development_state;
    const supported = state === 'introduced' || state === 'assisted';
    const observations = Object.entries(record.observations || {})
      .filter(([, value]) => value === 'observed').map(([name]) => label(name));
    const reportedPain = record.pain === true || record.context?.readiness === 'pain';
    const refer = reportedPain || readiness.status === 'REFER';
    const needsSafetyReview = refer || record.pain !== false || readiness.status !== 'REVIEW_REQUIRED';
    const recordValue = record.protocol.category === 'physical' ? `${record.value} ${record.unit}`
      : observations.length ? observations.join(', ') : state ? label(state) : 'Movement observation recorded';
    const priorityType = refer ? 'needs_more_evidence'
      : domain === 'movement' && (supported || observations.length) ? 'movement_control'
      : supported ? 'technical_execution' : 'needs_more_evidence';
    const finding = refer ? `Review the safety concern before using ${record.protocol.name} for development.`
      : priorityType === 'movement_control' ? `Review movement control in ${record.protocol.name}.`
      : priorityType === 'technical_execution' ? `Review coached execution in ${record.protocol.name}.`
      : `Review the ${record.protocol.name} baseline for ${label(domain)}.`;
    const rationale = `The ${record.date} assessment recorded ${recordValue}. ` +
      (refer ? 'A reported concern requires coach review before training is considered.'
        : priorityType === 'needs_more_evidence' ? 'Confirm comparability and how this result relates to the athlete’s job before rating the gap.'
        : 'Confirm which part of the job this observation affects and whether the pattern repeats.');
    const rank = [
      Number(refer),
      Number(priorityType !== 'needs_more_evidence'),
      Number(direct)
    ];
    const reason = refer ? 'Safety review comes first.'
      : direct ? 'Direct assessment for the recorded position job.'
      : priorityType !== 'needs_more_evidence' ? 'A recorded observation points to a coaching review.'
      : 'This result needs a comparable baseline or a confirmed connection to the job.';
    suggestions.push({
      rank, date: record.date, key,
      suggestion: {
        needsSafetyReview, reason,
        context: record.context?.role || null,
        input: {
          domain, priorityType, evidenceIds: [record.id], exerciseIds: [],
          finding, rationale,
          alternative: 'Review task familiarity, setup, effort and conditions as other possible explanations.',
          retestPlan: refer ? 'Review the concern first and agree an appropriate next assessment with the coach.'
            : `${menu.retest} Agree the next comparable session with the athlete.`
        }
      }
    });
  }
  return suggestions.sort((a, b) => b.rank[0] - a.rank[0] || b.rank[1] - a.rank[1] || b.rank[2] - a.rank[2] ||
    b.date.localeCompare(a.date) || a.key.localeCompare(b.key)).map(item => item.suggestion);
}

module.exports = { suggestDevelopmentPriorities };
