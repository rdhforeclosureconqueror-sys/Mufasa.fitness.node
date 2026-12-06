'use strict';

const library = require('../../data/rugby/full-xv-assessments/post-combine-templates.v1.json');
const { protocols } = require('../../data/rugby/full-xv-assessments/assessment-candidates.v1.json');
const { profiles } = require('../../data/rugby/full-xv-assessments/position-profiles.v1.json');
const { links } = require('../../data/rugby/full-xv-assessments/development-links.v1.json');
const { getExercise, listExercises } = require('../exercise-intelligence/exerciseCatalog');
const { slug } = require('../exercise-intelligence/exerciseClassification');
const { listCombineJobs } = require('./combineJobCoverage');
const { reviewFieldDrills, tackleStages } = require('./postCombineFieldDrills');
const { assembleSessionDraft } = require('./postCombineSessionDraft');
const { rateDevelopmentFinding } = require('./postCombineDevelopmentRating');

const protocolsById = new Map(protocols.map(protocol => [protocol.id, protocol]));
const menus = new Map(links.map(menu => [menu.domain, menu]));
const ceilings = { beginner: 1, intermediate: 2, advanced: 3 };
const ballisticName = /(?:^|_)(?:jump\w*|hop\w*|bound\w*|plyometric\w*|ballistic|explosive|sprint\w*|clean\w*|snatch\w*|jerk\w*|throw\w*)(?:_|$)/i;
const supplementalKit = {
  band: /(?:^|_)bands?(?:_|$)/,
  chain: /(?:^|_)chains?(?:_|$)/,
  bench: /(?:^|_)bench(?:_|$)/,
  box: /(?:^|_)box(?:_|$)/,
  smith_machine: /(?:^|_)smith(?:_|$)/,
  suspension_trainer: /(?:^|_)(?:trx|suspension)(?:_|$)/,
  stability_ball: /(?:^|_)(?:exercise_ball|stability_ball|swiss_ball)(?:_|$)/,
  medicine_ball: /(?:^|_)medicine_ball(?:_|$)/,
  sled: /(?:^|_)sled(?:_|$)/,
  landmine: /(?:^|_)landmine(?:_|$)/,
  bosu: /(?:^|_)bosu(?:_|$)/
};
const capacityDomains = new Set([
  'acceleration', 'speed', 'braking_cod', 'power', 'strength', 'repeat_effort', 'conditioning', 'movement'
]);

function allStrings(values) {
  return Array.isArray(values) && values.every(value => typeof value === 'string' && value.trim());
}

function gymBlock(template, level, equipment, exclusions, season) {
  if (!template.gym) return null;
  function eligible(exercise) {
    if (!exercise || exercise.deprecation.deprecated) return false;
    const { exerciseId, classification } = exercise;
    const { movementPattern, difficultyScore, equipment: required, executionStyle } = classification;
    // The legacy Pushups record is classified as Other in the catalog.
    const pattern = exerciseId === 'pushups' ? 'horizontal_push' : movementPattern;
    const alias = { horizontal_push: 'push', horizontal_pull: 'pull' }[pattern];
    const labels = [exerciseId, pattern, alias, ...exercise.contraindications].filter(Boolean).map(slug);
    return equipment.has(required) && difficultyScore <= ceilings[level] && executionStyle === 'controlled' &&
      !labels.some(label => exclusions.has(label));
  }
  function option(exercise, selectionSource = 'template') {
    const { exerciseId, displayName, contentVersion, schemaVersion, classification } = exercise;
    return { exerciseId, displayName, contentVersion, schemaVersion, equipment: classification.equipment, selectionSource };
  }
  const authored = ids => ids.map(getExercise).filter(eligible).map(item => option(item));
  const { preparation, main, support = [] } = template.gym;
  const seeds = main[level].map(getExercise).filter(Boolean);
  const seededIds = new Set(seeds.map(seed => seed.exerciseId));
  const slotKey = item => {
    const { movementPattern, equipment: kit } = item.classification;
    return `${item.exerciseId === 'pushups' ? 'horizontal_push' : movementPattern}:${kit}`;
  };
  const slots = new Map([...new Set(seeds.map(slotKey))].map((key, index) => [key, index]));
  // A catalog candidate needs a matching starter slot and enough technique information to review.
  const hasBallisticName = item => ballisticName.test(item.exerciseId) || ballisticName.test(slug(item.displayName));
  const catalog = listExercises().filter(item => {
    const { movementPattern, primaryMuscles, bodyRegion } = item.classification;
    const names = [item.exerciseId, slug(item.displayName)];
    const hasRequiredKit = Object.entries(supplementalKit).every(([kit, pattern]) =>
      (equipment.has(kit) && !exclusions.has(kit)) || !names.some(name => pattern.test(name)));
    return !seededIds.has(item.exerciseId) && movementPattern !== 'other' && bodyRegion !== 'unknown' && hasRequiredKit &&
      !hasBallisticName(item) &&
      slots.has(slotKey(item)) && primaryMuscles.length && item.coaching.setup &&
      item.coaching.execution.length && eligible(item);
  }).sort((a, b) => slots.get(slotKey(a)) - slots.get(slotKey(b)) ||
    a.classification.difficultyScore - b.classification.difficultyScore || a.exerciseId.localeCompare(b.exerciseId));
  const [exercise, ...presetAlternatives] = authored(main[level]);
  const primary = exercise || (catalog.length ? option(catalog[0], 'catalog_match') : null);
  if (!primary) return null;
  const primaryPattern = getExercise(primary.exerciseId).classification.movementPattern;
  const alternatives = [...presetAlternatives, ...catalog
    .filter(item => item.exerciseId !== primary.exerciseId && item.classification.movementPattern === primaryPattern)
    .map(item => option(item, 'catalog_match'))];
  const used = new Set([primary.exerciseId]);
  const prepare = authored(preparation).find(option => !used.has(option.exerciseId));
  if (prepare) used.add(prepare.exerciseId);
  const assistance = authored(support).find(option => !used.has(option.exerciseId));
  if (assistance) used.add(assistance.exerciseId);
  return {
    emphasis: library.levels[level].gymFocus,
    blocks: [
      ...(prepare ? [{ purpose: 'preparation', exercise: prepare }] : []),
      { purpose: 'main', exercise: primary, alternatives: alternatives.filter(option => !used.has(option.exerciseId)).slice(0, 6) },
      ...(assistance ? [{ purpose: 'support', exercise: assistance }] : [])
    ],
    catalogMatchCount: catalog.length,
    workingSetTarget: season === 'in_season' ? 2 : null,
    coachSelectionRequired: true
  };
}

