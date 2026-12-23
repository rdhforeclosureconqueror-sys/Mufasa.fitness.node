'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fromMoveNet}=require('../public/motion/pose-observation-v2');
const {measure}=require('../motion-lab/movement-intelligence/live-measurements');
function packet(overrides={}){
 const points={shoulder:[200,100],elbow:[200,200],wrist:[300,200],hip:[400,100],ankle:[600,100]};
 return fromMoveNet({video:{width:800,height:400},pose:{score:.95},keypoints:Object.entries(points).map(([n,[x,y]])=>({name:'left_'+n,x,y,score:.95,...overrides[n]}))});
}
const options={side:'left',timestampMs:100};
test('pixel aspect corrected elbow and alignment use shared evaluator',()=>{
 const r=measure(packet(),options);assert.equal(r.qualified,true);assert.ok(Math.abs(r.elbowAngleDegrees-90)<1e-8);assert.ok(r.alignmentDeviationDegrees<1e-8);
});
test('low confidence and predicted landmarks are rejected',()=>{
 for(const p of [packet({wrist:{score:.74}}),packet({elbow:{predicted:true}})])assert.equal(measure(p,options).qualified,false);
});
test('side lock, degenerate geometry and invalid time',()=>{
 assert.equal(measure(packet(),{...options,side:'right'}).qualified,false);
 assert.equal(measure(packet({wrist:{x:200,y:200}}),options).reason,'degenerate_geometry');
 assert.throws(()=>measure(packet(),{...options,timestampMs:60001}),/timestamp/);
});
