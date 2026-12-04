'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');

test('baseline, authorized review and priority survive workout logging, correction and restart',async t=>{
 const settings={NODE_ENV:'test',AUTH_TOKEN_SECRET:'rugby-review-isolated-secret-32-characters',LOGIN_SEED_EMAIL:'rugby-review-admin@example.invalid',PILOT_LOGIN_PASSWORD:'isolated-review-admin-password',AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:'pilot_admin',MEMBERSHIP_GATE_TEST_ENFORCED:'true',RESEND_API_KEY:''};
 const old=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));Object.assign(process.env,settings);
 const {createWorldBridgeApp}=require('../world-bridge-server');
 const {createUserStore}=require('../src/repositories/userStore');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rugby-review-journal-'));
 const store=createUserStore({userDir:path.join(dir,'users')});
 const originalFetch=global.fetch;let server,base;
 t.after(async()=>{
  if(server?.listening)await new Promise(resolve=>server.close(resolve));
  global.fetch=originalFetch;fs.rmSync(dir,{recursive:true,force:true});
  for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;
 });
 async function start(){
  server=createWorldBridgeApp({dataDir:dir}).listen(0,'127.0.0.1');
  await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
  base='http://127.0.0.1:'+server.address().port;
 }
 await start();
 global.fetch=(url,options)=>{
  if(new URL(String(url)).origin!==base)throw Error('External requests disabled in isolated contract');
  return originalFetch(url,options);
 };
 async function request(route,token,body){
  const response=await fetch(base+route,{method:body?'POST':'GET',headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  return {status:response.status,body:await response.json().catch(()=>({})),cache:response.headers.get('cache-control')};
 }
 function data(result,status=200){assert.equal(result.status,status,JSON.stringify(result.body));return result.body.data;}
 async function register(){
  const result=await request('/api/auth/register',null,{name:'Isolated Rugby Athlete',email:'rugby-'+crypto.randomBytes(8).toString('hex')+'@example.invalid',password:crypto.randomBytes(18).toString('hex')});
  assert.equal(result.status,200);return result.body;
 }
 const athlete=await register(),other=await register();
 const login=await request('/api/auth/login',null,{email:settings.LOGIN_SEED_EMAIL,password:settings.PILOT_LOGIN_PASSWORD});
 assert.equal(login.status,200);const admin=login.body.token;
 const captures='/api/me/rugby/assessment-records';
 const priorityPath='/api/admin/rugby/athletes/'+athlete.user.id+'/development-priorities';
 const reviewPath='/api/admin/rugby/athlete-reviews/'+athlete.user.id+'?stageId=BM-03';
 const journal='/api/me/independent-workouts';
 const baseline={requestId:crypto.randomUUID(),protocolId:'sprint_10m',date:new Date().toISOString().slice(0,10),trial:1,value:2.1,pain:false,setupNotes:'Isolated fixture: standing start, dry grass, stopwatch.'};

 // Free assessment access must remain independent of journal entitlement.
 assert.equal((await request(journal,athlete.token)).status,402);
 const captured=data(await request(captures,athlete.token,baseline),201);
 assert.equal(captured.source,'athlete_self_report');assert.equal(captured.independentlyVerified,false);
 assert.equal(data(await request(captures,athlete.token))[0].id,captured.id);
 assert.ok(data(await request('/api/admin/rugby/athlete-reviews',admin)).some(a=>a.athleteId===athlete.user.id));
 const review=data(await request(reviewPath,admin));
 assert.equal(review.developmentAssessments[0].id,captured.id);
 assert.equal(review.assignedStage,null);assert.equal(review.stageChangeAuthorized,false);
 const beforePriority=await request(priorityPath,admin);assert.match(beforePriority.cache,/private.*no-store/);
 assert.equal(data(beforePriority).priorities.length,0);
 assert.equal((await request(priorityPath,athlete.token)).status,403);
 assert.equal((await request(reviewPath,other.token)).status,403);

 const priority={requestId:crypto.randomUUID(),domain:'acceleration',priorityType:'needs_more_evidence',evidenceIds:[captured.id],exerciseIds:['front_squat'],finding:'Review acceleration technique.',rationale:'One self-reported trial requires repeated timing and coaching observation.',alternative:'The surface or timing method may explain variation.',retestPlan:'Repeat the same standing start, dry surface and timing procedure.'};
 const saved=data(await request(priorityPath,admin,priority),201);
 assert.equal(saved.evidenceSnapshots[0].id,captured.id);assert.equal(saved.evidenceSnapshots[0].value,2.1);
 assert.equal(saved.trainingAuthorized,false);assert.equal(saved.stageChangeAuthorized,false);assert.equal(saved.independentVerificationGranted,false);
 assert.equal(data(await request(priorityPath,admin,priority),201).id,saved.id);
 assert.equal((await request(priorityPath,athlete.token,priority)).status,403);
 const workout={idempotencyKey:'rugby-journal-contract-001',title:'Independent training context',exercises:[{name:'pushup',sets:[{reps:12}]}]};
 assert.equal((await request(journal,athlete.token,workout)).status,402);
 assert.equal((await request('/api/me/trial-access/accept',athlete.token,{accepted:true})).status,200);
 const rugbyFields=user=>Object.fromEntries(Object.entries(user).filter(([key])=>key.startsWith('rugby')));
 const before=structuredClone(rugbyFields(store.loadUser(athlete.user.id)));
 const recorded=data(await request(journal,athlete.token,workout),201);
 assert.equal(recorded.duplicate,false);
 assert.equal(data(await request(journal,athlete.token,workout)).duplicate,true);
 assert.deepEqual(rugbyFields(store.loadUser(athlete.user.id)),before,'Workout writes must preserve all Rugby records');
 assert.equal(data(await request(priorityPath,admin)).priorities.length,1);
 assert.equal(data(await request(priorityPath,admin)).priorities[0].exerciseIntelligence.decision,'HOLD');
 assert.equal(data(await request(reviewPath,admin)).developmentAssessments.length,1);
 const workoutId=recorded.workout.workoutId;
 assert.equal((await request(priorityPath,admin,{...priority,requestId:crypto.randomUUID(),evidenceIds:[workoutId]})).status,409,'A workout ID is not assessment evidence');
 assert.equal((await request('/api/admin/rugby/athletes/'+other.user.id+'/development-priorities',admin,{...priority,requestId:crypto.randomUUID()})).status,409,'A baseline cannot support another athlete');

 // A corrected baseline changes current review, without rewriting the original priority.
 const correction=data(await request(captures,athlete.token,{...baseline,requestId:crypto.randomUUID(),value:2.3,supersedes:captured.id,setupNotes:'Corrected transcription of the same isolated timing fixture.'}),201);
 const rereview=data(await request(priorityPath,admin));
 assert.equal(rereview.priorities[0].evidenceCurrent,false);assert.equal(rereview.priorities[0].currentReviewState,'needs_re_review');
 assert.equal(rereview.priorities[0].evidenceSnapshots[0].value,2.1);
 assert.equal((await request(priorityPath,admin,{...priority,requestId:crypto.randomUUID()})).status,409);
 const workoutHistory=data(await request(journal,athlete.token));assert.equal(workoutHistory.total,1);
 assert.deepEqual(data(await request(captures,other.token)),[]);

 // A dated daily check-in must agree across player and coach views for the same account.
 const checkinDate=new Date().toISOString().slice(0,10);
 const playerReadiness='/api/me/rugby/profile-readiness';
 data(await request('/api/me/rugby/checkins',athlete.token,{date:checkinDate,readiness:'normal',week:1}),201);
 const playerResult=await request(playerReadiness,athlete.token);
 const coachResult=await request(reviewPath,admin);
 assert.match(playerResult.cache,/private.*no-store/);
 assert.match(coachResult.cache,/private.*no-store/);
 const playerCheckin=data(playerResult);
 const coachCheckin=data(coachResult).readiness;
 assert.equal(playerCheckin.status,'REVIEW_REQUIRED');
 assert.equal(playerCheckin.date,checkinDate);
 assert.deepEqual(playerCheckin,{status:coachCheckin.status,reason:coachCheckin.reason,date:coachCheckin.date});
 assert.deepEqual(data(await request(playerReadiness+'?athleteId='+athlete.user.id,other.token)),{status:'HOLD',reason:'missing_history',date:null});
 assert.equal((await request(reviewPath,other.token)).status,403);

 const feedbackPath=reviewPath.split('?')[0]+'/checkin-feedback';
 const reviewWithCheckin=data(await request(reviewPath,admin));
 const feedbackInput={checkinKey:reviewWithCheckin.checkinFeedback.checkinKey,requestId:crypto.randomUUID(),note:'Please follow up with your coach about this check-in.'};
 assert.equal((await request(feedbackPath,athlete.token,feedbackInput)).status,403);
 assert.equal((await request(feedbackPath,null,feedbackInput)).status,401);
 assert.equal((await request(feedbackPath,admin,{...feedbackInput,approved:true})).status,400);
 const note=data(await request(feedbackPath,admin,feedbackInput));
 assert.equal(data(await request(feedbackPath,admin,feedbackInput)).id,note.id);
 assert.equal((await request(feedbackPath,admin,{...feedbackInput,note:'Different feedback from the original submission.'})).status,409);
 assert.deepEqual(data(await request(reviewPath,admin)).checkinFeedback.notes,[note]);
 assert.deepEqual(data(await request(playerReadiness,athlete.token)).feedback,[note]);
 assert.equal(data(await request(playerReadiness,other.token)).feedback,undefined);
 data(await request('/api/me/rugby/checkins',other.token,{date:checkinDate,readiness:'normal',week:1}),201);
 const otherPath='/api/admin/rugby/athlete-reviews/'+other.user.id+'/checkin-feedback';
 assert.equal((await request(otherPath,admin,feedbackInput)).status,409);

 await new Promise(resolve=>server.close(resolve));await start();
 const after=data(await request(priorityPath,admin));
 assert.equal(after.evidence[0].id,correction.id);assert.equal(after.priorities[0].id,saved.id);
 assert.equal(after.priorities[0].currentReviewState,'needs_re_review');assert.equal(after.trainingAuthorized,false);
 assert.equal(data(await request(journal,athlete.token)).items[0].workoutId,workoutId);
 assert.equal(data(await request(reviewPath,admin)).assignedStage,null);
 assert.deepEqual(data(await request(playerReadiness,athlete.token)),{...playerCheckin,feedback:[note]});
 data(await request('/api/me/rugby/checkins',athlete.token,{date:checkinDate,readiness:'fatigued',week:1}),201);
 assert.equal((await request(feedbackPath,admin,feedbackInput)).status,409);
 assert.equal(data(await request(playerReadiness,athlete.token)).feedback,undefined);
 assert.deepEqual(data(await request(reviewPath,admin)).checkinFeedback.notes,[]);
 assert.equal(data(await request(reviewPath,admin)).readiness.date,checkinDate);

 const protocol=data(await request('/api/admin/rugby/assessment-catalog',admin,{kind:'candidate_capture',candidateId:'lower_strength',name:'Isolated strength method',setup:'Documented fixture method and observed movement range.'}),201);
 const strengthBody={...baseline,requestId:crypto.randomUUID(),protocolId:protocol.id,value:40,context:{position:14,role:'Wing',side:'bilateral',environment:'gym',pressure:'controlled',readiness:'normal',conditions:'Familiar gym with fixed lift and range.'}};
 const strength=data(await request(captures,athlete.token,strengthBody),201);
 const strengthPriority=data(await request(priorityPath,admin,{...priority,domain:'strength',priorityType:'physical_capacity',requestId:crypto.randomUUID(),evidenceIds:[strength.id],exerciseIds:['barbell_deadlift']}),201);
 const resistancePath=priorityPath+'/'+strengthPriority.id+'/resistance-review';
 const reviewInputs={sessionDate:checkinDate,experienceLevel:'intermediate',equipment:['barbell'],limitations:[]};
 assert.equal((await request(resistancePath,athlete.token,reviewInputs)).status,403);
 assert.equal((await request(resistancePath,admin,{...reviewInputs,trainingAuthorized:true})).status,400);
 const beforeReview=structuredClone(rugbyFields(store.loadUser(athlete.user.id)));
 const response=await request(resistancePath,admin,reviewInputs);
 assert.match(response.cache,/private.*no-store/);
 const options=data(response);
 assert.equal(options.state,'review_only');
 assert.equal(options.trainingAuthorized,false);
 assert.equal(options.automaticDose,false);
 assert.equal(options.sameDayMinutes,null);
 assert.equal(options.calendarKnown,false);
 assert.ok(options.candidates.some(item=>item.exerciseId==='barbell_deadlift'&&item.savedOption&&item.contentVersion));
 assert.equal(options.candidates.some(item=>Object.hasOwn(item,'sets')||Object.hasOwn(item,'reps')),false);
 assert.deepEqual(options.evidenceIds,[strength.id]);
 const constrained=data(await request(resistancePath,admin,{...reviewInputs,equipment:[],sameDayMinutes:0,matchDates:[checkinDate]}));
 assert.equal(constrained.sameDayMinutes,0);
 assert.equal(constrained.matchProximity.daysToMatch,0);
 assert.ok(!constrained.candidates.some(item=>item.exerciseId==='barbell_deadlift'));
 assert.deepEqual(rugbyFields(store.loadUser(athlete.user.id)),beforeReview,'The resistance review has no persistence side effect');
 const otherResistancePath=resistancePath.replace(athlete.user.id,other.user.id);
 assert.equal((await request(otherResistancePath,admin,reviewInputs)).status,404);
 data(await request('/api/me/rugby/checkins',athlete.token,{date:checkinDate,readiness:'pain',week:1}),201);
 const referral=data(await request(resistancePath,admin,reviewInputs));
 assert.equal(referral.decision,'REFER');
 assert.deepEqual(referral.candidates,[]);
 data(await request(captures,athlete.token,{...strengthBody,requestId:crypto.randomUUID(),supersedes:strength.id,value:42}),201);
 assert.equal((await request(resistancePath,admin,reviewInputs)).status,409);

});
