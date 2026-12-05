(function (root, factory) {
  const solver = typeof module === "object" && module.exports
    ? require("./avaturn-live-pose-solver") : root.PocketPTAvaturnLivePoseSolver;
  const normalized = typeof module === "object" && module.exports
    ? require("./normalized-pose") : root.PocketPTNormalizedPose;
  const stability = typeof module === "object" && module.exports
    ? require("../pose-stability-engine") : root.PocketPTPoseStability;
  const api = factory(solver, normalized, stability);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PocketPTMotionLabCameraDraft = api;
})(globalThis, function (solverApi, normalized, stability) {
  "use strict";
  const captureId = exerciseId => "capture/workout/" + exerciseId + "/v1";
  const joints = ["left", "right"].flatMap(side =>
    ["shoulder", "elbow", "wrist", "hip", "knee", "ankle"].map(joint => side + "_" + joint));
  const minDuration = 1;
  const maxDuration = 8;
  const sampleInterval = 62;
  const maxGap = 450;

  const predictionLimitMs = 180;
  const minimumConfidence = .5;
  const torso = new Set(["left_shoulder", "right_shoulder", "left_hip", "right_hip"]);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  function reliable(frame, name) {
    const point = frame.joints?.[name];
    return frame.jointEvidence?.[name]?.authoritative !== false &&
      point?.confidence >= minimumConfidence && Number.isFinite(point.x) && Number.isFinite(point.y);
  }

  function createCameraPoseFilter() {
    const filter = stability.createPoseStabilizer({
      confidenceFloor: minimumConfidence, confidenceTrust: .98,
      minAlpha: .22, maxAlpha: .63, maxCoastMs: predictionLimitMs
    });
    return {
      reset: () => filter.reset(),
      process(frame, now, allowPrediction) {
        const { videoWidth: width, videoHeight: height } = frame || {};
        if (!(width > 0 && height > 0)) return null;
        const missing = joints.filter(name => !reliable(frame, name));
        const canPredict = allowPrediction && missing.length <= 2 && missing.every(name => !torso.has(name));
        // Pass an entry for every joint so an omitted landmark also enters coasting.
        const keypoints = joints.map(name => {
          const point = frame.joints?.[name];
          const visible = reliable(frame, name);
          return { name, x: visible ? point.x * width : undefined, y: visible ? point.y * height : undefined, score: visible ? point.confidence : 0 };
        });
        const filtered = filter.process({ keypoints }, now).keypoints;
        if ((missing.length && !canPredict) || filtered.some(point => point.stabilityState === "dropped")) return null;
        const presentation = { ...frame.joints };
        const predictedJoints = [];
        for (const point of filtered) {
          const predicted = point.stabilityState === "coasted";
          if (predicted) predictedJoints.push(point.name);
          // This is a renderer confidence floor. The raw MoveNet observation and
          // its confidence remain available unchanged as the source evidence.
          presentation[point.name] = {
            x: clamp(point.x / width, 0, 1), y: clamp(point.y / height, 0, 1), z: null,
            confidence: predicted ? minimumConfidence : point.score,
            ...(predicted ? { presentationOnly: true, predictionAgeMs: point.stabilityCoastAgeMs } : {})
          };
        }
        return { frame: normalized.withPresentationJoints(frame, presentation), predictedJoints };
      }
    };
  }

  class Capture {
    constructor(THREE, avatar) {
      this.THREE = THREE;
      this.avatar = avatar;
      this.solver = new solverApi.AvaturnLivePoseSolver({ THREE, avatar });
      this.hips = avatar.getObjectByName("Hips");
      if (!this.hips || this.solver.diagnostics().fullRigMapped !== "YES") throw Error("The workout avatar rig is incomplete.");
      this.bones = solverApi.FULL_BODY_BONES.map(name => avatar.getObjectByName(name)).filter(Boolean);
      this.baseAvatarMatrix = avatar.matrixWorld.clone();
      this.samples = [];
      this.filter = createCameraPoseFilter();
      this.calibrated = false;
      this.recording = false;
    }

    observe(frame, now) {
      if (this.recording && this.startAt != null && now - this.startAt > maxDuration * 1000) return "finished";
      const filtered = this.filter.process(frame, now, this.calibrated);
      if (!filtered) {
        this.trackingLostAt ??= this.lastObservedAt ?? this.lastAt ?? now;
        if (now - this.trackingLostAt > predictionLimitMs) {
          if (this.recording) { this.invalidTake = true; return "gap"; }
          this.filter.reset();
          this.solver.restore();
          this.calibrated = false;
          this.lastAt = this.lastObservedAt = null;
        }
        return "tracking_lost";
      }
      if (this.recording && this.trackingLostAt != null && now - this.trackingLostAt > predictionLimitMs) {
        this.invalidTake = true;
        return "gap";
      }
      this.trackingLostAt = null;
      const dt = this.lastAt == null ? 1 / 30 : (now - this.lastAt) / 1000;
      this.lastAt = now;
      if (this.solver.observe({ ...filtered.frame, timestamp: now }) !== "TRACKING") return "tracking_lost";
      this.solver.update(dt, now);
      this.calibrated = this.solver.fullBodyCalibrationState === "ACTIVE";
      const predicted = filtered.predictedJoints.length > 0;
      if (!predicted) this.lastObservedAt = now;
      if (!this.calibrated || !this.recording) return predicted ? "coasting" : this.calibrated ? "ready" : "calibrating";
      const previous = this.samples.at(-1);
      if (previous && now - previous.at > maxGap) { this.invalidTake = true; return "gap"; }
      if (now - previous.at >= sampleInterval) {
        this.samples.push(this.sample(now));
        if (predicted) this.predictedSamples++;
      }
      return predicted ? "coasting" : "recording";
    }

    sample(at) {
      const { hips, avatar, THREE } = this;
      // Bake the solver's model-root displacement into the editable Hips track.
      const restParent = this.baseAvatarMatrix.clone().multiply(avatar.matrixWorld.clone().invert()).multiply(hips.parent.matrixWorld);
      const hipsLocal = restParent.invert().multiply(hips.matrixWorld);
      const position = new THREE.Vector3(), rotation = new THREE.Quaternion();
      hipsLocal.decompose(position, rotation, new THREE.Vector3());
      return {
        at, position: position.toArray(),
        rotations: this.bones.map(bone => bone === hips ? rotation.toArray() : bone.quaternion.toArray())
      };
    }

    begin() {
      if (!this.calibrated) return false;
      this.startAt = this.lastAt;
      this.samples = [this.sample(this.startAt)];
      this.predictedSamples = 0;
      this.invalidTake = false;
      this.recording = true;
      return true;
    }

    finish() {
      this.recording = false;
      if (this.invalidTake) throw Error("Tracking dropped during the take. Try a new recording with your full body visible.");
      const { samples, THREE } = this;
      const times = samples.map(({ at }) => (at - samples[0].at) / 1000);
      const duration = times.at(-1);
      if (!(duration >= minDuration)) throw Error("Capture at least one second of movement with your full body visible.");
      if (duration > maxDuration || samples.some((sample, i) => i && sample.at - samples[i - 1].at > maxGap)) {
        throw Error("Tracking dropped during the take. Try a new recording with your full body visible.");
      }
      const moved = samples.some(({ position, rotations }) =>
        position.some((x, i) => Math.abs(x - samples[0].position[i]) > .035) ||
        rotations.some((q, i) => Math.abs(q.reduce((dot, x, axis) => dot + x * samples[0].rotations[i][axis], 0)) < .995));
      if (!moved) throw Error("The recording needs visible movement. Hold still to calibrate, then perform one repetition.");
      const tracks = [new THREE.VectorKeyframeTrack("Hips.position", times, samples.flatMap(s => s.position))];
      for (const [index, bone] of this.bones.entries()) {
        tracks.push(new THREE.QuaternionKeyframeTrack(bone.name + ".quaternion", times, samples.flatMap(s => s.rotations[index])));
      }
      return new THREE.AnimationClip("MoveNet camera take", duration, tracks);
    }

    dispose() { this.solver.dispose(); }
  }

  function contractFor(exerciseId, label, clip) {
    if (!/^[a-z0-9_]{1,40}$/.test(exerciseId) || !(clip?.duration >= minDuration && clip.duration <= maxDuration)) {
      throw Error("The saved camera take is invalid.");
    }
    const motionId = captureId(exerciseId);
    const spec = {
      status: "development-test-only", motionId, exerciseId, displayName: label + " — Camera draft",
      durationSeconds: clip.duration, loop: false,
      skeleton: { rootBone: "Hips", targetSkeletonProfile: "avaturn-native-v1" },
      coachRetarget: { targetAvatarProfileId: "avaturn-personalized-candidate" },
      generationMetadata: { cameraCapture: true },
      phases: ["start", "first quarter", "middle", "last quarter", "finish"].map((id, index) => ({ id, normalizedTime: index / 4 }))
    };
    return { spec, validate: candidate => ({ valid: candidate === spec }),
      compiler: { compile: () => ({ status: "ready", clip, diagnostics: { motionId, exerciseId, unboundTargetCount: 0, trackCount: clip.tracks.length } }) } };
  }

  return Object.freeze({ Capture, captureId, contractFor, maxDuration, createCameraPoseFilter });
});
