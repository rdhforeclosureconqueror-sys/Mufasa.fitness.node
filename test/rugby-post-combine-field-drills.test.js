'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { reviewPostCombineTemplates: review } = require('../src/rugby/postCombineTemplateReview');
const { getExercise } = require('../src/exercise-intelligence/exerciseCatalog');
const { drills, groups } = require('../data/rugby/full-xv-assessments/field-drills.v1.json');
const originals = require('../data/rugby/master-intelligence-v1/sources/intro-conditioning/rugby_hq_drills.json');

const finding = (assessmentId, attributes = {}) => ({
  assessmentId, protocolVersion: 1, evidenceId: `synthetic-${assessmentId}`,
  level: 'intermediate', limiter: 'capacity', currentEvidence: true, qualifiedReview: true, jobLinked: true,
  ...attributes
});
const wing = {
  position: 11, job: 'Track and tackle a wide runner',
  season: 'in_season', readiness: { status: 'REVIEW_REQUIRED' },
  equipment: [], fieldResources: ['cones', 'ladder', 'sand']
};
const flanker = { ...wing, position: 6, job: 'Tackle and reload' };
const ids = priority => (priority.field.drillOptions || []).map(drill => drill.id);

test('different reviewed tackle stages produce targeted drill options in the two position scenarios', () => {
  const run = (athlete, stages) => review({
    ...athlete, findings: [finding('tackle_sequence', { limiter: 'skill', tackleStages: stages })]
  }).priorities[0];
  const forward = run(flanker, ['finish_reload']);
  const back = run(wing, ['tracking', 'preparation']);
  assert.deepEqual(forward.field.taskOptions, ['Finish/reload']);
  assert.deepEqual(ids(forward), ['approach_brake_reload', 'bear_crawl', 'rugby_burpee']);
  assert.deepEqual(back.field.taskOptions, ['Tracking', 'Preparation/foot placement']);
  assert.deepEqual(ids(back), [
    'attacker_led_tracking', 'ladder_in_in_out_out', 'ladder_lateral_two_in', 'sand_ladder',
    'approach_brake_reload', 'single_leg_squat', 'single_leg_hop_to_balance', 'side_standing_long_jump'
  ]);
  assert.equal(forward.route, 'field_coach_review');
  assert.equal(back.route, 'field_coach_review');
  assert.equal(run(wing, ['connection_wrap']).field.drillOptions, undefined);
});

test('ladder footwork supports reactive play while the primary drill and retest still require an external cue', () => {
  const plan = review({
    ...wing, findings: [finding('reactive_tracking', { limiter: 'reaction' }), finding('cod_505_left'), finding('sprint_40m')]
  });
  const [reactive, planned] = plan.priorities;
  assert.equal(reactive.field.name, 'Cover two gates');
  assert(reactive.field.drillOptions.every(drill => drill.focus === 'footwork'));
  assert.equal(planned.field.task, 'Decelerate and cut into a known cover lane');
  assert.deepEqual(ids(planned).slice(0, 2), ['cone_brake_cut_exit', 'sand_cone_cod']);
  assert.equal(plan.deferred[0].reason, 'in_season_priority_limit');
  assert.equal(plan.trainingAuthorized, false);
});

test('a surface or resistance option requires explicitly available resources and suitable level', () => {
  const run = (fieldResources, level, exclusions = []) => review({
    ...flanker, fieldResources, exclusions,
    findings: [finding('tackle_sequence', { limiter: 'skill', level, tackleStages: ['force_application'] })]
  }).priorities[0];
  assert.deepEqual(ids(run([], 'intermediate')), ['standing_long_jump', 'bear_crawl']);
  assert.deepEqual(ids(run(['gentle_slope', 'weighted_vest'], 'intermediate')),
    ['standing_long_jump', 'bear_crawl', 'incline_bear_crawl']);
  const advanced = ids(run(['gentle_slope', 'weighted_vest'], 'advanced'));
  assert(advanced.includes('weighted_bear_crawl') && advanced.includes('incline_bear_crawl'));
  assert(advanced.includes('single_leg_broad_jump'));
  assert(!ids(run(['weighted_vest'], 'advanced', ['crawl'])).some(id => id.includes('crawl')));
  assert(!ids(run(['weighted_vest'], 'advanced', ['weighted_vest'])).includes('weighted_bear_crawl'));
  assert(!ids(run(['gentle_slope'], 'advanced', ['jump'])).some(id => id.includes('jump')));
  assert.equal(drills.weighted_bear_crawl.progressionFrom, 'bear_crawl');
});

test('no inferred tackle stage, unsupported stage labels, or readiness bypass', () => {
  const general = review({ ...wing, findings: [finding('tackle_sequence', { limiter: 'skill' })] });
  assert.equal(general.priorities[0].field.taskOptions.length, 5);
  assert.equal(general.priorities[0].field.drillOptions, undefined);
  const invalid = review({ ...wing, findings: [finding('tackle_sequence', { tackleStages: ['made_up'] })] });
  assert.equal(invalid.deferred[0].reason, 'valid_tackle_stages_required');
  const hold = review({ ...wing, readiness: { status: 'HOLD' }, findings: [finding('tackle_sequence', { tackleStages: ['tracking'] })] });
  assert.deepEqual(hold.priorities, []);
});

test('drill references, progression links, original sand identities and GIF filenames resolve', () => {
  assert.equal(Object.keys(drills).length, 22);
  for (const id of Object.values(groups).flat()) assert(drills[id], id);
  for (const [id, drill] of Object.entries(drills)) {
    assert.equal(drill.gifFilename, `${id}.gif`);
    if (drill.progressionFrom) assert(drills[drill.progressionFrom], drill.progressionFrom);
    if (drill.exerciseId) assert.equal(getExercise(drill.exerciseId)?.exerciseId, drill.exerciseId);
    if (drill.sourceDrillId) assert(originals.some(source => source.id === drill.sourceDrillId), id);
  }
  assert.equal(drills.single_leg_lateral_bound_to_balance.progressionFrom, 'side_standing_long_jump');
  assert.equal(drills.burpee_tuck_jump.progressionFrom, 'rugby_burpee');
});

test('the shared wing session shows overlapping ladder drills once and retains both assessment links',()=>{
 const draft=review({...wing,findings:[
  finding('tackle_sequence',{limiter:'skill',tackleStages:['tracking','preparation']}),
  finding('reactive_tracking',{limiter:'reaction'})
 ]});
 const options=draft.sessionDraft.field.flatMap(part=>part.drillOptions);
 assert.equal(new Set(options.map(item=>item.id)).size,options.length);
 assert.deepEqual(options.find(item=>item.id==='sand_ladder').assessmentIds,['tackle_sequence','reactive_tracking']);
 assert.equal(draft.sessionDraft.field[1].name,'Cover two gates');
});
