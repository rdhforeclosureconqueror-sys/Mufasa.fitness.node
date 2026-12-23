'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fromReport,countAt,validateTimeline}=require('../motion-lab/movement-intelligence/rep-timeline');
const rep=(a,b,c,segmentIndex=1)=>({segmentIndex,endMs:c,positions:['bottom','top','bottom'].map((position,i)=>({position,segmentIndex,timestampMs:[a,b,c][i]}))});
const report={protocol:'bottom-first',selectedSide:'left',repetitions:[rep(100,500,1000),rep(1000,1500,2000),rep(59000,59500,60000,2)]};
test('counts only completed original repetitions on exact clock boundaries',()=>{
 const t=fromReport(report,60000);
 assert.deepEqual([0,999,1000,1999,2000,59999,60000].map(ms=>countAt(t,ms)),[0,0,1,1,2,2,3]);
 assert.equal(t.officialScoring,false);
});
test('rejects wrong protocol, cross-segment evidence and out-of-order events',()=>{
 assert.throws(()=>fromReport({...report,protocol:'top-first'},60000));
 const r=rep(100,500,1000);r.positions[1].segmentIndex=2;
 assert.throws(()=>fromReport({...report,repetitions:[r]},60000));
 assert.throws(()=>fromReport({...report,repetitions:[rep(100,500,1000),rep(900,1200,1500)]},60000));
});
test('empty qualified report is distinct from absent evidence',()=>{
 assert.equal(countAt(fromReport({...report,repetitions:[]},60000),60000),0);
 assert.throws(()=>countAt(null,0));
});
test('rejects short clips, invalid clocks and official scoring claims',()=>{
 const t=fromReport(report,60000);
 assert.throws(()=>validateTimeline(t,5000));
 assert.throws(()=>validateTimeline({...t,officialScoring:true},60000));
 for(const ms of [-1,60001,NaN])assert.throws(()=>countAt(t,ms));
});
