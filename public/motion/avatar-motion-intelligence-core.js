(function initAvatarMotionIntelligenceCore(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PocketPTAvatarMotionIntelligenceCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function avatarMotionIntelligenceCoreFactory() {
  'use strict';

  const DEFAULTS = Object.freeze({
    anchorMaxDriftRatio: 0.18,
    anchorCorrectionGain: 0.82,
    anchorCorrectionMinRatio: 0.015,
    segmentLengthToleranceRatio: 0.22,
    maxYawDeg: 65,
    epsilon: 1e-6
  });

  const finite = value => Number.isFinite(Number(value));
  const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value) || 0));
  const dimensions = point => ['x', 'y', 'z'].filter(axis => finite(point?.[axis]));

  function pointDimension(point) {
    if (!point || !finite(point.x) || !finite(point.y)) return 0;
    return finite(point.z) ? 3 : 2;
  }

  function sameDimensions(...points) {
    const dims = points.filter(Boolean).map(pointDimension);
    return dims.length > 0 && dims[0] >= 2 && dims.every(value => value === dims[0]);
  }

  function clonePoint(point) {
    if (!point) return null;
    const out = { ...point };
    for (const axis of ['x', 'y', 'z']) if (finite(point[axis])) out[axis] = Number(point[axis]);
    return out;
  }

  function vector(from, to) {
    if (!sameDimensions(from, to)) return null;
    const out = {
      x: Number(to.x) - Number(from.x),
      y: Number(to.y) - Number(from.y)
    };
    if (pointDimension(from) === 3) out.z = Number(to.z) - Number(from.z);
    return out;
  }

  function add(a, b) {
    return { x: Number(a?.x || 0) + Number(b?.x || 0), y: Number(a?.y || 0) + Number(b?.y || 0), z: Number(a?.z || 0) + Number(b?.z || 0) };
  }

  function subtract(a, b) {
    return { x: Number(a?.x || 0) - Number(b?.x || 0), y: Number(a?.y || 0) - Number(b?.y || 0), z: Number(a?.z || 0) - Number(b?.z || 0) };
  }

  function scale(v, amount) {
    return { x: Number(v?.x || 0) * amount, y: Number(v?.y || 0) * amount, z: Number(v?.z || 0) * amount };
  }

  function dot(a, b) {
    return Number(a?.x || 0) * Number(b?.x || 0) + Number(a?.y || 0) * Number(b?.y || 0) + Number(a?.z || 0) * Number(b?.z || 0);
  }

  function cross(a, b) {
    return {
      x: Number(a?.y || 0) * Number(b?.z || 0) - Number(a?.z || 0) * Number(b?.y || 0),
      y: Number(a?.z || 0) * Number(b?.x || 0) - Number(a?.x || 0) * Number(b?.z || 0),
      z: Number(a?.x || 0) * Number(b?.y || 0) - Number(a?.y || 0) * Number(b?.x || 0)
    };
  }

  function magnitude(v) {
    return Math.hypot(Number(v?.x || 0), Number(v?.y || 0), Number(v?.z || 0));
  }

  function normalize(v, epsilon = DEFAULTS.epsilon) {
    const length = magnitude(v);
    if (!Number.isFinite(length) || length <= epsilon) return null;
    return scale(v, 1 / length);
  }

  function distance(a, b) {
    if (!sameDimensions(a, b)) return NaN;
    const dx = Number(a.x) - Number(b.x), dy = Number(a.y) - Number(b.y);
    const dz = pointDimension(a) === 3 ? Number(a.z) - Number(b.z) : 0;
    return Math.hypot(dx, dy, dz);
  }

  function constrainSegmentLength(proximal, distal, targetLength, options = {}) {
    const toleranceRatio = Number(options.toleranceRatio ?? DEFAULTS.segmentLengthToleranceRatio);
    const target = Number(targetLength);
    if (!sameDimensions(proximal, distal)) {
      return Object.freeze({ status: 'DIMENSION_MISMATCH', point: clonePoint(distal), observedLength: NaN, targetLength: target });
    }
    const observed = distance(proximal, distal);
    if (!Number.isFinite(target) || target <= 0 || !Number.isFinite(observed) || observed <= DEFAULTS.epsilon) {
      return Object.freeze({ status: 'INVALID', point: clonePoint(distal), observedLength: observed, targetLength: target });
    }
    const errorRatio = Math.abs(observed - target) / Math.max(target, DEFAULTS.epsilon);
    if (errorRatio <= toleranceRatio) {
      return Object.freeze({ status: 'WITHIN_TOLERANCE', point: clonePoint(distal), observedLength: observed, targetLength: target, errorRatio });
    }
    const direction = normalize(vector(proximal, distal));
    if (!direction) return Object.freeze({ status: 'DEGENERATE', point: clonePoint(distal), observedLength: observed, targetLength: target, errorRatio });
    const corrected = add(proximal, scale(direction, target));
    const point = { ...distal, x: corrected.x, y: corrected.y };
    if (pointDimension(proximal) === 3) point.z = corrected.z;
    return Object.freeze({ status: 'CORRECTED', point: Object.freeze(point), observedLength: observed, targetLength: target, errorRatio });
  }

  function applyContactAnchor(point, anchor, bodyScale, options = {}) {
    const maxDriftRatio = Number(options.maxDriftRatio ?? DEFAULTS.anchorMaxDriftRatio);
    const correctionGain = clamp(options.correctionGain ?? DEFAULTS.anchorCorrectionGain, 0, 1);
    const correctionMinRatio = Number(options.correctionMinRatio ?? DEFAULTS.anchorCorrectionMinRatio);
    const scaleValue = Number(bodyScale);
    if (!sameDimensions(point, anchor)) {
      return Object.freeze({ status: 'DIMENSION_MISMATCH', point: clonePoint(point), drift: NaN });
    }
    const drift = distance(point, anchor);
    if (!Number.isFinite(drift) || !Number.isFinite(scaleValue) || scaleValue <= DEFAULTS.epsilon) {
      return Object.freeze({ status: 'INVALID', point: clonePoint(point), drift });
    }
    const maxDrift = Math.max(0, scaleValue * maxDriftRatio);
    if (drift > maxDrift) {
      return Object.freeze({ status: 'RELEASED_EXCESS_DRIFT', point: clonePoint(point), drift, maxDrift });
    }
    const correctionFloor = Math.max(0, scaleValue * correctionMinRatio);
    if (drift <= correctionFloor) {
      return Object.freeze({ status: 'MAINTAINED', point: clonePoint(point), drift, maxDrift });
    }
    const corrected = clonePoint(point);
    for (const axis of dimensions(anchor)) {
      if (!finite(point?.[axis])) continue;
      corrected[axis] = Number(point[axis]) + (Number(anchor[axis]) - Number(point[axis])) * correctionGain;
    }
    return Object.freeze({ status: 'CORRECTED', point: Object.freeze(corrected), drift, maxDrift, correctionGain });
  }

  function choosePerpendicular(direction, center, bendHint, epsilon = DEFAULTS.epsilon) {
    if (bendHint && finite(bendHint.x) && finite(bendHint.y)) {
      const hintOffset = subtract(bendHint, center);
      const projected = scale(direction, dot(hintOffset, direction));
      const perpendicular = subtract(hintOffset, projected);
      const normalized = normalize(perpendicular, epsilon);
      if (normalized) return normalized;
    }
    const candidateAxes = [{ x: 0, y: 0, z: 1 }, { x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }];
    for (const axis of candidateAxes) {
      const perpendicular = normalize(cross(direction, axis), epsilon);
      if (perpendicular) return perpendicular;
    }
    return null;
  }

  function solveTwoBoneChain(root, joint, end, length1, length2, options = {}) {
    const l1 = Number(length1), l2 = Number(length2), epsilon = Number(options.epsilon ?? DEFAULTS.epsilon);
    const bendHint = options.bendHint || joint;
    if (!sameDimensions(root, joint, end, bendHint)) return Object.freeze({ status: 'DIMENSION_MISMATCH' });
    if (![l1, l2].every(value => Number.isFinite(value) && value > epsilon)) return Object.freeze({ status: 'INVALID_LENGTHS' });
    const rootToEnd = vector(root, end), endDistance = magnitude(rootToEnd);
    if (!rootToEnd || !Number.isFinite(endDistance) || endDistance <= epsilon) return Object.freeze({ status: 'DEGENERATE' });
    if (endDistance > l1 + l2 + epsilon || endDistance < Math.abs(l1 - l2) - epsilon) {
      return Object.freeze({ status: 'UNREACHABLE', distance: endDistance });
    }
    const direction = normalize(rootToEnd, epsilon);
    const along = (l1 * l1 - l2 * l2 + endDistance * endDistance) / (2 * endDistance);
    const height = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const center = add(root, scale(direction, along));
    const perpendicular = choosePerpendicular(direction, center, bendHint, epsilon);
    if (!perpendicular) return Object.freeze({ status: 'DEGENERATE_BEND_PLANE' });
    const solved = add(center, scale(perpendicular, height));
    const point = { ...joint, x: solved.x, y: solved.y };
    if (pointDimension(root) === 3) point.z = solved.z;
    const residual = Math.max(Math.abs(distance(root, point) - l1), Math.abs(distance(point, end) - l2));
    return Object.freeze({ status: 'SOLVED', point: Object.freeze(point), distance: endDistance, residual, lengths: Object.freeze([l1, l2]) });
  }

  function solveRootAnchorCorrection(contacts, options = {}) {
    const candidates = (contacts || []).filter(contact => contact?.current && contact?.anchor);
    if (candidates.some(contact => !sameDimensions(contact.current, contact.anchor))) {
      return Object.freeze({ status: 'DIMENSION_MISMATCH', delta: Object.freeze({ x: 0, y: 0, z: 0 }), contactCount: candidates.length });
    }
    const usable = candidates.filter(contact => Number.isFinite(distance(contact.current, contact.anchor)));
    if (!usable.length) return Object.freeze({ status: 'NO_CONTACTS', delta: Object.freeze({ x: 0, y: 0, z: 0 }), contactCount: 0 });
    const delta = { x: 0, y: 0, z: 0 };
    for (const contact of usable) {
      const correction = subtract(contact.anchor, contact.current);
      delta.x += correction.x; delta.y += correction.y; delta.z += correction.z;
    }
    delta.x /= usable.length; delta.y /= usable.length; delta.z /= usable.length;
    const maxCorrection = Number(options.maxCorrection ?? Infinity);
    const size = magnitude(delta);
    const bounded = Number.isFinite(maxCorrection) && maxCorrection >= 0 && size > maxCorrection && size > DEFAULTS.epsilon
      ? scale(delta, maxCorrection / size) : delta;
    return Object.freeze({ status: size <= DEFAULTS.epsilon ? 'ALIGNED' : 'CORRECTION_REQUIRED', delta: Object.freeze(bounded), rawMagnitude: size, contactCount: usable.length });
  }

  function boundYawIntent(intent, options = {}) {
    const maxYawDeg = Math.abs(Number(options.maxYawDeg ?? DEFAULTS.maxYawDeg));
    const minConfidence = Number(options.minConfidence ?? 0);
    const confidence = Number(intent?.confidence);
    const yawIntentDeg = Number(intent?.yawIntentDeg);
    if (intent?.measuredDepth === true) return Object.freeze({ status: 'REJECTED_DEPTH_CLAIM', yawDeg: 0 });
    if (!Number.isFinite(yawIntentDeg)) return Object.freeze({ status: 'INVALID', yawDeg: 0 });
    if (Number.isFinite(confidence) && confidence < minConfidence) return Object.freeze({ status: 'LOW_CONFIDENCE', yawDeg: 0 });
    const bounded = clamp(yawIntentDeg, -maxYawDeg, maxYawDeg);
    return Object.freeze({ status: bounded === yawIntentDeg ? 'ACCEPTED' : 'CLAMPED', yawDeg: bounded, measuredDepth: false });
  }

  function validateKinematicPose(pose = {}) {
    const failures = [];
    for (const constraint of pose.segmentConstraints || []) {
      const observed = distance(constraint.proximal, constraint.distal);
      const target = Number(constraint.targetLength), tolerance = Number(constraint.toleranceRatio ?? DEFAULTS.segmentLengthToleranceRatio);
      if (!sameDimensions(constraint.proximal, constraint.distal)) failures.push({ type: 'SEGMENT_DIMENSION_MISMATCH', id: constraint.id || null });
      else if (!Number.isFinite(observed) || !Number.isFinite(target) || target <= 0) failures.push({ type: 'SEGMENT_INVALID', id: constraint.id || null });
      else if (Math.abs(observed - target) / target > tolerance) failures.push({ type: 'SEGMENT_LENGTH', id: constraint.id || null });
    }
    for (const contact of pose.contacts || []) {
      const drift = distance(contact.current, contact.anchor);
      const maxDrift = Number(contact.maxDrift ?? 0);
      if (!sameDimensions(contact.current, contact.anchor)) failures.push({ type: 'CONTACT_DIMENSION_MISMATCH', id: contact.id || null });
      else if (!Number.isFinite(drift)) failures.push({ type: 'CONTACT_INVALID', id: contact.id || null });
      else if (drift > maxDrift) failures.push({ type: 'CONTACT_DRIFT', id: contact.id || null, drift, maxDrift });
    }
    return Object.freeze({ status: failures.length ? 'FAILED' : 'PASS', failures: Object.freeze(failures.map(Object.freeze)), firstFailure: failures[0] ? Object.freeze({ ...failures[0] }) : null });
  }

  // Rig-independent vocabulary. These channels describe anatomical intent,
  // not native Euler axes or universally valid human range-of-motion values.
  const jointDefinition = (kind, parent, channels) => Object.freeze({kind,parent,channels:Object.freeze(channels)});
  const HUMANOID_ANATOMY = Object.freeze({
    pelvis:jointDefinition("root",null,[]),
    lumbar_spine:jointDefinition("distributed_spine","pelvis",["flexion","lateral_flexion","axial_rotation"]),
    thoracic_spine:jointDefinition("distributed_spine","lumbar_spine",["flexion","lateral_flexion","axial_rotation"]),
    neck:jointDefinition("multi_axis","thoracic_spine",["flexion","lateral_flexion","axial_rotation"]),
    ...Object.fromEntries(["left","right"].flatMap(side=>[
      [side+"_shoulder",jointDefinition("multi_axis","thoracic_spine",["flexion","abduction","axial_rotation"])],
      [side+"_elbow",jointDefinition("hinge_dominant",side+"_shoulder",["flexion","off_plane_deviation","axial_rotation"])],
      [side+"_forearm",jointDefinition("axial_rotation",side+"_elbow",["pronation_supination"])],
      [side+"_wrist",jointDefinition("multi_axis",side+"_forearm",["flexion","deviation"])],
      [side+"_hip",jointDefinition("multi_axis","pelvis",["flexion","abduction","axial_rotation"])],
      [side+"_knee",jointDefinition("hinge_dominant",side+"_hip",["flexion","off_plane_deviation","axial_rotation"])],
      [side+"_ankle",jointDefinition("multi_axis",side+"_knee",["dorsiflexion","inversion","axial_rotation"])],
      [side+"_toe",jointDefinition("hinge_dominant",side+"_ankle",["flexion"])]
    ]))
  });
  const ANATOMY_CONTRACT_VERSION = 1;
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const record=o=>!!o&&typeof o==="object"&&!Array.isArray(o);
  const strictPoint=p=>record(p)&&["x","y","z"].every(k=>typeof p[k]==="number"&&Number.isFinite(p[k]));
  const anatomicalResult=failures=>Object.freeze({status:failures.length?"FAILED":"PASS",
    failures:Object.freeze(failures.map(Object.freeze)),firstFailure:failures.length?Object.freeze({...failures[0]}):null,
    contractVersion:ANATOMY_CONTRACT_VERSION,clinicalValidation:false,animationEligible:false});
  // An explicit reviewed-for-engineering profile is required. No default
  // numerical limits are silently invented from exercise cues or sensor angles.
  function validateAnatomicalProfile(profile){
    const failures=[],fail=(type,id=null,channel=null)=>failures.push({type,id,channel});
    if(!record(profile)||profile.schemaVersion!==ANATOMY_CONTRACT_VERSION||
      typeof profile.rigProfileId!=="string"||!profile.rigProfileId.trim()||
      profile.calibrationStatus!=="engineering_calibrated"||
      typeof profile.calibrationId!=="string"||!profile.calibrationId.trim()||
      !record(profile.joints))return anatomicalResult([{type:"ANATOMICAL_PROFILE_REQUIRED",id:null}]);
    for(const id of Object.keys(profile.joints))if(!own(HUMANOID_ANATOMY,id)||id==="pelvis")fail("ANATOMICAL_JOINT_UNKNOWN",id);
    for(const [id,definition] of Object.entries(HUMANOID_ANATOMY)){
      if(id==="pelvis")continue; // World root orientation is not hip-joint ROM.
      const joint=own(profile.joints,id)?profile.joints[id]:null;
      if(!record(joint)||!Array.isArray(joint.bones)||!joint.bones.length||
        joint.bones.some(n=>typeof n!=="string"||!n.trim())||new Set(joint.bones).size!==joint.bones.length||
        !record(joint.limits)||!record(joint.frame)){fail("ANATOMICAL_JOINT_UNCALIBRATED",id);continue;}
      const {x,y,z}=joint.frame;
      if(![x,y,z].every(strictPoint)||[x,y,z].some(v=>Math.abs(magnitude(v)-1)>1e-5)||
        Math.abs(dot(x,y))>1e-5||Math.abs(dot(x,z))>1e-5||Math.abs(dot(y,z))>1e-5||
        dot(cross(x,y),z)<1-1e-5){fail("ANATOMICAL_FRAME_INVALID",id);}
      for(const channel of Object.keys(joint.limits))if(!definition.channels.includes(channel))fail("ANATOMICAL_CHANNEL_UNKNOWN",id,channel);
      for(const channel of definition.channels){
        const limit=own(joint.limits,channel)?joint.limits[channel]:null;
        if(!record(limit)||![limit.minDegrees,limit.maxDegrees].every(Number.isFinite)||
          limit.minDegrees>limit.maxDegrees||limit.minDegrees< -180||limit.maxDegrees>180||
          typeof limit.source!=="string"||!limit.source.trim())fail("ANATOMICAL_LIMIT_INVALID",id,channel);
      }
    }
    return anatomicalResult(failures);
  }

  // Validates already decomposed anatomical measurements, not raw Euler
  // rotations or image angles. The future rig adapter owns decomposition.
  function validateAnatomicalMeasurements(profile,measurements){
    const validated=validateAnatomicalProfile(profile);
    if(validated.status!=="PASS")return validated;
    if(!record(measurements))return anatomicalResult([{type:"ANATOMICAL_MEASUREMENTS_REQUIRED",id:null}]);
    const failures=[];
    for(const id of Object.keys(measurements))if(!own(HUMANOID_ANATOMY,id)||id==="pelvis")failures.push({type:"ANATOMICAL_JOINT_UNKNOWN",id});
    for(const [id,definition] of Object.entries(HUMANOID_ANATOMY)){
      if(id==="pelvis")continue;
      const values=own(measurements,id)?measurements[id]:null;
      if(!record(values)){failures.push({type:"ANATOMICAL_MEASUREMENT_MISSING",id});continue;}
      for(const channel of Object.keys(values))if(!definition.channels.includes(channel))failures.push({type:"ANATOMICAL_CHANNEL_UNKNOWN",id,channel});
      for(const channel of definition.channels){
        const value=own(values,channel)?values[channel]:null,{minDegrees,maxDegrees}=profile.joints[id].limits[channel];
        if(!Number.isFinite(value))failures.push({type:"ANATOMICAL_MEASUREMENT_INVALID",id,channel});
        else if(value<minDegrees||value>maxDegrees)failures.push({type:"ANATOMICAL_LIMIT_EXCEEDED",id,channel,valueDegrees:value,minDegrees,maxDegrees});
      }
    }
    return anatomicalResult(failures);
  }

  // Quaternion arrays follow THREE's [x,y,z,w] order. All inputs must be
  // finite unit rotations; do not silently normalize corrupt input.
  const qUnit=q=>Array.isArray(q)&&q.length===4&&q.every(Number.isFinite)&&Math.abs(Math.hypot(...q)-1)<=1e-5;
  const qNorm=q=>{const n=Math.hypot(...q);return q.map(v=>v/n);};
  const qInv=q=>[-q[0],-q[1],-q[2],q[3]];
  function qMul(a,b){
    const av={x:a[0],y:a[1],z:a[2]},bv={x:b[0],y:b[1],z:b[2]};
    const v=add(add(scale(bv,a[3]),scale(av,b[3])),cross(av,bv));
    return [v.x,v.y,v.z,a[3]*b[3]-dot(av,bv)];
  }
  const degrees=r=>r*180/Math.PI;
  const radians=d=>d*Math.PI/180;
  const qDistance=(a,b)=>degrees(2*Math.acos(Math.min(1,Math.abs(a.reduce((s,v,i)=>s+v*b[i],0)))));
  const hingeFailure=code=>Object.freeze({status:"REJECTED",code,clinicalValidation:false,animationEligible:false});

  // Rest-relative swing/twist about the calibrated *hinge* axis.
  // Twist here is mathematical rotation around the hinge, not anatomical
  // forearm pronation or tibial axial rotation. Swing measures the remainder.
  function measureHingeRotation(reference,currentQuaternion){
    if(!record(reference)||reference.provenance!=="qualified_rest_geometry_plus_explicit_anatomical_convention"||
      !qUnit(reference.restLocalQuaternion)||!qUnit(currentQuaternion)||
      !strictPoint(reference.positiveAxisBoneLocal)||Math.abs(magnitude(reference.positiveAxisBoneLocal)-1)>1e-5||
      !Number.isFinite(reference.signedRestPlaneOffsetDegrees)||Math.abs(reference.signedRestPlaneOffsetDegrees)>35)
      return hingeFailure("HINGE_REFERENCE_OR_ROTATION_INVALID");
    const rest=qNorm(reference.restLocalQuaternion),current=qNorm(currentQuaternion),axis=normalize(reference.positiveAxisBoneLocal);
    let relative=qNorm(qMul(qInv(rest),current));
    if(relative[3]<0)relative=relative.map(v=>-v);
    const projection=dot({x:relative[0],y:relative[1],z:relative[2]},axis);
    if(Math.hypot(projection,relative[3])<1e-7)return hingeFailure("HINGE_DECOMPOSITION_SINGULAR");
    let twist=qNorm([axis.x*projection,axis.y*projection,axis.z*projection,relative[3]]);
    if(twist[3]<0)twist=twist.map(v=>-v);
    const signed=degrees(2*Math.atan2(dot({x:twist[0],y:twist[1],z:twist[2]},axis),twist[3]));
    if(Math.abs(signed)>=179.999)return hingeFailure("HINGE_ROTATION_WRAP_AMBIGUOUS");
    const swing=qNorm(qMul(relative,qInv(twist)));
    const swingDegrees=degrees(2*Math.atan2(Math.hypot(...swing.slice(0,3)),Math.abs(swing[3])));
    return Object.freeze({status:"MEASURED",restRelativeFlexionDegrees:signed,
      signedPlaneFlexionEstimateDegrees:signed+reference.signedRestPlaneOffsetDegrees,
      offAxisSwingDegrees:swingDegrees,relativeQuaternion:Object.freeze(relative),
      swingQuaternion:Object.freeze(swing),hingeTwistQuaternion:Object.freeze(twist),
      clinicalValidation:false,animationEligible:false});
  }

  // Explicit engineering policy only. Limits are rest-relative; no default
  // human ROM or automatic mapping from a 2D observation. Correction projects
  // onto a pure hinge and is permitted only inside an explicit angular budget.
  function enforceHingeRotation(reference,currentQuaternion,policy){
    if(!record(policy)||policy.coordinateSpace!=="rest_relative_hinge_degrees"||
      typeof policy.source!=="string"||!policy.source.trim()||
      !["reject","project"].includes(policy.mode)||
      ![policy.minDegrees,policy.maxDegrees,policy.maxOffAxisSwingDegrees].every(Number.isFinite)||
      policy.minDegrees<=-179.999||policy.maxDegrees>=179.999||policy.minDegrees>policy.maxDegrees||
      policy.maxOffAxisSwingDegrees<0||policy.maxOffAxisSwingDegrees>180||
      (policy.mode==="project"&&(!Number.isFinite(policy.maxCorrectionDegrees)||policy.maxCorrectionDegrees<0||policy.maxCorrectionDegrees>180)))
      return hingeFailure("HINGE_POLICY_INVALID");
    const measured=measureHingeRotation(reference,currentQuaternion);
    if(measured.status!=="MEASURED")return measured;
    const failures=[];
    const value=measured.restRelativeFlexionDegrees,tolerance=1e-6;
    if(value<policy.minDegrees-tolerance||value>policy.maxDegrees+tolerance)failures.push("HINGE_FLEXION_OUT_OF_RANGE");
    if(measured.offAxisSwingDegrees>policy.maxOffAxisSwingDegrees+tolerance)failures.push("HINGE_OFF_AXIS_SWING_EXCEEDED");
    const report={measurement:measured,violations:Object.freeze(failures),policySource:policy.source,
      clinicalValidation:false,animationEligible:false};
    if(!failures.length)return Object.freeze({...report,status:"PASS",quaternion:Object.freeze(qNorm(currentQuaternion)),correctionDegrees:0});
    if(policy.mode==="reject")return Object.freeze({...report,status:"REJECTED",code:failures[0]});
    const axis=normalize(reference.positiveAxisBoneLocal),target=clamp(value,policy.minDegrees,policy.maxDegrees),half=radians(target)/2;
    const corrected=qNorm(qMul(qNorm(reference.restLocalQuaternion),[axis.x*Math.sin(half),axis.y*Math.sin(half),axis.z*Math.sin(half),Math.cos(half)]));
    const correctionDegrees=qDistance(qNorm(currentQuaternion),corrected);
    if(correctionDegrees>policy.maxCorrectionDegrees+tolerance)return Object.freeze({...report,status:"REJECTED",code:"HINGE_CORRECTION_BUDGET_EXCEEDED",correctionDegrees});
    const after=measureHingeRotation(reference,corrected);
    if(after.status!=="MEASURED"||after.restRelativeFlexionDegrees<policy.minDegrees-tolerance||
      after.restRelativeFlexionDegrees>policy.maxDegrees+tolerance||after.offAxisSwingDegrees>policy.maxOffAxisSwingDegrees+tolerance)
      return Object.freeze({...report,status:"REJECTED",code:"HINGE_CORRECTION_VALIDATION_FAILED"});
    return Object.freeze({...report,status:"CORRECTED",quaternion:Object.freeze(corrected),correctionDegrees,correctedMeasurement:after});
  }

  // Generic two-segment geometric envelope. Interior angle is explicitly
  // defined between the two segments, not a rest-relative rig rotation.
  // Caller supplies calibrated limits and optional engineering margins.
  function computeJointReachEnvelope(input){
    const reject=code=>Object.freeze({status:"REJECTED",code,clinicalValidation:false,animationEligible:false});
    if(!input||input.coordinateSpace!=="joint_interior_degrees"||typeof input.source!=="string"||!input.source.trim())return reject("REACH_POLICY_INVALID");
    const {upperLength:a,lowerLength:b,minDegrees,maxDegrees,flexionMarginDegrees=0,extensionMarginDegrees=0}=input;
    if(![a,b,minDegrees,maxDegrees,flexionMarginDegrees,extensionMarginDegrees].every(Number.isFinite)||a<=0||b<=0||minDegrees<0||maxDegrees>180||minDegrees>maxDegrees||flexionMarginDegrees<0||extensionMarginDegrees<0)return reject("REACH_POLICY_INVALID");
    const lo=minDegrees+flexionMarginDegrees,hi=maxDegrees-extensionMarginDegrees;
    if(lo>hi)return reject("REACH_MARGIN_INFEASIBLE");
    const reach=angle=>Math.hypot(a-b,2*Math.sqrt(a)*Math.sqrt(b)*Math.sin(angle*Math.PI/360));
    const minDistance=reach(lo),maxDistance=reach(hi);
    if(!Number.isFinite(minDistance)||!Number.isFinite(maxDistance))return reject("REACH_NUMERIC_INVALID");
    return Object.freeze({status:"READY",minDistance,maxDistance,minInteriorDegrees:lo,maxInteriorDegrees:hi,policySource:input.source,clinicalValidation:false,animationEligible:false});
  }

  // Exact reach extrema over a calibrated signed hinge interval.
  // Coefficients come from rest geometry and the calibrated world axis.
  function computeCalibratedHingeReach(input){
    const reject=code=>Object.freeze({status:"REJECTED",code,clinicalValidation:false,animationEligible:false});
    if(!input||input.coordinateSpace!=="rest_relative_hinge_degrees"||typeof input.source!=="string"||!input.source.trim())return reject("CALIBRATED_REACH_POLICY_INVALID");
    const {upperLength:a,lowerLength:b,A,B,C,minDegrees,maxDegrees}=input;
    if(![a,b,A,B,C,minDegrees,maxDegrees].every(Number.isFinite)||a<=0||b<=0||minDegrees<=-180||maxDegrees>=180||minDegrees>maxDegrees)return reject("CALIBRATED_REACH_POLICY_INVALID");
    const amplitude=Math.hypot(A,B),product=a*b;
    if(!Number.isFinite(product)||Math.abs(C)+amplitude>product+Math.max(1e-12,product*1e-8))return reject("CALIBRATED_REACH_GEOMETRY_INVALID");
    const lo=minDegrees*Math.PI/180,hi=maxDegrees*Math.PI/180,center=Math.atan2(B,A),angles=[lo,hi];
    for(let k=-2;k<=2;k++){const t=center+k*Math.PI;if(t>=lo&&t<=hi)angles.push(t);}
    const values=angles.map(t=>a*a+b*b+2*(C+A*Math.cos(t)+B*Math.sin(t)));
    if(values.some(v=>!Number.isFinite(v)||v< -1e-10))return reject("CALIBRATED_REACH_GEOMETRY_INVALID");
    return Object.freeze({status:"READY",minDistance:Math.sqrt(Math.max(0,Math.min(...values))),maxDistance:Math.sqrt(Math.max(0,Math.max(...values))),policySource:input.source,clinicalValidation:false,animationEligible:false});
  }

  // Propose a nearest unplanted endpoint on a declared plane, inside
  // an explicitly reserved calibrated reach interval. Never mutate anchors.
  function proposePlanarReachTarget(input){
    const reject=code=>Object.freeze({status:"REJECTED",code,animationEligible:false});
    if(!input||input.contactState!=="unplanted"||![input.proximal,input.target,input.planeOrigin,input.planeNormal].every(strictPoint))return reject("PLANAR_REACH_INPUT_INVALID");
    const {proximal,target,planeOrigin,planeNormal,reach,innerReserve,outerReserve,maxShift}=input;
    if(!reach||reach.status!=="READY"||![reach.minDistance,reach.maxDistance,innerReserve,outerReserve,maxShift].every(Number.isFinite)||reach.minDistance<0||reach.maxDistance<reach.minDistance||innerReserve<0||outerReserve<=0||maxShift<0||Math.abs(magnitude(planeNormal)-1)>1e-6)return reject("PLANAR_REACH_POLICY_INVALID");
    const lo=reach.minDistance+innerReserve,hi=reach.maxDistance-outerReserve;
    if(lo>hi||hi<=0)return reject("PLANAR_REACH_RESERVE_INFEASIBLE");
    const n=normalize(planeNormal),height=dot(subtract(proximal,planeOrigin),n);
    if(Math.abs(height)>hi)return reject("PLANAR_REACH_PLANE_UNREACHABLE");
    const center=subtract(proximal,scale(n,height));
    const projected=subtract(target,scale(n,dot(subtract(target,planeOrigin),n)));
    const radial=subtract(projected,center),length=magnitude(radial);
    const inner=Math.sqrt(Math.max(0,(lo-Math.abs(height))*(lo+Math.abs(height))));
    const outer=Math.sqrt(Math.max(0,(hi-Math.abs(height))*(hi+Math.abs(height))));
    const radius=Math.max(inner,Math.min(outer,length));
    if(radius>0&&length<1e-10)return reject("PLANAR_REACH_DIRECTION_AMBIGUOUS");
    const point=radius===0?center:add(center,scale(radial,radius/length));
    const shift=distance(point,target),actualReach=distance(point,proximal);
    if(!strictPoint(point)||![shift,actualReach].every(Number.isFinite)||actualReach<lo-1e-8||actualReach>hi+1e-8||Math.abs(dot(subtract(point,planeOrigin),n))>1e-8)return reject("PLANAR_REACH_NUMERIC_INVALID");
    if(shift>maxShift)return reject("PLANAR_REACH_SHIFT_BUDGET_EXCEEDED");
    return Object.freeze({status:"PROPOSED",point:Object.freeze(point),shift,actualReach,innerReserve:actualReach-reach.minDistance,outerReserve:reach.maxDistance-actualReach,contactQualified:false,animationEligible:false});
  }

  return Object.freeze({
    VERSION: '1.0.0-phase1',
    proposePlanarReachTarget,
    computeCalibratedHingeReach,
    computeJointReachEnvelope,
    measureHingeRotation,
    enforceHingeRotation,
    ANATOMY_CONTRACT_VERSION,
    HUMANOID_ANATOMY,
    validateAnatomicalProfile,
    validateAnatomicalMeasurements,
    DEFAULTS,
    distance,
    constrainSegmentLength,
    applyContactAnchor,
    solveTwoBoneChain,
    solveRootAnchorCorrection,
    boundYawIntent,
    validateKinematicPose
  });
});