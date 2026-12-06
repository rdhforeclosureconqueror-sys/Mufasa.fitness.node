'use strict';

const library = require('../../data/rugby/full-xv-assessments/post-combine-templates.v1.json');
const { protocols } = require('../../data/rugby/full-xv-assessments/assessment-candidates.v1.json');
const { profiles } = require('../../data/rugby/full-xv-assessments/position-profiles.v1.json');
const { links } = require('../../data/rugby/full-xv-assessments/development-links.v1.json');
const { getExercise } = require('../exercise-intelligence/exerciseCatalog');
const { slug } = require('../exercise-intelligence/exerciseClassification');
const positionJobs = require('../../public/rugby-position-jobs');
const { reviewFieldDrills, tackleStages } = require('./postCombineFieldDrills');

const protocolsById = new Map(protocols.map(protocol => [protocol.id, protocol]));
const menus = new Map(links.map(menu => [menu.domain, menu]));
const ceilings = { beginner: 1, intermediate: 2, advanced: 3 };
const capacityDomains = new Set([
  'acceleration', 'speed', 'braking_cod', 'power', 'strength', 'repeat_effort', 'conditioning', 'movement'
]);

function allStrings(values) {
  return Array.isArray(values) && values.every(value => typeof value === 'string' && value.trim());
}

function gymBlock(template, level, equipment, exclusions, season) {
  if (!template.gym) return null;
  function eligible(ids) {
    return ids.flatMap(id => {
      const exercise = getExercise(id);
      if (!exercise || exercise.deprecation.deprecated) return [];
      const { classification } = exercise;
      const { movementPattern, difficultyScore, equipment: required } = classification;
      // The legacy Pushups record is classified as Other in the catalog.
      const pattern = id === 'pushups' ? 'horizontal_push' : movementPattern;
      const alias = { horizontal_push: 'push', horizontal_pull: 'pull' }[pattern];
      const labels = [id, pattern, alias, ...exercise.contraindications].filter(Boolean).map(slug);
      if (!equipment.has(required) || difficultyScore > ceilings[level] || labels.some(label => exclusions.has(label))) return [];
      return [{
        exerciseId: id,
        displayName: exercise.displayName,
        contentVersion: exercise.contentVersion,
        schemaVersion: exercise.schemaVersion,
        equipment: required
      }];
    });
  }
  const { preparation, main, support = [] } = template.gym;
  const [exercise, ...alternatives] = eligible(main[level]);
  if (!exercise) return null;
  const used = new Set([exercise.exerciseId]);
  const prepare = eligible(preparation).find(option => !used.has(option.exerciseId));
  if (prepare) used.add(prepare.exerciseId);
  const assistance = eligible(support).find(option => !used.has(option.exerciseId));
  if (assistance) used.add(assistance.exerciseId);
  return {
    emphasis: library.levels[level].gymFocus,
    blocks: [
      ...(prepare ? [{ purpose: 'preparation', exercise: prepare }] : []),
      { purpose: 'main', exercise, alternatives: alternatives.filter(option => !used.has(option.exerciseId)) },
      ...(assistance ? [{ purpose: 'support', exercise: assistance }] : [])
    ],
    workingSetTarget: season === 'in_season' ? 2 : null,
    coachSelectionRequired: true
  };
}

function chooseBlocks({ protocol, unit, finding, equipment, fieldResources, exclusions, season }) {
  const { domain, id } = protocol;
  const { level, limiter } = finding;
  const emphasis = library.levels[level].fieldFocus;
  if (domain === 'tackle') {
    const detail = reviewFieldDrills(domain, finding, fieldResources, exclusions);
    const taskOptions = detail.reviewedTackleStages?.map(stage => stage.label) || menus.get(domain).exerciseFamilies;
    return { route: 'field_coach_review', field: { emphasis, taskOptions: [...taskOptions], ...detail } };
  }
  if (domain === 'reactive_agility') {
    return {
      route: 'field',
      field: { ...structuredClone(library.reactiveMiniGames[unit]), emphasis, ...reviewFieldDrills(domain, finding, fieldResources, exclusions) }
    };
  }
  if (limiter === 'skill' || limiter === 'decision' || !capacityDomains.has(domain)) {
    return {
      route: 'field_coach_review',
      field: { emphasis, taskOptions: capacityDomains.has(domain) ? [] : [...(menus.get(domain)?.exerciseFamilies || [])] }
    };
  }
  const key = domain === 'strength' ? id : domain;
  const template = library.physicalTemplates[key]?.[unit];
  if (!template) return null;
  const gym = gymBlock(template, level, equipment, exclusions, season);
  const drills = reviewFieldDrills(domain, finding, fieldResources, exclusions);
  const field = template.field || drills.drillOptions ? { ...(template.field ? { task: template.field } : {}), emphasis, ...drills } : null;
  const compatibleGym = Boolean(gym);
  if (!compatibleGym && !field) return null;
  const route = field ? (compatibleGym ? 'field_and_gym' : 'field') : 'gym';
  return { route, ...(field ? { field } : {}), ...(compatibleGym ? { gym } : {}) };
}

