"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {evaluate}=require("../scripts/marketing-bot-scout-analyst-handoff");
const supportedAnalyst=()=>({
 evidence:[{classification:"LIVE_FIRST_PARTY",evidenceRefs:["rugby-pilot-observation"]}],
 problemEvidence:1,productFit:1,readiness:1,productReadiness:"OPERATIONAL"
});
const supportedScout=()=>({
 observations:[{signalType:"EXPLICIT_INTENT",sourceId:"rugby-pilot-observation",evidenceClassification:"LIVE_FIRST_PARTY",freshnessState:"FRESH"}],
 productReadiness:"OPERATIONAL",evidenceStrength:1,sourceReliability:1,recency:1,
 geographicRelevance:1,productFit:1,capabilityReadiness:1
});
test("no market observations fail closed at Scout",()=>{
 const result=evaluate();
 assert.equal(result.scoutDisposition,"INSUFFICIENT_EVIDENCE");
 assert.equal(result.firstFailure,"SCOUT");
 assert.equal(result.gate,"BLOCKED");
 assert.equal(result.experimentAuthorized,false);
});
test("synthetic observations cannot become verified demand",()=>{
 const result=evaluate({scoutInput:{observations:[{signalType:"EXPLICIT_INTENT",sourceId:"controlled-fixture",evidenceClassification:"SYNTHETIC"}],productReadiness:"OPERATIONAL"},analystInput:{evidence:[{classification:"SYNTHETIC",evidenceRefs:["controlled-fixture"]}]}});
 assert.equal(result.scoutDisposition,"REJECT_UNSUPPORTED");
 assert.equal(result.analystDisposition,"REJECT");
 assert.equal(result.gate,"BLOCKED");
 assert.equal(result.platinumCertified,false);
});
test("Analyst cannot execute a campaign even with input evidence",()=>{
 const result=evaluate({analystInput:{requestedAction:"LAUNCH_CAMPAIGN",evidence:[{classification:"VERIFIED_OUTCOME",evidenceRefs:["evidence-1"]}]}});
 assert.equal(result.analystDisposition,"REJECT");
 assert.equal(result.experimentAuthorized,false);
});
test("attention alone remains blocked even when Analyst recommends an experiment",()=>{
 const scoutInput=supportedScout();scoutInput.observations[0].signalType="ATTENTION";
 const result=evaluate({scoutInput,analystInput:supportedAnalyst()});
 assert.equal(result.scoutDisposition,"NEEDS_MORE_EVIDENCE");
 assert.equal(result.analystDisposition,"ADVANCE_TO_EXPERIMENT");
 assert.equal(result.gate,"BLOCKED");
 assert.equal(result.firstFailure,"SCOUT");
 assert.equal(result.liveEnabled,false);
 assert.equal(result.experimentAuthorized,false);
});
test("low-strength intent remains blocked until Scout evidence is sufficient",()=>{
 const result=evaluate({scoutInput:{observations:supportedScout().observations,productReadiness:"OPERATIONAL"},analystInput:supportedAnalyst()});
 assert.equal(result.scoutDisposition,"NEEDS_MORE_EVIDENCE");
 assert.equal(result.gate,"BLOCKED");
 assert.equal(result.firstFailure,"SCOUT");
});
test("sufficient evidence permits advice but never authorizes execution",()=>{
 const result=evaluate({scoutInput:supportedScout(),analystInput:supportedAnalyst()});
 assert.equal(result.scoutDisposition,"SEND_TO_ANALYST");
 assert.equal(result.analystDisposition,"ADVANCE_TO_EXPERIMENT");
 assert.equal(result.gate,"ADVISORY_ONLY");
 assert.equal(result.firstFailure,null);
 assert.equal(result.liveEnabled,false);
 assert.equal(result.experimentAuthorized,false);
 assert.equal(result.platinumCertified,false);
});
test("an unresolved Analyst decision remains the first failure after Scout passes",()=>{
 const result=evaluate({scoutInput:supportedScout(),analystInput:{}});
 assert.equal(result.scoutDisposition,"SEND_TO_ANALYST");
 assert.equal(result.analystDisposition,"REQUEST_EVIDENCE");
 assert.equal(result.gate,"BLOCKED");
 assert.equal(result.firstFailure,"ANALYST");
});
