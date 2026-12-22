'use strict';
function resolveArmBindings(avatar,body){
 if(body?.status!=='ready'||!body.canonicalMap||typeof avatar?.getObjectByName!=='function')throw new TypeError('unqualified_universal_rig');
 const result={},seen=new Set();
 const ancestor=(a,b)=>{for(let n=b.parent;n;n=n.parent)if(n===a)return true;return false;};
 for(const side of ['left','right']){
  const prefix=side==='left'?'Left':'Right';
  const nodes=['Arm','ForeArm','Hand'].map(suffix=>{
   const name=body.canonicalMap[prefix+suffix];
   const node=typeof name==='string'&&name?avatar.getObjectByName(name):null;
   if(!node?.isBone||seen.has(node)||!node.quaternion||typeof node.quaternion.clone!=='function')throw new TypeError('invalid_universal_bone:'+prefix+suffix);
   seen.add(node);return node;
  });
  if(!ancestor(nodes[0],nodes[1])||!ancestor(nodes[1],nodes[2]))throw new TypeError('invalid_universal_chain:'+side);
  result[side]={upper:nodes[0],elbow:nodes[1],hand:nodes[2],upperRest:nodes[0].quaternion.clone(),elbowRest:nodes[1].quaternion.clone()};
 }
 return result;
}
module.exports=Object.freeze({resolveArmBindings});
