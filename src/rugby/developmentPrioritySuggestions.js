'use strict';

const { evidenceDomain } = require('./assessmentExerciseIntelligence');
const menus = require('../../data/rugby/full-xv-assessments/development-links.v1.json');

const menuByDomain = new Map(menus.links.map(menu => [menu.domain, menu]));
const label = value => value.replaceAll('_', ' ');

function suggestDevelopmentPriorities(evidence, savedPriorities, readiness) {
  const saved = new Set(savedPriorities.filter(item => item.evidenceCurrent)
    .flatMap(item => item.evidenceIds.map(id => `${item.domain}:${id}`)));
  const seen = new Set();
  const suggestions = [];
  const ordered = [...evidence].sort((a, b) => b.date.localeCompare(a.date) ||
    b.trial - a.trial || b.id.localeCompare(a.id));
  for (const record of ordered) {
    const domain = evidenceDomain(record);
    const menu = menuByDomain.get(domain);
    if (!menu) continue;
    const key = [record.protocol.candidateId || record.protocol.id, record.context?.position, record.context?.side].join(':');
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
    suggestions.push({
      needsSafetyReview,
      context: record.context?.role || null,
      input: {
        domain, priorityType, evidenceIds: [record.id], exerciseIds: [],
        finding, rationale,
        alternative: 'Review task familiarity, setup, effort and conditions as other possible explanations.',
        retestPlan: refer ? 'Review the concern first and agree an appropriate next assessment with the coach.'
          : `${menu.retest} Agree the next comparable session with the athlete.`
      }
    });
  }
  return suggestions.sort((a, b) => Number(b.needsSafetyReview) - Number(a.needsSafetyReview) ||
    Number(a.input.priorityType === 'needs_more_evidence') - Number(b.input.priorityType === 'needs_more_evidence'));
}

module.exports = { suggestDevelopmentPriorities };
