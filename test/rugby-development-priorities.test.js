'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {createUserStore}=require('../src/repositories/userStore');
const {createAuthorizationResolver,parseAuthorizationConfig}=require('../src/lib/authorization');
const {createAssessmentCapture}=require('../src/rugby/assessmentCapture');
const {createDevelopmentPriorityService}=require('../src/rugby/developmentPriorityService');
const {installRugbyDevelopmentPriorityRoutes}=require('../src/routes/rugbyDevelopmentPriorityRoutes');
const admin={userId:'owner',email:'owner@example.test',provider:'firebase',providerVerified:true};
function fixture(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'development-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const userStore=createUserStore({userDir:dir});userStore.ensureDirs();userStore.saveUser({userId:'athlete',rugbyAssessments:[{id:'old-pilot'}]});userStore.saveUser({userId:'other'});const options={userStore,authorizationResolver:createAuthorizationResolver(parseAuthorizationConfig({ADMIN_EMAILS:admin.email})),now:()=>'2026-11-28T12:00:00.000Z'};const capture=createAssessmentCapture(options),service=createDevelopmentPriorityService(options);const record=capture.adminRecord(admin,'athlete',{requestId:randomUUID(),protocolId:'sprint_10m',date:'2026-11-27',trial:1,value:2.1,pain:false,setupNotes:'Electronic timing, dry grass, standing start.'});const input=()=>({requestId:randomUUID(),domain:'acceleration',priorityType:'needs_more_evidence',evidenceIds:[record.id],exerciseIds:['front_squat'],finding:'Review acceleration technique.',rationale:'A single trial needs repeated timing and technical observation.',alternative:'Surface and start may explain differences.',retestPlan:'Repeat the same electronic timing on dry grass next week.'});return {service,capture,userStore,record,input,options};}
test('priority persists pinned evidence and catalog references without prescribing or altering legacy data',t=>{const f=fixture(t),saved=f.service.save(admin,'athlete',f.input());const recreated=createDevelopmentPriorityService(f.options),view=recreated.view(admin,'athlete');assert.equal(view.priorities[0].id,saved.id);assert.equal(saved.evidenceSnapshots[0].value,2.1);assert.equal(saved.exerciseOptions[0].exerciseId,'front_squat');assert.ok(saved.exerciseOptions[0].contentVersion);assert.equal(saved.exerciseOptions[0].guidance,undefined);assert.equal(saved.trainingAuthorized,false);assert.equal(saved.stageChangeAuthorized,false);assert.equal(saved.independentVerificationGranted,false);assert.equal(f.userStore.loadUser('athlete').rugbyAssessments[0].id,'old-pilot');assert.equal(f.userStore.loadUser('athlete').rugbyProgram,undefined);});
test('canonical admin required for read and write; fake sessions and member claims rejected',t=>{const f=fixture(t);for(const auth of [null,{...admin,providerVerified:false},{...admin,provider:'pilot_bypass'},{...admin,identityClass:'pilot_bypass'},{userId:'athlete',provider:'firebase',providerVerified:true,role:'admin'}]){assert.throws(()=>f.service.view(auth,'athlete'),/Admin required/);assert.throws(()=>f.service.save(auth,'athlete',f.input()),/Admin required/);}assert.throws(()=>f.service.view(admin,'missing'),/unavailable/);});
test('only current same-athlete evidence can support a priority; no empty or legacy references',t=>{const f=fixture(t);for(const evidenceIds of [[],['old-pilot'],[f.record.id,f.record.id]])assert.throws(()=>f.service.save(admin,'athlete',{...f.input(),evidenceIds}));assert.throws(()=>f.service.save(admin,'other',f.input()),/unavailable or superseded/);});
test('validation rejects forged authority, wrong catalog/domain options and incomplete reasoning',t=>{const f=fixture(t);for(const patch of [{trainingAuthorized:true},{requestId:'bad'},{domain:'fake'},{priorityType:'automatic'},{finding:''},{rationale:''},{alternative:''},{retestPlan:''},{exerciseIds:['bench_press']},{exerciseIds:['Front Squat']},{exerciseIds:['front_squat','front_squat']}])assert.throws(()=>f.service.save(admin,'athlete',{...f.input(),...patch}));assert.equal(f.service.view(admin,'athlete').priorities.length,0);});
test('idempotent retry preserves one record and rejects changed payload',t=>{const f=fixture(t),input=f.input(),saved=f.service.save(admin,'athlete',input);assert.equal(f.service.save(admin,'athlete',input).id,saved.id);assert.throws(()=>f.service.save(admin,'athlete',{...input,finding:'Changed question'}),/already used/);assert.equal(f.service.view(admin,'athlete').priorities.length,1);});
test('evidence correction marks priority for re-review while preserving its original snapshot',t=>{const f=fixture(t);f.service.save(admin,'athlete',f.input());const replacement=f.capture.adminRecord(admin,'athlete',{requestId:randomUUID(),protocolId:'sprint_10m',date:'2026-11-27',trial:1,value:2.3,pain:false,setupNotes:'Corrected transcription of electronic timing.',supersedes:f.record.id});const view=f.service.view(admin,'athlete');assert.equal(view.evidence[0].id,replacement.id);assert.equal(view.priorities[0].evidenceCurrent,false);assert.equal(view.priorities[0].currentReviewState,'needs_re_review');assert.equal(view.priorities[0].evidenceSnapshots[0].value,2.1);assert.throws(()=>f.service.save(admin,'athlete',f.input()),/superseded/);});
test('pain and missing readiness remain visible; unknown pain is not treated as clear',t=>{const f=fixture(t);f.userStore.updateUser('athlete',user=>{user.rugbyAssessmentRecords[0].pain=true;return user;});let view=f.service.view(admin,'athlete');assert.ok(view.reasons.some(reason=>reason.includes('reports pain')));assert.ok(view.reasons.some(reason=>reason.includes('Current readiness')));f.userStore.updateUser('athlete',user=>{user.rugbyAssessmentRecords[0].pain=null;return user;});view=f.service.view(admin,'athlete');assert.ok(view.reasons.some(reason=>reason.includes('unknown pain')));assert.equal(view.trainingAuthorized,false);});
test('drill-family menu without canonical exercises saves a question without inventing a dose',t=>{const f=fixture(t),domain=f.service.view(admin,'athlete').domains.find(item=>!item.exerciseOptions.length);const saved=f.service.save(admin,'athlete',{...f.input(),domain:domain.domain,exerciseIds:[]});assert.deepEqual(saved.exerciseOptions,[]);assert.equal(saved.automaticPrescription,false);});
test('routes install auth and rate limiting, no-store, and sanitize unexpected errors',()=>{const routes=[];const auth=()=>{},limit=()=>{};installRugbyDevelopmentPriorityRoutes({app:{get:(...args)=>routes.push(args),post:(...args)=>routes.push(args)},requireAuth:auth,writeLimit:limit,service:{view(){throw Error('sensitive');}}});assert.equal(routes[0][1],auth);assert.equal(routes[1][2],limit);let code,body,cache;routes[0].at(-1)({params:{athleteId:'a'}},{set:(k,v)=>{cache=v;},status(value){code=value;return this;},json(value){body=value;}});assert.equal(code,500);assert.equal(cache,'private, no-store');assert.equal(body.error.message,'Development review unavailable');});

test('unrelated evidence cannot save exercise justification, but can preserve an investigation question',t=>{const f=fixture(t);assert.throws(()=>f.service.save(admin,'athlete',{...f.input(),domain:'strength',exerciseIds:['bench_press']}),/selected development domain/);assert.equal(f.service.view(admin,'athlete').priorities.length,0);const saved=f.service.save(admin,'athlete',{...f.input(),domain:'strength',exerciseIds:[]});const review=f.service.view(admin,'athlete').priorities.find(p=>p.id===saved.id).exerciseIntelligence;assert.equal(review.evidenceSupportsDomain,false);assert.equal(review.decision,'HOLD');});
test('current readiness is re-evaluated without mutating the saved trace',t=>{const f=fixture(t),saved=f.service.save(admin,'athlete',f.input());f.userStore.updateUser('athlete',user=>{user.rugbyCheckins=[{date:'2026-11-28',readiness:'pain',injuryConcern:false,teamHighLoad:false}];return user;});const p=f.service.view(admin,'athlete').priorities[0];assert.equal(p.exerciseIntelligence.decision,'REFER');assert.equal(p.exerciseIntelligence.candidates[0].decision,'REFER');assert.equal(saved.reviewSnapshot.readiness.status,'HOLD');assert.equal(f.userStore.loadUser('athlete').rugbyDevelopmentPriorities[0].exerciseIntelligence,undefined);});


test('current numeric evidence suggests a baseline review and acceptance saves exactly one working priority',t=>{
 const f=fixture(t),before=f.service.view(admin,'athlete');
 assert.equal(before.priorities.length,0);
 assert.equal(before.suggestions.length,1);
 assert.equal(before.suggestions[0].input.domain,'acceleration');
 assert.equal(before.suggestions[0].input.priorityType,'needs_more_evidence');
 assert.match(before.suggestions[0].input.rationale,/2.1 seconds/);
 assert.deepEqual(before.suggestions[0].input.exerciseIds,[]);
 assert.deepEqual(f.service.view(admin,'other').suggestions,[]);
 const input={...before.suggestions[0].input,requestId:randomUUID()};
 const saved=f.service.save(admin,'athlete',input);
 assert.equal(saved.trainingAuthorized,false);
 assert.equal(f.service.save(admin,'athlete',input).id,saved.id);
 assert.deepEqual(f.service.view(admin,'athlete').suggestions,[]);
});

test('observed movement faults yield a control suggestion and pain keeps it in review',t=>{
 const f=fixture(t);
 const record=f.capture.adminRecord(admin,'athlete',{requestId:randomUUID(),protocolId:'overhead_squat',date:'2026-11-28',trial:1,
  pain:false,setupNotes:'Coach observed heel lift during the squat.',observations:{squat_depth:'not_assessed',arms_fall_forward:'not_observed',heels_lift:'observed',knees_collapse:'not_observed',torso_lean:'not_observed',hip_shift:'not_observed'}});
 let move=f.service.view(admin,'athlete').suggestions.find(item=>item.input.domain==='movement');
 assert.equal(move.input.priorityType,'movement_control');
 assert.match(move.input.rationale,/heels lift/);
 f.userStore.updateUser('athlete',user=>{user.rugbyAssessmentRecords.find(item=>item.id===record.id).pain=true;return user;});
 move=f.service.view(admin,'athlete').suggestions.find(item=>item.input.domain==='movement');
 assert.equal(move.input.priorityType,'needs_more_evidence');
 assert.equal(move.needsSafetyReview,true);
 assert.deepEqual(move.input.exerciseIds,[]);
});

test('a direct position-job finding wins a tie without relying on random record IDs',()=>{
 const {suggestDevelopmentPriorities}=require('../src/rugby/developmentPrioritySuggestions');
 const {protocols}=require('../data/rugby/full-xv-assessments/assessment-candidates.v1.json');
 const record=(id,candidateId)=>{
  const candidate=protocols.find(item=>item.id===candidateId);
  return {id,date:'2026-12-05',trial:1,recordedAt:'2026-12-05T12:00:00Z',pain:false,
   protocol:{name:candidate.name,category:'rugby_skill',candidateId,candidateVersion:candidate.version,candidateSnapshot:candidate},
   context:{position:11,role:'Track and tackle a wide runner'},observations:{development_state:'assisted'}};
 };
 for(const ids of [['older-lexical','z-reaction'],['z-tackle','a-reaction']]){
  const results=suggestDevelopmentPriorities([
   record(ids[1],'reactive_tracking'),record(ids[0],'tackle_sequence')
  ],[],{status:'REVIEW_REQUIRED'});
  assert.deepEqual(results.map(item=>item.input.domain),['tackle','reactive_agility']);
  assert.match(results[0].reason,/Direct assessment/);
 }
});

test('latest capture wins for identical dates and trials of the same test',()=>{
 const {suggestDevelopmentPriorities}=require('../src/rugby/developmentPrioritySuggestions');
 const row={date:'2026-12-05',trial:1,pain:false,unit:'seconds',protocol:{id:'sprint_10m',name:'10 m sprint',category:'physical'}};
 const older={...row,id:'z-old',value:2.1,recordedAt:'2026-12-05T12:00:00Z'};
 const newer={...row,id:'a-new',value:2.4,recordedAt:'2026-12-05T13:00:00Z'};
 const proposals=suggestDevelopmentPriorities([older,newer],[{evidenceCurrent:true,domain:'acceleration',evidenceIds:[older.id]}],{status:'REVIEW_REQUIRED'});
 assert.equal(proposals.length,1);
 assert.deepEqual(proposals[0].input.evidenceIds,[newer.id]);
});
