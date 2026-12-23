(function initMotionLabIntelligenceAdapter(root, factory) {
  const core = typeof module === 'object' && module.exports
    ? require('./avatar-motion-intelligence-core')
    : root.PocketPTAvatarMotionIntelligenceCore;
  const api = factory(core);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PocketPTMotionLabIntelligenceAdapter = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function motionLabIntelligenceAdapterFactory(core) {
  'use strict';

  const PHASE4_DEFAULTS = Object.freeze({
    maxGeneratedContactResidualRatio: 0.035,
    maxChainResidualRatio: 0.015,
    solveIterations: 2
  });

  function toPoint(vector) {
    if (!vector) return null;
    return { x: Number(vector.x), y: Number(vector.y), z: Number(vector.z) };
  }

  function toVector3(THREE, point) {
    return new THREE.Vector3(Number(point?.x) || 0, Number(point?.y) || 0, Number(point?.z) || 0);
  }

  function maxContactResidual(coreApi, contacts) {
    let max = 0;
    for (const contact of contacts || []) {
      const drift = coreApi.distance(contact.current, contact.anchor);
      if (Number.isFinite(drift)) max = Math.max(max, drift);
    }
    return max;
  }

  function worldPosition(THREE, node) {
    return node.getWorldPosition(new THREE.Vector3());
  }

  function worldQuaternion(THREE, node) {
    return node.getWorldQuaternion(new THREE.Quaternion());
  }

  function setBoneWorldQuaternion(THREE, bone, desiredWorldQuaternion) {
    if (!bone?.parent) {
      bone.quaternion.copy(desiredWorldQuaternion);
      return;
    }
    const parentWorld = worldQuaternion(THREE, bone.parent);
    bone.quaternion.copy(parentWorld.invert().multiply(desiredWorldQuaternion));
  }

  function rotateBoneDirection(THREE, bone, fromStart, fromEnd, toStart, toEnd) {
    const currentDirection = fromEnd.clone().sub(fromStart);
    const desiredDirection = toEnd.clone().sub(toStart);
    if (currentDirection.lengthSq() <= 1e-12 || desiredDirection.lengthSq() <= 1e-12) return false;
    currentDirection.normalize();
    desiredDirection.normalize();
    const delta = new THREE.Quaternion().setFromUnitVectors(currentDirection, desiredDirection);
    const currentWorld = worldQuaternion(THREE, bone);
    const desiredWorld = delta.multiply(currentWorld).normalize();
    setBoneWorldQuaternion(THREE, bone, desiredWorld);
    return true;
  }

  function desiredEndForContact(THREE, chain) {
    if (!chain.contactLocalOffset || chain.contactNode === chain.endNode) return chain.anchor.clone();
    const endWorld = worldPosition(THREE, chain.endNode);
    const currentContact = chain.endNode.localToWorld(chain.contactLocalOffset.clone());
    const offsetWorld = currentContact.sub(endWorld);
    return chain.anchor.clone().sub(offsetWorld);
  }

  function solveGeneratedChain(options) {
    const coreApi = options.coreApi;
    const THREE = options.THREE;
    const avatar = options.avatar;
    const chain = options.chain;
    const bodyScale = Number(options.bodyScale);
    const allowedContactResidual = Number.isFinite(bodyScale) && bodyScale > 0
      ? bodyScale * PHASE4_DEFAULTS.maxGeneratedContactResidualRatio
      : Infinity;
    const allowedChainResidual = Number.isFinite(bodyScale) && bodyScale > 0
      ? bodyScale * PHASE4_DEFAULTS.maxChainResidualRatio
      : Infinity;

    let solve = null;
    for (let iteration = 0; iteration < PHASE4_DEFAULTS.solveIterations; iteration += 1) {
      avatar.updateMatrixWorld?.(true);
      const hip = worldPosition(THREE, chain.rootNode);
      const knee = worldPosition(THREE, chain.jointNode);
      const ankle = worldPosition(THREE, chain.endNode);
      const desiredAnkle = desiredEndForContact(THREE, chain);
      solve = coreApi.solveTwoBoneChain(
        toPoint(hip),
        toPoint(knee),
        toPoint(desiredAnkle),
        chain.length1,
        chain.length2,
        { bendHint: chain.bendHint ? toPoint(chain.bendHint) : toPoint(knee) }
      );
      if (solve.status !== 'SOLVED') {
        return Object.freeze({
          status: 'failed',
          code: 'motion_generated_chain_ik_failed',
          diagnostics: Object.freeze({
            chainId: chain.id,
            contactId: chain.contactId,
            solveStatus: solve.status,
            firstFailure: Object.freeze({ type: 'CHAIN_IK', id: chain.id, status: solve.status })
          })
        });
      }

      const solvedKnee = toVector3(THREE, solve.point);
      if (!rotateBoneDirection(THREE, chain.rootNode, hip, knee, hip, solvedKnee)) {
        return Object.freeze({ status: 'failed', code: 'motion_generated_chain_rotation_failed', diagnostics: Object.freeze({ chainId: chain.id, firstFailure: Object.freeze({ type: 'CHAIN_ROTATION', id: chain.id }) }) });
      }
      avatar.updateMatrixWorld?.(true);

      const kneeAfterRoot = worldPosition(THREE, chain.jointNode);
      const ankleAfterRoot = worldPosition(THREE, chain.endNode);
      if (!rotateBoneDirection(THREE, chain.jointNode, kneeAfterRoot, ankleAfterRoot, kneeAfterRoot, desiredAnkle)) {
        return Object.freeze({ status: 'failed', code: 'motion_generated_chain_rotation_failed', diagnostics: Object.freeze({ chainId: chain.id, firstFailure: Object.freeze({ type: 'CHAIN_ROTATION', id: chain.id }) }) });
      }
    }

    avatar.updateMatrixWorld?.(true);
    const hipFinal = worldPosition(THREE, chain.rootNode);
    const kneeFinal = worldPosition(THREE, chain.jointNode);
    const ankleFinal = worldPosition(THREE, chain.endNode);
    const contactFinal = worldPosition(THREE, chain.contactNode);
    const segment1Residual = Math.abs(coreApi.distance(toPoint(hipFinal), toPoint(kneeFinal)) - chain.length1);
    const segment2Residual = Math.abs(coreApi.distance(toPoint(kneeFinal), toPoint(ankleFinal)) - chain.length2);
    const chainResidual = Math.max(segment1Residual, segment2Residual);
    const contactResidual = coreApi.distance(toPoint(contactFinal), toPoint(chain.anchor));

    if (!Number.isFinite(chainResidual) || chainResidual > allowedChainResidual) {
      return Object.freeze({
        status: 'failed',
        code: 'motion_generated_chain_residual_failed',
        diagnostics: Object.freeze({
          chainId: chain.id,
          contactId: chain.contactId,
          solveStatus: solve?.status || 'UNKNOWN',
          chainResidualWorldUnits: chainResidual,
          contactResidualWorldUnits: contactResidual,
          firstFailure: Object.freeze({ type: 'CHAIN_LENGTH', id: chain.id, residual: chainResidual, maxResidual: allowedChainResidual })
        })
      });
    }

    if (!Number.isFinite(contactResidual) || contactResidual > allowedContactResidual) {
      return Object.freeze({
        status: 'failed',
        code: 'motion_generated_contact_residual_failed',
        diagnostics: Object.freeze({
          chainId: chain.id,
          contactId: chain.contactId,
          solveStatus: solve?.status || 'UNKNOWN',
          chainResidualWorldUnits: chainResidual,
          contactResidualWorldUnits: contactResidual,
          firstFailure: Object.freeze({ type: 'CHAIN_CONTACT_DRIFT', id: chain.id, contact: chain.contactId, drift: contactResidual, maxDrift: allowedContactResidual })
        })
      });
    }

    return Object.freeze({
      status: 'ready',
      diagnostics: Object.freeze({
        chainId: chain.id,
        contactId: chain.contactId,
        solveStatus: solve?.status || 'SOLVED',
        length1: chain.length1,
        length2: chain.length2,
        chainResidualWorldUnits: chainResidual,
        contactResidualWorldUnits: contactResidual,
        guidedBendHintApplied: Boolean(chain.bendHint),
        firstFailure: null
      })
    });
  }

  function solvePhaseContacts(options = {}) {
    const coreApi = options.core || core;
    const THREE = options.THREE;
    const rootNode = options.rootNode;
    const avatar = options.avatar;
    const bodyScale = Number(options.bodyScale);
    const contacts = Array.isArray(options.contacts) ? options.contacts : [];
    const chains = Array.isArray(options.chains) ? options.chains : [];

    if (!coreApi || !THREE || !rootNode || !avatar) {
      return Object.freeze({ status: 'failed', code: 'motion_intelligence_adapter_unavailable' });
    }
    if (!contacts.length) {
      return Object.freeze({ status: 'ready', rootLocalPosition: rootNode.position.clone(), diagnostics: Object.freeze({ contactCount: 0, correctionStatus: 'NO_CONTACTS', rootTrajectoryPreserved: false, chainCount: 0, chainDiagnostics: Object.freeze([]), firstFailure: null, maxResidualWorldUnits: 0 }) });
    }

    const normalized = contacts.map(contact => Object.freeze({
      id: contact.id,
      current: toPoint(contact.current),
      anchor: toPoint(contact.anchor)
    }));

    const generatedIKOwnsContactSolve = chains.length > 0;
    const maxCorrection = Number.isFinite(bodyScale) && bodyScale > 0
      ? bodyScale * coreApi.DEFAULTS.anchorMaxDriftRatio
      : Infinity;
    let correction = Object.freeze({ status: 'SKIPPED_FOR_GENERATED_IK', rawMagnitude: 0, delta: Object.freeze({ x: 0, y: 0, z: 0 }) });

    if (!generatedIKOwnsContactSolve) {
      correction = coreApi.solveRootAnchorCorrection(normalized, { maxCorrection });
      if (correction.status === 'DIMENSION_MISMATCH') {
        return Object.freeze({ status: 'failed', code: 'motion_contact_dimension_mismatch', diagnostics: Object.freeze({ correctionStatus: correction.status, rootTrajectoryPreserved: false, firstFailure: Object.freeze({ type: 'CONTACT_DIMENSION_MISMATCH' }) }) });
      }

      if (correction.status === 'CORRECTION_REQUIRED') {
        const rootWorld = rootNode.getWorldPosition(new THREE.Vector3()).add(toVector3(THREE, correction.delta));
        const local = rootNode.parent?.worldToLocal ? rootNode.parent.worldToLocal(rootWorld) : rootNode.position.clone().add(toVector3(THREE, correction.delta));
        rootNode.position.copy(local);
        avatar.updateMatrixWorld?.(true);
      }
    }

    const chainDiagnostics = [];
    for (const chain of chains) {
      const solved = solveGeneratedChain({ coreApi, THREE, avatar, bodyScale, chain });
      if (solved.status !== 'ready') {
        return Object.freeze({
          status: 'failed',
          code: solved.code,
          rootLocalPosition: rootNode.position.clone(),
          diagnostics: Object.freeze({
            contactCount: contacts.length,
            correctionStatus: correction.status,
            correctionMagnitudeWorldUnits: Number(correction.rawMagnitude) || 0,
            rootTrajectoryPreserved: generatedIKOwnsContactSolve,
            chainCount: chains.length,
            chainDiagnostics: Object.freeze([...chainDiagnostics, solved.diagnostics]),
            firstFailure: solved.diagnostics?.firstFailure || null
          })
        });
      }
      chainDiagnostics.push(solved.diagnostics);
    }

    avatar.updateMatrixWorld?.(true);
    const refreshed = contacts.map(contact => Object.freeze({
      id: contact.id,
      current: toPoint(contact.node.getWorldPosition(new THREE.Vector3())),
      anchor: toPoint(contact.anchor),
      maxDrift: Number.isFinite(bodyScale) && bodyScale > 0
        ? bodyScale * (chains.length ? PHASE4_DEFAULTS.maxGeneratedContactResidualRatio : coreApi.DEFAULTS.anchorMaxDriftRatio)
        : 0
    }));
    const segmentConstraints = chains.flatMap(chain => {
      const hip = toPoint(worldPosition(THREE, chain.rootNode));
      const knee = toPoint(worldPosition(THREE, chain.jointNode));
      const ankle = toPoint(worldPosition(THREE, chain.endNode));
      return [
        { id: `${chain.id}:proximal`, proximal: hip, distal: knee, targetLength: chain.length1, toleranceRatio: PHASE4_DEFAULTS.maxChainResidualRatio },
        { id: `${chain.id}:distal`, proximal: knee, distal: ankle, targetLength: chain.length2, toleranceRatio: PHASE4_DEFAULTS.maxChainResidualRatio }
      ];
    });
    const validation = coreApi.validateKinematicPose({ contacts: refreshed, segmentConstraints });
    const residual = maxContactResidual(coreApi, refreshed);

    if (validation.status !== 'PASS') {
      return Object.freeze({
        status: 'failed',
        code: 'motion_kinematic_validation_failed',
        rootLocalPosition: rootNode.position.clone(),
        diagnostics: Object.freeze({
          contactCount: refreshed.length,
          correctionStatus: correction.status,
          correctionMagnitudeWorldUnits: Number(correction.rawMagnitude) || 0,
          rootTrajectoryPreserved: generatedIKOwnsContactSolve,
          chainCount: chains.length,
          chainDiagnostics: Object.freeze(chainDiagnostics),
          maxResidualWorldUnits: residual,
          firstFailure: validation.firstFailure,
          failures: validation.failures
        })
      });
    }

    return Object.freeze({
      status: 'ready',
      rootLocalPosition: rootNode.position.clone(),
      diagnostics: Object.freeze({
        contactCount: refreshed.length,
        correctionStatus: correction.status,
        correctionMagnitudeWorldUnits: Number(correction.rawMagnitude) || 0,
        rootTrajectoryPreserved: generatedIKOwnsContactSolve,
        chainCount: chains.length,
        chainDiagnostics: Object.freeze(chainDiagnostics),
        maxResidualWorldUnits: residual,
        firstFailure: null
      })
    });
  }

  // Solve a full root orientation from longitudinal direction plus explicit
  // signed forward evidence. A single observed line does not establish roll.
  // This pure target solver does not mutate the rig or claim a measured 3D pose.
  function solveTorsoOrientation(THREE,bodyFrame,target,parentWorldQuaternion){
    const fail=(code,detail=null)=>Object.freeze({status:"failed",code,detail,animationEligible:false,fullBodyPoseVerified:false});
    if(!THREE?.Vector3||!THREE?.Quaternion||!THREE?.Matrix4||!bodyFrame?.bodyFrameQualified||
      bodyFrame.convention!=="x_anatomical_left_y_up_z_forward")return fail("TORSO_BODY_FRAME_REQUIRED");
    const valid=p=>p&&["x","y","z"].every(k=>typeof p[k]==="number"&&Number.isFinite(p[k]));
    const unit=p=>valid(p)&&Math.abs(Math.hypot(p.x,p.y,p.z)-1)<=1e-5;
    const vec=p=>new THREE.Vector3(p.x,p.y,p.z),pack=v=>Object.freeze({x:v.x,y:v.y,z:v.z});
    const basis=bodyFrame.hipsLocalBasis;
    if(!basis||![basis.x,basis.y,basis.z].every(unit))return fail("TORSO_LOCAL_BASIS_INVALID");
    const lx=vec(basis.x),ly=vec(basis.y),lz=vec(basis.z);
    if(Math.max(Math.abs(lx.dot(ly)),Math.abs(lx.dot(lz)),Math.abs(ly.dot(lz)))>1e-5||
      lx.clone().cross(ly).dot(lz)<1-1e-5)return fail("TORSO_LOCAL_BASIS_INVALID");
    if(!unit(target?.upDirection)||!["observed_projected_direction","declared_3d_direction"].includes(target.upProvenance))
      return fail("TORSO_LONGITUDINAL_DIRECTION_INVALID");
    if(target.upProvenance==="observed_projected_direction"&&Math.abs(target.upDirection.z)>1e-5)
      return fail("TORSO_PROJECTED_DIRECTION_INVALID");
    // Without independent evidence, return an explicit unresolved result, not
    // shortest swing, a guessed camera-facing chest, or inherited twist.
    if(target.forwardDirection===undefined)return fail("TORSO_AXIAL_ORIENTATION_UNRESOLVED");
    if(!unit(target.forwardDirection)||!["declared_posture_prior","reviewed_3d_reference"].includes(target.forwardProvenance))
      return fail("TORSO_FORWARD_EVIDENCE_INVALID");
    if(!Array.isArray(parentWorldQuaternion)||parentWorldQuaternion.length!==4||
      !parentWorldQuaternion.every(Number.isFinite)||Math.abs(Math.hypot(...parentWorldQuaternion)-1)>1e-5)
      return fail("TORSO_PARENT_ROTATION_INVALID");
    const up=vec(target.upDirection).normalize(),forwardHint=vec(target.forwardDirection).normalize();
    const alignment=up.dot(forwardHint);
    if(Math.abs(alignment)>.35)return fail("TORSO_FORWARD_CONFLICT");
    const forward=forwardHint.clone().addScaledVector(up,-alignment).normalize();
    const left=up.clone().cross(forward).normalize();
    const worldBasis=new THREE.Matrix4().makeBasis(left,up,forward);
    const localBasis=new THREE.Matrix4().makeBasis(lx,ly,lz);
    const worldQ=new THREE.Quaternion().setFromRotationMatrix(worldBasis)
      .multiply(new THREE.Quaternion().setFromRotationMatrix(localBasis).invert()).normalize();
    const localQ=new THREE.Quaternion().fromArray(parentWorldQuaternion).normalize().invert().multiply(worldQ).normalize();
    const residual=Math.max(lx.clone().applyQuaternion(worldQ).distanceTo(left),
      ly.clone().applyQuaternion(worldQ).distanceTo(up),lz.clone().applyQuaternion(worldQ).distanceTo(forward));
    if(!Number.isFinite(residual)||residual>1e-5)return fail("TORSO_ORIENTATION_RESIDUAL_EXCEEDED",residual);
    return Object.freeze({status:"ready",worldQuaternion:Object.freeze(worldQ.toArray()),localQuaternion:Object.freeze(localQ.toArray()),
      worldBasis:Object.freeze({x:pack(left),y:pack(up),z:pack(forward)}),maxDirectionResidual:residual,
      upProvenance:target.upProvenance,forwardProvenance:target.forwardProvenance,
      forwardProjectionDegrees:THREE.MathUtils.radToDeg(forwardHint.angleTo(forward)),
      axialTwistObserved:false,orientationInferred:true,fullBodyPoseVerified:false,animationEligible:false});
  }

  // Qualify a complete timestamped sequence without inventing missing
  // orientations or smoothing discontinuities. The fixed parent rotation is
  // explicit; moving reference frames require a separate calibrated contract.
  function qualifyTorsoOrientationSequence(THREE,bodyFrame,frames,parentWorldQuaternion,policy){
    const fail=(code,frameIndex=null,detail=null)=>Object.freeze({status:"failed",code,frameIndex,detail,
      orientationSequenceQualified:false,axialTwistObserved:false,animationEligible:false,fullBodyPoseVerified:false});
    if(!policy||typeof policy.source!=="string"||!policy.source.trim()||
      !Number.isFinite(policy.maxAngularSpeedDegreesPerSecond)||policy.maxAngularSpeedDegreesPerSecond<=0||
      !Number.isFinite(policy.maxStepDegrees)||policy.maxStepDegrees<=0||policy.maxStepDegrees>=180||
      !Number.isSafeInteger(policy.maxGapMs)||policy.maxGapMs<=0||policy.maxGapMs>500)
      return fail("TORSO_SEQUENCE_POLICY_INVALID");
    if(!Array.isArray(frames)||frames.length<2||frames.length>251)return fail("TORSO_SEQUENCE_FRAMES_INVALID");
    const output=[],evidence=new Set();
    let previous=null,maxStep=0,maxSpeed=0;
    const Q=THREE?.Quaternion;
    if(!Q)return fail("TORSO_SEQUENCE_DEPENDENCY_MISSING");
    const vec=p=>new THREE.Vector3(p.x,p.y,p.z);
    const canonicalize=(q,prior)=>{if(prior&&prior.dot(q)<0)q.set(-q.x,-q.y,-q.z,-q.w);return q;};
    for(let i=0;i<frames.length;i++){
      const frame=frames[i];
      if(!frame||!Number.isSafeInteger(frame.elapsedMs)||frame.elapsedMs<0||
        (i===0&&frame.elapsedMs!==0)||frame.elapsedMs>15000||
        (previous&&frame.elapsedMs<=previous.elapsedMs))return fail("TORSO_SEQUENCE_TIMESTAMP_INVALID",i);
      const gap=previous?frame.elapsedMs-previous.elapsedMs:0;
      if(gap>policy.maxGapMs)return fail("TORSO_SEQUENCE_TRACKING_GAP",i,{gapMs:gap});
      // Require evidence identity on every sample, not just an initial prior.
      // No unreviewed switching between priors or measured coordinate systems.
      if(typeof frame.forwardEvidenceId!=="string"||!frame.forwardEvidenceId.trim()||frame.forwardEvidenceId.length>160)
        return fail("TORSO_SEQUENCE_EVIDENCE_REQUIRED",i);
      const solved=solveTorsoOrientation(THREE,bodyFrame,frame.target,parentWorldQuaternion);
      if(solved.status!=="ready")return fail(solved.code,i,solved.detail);
      if(previous&&(frame.forwardEvidenceId!==previous.forwardEvidenceId||
        solved.forwardProvenance!==previous.forwardProvenance||solved.upProvenance!==previous.upProvenance))
        return fail("TORSO_SEQUENCE_EVIDENCE_CHANGED",i);
      const world=canonicalize(new Q().fromArray(solved.worldQuaternion),previous?.world);
      const local=canonicalize(new Q().fromArray(solved.localQuaternion),previous?.local);
      let step=0,speed=0,forwardStep=0;
      if(previous){
        step=THREE.MathUtils.radToDeg(previous.world.angleTo(world));
        forwardStep=THREE.MathUtils.radToDeg(vec(previous.basis.z).angleTo(vec(solved.worldBasis.z)));
        speed=step*1000/gap;
        if(![step,speed,forwardStep].every(Number.isFinite))return fail("TORSO_SEQUENCE_ROTATION_INVALID",i);
        if(step>policy.maxStepDegrees+1e-6||speed>policy.maxAngularSpeedDegreesPerSecond+1e-6)
          return fail("TORSO_SEQUENCE_ROTATION_DISCONTINUITY",i,{gapMs:gap,stepDegrees:step,speedDegreesPerSecond:speed,forwardStepDegrees:forwardStep});
      }
      maxStep=Math.max(maxStep,step);maxSpeed=Math.max(maxSpeed,speed);
      evidence.add(frame.forwardEvidenceId);
      output.push(Object.freeze({elapsedMs:frame.elapsedMs,worldQuaternion:Object.freeze(world.toArray()),localQuaternion:Object.freeze(local.toArray()),
        worldBasis:solved.worldBasis,upProvenance:solved.upProvenance,forwardProvenance:solved.forwardProvenance,
        forwardEvidenceId:frame.forwardEvidenceId,stepDegrees:step,speedDegreesPerSecond:speed,forwardStepDegrees:forwardStep,
        forwardProjectionDegrees:solved.forwardProjectionDegrees}));
      previous={elapsedMs:frame.elapsedMs,world,local,basis:solved.worldBasis,forwardEvidenceId:frame.forwardEvidenceId,
        upProvenance:solved.upProvenance,forwardProvenance:solved.forwardProvenance};
    }
    return Object.freeze({status:"ready",schemaVersion:1,frames:Object.freeze(output),frameCount:output.length,
      durationMs:output[output.length-1].elapsedMs,policySource:policy.source,evidenceIds:Object.freeze([...evidence]),
      maxStepDegrees:maxStep,maxAngularSpeedDegreesPerSecond:maxSpeed,
      orientationSequenceQualified:true,axialTwistObserved:false,orientationInferred:true,
      interpolationQualified:false,animationEligible:false,fullBodyPoseVerified:false});
  }

  // Explicit, opt-in rig binding. Calibrate at the attested rest pose once,
  // never recompute the reference from the pose being constrained.
  function createHingeConstraintSession(options={}){
    const {THREE,avatar,compatibility,restPoseValid,canonicalMap,toeMap,fingerMap,policies,coordinated,torso,surface,contactLifecycle,rootSolve,limbSolve,convergence,sequence,sequenceEnvironment,sequenceCollision,limbSeed}=options;
    const fail=(code,detail=null)=>Object.freeze({status:"failed",code,detail,animationEligible:false,clinicalValidation:false});
    if(!core?.enforceHingeRotation||!compatibility?.calibrateSignedHingeAxes||!compatibility?.qualifyCanonicalRig||
      !THREE?.Quaternion||!avatar||restPoseValid!==true)return fail("HINGE_SESSION_INPUT_REQUIRED");
    const calibration=compatibility.calibrateSignedHingeAxes(THREE,avatar,{restPoseValid,canonicalMap,toeMap});
    if(calibration.status!=="ready")return fail("HINGE_CALIBRATION_FAILED",calibration.code);
    const ids=Object.keys(calibration.axes),own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
    const exactKeys=o=>!!o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===ids.length&&ids.every(id=>own(o,id));
    if(!exactKeys(policies))return fail("HINGE_POLICIES_INCOMPLETE");
    const bindings=[],policyCopies={};
    const inventory=()=>{const nodes=[];avatar.traverse(n=>{if(n.isBone)nodes.push(n);});return nodes;};
    const originalBones=inventory(),byName=new Map(originalBones.map(n=>[n.name,n]));
    const root=byName.get(calibration.canonicalMap.Hips);
    for(const id of ids){
      const ref=calibration.axes[id],node=byName.get(ref.nativeName),policy=policies[id];
      if(!node||!policy||typeof policy!=="object")return fail("HINGE_BINDING_INVALID",id);
      const copy=Object.freeze({...policy});
      const check=core.enforceHingeRotation(ref,node.quaternion.toArray(),copy);
      if(check.code==="HINGE_POLICY_INVALID")return fail(check.code,id);
      policyCopies[id]=copy;bindings.push({id,ref,node});
    }
    // Lock skeleton identity and local segment geometry. Root translation is
    // allowed; animation may rotate any bone but not change its dimensions.
    const geometry=originalBones.map(node=>({node,name:node.name,parent:node.parent,
      position:node.position.clone(),scale:node.scale.clone()}));
    // Optional coordinated validation reuses the existing support operator and
    // core kinematic validator. Point contacts are bone centers, not mesh or
    // floor proof; the caller declares phase-specific world-space anchors.
    const strictPoint=p=>!!p&&["x","y","z"].every(k=>typeof p[k]==="number"&&Number.isFinite(p[k]));
    const canonicalNodes=new Map(Object.entries(calibration.canonicalMap).map(([id,name])=>[id,byName.get(name)]));
    const canonicalObjects=new Map([...canonicalNodes].map(([id,node])=>[node,id]));
    const segments=[];
    const endpoints=new Map();
    let segmentTolerance=null;
    function updateWorld(){avatar.updateWorldMatrix(true,true);}
    function rigidWorld(node){
      const e=node.matrixWorld.elements,columns=[new THREE.Vector3(e[0],e[1],e[2]),new THREE.Vector3(e[4],e[5],e[6]),new THREE.Vector3(e[8],e[9],e[10])];
      const lengths=columns.map(v=>v.length()),max=Math.max(...lengths),min=Math.min(...lengths);
      if(!e.every(Number.isFinite)||min<=1e-9||(max-min)/max>1e-3)return false;
      columns.forEach(v=>v.normalize());
      return Math.max(Math.abs(columns[0].dot(columns[1])),Math.abs(columns[0].dot(columns[2])),Math.abs(columns[1].dot(columns[2])))<=1e-3&&
        columns[0].clone().cross(columns[1]).dot(columns[2])>=.999;
    }
    if(coordinated!==undefined){
      if(!coordinated||!Number.isFinite(coordinated.segmentToleranceRatio)||coordinated.segmentToleranceRatio<0||
        coordinated.segmentToleranceRatio>.05||!coordinated.supportPolicy?.ENDPOINTS||
        !core?.validateKinematicPose)return fail("COORDINATED_POLICY_INVALID");
      segmentTolerance=coordinated.segmentToleranceRatio;
      updateWorld();
      for(const [id,node] of canonicalNodes){
        if(!node||!rigidWorld(node))return fail("COORDINATED_REFERENCE_TRANSFORM_INVALID",id);
        if(id==="Hips")continue;
        let parent=node.parent;
        while(parent&&!canonicalObjects.has(parent))parent=parent.parent;
        if(!parent)return fail("COORDINATED_REFERENCE_PARENT_MISSING",id);
        const length=worldPosition(THREE,node).distanceTo(worldPosition(THREE,parent));
        // Some rigs have coincident auxiliary canonical joints. Preserve
        // their zero separation with an absolute tolerance, never divide by zero.
        if(!Number.isFinite(length))return fail("COORDINATED_REFERENCE_LENGTH_INVALID",id);
        segments.push({id:canonicalObjects.get(parent)+":"+id,parent,node,length});
      }
      for(const [id,record] of Object.entries(coordinated.supportPolicy.ENDPOINTS)){
        const node=canonicalNodes.get(record?.bone);
        if(!node)return fail("COORDINATED_SUPPORT_BINDING_INVALID",id);
        endpoints.set(id,node);
      }
      if(endpoints.size!==4)return fail("COORDINATED_SUPPORT_BINDING_INVALID");
    }
    // Optional support-plane profile. Preserve endpoint IDs but explicitly
    // change their anchor semantics from joint centers to offset references.
    // Offsets are rig-specific, caller-declared bone-local coordinates.
    let surfaceBinding=null;
    if(surface!==undefined){
      if(segmentTolerance===null||!compatibility.calibrateSupportReferences||
        !surface||typeof surface.source!=="string"||!surface.source.trim()||
        !strictPoint(surface.plane?.origin)||!strictPoint(surface.plane?.normal)||
        Math.abs(Math.hypot(surface.plane.normal.x,surface.plane.normal.y,surface.plane.normal.z)-1)>1e-5||
        ![surface.maxSeparationWorldUnits,surface.maxPenetrationWorldUnits,surface.maxNormalErrorDegrees].every(Number.isFinite)||
        surface.maxSeparationWorldUnits<0||surface.maxPenetrationWorldUnits<0||
        surface.maxNormalErrorDegrees<0||surface.maxNormalErrorDegrees>=90||
        !surface.offsets||typeof surface.offsets!=="object"||Array.isArray(surface.offsets)||
        Object.keys(surface.offsets).length!==endpoints.size||![...endpoints.keys()].every(id=>own(surface.offsets,id)))
        return fail("SUPPORT_SURFACE_POLICY_INVALID");
      const refs=compatibility.calibrateSupportReferences(THREE,avatar,{restPoseValid,canonicalMap,toeMap,fingerMap});
      if(refs.status!=="ready")return fail("SUPPORT_SURFACE_CALIBRATION_FAILED",refs.code);
      const body=compatibility.calibrateBodyFrame(THREE,avatar,{restPoseValid,canonicalMap,toeMap});
      if(body.status!=="ready")return fail("SUPPORT_SURFACE_CALIBRATION_FAILED",body.code);
      const points=new Map();
      for(const id of endpoints.keys()){
        const ref=refs.references[id],offset=surface.offsets[id],node=byName.get(ref?.nativeName);
        if(!ref||!node||!rigidWorld(node)||offset?.nativeName!==ref.nativeName||
          !strictPoint(offset.pointOffsetBoneLocal)||typeof offset.source!=="string"||!offset.source.trim())
          return fail("SUPPORT_SURFACE_OFFSET_INVALID",id);
        const base=toVector3(THREE,ref.pointBoneLocal),local=base.clone().add(toVector3(THREE,offset.pointOffsetBoneLocal));
        const length=node.localToWorld(local.clone()).distanceTo(node.localToWorld(base.clone()));
        if(!Number.isFinite(length)||length>body.torsoScaleWorld*.25)return fail("SUPPORT_SURFACE_OFFSET_EXCESSIVE",id);
        points.set(id,{node,local,normal:toVector3(THREE,ref.normalBoneLocal),source:offset.source});
      }
      surfaceBinding={points,origin:toVector3(THREE,surface.plane.origin),normal:toVector3(THREE,surface.plane.normal).normalize(),
        maxSeparation:surface.maxSeparationWorldUnits,maxPenetration:surface.maxPenetrationWorldUnits,
        maxNormalError:surface.maxNormalErrorDegrees,source:surface.source};
    }
    function surfacePoint(id){
      const b=surfaceBinding?.points.get(id);
      return b?b.node.localToWorld(b.local.clone()):worldPosition(THREE,endpoints.get(id));
    }
    function validateSurface(contacts){
      const b=surfaceBinding,active=new Set(contacts.map(c=>c.id)),failures=[],measurements=[];
      for(const [id,ref] of b.points){
        if(!rigidWorld(ref.node)){failures.push({type:"SUPPORT_SURFACE_TRANSFORM_INVALID",id});continue;}
        const point=surfacePoint(id),outward=ref.normal.clone().applyQuaternion(worldQuaternion(THREE,ref.node)).normalize();
        const height=point.clone().sub(b.origin).dot(b.normal),normalError=THREE.MathUtils.radToDeg(outward.angleTo(b.normal.clone().negate()));
        if(!point.toArray().every(Number.isFinite)||!Number.isFinite(height)||!Number.isFinite(normalError)){
          failures.push({type:"SUPPORT_SURFACE_MEASUREMENT_INVALID",id});continue;
        }
        const planted=active.has(id);
        measurements.push(Object.freeze({id,active:planted,signedClearanceWorldUnits:height,normalErrorDegrees:normalError,offsetSource:ref.source}));
        if(height< -b.maxPenetration-1e-8)failures.push({type:"SUPPORT_SURFACE_PENETRATION",id,valueWorldUnits:height});
        if(planted&&height>b.maxSeparation+1e-8)failures.push({type:"SUPPORT_SURFACE_SEPARATION",id,valueWorldUnits:height});
        if(planted&&normalError>b.maxNormalError+1e-6)failures.push({type:"SUPPORT_SURFACE_NORMAL_MISMATCH",id,valueDegrees:normalError});
      }
      return Object.freeze({status:failures.length?"FAILED":"PASS",source:b.source,
        measurements:Object.freeze(measurements),failures:Object.freeze(failures.map(Object.freeze)),
        firstFailure:failures.length?Object.freeze({...failures[0]}):null,activeContactCount:active.size,
        referenceCount:b.points.size,physicalSurfaceVerified:false,groundContactVerified:false});
    }

    // Optional timestamped lifecycle for explicit support declarations.
    // A new anchor is established only from a successfully validated pose;
    // hold never recenters an anchor. This is not automatic contact inference.
    let lifecycle=null;
    if(contactLifecycle!==undefined){
      if(!surfaceBinding||!contactLifecycle||typeof contactLifecycle.source!=="string"||!contactLifecycle.source.trim()||
        !Number.isSafeInteger(contactLifecycle.maxGapMs)||contactLifecycle.maxGapMs<1||contactLifecycle.maxGapMs>500||
        !Number.isFinite(contactLifecycle.maxDriftWorldUnits)||contactLifecycle.maxDriftWorldUnits<0)
        return fail("CONTACT_LIFECYCLE_POLICY_INVALID");
      lifecycle={source:contactLifecycle.source,maxGapMs:contactLifecycle.maxGapMs,
        maxDrift:contactLifecycle.maxDriftWorldUnits,lastElapsedMs:null,
        states:new Map([...endpoints.keys()].map(id=>[id,{state:"free",anchor:null,plantedAtMs:null,evidenceId:null}]))};
    }
    function lifecycleSnapshot(){
      if(!lifecycle)return null;
      return Object.freeze({source:lifecycle.source,lastElapsedMs:lifecycle.lastElapsedMs,
        contacts:Object.freeze([...lifecycle.states].map(([id,s])=>Object.freeze({id,state:s.state,
          anchor:s.anchor?Object.freeze({...s.anchor}):null,plantedAtMs:s.plantedAtMs,evidenceId:s.evidenceId})))});
    }
    function prepareLifecycle(frame){
      if(!frame||typeof frame!=="object"||Array.isArray(frame)||!Number.isSafeInteger(frame.elapsedMs)||
        frame.elapsedMs<0||(lifecycle.lastElapsedMs===null?frame.elapsedMs!==0:frame.elapsedMs<=lifecycle.lastElapsedMs))
        return fail("CONTACT_LIFECYCLE_TIMESTAMP_INVALID");
      if(lifecycle.lastElapsedMs!==null&&frame.elapsedMs-lifecycle.lastElapsedMs>lifecycle.maxGapMs)
        return fail("CONTACT_LIFECYCLE_TRACKING_GAP");
      if(!Array.isArray(frame.commands)||frame.commands.length!==endpoints.size)
        return fail("CONTACT_LIFECYCLE_DECLARATION_INVALID");
      const commands=new Map();
      for(const c of frame.commands){
        if(!c||!endpoints.has(c.id)||commands.has(c.id)||!["free","plant","hold","release"].includes(c.action)||
          typeof c.evidenceId!=="string"||!c.evidenceId.trim()||c.evidenceId.length>160||
          Object.keys(c).some(k=>!["id","action","evidenceId"].includes(k)))
          return fail("CONTACT_LIFECYCLE_DECLARATION_INVALID");
        const prior=lifecycle.states.get(c.id);
        if(prior.state==="planted"? !["hold","release"].includes(c.action):!["free","plant"].includes(c.action))
          return fail("CONTACT_LIFECYCLE_TRANSITION_INVALID",{id:c.id,prior:prior.state,action:c.action});
        commands.set(c.id,{id:c.id,action:c.action,evidenceId:c.evidenceId});
      }
      return {status:"ready",elapsedMs:frame.elapsedMs,commands};
    }
    function resolveLifecycle(prepared){
      updateWorld();
      const states=new Map(),contacts=[];
      for(const [id,c] of prepared.commands){
        const prior=lifecycle.states.get(id);
        let next;
        if(c.action==="hold")next={...prior,evidenceId:c.evidenceId};
        else if(c.action==="plant"){
          const anchor=toPoint(surfacePoint(id));
          if(!strictPoint(anchor))return fail("CONTACT_LIFECYCLE_ANCHOR_INVALID",id);
          next={state:"planted",anchor,plantedAtMs:prepared.elapsedMs,evidenceId:c.evidenceId};
        }else next={state:"free",anchor:null,plantedAtMs:null,evidenceId:c.evidenceId};
        states.set(id,next);
        if(next.state==="planted")contacts.push({id,node:endpoints.get(id),anchor:next.anchor,maxDrift:lifecycle.maxDrift});
      }
      return {status:"ready",states,contacts};
    }

    // E.6A: one shared translation degree of freedom couples every fixed
    // support anchor to the declared root target. Reuse the existing core
    // least-squares translation; never move anchors to manufacture success.
    let rootPolicy=null;
    if(rootSolve!==undefined){
      if(!surfaceBinding||!core?.solveRootAnchorCorrection||!rootSolve||
        typeof rootSolve.source!=="string"||!rootSolve.source.trim()||
        !Number.isFinite(rootSolve.maxCorrectionWorldUnits)||rootSolve.maxCorrectionWorldUnits<0)
        return fail("COUPLED_ROOT_POLICY_INVALID");
      rootPolicy={source:rootSolve.source,maxCorrection:rootSolve.maxCorrectionWorldUnits};
    }
    function prepareRoot(request){
      if(!request||typeof request!=="object"||Array.isArray(request)||
        !strictPoint(request.targetWorld)||typeof request.source!=="string"||!request.source.trim()||
        Object.keys(request).some(k=>!["targetWorld","source"].includes(k)))
        return fail("COUPLED_ROOT_TARGET_INVALID");
      updateWorld();
      if(root.parent&&!rigidWorld(root.parent))return fail("COUPLED_ROOT_PARENT_INVALID");
      return {status:"ready",target:toVector3(THREE,request.targetWorld),source:request.source};
    }
    function solveCoupledRoot(prepared,contacts,preparedLifecycle,correctionFraction=1){
      const fixed=preparedLifecycle?[...preparedLifecycle.commands.values()].filter(c=>c.action==="hold").map(c=>({
        id:c.id,anchor:lifecycle.states.get(c.id).anchor,maxDrift:lifecycle.maxDrift
      })):contacts;
      const place=point=>{
        root.position.copy(root.parent?root.parent.worldToLocal(point.clone()):point);
        updateWorld();
        return root.position.toArray().every(Number.isFinite)&&worldPosition(THREE,root).distanceTo(point)<=1e-6;
      };
      if(!place(prepared.target))return fail("COUPLED_ROOT_TARGET_PLACEMENT_FAILED");
      const observations=fixed.map(c=>({id:c.id,current:toPoint(surfacePoint(c.id)),anchor:c.anchor}));
      if(observations.some(c=>!strictPoint(c.current)||!strictPoint(c.anchor)))return fail("COUPLED_ROOT_CONTACT_INVALID");
      const solution=core.solveRootAnchorCorrection(observations,{maxCorrection:rootPolicy.maxCorrection});
      if(!["NO_CONTACTS","ALIGNED","CORRECTION_REQUIRED"].includes(solution.status)||!strictPoint(solution.delta))
        return fail("COUPLED_ROOT_SOLVE_FAILED",solution.status);
      const desired=prepared.target.clone().addScaledVector(toVector3(THREE,solution.delta),correctionFraction);
      if(!place(desired))return fail("COUPLED_ROOT_CORRECTION_PLACEMENT_FAILED");
      const actual=worldPosition(THREE,root),correction=actual.distanceTo(prepared.target);
      if(!Number.isFinite(correction)||correction>rootPolicy.maxCorrection+1e-6)
        return fail("COUPLED_ROOT_CORRECTION_BUDGET_EXCEEDED");
      const residuals=Object.freeze(fixed.map(c=>Object.freeze({id:c.id,
        beforeWorldUnits:core.distance(observations.find(o=>o.id===c.id).current,c.anchor),
        afterWorldUnits:core.distance(toPoint(surfacePoint(c.id)),c.anchor),maxDriftWorldUnits:c.maxDrift})));
      if(residuals.some(c=>!Number.isFinite(c.afterWorldUnits)))return fail("COUPLED_ROOT_CONTACT_INVALID");
      return Object.freeze({status:"ready",mode:"shared_root_translation",policySource:rootPolicy.source,targetSource:prepared.source,
        requestedWorldPosition:Object.freeze(toPoint(prepared.target)),actualWorldPosition:Object.freeze(toPoint(actual)),
        correctionFraction,correctionWorldUnits:correction,unboundedCorrectionWorldUnits:Number(solution.rawMagnitude)||0,
        maxCorrectionWorldUnits:rootPolicy.maxCorrection,fixedContactCount:fixed.length,residuals,
        rootCorrectionApplied:correction>1e-8,allFixedAnchorsWithinTolerance:residuals.every(c=>c.afterWorldUnits<=c.maxDriftWorldUnits),
        limbCorrectionApplied:false,fullBodyPoseVerified:false,animationEligible:false});
    }

    // E.6B: analytic two-segment reach, constrained signed hinge and
    // bounded proximal/end orientation corrections. Root remains at its
    // E.6A solution; final validation owns all acceptance decisions.
    let limbPolicy=null;
    const limbBindings=new Map();
    if(limbSolve!==undefined){
      if(!rootPolicy||!core?.solveTwoBoneChain||!limbSolve||typeof limbSolve.source!=="string"||!limbSolve.source.trim()||
        ![limbSolve.maxProximalCorrectionDegrees,limbSolve.maxHingeCorrectionDegrees,limbSolve.maxEndCorrectionDegrees].every(v=>Number.isFinite(v)&&v>=0&&v<180))
        return fail("COUPLED_LIMB_POLICY_INVALID");
      limbPolicy={source:limbSolve.source,proximal:limbSolve.maxProximalCorrectionDegrees,hinge:limbSolve.maxHingeCorrectionDegrees,end:limbSolve.maxEndCorrectionDegrees};
      for(const side of ["left","right"]){
        const prefix=side==="left"?"Left":"Right";
        for(const [kind,prox,joint,end] of [["hand","Arm","elbow","Hand"],["foot","UpLeg","knee","Foot"]]){
          const id=side+"_"+kind,hinge=bindings.find(b=>b.id===side+"_"+joint),proximal=canonicalNodes.get(prefix+prox),terminal=canonicalNodes.get(prefix+end);
          const contact=surfaceBinding.points.get(id);
          const desc=(n,a)=>{for(let p=n;p;p=p.parent)if(p===a)return true;return false;};
          if(!hinge||!proximal||!terminal||!contact||!desc(hinge.node,proximal)||!desc(terminal,hinge.node)||!desc(contact.node,terminal))
            return fail("COUPLED_LIMB_BINDING_INVALID",id);
          limbBindings.set(id,{id,hinge,proximal,terminal,contact});
        }
      }
    }
    // E.8B1: explicit canonical proximal/terminal pose seeds, captured
    // against attested rest. A seed is a declared rotation, not measured
    // shoulder/hip/wrist/ankle ROM. IK may correct it within its own budget.
    const seedIds=["LeftArm","RightArm","LeftUpLeg","RightUpLeg","LeftHand","RightHand","LeftFoot","RightFoot"];
    let seedPolicy=null;
    const seedAngle=(q,r)=>{
      const d=r.clone().invert().multiply(q).normalize();
      return THREE.MathUtils.radToDeg(2*Math.atan2(Math.hypot(d.x,d.y,d.z),Math.abs(d.w)));
    };
    if(limbSeed!==undefined){
      if(!limbPolicy||!limbSeed||typeof limbSeed.source!=="string"||!limbSeed.source.trim()||
        limbSeed.coordinateSpace!=="rest_relative_local_quaternion"||
        !limbSeed.maxRotationDegrees||Object.keys(limbSeed.maxRotationDegrees).length!==seedIds.length)
        return fail("CANONICAL_LIMB_SEED_POLICY_INVALID");
      const records=new Map();
      for(const id of seedIds){
        const node=canonicalNodes.get(id),limit=limbSeed.maxRotationDegrees[id];
        if(!node||!own(limbSeed.maxRotationDegrees,id)||!Number.isFinite(limit)||limit<0||limit>=180||
          !node.quaternion.toArray().every(Number.isFinite)||Math.abs(node.quaternion.lengthSq()-1)>1e-5)
          return fail("CANONICAL_LIMB_SEED_POLICY_INVALID",id);
        records.set(id,{node,rest:node.quaternion.clone().normalize(),limit});
      }
      seedPolicy={source:limbSeed.source,records};
    }
    function prepareLimbSeed(request){
      if(!request||typeof request.source!=="string"||!request.source.trim()||
        !request.rotations||typeof request.rotations!=="object"||Array.isArray(request.rotations)||
        Object.keys(request.rotations).length!==seedIds.length)
        return fail("CANONICAL_LIMB_SEED_REQUEST_INCOMPLETE");
      const rotations=[];
      for(const [id,r] of seedPolicy.records){
        const v=request.rotations[id];
        if(!own(request.rotations,id)||!Array.isArray(v)||v.length!==4||!v.every(Number.isFinite))
          return fail("CANONICAL_LIMB_SEED_ROTATION_INVALID",id);
        const delta=new THREE.Quaternion().fromArray(v);
        if(Math.abs(delta.lengthSq()-1)>1e-5)return fail("CANONICAL_LIMB_SEED_ROTATION_INVALID",id);
        delta.normalize();
        const q=r.rest.clone().multiply(delta).normalize(),degrees=seedAngle(q,r.rest);
        if(!Number.isFinite(degrees)||degrees>r.limit+1e-6)
          return fail("CANONICAL_LIMB_SEED_LIMIT_EXCEEDED",{id,degrees,maxDegrees:r.limit});
        rotations.push({id,node:r.node,q,degrees});
      }
      return {status:"ready",source:request.source,rotations};
    }
    function validateLimbSeedFinal(prepared){
      const measurements=[];
      for(const item of prepared.rotations){
        const actual=item.node.quaternion,r=seedPolicy.records.get(item.id);
        if(!actual.toArray().every(Number.isFinite)||Math.abs(actual.lengthSq()-1)>1e-5)
          return fail("CANONICAL_LIMB_FINAL_ROTATION_INVALID",item.id);
        const degrees=seedAngle(actual.clone().normalize(),r.rest);
        if(!Number.isFinite(degrees)||degrees>r.limit+1e-6)
          return fail("CANONICAL_LIMB_FINAL_LIMIT_EXCEEDED",{id:item.id,degrees,maxDegrees:r.limit});
        measurements.push(Object.freeze({canonicalId:item.id,requestedDegrees:item.degrees,finalDegrees:degrees,
          correctionDegrees:seedAngle(actual.clone().normalize(),item.q),maxDegrees:r.limit}));
      }
      return Object.freeze({status:"PASS",source:prepared.source,policySource:seedPolicy.source,
        coordinateSpace:"rest_relative_local_quaternion",measurements:Object.freeze(measurements),anatomicalRomVerified:false});
    }
    function fixedSupports(contacts,preparedLifecycle){
      return preparedLifecycle?[...preparedLifecycle.commands.values()].filter(c=>c.action==="hold").map(c=>({
        id:c.id,anchor:lifecycle.states.get(c.id).anchor,maxDrift:lifecycle.maxDrift
      })):contacts;
    }
    function solveCoupledLimbs(contacts,preparedLifecycle){
      const fixed=fixedSupports(contacts,preparedLifecycle),reports=[];
      const rad=THREE.MathUtils.degToRad,deg=THREE.MathUtils.radToDeg,V=THREE.Vector3,Q=THREE.Quaternion;
      const reject=(code,id,detail=null)=>Object.freeze({...fail(code,{id,detail}),reports:Object.freeze(reports)});
      const position=n=>worldPosition(THREE,n);
      const localAngle=(node,q)=>deg(node.quaternion.angleTo(q));
      const basisQ=(first,second)=>{
        const x=first.clone().normalize(),y=second.clone().addScaledVector(x,-second.dot(x));
        if(y.length()<1e-8)return null;
        y.normalize();const z=x.clone().cross(y).normalize();
        return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));
      };
      for(const c of fixed){
        const b=limbBindings.get(c.id),{proximal,hinge,terminal,contact}=b;
        const j=hinge.node,ref=hinge.ref,anchor=toVector3(THREE,c.anchor);
        updateWorld();
        const before=surfacePoint(c.id).distanceTo(anchor);
        const currentNormal=contact.normal.clone().applyQuaternion(worldQuaternion(THREE,contact.node)).normalize();
        const normalError=deg(currentNormal.angleTo(surfaceBinding.normal.clone().negate()));
        if(before<=c.maxDrift&&normalError<=surfaceBinding.maxNormalError+1e-6){
          reports.push(Object.freeze({id:c.id,beforeWorldUnits:before,afterWorldUnits:before,proximalCorrectionDegrees:0,hingeCorrectionDegrees:0,endCorrectionDegrees:0,corrected:false}));continue;
        }
        const seed=[proximal.quaternion.clone(),j.quaternion.clone(),terminal.quaternion.clone()];
        const seedJoint=position(j),rootPoint=position(proximal);
        // Preserve the declared end orientation except the shortest necessary
        // normal alignment; no inferred axial twist or arbitrary bend plane.
        const wantedNormal=surfaceBinding.normal.clone().negate();
        const endWorld=new Q().setFromUnitVectors(currentNormal,wantedNormal).multiply(worldQuaternion(THREE,terminal)).normalize();
        setBoneWorldQuaternion(THREE,terminal,endWorld);updateWorld();
        const offset=surfacePoint(c.id).sub(position(terminal));
        const desiredEnd=anchor.clone().sub(offset),desiredReach=desiredEnd.distanceTo(rootPoint);
        const seedMeasure=core.measureHingeRotation(ref,seed[1].toArray());
        if(seedMeasure.status!=="MEASURED")return reject("COUPLED_LIMB_HINGE_SEED_INVALID",c.id);
        const rest=new Q().fromArray(ref.restLocalQuaternion),axis=toVector3(THREE,ref.positiveAxisBoneLocal);
        j.quaternion.copy(rest);updateWorld();
        const first=position(j).sub(rootPoint),second=position(terminal).sub(position(j));
        const l1=first.length(),l2=second.length(),axisWorld=axis.clone().applyQuaternion(worldQuaternion(THREE,j)).normalize();
        if(![l1,l2,desiredReach].every(v=>Number.isFinite(v)&&v>1e-8))return reject("COUPLED_LIMB_REACH_INVALID",c.id);
        // Squared reach = l1²+l2²+2 dot(first,R_axis(theta)second).
        // Solve the signed hinge angle analytically in its calibrated plane.
        const parallel=axisWorld.clone().multiplyScalar(second.dot(axisWorld)),perp=second.clone().sub(parallel);
        const A=first.dot(perp),B=first.dot(axisWorld.clone().cross(perp)),C=first.dot(parallel),amplitude=Math.hypot(A,B);
        const wanted=(desiredReach*desiredReach-l1*l1-l2*l2)/2-C;
        if(amplitude<1e-12||Math.abs(wanted)>amplitude+1e-10)return reject("COUPLED_LIMB_REACH_UNREACHABLE",c.id,{desiredReach,l1,l2});
        const center=Math.atan2(B,A),spread=Math.acos(Math.max(-1,Math.min(1,wanted/amplitude)));
        const strict={...policyCopies[hinge.id],mode:"reject"};
        // Use the same calibrated geometry and angular tolerance as the
        // candidate solver. This is a preflight, not a replacement for IK.
        const reach=core.computeCalibratedHingeReach({
          coordinateSpace:"rest_relative_hinge_degrees",source:strict.source,
          upperLength:l1,lowerLength:l2,A,B,C,
          minDegrees:strict.minDegrees-1e-6,maxDegrees:strict.maxDegrees+1e-6
        });
        if(reach.status!=="READY")return reject("COUPLED_LIMB_CALIBRATED_REACH_INVALID",c.id,reach.code);
        const reachTolerance=1e-8*Math.max(1,l1+l2);
        if(desiredReach<reach.minDistance-reachTolerance||desiredReach>reach.maxDistance+reachTolerance)
          return reject("COUPLED_LIMB_HINGE_BUDGET_OR_LIMIT",c.id,{desiredReach,minDistance:reach.minDistance,maxDistance:reach.maxDistance,reason:"CALIBRATED_REACH_OUTSIDE_LIMITS"});
        const candidates=[];
        for(const sign of [-1,1])for(let k=-1;k<=1;k++){
          const angle=deg(center+sign*spread+2*Math.PI*k);
          if(angle<strict.minDegrees-1e-6||angle>strict.maxDegrees+1e-6)continue;
          const q=rest.clone().multiply(new Q().setFromAxisAngle(axis,rad(angle))).normalize();
          const correction=deg(seed[1].angleTo(q));
          if(correction>limbPolicy.hinge+1e-6||core.enforceHingeRotation(ref,q.toArray(),strict).status!=="PASS")continue;
          candidates.push({q,angle,correction});
        }
        candidates.sort((a,b)=>a.correction-b.correction||a.angle-b.angle);
        if(!candidates.length)return reject("COUPLED_LIMB_HINGE_BUDGET_OR_LIMIT",c.id);
        const chosen=candidates[0];j.quaternion.copy(chosen.q);updateWorld();
        const direction=desiredEnd.clone().sub(rootPoint).normalize();
        const hint=seedJoint.clone().sub(rootPoint);hint.addScaledVector(direction,-hint.dot(direction));
        if(hint.length()<1e-8)return reject("COUPLED_LIMB_BEND_EVIDENCE_REQUIRED",c.id);
        const solved=core.solveTwoBoneChain(toPoint(rootPoint),toPoint(seedJoint),toPoint(desiredEnd),l1,l2,{bendHint:toPoint(seedJoint)});
        if(solved.status!=="SOLVED")return reject("COUPLED_LIMB_CHAIN_UNREACHABLE",c.id,solved.status);
        const targetJoint=toVector3(THREE,solved.point);
        const nowFirst=position(j).sub(rootPoint),nowSecond=position(terminal).sub(position(j));
        const wantedFirst=targetJoint.clone().sub(rootPoint),wantedSecond=desiredEnd.clone().sub(targetJoint);
        const from=basisQ(nowFirst,nowSecond),to=basisQ(wantedFirst,wantedSecond);
        if(!from||!to)return reject("COUPLED_LIMB_BEND_PLANE_DEGENERATE",c.id);
        const proximalWorld=to.multiply(from.invert()).multiply(worldQuaternion(THREE,proximal)).normalize();
        setBoneWorldQuaternion(THREE,proximal,proximalWorld);updateWorld();
        setBoneWorldQuaternion(THREE,terminal,endWorld);updateWorld();
        let corrections=[localAngle(proximal,seed[0]),localAngle(j,seed[1]),localAngle(terminal,seed[2])],selectedAxialDegrees=null;
        if(corrections.some((v,i)=>!Number.isFinite(v)||v>[limbPolicy.proximal,limbPolicy.hinge,limbPolicy.end][i]+1e-6)){
          // Diagnostic only: rotate the solved chain around its endpoint axis.
          // Keep terminal world orientation fixed during bounded candidate evaluation.
          const savedProximal=proximal.quaternion.clone(),savedTerminal=terminal.quaternion.clone(),rows=[];
          try{
            for(const twist of [0,-5,5,-10,10,-15,15,-20,20,-30,30,-45,45,-60,60,-90,90,180,...Array.from({length:179},(_,i)=>i*2-178).filter(v=>v!==0&&![ -10,10,-20,20,-30,30,-60,60,-90,90].includes(v))]){
              proximal.quaternion.copy(savedProximal);terminal.quaternion.copy(savedTerminal);updateWorld();
              const rotated=new Q().setFromAxisAngle(direction,rad(twist)).multiply(proximalWorld).normalize();
              setBoneWorldQuaternion(THREE,proximal,rotated);updateWorld();
              setBoneWorldQuaternion(THREE,terminal,endWorld);updateWorld();
              const values=[localAngle(proximal,seed[0]),localAngle(j,seed[1]),localAngle(terminal,seed[2])];
              const residual=surfacePoint(c.id).distanceTo(anchor);
              const normalResidual=deg(contact.normal.clone().applyQuaternion(worldQuaternion(THREE,contact.node)).normalize().angleTo(wantedNormal));
              const withinBudget=values.every((v,i)=>Number.isFinite(v)&&v<=[limbPolicy.proximal,limbPolicy.hinge,limbPolicy.end][i]+1e-6);
              rows.push(Object.freeze({twistDegrees:twist,correctionsDegrees:Object.freeze(values),residualWorldUnits:residual,normalResidualDegrees:normalResidual,withinBudget,endpointQualified:residual<=c.maxDrift&&normalResidual<=surfaceBinding.maxNormalError+1e-6}));
            }
          }finally{proximal.quaternion.copy(savedProximal);terminal.quaternion.copy(savedTerminal);updateWorld();}
          const ranked=rows.filter(row=>row.withinBudget&&row.endpointQualified).sort((a,b)=>Math.max(...a.correctionsDegrees)-Math.max(...b.correctionsDegrees)||a.correctionsDegrees.reduce((x,y)=>x+y,0)-b.correctionsDegrees.reduce((x,y)=>x+y,0)||Math.abs(a.twistDegrees)-Math.abs(b.twistDegrees)||a.twistDegrees-b.twistDegrees);
          if(ranked.length){
            const best=ranked[0];
            setBoneWorldQuaternion(THREE,proximal,new Q().setFromAxisAngle(direction,rad(best.twistDegrees)).multiply(proximalWorld).normalize());updateWorld();
            setBoneWorldQuaternion(THREE,terminal,endWorld);updateWorld();
            corrections=[localAngle(proximal,seed[0]),localAngle(j,seed[1]),localAngle(terminal,seed[2])];
            if(corrections.some((v,i)=>!Number.isFinite(v)||v>[limbPolicy.proximal,limbPolicy.hinge,limbPolicy.end][i]+1e-6))return reject("COUPLED_LIMB_AXIAL_REVALIDATION_FAILED",c.id);
            selectedAxialDegrees=best.twistDegrees;
          }else{
            // Diagnostic only: test terminal yaw about the support normal.
            // A nonzero support offset may move; measure rather than assume contact.
            const terminalRows=[];
            const shortlist=rows.filter(r=>r.endpointQualified).sort((a,b)=>Math.max(...a.correctionsDegrees)-Math.max(...b.correctionsDegrees)).slice(0,3);
            try{
              for(const axial of shortlist)for(const yaw of [-90,-60,-45,-30,-15,-5,5,15,30,45,60,90,180]){
                proximal.quaternion.copy(savedProximal);terminal.quaternion.copy(savedTerminal);updateWorld();
                setBoneWorldQuaternion(THREE,proximal,new Q().setFromAxisAngle(direction,rad(axial.twistDegrees)).multiply(proximalWorld).normalize());updateWorld();
                setBoneWorldQuaternion(THREE,terminal,new Q().setFromAxisAngle(wantedNormal,rad(yaw)).multiply(endWorld).normalize());updateWorld();
                const values=[localAngle(proximal,seed[0]),localAngle(j,seed[1]),localAngle(terminal,seed[2])];
                const residual=surfacePoint(c.id).distanceTo(anchor);
                const normalResidual=deg(contact.normal.clone().applyQuaternion(worldQuaternion(THREE,contact.node)).normalize().angleTo(wantedNormal));
                terminalRows.push({axialDegrees:axial.twistDegrees,yawDegrees:yaw,correctionsDegrees:values,residualWorldUnits:residual,normalResidualDegrees:normalResidual,withinBudget:values.every((v,i)=>Number.isFinite(v)&&v<=[limbPolicy.proximal,limbPolicy.hinge,limbPolicy.end][i]+1e-6),endpointQualified:residual<=c.maxDrift&&normalResidual<=surfaceBinding.maxNormalError+1e-6});
              }
            }finally{proximal.quaternion.copy(savedProximal);terminal.quaternion.copy(savedTerminal);updateWorld();}
            return reject("COUPLED_LIMB_CORRECTION_BUDGET_EXCEEDED",c.id,Object.freeze({
            terminalOrientationDiagnostic:{candidates:terminalRows,diagnosticOnly:true,animationEligible:false},
            axialAlignmentDiagnostic:Object.freeze({candidates:Object.freeze(rows),diagnosticOnly:true,animationEligible:false}),
            correctionsDegrees:Object.freeze({proximal:corrections[0],hinge:corrections[1],terminal:corrections[2]}),
            budgetsDegrees:Object.freeze({proximal:limbPolicy.proximal,hinge:limbPolicy.hinge,terminal:limbPolicy.end}),
            exceeded:Object.freeze(["proximal","hinge","terminal"].filter((_,i)=>!Number.isFinite(corrections[i])||corrections[i]>[limbPolicy.proximal,limbPolicy.hinge,limbPolicy.end][i]+1e-6))
          }));}
        }
        const after=surfacePoint(c.id).distanceTo(anchor);
        if(!Number.isFinite(after)||after>c.maxDrift)return reject("COUPLED_LIMB_CONTACT_RESIDUAL",c.id,{after,maxDrift:c.maxDrift});
        reports.push(Object.freeze({id:c.id,beforeWorldUnits:before,afterWorldUnits:after,proximalCorrectionDegrees:corrections[0],
          hingeCorrectionDegrees:corrections[1],endCorrectionDegrees:corrections[2],signedHingeDegrees:chosen.angle,selectedAxialDegrees,corrected:true}));
      }
      return Object.freeze({status:"ready",source:limbPolicy.source,reports:Object.freeze(reports),fixedContactCount:fixed.length,
        limbCorrectionApplied:reports.some(r=>r.corrected),fullBodyPoseVerified:false,animationEligible:false});
    }

    // E.6C: bounded candidate search over the shared root correction.
    // Each candidate starts from the same requested pose, so retries cannot
    // accumulate rotation corrections or silently relax observation budgets.
    let convergencePolicy=null;
    if(convergence!==undefined){
      if(!limbPolicy||!convergence||typeof convergence.source!=="string"||!convergence.source.trim()||
        !Number.isSafeInteger(convergence.maxAttempts)||convergence.maxAttempts<1||convergence.maxAttempts>9)
        return fail("COUPLED_CONVERGENCE_POLICY_INVALID");
      convergencePolicy={source:convergence.source,maxAttempts:convergence.maxAttempts};
    }
    function prepareObservations(request){
      if(!request||!Array.isArray(request.targets)||!request.targets.length||
        request.targets.length>canonicalNodes.size||typeof request.source!=="string"||!request.source.trim())
        return fail("COUPLED_OBSERVATIONS_REQUIRED");
      const seen=new Set(),targets=[];
      for(const t of request.targets){
        if(!t||!canonicalNodes.has(t.canonicalId)||seen.has(t.canonicalId)||
          !strictPoint(t.targetWorld)||!Number.isFinite(t.maxResidualWorldUnits)||t.maxResidualWorldUnits<0||
          typeof t.evidenceId!=="string"||!t.evidenceId.trim()||t.evidenceId.length>160)
          return fail("COUPLED_OBSERVATION_INVALID",t?.canonicalId);
        seen.add(t.canonicalId);
        targets.push({canonicalId:t.canonicalId,node:canonicalNodes.get(t.canonicalId),target:toVector3(THREE,t.targetWorld),
          maxResidual:t.maxResidualWorldUnits,evidenceId:t.evidenceId});
      }
      return {status:"ready",source:request.source,targets};
    }
    function validateObservations(prepared){
      const measurements=prepared.targets.map(t=>{
        const actual=worldPosition(THREE,t.node),residual=actual.distanceTo(t.target);
        return Object.freeze({canonicalId:t.canonicalId,evidenceId:t.evidenceId,targetWorld:Object.freeze(toPoint(t.target)),
          actualWorld:Object.freeze(toPoint(actual)),residualWorldUnits:residual,maxResidualWorldUnits:t.maxResidual,
          accepted:Number.isFinite(residual)&&residual<=t.maxResidual});
      });
      return Object.freeze({status:measurements.every(m=>m.accepted)?"PASS":"FAILED",source:prepared.source,
        measurements:Object.freeze(measurements),targetCount:measurements.length});
    }
    function searchCoupledPose(preparedRoot,contacts,preparedLifecycle,preparedTorso,observations,affected,preparedSeed){
      const seed=affected.map(n=>n.quaternion.clone()),seedRoot=root.position.clone(),attempts=[];
      const fractions=[1,0,.5,.25,.75,.125,.375,.625,.875];
      const reset=()=>{affected.forEach((n,i)=>n.quaternion.copy(seed[i]));root.position.copy(seedRoot);updateWorld();};
      const snapshotAttempts=()=>Object.freeze(attempts.slice());
      for(let i=0;i<convergencePolicy.maxAttempts;i++){
        reset();
        const fraction=fractions[i],rootResult=solveCoupledRoot(preparedRoot,contacts,preparedLifecycle,fraction);
        let limbResult=null,torsoResult=null,lifecycleResult=null,coordinatedResult=null,surfaceResult=null,observationResult=null;
        let failure=rootResult.status==="ready"?null:rootResult.code;
        if(!failure){
          limbResult=solveCoupledLimbs(contacts,preparedLifecycle);
          if(limbResult.status!=="ready")failure=limbResult.code;
        }
        if(!failure&&bindings.some(b=>core.enforceHingeRotation(b.ref,b.node.quaternion.toArray(),{...policyCopies[b.id],mode:"reject"}).status!=="PASS"))
          failure="COUPLED_LIMB_FINAL_HINGE_INVALID";
        if(!failure&&preparedSeed){const checked=validateLimbSeedFinal(preparedSeed);if(checked.status!=="PASS")failure=checked.code;}
        if(!failure&&preparedTorso){torsoResult=validateTorso(preparedTorso);if(torsoResult.status!=="PASS")failure=torsoResult.code;}
        let proposedContacts=contacts;
        if(!failure&&preparedLifecycle){
          lifecycleResult=resolveLifecycle(preparedLifecycle);
          if(lifecycleResult.status!=="ready")failure=lifecycleResult.code;else proposedContacts=lifecycleResult.contacts;
        }
        if(!failure){
          coordinatedResult=validateCoordinated(proposedContacts);
          if(coordinatedResult.status!=="PASS")failure="COORDINATED_POST_APPLY_FAILED";
        }
        if(!failure){surfaceResult=validateSurface(proposedContacts);if(surfaceResult.status!=="PASS")failure="SUPPORT_SURFACE_VALIDATION_FAILED";}
        if(!failure){observationResult=validateObservations(observations);if(observationResult.status!=="PASS")failure="COUPLED_OBSERVATION_RESIDUAL_EXCEEDED";}
        attempts.push(Object.freeze({attempt:i+1,correctionFraction:fraction,failure,
          rootCorrectionWorldUnits:rootResult.correctionWorldUnits??null,
          limbFailure:limbResult?.status==="failed"?Object.freeze({code:limbResult.code,detail:limbResult.detail}):null,
          maxContactResidualWorldUnits:coordinatedResult?.maxContactResidualWorldUnits??null,
          observationMeasurements:observationResult?.measurements??null}));
        if(!failure)return {status:"ready",rootResult,limbResult,report:Object.freeze({status:"PASS",source:convergencePolicy.source,
          observationValidation:observationResult,attempts:snapshotAttempts(),attemptCount:attempts.length,
          searchMode:"bounded_root_fraction_candidates",fullBodyPoseVerified:false,animationEligible:false})};
      }
      reset();
      return Object.freeze({...fail("COUPLED_CONVERGENCE_EXHAUSTED"),report:Object.freeze({status:"FAILED",source:convergencePolicy.source,
        attempts:snapshotAttempts(),attemptCount:attempts.length,searchMode:"bounded_root_fraction_candidates",fullBodyPoseVerified:false,animationEligible:false})});
    }

    // E.7A: qualify the local skeletal interpolation between committed
    // poses. Sampled joint/segment checks do not establish swept collision
    // or continuous contact; those are separate subsequent gates.
    let sequencePolicy=null,lastSequenceFrame=null,sequenceCount=0;
    if(sequence!==undefined){
      if(segmentTolerance===null||!sequence||typeof sequence.source!=="string"||!sequence.source.trim()||
        !Number.isSafeInteger(sequence.maxGapMs)||sequence.maxGapMs<1||sequence.maxGapMs>500||
        !Number.isSafeInteger(sequence.maxSampleGapMs)||sequence.maxSampleGapMs<4||sequence.maxSampleGapMs>50||
        !Number.isFinite(sequence.maxStepDegrees)||sequence.maxStepDegrees<=0||sequence.maxStepDegrees>=180||
        !Number.isFinite(sequence.maxAngularSpeedDegreesPerSecond)||sequence.maxAngularSpeedDegreesPerSecond<=0||
        !Number.isFinite(sequence.maxRootLocalSpeedUnitsPerSecond)||sequence.maxRootLocalSpeedUnitsPerSecond<0)
        return fail("POSE_SEQUENCE_POLICY_INVALID");
      sequencePolicy={source:sequence.source,maxGapMs:sequence.maxGapMs,maxSampleGapMs:sequence.maxSampleGapMs,
        maxStepDegrees:sequence.maxStepDegrees,maxAngularSpeed:sequence.maxAngularSpeedDegreesPerSecond,
        maxRootSpeed:sequence.maxRootLocalSpeedUnitsPerSecond};
    }
    // E.7B: explicit interval convention. A release takes effect at the
    // start of the open interval and a plant at its end. A hold spans the
    // entire interval using the already committed anchor. No transition
    // time is inferred from images or interpolated contact states.
    let environmentPolicy=null;
    const externalNodes=new Map(),nativeSet=new Set(originalBones);
    if(sequenceEnvironment!==undefined){
      if(!sequencePolicy||!surfaceBinding||!lifecycle||!sequenceEnvironment||
        typeof sequenceEnvironment.source!=="string"||!sequenceEnvironment.source.trim()||
        sequenceEnvironment.transitionConvention!=="release_at_interval_start_plant_at_interval_end")
        return fail("POSE_SEQUENCE_ENVIRONMENT_POLICY_INVALID");
      environmentPolicy={source:sequenceEnvironment.source,transitionConvention:sequenceEnvironment.transitionConvention};
      for(const bone of originalBones)for(let n=bone.parent;n;n=n.parent)if(!nativeSet.has(n))externalNodes.set(n,n.parent);
    }
    // E.7C: explicitly sized canonical skeletal capsules. Shared-joint
    // neighbors are excluded; every other declared pair is checked.
    // These are engineering proxies, not skin/mesh or swept collision.
    let collisionPolicy=null;
    if(sequenceCollision!==undefined){
      if(!sequencePolicy||!sequenceCollision||typeof sequenceCollision.source!=="string"||!sequenceCollision.source.trim()||
        !Array.isArray(sequenceCollision.proxies)||sequenceCollision.proxies.length<2||sequenceCollision.proxies.length>segments.length||
        !Number.isFinite(sequenceCollision.maxOverlapWorldUnits)||sequenceCollision.maxOverlapWorldUnits<0)
        return fail("POSE_SEQUENCE_COLLISION_POLICY_INVALID");
      const proxies=[],seen=new Set();
      for(const p of sequenceCollision.proxies){
        const s=segments.find(s=>s.id===p?.segmentId);
        if(!s||seen.has(s.id)||s.length<=1e-9||!Number.isFinite(p.radiusWorldUnits)||
          p.radiusWorldUnits<=0||p.radiusWorldUnits>s.length)
          return fail("POSE_SEQUENCE_COLLISION_PROXY_INVALID",p?.segmentId??null);
        seen.add(s.id);proxies.push({segment:s,radius:p.radiusWorldUnits});
      }
      const pairs=[];let excluded=0;
      for(let i=0;i<proxies.length;i++)for(let j=i+1;j<proxies.length;j++){
        const a=proxies[i].segment,b=proxies[j].segment;
        if(a.parent===b.parent||a.parent===b.node||a.node===b.parent||a.node===b.node){excluded++;continue;}
        pairs.push([proxies[i],proxies[j]]);
      }
      if(!pairs.length)return fail("POSE_SEQUENCE_COLLISION_NO_NONADJACENT_PAIRS");
      collisionPolicy={source:sequenceCollision.source,maxOverlap:sequenceCollision.maxOverlapWorldUnits,proxies,pairs,excluded};
      for(const bone of originalBones)for(let n=bone.parent;n;n=n.parent)if(!nativeSet.has(n))externalNodes.set(n,n.parent);
    }
    function segmentDistance(a,b,c,d){
      const u=b.clone().sub(a),v=d.clone().sub(c),w=c.clone().sub(a);
      const uu=u.lengthSq(),vv=v.lengthSq();
      if(!Number.isFinite(uu)||!Number.isFinite(vv)||uu<=1e-18||vv<=1e-18)return NaN;
      const clamp=t=>Math.max(0,Math.min(1,t));
      const pointDistance=(p,start,dir,len)=>p.distanceTo(start.clone().addScaledVector(dir,clamp(p.clone().sub(start).dot(dir)/len)));
      let best=Math.min(pointDistance(a,c,v,vv),pointDistance(b,c,v,vv),pointDistance(c,a,u,uu),pointDistance(d,a,u,uu));
      // The only possible interior minimum is the closest pair on the
      // infinite lines; otherwise a boundary endpoint is the minimum.
      const cross=u.clone().cross(v),den=cross.lengthSq();
      if(den>0){
        const s=w.clone().cross(v).dot(cross)/den,t=w.clone().cross(u).dot(cross)/den;
        if(s>=0&&s<=1&&t>=0&&t<=1)best=Math.min(best,a.clone().addScaledVector(u,s).distanceTo(c.clone().addScaledVector(v,t)));
      }
      return best;
    }
    function validateCollision(){
      updateWorld();
      const positions=new Map();
      for(const p of collisionPolicy.proxies)for(const n of [p.segment.parent,p.segment.node])
        if(!positions.has(n))positions.set(n,worldPosition(THREE,n));
      let minClearance=Infinity,maxOverlap=0;
      for(const [a,b] of collisionPolicy.pairs){
        const x=a.segment,y=b.segment,d=segmentDistance(positions.get(x.parent),positions.get(x.node),positions.get(y.parent),positions.get(y.node));
        const clearance=d-a.radius-b.radius,overlap=Math.max(0,-clearance);
        const detail={segmentIds:[x.id,y.id],axisDistanceWorldUnits:d,signedClearanceWorldUnits:clearance,overlapWorldUnits:overlap};
        if(!Number.isFinite(clearance))return fail("POSE_SEQUENCE_COLLISION_MEASUREMENT_INVALID",detail);
        if(overlap>collisionPolicy.maxOverlap+1e-8)return fail("POSE_SEQUENCE_COLLISION_OVERLAP",detail);
        minClearance=Math.min(minClearance,clearance);maxOverlap=Math.max(maxOverlap,overlap);
      }
      return {status:"PASS",minSignedClearanceWorldUnits:minClearance,maxOverlapWorldUnits:maxOverlap};
    }
    function externalFrame(){
      updateWorld();
      const nodes=new Map();
      for(const bone of originalBones)for(let n=bone.parent;n;n=n.parent)if(!nativeSet.has(n))nodes.set(n,n.parent);
      if(nodes.size!==externalNodes.size||[...nodes].some(([n,parent])=>!externalNodes.has(n)||externalNodes.get(n)!==parent))return null;
      const matrices=[];
      for(const n of externalNodes.keys()){
        const values=n.matrix.elements.slice();
        if(!values.every(Number.isFinite))return null;
        matrices.push(values);
      }
      return matrices;
    }
    function prepareSequence(frame,preparedLifecycle){
      if(!frame||typeof frame!=="object"||!Number.isSafeInteger(frame.elapsedMs)||frame.elapsedMs<0||frame.elapsedMs>15000||
        (lastSequenceFrame?frame.elapsedMs<=lastSequenceFrame.elapsedMs:frame.elapsedMs!==0)||sequenceCount>=251)
        return fail("POSE_SEQUENCE_TIMESTAMP_INVALID");
      if(lastSequenceFrame&&frame.elapsedMs-lastSequenceFrame.elapsedMs>sequencePolicy.maxGapMs)
        return fail("POSE_SEQUENCE_TRACKING_GAP");
      if(preparedLifecycle&&preparedLifecycle.elapsedMs!==frame.elapsedMs)return fail("POSE_SEQUENCE_CONTACT_TIMESTAMP_MISMATCH");
      if(typeof frame.evidenceId!=="string"||!frame.evidenceId.trim()||frame.evidenceId.length>160)
        return fail("POSE_SEQUENCE_EVIDENCE_REQUIRED");
      const external=(environmentPolicy||collisionPolicy)?externalFrame():null;
      if((environmentPolicy||collisionPolicy)&&(!external||(lastSequenceFrame&&external.some((m,i)=>m.some((v,k)=>v!==lastSequenceFrame.external[i][k])))))
        return fail("POSE_SEQUENCE_EXTERNAL_TRANSFORM_CHANGED");
      return {status:"ready",elapsedMs:frame.elapsedMs,evidenceId:frame.evidenceId,external};

    }
    function qualifySequenceFrame(prepared,preparedLifecycle){
      const rotations=originalBones.map(n=>n.quaternion.clone()),position=root.position.clone();
      const reject=(code,detail)=>fail(code,detail);
      const frame={elapsedMs:prepared.elapsedMs,evidenceId:prepared.evidenceId,rotations,position,external:prepared.external};
      if(rotations.some(q=>!q.toArray().every(Number.isFinite)||Math.abs(q.lengthSq()-1)>1e-5)||
        !position.toArray().every(Number.isFinite))return reject("POSE_SEQUENCE_TRANSFORM_INVALID");
      // Imported GLTF quaternions may be slightly non-unit within the
      // accepted input tolerance. Normalize only private snapshots; never
      // rewrite the exact live endpoint or relax transform validation.
      rotations.forEach(q=>q.normalize());
      const prior=lastSequenceFrame,gap=prior?frame.elapsedMs-prior.elapsedMs:0;
      let maxStep=0,maxSpeed=0,rootSpeed=0,sampleCount=0;
      const held=environmentPolicy?fixedSupports([],preparedLifecycle):[];
      let maxHeldResidual=0,minClearance=null,maxHeldSeparation=null,maxHeldNormalError=null,environmentSamples=0;
      let collisionSamples=0,collisionMin=null,collisionMax=0;
      const recordCollision=result=>{
        collisionMin=collisionMin===null?result.minSignedClearanceWorldUnits:Math.min(collisionMin,result.minSignedClearanceWorldUnits);
        collisionMax=Math.max(collisionMax,result.maxOverlapWorldUnits);
      };
      if(collisionPolicy){
        const checked=validateCollision();
        if(checked.status!=="PASS")return reject("POSE_SEQUENCE_ENDPOINT_COLLISION_INVALID",{elapsedMs:frame.elapsedMs,code:checked.code,firstFailure:checked.detail});
        recordCollision(checked);
      }
      if(prior){
        for(let i=0;i<rotations.length;i++){
          const q=rotations[i],prev=prior.rotations[i];
          if(prev.dot(q)<0)q.set(-q.x,-q.y,-q.z,-q.w);
          // Relative-quaternion atan2 is well-conditioned near zero and
          // invariant under antipodal representations. acos(dot) on a
          // nearly unit input can invent a nonzero step at rest.
          const delta=prev.clone().invert().multiply(q).normalize();
          const step=THREE.MathUtils.radToDeg(2*Math.atan2(Math.hypot(delta.x,delta.y,delta.z),Math.abs(delta.w))),speed=step*1000/gap;
          if(!Number.isFinite(step)||!Number.isFinite(speed)||step>sequencePolicy.maxStepDegrees+1e-6||speed>sequencePolicy.maxAngularSpeed+1e-6)
            return reject("POSE_SEQUENCE_ROTATION_DISCONTINUITY",{nativeName:originalBones[i].name,stepDegrees:step,speedDegreesPerSecond:speed,gapMs:gap});
          maxStep=Math.max(maxStep,step);maxSpeed=Math.max(maxSpeed,speed);
        }
        rootSpeed=position.distanceTo(prior.position)*1000/gap;
        if(!Number.isFinite(rootSpeed)||rootSpeed>sequencePolicy.maxRootSpeed+1e-8)
          return reject("POSE_SEQUENCE_ROOT_DISCONTINUITY",{rootLocalSpeedUnitsPerSecond:rootSpeed,gapMs:gap});
        // Environmental qualification always requires an interior sample,
        // including intervals shorter than the configured maximum sample gap.
        const divisions=Math.max((environmentPolicy||collisionPolicy||seedPolicy)?2:1,Math.ceil(gap/sequencePolicy.maxSampleGapMs));
        // Retain the exact endpoint quaternion signs in the live rig.
        const endpoint=originalBones.map(n=>n.quaternion.clone());
        try{
          for(let k=1;k<divisions;k++){
            const alpha=k/divisions;
            originalBones.forEach((n,i)=>n.quaternion.copy(prior.rotations[i]).slerp(rotations[i],alpha));
            root.position.copy(prior.position).lerp(position,alpha);
            updateWorld();sampleCount++;
            for(const b of bindings){
              const result=core.enforceHingeRotation(b.ref,b.node.quaternion.toArray(),{...policyCopies[b.id],mode:"reject"});
              if(result.status!=="PASS")return reject("POSE_SEQUENCE_INTERPOLATED_HINGE_INVALID",{id:b.id,elapsedMs:prior.elapsedMs+gap*alpha,code:result.code});
            }
            const elapsedMs=prior.elapsedMs+gap*alpha;
            if(seedPolicy)for(const [id,r] of seedPolicy.records){
              const q=r.node.quaternion,degrees=seedAngle(q,r.rest);
              if(!q.toArray().every(Number.isFinite)||Math.abs(q.lengthSq()-1)>1e-5||
                !Number.isFinite(degrees)||degrees>r.limit+1e-6)
                return reject("POSE_SEQUENCE_INTERPOLATED_LIMB_SEED_LIMIT",{canonicalId:id,elapsedMs,degrees,maxDegrees:r.limit});
            }
            const checked=validateCoordinated(held);
            if(checked.status!=="PASS"){
              const contactFailure=checked.failures.find(f=>held.some(c=>c.id===f.id));
              return reject(contactFailure?"POSE_SEQUENCE_INTERPOLATED_CONTACT_INVALID":"POSE_SEQUENCE_INTERPOLATED_GEOMETRY_INVALID",
                {elapsedMs,firstFailure:contactFailure||checked.firstFailure});
            }
            if(collisionPolicy){
              const collision=validateCollision();
              if(collision.status!=="PASS")return reject("POSE_SEQUENCE_INTERPOLATED_COLLISION_INVALID",{elapsedMs,code:collision.code,firstFailure:collision.detail});
              collisionSamples++;recordCollision(collision);
            }
            if(environmentPolicy){
              const environment=validateSurface(held);
              if(environment.status!=="PASS")return reject("POSE_SEQUENCE_INTERPOLATED_SURFACE_INVALID",{elapsedMs,firstFailure:environment.firstFailure});
              environmentSamples++;
              maxHeldResidual=Math.max(maxHeldResidual,checked.maxContactResidualWorldUnits??0);
              for(const m of environment.measurements){
                minClearance=minClearance===null?m.signedClearanceWorldUnits:Math.min(minClearance,m.signedClearanceWorldUnits);
                if(m.active){
                  maxHeldSeparation=maxHeldSeparation===null?m.signedClearanceWorldUnits:Math.max(maxHeldSeparation,m.signedClearanceWorldUnits);
                  maxHeldNormalError=maxHeldNormalError===null?m.normalErrorDegrees:Math.max(maxHeldNormalError,m.normalErrorDegrees);
                }
              }
            }
          }
        }finally{
          originalBones.forEach((n,i)=>n.quaternion.copy(endpoint[i]));root.position.copy(position);updateWorld();
        }
      }
      return {status:"ready",frame,report:Object.freeze({status:"PASS",source:sequencePolicy.source,elapsedMs:frame.elapsedMs,
        evidenceId:frame.evidenceId,frameCount:sequenceCount+1,intervalMs:gap,nativeBoneCount:rotations.length,
        maxStepDegrees:maxStep,maxAngularSpeedDegreesPerSecond:maxSpeed,rootLocalSpeedUnitsPerSecond:rootSpeed,
        intermediateSampleCount:sampleCount,maxSampleGapMs:sequencePolicy.maxSampleGapMs,
        interpolationMethod:"local_quaternion_shortest_arc_slerp_and_root_local_linear",
        interpolationQualified:!!prior,
        environmentValidation:environmentPolicy?Object.freeze({status:prior?"PASS":"ENDPOINT_ONLY",source:environmentPolicy.source,
          transitionConvention:environmentPolicy.transitionConvention,heldContactIds:Object.freeze(held.map(c=>c.id)),
          intermediateSampleCount:environmentSamples,maxHeldResidualWorldUnits:held.length&&environmentSamples?maxHeldResidual:null,
          minSignedClearanceWorldUnits:minClearance,maxHeldSeparationWorldUnits:maxHeldSeparation,maxHeldNormalErrorDegrees:maxHeldNormalError,
          referenceCount:surfaceBinding.points.size,externalTransformStationary:true,
          sampledEnvironmentQualified:!!prior&&environmentSamples>0,continuousContactVerified:false}):null,
        collisionValidation:collisionPolicy?Object.freeze({status:prior?"PASS":"ENDPOINT_ONLY",source:collisionPolicy.source,
          proxyCount:collisionPolicy.proxies.length,pairCount:collisionPolicy.pairs.length,excludedAdjacentPairCount:collisionPolicy.excluded,
          intermediateSampleCount:collisionSamples,minSignedClearanceWorldUnits:collisionMin,maxOverlapWorldUnits:collisionMax,
          sampledCollisionQualified:!!prior&&collisionSamples>0,meshCollisionVerified:false,sweptCollisionVerified:false}):null,
        sampledSequenceQualified:!!prior&&environmentSamples>0&&collisionSamples>0,
        continuousContactVerified:false,sweptCollisionVerified:false,animationEligible:false})};
    }
    function getSequenceState(){
      return sequencePolicy?Object.freeze({frameCount:sequenceCount,lastElapsedMs:lastSequenceFrame?.elapsedMs??null,
        lastEvidenceId:lastSequenceFrame?.evidenceId??null}):null;
    }

    // Optional central-chain policy uses the same transaction as the hinges.
    // The request is a declared rest-relative rotation vector in body axes,
    // not observed vertebral angles or independent anatomical Euler channels.
    const spineIds=["Spine","Spine1","Spine2"],torsoIds=["Hips",...spineIds,"Neck"];
    let torsoBinding=null;
    const validQuat=q=>q.toArray().every(Number.isFinite)&&Math.abs(q.length()-1)<=1e-5;
    const exactFields=(o,keys)=>!!o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));
    const angular=(a,b)=>{
      const delta=a.clone().invert().multiply(b).normalize();
      return THREE.MathUtils.radToDeg(2*Math.atan2(Math.hypot(delta.x,delta.y,delta.z),Math.abs(delta.w)));
    };
    if(torso!==undefined){
      if(segmentTolerance===null||!torso||typeof torso.source!=="string"||!torso.source.trim()||
        !exactFields(torso.weights,spineIds)||!spineIds.every(id=>Number.isFinite(torso.weights[id])&&torso.weights[id]>=0)||
        Math.abs(spineIds.reduce((sum,id)=>sum+torso.weights[id],0)-1)>1e-8||
        !exactFields(torso.maxRotationDegrees,[...spineIds,"Neck"])||
        ![...spineIds,"Neck"].every(id=>Number.isFinite(torso.maxRotationDegrees[id])&&torso.maxRotationDegrees[id]>=0&&torso.maxRotationDegrees[id]<180))
        return fail("TORSO_COORDINATION_POLICY_INVALID");
      const body=compatibility.calibrateBodyFrame(THREE,avatar,{restPoseValid,canonicalMap,toeMap});
      if(body.status!=="ready")return fail("TORSO_COORDINATION_CALIBRATION_FAILED",body.code);
      const worldBasis=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
        toVector3(THREE,body.worldBasis.x),toVector3(THREE,body.worldBasis.y),toVector3(THREE,body.worldBasis.z))).normalize();
      const chain=new Map();
      for(const id of torsoIds){
        const node=canonicalNodes.get(id),worldQ=worldQuaternion(THREE,node);
        if(!rigidWorld(node)||!validQuat(worldQ)||!validQuat(node.quaternion))return fail("TORSO_COORDINATION_REFERENCE_INVALID",id);
        chain.set(id,{node,rest:node.quaternion.clone(),bodyToBone:worldQ.clone().invert().multiply(worldBasis).normalize(),
          restRelativeWorld:worldBasis.clone().invert().multiply(worldQ).normalize()});
      }
      // A foreign rig whose neck branches before the last spine bone is not
      // eligible for this distribution contract. Do not silently remap it.
      for(let i=1;i<torsoIds.length;i++){
        let n=chain.get(torsoIds[i]).node.parent;
        while(n&&n!==chain.get(torsoIds[i-1]).node)n=n.parent;
        if(!n)return fail("TORSO_COORDINATION_CHAIN_UNSUPPORTED",torsoIds[i]);
      }
      torsoBinding={body,chain,weights:Object.freeze({...torso.weights}),limits:Object.freeze({...torso.maxRotationDegrees}),source:torso.source};
    }
    function prepareTorso(request){
      const b=torsoBinding;
      if(!exactFields(request,["orientation","trunkRotationVectorDegrees","neckRotationVectorDegrees"])||
        !strictPoint(request.trunkRotationVectorDegrees)||!strictPoint(request.neckRotationVectorDegrees))
        return fail("TORSO_COORDINATION_REQUEST_INVALID");
      const trunk=toVector3(THREE,request.trunkRotationVectorDegrees),neck=toVector3(THREE,request.neckRotationVectorDegrees);
      if(trunk.length()>=180||neck.length()>=180)return fail("TORSO_COORDINATION_ROTATION_AMBIGUOUS");
      const root=b.chain.get("Hips").node;
      const parentQ=root.parent?worldQuaternion(THREE,root.parent):new THREE.Quaternion();
      if(root.parent&&!rigidWorld(root.parent))return fail("TORSO_COORDINATION_PARENT_INVALID");
      const orientation=solveTorsoOrientation(THREE,b.body,request.orientation,parentQ.toArray());
      if(orientation.status!=="ready")return fail(orientation.code,orientation.detail);
      const rotations=[{id:"Hips",node:root,q:new THREE.Quaternion().fromArray(orientation.localQuaternion)}],distributed={};
      const deltaFor=(v,weight,boneFrame=null)=>{
        const angle=v.length()*weight;
        if(angle===0)return new THREE.Quaternion();
        const axis=v.clone().normalize();
        if(boneFrame)axis.applyQuaternion(boneFrame);
        return new THREE.Quaternion().setFromAxisAngle(axis,THREE.MathUtils.degToRad(angle));
      };
      for(const id of [...spineIds,"Neck"]){
        const vector=id==="Neck"?neck:trunk,weight=id==="Neck"?1:b.weights[id],amount=vector.length()*weight;
        if(amount>b.limits[id]+1e-8)return fail("TORSO_COORDINATION_LIMIT_EXCEEDED",{id,requestedDegrees:amount,maxDegrees:b.limits[id]});
        const ref=b.chain.get(id),q=ref.rest.clone().multiply(deltaFor(vector,weight,ref.bodyToBone)).normalize();
        rotations.push({id,node:ref.node,q});distributed[id]=amount;
      }
      const desiredBody=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
        toVector3(THREE,orientation.worldBasis.x),toVector3(THREE,orientation.worldBasis.y),toVector3(THREE,orientation.worldBasis.z))).normalize();
      const expected=new Map();
      let sum=0;
      for(const id of torsoIds){
        if(spineIds.includes(id))sum+=b.weights[id];
        const desired=desiredBody.clone().multiply(deltaFor(trunk,sum));
        if(id==="Neck")desired.multiply(deltaFor(neck,1));
        expected.set(id,desired.multiply(b.chain.get(id).restRelativeWorld).normalize());
      }
      return {status:"ready",rotations,expected,orientation,distributed:Object.freeze(distributed),source:b.source};
    }
    function validateTorso(prepared){
      let maxResidualDegrees=0;
      for(const item of prepared.rotations){
        const actual=worldQuaternion(THREE,item.node);
        if(!validQuat(actual)||!rigidWorld(item.node))return fail("TORSO_COORDINATION_TRANSFORM_INVALID",item.id);
        const residual=angular(actual,prepared.expected.get(item.id));
        if(!Number.isFinite(residual)||residual>.01)return fail("TORSO_COORDINATION_RESIDUAL_EXCEEDED",{id:item.id,residualDegrees:residual});
        maxResidualDegrees=Math.max(maxResidualDegrees,residual);
      }
      return Object.freeze({status:"PASS",distributedRotationDegrees:prepared.distributed,maxResidualDegrees,
        source:prepared.source,forwardProvenance:prepared.orientation.forwardProvenance,axialTwistObserved:false,
        fullBodyPoseVerified:false,animationEligible:false});
    }
    function parseContacts(contacts){
      if(!Array.isArray(contacts)||contacts.length>endpoints.size)return null;
      const seen=new Set(),out=[];
      for(const c of contacts){
        if(!c||!endpoints.has(c.id)||seen.has(c.id)||!strictPoint(c.anchor)||!Number.isFinite(c.maxDrift)||c.maxDrift<0)return null;
        seen.add(c.id);out.push({id:c.id,node:endpoints.get(c.id),anchor:{x:c.anchor.x,y:c.anchor.y,z:c.anchor.z},maxDrift:c.maxDrift});
      }
      return out;
    }
    function validateCoordinated(contacts){
      updateWorld();
      const failures=[];
      for(const [id,node] of canonicalNodes)if(!rigidWorld(node))failures.push({type:"COORDINATED_WORLD_TRANSFORM_INVALID",id});
      const segmentConstraints=[];
      for(const s of segments){
        const proximal=toPoint(worldPosition(THREE,s.parent)),distal=toPoint(worldPosition(THREE,s.node));
        if(!strictPoint(proximal)||!strictPoint(distal)){failures.push({type:"COORDINATED_SEGMENT_INVALID",id:s.id});continue;}
        if(s.length<=1e-9){
          if(core.distance(proximal,distal)>1e-9)failures.push({type:"COORDINATED_ZERO_SEGMENT_DRIFT",id:s.id});
        }else segmentConstraints.push({id:s.id,proximal,distal,targetLength:s.length,toleranceRatio:segmentTolerance});
      }
      const checkedContacts=contacts.map(c=>({id:c.id,current:toPoint(surfacePoint(c.id)),anchor:c.anchor,maxDrift:c.maxDrift}));
      for(const c of checkedContacts)if(!strictPoint(c.current))failures.push({type:"COORDINATED_CONTACT_INVALID",id:c.id});
      const result=core.validateKinematicPose({segmentConstraints,contacts:checkedContacts});
      failures.push(...result.failures);
      return Object.freeze({status:failures.length?"FAILED":"PASS",segmentCount:segments.length,contactCount:contacts.length,
        contactMeasurements:Object.freeze(checkedContacts.map(c=>Object.freeze({id:c.id,residualWorldUnits:core.distance(c.current,c.anchor),maxDriftWorldUnits:c.maxDrift}))),
        maxContactResidualWorldUnits:checkedContacts.length?Math.max(...checkedContacts.map(c=>core.distance(c.current,c.anchor))):null,
        failures:Object.freeze(failures.map(Object.freeze)),firstFailure:failures.length?Object.freeze({...failures[0]}):null});
    }
    let disposed=false;
    const sameGeometry=()=>{
      const now=inventory();
      return now.length===originalBones.length&&now.every((n,i)=>n===originalBones[i])&&geometry.every(g=>
        g.node.name===g.name&&g.node.parent===g.parent&&g.node.scale.equals(g.scale)&&
        (g.node===root||g.node.position.equals(g.position)));
    };
    function apply(request,contactConstraints,torsoRequest,rootRequest,observationRequest,sequenceRequest,limbSeedRequest){
      if(disposed)return fail("HINGE_SESSION_DISPOSED");
      if(!sameGeometry())return fail("HINGE_RIG_GEOMETRY_CHANGED");
      if(!exactKeys(request))return fail("HINGE_REQUEST_INCOMPLETE");
      let contacts=null,coordinatedResult=null,surfaceResult=null,preparedLifecycle=null,resolvedLifecycle=null;
      if(segmentTolerance!==null){
        if(lifecycle){
          preparedLifecycle=prepareLifecycle(contactConstraints);
          if(preparedLifecycle.status!=="ready")return preparedLifecycle;
          contacts=[];
        }else{
          contacts=parseContacts(contactConstraints);
          if(!contacts)return fail("COORDINATED_CONTACT_DECLARATION_INVALID");
        }
        const before=validateCoordinated([]);
        if(before.status!=="PASS")return Object.freeze({...fail("COORDINATED_PRE_APPLY_FAILED",before.firstFailure),coordinatedValidation:before,applied:false});
      }else if(contactConstraints!==undefined)return fail("COORDINATED_POLICY_REQUIRED");
      let preparedTorso=null,torsoResult=null;
      if(torsoBinding){
        preparedTorso=prepareTorso(torsoRequest);
        if(preparedTorso.status!=="ready")return preparedTorso;
      }else if(torsoRequest!==undefined)return fail("TORSO_COORDINATION_POLICY_REQUIRED");
      let preparedRoot=null,rootResult=null;
      if(rootPolicy){preparedRoot=prepareRoot(rootRequest);if(preparedRoot.status!=="ready")return preparedRoot;}
      else if(rootRequest!==undefined)return fail("COUPLED_ROOT_POLICY_REQUIRED");
      let observations=null,convergenceResult=null;
      if(convergencePolicy){observations=prepareObservations(observationRequest);if(observations.status!=="ready")return observations;}
      else if(observationRequest!==undefined)return fail("COUPLED_CONVERGENCE_POLICY_REQUIRED");
      let preparedSequence=null,sequenceResult=null;
      if(sequencePolicy){preparedSequence=prepareSequence(sequenceRequest,preparedLifecycle);if(preparedSequence.status!=="ready")return preparedSequence;}
      else if(sequenceRequest!==undefined)return fail("POSE_SEQUENCE_POLICY_REQUIRED");
      let preparedSeed=null,seedResult=null;
      if(seedPolicy){preparedSeed=prepareLimbSeed(limbSeedRequest);if(preparedSeed.status!=="ready")return preparedSeed;}
      else if(limbSeedRequest!==undefined)return fail("CANONICAL_LIMB_SEED_POLICY_REQUIRED");
      const results={},pending=[];
      // Preflight every joint before mutation. A failed request cannot leave
      // a partially corrected skeleton.
      for(const b of bindings){
        const out=core.enforceHingeRotation(b.ref,request[b.id],policyCopies[b.id]);
        results[b.id]=out;
        if(out.status!=="PASS"&&out.status!=="CORRECTED")
          return Object.freeze({...fail("HINGE_REQUEST_REJECTED",b.id),jointResults:Object.freeze(results),applied:false});
        pending.push({binding:b,out});
      }
      const affected=[...bindings.map(b=>b.node),...(preparedTorso?.rotations.map(b=>b.node)||[])];
      if(limbPolicy)for(const b of limbBindings.values())for(const n of [b.proximal,b.terminal])if(!affected.includes(n))affected.push(n);
      let limbResult=null;
      const saved=affected.map(node=>node.quaternion.clone()),savedRoot=root.position.clone();
      try{
        for(const item of preparedTorso?.rotations||[])item.node.quaternion.copy(item.q);
        for(const item of preparedSeed?.rotations||[])item.node.quaternion.copy(item.q);
        for(const {binding,out} of pending)binding.node.quaternion.fromArray(out.quaternion);
        avatar.updateMatrixWorld(true);
        for(const b of bindings){
          const strict={...policyCopies[b.id],mode:"reject"};
          const checked=core.enforceHingeRotation(b.ref,b.node.quaternion.toArray(),strict);
          if(checked.status!=="PASS")throw new Error(b.id);
        }
        if(preparedTorso){
          updateWorld();
          torsoResult=validateTorso(preparedTorso);
          if(torsoResult.status!=="PASS")throw new Error(torsoResult.code);
        }
        if(convergencePolicy){
          convergenceResult=searchCoupledPose(preparedRoot,contacts,preparedLifecycle,preparedTorso,observations,affected,preparedSeed);
          if(convergenceResult.status!=="ready")throw new Error(convergenceResult.code);
          rootResult=convergenceResult.rootResult;limbResult=convergenceResult.limbResult;
        }else if(preparedRoot){
          rootResult=solveCoupledRoot(preparedRoot,contacts,preparedLifecycle);
          if(rootResult.status!=="ready")throw new Error(rootResult.code);
        }
        if(limbPolicy&&!convergencePolicy){
          limbResult=solveCoupledLimbs(contacts,preparedLifecycle);
          if(limbResult.status!=="ready")throw new Error(limbResult.code);
          for(const b of bindings)if(core.enforceHingeRotation(b.ref,b.node.quaternion.toArray(),{...policyCopies[b.id],mode:"reject"}).status!=="PASS")
            throw new Error("COUPLED_LIMB_FINAL_HINGE_INVALID");
          if(preparedTorso){torsoResult=validateTorso(preparedTorso);if(torsoResult.status!=="PASS")throw new Error(torsoResult.code);}
        }
        if(preparedSeed){seedResult=validateLimbSeedFinal(preparedSeed);if(seedResult.status!=="PASS")throw new Error(seedResult.code);}
        if(preparedLifecycle){
          resolvedLifecycle=resolveLifecycle(preparedLifecycle);
          if(resolvedLifecycle.status!=="ready")throw new Error(resolvedLifecycle.code);
          contacts=resolvedLifecycle.contacts;
        }
        if(contacts!==null){
          coordinatedResult=validateCoordinated(contacts);
          if(rootResult?.status==="ready"){
            // Derive final diagnostics from exactly the measurements used by
            // the authoritative validator (including its strict tolerance).
            const measurements=new Map(coordinatedResult.contactMeasurements.map(c=>[c.id,c]));
            const residuals=Object.freeze(rootResult.residuals.map(c=>Object.freeze({...c,afterWorldUnits:measurements.get(c.id)?.residualWorldUnits??null})));
            rootResult=Object.freeze({...rootResult,residuals,limbCorrectionApplied:limbResult?.limbCorrectionApplied===true,allFixedAnchorsWithinTolerance:residuals.every(c=>
              Number.isFinite(c.afterWorldUnits)&&c.afterWorldUnits<=c.maxDriftWorldUnits)});
          }
          if(coordinatedResult.status!=="PASS")throw new Error("COORDINATED_POST_APPLY_FAILED");
          if(surfaceBinding){surfaceResult=validateSurface(contacts);if(surfaceResult.status!=="PASS")throw new Error("SUPPORT_SURFACE_VALIDATION_FAILED");}
        }
        if(preparedSequence){
          sequenceResult=qualifySequenceFrame(preparedSequence,preparedLifecycle);
          if(sequenceResult.status!=="ready")throw new Error(sequenceResult.code);
        }
      }catch(error){
        affected.forEach((node,i)=>node.quaternion.copy(saved[i]));
        if(preparedRoot)root.position.copy(savedRoot);
        updateWorld();
        return Object.freeze({...fail(sequenceResult?.status==="failed"?sequenceResult.code:seedResult?.status==="failed"?seedResult.code:convergenceResult?.status==="failed"?convergenceResult.code:limbResult?.status==="failed"?limbResult.code:rootResult?.status==="failed"?rootResult.code:resolvedLifecycle?.status==="failed"?resolvedLifecycle.code:surfaceResult?.status==="FAILED"?"SUPPORT_SURFACE_VALIDATION_FAILED":coordinatedResult?.status==="FAILED"?"COORDINATED_POST_APPLY_FAILED":torsoResult?.status==="failed"?torsoResult.code:"HINGE_POST_APPLY_VALIDATION_FAILED",
          sequenceResult?.detail||seedResult?.detail||convergenceResult?.detail||limbResult?.detail||rootResult?.detail||resolvedLifecycle?.detail||surfaceResult?.firstFailure||coordinatedResult?.firstFailure||torsoResult?.detail||String(error?.message||error)),applied:false,restored:true,coordinatedValidation:coordinatedResult,torsoValidation:torsoResult,surfaceValidation:surfaceResult,contactLifecycle:lifecycleSnapshot(),rootSolveDiagnostics:rootResult,limbSolveDiagnostics:limbResult,convergenceDiagnostics:convergenceResult?.report??null,sequenceDiagnostics:sequenceResult?.report??null,sequenceState:getSequenceState()});
      }
      if(resolvedLifecycle){lifecycle.states=resolvedLifecycle.states;lifecycle.lastElapsedMs=preparedLifecycle.elapsedMs;}
      if(sequenceResult){lastSequenceFrame=sequenceResult.frame;sequenceCount++;}
      return Object.freeze({status:"ready",applied:true,correctedCount:pending.filter(x=>x.out.status==="CORRECTED").length,
        jointResults:Object.freeze(results),canonicalMap:calibration.canonicalMap,hingeConstraintsApplied:true,
        limbSeedDiagnostics:seedResult,limbSeedApplied:seedResult?.status==="PASS",
        torsoValidation:torsoResult,torsoCoordinationApplied:torsoResult?.status==="PASS",
        coordinatedValidation:coordinatedResult,segmentRevalidated:coordinatedResult?.status==="PASS",
        contactRevalidated:coordinatedResult?.status==="PASS"&&contacts.length>0,
        rootSolveDiagnostics:rootResult,rootSolveApplied:rootResult?.status==="ready",
        limbSolveDiagnostics:limbResult,limbSolveApplied:limbResult?.status==="ready",
        convergenceDiagnostics:convergenceResult?.report??null,observationTargetsValidated:convergenceResult?.report?.observationValidation?.status==="PASS",
        sequenceDiagnostics:sequenceResult?.report??null,sequenceState:getSequenceState(),
        contactLifecycle:lifecycleSnapshot(),contactLifecycleApplied:!!resolvedLifecycle,
        surfaceValidation:surfaceResult,supportPlaneValidated:surfaceResult?.status==="PASS",
        contactAnchorKind:surfaceBinding?"offset_skeletal_reference":"joint_center",physicalSurfaceVerified:false,
        groundContactVerified:false,fullBodyPoseVerified:false,animationEligible:false,clinicalValidation:false});
    }
    return Object.freeze({status:"ready",calibration,apply,getContactLifecycle:lifecycleSnapshot,getSequenceState,dispose(){disposed=true;},
      animationEligible:false,clinicalValidation:false});
  }

  return Object.freeze({ VERSION: '1.2.0-phase4-generated-ik-preserves-root-trajectory', PHASE4_DEFAULTS, solvePhaseContacts, rotateBoneDirection, solveTorsoOrientation, qualifyTorsoOrientationSequence, createHingeConstraintSession });
});
