'use strict';
// Explicit camera-plane prior; not observed depth or anatomical qualification.
function frontUpperCandidate(T,binding,direction,plane){
 if(!direction)return null;
 if(plane?.provenance!=='explicit_frontal_plane_prior')throw new TypeError('front_plane_required');
 const bone=binding.upper,child=binding.elbow;
 const x=new T.Vector3(...plane.imageRight),y=new T.Vector3(...plane.imageUp);
 if(![...x.toArray(),...y.toArray(),direction.x,direction.y].every(Number.isFinite)||Math.abs(x.length()-1)>1e-5||Math.abs(y.length()-1)>1e-5||Math.abs(x.dot(y))>1e-5||Math.abs(Math.hypot(direction.x,direction.y)-1)>1e-5)throw new TypeError('invalid_front_plane');
 const origin=bone.getWorldPosition(new T.Vector3()),end=child.getWorldPosition(new T.Vector3());
 const native=end.sub(origin);
 if(native.length()<1e-6)throw new TypeError('degenerate_upper_arm');
 native.normalize();
 const target=x.multiplyScalar(direction.x).add(y.multiplyScalar(direction.y)).normalize();
 const delta=new T.Quaternion().setFromUnitVectors(native,target);
 const desired=delta.multiply(bone.getWorldQuaternion(new T.Quaternion()));
 const parent=bone.parent?bone.parent.getWorldQuaternion(new T.Quaternion()).invert():new T.Quaternion();
 return parent.multiply(desired).normalize().toArray();
}
module.exports=Object.freeze({frontUpperCandidate});
