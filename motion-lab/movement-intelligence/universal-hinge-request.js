'use strict';
// Converts explicitly signed anatomical bend measurements into the existing
// hinge session request format. Projected image angles alone are not sufficient.
function buildHingeRequest(THREE,session,bends){
 if(session?.status!=='ready'||!session.calibration?.axes)throw new TypeError('unqualified_hinge_session');
 const axes=session.calibration.axes,request={};
 for(const side of ['left','right']){
  const id=side+'_elbow',bend=bends?.[side];
  if(bend===null)continue;
  const ref=axes[id];
  if(bend?.provenance!=='calibrated_signed_anatomical_bend'||!Number.isFinite(bend.degrees)||!ref||!Number.isFinite(ref.signedRestPlaneOffsetDegrees)||!Array.isArray(ref.restLocalQuaternion)||ref.restLocalQuaternion.length!==4||!ref.restLocalQuaternion.every(Number.isFinite)||Math.abs(Math.hypot(...ref.restLocalQuaternion)-1)>1e-5)
   throw new TypeError('invalid_calibrated_bend:'+id);
  const a=ref.positiveAxisBoneLocal;
  if(!a||![a.x,a.y,a.z].every(Number.isFinite)||Math.abs(Math.hypot(a.x,a.y,a.z)-1)>1e-5)throw new TypeError('invalid_hinge_axis:'+id);
  const delta=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(a.x,a.y,a.z),(bend.degrees-ref.signedRestPlaneOffsetDegrees)*Math.PI/180);
  request[id]=new THREE.Quaternion().fromArray(ref.restLocalQuaternion).multiply(delta).normalize().toArray();
 }
 return request;
}
module.exports=Object.freeze({buildHingeRequest});