function chooseBlocks({ protocol, unit, job, finding, equipment, fieldResources, exclusions, season }) {
  const { domain, id } = protocol;
  const { level, limiter } = finding;
  const emphasis = library.levels[level].fieldFocus;
  if (domain === 'tackle') {
    const detail = reviewFieldDrills(domain, finding, fieldResources, exclusions);
    const taskOptions = detail.reviewedTackleStages?.map(stage => stage.label) || menus.get(domain).exerciseFamilies;
    const needsCoachTask = !detail.drillOptions?.length;
    return { route: 'field_coach_review', field: {
      emphasis, task: detail.reviewedTackleStages?.map(stage => stage.label).join(' · ') || 'Review the tackle stages',
      taskOptions: [...taskOptions], ...detail,
      ...(needsCoachTask ? { nextAction: 'Choose a supervised tackle task for the reviewed stage and repeat the same observation.' } : {})
    } };
  }
  if (domain === 'reactive_agility') {
    if (finding.trackingLimiter === 'cut_control') {
      const { name, setup, score } = library.reactiveTrackingWork.cut_control;
      return { route: 'field', field: { name, setup, score } };
    }
    return {
      route: 'field',
      field: { ...structuredClone(library.reactiveMiniGames[unit]), emphasis, ...reviewFieldDrills(domain, finding, fieldResources, exclusions) }
    };
  }
  if (limiter === 'skill' || limiter === 'decision' || !capacityDomains.has(domain)) {
    const appliesToJob = domain !== 'attack_iq' ||
      ['Hold width then time the support run', 'Run the assigned first-phase support line'].includes(job);
    return {
      route: 'field_coach_review',
      field: {
        ...(appliesToJob ? library.coachFieldTasks[domain] : undefined),
        emphasis, taskOptions: capacityDomains.has(domain) ? [] : [...(menus.get(domain)?.exerciseFamilies || [])],
        nextAction: 'Choose a field task that matches the reviewed skill or decision, then observe the same job again.'
      }
    };
  }
  const key = domain === 'strength' ? id : domain;
  const template = library.physicalTemplates[key]?.[unit];
  if (!template) return null;
  const gym = gymBlock(template, level, equipment, exclusions, season);
  const drills = reviewFieldDrills(domain, finding, fieldResources, exclusions);
  const field = template.field || drills.drillOptions ? { task: template.field || menus.get(domain).question, emphasis, ...drills } : null;
  const compatibleGym = Boolean(gym);
  if (!compatibleGym && !field) return null;
  const route = field ? (compatibleGym ? 'field_and_gym' : 'field') : 'gym';
  return { route, ...(field ? { field } : {}), ...(compatibleGym ? { gym } : {}) };
}

