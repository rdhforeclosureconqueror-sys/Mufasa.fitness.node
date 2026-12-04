'use strict';
const {validateProfile}=require('../rugby/profileValidation');
const {validateAssessment}=require('../rugby/assessmentValidation');
const {appendSelfReport,currentEvidence}=require('../rugby/athleteEvidence');
const {randomUUID}=require('node:crypto');
const {validateCheckin}=require('../rugby/checkinValidation');
const {makePlan}=require('../rugby/inSeasonPlan');
const {evaluateStoredReadiness}=require('../rugby/storedReadiness');
const {feedbackForCheckin}=require('../rugby/checkinFeedback');
function installRugbyProfileRoutes({app,requireAuth,userStore,now=()=>new Date().toISOString()}) {
 app.get('/api/me/rugby/profile-readiness',requireAuth,(req,res)=>{
  res.set('Cache-Control','private, no-store');
  const athleteId=req.auth.userId;
  const user=userStore.loadUser(athleteId);
  const readiness=evaluateStoredReadiness(user,athleteId,now().slice(0,10));
  const {notes}=feedbackForCheckin(user,athleteId,readiness);
  return res.json({ok:true,data:{status:readiness.status,reason:readiness.reason,date:readiness.date||null,...(notes.length?{feedback:notes}:{})}});
 });
 app.get('/api/me/rugby/checkins',requireAuth,(req,res)=>{
  res.set('Cache-Control','private, no-store');
  const user=userStore.loadUser(req.auth.userId);
  return res.json({ok:true,data:user.rugbyCheckins||[]});
 });
 app.post('/api/me/rugby/checkins',requireAuth,(req,res)=>{
  res.set('Cache-Control','private, no-store');
  // Detailed recovery collection remains disabled until trusted age/consent policy is implemented.
  if(req.body && Object.prototype.hasOwnProperty.call(req.body,'recovery'))return res.status(403).json({ok:false,error:{message:'Detailed recovery collection is not enabled'}});
  let input;
  try{input=validateCheckin(req.body);}catch(error){return res.status(400).json({ok:false,error:{message:error.message}});}
  // No club match schedule has been verified for this player yet. Do not assume a match-free week.
  const plan=makePlan({week:input.week,today:input.date,readiness:input.readiness,injuryConcern:input.injuryConcern,teamHighLoad:true,matchDates:[]});
  plan.scheduleStatus='unverified';
  plan.saq=input.injuryConcern||input.readiness==='pain'?'No SAQ activity until appropriately evaluated.':'Match schedule is not verified. No additional SAQ recommended until team workload and upcoming matches are confirmed.';
  const entry={...input,plan,recordedAt:new Date().toISOString()};
  try{userStore.updateUser(req.auth.userId,user=>{
   const existing=user.rugbyCheckins||[];
   const next=existing.filter(item=>item.date!==input.date);
   if(next.length>=180)throw Error('Check-in limit reached');
   user.rugbyCheckins=[...next,entry];
   return user;
  });}catch(error){return res.status(400).json({ok:false,error:{message:'Unable to save check-in'}});}
  return res.status(201).json({ok:true,data:entry,matchScheduleVerified:false});
 });
 app.get('/api/me/rugby/assessments',requireAuth,(req,res)=>{
  res.set('Cache-Control','private, no-store');
  const user=userStore.loadUser(req.auth.userId);
  return res.json({ok:true,data:user.rugbyAssessments||[]});
 });
 app.get('/api/me/rugby/evidence',requireAuth,(req,res)=>{
  res.set('Cache-Control','private, no-store');
  try{
   const user=userStore.loadUser(req.auth.userId);
   return res.json({ok:true,data:currentEvidence(user.rugbyEvidence||[],String(req.auth.userId)),legacyAssessmentsIncluded:false});
  }catch(error){return res.status(500).json({ok:false,error:{message:'Unable to read evidence'}});}
 });
 app.post('/api/me/rugby/assessments',requireAuth,(req,res)=>{
  res.set('Cache-Control','private, no-store');
  let item;
  try{item=validateAssessment(req.body);}
  catch(error){return res.status(400).json({ok:false,error:{message:error.message}});}
  const entry={...item,id:randomUUID(),source:'athlete_self_report',verified:false,recordedAt:new Date().toISOString()};
  try{userStore.updateUser(req.auth.userId,user=>{
   const existing=user.rugbyAssessments||[];
   if(existing.length>=200)throw Error('Assessment limit reached');
   const evidence=appendSelfReport(user.rugbyEvidence||[],{eventType:'assessment_recorded',occurredAt:item.date+'T00:00:00.000Z',sourceRef:'assessment:'+entry.id},String(req.auth.userId),entry.recordedAt);
   user.rugbyAssessments=[...existing,entry];
   user.rugbyEvidence=evidence;
   return user;
  });}catch(error){return res.status(400).json({ok:false,error:{message:'Unable to save assessment'}});}
  return res.status(201).json({ok:true,data:entry});
 });
 app.get('/api/me/rugby/profile',requireAuth,(req,res)=>{
  res.set('Cache-Control','private, no-store');
  const user=userStore.loadUser(req.auth.userId);
  return res.json({ok:true,data:user.rugbyProfile||null});
 });
 app.put('/api/me/rugby/profile',requireAuth,(req,res)=>{
  res.set('Cache-Control','private, no-store');
  let profile;
  try {profile=validateProfile(req.body);}
  catch(error){return res.status(400).json({ok:false,error:{message:error.message}});}
  userStore.updateUser(req.auth.userId,user=>{user.rugbyProfile=profile;return user;});
  return res.json({ok:true,data:profile});
 });
}
module.exports={installRugbyProfileRoutes};
