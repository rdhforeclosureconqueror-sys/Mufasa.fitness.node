"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { createMotionSession } = require("../public/motion/disposable-motion-session");
const { profiles } = require("../public/motion/avatar-profiles");
const compiler = require("../public/motion/supported-mini-squat-clip");

for (const profile of [profiles.personalized, profiles.workoutCoach]) test(
  "supported mini squat holds foot and hand contacts on " + profile.displayName, async () => {
  const THREE = await import("three");
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  // The Node test checks the original GLB's transforms and skin bindings without decoding textures.
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
  const bytes = fs.readFileSync(path.join(__dirname, "..", profile.source));
  const asset = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
  const session = createMotionSession();
  session.THREE = THREE;
  session.scene = new THREE.Scene();
  session.scene.add(asset.scene);
  session.avatar = asset.scene;
  session.avatarAsset = asset;
  session.mixer = new THREE.AnimationMixer(asset.scene);
  session.avatarProfile = profiles.reference;
  assert.equal(session.loadSupportedMiniSquat(compiler).code, "coach_avatar_required");

  session.avatarProfile = profile;
  const result = session.loadSupportedMiniSquat(compiler);
  assert.equal(result.status, "ready");
  assert.equal(result.diagnostics.unboundTrackCount, 0);
  assert.equal(result.diagnostics.avatarProfileId, profile.avatarId);
  assert.equal(session.avatar, asset.scene);
  assert.equal(session.mixer.getRoot(), asset.scene);
  assert.equal(session.scene.children.length, 2);
  assert.equal(session.motionSupport.name, "Supported mini squat rail");
  assert.equal(session.sessionClip.duration, 3);

  const world = name => asset.scene.getObjectByName(name).getWorldPosition(new THREE.Vector3());
  const sample = time => {
    session.mixer.setTime(time);
    asset.scene.updateMatrixWorld(true);
  };
  const contact = result.diagnostics.contactNames.map((name, index) => [name, new THREE.Vector3(...result.diagnostics.contactTargets[index])]);
  session.play();
  sample(0);
  const stand = world("Hips");
  const toes = [world("LeftToeBase"), world("RightToeBase")];
  for (let index = 0; index < 144; index++) {
    sample(index / 48);
    for (const [name, target] of contact) assert.ok(world(name).distanceTo(target) < .002, `${name} left support at ${index / 48}`);
    assert.ok(world("LeftToeBase").distanceTo(toes[0]) < .002);
    assert.ok(world("RightToeBase").distanceTo(toes[1]) < .002);
  }
  sample(1.5);
  const bottom = world("Hips");
  assert.ok(stand.y - bottom.y > .06 && stand.y - bottom.y < .08);
  assert.ok(stand.z - bottom.z > .07 && stand.z - bottom.z < .09);
  session.unloadMotion();
  assert.deepEqual(session.scene.children, [asset.scene]);
  assert.equal(session.action, null);
  assert.equal(session.motionSupport, null);
  session.dispose();
});
