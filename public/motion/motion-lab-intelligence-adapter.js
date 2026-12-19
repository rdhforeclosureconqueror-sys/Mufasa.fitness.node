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

  // Explicit, opt-in rig binding. Calibrate at the attested rest pose once,
  // never recompute the reference from the pose being constrained.
  function createHingeConstraintSession(options={}){
    const {THREE,avatar,compatibility,restPoseValid,canonicalMap,toeMap,policies,coordinated}=options;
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
      const checkedContacts=contacts.map(c=>({id:c.id,current:toPoint(worldPosition(THREE,c.node)),anchor:c.anchor,maxDrift:c.maxDrift}));
      for(const c of checkedContacts)if(!strictPoint(c.current))failures.push({type:"COORDINATED_CONTACT_INVALID",id:c.id});
      const result=core.validateKinematicPose({segmentConstraints,contacts:checkedContacts});
      failures.push(...result.failures);
      return Object.freeze({status:failures.length?"FAILED":"PASS",segmentCount:segments.length,contactCount:contacts.length,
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
    function apply(request,contactConstraints){
      if(disposed)return fail("HINGE_SESSION_DISPOSED");
      if(!sameGeometry())return fail("HINGE_RIG_GEOMETRY_CHANGED");
      if(!exactKeys(request))return fail("HINGE_REQUEST_INCOMPLETE");
      let contacts=null,coordinatedResult=null;
      if(segmentTolerance!==null){
        contacts=parseContacts(contactConstraints);
        if(!contacts)return fail("COORDINATED_CONTACT_DECLARATION_INVALID");
        const before=validateCoordinated([]);
        if(before.status!=="PASS")return Object.freeze({...fail("COORDINATED_PRE_APPLY_FAILED",before.firstFailure),coordinatedValidation:before,applied:false});
      }else if(contactConstraints!==undefined)return fail("COORDINATED_POLICY_REQUIRED");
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
      const saved=bindings.map(b=>b.node.quaternion.clone());
      try{
        for(const {binding,out} of pending)binding.node.quaternion.fromArray(out.quaternion);
        avatar.updateMatrixWorld(true);
        for(const b of bindings){
          const strict={...policyCopies[b.id],mode:"reject"};
          const checked=core.enforceHingeRotation(b.ref,b.node.quaternion.toArray(),strict);
          if(checked.status!=="PASS")throw new Error(b.id);
        }
        if(contacts!==null){
          coordinatedResult=validateCoordinated(contacts);
          if(coordinatedResult.status!=="PASS")throw new Error("COORDINATED_POST_APPLY_FAILED");
        }
      }catch(error){
        bindings.forEach((b,i)=>b.node.quaternion.copy(saved[i]));
        avatar.updateMatrixWorld(true);
        return Object.freeze({...fail(coordinatedResult?.status==="FAILED"?"COORDINATED_POST_APPLY_FAILED":"HINGE_POST_APPLY_VALIDATION_FAILED",
          coordinatedResult?.firstFailure||String(error?.message||error)),applied:false,restored:true,coordinatedValidation:coordinatedResult});
      }
      return Object.freeze({status:"ready",applied:true,correctedCount:pending.filter(x=>x.out.status==="CORRECTED").length,
        jointResults:Object.freeze(results),canonicalMap:calibration.canonicalMap,hingeConstraintsApplied:true,
        coordinatedValidation:coordinatedResult,segmentRevalidated:coordinatedResult?.status==="PASS",
        contactRevalidated:coordinatedResult?.status==="PASS"&&contacts.length>0,
        groundContactVerified:false,fullBodyPoseVerified:false,animationEligible:false,clinicalValidation:false});
    }
    return Object.freeze({status:"ready",calibration,apply,dispose(){disposed=true;},
      animationEligible:false,clinicalValidation:false});
  }

  return Object.freeze({ VERSION: '1.2.0-phase4-generated-ik-preserves-root-trajectory', PHASE4_DEFAULTS, solvePhaseContacts, rotateBoneDirection, solveTorsoOrientation, createHingeConstraintSession });
});