// Internal selection contract for a trusted coach review. A runtime adapter must
// construct these inputs from current athlete evidence and authenticated coach decisions.
function reviewPostCombineTemplates({ position, job, season, readiness, findings, equipment, fieldResources = [], exclusions = [], developmentReferences = [] } = {}) {
  const profile = profiles.find(item => item.number === position);
  if (!profile || typeof job !== 'string') throw Error('A position and reviewed job are required');
  const role = listCombineJobs(position).find(option => option.job === job.trim());
  if (!role) throw Error('Choose a listed job for this position');
  if (!['in_season', 'off_season'].includes(season)) throw Error('Explicit season required');
  if (!Array.isArray(findings) || !Array.isArray(developmentReferences) || !allStrings(equipment) || !allStrings(fieldResources) || !allStrings(exclusions)) throw Error('Invalid review inputs');

  const base = {
    version: library.version,
    position, unit: profile.unit, job: role.job, phase: role.phase,
    observedJob: role.observe, jobAssessmentId: role.assessmentId, season,
    coachApprovalRequired: true, trainingAuthorized: false, assignmentAuthorized: false
  };
  if (readiness?.status !== 'REVIEW_REQUIRED') {
    const referred = readiness?.status === 'REFER';
    return {
      ...base, state: referred ? 'refer' : 'hold',
      reason: readiness?.reason || (referred ? 'reported_referral' : 'current_readiness_required'),
      priorities: [], maintenanceOptions: [], deferred: [], sharedFieldSessionOrder: [], sessionDraft: { gym: [], field: [] }
    };
  }

  const assessmentIds = new Set([...profile.assessmentIds, ...Object.values(profile.alternatives || {}).flat()]);
  const availableEquipment = new Set(['bodyweight', ...equipment.map(slug)]);
  const restricted = new Set(exclusions.map(slug));
  const resources = new Set(fieldResources.map(slug));
  const priorities = [];
  const maintenanceOptions = [];
  const deferred = [];
  const seen = new Set();
  const ordered = findings.map((finding, index) => {
    const protocol = protocolsById.get(finding?.assessmentId);
    const rating = rateDevelopmentFinding(finding, protocol, { position, job: role.job }, developmentReferences);
    return { finding, index, protocol, rating };
  }).sort((a, b) => (a.rating?.tier ?? 3) - (b.rating?.tier ?? 3));
  for (const { index, finding, protocol, rating } of ordered) {
    const assessment = finding?.assessmentId;
    const defer = (reason, details = {}) => deferred.push({ index, assessmentId: assessment ?? null, reason, ...details });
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
    if (finding.trackingLimiter !== undefined && (assessment !== 'reactive_tracking' ||
        !Object.hasOwn(library.reactiveTrackingWork, finding.trackingLimiter))) {
      defer('valid_tracking_observation_required');
      continue;
    }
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
    if (rating && rating.tier === null) {
      defer('development_rating_unavailable', { developmentRating: rating });
      continue;
    }
    const key = domain === 'strength' ? assessment : domain;
    if (seen.has(key)) {
      defer('priority_already_represented');
      continue;
    }
    if (rating?.tier !== 3 && season === 'in_season' && priorities.length >= 2) {
      defer('in_season_priority_limit');
      continue;
    }
    const blocks = chooseBlocks({ protocol, unit: profile.unit, job: role.job, finding, equipment: availableEquipment, fieldResources: resources, exclusions: restricted, season });
    if (!blocks) {
      defer('compatible_template_required');
      continue;
    }
    seen.add(key);
    const destination = rating?.tier === 3 ? maintenanceOptions : priorities;
    if (rating?.tier === 3 && blocks.gym) blocks.gym.workingSetTarget = null;
    const tracking = library.reactiveTrackingWork[finding.trackingLimiter];
    destination.push({
      ...(rating ? { developmentRating: rating } : {}),
      domain, assessmentId: assessment, protocolVersion: protocol.version,
      assessmentRole: assessment === role.assessmentId ? 'job_guide' : 'coach_linked_supporting_evidence',
      evidenceId: finding.evidenceId, level: finding.level, ...blocks,
      ...(tracking ? { finding: tracking.finding } : {}),
      retest: tracking?.retest || menus.get(domain)?.retest || null
    });
  }
  // Preserve selection order for the coach. When speed and repeat effort share a
  // field session, keep the faster work ahead of fatiguing conditioning.
  const fieldSequence = priorities.filter(priority => priority.field);
  const endurance = new Set(['conditioning', 'repeat_effort']);
  const sharedFieldSessionOrder = [
    ...fieldSequence.filter(priority => !endurance.has(priority.domain)),
    ...fieldSequence.filter(priority => endurance.has(priority.domain))
  ].map(priority => priority.assessmentId);
  return {
    ...base, state: priorities.length ? 'template_review' : maintenanceOptions.length ? 'maintenance_review' : 'needs_evidence_or_template',
    priorities, maintenanceOptions, deferred: deferred.sort((a, b) => a.index - b.index), sharedFieldSessionOrder,
    sessionDraft: assembleSessionDraft(priorities, sharedFieldSessionOrder)
  };
}

module.exports = { reviewPostCombineTemplates };
