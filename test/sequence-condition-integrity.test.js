'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {evaluateCondition}=require('../public/generic-exercise-sequence-engine');
test('context conditions evaluate without reassignment errors',()=>{
 const ctx={previousPhase:'top',streak:2,candidateSince:100,timestamp:400,measurements:{}};
 for(const [type,value] of [['previous_phase','top'],['persistence_frames',3],['persistence_duration',300]]) assert.equal(evaluateCondition({type,value},ctx).pass,true);
});
test('missing or nonfinite measurements cannot satisfy numeric conditions',()=>{
 for(const value of [null,undefined,NaN,Infinity,-Infinity,'0']) {
  const ctx={measurements:{m:{value}}};
  for(const c of [{type:'less_than',value:145},{type:'greater_than',value:-1},{type:'range',minimum:0,maximum:180}]) assert.equal(evaluateCondition({...c,measurement:'m'},ctx).pass,false);
 }
});
test('valid zero and finite measurements retain numeric semantics',()=>{
 const ctx={measurements:{m:{value:0}}};
 assert.equal(evaluateCondition({type:'less_than',measurement:'m',value:145},ctx).pass,true);
 assert.equal(evaluateCondition({type:'range',measurement:'m',minimum:0,maximum:180},ctx).pass,true);
});
