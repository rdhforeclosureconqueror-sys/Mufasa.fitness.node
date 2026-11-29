const test=require('node:test');
const assert=require('node:assert/strict');
const {summarizeCompetency}=require('../src/rugby/competencySummary');
test('missing records never imply competency',()=>{const r=summarizeCompetency({});assert.equal(r.priorities.length,3);assert.equal(r.competencyVerified,false);assert.equal(r.automaticPrescriptionAllowed,false);});
test('pain precedes descriptive observations and blocks advancement',()=>{const r=summarizeCompetency({developmentAssessments:[{id:'a',pain:true,protocol:{id:'overhead_squat',category:'movement'},observations:{knees_collapse:'observed',heels_lift:'not_assessed'}}]});assert.equal(r.priorities[0].kind,'safety_review');assert.deepEqual(r.priorities.find(p=>p.kind==='movement_observation_review').observed,['knees_collapse']);assert.equal(r.automaticProgressionAllowed,false);});
test('confirmed measurement is not a verified competency',()=>{const r=summarizeCompetency({assessments:[{eventId:'a',measurement:{},review:'confirmed'},{eventId:'b',measurement:{},review:'unverified'}]});assert.deepEqual(r.confirmedMeasurementEvidenceIds,['a']);assert.equal(r.competencyVerified,false);});
test('stored referral takes precedence even without records',()=>{assert.equal(summarizeCompetency({readiness:{status:'REFER'}}).priorities[0].kind,'safety_review');});

test('all fifteen positions use canonical requirements without scoring',()=>{
 const profiles=require('../data/rugby/full-xv-assessments/position-profiles.v1.json').profiles;
 for(const p of profiles){const r=summarizeCompetency({positions:{primary:p.number}}).positionReviews[0];assert.equal(r.name,p.name);assert.deepEqual(r.requirements.map(x=>x.candidateId),p.assessmentIds);assert.ok(r.requirements.every(x=>x.status==='position_linked_evidence_missing'));}
});
test('position evidence cannot be transferred silently between roles',()=>{
 const r=summarizeCompetency({positions:{primary:1,secondary:2},developmentAssessments:[{id:'a',protocol:{candidateId:'scrum_role',category:'rugby_skill'},context:{position:1}}]});
 assert.deepEqual(r.positionReviews.map(p=>p.requirements.find(x=>x.candidateId==='scrum_role').status),['captured_review_required','position_linked_evidence_missing']);
});
test('registered alternatives are evidence only, not competency approval',()=>{
 const r=summarizeCompetency({positions:{primary:1},developmentAssessments:[{id:'a',protocol:{candidateId:'broad_jump',category:'physical'},context:{position:1}}]});
 assert.deepEqual(r.positionReviews[0].requirements.find(x=>x.candidateId==='cmj').evidenceIds,['a']);assert.equal(r.competencyVerified,false);
});
