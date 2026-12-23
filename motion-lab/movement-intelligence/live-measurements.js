'use strict';
// Input is the authoritative Pose Observation V2 packet, not a display pose.
const {MeasurementEvaluator}=require('../../public/generic-exercise-sequence-engine');
const {pushUp}=require('../../public/exercise-sequence-definitions');
const {isObserved}=require('../../public/motion/pose-observation-v2');
const evaluator=new MeasurementEvaluator(pushUp.measurements.filter(m=>['elbow_angle','body_alignment'].includes(m.id)));
const unit=n=>Number.isFinite(n)&&n>=0&&n<=1;
function measure(packet,{side,timestampMs}={}){
 if(!['left','right'].includes(side))throw TypeError('invalid_side');
 if(!Number.isSafeInteger(timestampMs)||timestampMs<0||timestampMs>60000)throw TypeError('invalid_live_timestamp');
 const reject=reason=>({side,timestampMs,qualified:false,reason,elbowAngleDegrees:null,alignmentDeviationDegrees:null});
 const {width,height}=packet?.frame??{};
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0||width/height<.01||width/height>100||
 packet?.coordinates?.space!=='image-normalized'||packet.coordinates.origin!=='top-left'||packet.coordinates.yAxis!=='image-down')return reject('invalid_geometry');
 if(packet.model?.detector!=='MoveNet'||!unit(packet.confidence?.detector)||packet.confidence.detector<.35)return reject('capture_quality');
 const raw={},landmarks={};
 for(const name of pushUp.requiredLandmarks){
  const p=packet.landmarks?.[side+'_'+name];
  if(!p||p.authoritative!==true||p.provenance!=='OBSERVED_MODEL'||!isObserved(p)||!unit(p.x)||!unit(p.y)||
   !unit(p.detectorConfidence)||!unit(p.trackingConfidence)||Math.min(p.detectorConfidence,p.trackingConfidence)<pushUp.confidence.minimumLandmark)return reject('required_landmark');
  raw[name]=p;landmarks[name]={x:p.x*width/height,y:p.y,confidence:p.detectorConfidence};
 }
 if(Math.hypot(raw.shoulder.x-raw.ankle.x,raw.shoulder.y-raw.ankle.y)<.1)return reject('body_span');
 for(const [a,b] of [['shoulder','elbow'],['elbow','wrist'],['shoulder','hip'],['hip','ankle']]){
  if(Math.hypot(landmarks[a].x-landmarks[b].x,landmarks[a].y-landmarks[b].y)<=1e-8)return reject('degenerate_geometry');
 }
 const evidence=evaluator.evaluateAll({landmarks,timestamp:timestampMs});
 const elbowAngleDegrees=evidence.elbow_angle.value,alignmentDeviationDegrees=evidence.body_alignment.value;
 if(!Number.isFinite(elbowAngleDegrees)||!Number.isFinite(alignmentDeviationDegrees))return reject('invalid_measurement');
 return {side,timestampMs,qualified:true,elbowAngleDegrees,alignmentDeviationDegrees};
}
module.exports=Object.freeze({measure});
