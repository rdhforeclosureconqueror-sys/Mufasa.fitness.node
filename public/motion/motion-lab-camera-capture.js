(() => {
  "use strict";
  const get = id => document.getElementById(id);
  const select = get("workoutDemoMovement");
  const video = get("cameraCaptureVideo");
  const start = get("cameraCaptureStart");
  const record = get("cameraCaptureRecord");
  const finish = get("cameraCaptureFinish");
  const cancel = get("cameraCaptureCancel");
  const restore = get("cameraCaptureRestore");
  const status = get("cameraCaptureStatus");
  const activeSession = () => window.PocketPTMotionLabPoseEditor?.getActiveSession?.();
  const draftApi = () => window.PocketPTMotionLabCameraDraft;
  const draftStore = () => window.PocketPTMotionLabAuthoringDraftStore;
  let run = null;
  let restoring = false;
  let dependencies;

  function update() {
    start.disabled = Boolean(run) || restoring || !select.value;
    record.disabled = !run?.canRecord || Boolean(run?.capture?.recording);
    finish.disabled = !run?.capture?.recording;
    cancel.disabled = !run;
    restore.disabled = Boolean(run) || restoring || !select.value;
  }

  function note(text) {
    if (status.textContent !== text) status.textContent = text;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = () => { script.remove(); reject(Error("Camera tools could not load. Try opening Motion Lab again.")); };
      document.head.append(script);
    });
  }

  function ensureDependencies() {
    if (!dependencies) {
      dependencies = (async () => {
        if (!window.RuntimeState) await loadScript("/runtime-state.js");
        if (!window.__ensurePoseRuntime) window.RuntimeState.initHeadRuntime({ initialScripts: [] });
        if (!window.PoseRuntime) await loadScript("/pose-runtime.js");
        if (!window.PocketPTNormalizedPose) {
          await loadScript("/dev/motion-lab-assets/pose-observation-v2.js");
          await loadScript("/dev/motion-lab-assets/normalized-pose.js");
        }
        if (!window.PocketPTAvaturnLivePoseSolver) await loadScript("/dev/motion-lab-assets/avaturn-live-pose-solver.js");
        if (!window.PocketPTPoseStability) await loadScript("/pose-stability-engine.js");
        if (!draftApi()) await loadScript("/dev/motion-lab-assets/motion-lab-camera-draft.js");
      })().catch(error => { dependencies = null; throw error; });
    }
    return dependencies;
  }

  function close(current = run) {
    if (!current || run !== current) return;
    run = null;
    clearTimeout(current.timer);
    clearTimeout(current.watchdog);
    current.loop?.stop();
    current.detector?.dispose?.();
    current.stream?.getTracks().forEach(track => track.stop());
    current.capture?.dispose();
    video.srcObject = null;
    video.hidden = true;
    update();
  }

  function currentMovement() {
    return { id: select.value, label: select.selectedOptions[0]?.textContent.replace(/ \(published\)$/, "") || select.value };
  }

  async function loadDraft(movement, clip) {
    const contract = draftApi().contractFor(movement.id, movement.label, clip);
    const result = await window.MotionLabRuntime.loadMotionSpec(contract);
    if (result?.status !== "ready") throw Error("The camera draft could not load on the workout avatar.");
    window.dispatchEvent(new Event("motion-lab:camera-draft-loaded"));
  }

  async function finishTake(current) {
    if (run !== current) return;
    try {
      const clip = current.capture.finish();
      close(current);
      await loadDraft(current.movement, clip);
      const estimated = current.capture.predictedSamples;
      note(estimated ? "Camera draft loaded with brief tracking estimates. Review the take and adjust it in the Pose Editor."
        : "Camera draft loaded. Press Play to review it or use the Pose Editor to adjust and save it.");
    } catch (error) {
      close(current);
      note(error.message);
    }
  }

  function onPose(current, { poseObservation, posePacket }) {
    if (run !== current) return;
    if (activeSession() !== current.session || current.session.state !== "running" ||
        current.session.avatar !== current.capture.avatar || current.session.action) {
      close(current);
      note("Camera stopped because the avatar or motion changed.");
      return;
    }
    const frame = window.PocketPTNormalizedPose.fromPosePacket(poseObservation || posePacket, { cameraFacing: "user" });
    const result = current.capture.observe(frame, performance.now());
    current.canRecord = result === "ready";
    if (result === "finished") return void finishTake(current);
    if (result === "gap") {
      close(current);
      note("Tracking dropped during the take. Start a new take with both arms and legs visible.");
      return;
    }
    if (result === "tracking_lost") note("Keep both arms and legs in view. Step back or improve the lighting.");
    else if (result === "coasting") note("Estimating a brief tracking gap. Keep moving naturally.");
    else if (result === "calibrating") note("Stand facing the camera and hold still to calibrate.");
    else if (result === "ready") note("Ready. Start the take and perform one repetition.");
    else note("Recording your movement…");
    update();
  }

  start.addEventListener("click", async () => {
    if (run || restoring) return;
    const session = activeSession();
    if (session?.state !== "running") return note("Initialize Runtime and start a session first.");
    const current = { session, movement: currentMovement() };
    run = current;
    update();
    note("Starting your camera and MoveNet…");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: { ideal: "user" }, width: { ideal: 640 }, height: { ideal: 480 } }
      });
      if (run !== current) { stream.getTracks().forEach(track => track.stop()); return; }
      current.stream = stream;
      video.srcObject = stream;
      video.hidden = false;
      await video.play();
      await ensureDependencies();
      if (run !== current) return;
      const avatar = await window.MotionLabRuntime.loadWorkoutCoach();
      if (run !== current) return;
      if (avatar?.status !== "ready" || activeSession() !== session) throw Error("The workout avatar could not load.");
      window.MotionLabRuntime.unloadAnimation();
      current.capture = new (draftApi().Capture)(session.THREE, session.avatar);
      const detector = await window.PoseRuntime.initMoveNetDetector({ mobileDevice: true });
      if (run !== current) { detector.dispose?.(); return; }
      current.detector = detector;
      current.loop = window.PoseRuntime.startPoseLoop({
        detector, video, isRunning: () => run === current,
        onPoseFrame: detail => {
          clearTimeout(current.watchdog);
          if (run === current) current.watchdog = setTimeout(() => {
            close(current);
            note("Camera tracking timed out. Start a fresh take.");
          }, 5000);
          onPose(current, detail);
        },
        onError: () => { close(current); note("Camera tracking stopped. Try starting the camera again."); }
      });
      current.watchdog = setTimeout(() => {
        close(current);
        note("Camera tracking did not start. Try starting the camera again.");
      }, 8000);
      note("Stand facing the camera and hold still to calibrate.");
    } catch (error) {
      if (run !== current) return;
      close(current);
      note(error.name === "NotAllowedError" ? "Allow camera access in Safari and try again." : error.message);
    }
  });

  record.addEventListener("click", () => {
    if (!run?.canRecord || !run.capture.begin()) return;
    const current = run;
    current.timer = setTimeout(() => finishTake(current), draftApi().maxDuration * 1000);
    note("Recording your movement…");
    update();
  });
  finish.addEventListener("click", () => { if (run?.capture?.recording) finishTake(run); });
  cancel.addEventListener("click", () => { close(); note("Camera stopped."); });
  select.addEventListener("change", () => { close(); update(); });
  new MutationObserver(update).observe(select, { childList: true, subtree: true });
  get("loadWorkoutDemoPreset").addEventListener("click", () => close(), true);
  window.addEventListener("pagehide", () => close());
  document.addEventListener("visibilitychange", () => { if (document.hidden) close(); });

  restore.addEventListener("click", async () => {
    if (run || restoring) return;
    const session = activeSession();
    if (session?.state !== "running") return note("Initialize Runtime and start a session first.");
    const movement = currentMovement();
    restoring = true;
    update();
    try {
      await ensureDependencies();
      const saved = draftStore()?.readDraft(draftApi().captureId(movement.id));
      if (!saved) return note("There is no saved camera draft for this exercise.");
      if (movement.id !== select.value || activeSession() !== session) return;
      const avatar = await window.MotionLabRuntime.loadWorkoutCoach();
      if (avatar?.status !== "ready") throw Error("The workout avatar could not load.");
      if (movement.id !== select.value || activeSession() !== session) return;
      await loadDraft(movement, session.THREE.AnimationClip.parse(saved.clip));
      const restored = draftStore().loadDraft();
      if (restored?.status !== "ready") throw Error("The saved camera draft could not be restored.");
      note("Saved camera draft loaded. Press Play or open a phase in the Pose Editor.");
    } catch (error) {
      note(error.message);
    } finally { restoring = false; update(); }
  });

  update();
})();
