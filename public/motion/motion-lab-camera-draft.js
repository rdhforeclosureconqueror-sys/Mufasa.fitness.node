(function (root, factory) {
  const solver = typeof module === "object" && module.exports
    ? require("./avaturn-live-pose-solver") : root.PocketPTAvaturnLivePoseSolver;
  const api = factory(solver);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PocketPTMotionLabCameraDraft = api;
})(globalThis, function (solverApi) {
  "use strict";
  const captureId = exerciseId => "capture/workout/" + exerciseId + "/v1";
  const joints = ["left", "right"].flatMap(side =>
    ["shoulder", "elbow", "wrist", "hip", "knee", "ankle"].map(joint => side + "_" + joint));
  const minDuration = 1;
  const maxDuration = 8;
  const sampleInterval = 62;
  const maxGap = 450;

  function trackable(frame) {
    return frame?.confidence?.bodyDetected && joints.every(name => {
      const point = frame.joints?.[name];
      return point?.confidence >= .5 && Number.isFinite(point.x) && Number.isFinite(point.y);
    });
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
      this.calibrated = false;
      this.recording = false;
    }

    observe(frame, now) {
      if (this.recording && this.startAt != null && now - this.startAt > maxDuration * 1000) return "finished";
      if (!trackable(frame)) {
        const last = this.samples.at(-1);
        return this.recording && last && now - last.at > maxGap ? "gap" : "tracking_lost";
      }
      const dt = this.lastAt == null ? 1 / 30 : (now - this.lastAt) / 1000;
      this.lastAt = now;
      if (this.solver.observe({ ...frame, timestamp: now }) !== "TRACKING") return "tracking_lost";
      this.solver.update(dt, now);
      this.calibrated = this.solver.fullBodyCalibrationState === "ACTIVE";
      if (!this.calibrated || !this.recording) return this.calibrated ? "ready" : "calibrating";
      const previous = this.samples.at(-1);
      if (previous && now - previous.at < sampleInterval) return "recording";
      if (previous && now - previous.at > maxGap) return "gap";
      this.startAt ??= now;
      this.samples.push(this.sample(now));
      return "recording";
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
      this.recording = true;
      return true;
    }

    finish() {
      this.recording = false;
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

  return Object.freeze({ Capture, captureId, contractFor, maxDuration });
});