// Internal selection contract for a trusted coach review. A runtime adapter must
// construct these inputs from current athlete evidence and authenticated coach decisions.
function reviewPostCombineTemplates({ position, job, season, readiness, findings, equipment, fieldResources = [], exclusions = [] } = {}) {
  const profile = profiles.find(item => item.number === position);
  if (!profile || typeof job !== 'string') throw Error('A position and reviewed job are required');
  const role = Object.entries(positionJobs[position]).flatMap(([phase, jobs]) =>
    jobs.filter(option => option.job === job.trim()).map(option => ({ ...option, phase }))
  )[0];
  if (!role) throw Error('Choose a listed job for this position');
  if (!['in_season', 'off_season'].includes(season)) throw Error('Explicit season required');
  if (!Array.isArray(findings) || !allStrings(equipment) || !allStrings(fieldResources) || !allStrings(exclusions)) throw Error('Invalid review inputs');

  const base = {
    version: library.version,
    position, unit: profile.unit, job: role.job, phase: role.phase,
    observedJob: role.observe, jobAssessmentId: role.assessment, season,
    coachApprovalRequired: true, trainingAuthorized: false, assignmentAuthorized: false
  };
  if (readiness?.status !== 'REVIEW_REQUIRED') {
    const referred = readiness?.status === 'REFER';
    return {
      ...base, state: referred ? 'refer' : 'hold',
      reason: readiness?.reason || (referred ? 'reported_referral' : 'current_readiness_required'),
      priorities: [], deferred: [], sharedFieldSessionOrder: []
    };
  }

  const assessmentIds = new Set([...profile.assessmentIds, ...Object.values(profile.alternatives || {}).flat()]);
  const availableEquipment = new Set(['bodyweight', ...equipment.map(slug)]);
  const restricted = new Set(exclusions.map(slug));
  const resources = new Set(fieldResources.map(slug));
  const priorities = [];
  const deferred = [];
  const seen = new Set();
  for (const [index, finding] of findings.entries()) {
    const assessment = finding?.assessmentId;
    const protocol = protocolsById.get(assessment);
    const defer = reason => deferred.push({ index, assessmentId: assessment ?? null, reason });
    if (!protocol || !assessmentIds.has(assessment)) {
      defer('assessment_outside_position_menu');
      continue;
    }
    if (finding.qualifiedReview !== true || finding.currentEvidence !== true || finding.jobLinked !== true ||
        typeof finding.evidenceId !== 'string' || !finding.evidenceId.trim() ||
        finding.protocolVersion !== protocol.version || !Object.hasOwn(ceilings, finding.level) ||
        !['capacity', 'reaction', 'skill', 'decision'].includes(finding.limiter)) {
      defer('current_reviewed_finding_required');
      continue;
    }
    const domain = protocol.domain;
    if (finding.tackleStages !== undefined &&
        (domain !== 'tackle' || !Array.isArray(finding.tackleStages) ||
          new Set(finding.tackleStages).size !== finding.tackleStages.length ||
          finding.tackleStages.some(stage => typeof stage !== 'string' || !Object.hasOwn(tackleStages, stage)))) {
      defer('valid_tackle_stages_required');
      continue;
    }
    // A planned movement result alone cannot establish a read-and-react gap.
    if (finding.limiter === 'reaction' && domain !== 'reactive_agility') {
      defer('reactive_assessment_required');
      continue;
    }
    if (finding.limiter === 'decision' && capacityDomains.has(domain)) {
      defer('field_decision_evidence_required');
      continue;
    }
    const key = domain === 'strength' ? assessment : domain;
    if (seen.has(key)) {
      defer('priority_already_represented');
      continue;
    }
    if (season === 'in_season' && priorities.length >= 2) {
      defer('in_season_priority_limit');
      continue;
    }
    const blocks = chooseBlocks({ protocol, unit: profile.unit, finding, equipment: availableEquipment, fieldResources: resources, exclusions: restricted, season });
    if (!blocks) {
      defer('compatible_template_required');
      continue;
    }
    seen.add(key);
    priorities.push({
      domain, assessmentId: assessment, protocolVersion: protocol.version,
      assessmentRole: assessment === role.assessment ? 'job_guide' : 'coach_linked_supporting_evidence',
      evidenceId: finding.evidenceId, level: finding.level, ...blocks,
      retest: menus.get(domain)?.retest || null
    });
  }
  // Preserve selection order for the coach. When speed and repeat effort share a
  // field session, keep the faster work ahead of fatiguing conditioning.
  const fieldSequence = priorities.filter(priority => priority.field);
  const endurance = new Set(['conditioning', 'repeat_effort']);
  return {
    ...base, state: priorities.length ? 'template_review' : 'needs_evidence_or_template',
    priorities, deferred,
    sharedFieldSessionOrder: [
      ...fieldSequence.filter(priority => !endurance.has(priority.domain)),
      ...fieldSequence.filter(priority => endurance.has(priority.domain))
    ].map(priority => priority.assessmentId)
  };
}

module.exports = { reviewPostCombineTemplates };
