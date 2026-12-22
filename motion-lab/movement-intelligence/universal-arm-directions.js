'use strict';
// Experimental projected directions only; not a qualified avatar animation.
function buildArmDirections(plan){
  if(plan?.mode!=='experimental_universal_2d_targets'||!Array.isArray(plan.frames)||plan.frames.length<3)
    throw new TypeError('invalid_universal_arm_plan');
  const angle=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.hypot(p.x,p.y)>.99&&Math.hypot(p.x,p.y)<1.01?Math.atan2(p.y,p.x):null;
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  let previous=-1;
  const frames=plan.frames.map(f=>{
    if(!Number.isSafeInteger(f.elapsedMs)||f.elapsedMs<=previous)throw new TypeError('invalid_arm_timestamp');
    previous=f.elapsedMs;
    const arms={};
    for(const side of ['left','right']){
      const upper=angle(f.segments?.[side+'_upperArm']),lower=angle(f.segments?.[side+'_forearm']);
      arms[side]={upperImageRadians:upper,forearmImageRadians:lower,
        projectedElbowBendRadians:upper===null||lower===null?null:wrap(lower-upper),
        observed:upper!==null&&lower!==null};
    }
    return {elapsedMs:f.elapsedMs,interruptedBefore:f.interruptedBefore===true,arms};
  });
  return {mode:'experimental_bilateral_arm_directions',durationMs:plan.durationMs,frames,
    depth:'unobserved',axialTwist:'unobserved',animationEligible:false,officialScoring:false};
}
module.exports=Object.freeze({buildArmDirections});
