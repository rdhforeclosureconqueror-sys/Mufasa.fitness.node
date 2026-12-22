(function(root,factory){
  if(typeof module==="object"&&module.exports){
    module.exports=factory(require("../../public/motion/personal-avatar-compatibility"),
      require("../../public/motion/motion-lab-intelligence-adapter"),require("../../public/motion/motion-support-operator-policy"),
      require("../../public/motion/avatar-motion-intelligence-core"));
  }else{
    root.PocketPTMIRecordedReconstruction=factory(root.PocketPTPersonalAvatarCompatibility,
      root.PocketPTMotionLabIntelligenceAdapter,root.PocketPTMotionSupportOperatorPolicy,root.PocketPTAvatarMotionIntelligenceCore);
  }
})(globalThis,function(compatibility,adapter,supportPolicy,core){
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
  const isSquat=plan=>plan?.exerciseId==="bodyweight_squat";
  const wristStationarityLimit=.12; // projected torso units
  const rootCorrectionLimit=.18; // calibrated torso units

  function makeBasis(THREE,along,normal){
    const across=normal.clone().addScaledVector(along,-normal.dot(along)).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along,across,along.clone().cross(across)));
  }

  function palmSetup(THREE,avatar,side,firstUp){
    const result=compatibility.calibrateSupportReferences(THREE,avatar,{restPoseValid:true});
    if(result.status!=="ready")return result;
    const reference=result.references[side+"_hand"];
    const wrist=avatar.getObjectByName(reference.nativeName);
    const fingerRoots=reference.fingerRoots.map(name=>avatar.getObjectByName(name));
    const fingerSegments=[];
    for(const root of fingerRoots){
      let joint=root;
      // Only rotate joints with a single identifiable distal bone.
      while(joint?.children.filter(child=>child.isBone).length===1){
        const tip=joint.children.find(child=>child.isBone);
        if(tip.position.lengthSq()<1e-10)break;
        fingerSegments.push({joint,tip,rest:joint.quaternion.clone()});
        joint=tip;
      }
    }
    const forward=wrist.worldToLocal(fingerRoots[1].getWorldPosition(new THREE.Vector3())).normalize();
    const {x,y,z}=reference.normalBoneLocal;
    const native=makeBasis(THREE,forward,new THREE.Vector3(x,y,z));
    const direction=new THREE.Vector3(Math.sign(firstUp.x),0,0);
    const down=new THREE.Vector3(0,-1,0);
    const worldRotation=makeBasis(THREE,direction,down).multiply(native.invert()).normalize();
    return {status:"ready",wrist,fingerSegments,worldRotation,down,point:new THREE.Vector3(
      reference.pointBoneLocal.x,reference.pointBoneLocal.y,reference.pointBoneLocal.z),normal:new THREE.Vector3(x,y,z)};
  }

  function posePalm(THREE,palm){
    const {wrist,worldRotation,fingerSegments,down}=palm;
    wrist.quaternion.copy(wrist.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(worldRotation).normalize());
    for(const {joint,rest} of fingerSegments)joint.quaternion.copy(rest);
    for(const {joint,tip} of fingerSegments){
      const from=joint.getWorldPosition(new THREE.Vector3()),to=tip.getWorldPosition(new THREE.Vector3());
      const forward=to.clone().sub(from);
      const flat=forward.clone().addScaledVector(down,-forward.dot(down));
      if(flat.lengthSq()<1e-10||forward.angleTo(flat)>Math.PI/4||
        !adapter.rotateBoneDirection(THREE,joint,from,to,from,from.clone().add(flat)))return false;
    }
    return true;
  }

  // Reduce small frame-to-frame directional jitter without retiming the
  // clip or changing the reported source landmarks or reversal frame.
  function smoothDirection(THREE,vec,frames,index,key,bottomMs,diagnostics){
    const current=frames[index],target=vec(segment(current,key));
    const before=frames[index-1],after=frames[index+1];
    if(!before||!after||after.elapsedMs-before.elapsedMs>240||
      (before.elapsedMs<=bottomMs&&after.elapsedMs>=bottomMs)||
      !direction(segment(before,key))||!direction(segment(after,key)))return target;
    const alpha=(current.elapsedMs-before.elapsedMs)/(after.elapsedMs-before.elapsedMs);
    const trend=vec(segment(before,key)).lerp(vec(segment(after,key)),alpha);
    if(trend.lengthSq()<.5)return target;
    trend.normalize();
    const deviation=target.angleTo(trend);
    if(deviation<1e-5||deviation>THREE.MathUtils.degToRad(6))return target;
    const smoothed=target.clone().lerp(trend,.35).normalize();
    diagnostics.adjustedDirections++;
    diagnostics.maximumChangeDegrees=Math.max(diagnostics.maximumChangeDegrees,
      THREE.MathUtils.radToDeg(smoothed.angleTo(target)));
    return smoothed;
  }

  function validPlan(plan){
    if(plan?.schemaVersion!==1||plan.mode!=="experimental_planar_rig_targets"||plan.officialScoring!==false||
      plan.animationEligible!==false||!["left","right"].includes(plan.selectedSide)||
      plan.coordinateSystem?.x!=="mirrored_image_right"||plan.coordinateSystem?.y!=="image_up"||
      plan.coordinateSystem?.z!=="assumed_zero_plane"||plan.coordinateSystem?.units!=="median_projected_torso_length"||
      !Array.isArray(plan.frames)||plan.frames.length<3||plan.frames.length>251||plan.frameCount!==plan.frames.length||
      !Number.isSafeInteger(plan.durationMs)||plan.durationMs<1||plan.durationMs>15000)return false;
    if(plan.exerciseId!==undefined&&!["push_up","bodyweight_squat"].includes(plan.exerciseId))return false;
    const required=isSquat(plan)?["torso","thigh","lowerLeg"]:["torso","upperArm","forearm"];
    const start=plan.frames[0]?.timestampMs;
    return plan.frames[0]?.elapsedMs===0&&plan.frames.at(-1)?.elapsedMs===plan.durationMs&&plan.frames.every((frame,i)=>
      frame&&Number.isSafeInteger(frame.timestampMs)&&Number.isSafeInteger(frame.elapsedMs)&&
      frame.timestampMs-start===frame.elapsedMs&&(!i||frame.elapsedMs>plan.frames[i-1].elapsedMs)&&
      planar(frame.rootTarget)&&Math.hypot(frame.rootTarget.x,frame.rootTarget.y)<=10&&
      required.every(key=>direction(segment(frame,key))));
  }

  function compile(THREE,plan,avatar,rigProfile,chestDirection){
    const diagnostics={rigProfile,exerciseId:isSquat(plan)?"bodyweight_squat":"push_up",selectedSide:plan?.selectedSide,oppositeSide:"unobserved_rest_local",
      frameCount:plan?.frameCount,durationMs:plan?.durationMs,trackCount:0,acceptedFrameCount:0,rejectedFrameCount:0,
      solverStatus:"not_run",contactSolvingStatus:"not_run_no_support_evidence",temporalValidationStatus:"not_run",
      axialTwist:"declared_chest_direction_in_image",chestDirection,depth:"unobserved",coordinateSystem:plan?.coordinateSystem,
      evidence:{cycleIndex:plan?.cycleIndex,model:plan?.model,phaseAnchors:plan?.phaseAnchors},
      interpolationSampleCount:0,smoothing:{adjustedDirections:0,maximumChangeDegrees:0},firstFailure:null,animationEligible:false,officialScoring:false};
    const fail=(code,detail=null,frame=null)=>{
      if(frame)diagnostics.rejectedFrameCount++;
      diagnostics.firstFailure={code,detail,timestampMs:frame?.timestampMs??null,elapsedMs:frame?.elapsedMs??null,mediaTimestampMs:frame?.sourceTimestamp??null,landmarkConfidence:frame?.landmarkConfidence??null};
      diagnostics.unprocessedFrameCount=validPlan(plan)?plan.frameCount-diagnostics.acceptedFrameCount-diagnostics.rejectedFrameCount:null;
      return {status:"failed",code,diagnostics};
    };
    if(!validPlan(plan))return fail("RECORDED_PLAN_INVALID");
    if(!compatibility||!adapter||!supportPolicy||!core)return fail("RECORDED_SOLVER_DEPENDENCY_UNAVAILABLE");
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
    const chains=isSquat(plan)?[]:[["elbow","upperArm","forearm"]];
    if(plan.frames.every(f=>direction(segment(f,"thigh"))&&direction(segment(f,"lowerLeg"))))chains.push(["knee","thigh","lowerLeg"]);
    diagnostics.observedLegBound=chains.some(([joint])=>joint==="knee");
    const basis=(along,normal)=>makeBasis(THREE,along,normal);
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
    const palm=!isSquat(plan)&&chestDirection==="down"?palmSetup(THREE,avatar,plan.selectedSide,firstUp):null;
    const observedWristTravel=plan.contactDiagnostics?.wrist?.maxProjectedDisplacement;
    const anchorEligible=palm?.status==="ready"&&Number.isFinite(observedWristTravel)&&observedWristTravel<=wristStationarityLimit;
    const driven=[hips,...bindings.flatMap(b=>[b.proximal,b.hinged])];
    let palmAnchor=null;
    if(palm?.status==="ready"){
      driven.push(palm.wrist,...palm.fingerSegments.map(({joint})=>joint));
      diagnostics.palm={orientation:"inferred_floor_facing",fingerTracks:palm.fingerSegments.length,
        projectedWristTravelTorsoUnits:observedWristTravel??null,anchorEligible,
        maximumRootCorrectionWorldUnits:0,maximumRemainingDriftWorldUnits:0,maximumNormalErrorDegrees:0};
      diagnostics.contactSolvingStatus=anchorEligible?"inferred_palm_anchor_bounded":"palm_orientation_only";
    }
    const rotations=new Map(driven.map(n=>[n,[]])),prior=new Map(),positions=[];
    diagnostics.maxDirectionErrorFromPlanarTargetDegrees=0;
    try{
      if(palm&&palm.status!=="ready")return fail(palm.code,palm.detail);
      for(const binding of bindings){
        if(!binding.normal.z)return fail("RECORDED_HINGE_PLANE_UNRESOLVED",binding.id);
      }
      for(const [index,frame] of plan.frames.entries()){
        const targetDirection=key=>smoothDirection(THREE,vec,plan.frames,index,key,plan.phaseAnchors?.bottomExtremumMs,diagnostics.smoothing);
        const up=targetDirection("torso");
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
          const upper=targetDirection(b.upper),lower=targetDirection(b.lower);
          const desired=basis(upper,b.normal).multiply(b.native.clone().invert());
          b.proximal.quaternion.copy(b.proximal.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(desired).normalize());
          const bend=THREE.MathUtils.radToDeg(Math.atan2(b.normal.dot(upper.clone().cross(lower)),upper.dot(lower)));
          const delta=new THREE.Quaternion().setFromAxisAngle(vec(b.ref.positiveAxisBoneLocal),THREE.MathUtils.degToRad(bend-b.ref.signedRestPlaneOffsetDegrees));
          request[b.id]=new THREE.Quaternion().fromArray(b.ref.restLocalQuaternion).multiply(delta).normalize().toArray();
          b.hinged.quaternion.fromArray(request[b.id]);
        }
        update();
        if(palm){
          if(!posePalm(THREE,palm))return fail("RECORDED_FINGER_PLANE_UNRESOLVED",null,frame);
          if(anchorEligible){
            const point=palm.wrist.localToWorld(palm.point.clone());
            if(!palmAnchor)palmAnchor=point.clone();
            const correction=core.solveRootAnchorCorrection([{current:point,anchor:palmAnchor}],
              {maxCorrection:rootCorrectionLimit*body.torsoScaleWorld});
            const delta=vec(correction.delta);
            const correctedRoot=getWorld(hips).add(delta);
            hips.position.copy(hips.parent?hips.parent.worldToLocal(correctedRoot):correctedRoot);
            diagnostics.palm.maximumRootCorrectionWorldUnits=Math.max(diagnostics.palm.maximumRootCorrectionWorldUnits,delta.length());
          }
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
        if(palm){
          const normal=palm.normal.clone().applyQuaternion(palm.wrist.getWorldQuaternion(new THREE.Quaternion()));
          const normalError=THREE.MathUtils.radToDeg(normal.angleTo(palm.down));
          if(!Number.isFinite(normalError)||normalError>.1)return fail("RECORDED_PALM_NORMAL_RESIDUAL",normalError,frame);
          diagnostics.palm.maximumNormalErrorDegrees=Math.max(diagnostics.palm.maximumNormalErrorDegrees,normalError);
          if(palmAnchor){
            const drift=palm.wrist.localToWorld(palm.point.clone()).distanceTo(palmAnchor);
            diagnostics.palm.maximumRemainingDriftWorldUnits=Math.max(diagnostics.palm.maximumRemainingDriftWorldUnits,drift);
          }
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
