'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {compare}=require('../motion-lab/movement-intelligence/practice-comparison');
const events=[{bottomMs:100,topMs:500,endMs:900},{bottomMs:900,topMs:1500,endMs:2000}];
const previous={schemaVersion:1,protocol:'bottom-first',side:'left',officialScoring:false,events};
const live={state:'running',side:'right',available:true,usableSamples:20,officialScoring:false,candidateCount:1,events:events.slice(0,1)};
test('both candidate counts follow the same elapsed clock',()=>{
 const r=compare({live,previous,elapsedMs:1000});assert.equal(r.difference,0);
 assert.equal(compare({live,previous,elapsedMs:2000}).difference,-1);
});
test('missing evidence is not zero; observed zero is valid',()=>{
 assert.equal(compare({live:{state:'running',available:false},previous,elapsedMs:1000}).current,null);
 assert.equal(compare({live,elapsedMs:1000}).difference,null);
 assert.equal(compare({live:{...live,candidateCount:0,events:[]},previous,elapsedMs:1000}).difference,-1);
});
test('cancelled and completed attempts have distinct results',()=>{
 assert.equal(compare({live:{...live,state:'cancelled'},previous,elapsedMs:1000}).difference,null);
 assert.equal(compare({live:{...live,state:'finished'},previous,elapsedMs:60000}).status,'completed_candidate_comparison');
 assert.throws(()=>compare({live:{...live,state:'finished'},previous,elapsedMs:1000}),/incomplete/);
});
test('reject mismatched count and official score claims',()=>{
 assert.throws(()=>compare({live:{...live,candidateCount:2},previous,elapsedMs:1000}),/invalid_live/);
 assert.throws(()=>compare({live:{...live,officialScoring:true},previous,elapsedMs:1000}),/invalid_live/);
});
