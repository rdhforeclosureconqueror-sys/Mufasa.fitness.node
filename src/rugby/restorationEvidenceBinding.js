'use strict';
const {createHash}=require('node:crypto');
function canonical(v){if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));return v;}
const digest=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
// Internal read-only preparation; execution must revalidate inside transaction.
function createRestorationEvidenceBinding({reviewGate,pool}){
 async function prepare(auth,athleteId,decision){
  const review=reviewGate.prepare(auth,athleteId,decision);
  const {rows}=await pool.query('SELECT c.assignment AS current, h.assignment AS historical FROM rugby_intelligence.program_assignments c JOIN rugby_intelligence.program_assignment_history h ON h.user_id=c.user_id WHERE c.user_id=$1 AND h.history_id=$2',[athleteId,review.historyId]);
  const row=rows[0],expected=review.expectedAssignment;
  if(rows.length!==1||row.current?.userId!==athleteId||row.historical?.userId!==athleteId||row.current.assignmentId!==expected.assignmentId||row.current.version!==expected.version)throw Error('Exact restoration evidence unavailable or changed');
  const snapshot={...review,currentFingerprint:digest(row.current),historicalFingerprint:digest(row.historical)};
  return {state:'restoration_evidence_bound_review_only',snapshot, fingerprint:digest(snapshot),restorationAuthorized:false,trainingAuthorized:false};
 }
 return Object.freeze({prepare});
}
module.exports={createRestorationEvidenceBinding,digest};
