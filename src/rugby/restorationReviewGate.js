'use strict';
const {evaluateStoredReadiness}=require('./storedReadiness');
// Review intent only: no restoration, assignment or training authorization.
function createRestorationReviewGate({userStore,authorizationResolver,clock=()=>Date.now()}){
 function prepare(auth,athleteId,decision){
  if(!auth?.userId||auth.providerVerified!==true||auth.provider==='pilot_bypass'||auth.identityClass==='pilot_bypass'||!['admin','super_admin'].includes(authorizationResolver.resolveRole(auth).role))throw Error('Verified admin required');
  if(typeof athleteId!=='string'||!athleteId||!decision||decision.safetyReviewed!==true||decision.activityPreservationAcknowledged!==true||typeof decision.reason!=='string'||!decision.reason.trim()||decision.reason.length>2000||typeof decision.historyId!=='string'||!/^\d{1,19}$/.test(decision.historyId)||typeof decision.expectedAssignment?.assignmentId!=='string'||!decision.expectedAssignment.assignmentId||!Number.isSafeInteger(decision.expectedAssignment.version)||decision.expectedAssignment.version<1)throw Error('Explicit restoration review required');
  const user=userStore.listUsers().find(u=>u.userId===athleteId);
  if(!user)throw Error('Athlete not found');
  const now=new Date(clock()).toISOString();
  const readiness=evaluateStoredReadiness(user,athleteId,now.slice(0,10));
  if(readiness.status!=='REVIEW_REQUIRED')throw Error('Current readiness blocks restoration review');
  return {state:'restoration_review_intent_only',athleteId,reviewedBy:auth.userId,reviewedAt:now,historyId:decision.historyId,expectedAssignment:{assignmentId:decision.expectedAssignment.assignmentId,version:decision.expectedAssignment.version},reason:decision.reason.trim(),readiness,restorationAuthorized:false,trainingAuthorized:false};
 }
 return Object.freeze({prepare});
}
module.exports={createRestorationReviewGate};
