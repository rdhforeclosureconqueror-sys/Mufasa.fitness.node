(() => {
  "use strict";

  const get = id => document.getElementById(id);
  const select = get("workoutDemoMovement");
  const record = get("recordWorkoutDemo");
  const confirm = get("confirmWorkoutDemo");
  const publish = get("publishWorkoutDemo");
  const preview = get("workoutDemoPreview");
  const preset = get("loadWorkoutDemoPreset");
  const status = get("workoutDemoStatus");
  const endpoint = "/api/dev/motion-lab/workout-demonstrations";
  const presets = { "coach-mini-squat": "loadCoachMiniSquat" };
  const movements = new Map();
  const currentMovement = () => movements.get(select.value);
  const presetFor = move => Object.hasOwn(presets, move?.approvedPreset) ? presets[move.approvedPreset] : null;
  const activeSession = () => window.PocketPTMotionLabPoseEditor?.getActiveSession?.();
  function matches(session, id) {
    const move = movements.get(id);
    const spec = session?.motionSpec;
    if (!session?.action || !session.sessionClip || !spec?.motionId ||
        session.avatarProfile?.avatarId !== "avaturn-personalized-candidate" ||
        session.motionDiagnostics?.motionId !== spec.motionId) return false;
    if (move?.draftExerciseId) {
      return spec.exerciseId === move.draftExerciseId && spec.generationMetadata?.generatedDraft === true;
    }
    return !!presetFor(move) && spec.motionId === id;
  }
  const selected = new Set((new URLSearchParams(location.search).get("workoutMovements") || "").split(",").filter(Boolean));
  let draft = null;
  let previewUrl = null;
  let busy = false;

  function update() {
    select.disabled = busy || !select.options.length;
    record.disabled = busy || !(presetFor(currentMovement()) || currentMovement()?.draftExerciseId);
    confirm.disabled = busy || !draft;
    publish.disabled = busy || !draft || !confirm.checked;
    preset.hidden = !presetFor(currentMovement()) && !currentMovement()?.draftExerciseId;
    preset.disabled = busy;
  }

  function clearDraft() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    preview.removeAttribute("src");
    preview.hidden = true;
    previewUrl = null;
    draft = null;
    confirm.checked = false;
  }

  async function initialize() {
    const result = await fetch(endpoint, { cache: "no-store" });
    if (!result.ok) throw Error("Reopen Motion Lab from Admin Home to verify publishing access.");
    const { movements: choices } = await result.json();
    for (const choice of choices) movements.set(choice.id, choice);
    const fromWorkout = choices.filter(move => selected.has(move.id));
    const other = choices.filter(move => !selected.has(move.id));
    for (const [label, choices] of [["From this workout", fromWorkout], ["Other movements", other]]) {
      if (!choices.length) continue;
      const group = document.createElement("optgroup");
      group.label = label;
      for (const choice of choices) group.append(new Option(choice.draftExerciseId ? choice.name + " (metadata draft)" : choice.name, choice.id));
      select.append(group);
    }
    update();
  }

  async function capture(session) {
    const types = ["video/mp4", "video/webm;codecs=vp8", "video/webm"];
    const mimeType = types.find(type => window.MediaRecorder?.isTypeSupported(type));
    const { action, renderer, scene, camera, sessionClip } = session;
    const duration = sessionClip.duration;
    if (!mimeType || !HTMLCanvasElement.prototype.captureStream) throw Error("Use a browser with Motion Lab video recording support.");
    if (!Number.isFinite(duration) || duration <= 0 || duration > 15) throw Error("Load a motion up to 15 seconds long before recording.");

    const source = renderer.domElement;
    const canvas = document.createElement("canvas");
    const scale = 640 / Math.max(source.width, source.height);
    canvas.width = Math.max(2, 2 * Math.round(scale * source.width / 2));
    canvas.height = Math.max(2, 2 * Math.round(scale * source.height / 2));
    const context = canvas.getContext("2d");
    const evaluate = window.PocketPTMotionLabPhaseAuthoring.exactEvaluate;
    const wasPaused = action.paused;
    const wasRunning = action.isRunning();
    const initialTime = action.time;
    const stream = canvas.captureStream(24);
    const chunks = [];
    let recorder;

    function draw(time) {
      evaluate(session, time);
      renderer.render(scene, camera);
      context.fillStyle = "#112d27";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
    }

    try {
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_250_000 });
      const completed = new Promise(resolve => {
        recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
        recorder.onerror = () => resolve(null);
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType.split(";")[0] }));
      });
      session.stopRenderLoop();
      draw(0);
      recorder.start();
      const start = performance.now();
      for (let frame = 1; frame <= Math.floor(duration * 24); frame++) {
        const time = frame / 24;
        await new Promise(resolve => setTimeout(resolve, Math.max(0, start + time * 1000 - performance.now())));
        if (session.state !== "running" || session.action !== action || session.sessionClip !== sessionClip || document.hidden) {
          throw Error("Recording stopped. Leave the motion and tab open while recording.");
        }
        draw(Math.min(time, duration - .001));
      }
      if (recorder.state !== "inactive") recorder.stop();
      const video = await completed;
      if (!video?.size) throw Error("The browser did not produce a recording. Try again.");
      return video;
    } finally {
      if (recorder?.state === "recording") recorder.stop();
      stream.getTracks().forEach(track => track.stop());
      if (session.state === "running" && session.action === action) {
        evaluate(session, initialTime);
        if (!wasRunning && !wasPaused) session.stop();
        else action.paused = wasPaused;
      }
      session.startRenderLoop();
    }
  }

  select.addEventListener("change", () => {
    clearDraft();
    const session = activeSession();
    if (session?.action && !matches(session, select.value)) {
      const unload = get("unloadAnimation");
      if (unload && !unload.disabled) unload.click();
      else session.unloadMotion?.();
    }
    status.textContent = currentMovement()?.draftExerciseId ? "Load matching motion to generate a draft you can review and record." : presetFor(currentMovement())
      ? "Load matching motion before recording."
      : "No verified Coach Avatar motion is mapped to this exercise yet. Recording is blocked.";
    update();
  });
  confirm.addEventListener("change", update);
  preset.addEventListener("click", async () => {
    const move = currentMovement();
    const exerciseId = move?.draftExerciseId;
    if (exerciseId) {
      const session = activeSession();
      if (!session?.avatar || session.avatarProfile?.avatarId !== "avaturn-personalized-candidate") { status.textContent = "Start a session and load your Coach Avatar first."; return; }
      busy = true; clearDraft(); update();
      try {
        session.unloadMotion();
        const response = await fetch("/api/dev/motion-lab/exercise-draft/" + encodeURIComponent(exerciseId), {cache:"no-store"});
        const result = await response.json();
        if (!response.ok || result.spec?.exerciseId !== exerciseId) throw Error(result.code || "Draft identity mismatch");
        if (activeSession() !== session) throw Error("Session changed");
        const contract = {spec: result.spec, validate(candidate) { const valid = candidate?.exerciseId === exerciseId && candidate?.skeleton?.targetSkeletonProfile === "avaturn-native-v1" && Array.isArray(candidate?.phases) && candidate.phases.length >= 2 && !!candidate?.groundingPolicy?.anchorPhaseId && !!candidate?.surfaceSupportPolicy?.anchorPhaseId; return {valid, errors: valid ? [] : ["Invalid catalog motion contract"]}; }};
        const compiled = await window.MotionLabRuntime.loadMotionSpec(contract);
        if (compiled?.status !== "ready") throw Error((compiled?.code || "Compilation failed") + (compiled?.diagnostics ? " " + JSON.stringify({phaseId:compiled.diagnostics.phaseId,boundary:compiled.diagnostics.firstFailingBoundary}) : ""));
        if (get("playAnimation").disabled) throw Error("Playback controls not enabled");
        status.textContent = move.name + " metadata draft loaded. Play it in the viewer, then record a preview for approval.";
      } catch (error) { session.unloadMotion(); status.textContent = "Metadata draft failed: " + error.message; }
      finally { busy = false; update(); }
      return;
    }
    const button = get(presetFor(move));
    if (!button || button.disabled) status.textContent = "Initialize Runtime and start a session first.";
    else button.click();
  });
  record.addEventListener("click", async () => {
    const session = activeSession();
    if (!matches(session, select.value)) {
      clearDraft();
      status.textContent = "No verified matching Coach Avatar motion is loaded. Recording is blocked.";
      update();
      return;
    }
    if (!session?.action || !session.renderer || !session.sessionClip) {
      status.textContent = "Load a motion and play it in the viewer before recording.";
      return;
    }
    clearDraft();
    busy = true;
    update();
    status.textContent = "Recording " + session.sessionClip.name + "…";
    try {
      const video = await capture(session);
      if (!matches(session, select.value)) throw Error("Motion identity changed during recording.");
      draft = { id: select.value, video };
      previewUrl = URL.createObjectURL(video);
      preview.src = previewUrl;
      preview.hidden = false;
      status.textContent = "Play the recording and confirm that it shows the selected movement.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
      update();
    }
  });
  publish.addEventListener("click", async () => {
    if (busy || !draft || !confirm.checked || select.value !== draft.id) return;
    busy = true;
    update();
    status.textContent = "Publishing…";
    try {
      const response = await fetch(endpoint + "/" + draft.id, {
        method: "PUT",
        headers: { "Content-Type": draft.video.type, "X-Milele-Demo-Review": "confirmed" },
        body: draft.video
      });
      if (!response.ok) throw Error(response.status === 401 ? "Reopen Motion Lab to renew your session before publishing." : "The demo could not be published. Try again.");
      status.textContent = currentMovement().name + " demo published to Quick Workout.";
      confirm.checked = false;
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
      update();
    }
  });

  initialize().catch(error => { status.textContent = error.message; });
  window.addEventListener("pagehide", clearDraft);
})();
