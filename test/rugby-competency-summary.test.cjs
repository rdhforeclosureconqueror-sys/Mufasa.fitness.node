const test=require('node:test');
const assert=require('node:assert/strict');
const {summarizeCompetency}=require('../src/rugby/competencySummary');
test('missing records never imply competency',()=>{const r=summarizeCompetency({});assert.equal(r.priorities.length,3);assert.equal(r.competencyVerified,false);assert.equal(r.automaticPrescriptionAllowed,false);});
test('pain precedes descriptive observations and blocks advancement',()=>{const r=summarizeCompetency({developmentAssessments:[{id:'a',pain:true,protocol:{id:'overhead_squat',category:'movement'},observations:{knees_collapse:'observed',heels_lift:'not_assessed'}}]});assert.equal(r.priorities[0].kind,'safety_review');assert.deepEqual(r.priorities.find(p=>p.kind==='movement_observation_review').observed,['knees_collapse']);assert.equal(r.automaticProgressionAllowed,false);});
test('confirmed measurement is not a verified competency',()=>{const r=summarizeCompetency({assessments:[{eventId:'a',measurement:{},review:'confirmed'},{eventId:'b',measurement:{},review:'unverified'}]});assert.deepEqual(r.confirmedMeasurementEvidenceIds,['a']);assert.equal(r.competencyVerified,false);});
test('stored referral takes precedence even without records',()=>{assert.equal(summarizeCompetency({readiness:{status:'REFER'}}).priorities[0].kind,'safety_review');});
