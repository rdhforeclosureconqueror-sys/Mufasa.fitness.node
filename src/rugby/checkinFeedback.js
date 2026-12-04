'use strict';

const {createHash,randomUUID}=require('node:crypto');
const {evaluateStoredReadiness}=require('./storedReadiness');

function feedbackForCheckin(user,athleteId,readiness){
 const matches=user?.rugbyCheckins?.filter?.(item=>item?.date===readiness.date)||[];
 const checkin=matches.length===1?matches[0]:null;
 if(!checkin||typeof checkin.recordedAt!=='string'||!Number.isFinite(Date.parse(checkin.recordedAt)))return {checkinKey:null,notes:[]};
 // Use the stored basic check-in version, including its server timestamp.
 const checkinKey=createHash('sha256').update(JSON.stringify([
  athleteId,checkin.date,checkin.recordedAt,checkin.readiness,checkin.teamHighLoad,checkin.injuryConcern,checkin.week
 ])).digest('hex');
 const history=user.rugbyCheckinFeedback||[];
 const notes=history.filter(entry=>entry.checkinKey===checkinKey)
  .map(({id,note,recordedAt})=>({id,note,recordedAt}));
 return {checkinKey,notes};
}

function fail(status,message){
 const error=Error(message);
 error.status=status;
 throw error;
}

function saveCheckinFeedback(userStore,athleteId,recordedBy,at,input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(key=>!['checkinKey','requestId','note'].includes(key)))fail(400,'Invalid feedback fields.');
 const {checkinKey,requestId}=input;
 const note=typeof input.note==='string'?input.note.trim():'';
 if(typeof checkinKey!=='string'||!/^[a-f0-9]{64}$/.test(checkinKey)||typeof requestId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(requestId)||note.length<5||note.length>1000)fail(400,'Enter feedback of 5 to 1000 characters and reload the saved check-in if needed.');
 let saved;
 userStore.updateUser(athleteId,user=>{
  const readiness=evaluateStoredReadiness(user,athleteId,at.slice(0,10),undefined);
  const current=feedbackForCheckin(user,athleteId,readiness);
  if(current.checkinKey!==checkinKey)fail(409,'The check-in changed. Reload the athlete review before saving feedback.');
  const history=user.rugbyCheckinFeedback||[];
  saved=history.find(entry=>entry.requestId===requestId);
  if(saved){
   if(saved.checkinKey!==checkinKey||saved.note!==note||saved.recordedBy!==recordedBy)fail(409,'This submission ID belongs to different feedback.');
   return user;
  }
  if(history.length>=500)fail(409,'The feedback history limit has been reached.');
  saved={id:randomUUID(),requestId,checkinKey,note,recordedBy,recordedAt:at};
  user.rugbyCheckinFeedback=[...history,saved];
  return user;
 });
 const {id,recordedAt}=saved;
 return {id,note,recordedAt};
}

module.exports={feedbackForCheckin,saveCheckinFeedback};
