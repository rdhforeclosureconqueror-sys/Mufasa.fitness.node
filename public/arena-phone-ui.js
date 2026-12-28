(function (root) {
  'use strict';
  function mount({game, mark, send, evidence = () => {}}) {
    const doc = root.document, $ = id => doc.getElementById(id);
    const panel = $('arenaPhonePanel'), video = $('arenaCameraVideo'), overlay = $('arenaPoseOverlay');
    const voiceConfig = root.PocketPTArenaCoachRuntime?.voiceConfig?.() || {};
    mark?.('COACH_VOICE', voiceConfig.ok ? 'PASS' : 'FAIL', voiceConfig.ok ? 'ARENA_COACH_VOICE_CONFIGURED' : 'ARENA_COACH_VOICE_URL_MISSING');
    if (!panel || !root.PocketPTArenaPhoneFlow || !root.PocketPTArenaCamera || !root.PocketPTArenaPoseCalibration) return null;
    let scope = null, pointer = null, cameraOperation = 0, flow, previousState = null, liveMotion = null, challengeVoice = null;
    let challengeArmed = false, challengeEngine = null, challengeTimer = null, challengeCueTimers = [], latestPoseFrame = null, latestPoseConfidence = .4;
    let competitionAuthorized = false, manualVideo = false, competition = null;
    let manualTrack = null;
    const liveVideoReady = () => manualTrack?.readyState === 'live' && !manualTrack.muted;
    function renderVideoControls() {
      competition?.render(manualVideo && (flow.snapshot().state === 'VIDEO_READY' || (flow.snapshot().state === 'SUSPENDED' && competition?.hasAttempt)));
    }
    function bindManualTrack(track) {
      manualTrack?.removeEventListener?.('mute', renderVideoControls);
      manualTrack?.removeEventListener?.('unmute', renderVideoControls);
      manualTrack = track;
      manualTrack?.addEventListener?.('mute', renderVideoControls);
      manualTrack?.addEventListener?.('unmute', renderVideoControls);
    }
    let arenaSpeechTail = Promise.resolve();
    let lastRecordedBackendPurpose = null;
    const trace = {lastReadyTranscript:null, readyCommandMatched:false, readyHandlerEntered:false, beginReadyCaptureResult:null};
    function publishEvidence() {
      const cameraState = camera?.diagnostics?.() || {}, calibrationState = calibration?.diagnostics?.() || calibration?.snapshot?.() || {};
      const backendPurpose = root.CoachRuntime?.getState?.().lastBackendRequestPurpose || null;
      if (backendPurpose && backendPurpose !== lastRecordedBackendPurpose) {
        calibration?.recordEvent?.('BACKEND_REQUEST_ATTEMPTED', backendPurpose);
        lastRecordedBackendPurpose = backendPurpose;
      }
      evidence({...cameraState, ...calibrationState, calibrationStage:calibrationState.stage,
        lastReadyTranscript:trace.lastReadyTranscript, readyCommandMatched:trace.readyCommandMatched,
        readyHandlerEntered:trace.readyHandlerEntered, beginReadyCaptureResult:trace.beginReadyCaptureResult,
        lastBackendRequestPurpose:backendPurpose});
    }
    function queueArenaSpeech(text, source = 'arena-calibration', options = {}) {
      if (!text) return arenaSpeechTail;
      arenaSpeechTail = arenaSpeechTail.catch(() => {}).then(async () => {
        const runtime = root.CoachRuntime;
        if (!runtime?.speak) return {ok:false, reason:'coach_runtime_missing'};
        // Do not let CoachRuntime's speech_in_progress guard silently discard
        // state-transition cues. Wait for the current response to finish, then
        // deliver this Arena-owned cue in order.
        const waitStartedAt = Date.now();
        while (runtime.getState?.().activeSpeech) {
          if (Date.now() - waitStartedAt >= 10000) {
            mark?.('COACH_VOICE', 'FAIL', 'ARENA_SPEECH_DRAIN_TIMEOUT');
            return {ok:false, reason:'speech_drain_timeout'};
          }
          await new Promise(resolve => root.setTimeout(resolve, 50));
        }
        const result = await runtime.speak(text, source, {owner:'arena_voice_command', interruptible:false, timerNeutral:true, ...options});
        if (result?.ok === false) mark?.('COACH_VOICE', 'FAIL', `ARENA_SPEECH_${String(result.reason || 'FAILED').toUpperCase()}`);
        return result;
      });
      return arenaSpeechTail;
    }
    function ensureChallengeEngine() {
      if (challengeEngine) return challengeEngine;
      const api = root.PushUpChallenge;
      if (!api?.ExerciseSessionEngine || !root.ExerciseMetadata) return null;
      const profile = api.getPushUpProfile();
      const recorder = new api.PerformanceRecorder({profile});
      const repetitions = new api.RepetitionEventEngine();
      challengeEngine = new api.ExerciseSessionEngine({profile, recorder, repetitions});
      return challengeEngine;
    }
    function finishChallenge(reason = 'timer') {
      if (challengeTimer) root.clearTimeout(challengeTimer);
      challengeTimer = null;
      challengeCueTimers.forEach(timer => root.clearTimeout(timer));
      challengeCueTimers = [];
      if (challengeEngine?.state !== 'active') return null;
      const session = challengeEngine.finish();
      root.dispatchEvent?.(new CustomEvent('pocketpt:pushup-challenge-finished', {detail:{reason, session}}));
      return session;
    }
    function armChallengeTimeCues() {
      challengeCueTimers.forEach(timer => root.clearTimeout(timer));
      challengeCueTimers = [
        root.setTimeout(() => { if (challengeEngine?.state === 'active') queueArenaSpeech('Thirty seconds.', 'arena-timer'); }, 30000),
        root.setTimeout(() => { if (challengeEngine?.state === 'active') queueArenaSpeech('Ten seconds remaining.', 'arena-timer'); }, 50000)
      ];
    }
    const calibration = root.PocketPTArenaPoseCalibration.create({onChange: progress => {
      flow?.calibration(progress.stage, progress.reason, progress.failedStage);
      liveMotion?.setExerciseCalibration(progress.calibrated);
      const cue = {
        WAIT_TOP_READY:'Get into your top push-up position. Say ready when you are ready.',
        WAIT_BOTTOM_READY:'Top position captured. Lower into your bottom position. Say ready when you are ready.',
        WAIT_TOP_CONFIRM_READY:'Bottom position captured. Return to your top position. Say ready when you are ready.',
        CALIBRATED:'Top and bottom captured. When you are ready, say start.',
        NEEDS_RETRY:"Didn't get it. Say reset to return to the ready position."
      }[progress.stage];
      if (cue) queueArenaSpeech(cue, 'arena-calibration', {owner:'avatar_calibration'});
      challengeArmed = progress.stage === 'CALIBRATED';
    }});
    const camera = root.PocketPTArenaCamera.create({root, video,
      onVisibility: visible => {if (!manualVideo) flow?.visibility(visible);}, onStatus: mark,
      onPose(frame, confidence, posePacket, observationTiming) {
        if (manualVideo) {competition?.observePose(posePacket, observationTiming); return;}
        drawPose(posePacket, frame, confidence);
        if (frame) {
          latestPoseFrame = frame; latestPoseConfidence = Number.isFinite(confidence) ? confidence : .4;
          if (['CAPTURE_TOP','CAPTURE_BOTTOM','CONFIRM_TOP'].includes(calibration.snapshot().stage)) markReset('FRESH_POSE_REACQUIRED', 'PASS');
          const evaluation = calibration.evaluate?.(frame, latestPoseConfidence);
          updatePoseStatus(evaluation);
        }
        const motionState = liveMotion?.diagnostics?.() || {};
        if (!flow?.snapshot().previewOnly && (motionState.calibrationReady || motionState.requireRestBase === false)) calibration.observe(frame, confidence);
        liveMotion?.observe(posePacket);
        publishEvidence();
        if (challengeEngine?.state === 'active' && frame) {
          const result = challengeEngine.observe(frame);
          const rep = result?.legacyEvent?.index;
          if (Number.isInteger(rep) && rep > 0 && rep % 5 === 0) queueArenaSpeech(String(rep), 'arena-rep');
        }
      },
      onFailure: () => flow?.cameraError(),
      onDevices(devices, selected) {
        $('arenaCameraSelect').replaceChildren(...devices.map(device => {
          const option = doc.createElement('option'); option.value = device.id; option.textContent = device.label; option.selected = device.id === selected; return option;
        }));
        $('arenaCameraChoice').hidden = devices.length < 2;
      }
    });
    function issueLabels(evaluation) {
      if (!evaluation?.usable) return evaluation?.missing?.length ? [`clearer ${evaluation.missing.join(', ')}`] : ['clearer body view'];
      const checks = evaluation.checks || {}, issues = [];
      if (evaluation.stage === 'CAPTURE_BOTTOM') {
        if (checks.elbowDepth === false) issues.push('lower elbow a little more');
        if (checks.bodyLine === false) issues.push('align shoulder · hip · ankle');
        return issues;
      }
      if (checks.elbowExtension === false) issues.push('straighten arm a little more');
      if (checks.shoulderStack === false) issues.push('set arm/shoulder closer to 90°');
      if (checks.bodyLine === false) issues.push('align shoulder · hip · ankle');
      return issues;
    }
    function angleSummary(evaluation) {
      const angles = evaluation?.angles;
      if (!angles) return '';
      return `elbow ${Math.round(angles.elbow)}° · shoulder ${Math.round(angles.shoulder)}° · body ${Math.round(angles.body)}°`;
    }
    function updatePoseStatus(evaluation) {
      const status = $('arenaBodyStatus');
      if (!status || !evaluation) return;
      const stage = evaluation.stage;
      const active = ['CAPTURE_TOP','CAPTURE_BOTTOM','CONFIRM_TOP'].includes(stage);
      if (!active) return;
      const issues = issueLabels(evaluation);
      const label = stage === 'CAPTURE_BOTTOM' ? 'BOTTOM' : 'TOP';
      if (evaluation.usable && evaluation.allPass) {
        status.textContent = `${label} ✓ ${angleSummary(evaluation)} · hold steady · snap`;
        status.dataset.visible = 'true'; status.dataset.form = 'pass';
      } else {
        status.textContent = `Adjust ${label}: ${issues.join(' · ') || 'hold a clear side view'}${evaluation.usable ? ` · ${angleSummary(evaluation)}` : ''}`;
        status.dataset.visible = 'false'; status.dataset.form = 'fail';
      }
    }
    function drawPose(packet, frame, confidence) {
      const context = overlay?.getContext?.('2d');
      if (!context) return;
      const displayWidth = Math.max(1, Math.round(overlay.clientWidth || video.clientWidth || video.videoWidth || 1));
      const displayHeight = Math.max(1, Math.round(overlay.clientHeight || video.clientHeight || video.videoHeight || 1));
      const dpr = Math.max(1, Math.min(3, Number(root.devicePixelRatio) || 1));
      const pixelWidth = Math.max(1, Math.round(displayWidth * dpr)), pixelHeight = Math.max(1, Math.round(displayHeight * dpr));
      if (overlay.width !== pixelWidth) overlay.width = pixelWidth;
      if (overlay.height !== pixelHeight) overlay.height = pixelHeight;
      context.setTransform?.(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, displayWidth, displayHeight);
      if (!packet?.keypoints?.length || !video.videoWidth || !video.videoHeight) return;

      const sourceWidth = Number(packet?.video?.width || video.videoWidth), sourceHeight = Number(packet?.video?.height || video.videoHeight);
      const scale = Math.min(displayWidth / sourceWidth, displayHeight / sourceHeight);
      const renderedWidth = sourceWidth * scale, renderedHeight = sourceHeight * scale;
      const offsetX = (displayWidth - renderedWidth) / 2, offsetY = (displayHeight - renderedHeight) / 2;
      const mirrored = String(video.style?.transform || '').includes('scaleX(-1)');
      const map = point => {
        const rawX = offsetX + Number(point.x) * scale;
        return {x: mirrored ? displayWidth - rawX : rawX, y: offsetY + Number(point.y) * scale};
      };
      const points = Object.fromEntries((packet.keypoints || []).filter(point => Number(point.score) >= .12)
        .map(point => [point.name || point.part, {...point, ...map(point)}]));
      const links = [['left_shoulder','right_shoulder'],['left_shoulder','left_elbow'],['left_elbow','left_wrist'],['right_shoulder','right_elbow'],['right_elbow','right_wrist'],['left_shoulder','left_hip'],['right_shoulder','right_hip'],['left_hip','right_hip'],['left_hip','left_knee'],['left_knee','left_ankle'],['right_hip','right_knee'],['right_knee','right_ankle']];
      const evaluation = frame ? calibration.evaluate(frame, confidence) : null;
      const selected = evaluation?.side;
      const stage = evaluation?.stage;
      const checks = evaluation?.checks || {};
      const GREEN = '#4ee19a', RED = '#ff5d73';
      const confidenceGood = point => Number(point?.score || 0) >= confidence;
      function formPassForLink(a, b) {
        if (!confidenceGood(points[a]) || !confidenceGood(points[b])) return false;
        if (!selected || !stage) return true;
        const side = a.startsWith('left_') || b.startsWith('left_') ? 'left' : (a.startsWith('right_') || b.startsWith('right_') ? 'right' : null);
        if (side && side !== selected) return true;
        const arm = /_(shoulder|elbow|wrist)$/.test(a) && /_(shoulder|elbow|wrist)$/.test(b);
        const body = /_(shoulder|hip|knee|ankle)$/.test(a) && /_(shoulder|hip|knee|ankle)$/.test(b) && !arm;
        if (arm) return stage === 'CAPTURE_BOTTOM' ? checks.elbowDepth !== false : checks.elbowExtension !== false && checks.shoulderStack !== false;
        if (body) return checks.bodyLine !== false;
        return true;
      }
      context.lineCap = 'round'; context.lineJoin = 'round'; context.lineWidth = Math.max(3, displayWidth / 120);
      for (const [a,b] of links) {
        if (!points[a] || !points[b]) continue;
        context.strokeStyle = formPassForLink(a,b) ? GREEN : RED;
        context.beginPath(); context.moveTo(points[a].x,points[a].y); context.lineTo(points[b].x,points[b].y); context.stroke();
      }
      for (const [name, point] of Object.entries(points)) {
        let pass = confidenceGood(point);
        if (selected && name.startsWith(`${selected}_`)) {
          if (['elbow','wrist'].some(joint => name.endsWith(`_${joint}`))) pass = pass && (stage === 'CAPTURE_BOTTOM' ? checks.elbowDepth !== false : checks.elbowExtension !== false && checks.shoulderStack !== false);
          if (['hip','knee','ankle'].some(joint => name.endsWith(`_${joint}`))) pass = pass && checks.bodyLine !== false;
          if (name.endsWith('_shoulder')) pass = pass && (stage === 'CAPTURE_BOTTOM' ? checks.bodyLine !== false : checks.shoulderStack !== false && checks.bodyLine !== false);
        }
        context.fillStyle = pass ? GREEN : RED;
        context.beginPath(); context.arc(point.x,point.y,Math.max(4,displayWidth/95),0,Math.PI*2); context.fill();
      }
      updatePoseStatus(evaluation);
    }
    function stopCamera({temporary=false}={}) {
      cameraOperation++;
      root.__POCKETPT_ARENA_EXERCISE_VOICE__ = false;
      if (manualVideo) {
        bindManualTrack(null);
        camera.dispose();
        if (temporary) competition?.suspend();
        else competition?.stop();
      } else {
        liveMotion?.release('CAMERA_STOPPED');
        camera.stop();
        calibration.reset();
      }
      $('arenaCameraChoice').hidden = true;
    }
    function releasePointer() {
      const held = pointer; pointer = null;
      if (held?.element.hasPointerCapture?.(held.id)) held.element.releasePointerCapture(held.id);
      const knob = $('arenaJoystickKnob'); if (knob) knob.style.transform = 'translate3d(0,0,0)';
      flow.release();
    }
    function joystickVector(event) {
      const joystick = $('arenaJoystick'), rect = joystick.getBoundingClientRect();
      const radius = Math.max(1, Math.min(rect.width, rect.height) / 2);
      let x = (event.clientX - (rect.left + rect.width / 2)) / radius;
      let y = (event.clientY - (rect.top + rect.height / 2)) / radius;
      const magnitude = Math.hypot(x, y);
      if (magnitude > 1) { x /= magnitude; y /= magnitude; }
      return {x, y};
    }
    function applyJoystick(event) {
      const vector = joystickVector(event), radiusPx = 42;
      $('arenaJoystickKnob').style.transform = `translate3d(${(vector.x * radiusPx).toFixed(1)}px, ${(vector.y * radiusPx).toFixed(1)}px, 0)`;
      return flow.moveVector(vector.x, vector.y);
    }
    function render(state) {
      panel.hidden = ['CONNECTING', 'CLOSED'].includes(state.state);
      $('arenaPhoneTitle').textContent = state.title;
      $('arenaPhoneMessage').textContent = state.description;
      $('arenaGoToMat').disabled = !state.canApproach;
      $('arenaGoToMat').hidden = !['GYM', 'LEGACY', 'NEGOTIATING'].includes(state.state);
      $('arenaThumbControls').hidden = !state.canMove;
      $('arenaStopApproach').hidden = state.state !== 'APPROACHING';
      $('arenaSetupCamera').hidden = !state.canSetup;
      $('arenaSetupCamera').textContent = state.state === 'INTRO' ? 'Set up my camera' : 'Check my camera';
      $('arenaEnableCamera').hidden = !state.canEnableCamera;
      $('arenaEnableCamera').textContent = state.state === 'CAMERA_ERROR' ? 'Retry camera' : 'Enable camera';
      $('arenaRestartCalibration').hidden = !state.canRestartCalibration;
      $('arenaReturnToGym').hidden = ['CONNECTING', 'CLOSED', 'GYM', 'LEGACY', 'NEGOTIATING', 'APPROACHING'].includes(state.state);
      $('arenaReturnToGym').disabled = state.state === 'RETURNING';
      $('arenaRepeatBriefing').hidden = state.state !== 'INTRO';
      const preservedAttempt = manualVideo && state.state === 'SUSPENDED' && competition?.hasAttempt;
      $('arenaCameraStage').hidden = !(state.cameraView || preservedAttempt);
      $('arenaBodyStatus').hidden = manualVideo;
      competition?.render(manualVideo && (state.state === 'VIDEO_READY' || preservedAttempt));
      if (game.style) game.style.visibility = state.challengeIsolation ? 'hidden' : '';
      game.inert = !['CONNECTING', 'GYM', 'LEGACY', 'NEGOTIATING'].includes(state.state);
      $('arenaCameraSelect').disabled = !['VIDEO_READY', 'CAMERA_POSITIONING', 'BODY_VISIBLE', 'CALIBRATING_TOP', 'CALIBRATING_BOTTOM', 'CONFIRMING_TOP', 'CALIBRATED', 'CALIBRATION_RETRY'].includes(state.state);
      $('arenaWalkMode').disabled = !state.canMove;
      $('arenaRunMode').disabled = !state.canMove;
      $('arenaWalkMode').dataset.selected = String(state.movementMode === 'WALK');
      $('arenaRunMode').dataset.selected = String(state.movementMode === 'RUN');
      $('arenaWalkMode').ariaPressed = String(state.movementMode === 'WALK');
      $('arenaRunMode').ariaPressed = String(state.movementMode === 'RUN');
      $('arenaLocomotionModeStatus').textContent = state.movementMode === 'RUN' ? 'Run mode' : 'Walk mode';
      $('arenaThrillerAction').hidden = !state.canMove;
      $('arenaThrillerAction').disabled = !state.canMove;
      const cameraStatus = {
        BODY_VISIBLE: 'Side-view core found · shoulder · elbow · wrist · hip · green = usable',
        CALIBRATING_TOP: 'TOP: get mostly green · hold briefly · snap',
        CALIBRATING_BOTTOM: 'BOTTOM: lower · get mostly green · hold briefly · snap',
        CONFIRMING_TOP: 'Back to TOP · hold briefly · snap',
        CALIBRATED: 'TOP ✓ · BOTTOM ✓ · calibration complete',
        CALIBRATION_RETRY: "Didn't get it · rest for a second · captured poses are kept when possible"
      }[state.state];
      $('arenaBodyStatus').textContent = cameraStatus || 'Waiting for one clear side view · shoulder · elbow · wrist · hip';
      $('arenaBodyStatus').dataset.visible = String(Boolean(cameraStatus) && state.state !== 'CALIBRATION_RETRY');
      $('arenaBodyStatus').dataset.form = state.state === 'CALIBRATED' ? 'pass' : 'neutral';
      if (pointer && !state.canMove) releasePointer();
      if (state.state === 'INTRO' && doc.activeElement === $('arenaStopApproach')) $('arenaSetupCamera').focus();
      if (state.state === 'GYM' && previousState === 'RETURNING' && panel.contains(doc.activeElement)) $('arenaGoToMat').focus();
      previousState = state.state;
    }
    flow = root.PocketPTArenaPhoneFlow.create({send, mark, onChange: render, stopCamera});
    function markReset(stage, state = 'RUNNING', detail = stage) {
      mark?.('POSE_RESET_RECOVERY', state, detail);
    }
    function ensureArenaListening(reason = 'reset') {
      const runtime = root.CoachRuntime;
      if (!runtime?.startListening) {
        mark?.('COACH_VOICE', 'FAIL', `ARENA_${reason.toUpperCase()}_LISTENER_UNAVAILABLE`);
        return false;
      }
      const before = runtime.getState?.() || {};
      const startResult = before.listening ? {ok:true, listening:true, alreadyActive:true} : runtime.startListening();
      const after = runtime.getState?.() || {};
      // "listening" is intent; lastMicError is the evidence that recognition
      // actually failed to start/restart. Do not report PASS from the flag alone.
      const listening = Boolean(after.listening && startResult?.ok !== false && !after.lastMicError);
      mark?.('COACH_VOICE', listening ? 'PASS' : 'FAIL', listening
        ? `ARENA_${reason.toUpperCase()}_LISTENER_ACTIVE`
        : `ARENA_${reason.toUpperCase()}_LISTENER_FAILED_${String(after.lastMicError || startResult?.reason || 'unknown').toUpperCase()}`);
      return listening;
    }
    function restartPoseCapture({restartCamera = false, source = 'unknown'} = {}) {
      challengeArmed = false;
      markReset(`RESET_HANDLER_ENTERED_${source.toUpperCase()}`);
      latestPoseFrame = null;
      // A calibration reset is not a camera/tracker reset. Keeping the active
      // MoveNet lock avoids manufacturing BODY_VISIBILITY loss and side churn.
      // Camera replacement still owns an explicit tracking reset below.
      markReset('TRACKING_PRESERVED');
      calibration.reset();
      markReset('CALIBRATION_RESET');
      if (restartCamera) {
        stopCamera();
        flow.setup();
        markReset('CAMERA_RESTART_REQUESTED');
        return enableCamera();
      }
      if (!flow.snapshot().previewOnly) {
        calibration.start();
        markReset(`CALIBRATION_WAITING_${calibration.snapshot().stage}`);
      }
      ensureArenaListening('reset');
      markReset('WAITING_FOR_FRESH_POSE', 'WAITING');
      return true;
    }
    async function handleArenaVoiceCommand(command) {
      if (manualVideo) return true;
      const words = String(command || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim();
      if (['reset','restart','start over','restart everything'].includes(words)) {
        calibration.recordEvent?.('RESET_RECEIVED');
        markReset(`RESET_COMMAND_MATCHED_${words.replace(/ /g, '_').toUpperCase()}`);
        // Reset state before speaking. Waiting for TTS first can leave the Arena
        // stranded in NEEDS_RETRY if speech/backend delivery stalls.
        const restarted = restartPoseCapture({restartCamera:false, source:'voice'});
        await queueArenaSpeech('Reset complete. Get into your top push-up position and say ready when you are ready.', 'arena-command');
        ensureArenaListening('post_reset_speech');
        return restarted;
      }
      if (['ready','i am ready','im ready'].includes(words)) {
        calibration.recordEvent?.(calibration.diagnostics?.().attemptTrace?.some(item => item.event === 'CALIBRATION_RESET') ? 'READY_RECEIVED_AFTER_RESET' : 'READY_RECEIVED');
        trace.lastReadyTranscript = String(command || ''); trace.readyCommandMatched = true; trace.readyHandlerEntered = true; publishEvidence();
        challengeArmed = false;
        if (!flow.snapshot().cameraView) {
          if (flow.setup()) await enableCamera();
        }
        const before = calibration.snapshot().stage;
        if (!['WAIT_TOP_READY','WAIT_BOTTOM_READY','WAIT_TOP_CONFIRM_READY'].includes(before)) {
          await queueArenaSpeech('I am not waiting for a position right now. Say reset to restart calibration.', 'arena-command');
          return true;
        }
        // Commit the command transition immediately. TTS is feedback, not the
        // authority for whether READY takes effect.
        const began = Boolean(calibration.beginReadyCapture?.()); trace.beginReadyCaptureResult = began; publishEvidence();
        calibration.recordEvent?.('READY_HANDLED_LOCALLY', began ? calibration.snapshot().stage : before);
        if (!began) {
          markReset(`READY_COMMAND_REJECTED_${before}`, 'FAIL');
          return true;
        }
        markReset(`READY_COMMAND_ACCEPTED_${before}`, 'PASS');
        markReset(`READY_CAPTURE_STARTED_${calibration.snapshot().stage}`, 'PASS');
        publishEvidence();
        queueArenaSpeech('Capturing position. Three. Two. One.', 'arena-command')
          .finally(() => ensureArenaListening('post_ready_speech'));
        return true;
      }
      if (['capture','capture top','top capture'].includes(words)) {
        const result = calibration.manualCapture?.(latestPoseFrame, Math.min(.4, latestPoseConfidence || .4), 'TOP') || {ok:false, reason:'CAPTURE_UNAVAILABLE'};
        const confirming = result.captured === 'TOP_CONFIRM';
        await queueArenaSpeech(result.ok ? (confirming ? 'Capture top successful. Calibration complete. When you are ready, say start.' : 'Capture top successful. Lower into your bottom position, then say capture bottom.') : `Capture top failed. ${result.reason === 'REQUIRED_JOINTS_MISSING' || result.reason === 'NO_FRESH_POSE' ? 'I need a fresh shoulder, elbow, wrist, and hip on one side.' : 'Hold your top position and try capture top again.'}`, 'arena-command');
        return true;
      }
      if (['capture bottom','bottom capture'].includes(words)) {
        const result = calibration.manualCapture?.(latestPoseFrame, Math.min(.4, latestPoseConfidence || .4), 'BOTTOM') || {ok:false, reason:'CAPTURE_UNAVAILABLE'};
        await queueArenaSpeech(result.ok ? 'Capture bottom successful. Return to your top position, then say capture top.' : `Capture bottom failed. ${result.reason === 'TOP_REQUIRED' ? 'Capture top first.' : result.reason === 'REQUIRED_JOINTS_MISSING' || result.reason === 'NO_FRESH_POSE' ? 'I need a fresh shoulder, elbow, wrist, and hip on one side.' : 'Hold your bottom position and try capture bottom again.'}`, 'arena-command');
        return true;
      }
      if (['start','go','begin'].includes(words)) {
        if (!challengeArmed) {
          markReset('START_COMMAND_REJECTED_NOT_CALIBRATED', 'FAIL');
          queueArenaSpeech('The challenge is not calibrated yet. Finish top and bottom capture first.', 'arena-command')
            .finally(() => ensureArenaListening('post_start_rejection'));
          return true;
        }
        markReset('START_COMMAND_ACCEPTED', 'PASS');
        await queueArenaSpeech('Three. Two. One. Go.', 'arena-command');
        const engine = ensureChallengeEngine();
        if (!engine) {
          markReset('START_COMMAND_REJECTED_ENGINE_UNAVAILABLE', 'FAIL');
          await queueArenaSpeech('The challenge engine is not ready. Say reset and try again.', 'arena-command');
          return true;
        }
        engine.start('challenge', {requiredViewEstablished:true});
        armChallengeTimeCues();
        challengeTimer = root.setTimeout(() => finishChallenge('sixty-second-timer'), 60000);
        root.dispatchEvent?.(new CustomEvent('pocketpt:pushup-start-requested', {detail:{source:'voice', authoritativeOwner:'ExerciseSessionEngine'}}));
        return true;
      }
      if (words === 'stop') {
        if (challengeEngine?.state === 'active') finishChallenge('voice-stop');
        return true;
      }
      return false;
    }
    liveMotion = root.PocketPTArenaLiveMotion?.create({send: (event, payload) => flow.liveMocap(event, payload), mark, requireRestBase:false,
      onRestReady: () => {if (!flow.snapshot().previewOnly && calibration.snapshot().stage === 'IDLE') calibration.start();}});
    mark('MIRROR_MOTION_INPUT', liveMotion ? 'WAITING' : 'FAIL', liveMotion ? 'MIRROR_INPUT_WAITING' : 'MIRROR_RUNTIME_MISSING');
    challengeVoice = root.PocketPTArenaCoachRuntime?.installCommandHandler?.(handleArenaVoiceCommand) || null;
    render(flow.snapshot());
    async function enableCamera(deviceId = '') {
      if (deviceId) {stopCamera(); flow.cameraError();}
      if (!flow.cameraStarting()) return;
      $('arenaReturnToGym').focus();
      const generation = ++cameraOperation;
      try {
        if (manualVideo) {
          await camera.start(deviceId, {independentTracking:true});
          if (generation === cameraOperation) {
            bindManualTrack(video.srcObject?.getVideoTracks()[0]);
            flow.cameraActive(true);
            $('arenaStartVideo').focus();
          }
          return;
        }
        root.__POCKETPT_ARENA_EXERCISE_VOICE__ = true;
        await liveMotion?.activateVoice?.();
        // Arena commands must remain audible hands-free during floor setup.
        // The legacy Mirror Motion calibration acquired exclusive speech by
        // stopping recognition; resume recognition immediately for this direct
        // TOP/BOTTOM calibration flow.
        if (!root.CoachRuntime?.getState?.().listening) root.CoachRuntime?.startListening?.();
        await camera.start(deviceId);
        if (generation === cameraOperation) {
          flow.cameraActive();
          ensureArenaListening('camera_ready');
          mark?.('COACH_VOICE', 'RUNNING', 'ARENA_CAMERA_READY_CUE');
          if (!flow.snapshot().previewOnly && calibration.snapshot().stage === 'IDLE') calibration.start();
          const cueResult = await queueArenaSpeech('Set the phone to a clear side view so I can see your shoulder, elbow, wrist, and hip. Get into your top push-up position and say ready when you are ready.', 'arena-camera-ready', {owner:'arena_voice_command'});
          if (cueResult?.ok === false) mark?.('COACH_VOICE', 'FAIL', 'ARENA_CAMERA_READY_CUE_FAILED');
          else mark?.('COACH_VOICE', 'PASS', 'ARENA_CAMERA_READY_CUE_SPOKEN');
          // Speech synthesis can pause recognition on iOS. Re-arm the READY listener
          // after the audible setup cue finishes so the next owner utterance is captured.
          ensureArenaListening('camera_ready_after_cue');
        }
      }
      catch (_) {root.__POCKETPT_ARENA_EXERCISE_VOICE__ = false; if (generation === cameraOperation) flow.cameraError();}
    }
    $('arenaGoToMat').addEventListener('click', () => {if (flow.approach()) $('arenaStopApproach').focus();});
    $('arenaStopApproach').addEventListener('click', () => {flow.cancelApproach(); $('arenaGoToMat').focus();});
    $('arenaSetupCamera').addEventListener('click', () => {
      const state = flow.snapshot();
      if (state.canSetup) manualVideo = competitionAuthorized && state.state === 'INTRO';
      if (flow.setup(manualVideo)) $('arenaEnableCamera').focus();
    });
    $('arenaEnableCamera').addEventListener('click', () => enableCamera());
    $('arenaRestartCalibration').addEventListener('click', () => {
      if (!flow.snapshot().canRestartCalibration) return;
      // Match voice RESET semantics: restart calibration without destroying a
      // healthy MoveNet/side-tracker session. Camera replacement/orientation
      // changes remain the owners of camera.resetTracking().
      if (!calibration.retry?.()) calibration.start();
      ensureArenaListening('restart_button');
      $('arenaReturnToGym').focus();
    });
    $('arenaReturnToGym').addEventListener('click', () => {if (flow.returnToGym()) (flow.snapshot().state === 'RETURNING' ? $('arenaPhoneMessage') : $('arenaSetupCamera')).focus();});
    $('arenaCameraSelect').addEventListener('change', () => enableCamera($('arenaCameraSelect').value));
    $('arenaRepeatBriefing').addEventListener('click', () => $('arenaPhoneMessage').focus());
    $('arenaWalkMode').addEventListener('click', () => flow.setLocomotionMode('WALK'));
    $('arenaRunMode').addEventListener('click', () => flow.setLocomotionMode('RUN'));
    $('arenaThrillerAction').addEventListener('click', () => {releasePointer(); flow.playAction('ThrillerPart1');});
    const joystick = $('arenaJoystick');
    const keyDirections = {ArrowLeft: 'MOVE_LEFT', ArrowRight: 'MOVE_RIGHT', ArrowUp: 'MOVE_FORWARD', ArrowDown: 'MOVE_BACKWARD'};
    joystick.addEventListener('pointerdown', event => {
      if (pointer || event.button !== 0 || !flow.snapshot().canMove) return;
      event.preventDefault(); pointer = {id: event.pointerId, element: joystick};
      try {joystick.setPointerCapture(event.pointerId);} catch (_) {releasePointer(); return;}
      applyJoystick(event);
    });
    joystick.addEventListener('pointermove', event => {if (pointer?.id === event.pointerId) {event.preventDefault(); applyJoystick(event);}});
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) joystick.addEventListener(name, event => {if (pointer?.id === event.pointerId) releasePointer();});
    joystick.addEventListener('keydown', event => {
      const action = keyDirections[event.key]; if (!action || event.repeat) return;
      event.preventDefault(); flow.hold(action);
    });
    joystick.addEventListener('keyup', event => {if (keyDirections[event.key]) {event.preventDefault(); flow.release();}});
    root.addEventListener('blur', releasePointer);
    function resetOrientation() {
      if (manualVideo) competition?.clearPose();
    }
    video.addEventListener('resize', resetOrientation);
    root.addEventListener('orientationchange', () => {
      releasePointer();
      camera.resetTracking();
      if (manualVideo) resetOrientation();
      else calibration.invalidate();
    });
    return {
      enableVideoCompetition(sessionId, counterEnabled=false) {
        if (competitionAuthorized || !root.PushUpVideoCompetition || !root.PocketPTArenaVideoCompetition) return;
        competition = root.PocketPTArenaVideoCompetition.mount({video, overlay, canStart:liveVideoReady, sessionId, counterEnabled});
        competitionAuthorized = true;
      },
      connect() {if (!scope) {scope = root.crypto.randomUUID(); flow.connect(scope);}},
      accept: data => flow.accept(data),
      // Test/diagnostic seam: invoke the exact local command handler used by
      // speech recognition without routing through coach chat or TTS.
      voice: command => handleArenaVoiceCommand(command),
      stopMovement: releasePointer,
      suspend() {releasePointer(); flow.suspend();},
      reset() {releasePointer(); scope = null; flow.reset();},
      close() {releasePointer(); finishChallenge('arena-close'); challengeVoice?.dispose?.(); liveMotion?.reset(); scope = null; flow.close(); camera.dispose?.();}
    };
  }
  root.PocketPTArenaPhoneUI = Object.freeze({mount});
})(window);
