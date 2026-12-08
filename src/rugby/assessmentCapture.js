'use strict';
const {isClubCoach,isRugbyAdmin,requireRugbyCoach,reservedIdentity}=require('./clubAccess');
const {randomUUID,createHash}=require('node:crypto');
const fullXv=require('./fullXvCapture');
const upperPresses=require('../../data/rugby/learning/upper-presses.v1.json');
const upperPulls=require('../../data/rugby/learning/upper-pulls.v1.json');
const {methodSnapshot,compareSprints}=require('./sprintProcedure');
const faultKeys=['squat_depth','arms_fall_forward','heels_lift','knees_collapse','torso_lean','hip_shift'];
const builtins=[
 ['sprint_10m','10 m sprint','seconds'],['sprint_20m','20 m sprint','seconds'],
 ['agility_505_left','505 agility — left','seconds'],['agility_505_right','505 agility — right','seconds'],
 ['ankle_knee_to_wall','Ankle knee-to-wall','cm']
].map(([id,name,unit])=>({id,name,unit,category:'physical',version:1,setup:'Document the equipment, start/timing method, surface and test procedure. Use the same procedure when retesting.'}));
builtins.push({id:'overhead_squat',name:'Overhead squat movement screen',category:'movement',version:1,observationKeys:faultKeys,observationValues:{squat_depth:['not_assessed','described_in_notes']},setup:'Describe squat depth in the notes and record observed compensations. This is descriptive observation capture, not diagnosis or a validated automatic score.'});
for(const {id,name,unit,setup,measurement} of upperPresses){
 builtins.push({id,name,unit,setup,category:'physical',version:1,pressMeasurement:measurement,captureOnly:true,criteriaApproved:false});
}
for(const {id,name,unit,setup,measurement,fields} of upperPulls){
 builtins.push({id,name,unit,setup,category:'physical',version:1,pullMeasurement:measurement,pullFields:fields,captureOnly:true,criteriaApproved:false});
}
function pullSnapshot(protocol,input){
 const fields=protocol.pullFields;
 if(!fields){
  if(input!==undefined)invalid('Pull details require a familiar upper-body pull test.');
  return undefined;
 }
 object(input,fields);
 if(fields.includes('side')&&!['left','right'].includes(input.side))invalid('Choose the tested arm.');
 if(fields.includes('validReps')&&input.validReps!==5)invalid('The five-repetition procedure requires five valid repetitions.');
 if(fields.includes('bodyMassKg')){
  if(!Number.isFinite(input.bodyMassKg)||input.bodyMassKg<=0||input.bodyMassKg>1000)invalid('Enter the athlete’s body mass in kg.');
  if(!text(input.grip,1,100)||!text(input.assistance,1,100))invalid('Record grip and any assistance. Enter none if unassisted.');
 }
 return Object.fromEntries(fields.map(key=>[key,typeof input[key]==='string'?input[key].trim():input[key]]));
}
function pressSnapshot(protocol,input){
 if(!protocol.pressMeasurement){
  if(input!==undefined)invalid('Press details require a familiar upper-body press test.');
  return undefined;
 }
 if(protocol.unit==='reps'){
  object(input,['side']);
  if(!['left','right'].includes(input.side))invalid('Choose the tested arm.');
  return {side:input.side};
 }
 object(input,['validReps']);
 if(!Number.isInteger(input.validReps)||input.validReps<0||input.validReps>1000000)invalid('Enter the number of valid repetitions.');
 return {validReps:input.validReps};
}
function invalid(message){const error=Error(message);error.status=400;throw error;}
function object(input,keys){if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(key=>!keys.includes(key)))invalid('Unexpected or invalid assessment fields');}
function text(value,min,max){return typeof value==='string'&&value.trim().length>=min&&value.trim().length<=max;}
function date(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;}
function requireVerified(auth){if(!auth?.userId||auth.providerVerified!==true||auth.provider==='pilot_bypass'||auth.identityClass==='pilot_bypass'){const error=Error('Verified sign-in required');error.status=403;throw error;}}

