(function(global){
'use strict';
function init(){
 const form=document.getElementById('rugby-checkin'),status=document.getElementById('checkin-status'),guidance=document.getElementById('checkin-guidance');
 if(!form||!global.MaatApiClient?.request)return;
 const summary=document.getElementById('profile-readiness');
 const feedbackPanel=document.getElementById('profile-checkin-feedback');
 const feedbackList=document.getElementById('profile-checkin-feedback-items');
 function showFeedback(notes){
  if(!feedbackPanel||!feedbackList)return;
  feedbackList.replaceChildren(...notes.map(entry=>{
   const item=document.createElement('li');
   item.textContent=entry.note;
   return item;
  }));
  feedbackPanel.hidden=!notes.length;
 }
 const labels={HOLD:'Hold',REFER:'Review needed for reported pain or injury',REVIEW_REQUIRED:'Coach review needed'};
 const details={
  missing_history:'There is no saved check-in.',
  missing_checkin:'There is no saved check-in.',
  invalid_history:'The saved check-ins could not be reviewed.',
  stale_checkin:'The saved check-in is from an earlier date.',
  reported_fatigue_or_team_load:'The check-in reports fatigue or high team load.',
  coach_safety_review_required:'A coach needs to review your check-in.',
  detailed_readiness_or_privacy_review_required:'Your check-in needs more context for review.'
 };
 let version=0,accountChanged=false;
 global.addEventListener('auth:changed',()=>{
  accountChanged=true;
  version++;
  showFeedback([]);
  if(summary)summary.textContent='Reload to see the check-in status for your account.';
 });
 async function refreshSummary(){
  if(!summary||accountChanged)return;
  const requestVersion=++version;
  const unavailable='Could not load your check-in status. Reload to try again.';
  try{
   const result=await global.MaatApiClient.request('/api/me/rugby/profile-readiness');
   if(requestVersion!==version)return;
   const review=result.payload?.data;
   if(!result.ok||!Object.hasOwn(labels,review?.status))throw Error('Status unavailable');
   showFeedback(review.feedback||[]);
   summary.textContent=[labels[review.status],Object.hasOwn(details,review.reason)?details[review.reason]:'',review.date?'Check-in date: '+review.date:''].filter(Boolean).join(' · ');
  }catch{if(requestVersion===version){showFeedback([]);summary.textContent=unavailable;}}
 }
 refreshSummary();
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  const button=form.querySelector('button');button.disabled=true;status.textContent='Saving check-in…';
  try{
   const today=new Date();const date=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-');
   const result=await global.MaatApiClient.request('/api/me/rugby/checkins',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date,readiness:form.elements.readiness.value,teamHighLoad:form.elements.teamHighLoad.checked,injuryConcern:form.elements.injuryConcern.checked,week:Number(document.getElementById('week').value)+1})});
   if(!result.ok||!result.payload?.data?.plan)throw Error('Save failed');
   const plan=result.payload.data.plan;
   guidance.replaceChildren();
   const title=document.createElement('h3');title.textContent='Today: '+plan.theme;
   const mobility=document.createElement('p');mobility.textContent='Recovery: '+plan.mobility;
   const saq=document.createElement('p');saq.textContent='SAQ: '+plan.saq;
   guidance.append(title,mobility,saq);
   const verified=await global.MaatApiClient.request('/api/me/rugby/checkins');if(!verified.ok||!verified.payload?.data?.some(item=>item.date===date&&item.readiness===form.elements.readiness.value))throw Error('Check-in readback failed');status.textContent='PASS: Daily check-in saved and verified by reloading your account. Match schedule not yet verified.';
   await refreshSummary();
  }catch(_){status.textContent='FIRST FAILURE: Check-in save or readback could not be verified. Please retry.';}
  finally{button.disabled=false;}
 });
}
global.RugbyCheckin={init};
})(window);
