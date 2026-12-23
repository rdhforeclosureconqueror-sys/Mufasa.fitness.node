'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createLiveCandidateCounter}=require('../public/motion/recorded-movement-analysis');
function fixture(){const c=createLiveCandidateCounter({side:'left'});let t=-100;return {c,feed:(angles,extra={})=>{for(const a of angles)c.observe({timestampMs:t+=100,side:'left',qualified:true,elbowAngleDegrees:a,alignmentDeviationDegrees:0,...extra});return c.snapshot();}};}
test('bottom first counts only completed persistent cycles and shares return bottom',()=>{
 const {c,feed}=fixture();assert.equal(feed([165,165,65,65,165,165,65]).candidateCount,0);
 assert.equal(feed([65]).candidateCount,1);assert.equal(feed([165,165,65,65]).candidateCount,2);
 assert.deepEqual(c.snapshot().events,[{bottomMs:300,topMs:500,endMs:700},{bottomMs:700,topMs:900,endMs:1100}]);
 assert.equal(c.finish().officialScoring,false);assert.throws(()=>feed([65]),/closed/);
});
test('unqualified or misaligned samples interrupt partial cycles',()=>{
 const {feed}=fixture();feed([65,65,165,165]);feed([65],{qualified:false});
 assert.equal(feed([65,65]).candidateCount,0);feed([165,165]);feed([65],{alignmentDeviationDegrees:30});
 assert.equal(feed([65,65]).candidateCount,0);
});
test('clock gaps and invalid side cannot complete an interrupted rep',()=>{
 const {c,feed}=fixture();feed([65,65,165,165]);
 const sample={timestampMs:1000,side:'left',qualified:true,elbowAngleDegrees:65,alignmentDeviationDegrees:0};
 c.observe(sample);assert.equal(c.observe({...sample,timestampMs:1100}).candidateCount,0);
 assert.throws(()=>c.observe({...sample,timestampMs:1200,side:'right'}),/side_mismatch/);
 assert.throws(()=>c.observe(sample),/timestamp/);
 assert.throws(()=>c.observe({...sample,timestampMs:60001}),/timestamp/);
});
test('fresh ascent before return bottom breaks pending cycle',()=>{
 const {feed}=fixture();feed([65,65,165,165,100,165,165]);assert.equal(feed([65,65]).candidateCount,0);
});