function readCapturedAssessments(user,athleteId){
 const records=user.rugbyAssessmentRecords||[];
 if(!Array.isArray(records)||records.some(record=>!record||record.captureVersion!==1||record.athleteId!==athleteId))throw Error('Invalid saved assessment records');
 return structuredClone(records);
}
function currentCapturedAssessments(user,athleteId){
 const records=readCapturedAssessments(user,athleteId),superseded=new Set(records.map(record=>record.supersedes).filter(Boolean));
 return records.filter(record=>!superseded.has(record.id));
}
function createAssessmentCapture({userStore,authorizationResolver,clubs,now=()=>new Date().toISOString()}){
 const configurations=auth=>{
  const users=auth.rugbyClub&&clubs
   ? [userStore.loadUser(clubs.coachId(auth.rugbyClub.slug))]
   : userStore.listUsers().filter(user=>!reservedIdentity(user.userId));
  return users.flatMap(user=>user.rugbyAssessmentConfig?[user.rugbyAssessmentConfig]:[]);
 };
 const authorize=(auth,athleteId)=>requireRugbyCoach(auth,authorizationResolver,clubs,athleteId);
 function catalog(auth){
  requireVerified(auth);
  const configs=configurations(auth);
  return structuredClone({protocols:[...builtins,...configs.flatMap(config=>config.protocols||[])],combines:configs.flatMap(config=>config.combines||[]),canConfigure:isRugbyAdmin(auth,authorizationResolver)||isClubCoach(auth),...fullXv.menu()});
 }
 function configure(auth,input){
  authorize(auth);
  object(input,['kind','name','setup','unit','protocolIds','candidateId']);
  if(!['physical_test','combine','candidate_capture'].includes(input.kind)||!text(input.name,2,100)||!text(input.setup,5,1000))invalid('A name and test procedure are required');
  if(input.kind!=='candidate_capture'&&input.candidateId!==undefined)invalid('Candidate ID requires framework registration');
  const entry={id:randomUUID(),name:input.name.trim(),setup:input.setup.trim(),version:1,createdAt:now()};
  let key;
  if(input.kind==='physical_test'){
   if(!['seconds','cm','m','kg','reps'].includes(input.unit)||input.protocolIds!==undefined)invalid('Invalid physical test unit');
   Object.assign(entry,{category:'physical',unit:input.unit});key='protocols';
  }else if(input.kind==='candidate_capture'){
   if(input.unit!==undefined||input.protocolIds!==undefined)invalid('Framework metrics are defined by the candidate');
   Object.assign(entry,fullXv.binding(input.candidateId,input.setup.trim(),auth.userId,entry.createdAt));key='protocols';
  }else{
   const known=new Set(catalog(auth).protocols.map(protocol=>protocol.id));
   if(input.unit!==undefined||!Array.isArray(input.protocolIds)||!input.protocolIds.length||input.protocolIds.length>30||new Set(input.protocolIds).size!==input.protocolIds.length||input.protocolIds.some(id=>!known.has(id)))invalid('Select valid unique combine tests');
   entry.protocolIds=[...input.protocolIds];key='combines';
  }
  userStore.updateUser(auth.userId,user=>{
   const config=user.rugbyAssessmentConfig||{protocols:[],combines:[]};
   if(!Array.isArray(config.protocols)||!Array.isArray(config.combines)||config[key].length>=100)invalid('Assessment configuration limit reached');
   user.rugbyAssessmentConfig={...config,[key]:[...config[key],entry]};return user;
  });
  return structuredClone(entry);
 }
 function read(auth,athleteId){
  requireVerified(auth);if(athleteId!==auth.userId)authorize(auth,athleteId);
  return readCapturedAssessments(userStore.loadUser(athleteId),athleteId);
 }
 function getPositions(auth,athleteId){
  requireVerified(auth);if(athleteId!==auth.userId)authorize(auth,athleteId);
  return structuredClone(userStore.loadUser(athleteId).rugbyAssessmentPositions||{primary:null,secondary:null});
 }
 function savePositions(auth,athleteId,input){
  requireVerified(auth);if(athleteId!==auth.userId)authorize(auth,athleteId);
  if(athleteId!==auth.userId&&!userStore.listUsers().some(user=>user.userId===athleteId)){const error=Error('Athlete unavailable');error.status=404;throw error;}
  const value={...fullXv.positions(input),recordedBy:auth.userId,recordedAt:now(),source:athleteId===auth.userId?'athlete_self_report':'admin_recorded',participationAuthorized:false};
  userStore.updateUser(athleteId,user=>{user.rugbyAssessmentPositions=value;return user;});return structuredClone(value);
 }
 function record(auth,athleteId,input){
  requireVerified(auth);if(athleteId!==auth.userId)authorize(auth,athleteId);
  if(typeof athleteId!=='string'||!athleteId)invalid('Athlete required');
  if(athleteId!==auth.userId&&!userStore.listUsers().some(user=>user.userId===athleteId)){const error=Error('Athlete unavailable');error.status=404;throw error;}
  object(input,['protocolId','date','value','observations','pain','setupNotes','combineId','sessionName','trial','requestId','context','supersedes','methodContext','pressDetails','pullDetails']);
  if(typeof input.requestId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input.requestId))invalid('A valid submission ID is required');
  const at=now();
  // A date is local to the test venue. Allow the UTC+14 edge without accepting arbitrary future days.
  const latestDate=new Date(Date.parse(at)+14*60*60*1000).toISOString().slice(0,10);
  if(!date(input.date)||input.date>latestDate||!text(input.setupNotes,5,1000)||![true,false,null].includes(input.pain)||!Number.isInteger(input.trial)||input.trial<1||input.trial>20)invalid('Valid test date, setup notes, pain response and trial are required');
  const available=catalog(auth),protocol=available.protocols.find(protocol=>protocol.id===input.protocolId);
  if(!protocol)invalid('Unknown assessment protocol');
  const context=fullXv.context(protocol,input.context);
  const method=methodSnapshot(protocol,input.methodContext);
  const measurement={};
  if(protocol.category==='physical'){
   if(input.observations!==undefined||typeof input.value!=='number'||!Number.isFinite(input.value)||input.value<0||input.value>1000000||(protocol.unit==='reps'&&!Number.isInteger(input.value)))invalid('Invalid physical measurement');
   measurement.value=input.value;measurement.unit=protocol.unit;
  }else{
   if(input.value!==undefined)invalid('Movement observations do not use a physical measurement');
   object(input.observations,protocol.observationKeys);
   if(!protocol.observationKeys.every(key=>(protocol.observationValues?.[key]||['observed','not_observed','not_assessed']).includes(input.observations[key])))invalid('Complete all movement observations');
   measurement.observations={...input.observations};
  }
  const pressDetails=pressSnapshot(protocol,input.pressDetails);
  if(pressDetails)measurement.pressDetails=pressDetails;
  const pullDetails=pullSnapshot(protocol,input.pullDetails);
  if(pullDetails)measurement.pullDetails=pullDetails;
  let combine=null;
  if(input.combineId){
   const definition=available.combines.find(combine=>combine.id===input.combineId);
   if(!definition||!definition.protocolIds.includes(protocol.id)||!text(input.sessionName,2,100))invalid('Test must belong to the selected combine and have a session name');
   combine={id:definition.id,name:definition.name,version:definition.version,sessionName:input.sessionName.trim(),setup:definition.setup};
  }else if(input.sessionName)invalid('Choose a combine for this session');
  let result;
  const fingerprint=createHash('sha256').update(JSON.stringify({protocolId:protocol.id,date:input.date,trial:input.trial,...measurement,pain:input.pain,setupNotes:input.setupNotes.trim(),combine,context,supersedes:input.supersedes,...(method?{methodSnapshot:method}:{})})).digest('hex');
  userStore.updateUser(athleteId,user=>{
   const records=readCapturedAssessments(user,athleteId);
   const existing=records.find(record=>record.requestId===input.requestId);
   if(existing){
    if(existing.fingerprint!==fingerprint||existing.assessorId!==auth.userId){const error=Error('Submission ID already used for another result');error.status=409;throw error;}
    result=existing;return user;
   }
   if(input.supersedes!==undefined){
    const prior=records.find(record=>record.id===input.supersedes);
    if(!prior||prior.protocol.id!==protocol.id||records.some(record=>record.supersedes===prior.id))invalid('Correction must reference a current result for the same athlete and procedure');
   }
   if(records.length>=1000)invalid('Assessment history limit reached');
   result={id:randomUUID(),requestId:input.requestId,fingerprint,captureVersion:1,athleteId,recordedAt:at,assessorId:auth.userId,date:input.date,trial:input.trial,protocol:structuredClone(protocol),...(method?{methodSnapshot:method}:{}),...measurement,pain:input.pain,setupNotes:input.setupNotes.trim(),combine,...(input.supersedes?{supersedes:input.supersedes}:{}),...(context?{context,reviewState:'review_required',participationAuthorized:false}:{}),source:athleteId===auth.userId?'athlete_self_report':'admin_recorded',independentlyVerified:false};
   user.rugbyAssessmentRecords=[...records,result];return user;
  });
  return structuredClone(result);
 }
 function selectedComparison(user,athleteId,baselineId,retestId){
  const current=currentCapturedAssessments(user,athleteId);
  const baseline=current.find(r=>r.id===baselineId),retest=current.find(r=>r.id===retestId);
  if(!baseline||!retest){const error=Error('Selected evidence is unavailable or superseded; reload the athlete review.');error.status=409;throw error;}
  return compareSprints(athleteId,baseline,retest);
 }
 function adminCompare(auth,athleteId,baselineId,retestId){
  authorize(auth,athleteId);
  const user=userStore.loadUser(athleteId);
  const result=selectedComparison(user,athleteId,baselineId,retestId);
  const reviewNotes=(user.rugbySprintComparisonNotes||[]).filter(note=>note.baselineId===baselineId&&note.retestId===retestId);
  return {...result,reviewNotes:structuredClone(reviewNotes)};
 }
 function saveComparisonNote(auth,athleteId,input){
  authorize(auth,athleteId);
  object(input,['baselineId','retestId','requestId','note']);
  if(!text(input.baselineId,1,100)||!text(input.retestId,1,100)||!text(input.note,5,1500))invalid('Choose both results and enter a review note of 5 to 1500 characters.');
  if(typeof input.requestId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input.requestId))invalid('A valid submission ID is required');
  const {baselineId,retestId,requestId}=input;
  const note=input.note.trim();
  let saved;
  if(!userStore.listUsers().some(user=>user.userId===athleteId)){const error=Error('Athlete unavailable');error.status=404;throw error;}
  userStore.updateUser(athleteId,user=>{
   const comparison=selectedComparison(user,athleteId,baselineId,retestId);
   if(comparison.reasons.some(reason=>['choose_two_different_records','retest_must_be_on_a_later_date','unsupported_protocol_version_or_metric'].includes(reason)))invalid('Choose two supported 10 m results with the baseline recorded on an earlier date.');
   const notes=user.rugbySprintComparisonNotes||[];
   saved=notes.find(entry=>entry.requestId===requestId);
   if(saved){
    if(saved.baselineId!==baselineId||saved.retestId!==retestId||saved.note!==note||saved.recordedBy!==auth.userId){const error=Error('Submission ID already used for another review note');error.status=409;throw error;}
    return user;
   }
   if(notes.length>=1000)invalid('Comparison note history limit reached');
   saved={id:randomUUID(),requestId,baselineId,retestId,note,recordedBy:auth.userId,recordedAt:now(),state:'working_note'};
   user.rugbySprintComparisonNotes=[...notes,saved];
   return user;
  });
  return structuredClone(saved);
 }
 return {catalog,configure,read,record,getPositions,savePositions,adminCompare,saveComparisonNote,
  adminGetPositions:(auth,athleteId)=>{authorize(auth,athleteId);return getPositions(auth,athleteId);},
  adminSavePositions:(auth,athleteId,input)=>{authorize(auth,athleteId);return savePositions(auth,athleteId,input);},
  adminRead:(auth,athleteId)=>{authorize(auth,athleteId);return read(auth,athleteId);},
  adminRecord:(auth,athleteId,input)=>{authorize(auth,athleteId);return record(auth,athleteId,input);}};
}
function getBuiltinProtocol(id){const protocol=builtins.find(item=>item.id===id);return protocol?structuredClone(protocol):null;}
module.exports={createAssessmentCapture,readCapturedAssessments,currentCapturedAssessments,getBuiltinProtocol};
