(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PocketPTArenaCamera = api;
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const CORE_JOINTS = ['shoulder', 'elbow', 'wrist', 'hip'];
  const SUPPORT_JOINTS = ['ankle'];
  const JOINTS = [...CORE_JOINTS, ...SUPPORT_JOINTS];
  // Framing/calibration is deliberately more tolerant than authoritative
  // scoring. The setup reference only needs a believable side-view snapshot;
  // official rep evidence still uses the stricter scoring confidence below.
  const CALIBRATION_CONFIDENCE_CAP = .4;
  function visibilityEvidence(frame, minimumConfidence) {
    const side = ['left','right'].includes(frame?.side) ? frame.side : null;
    const joints = Object.fromEntries(JOINTS.map(name => {
      const p = frame?.sequenceLandmarks?.[name];
      const confidence = Number.isFinite(p?.confidence) ? Number(p.confidence) : 0;
      const usable = Boolean(side && p && !p.cached && !p.displayOnly && Number.isFinite(p.x) && Number.isFinite(p.y) &&
        p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1 && Number.isFinite(confidence) && confidence >= minimumConfidence);
      return [name, {usable, confidence:Number(confidence.toFixed(3)), inFrame:Boolean(p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1)}];
    }));
    // Framing follows the same tolerant contract as personal pose calibration:
    // shoulder/elbow/wrist/hip are required; ankle is supporting evidence only.
    // Losing a foot at the edge of a phone frame must not block setup.
    return {visible:Boolean(side && CORE_JOINTS.every(name => joints[name].usable)), side, minimumConfidence, joints,
      missing:CORE_JOINTS.filter(name => !joints[name].usable),
      supportMissing:SUPPORT_JOINTS.filter(name => !joints[name].usable)};
  }
  function visible(frame, minimumConfidence) {
    return Number.isFinite(minimumConfidence) && minimumConfidence > 0 && minimumConfidence <= 1 && visibilityEvidence(frame, minimumConfidence).visible;
  }
  function create({root = window, video, onVisibility = () => {}, onPose = () => {}, onStatus = () => {}, onDevices = () => {}, onFailure = () => {}}) {
    let current = null, detectorTask = null, retiredDetector = Promise.resolve(), moveNetFrameCount = 0, arenaPoseFrameCount = 0, lastPoseAt = null, lastVisibilityEvidence = null;
    const aborted = () => Object.assign(new Error('Camera operation cancelled'), {name: 'AbortError'});
    function stopTracks(stream) {stream?.getTracks?.().forEach(track => track.stop());}
    function dispose(op) {
      if (!op || op.cancelled) return;
      op.cancelled = true;
      root.clearTimeout(op.timeout); root.clearTimeout(op.staleTimer);
      op.capture?.stop(); op.camera.stop();
      for (const cleanup of op.cleanups) cleanup();
      if (video.srcObject === op.stream) {video.srcObject = null; video.style.transform = '';}
      op.rejectCancel(aborted());
    }
    function stop() {const op = current; current = null; dispose(op); onVisibility(false);}
    function detectorForSession() {
      if (!detectorTask) {
        const task = retiredDetector.then(() => {
          if (!current) throw aborted();
          return root.PoseRuntime.initMoveNetDetector({ensurePoseRuntime: root.__ensurePoseRuntime});
        });
        detectorTask = task;
        task.catch(() => {if (detectorTask === task) detectorTask = null;});
      }
      return detectorTask;
    }
    function disposeSession() {
      stop();
      if (detectorTask) {
        retiredDetector = detectorTask.then(detector => detector.dispose?.()).catch(() => {});
        detectorTask = null;
      }
    }
    async function start(deviceId = '', {independentTracking = false} = {}) {
      stop();
      if (root.isSecureContext === false || !root.navigator?.mediaDevices?.getUserMedia) {
        onStatus('CAMERA_PERMISSION', 'FAIL', 'CAMERA_UNAVAILABLE'); throw aborted();
      }
      const native = root.navigator.mediaDevices;
      const op = {cancelled: false, cleanups: [], stream: null, capture: null, phase: 'CAMERA_PERMISSION', poseGeneration: 0};
      const cancelPromise = new Promise((_, reject) => {op.rejectCancel = reject;});
      const live = () => current === op && !op.cancelled;
      const check = () => {if (!live()) throw aborted();};
      const mediaDevices = {
        async getUserMedia(constraints) {
          check(); const stream = await native.getUserMedia(constraints);
          if (!live()) {stopTracks(stream); throw aborted();}
          onStatus('CAMERA_PERMISSION', 'PASS', 'CAMERA_GRANTED');
          op.phase = 'CAMERA_STREAM'; onStatus('CAMERA_STREAM', 'RUNNING', 'REQUEST_STARTED');
          return stream;
        },
        enumerateDevices: () => native.enumerateDevices()
      };
      op.camera = new root.PushUpChallenge.CameraController({mediaDevices, storage: null, video: null});
      current = op;
      onStatus('CAMERA_PERMISSION', 'RUNNING', 'CAMERA_REQUESTED');
      op.timeout = root.setTimeout(() => {
        if (!live()) return;
        onStatus(op.phase, 'FAIL', 'CAMERA_START_TIMEOUT');
        stop(); onFailure();
      }, 30000);
      async function work() {
        op.stream = await op.camera.open(deviceId); check();
        video.muted = true; video.playsInline = true; video.srcObject = op.stream;
        video.style.transform = op.camera.isMirrored ? 'scaleX(-1)' : '';
        if (!video.videoWidth || video.readyState < 1) await new Promise((resolve, reject) => {
          const cleanup = () => {video.removeEventListener('loadedmetadata', done); video.removeEventListener('error', fail);};
          const done = () => {cleanup(); resolve();};
          const fail = () => {cleanup(); reject(Object.assign(new Error('Video unavailable'), {name: 'NotReadableError'}));};
          op.cleanups.push(() => {cleanup(); reject(aborted());});
          video.addEventListener('loadedmetadata', done, {once: true}); video.addEventListener('error', fail, {once: true});
        });
        check(); await video.play(); check();
        if (!video.videoWidth || !video.videoHeight) throw new Error('Video dimensions unavailable');
        onStatus('CAMERA_STREAM', 'PASS', 'CAMERA_STREAM_READY');
        onDevices(op.camera.devices.map(device => ({id: device.deviceId, label: device.friendlyLabel})), op.camera.selectedDeviceId);
        for (const track of op.stream.getVideoTracks()) {
          const ended = () => {if (live()) {onStatus('CAMERA_STREAM', 'FAIL', 'CAMERA_ENDED'); stop(); onFailure();}};
          track.addEventListener?.('ended', ended); op.cleanups.push(() => track.removeEventListener?.('ended', ended));
        }
        if (independentTracking) {
          root.clearTimeout(op.timeout);
          startTracking().catch(() => {
            if (live()) onStatus('BODY_DETECTOR', 'FAIL', 'DETECTOR_START_FAILED');
          });
          return true;
        }
        return startTracking();
      }
      async function startTracking() {
        op.phase = 'BODY_DETECTOR'; onStatus('BODY_DETECTOR', 'RUNNING', 'DETECTOR_STARTING');
        if (!root.__ensurePoseRuntime) root.RuntimeState.initHeadRuntime();
        await root.__loadExternalScript(independentTracking ? '/pose-runtime.js?v=20261228-mi-act02' : '/pose-runtime.js', {async: false, defer: false}); check();
        if (!independentTracking) {
          await root.__loadExternalScript('/exercise-metadata.js', {async: false, defer: false}); check();
        }
        await root.__ensurePoseRuntime(); check();
        const detector = await detectorForSession(); check();
        if (independentTracking) {
          op.capture = root.PoseRuntime.startPoseLoop({
            detector, video, isRunning: live, visualOnly: true, frameGeneration: () => op.poseGeneration,
            onPoseFrame: ({pose, sourceWidth, sourceHeight, observedAt, receivedAt}) => {
              if (!live()) return;
              onPose(null, null, {pose, keypoints: pose?.keypoints, video: {
                width: sourceWidth || video.videoWidth, height: sourceHeight || video.videoHeight
              }}, {observedAt,receivedAt});
            }
          });
          onStatus('BODY_DETECTOR', 'PASS', 'DETECTOR_READY');
          return true;
        }
        const profile = root.PushUpChallenge.getPushUpProfile();
        const scoringConfidence = Number(profile.poseAnalysis.rules[0].minimumLandmarkConfidence);
        const calibrationConfidence = Math.min(Number.isFinite(scoringConfidence) ? scoringConfidence : .75, CALIBRATION_CONFIDENCE_CAP);
        op.capture = new root.PushUpChallenge.PoseCaptureEngine({profile, onFrame(frame, source = {}) {
          if (!live()) return;
          moveNetFrameCount++;
          const evidence = visibilityEvidence(frame, calibrationConfidence);
          lastVisibilityEvidence = evidence;
          const bodyVisible = evidence.visible;
          onStatus('BODY_VISIBILITY', bodyVisible ? 'PASS' : 'WAITING',
            bodyVisible ? `SIDE_CHAIN_VISIBLE_${String(evidence.side || 'unknown').toUpperCase()}`
              : `SIDE_CHAIN_WAITING_${evidence.side || 'none'}_MISSING_${evidence.missing.join('_') || 'unknown'}_CONF_${JOINTS.map(name => `${name}:${evidence.joints[name].confidence}`).join(',')}`);
          // Arena visibility is exercise-specific. Do not let the generic
          // standing/full-body PoseRuntime TOO_FAR classification override a
          // valid horizontal side chain on the floor.
          const enriched = frame ? {...frame, sourceWidth: video.videoWidth, sourceHeight: video.videoHeight, calibrationUsable: bodyVisible} : null;
          if (enriched) {arenaPoseFrameCount++; lastPoseAt = Date.now();}
          onVisibility(bodyVisible);
          onPose(enriched, calibrationConfidence, source.posePacket || null, {bodyVisible, scoringConfidence, moveNetFrameCount, arenaPoseFrameCount, evidence});
          root.clearTimeout(op.staleTimer);
          op.staleTimer = root.setTimeout(() => {if (live()) {onVisibility(false); onPose(null, calibrationConfidence, null, {bodyVisible:false, scoringConfidence});}}, 1500);
        }});
        await op.capture.start(video, {detector}); check();
        root.clearTimeout(op.timeout);
        onStatus('BODY_DETECTOR', 'PASS', 'DETECTOR_READY');
        return true;
      }
      try {return await Promise.race([work(), cancelPromise]);}
      catch (error) {
        if (live()) {
          const permission = ['NotAllowedError', 'SecurityError'].includes(error?.name);
          onStatus(permission ? 'CAMERA_PERMISSION' : op.phase, 'FAIL', permission ? 'CAMERA_DENIED' : 'CAMERA_START_FAILED');
          stop();
        }
        throw aborted();
      }
    }
    function resetTracking() {
      if (current) current.poseGeneration++;
      current?.capture?.resetTracking?.();
      onVisibility(false);
    }
    function diagnostics(now = Date.now()) {return {latestPoseAgeMs:lastPoseAt == null ? null : Math.max(0, now-lastPoseAt), moveNetFrameCount, arenaPoseFrameCount, lastVisibilityEvidence};}
    return {start, stop, resetTracking, dispose: disposeSession, diagnostics};
  }
  return Object.freeze({create, visible, visibilityEvidence, CORE_JOINTS, SUPPORT_JOINTS, CALIBRATION_CONFIDENCE_CAP});
});
