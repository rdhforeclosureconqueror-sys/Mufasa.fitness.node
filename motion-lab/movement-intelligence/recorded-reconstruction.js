(function(root,factory){
  if(typeof module==="object"&&module.exports){
    module.exports=factory(require("../../public/motion/personal-avatar-compatibility"),
      require("../../public/motion/motion-lab-intelligence-adapter"),require("../../public/motion/motion-support-operator-policy"));
  }else{
    root.PocketPTMIRecordedReconstruction=factory(root.PocketPTPersonalAvatarCompatibility,
      root.PocketPTMotionLabIntelligenceAdapter,root.PocketPTMotionSupportOperatorPolicy);
  }
})(globalThis,function(compatibility,adapter,supportPolicy){
  "use strict";
  const zero={x:0,y:0,z:0};
  const chestDirections={down:{x:0,y:-1,z:0},up:{x:0,y:1,z:0},left:{x:-1,y:0,z:0},right:{x:1,y:0,z:0}};
  const source="owner_lab_side_view_engineering_policy_v1";
  // Engineering preview limits in calibrated rest-relative coordinates.
  const hinge={source,coordinateSpace:"rest_relative_hinge_degrees",mode:"reject",
    minDegrees:-8,maxOffAxisSwingDegrees:0.1,maxCorrectionDegrees:0.1};
  const policies=Object.fromEntries(["left","right"].flatMap(side=>[
    [side+"_elbow",{...hinge,maxDegrees:155}],
    [side+"_knee",{...hinge,maxDegrees:150}]
  ]));
  const torso={source,weights:{Spine:.25,Spine1:.35,Spine2:.4},maxRotationDegrees:{Spine:0,Spine1:0,Spine2:0,Neck:0}};
  const sequence={source,maxGapMs:500,maxSampleGapMs:10,maxStepDegrees:60,maxAngularSpeedDegreesPerSecond:650};
  const planar=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.z===0;
  const direction=p=>planar(p)&&Math.abs(Math.hypot(p.x,p.y)-1)<1e-5;
  const segment=(frame,key)=>frame.segments?.[key]?.direction;

  function validPlan(plan){
    if(plan?.schemaVersion!==1||plan.mode!=="experimental_planar_rig_targets"||plan.officialScoring!==false||
      plan.animationEligible!==false||!["left","right"].includes(plan.selectedSide)||
      plan.coordinateSystem?.x!=="mirrored_image_right"||plan.coordinateSystem?.y!=="image_up"||
      plan.coordinateSystem?.z!=="assumed_zero_plane"||plan.coordinateSystem?.units!=="median_projected_torso_length"||
      !Array.isArray(plan.frames)||plan.frames.length<3||plan.frames.length>251||plan.frameCount!==plan.frames.length||
      !Number.isSafeInteger(plan.durationMs)||plan.durationMs<1||plan.durationMs>15000)return false;
    const start=plan.frames[0]?.timestampMs;
    return plan.frames[0]?.elapsedMs===0&&plan.frames.at(-1)?.elapsedMs===plan.durationMs&&plan.frames.every((frame,i)=>
      frame&&Number.isSafeInteger(frame.timestampMs)&&Number.isSafeInteger(frame.elapsedMs)&&
      frame.timestampMs-start===frame.elapsedMs&&(!i||frame.elapsedMs>plan.frames[i-1].elapsedMs)&&
      planar(frame.rootTarget)&&Math.hypot(frame.rootTarget.x,frame.rootTarget.y)<=10&&
      ["torso","upperArm","forearm"].every(key=>direction(segment(frame,key))));
  }

  function compile(THREE,plan,avatar,rigProfile,chestDirection){
    const diagnostics={rigProfile,selectedSide:plan?.selectedSide,oppositeSide:"unobserved_rest_local",
      frameCount:plan?.frameCount,durationMs:plan?.durationMs,trackCount:0,acceptedFrameCount:0,rejectedFrameCount:0,
      solverStatus:"not_run",contactSolvingStatus:"not_run_no_support_evidence",temporalValidationStatus:"not_run",
      axialTwist:"declared_chest_direction_in_image",chestDirection,depth:"unobserved",coordinateSystem:plan?.coordinateSystem,
      evidence:{cycleIndex:plan?.cycleIndex,model:plan?.model,phaseAnchors:plan?.phaseAnchors},
      interpolationSampleCount:0,firstFailure:null,animationEligible:false,officialScoring:false};
    const fail=(code,detail=null,frame=null)=>{
      if(frame)diagnostics.rejectedFrameCount++;
      diagnostics.firstFailure={code,detail,timestampMs:frame?.timestampMs??null,elapsedMs:frame?.elapsedMs??null,mediaTimestampMs:frame?.sourceTimestamp??null,landmarkConfidence:frame?.landmarkConfidence??null};
      diagnostics.unprocessedFrameCount=validPlan(plan)?plan.frameCount-diagnostics.acceptedFrameCount-diagnostics.rejectedFrameCount:null;
      return {status:"failed",code,diagnostics};
    };
    if(!validPlan(plan))return fail("RECORDED_PLAN_INVALID");
    if(!compatibility||!adapter||!supportPolicy)return fail("RECORDED_SOLVER_DEPENDENCY_UNAVAILABLE");
    const vec=p=>new THREE.Vector3(p.x,p.y,p.z);
    if(!Object.hasOwn(chestDirections,chestDirection))return fail("RECORDED_CHEST_DIRECTION_REQUIRED");
    const imageNormal=new THREE.Vector3(0,0,1);
    const firstUp=vec(segment(plan.frames[0],"torso"));
    const sign=imageNormal.clone().cross(firstUp).dot(vec(chestDirections[chestDirection]));
    if(Math.abs(sign)<.7)return fail("RECORDED_CHEST_DIRECTION_CONFLICT",chestDirection,plan.frames[0]);
    imageNormal.multiplyScalar(Math.sign(sign));
    const getWorld=node=>node.getWorldPosition(new THREE.Vector3());
    const update=()=>avatar.updateWorldMatrix(true,true);
    const body=compatibility.calibrateBodyFrame(THREE,avatar,{restPoseValid:true});
    if(body.status!=="ready")return fail(body.code,body.detail);
    const hips=avatar.getObjectByName(body.canonicalMap.Hips);
    const rootRest=hips.position.clone(),rootWorld=getWorld(hips);
    const localScale=hips.parent?hips.parent.worldToLocal(rootWorld.clone().add(new THREE.Vector3(0,body.torsoScaleWorld,0))).distanceTo(rootRest):body.torsoScaleWorld;
    const session=adapter.createHingeConstraintSession({THREE,avatar,compatibility,restPoseValid:true,policies,torso,
      coordinated:{segmentToleranceRatio:.001,supportPolicy},
      sequence:{...sequence,maxRootLocalSpeedUnitsPerSecond:8*localScale}});
    if(session.status!=="ready")return fail(session.code,session.detail);
    diagnostics.solverStatus="initialized";
    const axes=session.calibration.axes;
    const node=id=>avatar.getObjectByName(body.canonicalMap[id]);
    diagnostics.cameraFacingSide=sign>0?"left":"right";
    const chains=[["elbow","upperArm","forearm"]];
    if(plan.frames.every(f=>direction(segment(f,"thigh"))&&direction(segment(f,"lowerLeg"))))chains.push(["knee","thigh","lowerLeg"]);
    diagnostics.observedLegBound=chains.length===2;
    const basis=(along,normal)=>{
      const across=normal.clone().addScaledVector(along,-normal.dot(along)).normalize();
      return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along,across,along.clone().cross(across)));
    };
    const rest=new Map();
    avatar.traverse(n=>{if(n.isBone)rest.set(n,n.quaternion.clone());});
    const bindings=chains.map(([joint,upper,lower])=>{
      const id=plan.selectedSide+"_"+joint,ref=axes[id],proximal=node(ref.proximalCanonicalId),hinged=node(ref.canonicalId),end=node(ref.childCanonicalId);
      const inverse=proximal.getWorldQuaternion(new THREE.Quaternion()).invert();
      const native=basis(getWorld(hinged).sub(getWorld(proximal)).normalize().applyQuaternion(inverse),vec(ref.positiveAxisWorld).applyQuaternion(inverse));
      // Use the aggregate signed bend to disambiguate the planar hinge axis.
      // A single nearly straight frame cannot establish a reliable bend normal.
      const bends=plan.frames.map(frame=>vec(segment(frame,upper)).cross(vec(segment(frame,lower))).z);
      const bend=bends.reduce((sum,value)=>sum+value,0);
      const nearlyStraight=bends.every(value=>Math.abs(value)<.05);
      const calibratedSign=Math.sign(vec(ref.positiveAxisWorld).dot(vec(body.worldBasis.x)))*imageNormal.z;
      const normalSign=nearlyStraight?calibratedSign:Math.abs(bend)>=.05?Math.sign(bend):0;
      return {id,ref,proximal,hinged,end,native,upper,lower,normal:new THREE.Vector3(0,0,normalSign),
        planeSource:nearlyStraight?"calibrated_side_view_prior":"signed_projected_bend"};
    });
    diagnostics.hingePlaneSources=Object.fromEntries(bindings.map(b=>[b.id,b.planeSource]));
    const driven=[hips,...bindings.flatMap(b=>[b.proximal,b.hinged])];
    const rotations=new Map(driven.map(n=>[n,[]])),prior=new Map(),positions=[];
    diagnostics.maxDirectionErrorFromPlanarTargetDegrees=0;
    try{
      for(const binding of bindings){
        if(!binding.normal.z)return fail("RECORDED_HINGE_PLANE_UNRESOLVED",binding.id);
      }
      for(const frame of plan.frames){
        const up=vec(segment(frame,"torso"));
        // Keep the recorded screen direction and the operator-declared
        // chest half-plane. Tracking-side selection alone cannot resolve roll.
        const forward=imageNormal.clone().cross(up).normalize();
        const orientation={upDirection:up,upProvenance:"observed_projected_direction",forwardDirection:forward,forwardProvenance:"declared_posture_prior"};
        const parentRotation=hips.parent?.getWorldQuaternion(new THREE.Quaternion())??new THREE.Quaternion();
        const pose=adapter.solveTorsoOrientation(THREE,body,orientation,parentRotation.toArray());
        if(pose.status!=="ready")return fail(pose.code,pose.detail,frame);
        const target=rootWorld.clone().addScaledVector(vec(frame.rootTarget),body.torsoScaleWorld);
        hips.position.copy(hips.parent?hips.parent.worldToLocal(target):target);
        hips.quaternion.fromArray(pose.localQuaternion);
        update();
        const request=Object.fromEntries(Object.entries(axes).map(([id,ref])=>[id,ref.restLocalQuaternion]));
        for(const b of bindings){
          const upper=vec(segment(frame,b.upper)),lower=vec(segment(frame,b.lower));
          const desired=basis(upper,b.normal).multiply(b.native.clone().invert());
          b.proximal.quaternion.copy(b.proximal.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(desired).normalize());
          const bend=THREE.MathUtils.radToDeg(Math.atan2(b.normal.dot(upper.clone().cross(lower)),upper.dot(lower)));
          const delta=new THREE.Quaternion().setFromAxisAngle(vec(b.ref.positiveAxisBoneLocal),THREE.MathUtils.degToRad(bend-b.ref.signedRestPlaneOffsetDegrees));
          request[b.id]=new THREE.Quaternion().fromArray(b.ref.restLocalQuaternion).multiply(delta).normalize().toArray();
        }
        update();
        diagnostics.solverStatus="running";
        const solved=session.apply(request,[],{orientation,trunkRotationVectorDegrees:zero,neckRotationVectorDegrees:zero},
          undefined,undefined,{elapsedMs:frame.elapsedMs,evidenceId:"recorded-sample-"+frame.timestampMs});
        if(solved.status!=="ready"){
          diagnostics.solverStatus="rejected";
          if(solved.code.startsWith("POSE_SEQUENCE"))diagnostics.temporalValidationStatus="rejected";
          const joint=solved.jointResults?.[solved.detail];
          return fail(solved.code,joint?{joint:solved.detail,code:joint.code,measurement:joint.measurement??null}:solved.detail,frame);
        }
        const errors=bindings.flatMap(b=>[
          getWorld(b.hinged).sub(getWorld(b.proximal)).angleTo(vec(segment(frame,b.upper))),
          getWorld(b.end).sub(getWorld(b.hinged)).angleTo(vec(segment(frame,b.lower)))
        ]).map(THREE.MathUtils.radToDeg);
        const error=Math.max(...errors);
        if(!Number.isFinite(error)||error>12){
          diagnostics.solverStatus="rejected";
          return fail("RECORDED_DIRECTION_RESIDUAL_EXCEEDED",{degrees:Number.isFinite(error)?error:null,limitDegrees:12},frame);
        }
        diagnostics.maxDirectionErrorFromPlanarTargetDegrees=Math.max(diagnostics.maxDirectionErrorFromPlanarTargetDegrees,error);
        diagnostics.acceptedFrameCount++;
        diagnostics.interpolationSampleCount+=solved.sequenceDiagnostics.intermediateSampleCount;
        diagnostics.temporalValidationStatus=solved.sequenceDiagnostics.interpolationQualified?"sampled_skeleton_passed":"first_sample_accepted";
        for(const bone of driven){
          const q=bone.quaternion.clone().normalize();
          if(prior.get(bone)?.dot(q)<0)q.set(-q.x,-q.y,-q.z,-q.w);
          prior.set(bone,q);
          rotations.get(bone).push(...q.toArray());
        }
        positions.push(...hips.position.toArray());
      }
      const times=plan.frames.map(f=>f.elapsedMs/1000);
      const tracks=driven.map(bone=>new THREE.QuaternionKeyframeTrack(bone.uuid+".quaternion",times,rotations.get(bone)));
      tracks.push(new THREE.VectorKeyframeTrack(hips.uuid+".position",times,positions));
      Object.assign(diagnostics,{trackCount:tracks.length,drivenBones:driven.map(bone=>bone.name),solverStatus:"accepted",
        unprocessedFrameCount:0});
      return {status:"ready",clip:new THREE.AnimationClip("experimental-recorded-constraints",plan.durationMs/1000,tracks),diagnostics};
    }finally{
      session.dispose();
      hips.position.copy(rootRest);
      for(const [bone,q] of rest)bone.quaternion.copy(q);
      update();
    }
  }
  return Object.freeze({compile});
});
