"use strict";
// Internal policy evaluation only. No grant creation, network, or dispatch.
const {assessOpportunity}=require("../scout/assessment");
function evaluateScoutPreparation({kernel,coordinator,assignmentId,grantId,policyVersionId,intentId}={}){
 const assignment=coordinator?.data?.assignments?.get(assignmentId);
 const work=assignment&&coordinator.getWork(assignment.workId);
 if(!kernel||!work||!assignment||work.missionType!=="DISCOVER_CANDIDATE"||
 work.state!=="ASSIGNED"||work.budget?.maxCost!==0||assignment.roleId!=="SMART_SCOUT"||
 assignment.status!=="ACTIVE"||assignment.workId!==work.id||assignment.organizationId!==work.organizationId||
 !work.authorityRefs?.includes(grantId)||!intentId)throw Error("scout_preparation_scope_invalid");
 const payload={workId:work.id,assignmentId:assignment.id,mode:"INTERNAL_EVIDENCE_GAP_ONLY"};
 const auth=kernel.authorize({actorId:assignment.actorRef,intentId,grantId,policyVersionId,
 actionType:"scout.prepare",resourceScope:"organization:"+work.organizationId+":work:"+work.id,payload});
 if(!auth.ok)throw Error("scout_preparation_authority_denied:"+auth.code);
 const assessment=assessOpportunity({observations:[],unknowns:["No verified market observations supplied"],productReadiness:"UNKNOWN"});
 return Object.freeze({kind:"ScoutPreparationAssessment",workId:work.id,assignmentId:assignment.id,
 authorityRef:auth.grant.id,policyDecisionRef:auth.decision.id,policyDecision:auth.decision,assessment,
 classification:"INTERNAL_EVIDENCE_GAP_ONLY",externalExecutionAuthorized:false,analystAdvanceAuthorized:false});
}
module.exports={evaluateScoutPreparation};
