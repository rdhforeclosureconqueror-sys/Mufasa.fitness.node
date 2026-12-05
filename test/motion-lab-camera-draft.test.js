"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Capture, contractFor, createCameraPoseFilter } = require("../public/motion/motion-lab-camera-draft");
const { fromPosePacket } = require("../public/motion/normalized-pose");
const { profiles } = require("../public/motion/avatar-profiles");

function poseFrame(raise, confidence = .95, obscured = []) {
  const keypoints = [];
  for (const [side, sign] of [["left", 1], ["right", -1]]) {
    for (const [joint, x, y] of [
      ["shoulder", 40, 90], ["elbow", 55, 130 - raise], ["wrist", 65, 170 - 2 * raise],
      ["hip", 25, 170], ["knee", 28, 220], ["ankle", 30, 280]
    ]) {
      const name = side + "_" + joint;
      if (!obscured.includes(name)) keypoints.push({ name, x: 200 + x * sign, y, score: confidence });
    }
  }
  return fromPosePacket({ at: 1000, video: { width: 400, height: 320 }, pose: { keypoints }, keypoints });
}

test("a MoveNet-format sequence drives the Rugby HQ rig and becomes an editable clip", async () => {
  const THREE = await import("three");
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
  const bytes = fs.readFileSync(path.join(__dirname, "..", profiles.workoutCoach.source));
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), "");
  const capture = new Capture(THREE, scene);
  assert.equal(capture.begin(), false);
  const arm = scene.getObjectByName("RightArm");
  const rest = arm.quaternion.clone();
  for (let frame = 1; frame <= 22; frame++) capture.observe(poseFrame(0), frame * 70);
  assert.equal(capture.begin(), true);
  for (let frame = 1; frame <= 30; frame++) {
    const obscured = frame === 12 || frame === 13 ? ["right_wrist"] : [];
    const result = capture.observe(poseFrame(frame * 2, .95, obscured), 1540 + frame * 70);
    assert.equal(result, obscured.length ? "coasting" : "recording");
  }
  assert.equal(capture.predictedSamples, 2);
  const clip = capture.finish();
  const contract = contractFor("weight_shift", "Weight shift", clip);
  assert.equal(contract.spec.exerciseId, "weight_shift");
  assert.equal(contract.spec.generationMetadata.cameraCapture, true);
  assert.ok(clip.tracks.some(track => track.name === "Hips.position"));
  assert.equal(contract.spec.phases.length, 5);
  assert.ok(arm.quaternion.angleTo(rest) > .1);
  capture.dispose();
  assert.deepEqual(arm.quaternion.toArray(), rest.toArray());
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(clip).play();
  mixer.setTime(clip.duration * .9);
  assert.ok(arm.quaternion.angleTo(rest) > .1);
  mixer.stopAllAction();

  const blocked = new Capture(THREE, scene);
  for (let frame = 1; frame <= 22; frame++) blocked.observe(poseFrame(0), frame * 70);
  assert.equal(blocked.begin(), true);
  assert.equal(blocked.observe(poseFrame(0, .2), 2200), "gap");
  assert.throws(() => blocked.finish(), /Tracking dropped/);
  blocked.dispose();
});

test("the camera filter dampens jitter and follows deliberate movement", () => {
  const filter = createCameraPoseFilter();
  const key = "right_wrist";
  const baseline = poseFrame(0).joints[key].y;
  filter.process(poseFrame(0), 0, false);
  const jitter = Array.from({ length: 16 }, (_, i) => {
    const sample = filter.process(poseFrame(i % 2 ? 4 : -4), (i + 1) * 33, false);
    return Math.abs(sample.frame.joints[key].y - baseline);
  });
  assert.ok(Math.max(...jitter) < 8 / 320);
  for (let i = 1; i <= 10; i++) filter.process(poseFrame(i * 5), 528 + i * 50, true);
  const result = filter.process(poseFrame(50), 1078, true);
  assert.ok(result.frame.joints[key].y < baseline - 80 / 320);
  assert.equal(result.frame.presentationOnly, true);
});

test("prediction is capped, never used for calibration, and keeps detector evidence intact", () => {
  const filter = createCameraPoseFilter();
  const key = "right_wrist";
  filter.process(poseFrame(0), 0, false);
  assert.equal(filter.process(poseFrame(0, .95, [key]), 40, false), null);
  const inferred = poseFrame(10);
  assert.equal(filter.process({
    ...inferred, jointEvidence: { ...inferred.jointEvidence, [key]: { authoritative: false } }
  }, 50, false), null);
  filter.process(poseFrame(5), 80, true);
  const real = filter.process(poseFrame(10), 120, true);
  const input = poseFrame(10, .95, [key]);
  const estimated = filter.process(input, 200, true);
  assert.deepEqual(estimated.predictedJoints, [key]);
  assert.ok(estimated.frame.joints[key].y < real.frame.joints[key].y);
  assert.equal(estimated.frame.joints[key].predictionAgeMs, 80);
  assert.equal(estimated.frame.jointEvidence, input.jointEvidence);
  assert.equal(input.joints[key], null);
  assert.equal(filter.process(input, 301, true), null);
  assert.equal(filter.process(poseFrame(10, .95, ["left_hip"]), 320, true), null);
  assert.deepEqual(filter.process(poseFrame(20), 360, true).predictedJoints, []);
});
