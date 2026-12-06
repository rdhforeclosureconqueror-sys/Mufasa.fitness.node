'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { reviewPostCombineTemplates } = require('../src/rugby/postCombineTemplateReview');
const { profiles } = require('../data/rugby/full-xv-assessments/position-profiles.v1.json');
const library = require('../data/rugby/full-xv-assessments/post-combine-templates.v1.json');
const { getExercise } = require('../src/exercise-intelligence/exerciseCatalog');
const positionJobs = require('../public/rugby-position-jobs');
const fs = require('node:fs');
const vm = require('node:vm');

const finding = (assessmentId, overrides = {}) => ({
  assessmentId, protocolVersion: 1, evidenceId: `evidence-${assessmentId}`,
  level: 'intermediate', limiter: 'capacity', qualifiedReview: true,
  currentEvidence: true, jobLinked: true, ...overrides
});
const wing = {
  position: 11, job: 'Chase the team’s kick in the assigned lane',
  season: 'in_season', readiness: { status: 'REVIEW_REQUIRED' },
  equipment: ['dumbbell', 'barbell'],
  findings: [finding('sprint_40m'), finding('reactive_tracking', { limiter: 'reaction' }), finding('repeated_sprint')]
};
const mainId = priority => priority.gym.blocks.find(block => block.purpose === 'main').exercise.exerciseId;

test('wing gets two in-season priorities and a field-only mini-game for reacting to play', () => {
  const plan = reviewPostCombineTemplates(wing);
  assert.equal(plan.unit, 'backs');
  assert.equal(plan.state, 'template_review');
  assert.deepEqual(plan.priorities.map(item => item.domain), ['speed', 'reactive_agility']);
  const [speed, reaction] = plan.priorities;
  assert.equal(speed.route, 'field_and_gym');
  assert.equal(mainId(speed), 'dumbbell_rdl');
  assert.equal(speed.gym.workingSetTarget, 2);
  assert.equal(reaction.route, 'field');
  assert.equal(reaction.gym, undefined);
  assert.equal(reaction.field.name, 'Cover two gates');
  assert.equal(reaction.field.score.length, 2);
  assert.equal(plan.deferred[0].reason, 'in_season_priority_limit');
  assert.equal(plan.trainingAuthorized, false);
  assert.equal(plan.assignmentAuthorized, false);
});

test('forward strength uses an ordered exercise draft and coach-selected competency shapes the lift', () => {
  const prop = { ...wing, position: 1, job: 'Set the loosehead side on own scrum', season: 'off_season' };
  const requested = level => reviewPostCombineTemplates({
    ...prop, findings: [finding('lower_strength', { level })]
  }).priorities[0];
  const beginner = requested('beginner');
  assert.equal(mainId(beginner), 'bodyweight_squat');
  const intermediate = requested('intermediate');
  assert.match(intermediate.gym.emphasis, /balance and stability/);
  assert.deepEqual(intermediate.gym.blocks.map(block => block.purpose), ['preparation', 'main', 'support']);
  assert.equal(mainId(intermediate), 'dumbbell_squat_to_a_bench');
  const advanced = requested('advanced');
  assert.equal(mainId(advanced), 'barbell_deadlift');
  assert.equal(advanced.gym.workingSetTarget, null);
});

test('planned change of direction and field decision evidence use distinct review paths', () => {
  const plan = reviewPostCombineTemplates({
    ...wing, season: 'off_season',
    findings: [
      finding('cod_505_left', { limiter: 'reaction' }),
      finding('cod_505_left'),
      finding('cod_505_right'),
      finding('defence_connection', { limiter: 'decision' })
    ]
  });
  assert.deepEqual(plan.deferred.map(row => row.reason), ['reactive_assessment_required', 'priority_already_represented']);
  assert.equal(plan.priorities[0].route, 'field_and_gym');
  assert.equal(plan.priorities[1].route, 'field_coach_review');
  assert.equal(plan.priorities[1].gym, undefined);
});

test('off-season keeps coach priority order and sequences sprint work ahead of repeat efforts in a shared field session', () => {
  const findings = [finding('repeated_sprint'), finding('sprint_40m'), finding('acceleration_10m')];
  const plan = reviewPostCombineTemplates({ ...wing, season: 'off_season', findings });
  assert.deepEqual(plan.priorities.map(item => item.assessmentId), findings.map(item => item.assessmentId));
  assert.deepEqual(plan.sharedFieldSessionOrder, ['sprint_40m', 'acceleration_10m', 'repeated_sprint']);
});

test('missing, stale, unlinked and out-of-position evidence stays out of the workout draft', () => {
  const plan = reviewPostCombineTemplates({
    ...wing, findings: [
      finding('lower_strength', { currentEvidence: false }),
      finding('upper_push', { qualifiedReview: false }),
      finding('upper_pull', { jobLinked: false }),
      finding('sprint_40m', { protocolVersion: 99 }),
      finding('scrum_role')
    ]
  });
  assert.equal(plan.state, 'needs_evidence_or_template');
  assert.equal(plan.priorities.length, 0);
  assert.deepEqual(plan.deferred.map(row => row.reason), [
    ...Array(4).fill('current_reviewed_finding_required'), 'assessment_outside_position_menu'
  ]);
});

test('a readiness hold or referral returns no template', () => {
  for (const [status, expected] of [['HOLD', 'hold'], ['REFER', 'refer'], ['unknown', 'hold']]) {
    const plan = reviewPostCombineTemplates({ ...wing, readiness: { status, reason: 'fixture' } });
    assert.equal(plan.state, expected);
    assert.deepEqual(plan.priorities, []);
  }
});

