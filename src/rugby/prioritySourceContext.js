'use strict';
const {isDeepStrictEqual}=require('node:util');
const {assessmentSourceContext}=require('./assessmentSourceTrace');
// Repository commit/URL can change on every deployment without changing source content.
function contentIdentity(value){
 if(Array.isArray(value))return value.map(contentIdentity);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([key])=>!['repositoryRevision','url','revisionPinned'].includes(key)).map(([key,item])=>[key,contentIdentity(item)]));
 return value;
}
function createPrioritySourceContext({resolve=assessmentSourceContext}={}){
 function snapshot(records){return structuredClone(resolve(records));}
 function review(priority,currentEvidence){
  if(!priority.sourceContextSnapshot)return {state:'not_recorded',requiresReview:true,notice:'Source context was not recorded when this priority was saved. Existing history has not been backfilled.'};
  const saved=priority.sourceContextSnapshot;
  const selected=priority.evidenceIds.map(id=>currentEvidence.find(record=>record.id===id));
  if(selected.some(record=>!record))return {state:'evidence_changed',requiresReview:true,notice:'Supporting evidence was corrected or is unavailable. Saved source context is historical; review a new working priority.'};
  const current=snapshot(selected);
  if(saved.schemaVersion!==1||current.schemaVersion!==1||!saved.context||!current.context||saved.records.some(record=>record.status!=='context_available')||current.records.some(record=>record.status!=='context_available'))return {state:'context_unavailable',requiresReview:true,notice:'Complete mapped source context is not available for these records. No source approval is established.'};
  if(!isDeepStrictEqual(contentIdentity(saved),contentIdentity(current)))return {state:'source_changed',requiresReview:true,notice:'Source or definition content has changed since this priority was saved. Review the preserved context before creating a new priority.'};
  return {state:'context_unchanged',requiresReview:false,notice:'Saved contextual references match the current mapping. This is not independent verification, method approval or training authorization.'};
 }
 return {snapshot,review};
}
module.exports={createPrioritySourceContext};
