'use strict';

const focusByTier = { 1: 'main_focus', 2: 'build', 3: 'maintain' };
const observationStates = new Set([
  'introduced', 'assisted', 'independent_controlled', 'independent_live', 'repeatable_under_pressure'
]);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const unrated = reason => ({ tier: null, focus: null, reason });

// Internal only. Build the evidence and reference from trusted review records,
// never directly from an athlete submission.
function rateDevelopmentFinding(finding, protocol, scope, references) {
  if (!protocol) return null;
  const matching = references.filter(reference => reference &&
    reference.assessmentId === protocol.id && reference.position === scope.position &&
    reference.job === scope.job);
  const observation = finding?.developmentEvidence;
  if (!matching.length && observation === undefined) return null;
  if (matching.length !== 1) return unrated(matching.length ? 'ambiguous_reference' : 'approved_job_reference_required');
  const [reference] = matching;
  if (reference.approved !== true || reference.protocolVersion !== protocol.version ||
      !nonempty(reference.id) || !Number.isInteger(reference.version) || reference.version < 1) {
    return unrated('approved_job_reference_required');
  }
  if (!observation || observation.evidenceId !== finding.evidenceId ||
      !nonempty(reference.methodId) || observation.methodId !== reference.methodId ||
      observation.comparable !== true) return unrated('comparable_evidence_required');

  function rated(tier, basis) {
    return { tier, focus: focusByTier[tier], referenceId: reference.id, referenceVersion: reference.version, basis };
  }
  if (reference.type === 'observation') {
    if (protocol.mode === 'physical' || !observationStates.has(observation.state)) return unrated('rated_observation_required');
    const tier = Object.hasOwn(reference.tiers || {}, observation.state) && reference.tiers[observation.state];
    return [1, 2, 3].includes(tier) ? rated(tier, { state: observation.state }) : unrated('rated_observation_required');
  }
  const metric = protocol.metrics.find(item => item.id === reference.metricId && item.unit === reference.unit);
  if (reference.type !== 'numeric' || !metric || observation.unit !== reference.unit ||
      (!Number.isFinite(observation.value) || observation.value < 0) || !['higher', 'lower'].includes(reference.better)) {
    return unrated('valid_measurement_and_reference_required');
  }
  const { buildBoundary, maintainBoundary, uncertainty } = reference;
  const sign = reference.better === 'higher' ? 1 : -1;
  if (![buildBoundary, maintainBoundary, uncertainty].every(Number.isFinite) || uncertainty < 0 || buildBoundary < 0 || maintainBoundary < 0 ||
      !nonempty(reference.uncertaintyBasis) || sign * (maintainBoundary - buildBoundary) <= 2 * uncertainty) {
    return unrated('valid_tier_boundaries_required');
  }
  const value = observation.value;
  if (uncertainty > 0 && [buildBoundary, maintainBoundary].some(boundary =>
    value - uncertainty <= boundary && boundary <= value + uncertainty)) {
    return unrated('near_rating_boundary');
  }
  const tier = sign * (value - maintainBoundary) >= 0 ? 3 : sign * (value - buildBoundary) >= 0 ? 2 : 1;
  return rated(tier, { value, unit: metric.unit, better: reference.better, buildBoundary, maintainBoundary, uncertainty });
}

module.exports = { rateDevelopmentFinding };
