(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PocketPTPoseObservationV2 = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SCHEMA_ID = 'com.mufasa.fitnode.pose-observation';
  const SCHEMA_VERSION = 2;
  const RULESET_VERSION = 'pose-authority-v1';
  const PROVENANCE = Object.freeze({
    OBSERVED_MODEL: 'OBSERVED_MODEL',
    TEMPORAL_PREDICTION: 'TEMPORAL_PREDICTION',
    ANATOMICAL_RECONSTRUCTION: 'ANATOMICAL_RECONSTRUCTION',
    SIDE_VIEW_SHADOW: 'SIDE_VIEW_SHADOW',
    LOST: 'LOST'
  });
  const NON_AUTHORITATIVE = new Set([
    PROVENANCE.TEMPORAL_PREDICTION,
    PROVENANCE.ANATOMICAL_RECONSTRUCTION,
    PROVENANCE.SIDE_VIEW_SHADOW,
    PROVENANCE.LOST
  ]);
  const LEGACY_17 = Object.freeze(['nose','left_eye','right_eye','left_ear','right_ear','left_shoulder','right_shoulder','left_elbow','right_elbow','left_wrist','right_wrist','left_hip','right_hip','left_knee','right_knee','left_ankle','right_ankle']);
  const MEDIAPIPE_33 = Object.freeze([
    'nose','left_eye_inner','left_eye','left_eye_outer','right_eye_inner','right_eye','right_eye_outer','left_ear','right_ear','mouth_left','mouth_right',
    'left_shoulder','right_shoulder','left_elbow','right_elbow','left_wrist','right_wrist','left_pinky','right_pinky','left_index','right_index','left_thumb','right_thumb',
    'left_hip','right_hip','left_knee','right_knee','left_ankle','right_ankle','left_heel','right_heel','left_foot_index','right_foot_index'
  ]);

  const clamp = value => Math.max(0, Math.min(1, Number(value) || 0));
  const finiteOrNull = value => Number.isFinite(value) ? value : null;
  const unit = value => Number.isFinite(value) && value >= 0 && value <= 1;
  function isObserved(point) {
    return Boolean(point &&
      (point.provenance === undefined || point.provenance === PROVENANCE.OBSERVED_MODEL) &&
      (point.authoritative === undefined || point.authoritative === true) &&
      (point.mode === undefined || ['TRACKED','LOCKED','OBSERVED'].includes(point.mode)) &&
      (point.trackingState === undefined || point.trackingState === 'LOCKED') &&
      (point.source === undefined || ['OBSERVED_MODEL','MoveNet','movenet'].includes(point.source)) &&
      !(point.displayOnly || point.presentationOnly || point.predicted || point.cached ||
        point.extrapolated || point.inferred || point.interpolated || point.reconstructed ||
        point.estimated || point.derived || point.predictionAge > 0 || point.observed === false));
  }
  function provenanceFor(point) {
    if (!point || point.mode === 'LOST' || point.trackingState === 'LOST') return PROVENANCE.LOST;
    if (NON_AUTHORITATIVE.has(point.provenance)) return point.provenance;
    if (isObserved(point)) return PROVENANCE.OBSERVED_MODEL;
    return point.displayOnly || point.predicted || point.mode === 'COASTING'
      ? PROVENANCE.TEMPORAL_PREDICTION : PROVENANCE.LOST;
  }
  function landmark(point, width, height) {
    const x = finiteOrNull(point?.x), y = finiteOrNull(point?.y);
    const score = point?.rawScore === undefined ? point?.score : point.rawScore;
    const valid = x !== null && y !== null && unit(x / width) && unit(y / height) &&
      unit(score) && (point.score === undefined || unit(point.score));
    const provenance = valid ? provenanceFor(point) : PROVENANCE.LOST;
    const detectorConfidence = valid ? score : 0;
    const trackingConfidence = provenance === PROVENANCE.OBSERVED_MODEL ? detectorConfidence
      : provenance === PROVENANCE.TEMPORAL_PREDICTION ? clamp(point?.trackingConfidence ?? point?.opacity) : 0;
    return Object.freeze({
      x: provenance === PROVENANCE.LOST || x == null || !(width > 0) ? null : x / width,
      y: provenance === PROVENANCE.LOST || y == null || !(height > 0) ? null : y / height,
      z: finiteOrNull(point?.z),
      visibility: finiteOrNull(point?.visibility),
      presence: finiteOrNull(point?.presence),
      detectorConfidence,
      trackingConfidence,
      provenance,
      authoritative: provenance === PROVENANCE.OBSERVED_MODEL
    });
  }
  function fromMoveNet(posePacket, options = {}) {
    const width = posePacket?.video?.width ?? options.width;
    const height = posePacket?.video?.height ?? options.height;
    const points = Array.isArray(posePacket?.keypoints) ? posePacket.keypoints : Array.isArray(posePacket?.pose?.keypoints) ? posePacket.pose.keypoints : [];
    const byName = Object.fromEntries(points.map((point, index) => [point?.name || point?.part || `keypoint_${index}`, landmark(isObserved(posePacket) && (!posePacket.pose || isObserved(posePacket.pose)) ? point : null, width, height)]));
    for (const name of LEGACY_17) if (!byName[name]) byName[name] = landmark(null, width, height);
    const observedConfidences = Object.values(byName).filter(point => point.provenance === PROVENANCE.OBSERVED_MODEL).map(point => point.detectorConfidence);
    const detectorConfidence = Number.isFinite(Number(posePacket?.pose?.score ?? posePacket?.score)) ? clamp(posePacket?.pose?.score ?? posePacket?.score) : observedConfidences.length ? Math.min(...observedConfidences) : 0;
    return Object.freeze({
      schema: Object.freeze({ id: SCHEMA_ID, version: SCHEMA_VERSION }),
      frame: Object.freeze({ timestamp: finiteOrNull(posePacket?.at === undefined ? options.timestamp : posePacket.at), width, height }),
      engine: Object.freeze({ id: 'tensorflow-js', version: String(options.engineVersion || '4.22.0') }),
      model: Object.freeze({ id: options.moveNetVariant === 'thunder' ? 'MoveNet.SinglePose.Thunder' : 'MoveNet.SinglePose.Lightning', version: String(options.modelVersion || '2.1.3'), detector: 'MoveNet' }),
      ruleset: Object.freeze({ id: RULESET_VERSION, version: 1 }),
      coordinates: Object.freeze({ space: 'image-normalized', origin: 'top-left', xAxis: 'image-right', yAxis: 'image-down', depth: 'unsupported' }),
      landmarks: Object.freeze(byName),
      confidence: Object.freeze({ detector: detectorConfidence, tracking: Number.isFinite(Number(options.trackingConfidence)) ? clamp(options.trackingConfidence) : detectorConfidence }),
      authority: Object.freeze({ scoringEligibleProvenance: Object.freeze([PROVENANCE.OBSERVED_MODEL]), derivedLandmarksArePresentationOnly: true })
    });
  }
  // BlazePose via the pinned TensorFlow.js detector returns named pixel keypoints.
  // Reuse the observed 2D contract, but do not relabel the model or import its inferred depth.
  function fromBlazePoseTfjs(posePacket,options={}){
    const points=Array.isArray(posePacket?.keypoints)?posePacket.keypoints:[];
    const safe=points.filter(p=>p&&MEDIAPIPE_33.includes(p.name)).map(p=>({...p,z:undefined}));
    const base=fromMoveNet({...posePacket,keypoints:safe},options);
    return Object.freeze({...base,model:Object.freeze({id:'BlazePose.Full',version:String(options.modelVersion||'2.1.3'),detector:'BlazePose'})});
  }
  function mediaPipeLandmark(point) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) || !isObserved(point)) {
      return Object.freeze({ x:null, y:null, z:null, visibility:null, presence:null, detectorConfidence:0, trackingConfidence:0, provenance:PROVENANCE.LOST, authoritative:false });
    }
    const visibility = finiteOrNull(point.visibility);
    const presence = finiteOrNull(point.presence);
    const detectorConfidence = clamp(visibility ?? presence ?? 1);
    return Object.freeze({
      x:Number(point.x), y:Number(point.y), z:finiteOrNull(point.z), visibility, presence,
      detectorConfidence, trackingConfidence:detectorConfidence,
      provenance:PROVENANCE.OBSERVED_MODEL, authoritative:true
    });
  }
  function mediaPipeWorldLandmark(point) {
    if (!point || ![point.x,point.y,point.z].every(Number.isFinite)) return null;
    return Object.freeze({
      x:Number(point.x), y:Number(point.y), z:Number(point.z),
      visibility:finiteOrNull(point.visibility), presence:finiteOrNull(point.presence),
      estimated:true, measuredDepth:false
    });
  }
  function fromMediaPipe(result, options = {}) {
    const width = Number(options.width || options.videoWidth || 0);
    const height = Number(options.height || options.videoHeight || 0);
    const imagePoints = Array.isArray(result?.landmarks?.[0]) ? result.landmarks[0] : Array.isArray(result?.landmarks) && !Array.isArray(result.landmarks[0]) ? result.landmarks : [];
    const worldPoints = Array.isArray(result?.worldLandmarks?.[0]) ? result.worldLandmarks[0] : Array.isArray(result?.worldLandmarks) && !Array.isArray(result.worldLandmarks[0]) ? result.worldLandmarks : [];
    const landmarks = Object.freeze(Object.fromEntries(MEDIAPIPE_33.map((name,index)=>[name,mediaPipeLandmark(imagePoints[index])])));
    const worldLandmarks = Object.freeze(Object.fromEntries(MEDIAPIPE_33.map((name,index)=>[name,mediaPipeWorldLandmark(worldPoints[index])]).filter(([,point])=>Boolean(point))));
    const confidences = Object.values(landmarks).filter(point=>point.provenance===PROVENANCE.OBSERVED_MODEL).map(point=>point.detectorConfidence);
    const detectorConfidence = confidences.length ? confidences.reduce((sum,value)=>sum+value,0)/confidences.length : 0;
    return Object.freeze({
      schema:Object.freeze({id:SCHEMA_ID,version:SCHEMA_VERSION}),
      frame:Object.freeze({timestamp:Number(options.timestamp || Date.now()),width,height}),
      engine:Object.freeze({id:'mediapipe-tasks-vision',version:String(options.engineVersion || '0.10.22')}),
      model:Object.freeze({id:String(options.modelId || 'PoseLandmarker.Lite'),version:String(options.modelVersion || '1'),detector:'MediaPipe'}),
      ruleset:Object.freeze({id:RULESET_VERSION,version:1}),
      coordinates:Object.freeze({space:'image-normalized',origin:'top-left',xAxis:'image-right',yAxis:'image-down',depth:'model-estimated-relative'}),
      worldCoordinates:Object.freeze({space:'model-estimated-world',unit:'meter-like-model-output',measuredDepth:false,fitnessEvidenceOnly:true}),
      landmarks, worldLandmarks,
      confidence:Object.freeze({detector:detectorConfidence,tracking:detectorConfidence}),
      authority:Object.freeze({scoringEligibleProvenance:Object.freeze([PROVENANCE.OBSERVED_MODEL]),derivedLandmarksArePresentationOnly:true,worldDepthIsEstimated:true})
    });
  }
  function validate(observation) {
    const fail = (boundary, detail) => Object.freeze({ ok: false, firstFailure: boundary, detail });
    if (!observation || typeof observation !== 'object') return fail('POSE_OBSERVATION_MISSING', 'PoseObservationV2 object is required.');
    if (observation.schema?.id !== SCHEMA_ID) return fail('POSE_SCHEMA_ID_INVALID', `Expected ${SCHEMA_ID}.`);
    if (observation.schema?.version !== SCHEMA_VERSION) return fail('POSE_SCHEMA_VERSION_UNSUPPORTED', `Expected schema version ${SCHEMA_VERSION}.`);
    if (![observation.frame?.width,observation.frame?.height].every(Number.isSafeInteger) || !(observation.frame?.width > 0) || !(observation.frame?.height > 0)) return fail('POSE_FRAME_DIMENSIONS_INVALID', 'Positive frame width and height are required.');
    if (!observation.engine?.id) return fail('POSE_ENGINE_METADATA_MISSING', 'engine.id is required.');
    if (!observation.model?.id) return fail('POSE_MODEL_METADATA_MISSING', 'model.id is required.');
    if (!observation.ruleset?.id) return fail('POSE_RULESET_METADATA_MISSING', 'ruleset.id is required.');
    if (!observation.landmarks || typeof observation.landmarks !== 'object') return fail('POSE_LANDMARKS_MISSING', 'landmarks are required.');
    for (const [name, point] of Object.entries(observation.landmarks)) {
      if (!Object.values(PROVENANCE).includes(point?.provenance)) return fail('LANDMARK_PROVENANCE_INVALID', `${name} has invalid provenance.`);
      if (NON_AUTHORITATIVE.has(point.provenance) && point.authoritative === true) return fail('AUTHORITY_LEAKAGE', `${name} (${point.provenance}) cannot be authoritative.`);
    }
    return Object.freeze({ ok: true, firstFailure: 'NONE', detail: 'PoseObservationV2 contract valid.' });
  }
  function projectLegacy17(observation, options = {}) {
    const allowPresentationEvidence = options.purpose === 'presentation' || options.includeDerived === true;
    return Object.freeze(LEGACY_17.map(name => {
      const point = observation?.landmarks?.[name];
      const allowed = point && point.provenance !== PROVENANCE.LOST && (allowPresentationEvidence || (point.authoritative === true && isObserved(point) && unit(point.x) && unit(point.y)));
      return Object.freeze({ name, x: allowed && point.x != null ? point.x * observation.frame.width : null, y: allowed && point.y != null ? point.y * observation.frame.height : null, score: allowed ? point.detectorConfidence : 0, provenance: point?.provenance || PROVENANCE.LOST, authoritative: Boolean(allowed && point.authoritative === true && isObserved(point) && unit(point.x) && unit(point.y)) });
    }));
  }
  function assertAuthoritativeProjection(points) {
    const leak = (points || []).find(point => point?.authoritative && NON_AUTHORITATIVE.has(point.provenance));
    return leak ? Object.freeze({ ok:false, firstFailure:'AUTHORITY_LEAKAGE', detail:`${leak.name || 'landmark'} uses ${leak.provenance}.` }) : Object.freeze({ ok:true, firstFailure:'NONE' });
  }
  return Object.freeze({ SCHEMA_ID, SCHEMA_VERSION, RULESET_VERSION, PROVENANCE, LEGACY_17, MEDIAPIPE_33, isObserved, fromMoveNet, fromBlazePoseTfjs, fromMediaPipe, validate, projectLegacy17, assertAuthoritativeProjection });
});
