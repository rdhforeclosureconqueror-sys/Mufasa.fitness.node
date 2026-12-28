"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {createCommandCenterService}=require("../src/business-os/command/service");
const {createControlledLiveService}=require("../src/business-os/real-world/controlled-live");
const objective=(id,title,priority="HIGH",status="ACTIVE")=>({id,objective:title,priority,status});
const work=(id,objectiveRef,state,extra={})=>({id,objectiveRef,state,missionType:"DISCOVER_CANDIDATE",...extra});
function fixture({objectives=[],work:items=[],events=[],live=createControlledLiveService(),connected=true,scope="MARKETING_PREPARATION_ONLY"}={}){
 const service=createCommandCenterService({controlledLiveService:live,organizationReader:()=>({scope,status:objectives.length?"PREPARATION_INTAKE_ONLY":"NO_ACTIVITY_OBSERVED",objectives,work:items,events}),...(connected?{modelGateway:async()=>({answer:"Fixture only"})}:{})});
 return {service,live};
}
test("executive empty source is not enterprise inactivity or a demand to create Test A",()=>{
 const {service,live}=fixture(),before=live.snapshot(),s=service.summary();
 assert.equal(s.executive.state,"NO_ACTIVE_MISSION_OBSERVED");
 assert.equal(s.executive.headline,"No active mission observed");
 assert.match(s.executive.coverage,/Marketing preparation records only/);
 assert.match(s.executive.why,/does not establish that the business is inactive/);
 assert.equal(s.humanActionRequired,"NO EXECUTIVE HUMAN ACTION RECORDED");
 assert.equal(s.operationsActions[0].label,"CREATE CONTROLLED TEST");
 assert.equal(s.operationsActions[0].scope,"CONTROLLED_TEST_A");
 assert.equal(s.executive.executionAuthorized,false);
 assert.deepEqual(live.snapshot(),before);
});
test("active preparation mission takes precedence over unrelated dormant controlled test",()=>{
 const {service,live}=fixture({objectives:[objective("marketing","Prepare push-up campaign")],work:[work("scout","marketing","ELIGIBLE")],events:[{id:"e",type:"WORK_ELIGIBLE",summary:"Preparation work eligible",at:"2026-12-27T12:00:00Z"}]});
 const s=service.summary();assert.equal(s.executive.headline,"Prepare push-up campaign");
 assert.equal(s.executive.primaryMissionId,"marketing");
 assert.equal(s.missions[0].stage,"READY");
 assert.equal(s.executive.counts.active,1);
 assert.match(s.whatHappensNext,/Review the mission/);
 assert.equal(s.whatHappened,"Preparation work eligible");
 assert.equal(s.executive.nextActionKind,"READ_ONLY_RECOMMENDATION");
 assert.equal(s.controlledLive.testAState,"NOT_CREATED");
 assert.equal(live.snapshot().authorizationState,"NOT_AUTHORIZED");
 assert.equal(s.organism.find(x=>x.id==="AUTONOMY").scope,"CONTROLLED_VALIDATION");
});
test("blocked mission remains visible and no approval is invented from a failed work item",()=>{
 const {service}=fixture({objectives:[objective("high","Higher priority","HIGH"),objective("blocked","Blocked mission","LOW"),objective("done","Completed","CRITICAL","COMPLETED")],work:[work("a","high","RUNNING"),work("b","blocked","FAILED",{firstFailure:{code:"DEPENDENCY_UNAVAILABLE"}}),work("c","done","COMPLETED")]});
 const s=service.summary();assert.equal(s.executive.state,"MISSION_BLOCKED");
 assert.equal(s.executive.primaryMissionId,"blocked");
 assert.deepEqual(s.executive.counts,{missions:3,active:2,blocked:1,complete:1});
 assert.equal(s.executive.humanActions.length,0);assert.match(s.whatHappensNext,/blocked work/);
});
test("explicit recorded work approval is scoped, terminal records never create executive demands",()=>{
 const {service}=fixture({objectives:[objective("a","Active"),objective("b","Closed","HIGH","CANCELLED")],work:[work("a1","a","BLOCKED",{humanAction:"Review campaign evidence",firstFailure:{code:"REVIEW_REQUIRED"}}),work("b1","b","BLOCKED",{humanAction:"Obsolete approval"})]});
 const s=service.summary();assert.equal(s.executive.state,"HUMAN_ACTION_RECORDED");
 assert.equal(s.executive.headline,"Review campaign evidence");
 assert.equal(s.executive.humanActions.length,1);assert.equal(s.humanActions[0].scope,"ORGANIZATION");
 assert.equal(s.humanActions[1].scope,"CONTROLLED_TEST_A");
 assert.equal(s.executive.humanActions[0].reason,"REVIEW_REQUIRED");
 assert.equal(s.executive.executionAuthorized,false);
});
test("controlled-live failure remains observable but does not replace unrelated executive mission",()=>{
 const live=createControlledLiveService({clock:()=>new Date("2026-12-27T12:00:00Z")});
 live.create({participantUserId:"fixture"});live.authorize({actor:{userId:"fixture-owner",role:"admin"},validUntil:"2026-12-28T12:00:00Z"});live.kill({actor:{userId:"fixture-owner",role:"admin"},domain:"all",active:true});
 const {service}=fixture({live,objectives:[objective("marketing","Prepare campaign")],work:[work("s","marketing","ELIGIBLE")]});
 const before=live.snapshot(),s=service.summary();
 assert.equal(s.executive.headline,"Prepare campaign");assert.equal(s.executive.firstFailure,null);
 assert.equal(s.firstFailure.stage,"CONTROLLED_LIVE");
 assert.equal(s.controlledLive.firstFailure.code,"KILL_SWITCH_ACTIVE");
 assert.equal(s.operationsActions[0].label,"REVIEW FIRST FAILURE AND EXCEPTION");
 assert.equal(s.controlledLive.killSwitches.all,true);assert.deepEqual(live.snapshot(),before);
});
test("real command availability failure and missing reader coverage remain explicit",async()=>{
 const {service}=fixture({connected:false,scope:"NO_ORGANIZATION_ACTIVITY_READER"});
 const s=service.summary();assert.equal(s.executive.state,"COMMAND_ATTENTION");
 assert.equal(s.executive.firstFailure.code,"MODEL_GATEWAY_UNAVAILABLE");
 assert.match(s.executive.coverage,/No organization activity reader/);
 const fallback=await service.converse({actor:{userId:"fixture"},question:"Where are we?"});
 assert.match(fallback.answer,/Controlled Test A is separate/);
 assert.match(fallback.answer,/No organization activity reader/);
 assert.equal(fallback.classification,"DETERMINISTIC_FALLBACK");
});
