"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {createProductResearchPlanner}=require("../src/business-os/scout/product-research-planner");
const {MATRIX}=require("../src/business-os/command/product-portfolio-evidence");
test("GRM-02A resolves domains, preserves historical status and generates bounded seeds",()=>{
 const plan=createProductResearchPlanner({readPortfolio:()=>({status:"PARTIAL",sources:[{source:MATRIX,status:"READ",sha256:"fixture",features:[{featureId:"nutrition",name:"Nutrition Engine",launchStatus:"Excluded from Version 1"},{featureId:"workout",name:"Workout",launchStatus:"Hold"}]},{source:"rugby-record",domain:"RUGBY_IQ",status:"READ",sha256:"fixture"}]})});
 const n=plan(" Nutrition Lab ");assert.equal(n.capabilities.length,1);assert.equal(n.capabilities[0].recordedLaunchStatus,"Excluded from Version 1");assert.equal(n.currentReadiness,"UNKNOWN");assert.equal(n.queries.length,5);assert.ok(n.queries.some(q=>q.keyword==="calorietracking"&&q.legacyKeyword==="calorie tracking"));
 const r=plan("Rugby HQ");assert.equal(r.historicalSources.length,1);assert.equal(r.capabilities.length,0);assert.ok(r.queries.some(q=>q.keyword==="rugbytackleprogression"&&q.legacyKeyword==="rugby tackle progression"));
 const f=plan("Milele Fit");assert.equal(f.capabilities.length,1);assert.ok(f.queries.some(q=>q.keyword==="fitnesschallenges"&&q.legacyKeyword==="fitness challenges"));
 for(const p of [n,r,f]){assert.equal(p.executionAuthorized,false);assert.equal(p.analystAdvanceAuthorized,false);assert.equal(p.trendStatus,"UNKNOWN");assert.ok(p.queries.every(q=>q.basis==="PRODUCT_DOMAIN_RESEARCH_HYPOTHESIS"))}
 assert.deepEqual(plan("Nutrition Lab"),n);
});
test("GRM-02A rejects unknown products before reading evidence",()=>{
 const plan=createProductResearchPlanner({readPortfolio:()=>{throw Error("unexpected read")}});
 for(const input of ["unknown","",null,{}, "x".repeat(101)])assert.throws(()=>plan(input),/product_unknown/);
});
test("GRM-02A missing portfolio does not invent capabilities or readiness",()=>{
 const p=createProductResearchPlanner({readPortfolio:()=>({status:"UNAVAILABLE",sources:[]})})("rugby");
 assert.deepEqual(p.capabilities,[]);assert.deepEqual(p.historicalSources,[]);assert.equal(p.currentReadiness,"UNKNOWN");assert.equal(p.portfolioStatus,"UNAVAILABLE");
});