test('equipment and exclusions select a compatible fallback or defer the priority', () => {
  const prop = { ...wing, position: 1, job: 'Set the loosehead side on own scrum' };
  const plan = reviewPostCombineTemplates({
    ...prop, equipment: [], findings: [finding('lower_strength'), finding('upper_pull')]
  });
  assert.equal(mainId(plan.priorities[0]), 'bodyweight_squat');
  assert.equal(plan.deferred[0].reason, 'compatible_template_required');
  const excluded = reviewPostCombineTemplates({ ...prop, findings: [finding('upper_push')], exclusions: ['push'] });
  assert.equal(excluded.priorities.length, 0);
});

test('all XV positions resolve to a unit and every seeded gym reference is canonical', () => {
  for (const profile of profiles) {
    const plan = reviewPostCombineTemplates({
      ...wing, position: profile.number, job: positionJobs[profile.number].Attack[0].job, findings: [finding('lower_strength')]
    });
    assert.equal(plan.unit, profile.unit);
    assert.equal(plan.priorities.length, 1);
  }
  for (const focus of Object.values(library.physicalTemplates)) {
    for (const { gym } of Object.values(focus)) {
      if (!gym) continue;
      for (const id of [...gym.preparation, ...Object.values(gym.main).flat(), ...(gym.support || [])]) {
        assert.equal(getExercise(id)?.exerciseId, id);
        assert.equal(getExercise(id).deprecation.deprecated, false);
      }
    }
  }
});

test('the worksheet uses a real position job and labels coach-linked physical evidence as supporting', () => {
  const plan = reviewPostCombineTemplates({ ...wing, job: 'Track and tackle a wide runner',
    findings: [finding('tackle_sequence', { limiter: 'skill' }), finding('braking_control')] });
  assert.equal(plan.phase, 'Defence');
  assert.equal(plan.jobAssessmentId, 'tackle_sequence');
  assert.equal(plan.priorities[0].assessmentRole, 'job_guide');
  assert.equal(plan.priorities[0].route, 'field_coach_review');
  assert.equal(plan.priorities[1].assessmentRole, 'coach_linked_supporting_evidence');
  assert.throws(() => reviewPostCombineTemplates({ ...wing, job: 'Set the loosehead side on own scrum' }), /listed job/);
});

test('the same position jobs still load through the browser script', () => {
  const window = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../public/rugby-position-jobs'), 'utf8'), { window });
  assert.equal(JSON.stringify(window.RugbyPositionJobs), JSON.stringify(positionJobs));
});

test('prop gets one shared gym draft with squat preparation and one loaded squat main block',()=>{
 const draft=reviewPostCombineTemplates({
  ...wing,position:1,job:'Set the loosehead side on own scrum',equipment:['dumbbell'],
  findings:[finding('overhead_squat'),finding('lower_strength')]
 });
 assert.deepEqual(draft.sessionDraft.gym.map(block=>[block.purpose,block.exercise.exerciseId]),[
  ['preparation','dead_bug'],['preparation','bodyweight_squat'],['main','dumbbell_squat_to_a_bench']
 ]);
 const squat=draft.sessionDraft.gym.find(block=>block.exercise.exerciseId==='bodyweight_squat');
 assert.deepEqual(squat.assessmentIds,['overhead_squat','lower_strength']);
 assert.equal(squat.workingSetTarget,null);
 assert.equal(draft.sessionDraft.gym.at(-1).workingSetTarget,2);
 assert.equal(draft.assignmentAuthorized,false);
});

test('full catalog matches the main pattern and equipment after the starter options are excluded',()=>{
 const draft=reviewPostCombineTemplates({
  ...wing,position:1,job:'Set the loosehead side on own scrum',equipment:['dumbbell'],
  exclusions:['bodyweight_squat','dumbbell_squat_to_a_bench'],
  findings:[finding('lower_strength')]
 });
 const priority=draft.priorities[0];
 const main=priority.gym.blocks.find(block=>block.purpose==='main');
 assert.equal(main.exercise.selectionSource,'catalog_match');
 assert.equal(main.exercise.equipment,'dumbbell');
 assert.equal(getExercise(main.exercise.exerciseId).classification.movementPattern,'squat');
 assert(priority.gym.catalogMatchCount>1);
 assert(!main.alternatives.some(option=>option.exerciseId==='dumbbell_squat_to_a_bench'));
 assert(!main.alternatives.some(option=>/jump/i.test(option.displayName)));
 const flanker=reviewPostCombineTemplates({...wing,position:6,job:'Tackle and reload',
  equipment:['barbell'],findings:[finding('acceleration_10m')]});
 assert(!flanker.priorities[0].gym.blocks.find(block=>block.purpose==='main').alternatives.some(option=>
  option.selectionSource==='catalog_match'&&/bands|chains|bench|box/i.test(option.displayName)));
});

test('no compatible technique drill still gives the coach a concrete follow-up',()=>{
 const draft=reviewPostCombineTemplates({
  ...wing,job:'Track and tackle a wide runner',
  findings:[finding('tackle_sequence',{limiter:'skill',tackleStages:['connection_wrap']})]
 });
 assert.match(draft.sessionDraft.field[0].nextAction,/supervised tackle task/);
 assert.deepEqual(draft.sessionDraft.field[0].drillOptions,[]);
 assert.equal(draft.trainingAuthorized,false);
});
