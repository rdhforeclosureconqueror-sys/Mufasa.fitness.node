(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PocketPTPersonalAvatarCompatibility = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VERSION = "personal-avatar-compatibility-v1.1";
  const REQUIRED_CANONICAL_JOINTS = Object.freeze([
    "Hips", "Spine", "Spine1", "Spine2", "Neck", "Head",
    "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand",
    "RightShoulder", "RightArm", "RightForeArm", "RightHand",
    "LeftUpLeg", "LeftLeg", "LeftFoot",
    "RightUpLeg", "RightLeg", "RightFoot"
  ]);

  function aliasesFor(joint) {
    return Object.freeze([joint, `mixamorig:${joint}`, `mixamorig${joint}`]);
  }

  const ALIASES = Object.freeze(REQUIRED_CANONICAL_JOINTS.reduce((out, joint) => {
    out[joint] = aliasesFor(joint);
    return out;
  }, {}));

  function namesFromSkeleton(skeleton) {
    const bones = Array.isArray(skeleton?.bones) ? skeleton.bones : [];
    return bones.map(b => typeof b === "string" ? b : b?.name).filter(Boolean);
  }

  function buildCanonicalMap(boneNames) {
    const available = Array.isArray(boneNames) ? boneNames : [];
    const map = {};
    const unmapped = [];
    REQUIRED_CANONICAL_JOINTS.forEach(joint => {
      const matches = available.filter(name => (ALIASES[joint] || [joint]).includes(name));
      if (matches.length === 1) map[joint] = matches[0];
      else unmapped.push({ joint, reason: matches.length ? "ambiguous" : "missing", matches });
    });
    return { map, unmapped, mappedCount: Object.keys(map).length, requiredCount: REQUIRED_CANONICAL_JOINTS.length };
  }

  // The existing Gym Compatibility IDs remain the only canonical rig naming
  // vocabulary. Anatomical motion channels are a separate semantic layer.
  const PARENTS = Object.freeze({
    Hips:Object.freeze([]),Spine:Object.freeze(["Hips"]),Spine1:Object.freeze(["Spine"]),Spine2:Object.freeze(["Spine1"]),
    Neck:Object.freeze(["Spine1","Spine2"]),Head:Object.freeze(["Neck"]),
    ...Object.fromEntries(["Left","Right"].flatMap(side=>[
      [side+"Shoulder",Object.freeze(["Spine1","Spine2"])],
      [side+"Arm",Object.freeze([side+"Shoulder"])],
      [side+"ForeArm",Object.freeze([side+"Arm"])],
      [side+"Hand",Object.freeze([side+"ForeArm"])],
      [side+"UpLeg",Object.freeze(["Hips"])],
      [side+"Leg",Object.freeze([side+"UpLeg"])],
      [side+"Foot",Object.freeze([side+"Leg"])]
    ]))
  });

  // Qualify the *mounted* hierarchy, not only a saved list of names.
  // Explicit member mapping is authoritative when provided; never fill holes
  // by guessing or silently choose among duplicate native bone names.
  function qualifyCanonicalRig(avatar, explicitMap){
    const issues=[],map={},nodes=new Map(),resolved=new Map(),seenNodes=new Set();
    const issue=(code,joint=null,detail=null)=>issues.push({code,joint,detail});
    const result=()=>Object.freeze({status:issues.length?"failed":"ready",canonicalMap:Object.freeze({...map}),
      mappedCount:Object.keys(map).length,requiredCount:REQUIRED_CANONICAL_JOINTS.length,
      firstFailure:issues.length?Object.freeze({...issues[0]}):null,issues:Object.freeze(issues.map(Object.freeze)),
      namingQualified:issues.length===0,anatomicalAxesQualified:false,animationEligible:false});
    if(!avatar||typeof avatar.traverse!=="function"){issue("RIG_UNAVAILABLE");return result();}
    avatar.traverse(node=>{
      if(!node?.isBone||typeof node.name!=="string"||!node.name||seenNodes.has(node))return;
      seenNodes.add(node);
      const matches=nodes.get(node.name)||[];matches.push(node);nodes.set(node.name,matches);
    });
    let proposed;
    if(explicitMap!==undefined){
      if(!explicitMap||typeof explicitMap!=="object"||Array.isArray(explicitMap)){issue("CANONICAL_MAP_INVALID");return result();}
      proposed=explicitMap;
      for(const key of Object.keys(proposed))if(!REQUIRED_CANONICAL_JOINTS.includes(key))issue("CANONICAL_JOINT_UNKNOWN",key);
    }else{
      const inferred=buildCanonicalMap([...nodes.entries()].flatMap(([name,list])=>list.map(()=>name)));
      proposed=inferred.map;
      for(const entry of inferred.unmapped)issue(entry.reason==="ambiguous"?"NATIVE_BONE_AMBIGUOUS":"CANONICAL_JOINT_MISSING",entry.joint,entry.matches.join(", "));
      if(issues.length)return result();
    }
    const used=new Map();
    for(const id of REQUIRED_CANONICAL_JOINTS){
      const name=Object.prototype.hasOwnProperty.call(proposed,id)?proposed[id]:null;
      if(typeof name!=="string"||!name){issue("CANONICAL_JOINT_MISSING",id);continue;}
      const matches=nodes.get(name)||[];
      if(matches.length!==1){issue(matches.length?"NATIVE_BONE_AMBIGUOUS":"NATIVE_BONE_MISSING",id,name);continue;}
      const node=matches[0];
      if(used.has(node)){issue("NATIVE_BONE_REUSED",id,used.get(node));continue;}
      used.set(node,id);resolved.set(id,node);map[id]=name;
    }
    if(issues.length)return result();
    for(const [id,node] of resolved){
      let current=node.parent,parentId=null;const visited=new Set([node]);
      while(current){
        if(visited.has(current)){issue("RIG_PARENT_CYCLE",id);break;}
        visited.add(current);
        if(used.has(current)){parentId=used.get(current);break;}
        current=current.parent;
      }
      const allowed=PARENTS[id];
      if(allowed.length?!allowed.includes(parentId):parentId!==null)
        issue("CANONICAL_PARENT_MISMATCH",id,parentId);
    }
    return result();
  }

  // E.2B1: geometric body frame from the qualified rest skeleton. Anatomical
  // left/up/forward is a right-handed basis (X=left, Y=up, Z=forward).
  // The cross product alone cannot establish the sign of anatomical forward.
  function calibrateBodyFrame(THREE,avatar,options={}){
    const fail=(code,detail=null)=>Object.freeze({status:"failed",code,detail,bodyFrameQualified:false,
      anatomicalAxesQualified:false,animationEligible:false});
    if(!THREE?.Vector3||!THREE?.Quaternion||!THREE?.Matrix4||options.restPoseValid!==true)
      return fail("REST_FRAME_INPUT_REQUIRED");
    const naming=qualifyCanonicalRig(avatar,options.canonicalMap);
    if(naming.status!=="ready")return fail("CANONICAL_RIG_NOT_QUALIFIED",naming.firstFailure);
    const nodes=new Map();
    avatar.traverse(n=>{if(n.isBone&&n.name){const list=nodes.get(n.name)||[];list.push(n);nodes.set(n.name,list);}});
    const bone=id=>nodes.get(naming.canonicalMap[id])[0];
    const V=THREE.Vector3,point=n=>n.getWorldPosition(new V());
    const valid=v=>v.toArray().every(Number.isFinite);
    const unit=v=>valid(v)&&v.length()>1e-8?v.normalize():null;
    const frozen=v=>Object.freeze({x:v.x,y:v.y,z:v.z});
    avatar.updateMatrixWorld(true);
    for(const id of REQUIRED_CANONICAL_JOINTS){
      const node=bone(id),det=node.matrixWorld.determinant();
      if(!Number.isFinite(det)||det<=0||!valid(point(node)))return fail("RIG_TRANSFORM_INVALID",id);
    }
    const lh=point(bone("LeftUpLeg")),rh=point(bone("RightUpLeg")),ls=point(bone("LeftArm")),rs=point(bone("RightArm"));
    const hipCenter=lh.clone().add(rh).multiplyScalar(.5),shoulderCenter=ls.clone().add(rs).multiplyScalar(.5);
    const torso=shoulderCenter.clone().sub(hipCenter),scale=torso.length();
    if(!Number.isFinite(scale)||scale<=1e-8)return fail("BODY_TORSO_DEGENERATE");
    const hipLine=lh.clone().sub(rh),shoulderLine=ls.clone().sub(rs);
    if(hipLine.length()<scale*.02||shoulderLine.length()<scale*.02)return fail("BODY_LATERAL_DEGENERATE");
    const hipLeft=unit(hipLine),shoulderLeft=unit(shoulderLine);
    if(!hipLeft||!shoulderLeft||hipLeft.dot(shoulderLeft)<.8)return fail("BODY_LATERAL_INCONSISTENT");
    const left=unit(hipLeft.clone().add(shoulderLeft)),rawUp=unit(torso);
    if(!left||!rawUp||Math.abs(rawUp.dot(left))>.35)return fail("BODY_UP_INCONSISTENT");
    const up=unit(rawUp.clone().addScaledVector(left,-rawUp.dot(left))),forward=up&&unit(left.clone().cross(up));
    if(!up||!forward)return fail("BODY_FRAME_DEGENERATE");
    // Optional toe-base names use the existing exact native alias convention.
    // A caller with a foreign rig can explicitly map each toe to a native node.
    // Do not invent a missing toe or treat a free-form forward vector as evidence.
    const custom=options.toeMap;
    if(custom!==undefined&&(!custom||typeof custom!=="object"||Array.isArray(custom)||
      !["Left","Right"].every(s=>typeof custom[s+"ToeBase"]==="string"&&custom[s+"ToeBase"])||
      Object.keys(custom).some(k=>!["LeftToeBase","RightToeBase"].includes(k))))return fail("TOE_MAP_INVALID");
    const toeEvidence=[],missing=[];
    for(const side of ["Left","Right"]){
      const id=side+"ToeBase",names=custom?[custom[id]]:aliasesFor(id);
      const matches=names.flatMap(n=>nodes.get(n)||[]);
      if(matches.length>1)return fail("FORWARD_REFERENCE_AMBIGUOUS",id);
      if(!matches.length){if(custom)return fail("FORWARD_REFERENCE_MISSING",id);missing.push(id);continue;}
      const toe=matches[0],foot=bone(side+"Foot");
      let parent=toe.parent;const seen=new Set([toe]);
      while(parent&&parent!==foot&&!seen.has(parent)){seen.add(parent);parent=parent.parent;}
      if(parent!==foot)return fail("FORWARD_REFERENCE_HIERARCHY_INVALID",id);
      if(!Number.isFinite(toe.matrixWorld.determinant())||toe.matrixWorld.determinant()<=0)return fail("FORWARD_REFERENCE_TRANSFORM_INVALID",id);
      const d=point(toe).sub(point(foot));d.addScaledVector(up,-d.dot(up));d.addScaledVector(left,-d.dot(left));
      // Keep the lateral/up component removed only for sign determination;
      // reject near-zero sagittal evidence rather than normalizing noise.
      const full=point(toe).distanceTo(point(foot));
      if(!Number.isFinite(full)||full<scale*.01||!valid(d)||d.length()<full*.25)return fail("FORWARD_REFERENCE_DEGENERATE",id);
      const alignment=d.normalize().dot(forward);
      toeEvidence.push(Object.freeze({id,nativeName:toe.name,alignment}));
      if(alignment<.8)return fail("BODY_FORWARD_LATERALITY_CONFLICT",id);
    }
    const root=bone("Hips"),q=root.getWorldQuaternion(new THREE.Quaternion());
    if(!q.toArray().every(Number.isFinite)||Math.abs(q.length()-1)>1e-5)return fail("ROOT_FRAME_ROTATION_INVALID");
    const inv=q.clone().invert(),basis=Object.freeze({x:frozen(left),y:frozen(up),z:frozen(forward)});
    const localBasis=Object.freeze({x:frozen(left.clone().applyQuaternion(inv)),y:frozen(up.clone().applyQuaternion(inv)),z:frozen(forward.clone().applyQuaternion(inv))});
    return Object.freeze({status:missing.length?"candidate":"ready",schemaVersion:1,canonicalMap:naming.canonicalMap,
      bodyFrameQualified:missing.length===0,anatomicalAxesQualified:false,animationEligible:false,
      convention:"x_anatomical_left_y_up_z_forward",restPoseAttested:true,originWorld:frozen(point(root)),
      torsoScaleWorld:scale,worldBasis:basis,hipsLocalBasis:localBasis,forwardEvidence:Object.freeze(toeEvidence),
      missingForwardReferences:Object.freeze(missing),forwardProvenance:missing.length?"cross_product_unconfirmed":"bilateral_toe_geometry",
      limitations:Object.freeze(["rest_pose_attestation_not_visual_approval","joint_specific_axes_not_calibrated","no_human_ROM_claim"])});
  }

  // Reference frames are geometry, not approved anatomical motion limits.
  // Use canonical IDs from the existing naming authority; do not assign
  // exercise-specific native Euler offsets or infer a hinge sign from a line.
  const JOINT_REFERENCE_SEGMENTS=Object.freeze({
    Spine:"Spine1",Spine1:"Spine2",Spine2:"Neck",Neck:"Head",
    LeftArm:"LeftForeArm",LeftForeArm:"LeftHand",LeftUpLeg:"LeftLeg",LeftLeg:"LeftFoot",
    RightArm:"RightForeArm",RightForeArm:"RightHand",RightUpLeg:"RightLeg",RightLeg:"RightFoot"
  });
  function calibrateJointReferenceFrames(THREE,avatar,options={}){
    const fail=(code,detail=null)=>Object.freeze({status:"failed",code,detail,referenceFramesQualified:false,
      anatomicalAxesQualified:false,animationEligible:false});
    const body=calibrateBodyFrame(THREE,avatar,options);
    if(body.status!=="ready")return fail("BODY_FRAME_NOT_QUALIFIED",body.code||body.missingForwardReferences);
    const byName=new Map();
    avatar.traverse(n=>{if(n.isBone&&n.name)byName.set(n.name,n);});
    const bone=id=>byName.get(body.canonicalMap[id]),V=THREE.Vector3;
    const vector=p=>new V(p.x,p.y,p.z),pack=v=>Object.freeze({x:v.x,y:v.y,z:v.z});
    const axes=body.worldBasis,refs={forward:vector(axes.z),up:vector(axes.y),left:vector(axes.x)};
    const frames={};
    const point=n=>n.getWorldPosition(new V());
    const finite=v=>v.toArray().every(Number.isFinite);
    // Quaternion conversion requires a proper rigid rotational component:
    // reject nonuniform scale and sheared bone matrices, never approximate.
    function rigidRotation(node){
      const e=node.matrixWorld.elements;
      const columns=[new V(e[0],e[1],e[2]),new V(e[4],e[5],e[6]),new V(e[8],e[9],e[10])];
      const lengths=columns.map(v=>v.length()),max=Math.max(...lengths),min=Math.min(...lengths);
      if(!lengths.every(Number.isFinite)||min<=1e-9||(max-min)/max>1e-3)return null;
      columns.forEach(v=>v.normalize());
      if(Math.max(Math.abs(columns[0].dot(columns[1])),Math.abs(columns[0].dot(columns[2])),Math.abs(columns[1].dot(columns[2])))>1e-3||
        columns[0].clone().cross(columns[1]).dot(columns[2])<.999)return null;
      const q=node.getWorldQuaternion(new THREE.Quaternion());
      return q.toArray().every(Number.isFinite)&&Math.abs(q.length()-1)<1e-4?q.normalize():null;
    }
    for(const [id,childId] of Object.entries(JOINT_REFERENCE_SEGMENTS)){
      const node=bone(id),child=bone(childId);
      const segment=point(child).sub(point(node)),length=segment.length();
      if(!finite(segment)||length<body.torsoScaleWorld*.005)return fail("JOINT_REFERENCE_SEGMENT_DEGENERATE",id);
      const q=rigidRotation(node);
      if(!q)return fail("JOINT_REFERENCE_TRANSFORM_NONRIGID",id);
      const y=segment.normalize();
      // A stable secondary direction is projected into the plane orthogonal
      // to the long axis. Keep the chosen source in the report.
      let z,reference;
      for(const key of ["forward","up","left"]){
        const candidate=refs[key].clone().addScaledVector(y,-refs[key].dot(y));
        if(candidate.length()>=.25){z=candidate.normalize();reference=key;break;}
      }
      if(!z)return fail("JOINT_REFERENCE_BASIS_DEGENERATE",id);
      const x=y.clone().cross(z).normalize();z=x.clone().cross(y).normalize();
      const inv=q.clone().invert(),local={x:pack(x.clone().applyQuaternion(inv)),y:pack(y.clone().applyQuaternion(inv)),z:pack(z.clone().applyQuaternion(inv))};
      frames[id]=Object.freeze({canonicalId:id,nativeName:node.name,childCanonicalId:childId,childNativeName:child.name,
        lengthWorld:length,reference,worldBasis:Object.freeze({x:pack(x),y:pack(y),z:pack(z)}),
        boneLocalBasis:Object.freeze(local),restLocalQuaternion:Object.freeze(node.quaternion.toArray()),
        frameKind:"geometric_segment_reference",hingeDirectionQualified:false,limitsQualified:false});
    }
    return Object.freeze({status:"ready",schemaVersion:1,bodyFrame:body,frames:Object.freeze(frames),
      referenceFrameCount:Object.keys(frames).length,referenceFramesQualified:true,anatomicalAxesQualified:false,
      animationEligible:false,convention:"y_proximal_to_distal_z_projected_body_reference_x_cross",
      limitations:Object.freeze(["geometry_only_not_anatomical_hinge_sign","hand_foot_and_toe_articulation_not_calibrated","joint_range_limits_not_reviewed"])});
  }

  // Signed engineering hinge convention for neutral, near-extended limbs.
  // This is a rig calibration hypothesis, not a clinical joint-axis measurement.
  // Positive elbow flexion moves the distal segment toward anterior; positive
  // knee flexion toward posterior. Do not use a global Euler axis.
  const HINGE_REFERENCES=Object.freeze({
    LeftForeArm:Object.freeze({semanticId:"left_elbow",proximal:"LeftArm",direction:1}),
    RightForeArm:Object.freeze({semanticId:"right_elbow",proximal:"RightArm",direction:1}),
    LeftLeg:Object.freeze({semanticId:"left_knee",proximal:"LeftUpLeg",direction:-1}),
    RightLeg:Object.freeze({semanticId:"right_knee",proximal:"RightUpLeg",direction:-1})
  });
  function calibrateSignedHingeAxes(THREE,avatar,options={}){
    const fail=(code,detail=null)=>Object.freeze({status:"failed",code,detail,
      signedHingeReferencesQualified:false,anatomicalAxesQualified:false,animationEligible:false});
    const ref=calibrateJointReferenceFrames(THREE,avatar,options);
    if(ref.status!=="ready")return fail("JOINT_REFERENCE_FRAMES_NOT_QUALIFIED",ref.code);
    const V=THREE.Vector3,vec=p=>new V(p.x,p.y,p.z),pack=v=>Object.freeze({x:v.x,y:v.y,z:v.z});
    const forward=vec(ref.bodyFrame.worldBasis.z),axes={};
    for(const [id,rule] of Object.entries(HINGE_REFERENCES)){
      const frame=ref.frames[id],proximal=ref.frames[rule.proximal],d=vec(frame.worldBasis.y),p=vec(proximal.worldBasis.y);
      const neutralAngle=THREE.MathUtils.radToDeg(p.angleTo(d));
      if(!Number.isFinite(neutralAngle)||neutralAngle>35)return fail("HINGE_REST_NOT_NEAR_EXTENDED",id);
      const desired=forward.clone().multiplyScalar(rule.direction);
      desired.addScaledVector(d,-desired.dot(d));
      if(desired.length()<.25)return fail("HINGE_FLEXION_REFERENCE_DEGENERATE",id);
      desired.normalize();
      const axis=d.clone().cross(desired).normalize();
      if(Math.abs(axis.dot(p))>.25)return fail("HINGE_REST_PLANE_INCONSISTENT",id);
      // Convert world reference to the existing bone-local orthonormal frame
      // without assuming native axes or looking up a second bone-name vocabulary.
      const w=frame.worldBasis,l=frame.boneLocalBasis;
      const local=vec(l.x).multiplyScalar(axis.dot(vec(w.x)))
        .addScaledVector(vec(l.y),axis.dot(vec(w.y))).addScaledVector(vec(l.z),axis.dot(vec(w.z))).normalize();
      const distalLocal=vec(l.y);
      const tangentLocal=local.clone().cross(distalLocal).normalize();
      const offset=THREE.MathUtils.radToDeg(Math.atan2(axis.dot(p.clone().cross(d)),p.dot(d)));
      if(!Number.isFinite(offset)||!local.toArray().every(Number.isFinite))return fail("HINGE_REFERENCE_INVALID",id);
      axes[rule.semanticId]=Object.freeze({canonicalId:id,nativeName:frame.nativeName,
        proximalCanonicalId:rule.proximal,childCanonicalId:frame.childCanonicalId,
        restLocalQuaternion:frame.restLocalQuaternion,positiveAxisBoneLocal:pack(local),
        distalDirectionBoneLocal:pack(distalLocal),positiveFlexionTangentBoneLocal:pack(tangentLocal),
        positiveAxisWorld:pack(axis),positiveFlexionTangentWorld:pack(desired),
        restSegmentAngleDegrees:neutralAngle,signedRestPlaneOffsetDegrees:offset,
        convention:rule.direction===1?"anterior_elbow_flexion":"posterior_knee_flexion",
        provenance:"qualified_rest_geometry_plus_explicit_anatomical_convention",
        clinicalAxisVerified:false,limitsQualified:false});
    }
    return Object.freeze({status:"ready",schemaVersion:1,canonicalMap:ref.bodyFrame.canonicalMap,
      axes:Object.freeze(axes),signedHingeReferenceCount:Object.keys(axes).length,
      signedHingeReferencesQualified:true,anatomicalAxesQualified:false,animationEligible:false,
      limitations:Object.freeze(["neutral_rest_pose_convention_not_measured_joint_axis","rest_relative_not_absolute_anatomical_zero","no_range_of_motion_limits","other_articulations_not_calibrated"])});
  }

  // E.5A: retain existing canonical hand/foot support IDs; qualify anatomical
  // reference geometry, not a guessed skin thickness or a measured floor.
  function calibrateSupportReferences(THREE,avatar,options={}){
    const fail=(code,detail=null)=>Object.freeze({status:"failed",code,detail,supportReferencesQualified:false,
      groundContactVerified:false,physicalSurfaceVerified:false,animationEligible:false});
    const body=calibrateBodyFrame(THREE,avatar,options);
    if(body.status!=="ready")return fail("SUPPORT_BODY_FRAME_REQUIRED",body.code||body.missingForwardReferences);
    const V=THREE.Vector3,pack=v=>Object.freeze({x:v.x,y:v.y,z:v.z}),vec=p=>new V(p.x,p.y,p.z);
    const byName=new Map(),used=new Set(Object.values(body.canonicalMap));
    avatar.traverse(n=>{if(n.isBone&&n.name){const list=byName.get(n.name)||[];list.push(n);byName.set(n.name,list);}});
    const fingerIds=["Left","Right"].flatMap(s=>["Index1","Middle1","Pinky1"].map(f=>s+"Hand"+f));
    const custom=options.fingerMap;
    if(custom!==undefined&&(!custom||typeof custom!=="object"||Array.isArray(custom)||
      Object.keys(custom).length!==fingerIds.length||!fingerIds.every(id=>typeof custom[id]==="string"&&custom[id])))
      return fail("SUPPORT_FINGER_MAP_INVALID");
    const find=id=>{
      const names=custom?[custom[id]]:aliasesFor(id);
      const matches=names.flatMap(n=>byName.get(n)||[]);
      return matches.length===1?matches[0]:null;
    };
    const point=n=>n.getWorldPosition(new V());
    const finite=v=>v.toArray().every(Number.isFinite);
    function rigid(node){
      const e=node.matrixWorld.elements,c=[new V(e[0],e[1],e[2]),new V(e[4],e[5],e[6]),new V(e[8],e[9],e[10])],l=c.map(v=>v.length()),max=Math.max(...l),min=Math.min(...l);
      if(!e.every(Number.isFinite)||min<=1e-9||(max-min)/max>1e-3)return false;
      c.forEach(v=>v.normalize());
      return Math.max(Math.abs(c[0].dot(c[1])),Math.abs(c[0].dot(c[2])),Math.abs(c[1].dot(c[2])))<=1e-3&&c[0].clone().cross(c[1]).dot(c[2])>=.999;
    }
    const descendant=(node,ancestor)=>{for(let n=node?.parent;n;n=n.parent)if(n===ancestor)return true;return false;};
    const refs={};
    avatar.updateWorldMatrix(true,true);
    function record(id,node,referencePoint,normal,kind,evidence){
      if(!rigid(node)||!finite(referencePoint)||!finite(normal)||Math.abs(normal.length()-1)>1e-5)return null;
      const inv=node.getWorldQuaternion(new THREE.Quaternion()).invert();
      return Object.freeze({id,nativeName:node.name,kind,pointBoneLocal:pack(node.worldToLocal(referencePoint.clone())),
        normalBoneLocal:pack(normal.clone().applyQuaternion(inv).normalize()),evidence:Object.freeze(evidence),
        referencePointWorld:pack(referencePoint),referenceNormalWorld:pack(normal),
        physicalSurfaceVerified:false,groundContactVerified:false});
    }
    for(const side of ["Left","Right"]){
      const prefix=side.toLowerCase(),hand=byName.get(body.canonicalMap[side+"Hand"])[0],foot=byName.get(body.canonicalMap[side+"Foot"])[0];
      const fingers=["Index1","Middle1","Pinky1"].map(f=>find(side+"Hand"+f));
      if(fingers.some(n=>!n||used.has(n.name)||!descendant(n,hand)||!rigid(n))||new Set(fingers).size!==3)
        return fail("SUPPORT_PALM_REFERENCE_UNQUALIFIED",side);
      fingers.forEach(n=>used.add(n.name));
      const [index,middle,pinky]=fingers.map(point),origin=point(hand);
      const axis=middle.clone().sub(origin),a=index.clone().sub(origin),b=pinky.clone().sub(origin);
      if([axis,a,b].some(v=>!finite(v)||v.length()<body.torsoScaleWorld*.005))return fail("SUPPORT_PALM_GEOMETRY_DEGENERATE",side);
      axis.normalize();
      // Same signed mirrored index/pinky convention as existing semantic palm policy.
      const normal=a.clone().cross(b).multiplyScalar(side==="Left"?-1:1);
      const area=normal.length(),scale=a.length()*b.length();
      if(!Number.isFinite(area)||area/scale<.05)return fail("SUPPORT_PALM_GEOMETRY_DEGENERATE",side);
      normal.addScaledVector(axis,-normal.dot(axis));
      if(normal.length()/scale<.05)return fail("SUPPORT_PALM_GEOMETRY_DEGENERATE",side);
      normal.normalize();
      const palmCenter=index.clone().add(middle).add(pinky).multiplyScalar(1/3).lerp(origin,.5);
      const palm=record(prefix+"_hand",hand,palmCenter,normal,"skeletal_palm_center_proxy",fingers.map(n=>n.name));
      if(!palm)return fail("SUPPORT_PALM_TRANSFORM_INVALID",side);
      const ring=find(side+"HandRing1");
      const fingerRoots=ring&&!used.has(ring.name)&&descendant(ring,hand)&&rigid(ring)?
        [...palm.evidence,ring.name]:palm.evidence;
      refs[palm.id]=Object.freeze({...palm,fingerRoots:Object.freeze(fingerRoots)});
      const toeName=body.forwardEvidence.find(e=>e.id===side+"ToeBase")?.nativeName,toe=byName.get(toeName)?.[0];
      if(!toe||!descendant(toe,foot)||!rigid(foot)||!rigid(toe))return fail("SUPPORT_TOE_REFERENCE_UNQUALIFIED",side);
      const toePoint=point(toe),footAxis=toePoint.clone().sub(point(foot));
      if(!finite(footAxis)||footAxis.length()<body.torsoScaleWorld*.005)return fail("SUPPORT_TOE_GEOMETRY_DEGENERATE",side);
      // Use declared rest body-down as an engineering sole-facing reference.
      // This is not a measured plantar surface normal; toe articulation owns
      // the local reference so it follows the toe bone instead of the ankle.
      const toeNormal=vec(body.worldBasis.y).negate().normalize();
      const toeRef=record(prefix+"_foot",toe,toePoint,toeNormal,"toe_base_center_proxy",[foot.name,toe.name]);
      if(!toeRef)return fail("SUPPORT_TOE_TRANSFORM_INVALID",side);
      refs[toeRef.id]=toeRef;
    }
    return Object.freeze({status:"ready",schemaVersion:1,canonicalMap:body.canonicalMap,references:Object.freeze(refs),
      referenceCount:Object.keys(refs).length,supportReferencesQualified:true,physicalSurfaceVerified:false,
      groundContactVerified:false,animationEligible:false,
      limitations:Object.freeze(["palm_center_and_toe_base_skeletal_proxies","toe_normal_declared_rest_body_down","no_skin_offset_or_mesh_contact_validation"])});
  }

  function animationNames(input) {
    const animations = Array.isArray(input?.animations) ? input.animations : [];
    return animations.map(a => typeof a === "string" ? a : a?.name).filter(Boolean);
  }

  function classifyEmbeddedAnimations(input) {
    return animationNames(input).map(name => ({ name, embedded: true, stackingRisk: true, policy: "disable-before-pocketpt-custom-motion" }));
  }

  function inspect(input) {
    const avatar = input?.avatar || null;
    const skeleton = input?.skeleton || null;
    const mounted = Boolean(input?.mounted && avatar);
    const boneNames = namesFromSkeleton(skeleton);
    const mapping = buildCanonicalMap(boneNames);
    const animations = animationNames(input);
    const stages = [
      ["PERSONAL_AVATAR_MOUNTED", mounted, mounted ? "personalized avatar mounted" : "personalized avatar not mounted"],
      ["SKELETON_FOUND", Boolean(skeleton), skeleton ? "skeleton available" : "skeleton missing"],
      ["BONES_INVENTORIED", boneNames.length > 0, boneNames.length ? `${boneNames.length} bones inventoried` : "no bones inventoried"],
      ["CANONICAL_MAP_RESOLVED", mapping.unmapped.length === 0, mapping.unmapped.length ? `${mapping.unmapped.length} required joints unresolved` : "all required canonical joints resolved"],
      ["REST_POSE_VALID", input?.restPoseValid === true, input?.restPoseValid === true ? "rest pose explicitly validated" : "rest pose not yet validated"],
      ["EMBEDDED_TRACKS_CLASSIFIED", true, `${animations.length} embedded animation(s) classified`],
      ["ANIMATION_LIBRARY_RESOLVED", animations.length > 0, animations.length ? animations.join(", ") : "no animation clips discovered"],
      ["COMPATIBILITY_CLASSIFIED", mapping.unmapped.length === 0 && input?.restPoseValid === true, "mapping and rest-pose compatibility"]
    ].map(([stage, pass, detail]) => ({ stage, status: pass ? "PASS" : "FAIL", detail }));
    const firstFailure = stages.find(stage => stage.status === "FAIL") || null;
    return {
      version: VERSION,
      avatarId: avatar?.avatarId || avatar?.id || null,
      skeletonProfile: avatar?.skeletonProfile || null,
      boneNames,
      canonicalMap: mapping.map,
      unmapped: mapping.unmapped,
      mappingCoverage: `${mapping.mappedCount}/${mapping.requiredCount}`,
      animations,
      embeddedAnimations: classifyEmbeddedAnimations(input),
      stages,
      firstFailure: firstFailure ? firstFailure.stage : "NONE"
    };
  }

  function formatReport(report) {
    const r = report || {};
    const lines = [
      "POCKETPT PERSONALIZED AVATAR COMPATIBILITY — DEBUG",
      `FIRST FAILURE: ${r.firstFailure || "UNKNOWN"}`,
      `Avatar: ${r.avatarId || "unknown"}`,
      `Skeleton profile: ${r.skeletonProfile || "unknown"}`,
      `Bone mapping: ${r.mappingCoverage || "0/0"}`,
      `Animations: ${(r.animations || []).join(", ") || "none discovered"}`,
      "",
      "=== COMPATIBILITY PIPELINE ==="
    ];
    (r.stages || []).forEach(stage => lines.push(`${stage.status} ${stage.stage} — ${stage.detail}`));
    if ((r.unmapped || []).length) {
      lines.push("", "=== UNRESOLVED CANONICAL JOINTS ===");
      r.unmapped.forEach(item => lines.push(`${item.joint}: ${item.reason}${item.matches?.length ? ` (${item.matches.join(", ")})` : ""}`));
    }
    if ((r.embeddedAnimations || []).length) {
      lines.push("", "=== EMBEDDED TRACK POLICY ===");
      r.embeddedAnimations.forEach(item => lines.push(`${item.name}: ${item.policy}`));
    }
    return lines.join("\n");
  }

  return Object.freeze({ VERSION, REQUIRED_CANONICAL_JOINTS, ALIASES, PARENTS, buildCanonicalMap, qualifyCanonicalRig, calibrateBodyFrame, JOINT_REFERENCE_SEGMENTS, calibrateJointReferenceFrames, HINGE_REFERENCES, calibrateSignedHingeAxes, calibrateSupportReferences, classifyEmbeddedAnimations, inspect, formatReport });
});
