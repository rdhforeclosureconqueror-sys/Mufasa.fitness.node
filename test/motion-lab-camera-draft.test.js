"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Capture, contractFor } = require("../public/motion/motion-lab-camera-draft");
const { fromPosePacket } = require("../public/motion/normalized-pose");
const { profiles } = require("../public/motion/avatar-profiles");

function poseFrame(raise, confidence = .95) {
  const keypoints = [];
  for (const [side, sign] of [["left", 1], ["right", -1]]) {
    for (const [joint, x, y] of [
      ["shoulder", 40, 90], ["elbow", 55, 130 - raise], ["wrist", 65, 170 - 2 * raise],
      ["hip", 25, 170], ["knee", 28, 220], ["ankle", 30, 280]
    ]) keypoints.push({ name: side + "_" + joint, x: 200 + x * sign, y, score: confidence });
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
  for (let frame = 1; frame <= 30; frame++) capture.observe(poseFrame(frame * 2), 1540 + frame * 70);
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
  assert.throws(() => blocked.finish(), /one second/);
  blocked.dispose();
});
