(function (root, factory) {
  const adapter = typeof module === "object" && module.exports
    ? require("./motion-lab-intelligence-adapter")
    : root.PocketPTMotionLabIntelligenceAdapter;
  const lowerBodyPolicy = typeof module === "object" && module.exports
    ? require("./lower-body-spatial-policy")
    : root.PocketPTLowerBodySpatialPolicy;
  const api = factory(adapter, lowerBodyPolicy);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PocketPTMotionSpecClip = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (intelligenceAdapter, lowerBodyPolicy) {
  "use strict";

  function normalizedBoneKey(name) { return String(name || "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
  function buildNodeResolver(avatar) {
    const exact = new Map(), normalized = new Map();
    avatar.traverse(object => { if (!object.name) return; exact.set(object.name, object); const key = normalizedBoneKey(object.name); if (!key) return; const bucket = normalized.get(key) || []; bucket.push(object); normalized.set(key, bucket); });
    function resolve(name) {
      if (exact.has(name)) return Object.freeze({ object: exact.get(name), requestedName: name, actualName: name, mode: "exact" });
      const matches = normalized.get(normalizedBoneKey(name)) || [];
      if (matches.length === 1) return Object.freeze({ object: matches[0], requestedName: name, actualName: matches[0].name, mode: "normalized-alias" });
      if (matches.length > 1) return Object.freeze({ object: null, requestedName: name, actualName: null, mode: "ambiguous" });
      return Object.freeze({ object: null, requestedName: name, actualName: null, mode: "missing" });
    }
    return Object.freeze({ resolve });
  }

  function compile(THREE, spec, avatar) {
    const resolver = buildNodeResolver(avatar), targets = new Set([spec.skeleton.rootBone]), lowerBodySpatialSpec=spec.lowerBodySpatialPolicy||null, footOrientationSpec=lowerBodySpatialSpec?.footOrientationPolicy||null;
    spec.phases.forEach(phase => phase.boneTargets.forEach(target => targets.add(target.bone)));
    const contactBones = spec.groundingPolicy?.contactBones || {};
    Object.values(contactBones).forEach(name => targets.add(name));
    const kinematicChains = Array.isArray(spec.groundingPolicy?.kinematicChains) ? spec.groundingPolicy.kinematicChains : [];
    for (const chain of kinematicChains) for (const name of [chain.rootBone, chain.jointBone, chain.endBone, chain.contactBone]) if (name) targets.add(name);
    if(footOrientationSpec)for(const name of [footOrientationSpec.leftFootBone,footOrientationSpec.leftToeBone,footOrientationSpec.rightFootBone,footOrientationSpec.rightToeBone])if(name)targets.add(name);
    const surfacePolicy = spec.surfaceSupportPolicy || null;
    const surfaceConstraints = Array.isArray(surfacePolicy?.constraints) ? surfacePolicy.constraints : [];
    surfaceConstraints.forEach(constraint => { if (constraint.bone) targets.add(constraint.bone); });

    const resolved = new Map(), unboundTargets = [], ambiguousTargets = [];
    for (const name of targets) { const match = resolver.resolve(name); if (match.object) resolved.set(name, match); else if (match.mode === "ambiguous") ambiguousTargets.push(name); else unboundTargets.push(name); }
    if (ambiguousTargets.length || unboundTargets.length) return Object.freeze({ status:"failed", code:ambiguousTargets.length?"motion_targets_ambiguous":"motion_targets_unbound", diagnostics:Object.freeze({unboundTargets:Object.freeze(unboundTargets),ambiguousTargets:Object.freeze(ambiguousTargets)}) });

    avatar.updateMatrixWorld?.(true);
    const bounds = new THREE.Box3().setFromObject(avatar), size = bounds.getSize(new THREE.Vector3()), scale = Number.isFinite(size.y)&&size.y>0?size.y:1;
    const lowerBodyActivePhases=new Set(lowerBodySpatialSpec?.activePhaseIds||[]);
    const times = spec.phases.map(phase => phase.normalizedTime * spec.durationSeconds), tracks = [], restQuaternions = new Map();
    for (const name of targets) restQuaternions.set(name, resolved.get(name).object.quaternion.clone());
    const rootNode = resolved.get(spec.skeleton.rootBone).object, restRootPosition = rootNode.position.clone(), restRootWorld = rootNode.getWorldPosition(new THREE.Vector3());

    function offsetQuaternion(name, offset){const rest=restQuaternions.get(name),e=offset.map(value=>THREE.MathUtils.degToRad(value));return rest.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0],e[1],e[2],"XYZ")));}
    function requestedOffset(phase,name){if(name===spec.skeleton.rootBone)return phase.root.rotationOffsetEulerDegrees;return phase.boneTargets.find(target=>target.bone===name)?.rotationOffsetEulerDegrees||[0,0,0];}
    function worldOffsetToRootLocal(offset){if(rootNode.parent?.worldToLocal){const desiredWorld=restRootWorld.clone().add(new THREE.Vector3(offset[0]*scale,offset[1]*scale,offset[2]*scale));return rootNode.parent.worldToLocal(desiredWorld);}return restRootPosition.clone().add(new THREE.Vector3(offset[0]*scale,offset[1]*scale,offset[2]*scale));}
    function applyAuthoredPhasePose(phase){const localRoot=worldOffsetToRootLocal(phase.root.positionOffset);rootNode.position.copy(localRoot);for(const name of targets)resolved.get(name).object.quaternion.copy(offsetQuaternion(name,requestedOffset(phase,name)));avatar.updateMatrixWorld?.(true);return localRoot;}
    function restoreRestPose(){rootNode.position.copy(restRootPosition);for(const name of targets)resolved.get(name).object.quaternion.copy(restQuaternions.get(name));avatar.updateMatrixWorld?.(true);}
    function translateRootWorld(delta){const desired=rootNode.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(delta.x,delta.y,delta.z));const local=rootNode.parent?.worldToLocal?rootNode.parent.worldToLocal(desired):rootNode.position.clone().add(new THREE.Vector3(delta.x,delta.y,delta.z));rootNode.position.copy(local);avatar.updateMatrixWorld?.(true);return local;}
    function horizontalDirection(from,to){const direction=to.getWorldPosition(new THREE.Vector3()).sub(from.getWorldPosition(new THREE.Vector3()));direction.y=0;return direction.lengthSq()>0?direction.normalize():null;}
    function yawBoneToward(bone,child,wanted){const current=horizontalDirection(bone,child);if(!current||!wanted||!(wanted.lengthSq()>0))return Object.freeze({status:"failed",code:"foot_orientation_direction_degenerate"});const desired=wanted.clone().setY(0).normalize(),up=new THREE.Vector3(0,1,0),signed=Math.atan2(up.dot(current.clone().cross(desired)),current.dot(desired)),delta=new THREE.Quaternion().setFromAxisAngle(up,signed),desiredWorld=delta.multiply(bone.getWorldQuaternion(new THREE.Quaternion())),parentWorld=bone.parent?.getWorldQuaternion?bone.parent.getWorldQuaternion(new THREE.Quaternion()):new THREE.Quaternion();bone.quaternion.copy(parentWorld.clone().invert().multiply(desiredWorld));avatar.updateMatrixWorld?.(true);const solved=horizontalDirection(bone,child);return Object.freeze({status:"ready",yawDegrees:THREE.MathUtils.radToDeg(signed),residualDegrees:solved?THREE.MathUtils.radToDeg(solved.angleTo(desired)):Infinity});}
    const restFootForward=new Map();if(footOrientationSpec){for(const side of ["left","right"]){const foot=resolved.get(footOrientationSpec[`${side}FootBone`])?.object,toe=resolved.get(footOrientationSpec[`${side}ToeBone`])?.object,direction=foot&&toe?horizontalDirection(foot,toe):null;if(direction)restFootForward.set(side,direction.clone());}}

    const enforceContacts=Boolean(spec.groundingPolicy?.enforceContactAnchors), contactNames=Array.isArray(spec.groundingPolicy?.contacts)?spec.groundingPolicy.contacts:[], anchorWorld=new Map(), chainProfiles=new Map();
    let anchorPhaseId=null,lowerBodyGeometry=null;
    if(enforceContacts){
      if(!intelligenceAdapter?.solvePhaseContacts)return Object.freeze({status:"failed",code:"motion_intelligence_adapter_unavailable",diagnostics:Object.freeze({adapterRequired:true})});
      const missingContactMappings=contactNames.filter(contact=>!contactBones[contact]);if(missingContactMappings.length)return Object.freeze({status:"failed",code:"motion_contact_mapping_missing",diagnostics:Object.freeze({missingContacts:Object.freeze([...missingContactMappings])})});
      const requestedAnchorPhaseId=spec.groundingPolicy?.anchorPhaseId,anchorPhase=requestedAnchorPhaseId?spec.phases.find(phase=>phase.id===requestedAnchorPhaseId):null;
      if(requestedAnchorPhaseId&&!anchorPhase)return Object.freeze({status:"failed",code:"motion_contact_anchor_phase_missing",diagnostics:Object.freeze({anchorPhaseId:requestedAnchorPhaseId})});
      if(anchorPhase){applyAuthoredPhasePose(anchorPhase);anchorPhaseId=anchorPhase.id;}
      if(lowerBodySpatialSpec){if(!lowerBodyPolicy?.resolve){if(anchorPhase)restoreRestPose();return Object.freeze({status:"failed",code:"lower_body_spatial_policy_unavailable",diagnostics:Object.freeze({firstFailingBoundary:Object.freeze({type:"LOWER_BODY_POLICY_UNAVAILABLE"})})});}const chainById=new Map(kinematicChains.map(chain=>[chain.id,chain])),measure=(id)=>{const chain=chainById.get(id),hip=resolved.get(chain?.rootBone)?.object?.getWorldPosition(new THREE.Vector3()),knee=resolved.get(chain?.jointBone)?.object?.getWorldPosition(new THREE.Vector3()),ankle=resolved.get(chain?.endBone)?.object?.getWorldPosition(new THREE.Vector3());return hip&&knee&&ankle?{hip:{x:hip.x,y:hip.y,z:hip.z},knee:{x:knee.x,y:knee.y,z:knee.z},upperLength:hip.distanceTo(knee),lowerLength:knee.distanceTo(ankle),ankle}:{}};const left=measure("left_leg"),right=measure("right_leg"),leftFoot=resolved.get(contactBones.left_foot)?.object?.getWorldPosition(new THREE.Vector3()),rightFoot=resolved.get(contactBones.right_foot)?.object?.getWorldPosition(new THREE.Vector3());lowerBodyGeometry=lowerBodyPolicy.resolve({classification:lowerBodySpatialSpec,left,right,center:{x:(leftFoot.x+rightFoot.x)/2,z:(leftFoot.z+rightFoot.z)/2},groundY:(leftFoot.y+rightFoot.y)/2});if(lowerBodyGeometry.status!=="ready"){if(anchorPhase)restoreRestPose();return Object.freeze({status:"failed",code:lowerBodyGeometry.code||"lower_body_spatial_solve_failed",diagnostics:Object.freeze({...lowerBodyGeometry,lowerBodySpatialDiagnostics:Object.freeze({...lowerBodyGeometry,avatarHeight:scale}),avatarHeight:scale,selectedLowerBodyOperator:lowerBodySpatialSpec.operator,firstFailingBoundary:Object.freeze({type:"LOWER_BODY_SEMANTIC_CONSTRAINT",constraint:lowerBodyGeometry.firstFailedSemanticConstraint})})});}}for(const contact of contactNames){const boneName=contactBones[contact];if(lowerBodyGeometry&&(contact==="left_foot"||contact==="right_foot")){const point=(lowerBodyGeometry.leadLeg==="left")===(contact==="left_foot")?lowerBodyGeometry.leadAnchor:lowerBodyGeometry.trailAnchor;anchorWorld.set(contact,new THREE.Vector3(point.x,point.y,point.z));}else if(boneName&&resolved.has(boneName))anchorWorld.set(contact,resolved.get(boneName).object.getWorldPosition(new THREE.Vector3()));}
      const missingAnchors=contactNames.filter(contact=>!anchorWorld.has(contact));if(missingAnchors.length){if(anchorPhase)restoreRestPose();return Object.freeze({status:"failed",code:"motion_contact_anchor_unresolved",diagnostics:Object.freeze({anchorPhaseId,missingContacts:Object.freeze([...missingAnchors])})});}
      for(const chain of kinematicChains){
        const rootMatch=resolved.get(chain.rootBone),jointMatch=resolved.get(chain.jointBone),endMatch=resolved.get(chain.endBone),contactMatch=resolved.get(chain.contactBone||contactBones[chain.contact]),anchor=anchorWorld.get(chain.contact);
        if(!rootMatch?.object||!jointMatch?.object||!endMatch?.object||!contactMatch?.object||!anchor){if(anchorPhase)restoreRestPose();return Object.freeze({status:"failed",code:"motion_kinematic_chain_unresolved",diagnostics:Object.freeze({chainId:chain.id||null,contact:chain.contact||null})});}
        avatar.updateMatrixWorld?.(true);const hip=rootMatch.object.getWorldPosition(new THREE.Vector3()),knee=jointMatch.object.getWorldPosition(new THREE.Vector3()),ankle=endMatch.object.getWorldPosition(new THREE.Vector3()),contactWorld=contactMatch.object.getWorldPosition(new THREE.Vector3()),contactLocalOffset=endMatch.object.worldToLocal(contactWorld.clone()),length1 = hip.distanceTo(knee),length2 = knee.distanceTo(ankle);
        if(!(length1>0)||!(length2>0)){if(anchorPhase)restoreRestPose();return Object.freeze({status:"failed",code:"motion_kinematic_chain_invalid_lengths",diagnostics:Object.freeze({chainId:chain.id||null,length1,length2})});}
        chainProfiles.set(chain.id,Object.freeze({id:chain.id,contactId:chain.contact,rootNode:rootMatch.object,jointNode:jointMatch.object,endNode:endMatch.object,contactNode:contactMatch.object,anchor:anchor.clone(),length1,length2,contactLocalOffset:contactLocalOffset.clone()}));
      }
      if(anchorPhase)restoreRestPose();
    }

    const surfaceAnchors=new Map(), surfaceAnchorPhaseId=surfacePolicy?.anchorPhaseId||null;
    if(surfaceConstraints.length){
      const surfaceAnchorPhase=spec.phases.find(phase=>phase.id===surfaceAnchorPhaseId);
      if(!surfaceAnchorPhase)return Object.freeze({status:"failed",code:"motion_surface_anchor_phase_missing",diagnostics:Object.freeze({anchorPhaseId:surfaceAnchorPhaseId})});
      applyAuthoredPhasePose(surfaceAnchorPhase);
      for(const constraint of surfaceConstraints){const node=resolved.get(constraint.bone)?.object;if(!node){restoreRestPose();return Object.freeze({status:"failed",code:"motion_surface_support_unresolved",diagnostics:Object.freeze({constraintId:constraint.id,bone:constraint.bone})});}surfaceAnchors.set(constraint.id,node.getWorldPosition(new THREE.Vector3()).y);}
      restoreRestPose();
    }

    const lowerBodyMeasurements=[];
    const phaseRootPositions=[],phaseBoneQuaternions=new Map([...targets].map(name=>[name,[]])),contactResiduals=[],phaseConstraintDiagnostics=[],surfaceResiduals=[];
    const activeSurfacePhaseIds=new Set(surfacePolicy?.activePhaseIds||[]), surfaceTolerance=Math.max(0,Number(surfacePolicy?.toleranceAvatarHeight)||.045)*scale;
    for(const phase of spec.phases){
      let localRoot=applyAuthoredPhasePose(phase);
      if(lowerBodyGeometry&&lowerBodyActivePhases.has(phase.id))localRoot=translateRootWorld(lowerBodyGeometry.rootDelta);
      if(enforceContacts&&phase.contacts?.length){
        const contactRecords=[],missingPhaseContacts=[];
        for(const contact of phase.contacts){const boneName=contactBones[contact],anchor=anchorWorld.get(contact),match=boneName?resolved.get(boneName):null;if(!match?.object||!anchor){missingPhaseContacts.push(contact);continue;}contactRecords.push(Object.freeze({id:contact,node:match.object,current:match.object.getWorldPosition(new THREE.Vector3()),anchor:anchor.clone()}));}
        if(missingPhaseContacts.length){restoreRestPose();return Object.freeze({status:"failed",code:"motion_phase_contact_unresolved",diagnostics:Object.freeze({motionId:spec.motionId,exerciseId:spec.exerciseId,phaseId:phase.id,firstFailingBoundary:Object.freeze({type:"CONTACT_UNRESOLVED",contacts:Object.freeze([...missingPhaseContacts])}),missingContacts:Object.freeze([...missingPhaseContacts]),intelligenceAdapterVersion:intelligenceAdapter.VERSION||null})});}
        const requestedChains=kinematicChains.filter(chain=>phase.contacts.includes(chain.contact)),activeChains=requestedChains.map(chain=>{const profile=chainProfiles.get(chain.id);if(!profile)return null;if(!lowerBodyGeometry||!lowerBodyActivePhases.has(phase.id))return profile;const hint=chain.id===`${lowerBodyGeometry.leadLeg}_leg`?lowerBodyGeometry.leadKneeHint:chain.id===`${lowerBodyGeometry.trailLeg}_leg`?lowerBodyGeometry.trailKneeHint:null;return hint?Object.freeze({...profile,bendHint:new THREE.Vector3(hint.x,hint.y,hint.z)}):profile;}).filter(Boolean);
        if(spec.groundingPolicy?.enforceGeneratedIK&&activeChains.length!==requestedChains.length){restoreRestPose();return Object.freeze({status:"failed",code:"motion_phase_kinematic_chain_unresolved",diagnostics:Object.freeze({motionId:spec.motionId,exerciseId:spec.exerciseId,phaseId:phase.id,firstFailingBoundary:Object.freeze({type:"CHAIN_UNRESOLVED"}),intelligenceAdapterVersion:intelligenceAdapter.VERSION||null})});}
        const constrained=intelligenceAdapter.solvePhaseContacts({THREE,avatar,rootNode,bodyScale:scale,contacts:contactRecords,chains:spec.groundingPolicy?.enforceGeneratedIK?activeChains:[]});
        if(constrained.status!=="ready"){restoreRestPose();return Object.freeze({status:"failed",code:constrained.code||"motion_kinematic_validation_failed",diagnostics:Object.freeze({motionId:spec.motionId,exerciseId:spec.exerciseId,phaseId:phase.id,firstFailingBoundary:constrained.diagnostics?.firstFailure||null,intelligenceAdapterVersion:intelligenceAdapter.VERSION||null,adapterDiagnostics:constrained.diagnostics||null})});}
        localRoot=constrained.rootLocalPosition||rootNode.position.clone();phaseConstraintDiagnostics.push(Object.freeze({phaseId:phase.id,...constrained.diagnostics}));contactResiduals.push(Object.freeze({phaseId:phase.id,maxResidualWorldUnits:Number(constrained.diagnostics?.maxResidualWorldUnits)||0}));
        if(lowerBodyGeometry&&lowerBodyActivePhases.has(phase.id)){const lead=chainProfiles.get(`${lowerBodyGeometry.leadLeg}_leg`),trail=chainProfiles.get(`${lowerBodyGeometry.trailLeg}_leg`),point=node=>node.getWorldPosition(new THREE.Vector3()),leadHip=point(lead.rootNode),leadKnee=point(lead.jointNode),leadAnkle=point(lead.endNode),trailHip=point(trail.rootNode),trailKnee=point(trail.jointNode),trailAnkle=point(trail.endNode),leadAngle=lowerBodyPolicy.degreesAtJoint(leadHip,leadKnee,leadAnkle),trailAngle=lowerBodyPolicy.degreesAtJoint(trailHip,trailKnee,trailAnkle),alignment=Math.hypot(leadKnee.x-leadAnkle.x,leadKnee.z-leadAnkle.z),contactTolerance=.035*scale,leadContactPoint=point(lead.contactNode),trailContactPoint=point(trail.contactNode),leadContact=leadContactPoint.distanceTo(lead.anchor)<=contactTolerance,trailContact=trailContactPoint.distanceTo(trail.anchor)<=contactTolerance,actualHeelToHeelDistance=leadContactPoint.distanceTo(trailContactPoint);let leadFootOrientation=null,trailFootOrientation=null;if(footOrientationSpec){const leadSide=lowerBodyGeometry.leadLeg,trailSide=lowerBodyGeometry.trailLeg,leadFoot=resolved.get(footOrientationSpec[`${leadSide}FootBone`])?.object,leadToe=resolved.get(footOrientationSpec[`${leadSide}ToeBone`])?.object,trailFoot=resolved.get(footOrientationSpec[`${trailSide}FootBone`])?.object,trailToe=resolved.get(footOrientationSpec[`${trailSide}ToeBone`])?.object,leadDirection=new THREE.Vector3(lowerBodyGeometry.leadAnchor.x-lowerBodyGeometry.trailAnchor.x,0,lowerBodyGeometry.leadAnchor.z-lowerBodyGeometry.trailAnchor.z).normalize(),rearForward=restFootForward.get(trailSide)?.clone(),turn=THREE.MathUtils.degToRad(Number(footOrientationSpec.trailingTurnInDegrees)||15),rearDirection=rearForward?.multiplyScalar(Math.cos(turn)).addScaledVector(leadDirection,Math.sin(turn)).normalize();leadFootOrientation=leadFoot&&leadToe?yawBoneToward(leadFoot,leadToe,leadDirection):Object.freeze({status:"failed",code:"lead_foot_orientation_unbound"});trailFootOrientation=trailFoot&&trailToe&&rearDirection?yawBoneToward(trailFoot,trailToe,rearDirection):Object.freeze({status:"failed",code:"trailing_foot_orientation_unbound"});}const measurement=Object.freeze({phaseId:phase.id,actualHeelToHeelDistance,leadKneeAngleMeasuredDegrees:leadAngle,leadKneeToAnkleHorizontalError:alignment,trailingKneeAngleDegrees:trailAngle,leftFootContact:lowerBodyGeometry.leadLeg==="left"?leadContact:trailContact,rightFootContact:lowerBodyGeometry.leadLeg==="right"?leadContact:trailContact,leadFootOrientationStatus:leadFootOrientation?.status||null,leadFootYawDegrees:leadFootOrientation?.yawDegrees??null,leadFootOrientationResidualDegrees:leadFootOrientation?.residualDegrees??null,trailingFootOrientationStatus:trailFootOrientation?.status||null,trailingFootYawDegrees:trailFootOrientation?.yawDegrees??null,trailingFootOrientationResidualDegrees:trailFootOrientation?.residualDegrees??null});let failed=null;if(!(leadAngle>=Number(lowerBodySpatialSpec.leadKneeAngleDegrees?.minimum||80)&&leadAngle<=Number(lowerBodySpatialSpec.leadKneeAngleDegrees?.maximum||105)))failed="lead_knee_bends_to_approximately_90_degrees";else if(alignment>lowerBodyGeometry.effectiveLegLength*.05)failed="lead_knee_stacks_over_lead_ankle";else if(trailAngle<Number(lowerBodySpatialSpec.trailingKneeAngleDegrees?.minimum||160))failed="trailing_leg_remains_long_and_straight";else if(!leadContact||!trailContact)failed="both_feet_remain_grounded";else if(footOrientationSpec&&leadFootOrientation?.status!=="ready")failed="lead_foot_points_toward_lead_hand";else if(footOrientationSpec&&trailFootOrientation?.status!=="ready")failed="trailing_foot_turns_across_body";else if(footOrientationSpec&&leadFootOrientation.residualDegrees>3)failed="lead_foot_points_toward_lead_hand";else if(footOrientationSpec&&trailFootOrientation.residualDegrees>3)failed="trailing_foot_turns_across_body";if(failed){const lowerBodySpatialDiagnostics=Object.freeze({...lowerBodyGeometry,...measurement,avatarHeight:scale,firstFailedSemanticConstraint:failed});restoreRestPose();return Object.freeze({status:"failed",code:"lower_body_semantic_validation_failed",diagnostics:Object.freeze({...lowerBodySpatialDiagnostics,lowerBodySpatialDiagnostics,phaseId:phase.id,firstFailingBoundary:Object.freeze({type:"LOWER_BODY_SEMANTIC_CONSTRAINT",constraint:failed,phaseId:phase.id})})});}lowerBodyMeasurements.push(measurement);}
      }
      avatar.updateMatrixWorld?.(true);
      if(surfaceConstraints.length&&activeSurfacePhaseIds.has(phase.id)){
        for(const constraint of surfaceConstraints){const node=resolved.get(constraint.bone).object,currentY=node.getWorldPosition(new THREE.Vector3()).y,anchorY=surfaceAnchors.get(constraint.id),residual=Math.abs(currentY-anchorY);surfaceResiduals.push(Object.freeze({phaseId:phase.id,constraintId:constraint.id,bone:constraint.bone,residualWorldUnits:residual,residualAvatarHeight:residual/scale}));if(residual>surfaceTolerance){restoreRestPose();return Object.freeze({status:"failed",code:"motion_surface_support_drift",diagnostics:Object.freeze({motionId:spec.motionId,exerciseId:spec.exerciseId,phaseId:phase.id,firstFailingBoundary:Object.freeze({type:"SURFACE_SUPPORT_DRIFT",constraintId:constraint.id,bone:constraint.bone,residualWorldUnits:residual,toleranceWorldUnits:surfaceTolerance}),surfaceSupportPolicyVersion:"body-surface-plane-v1"})});}}
      }
      phaseRootPositions.push(localRoot.clone());for(const name of targets)phaseBoneQuaternions.get(name).push(resolved.get(name).object.quaternion.clone());
    }
    let rootTimes = times;
    let rootPositions = phaseRootPositions;
    let rootInterpolation = THREE.InterpolateSmooth;
    let maxInterpolatedContactResidual = 0;
    if (enforceContacts && !spec.groundingPolicy.enforceGeneratedIK && spec.groundingPolicy.interpolateContactAnchors) {
      // Quaternion tracks interpolate independently of the root. Re-solve the
      // root at intermediate poses so grounded feet do not slide between keys.
      const subdivisions = 8;
      rootTimes = [times[0]];
      rootPositions = [phaseRootPositions[0]];
      rootInterpolation = THREE.InterpolateLinear;
      for (let next = 1; next < times.length; next += 1) {
        const previous = next - 1;
        const nextContacts = spec.phases[next].contacts || [];
        const continuousContacts = (spec.phases[previous].contacts || []).filter(id => nextContacts.includes(id));
        const segmentSamples = continuousContacts.length ? subdivisions : 1;
        for (let step = 1; step < segmentSamples; step += 1) {
          const alpha = step / segmentSamples;
          rootNode.position.copy(phaseRootPositions[previous]).lerp(phaseRootPositions[next], alpha);
          for (const [name, quaternions] of phaseBoneQuaternions) {
            resolved.get(name).object.quaternion.copy(quaternions[previous]).slerp(quaternions[next], alpha);
          }
          avatar.updateMatrixWorld?.(true);
          const contacts = continuousContacts.map(id => {
            const node = resolved.get(contactBones[id]).object;
            return {id, node, anchor: anchorWorld.get(id), current: node.getWorldPosition(new THREE.Vector3())};
          });
          const constrained = intelligenceAdapter.solvePhaseContacts({THREE, avatar, rootNode, bodyScale: scale, contacts});
          if (constrained.status !== "ready") {
            restoreRestPose();
            return Object.freeze({status:"failed",code:constrained.code,diagnostics:constrained.diagnostics});
          }
          maxInterpolatedContactResidual = Math.max(maxInterpolatedContactResidual, constrained.diagnostics.maxResidualWorldUnits);
          rootTimes.push(times[previous] + (times[next] - times[previous]) * alpha);
          rootPositions.push(constrained.rootLocalPosition);
        }
        rootTimes.push(times[next]);
        rootPositions.push(phaseRootPositions[next]);
      }
    }
    restoreRestPose();
    for(const requestedName of targets){const node=resolved.get(requestedName).object,captured=phaseBoneQuaternions.get(requestedName);const values = captured.flatMap(quaternion => quaternion.toArray());tracks.push(new THREE.QuaternionKeyframeTrack(`${node.uuid||node.name}.quaternion`,times,values,THREE.InterpolateLinear));}
    tracks.push(new THREE.VectorKeyframeTrack(`${rootNode.uuid||rootNode.name}.position`,rootTimes,rootPositions.flatMap(position=>position.toArray()),rootInterpolation));
    const clip=new THREE.AnimationClip(spec.motionId,spec.durationSeconds,tracks),aliasBindings=[...resolved.values()].filter(match=>match.mode==="normalized-alias").map(match=>Object.freeze({requestedName:match.requestedName,actualName:match.actualName})),maxContactResidual=contactResiduals.reduce((max,item)=>Math.max(max,item.maxResidualWorldUnits),maxInterpolatedContactResidual),chainDiagnostics=phaseConstraintDiagnostics.flatMap(item=>item.chainDiagnostics||[]),maxChainResidual=chainDiagnostics.reduce((max,item)=>Math.max(max,Number(item.chainResidualWorldUnits)||0),0),maxSurfaceResidual=surfaceResiduals.reduce((max,item)=>Math.max(max,item.residualWorldUnits),0);
    return Object.freeze({status:"ready",clip,diagnostics:Object.freeze({motionId:spec.motionId,exerciseId:spec.exerciseId,phaseCount:spec.phases.length,duration:clip.duration,targetCount:targets.size,boundTargetCount:targets.size,unboundTargetCount:0,unboundTargets:Object.freeze([]),ambiguousTargetCount:0,aliasBindingCount:aliasBindings.length,aliasBindings:Object.freeze(aliasBindings),contactLockApplied:enforceContacts,contactAnchorPhaseId:anchorPhaseId,kinematicValidationApplied:enforceContacts,generatedIKApplied:Boolean(spec.groundingPolicy?.enforceGeneratedIK&&kinematicChains.length),generatedIKChainCount:kinematicChains.length,postSolveTracksCaptured: true,intelligenceAdapterVersion:intelligenceAdapter?.VERSION||null,maxContactResidualWorldUnits:maxContactResidual,maxChainResidualWorldUnits:maxChainResidual,contactResiduals:Object.freeze(contactResiduals),phaseConstraintDiagnostics:Object.freeze(phaseConstraintDiagnostics),surfaceSupportValidationApplied:surfaceConstraints.length>0,surfaceSupportAnchorPhaseId:surfaceAnchorPhaseId,surfaceSupportConstraintCount:surfaceConstraints.length,maxSurfaceSupportResidualWorldUnits:maxSurfaceResidual,surfaceSupportResiduals:Object.freeze(surfaceResiduals),lowerBodySpatialPolicyApplied:Boolean(lowerBodyGeometry),lowerBodySpatialPolicyVersion:lowerBodyPolicy?.VERSION||null,lowerBodySpatialDiagnostics:lowerBodyGeometry?Object.freeze({...lowerBodyGeometry,...(lowerBodyMeasurements.at(-1)||{}),avatarHeight:scale,measurements:Object.freeze(lowerBodyMeasurements),ikSupportEnforcementSucceeded:true}):null,firstFailedSemanticConstraint:lowerBodyGeometry?.firstFailedSemanticConstraint||null,trackCount:tracks.length})});
  }
  return Object.freeze({compile,normalizedBoneKey});
});
