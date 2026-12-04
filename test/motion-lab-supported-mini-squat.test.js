"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { createMotionSession } = require("../public/motion/disposable-motion-session");

test("branded supported squat binds its skinned reference and maintains stationary contacts", async () => {
  const THREE = await import("three");
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  const bytes = fs.readFileSync(path.join(__dirname, "../motion-lab/assets/supported-mini-squat-v1.glb"));
  const asset = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
  const scene = asset.scene;
  const clipName = "Supported_Mini_Squat_v1";
  const profileId = "milele-muscle-mini-squat-v1";
  const clip = asset.animations.find(animation => animation.name === clipName);
  assert.ok(clip);
  assert.ok(Math.abs(clip.duration - 3) < .05);

  const figure = scene.getObjectByName("Neutral_anatomy_with_branded_kit_and_target_highlights");
  assert.ok(figure);
  const materials = new Set();
  figure.traverse(node => {
    if (node.isSkinnedMesh) {
      const attached = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of attached) materials.add(material.name);
      assert.ok(node.geometry.getAttribute("skinWeight"));
    }
  });
  assert.ok([...materials].some(name => name.includes("quadriceps")));
  assert.ok([...materials].some(name => name.includes("glute")));
  assert.ok(scene.getObjectByName("Fixed_hand_rail"));

  const session = createMotionSession();
  session.THREE = THREE;
  session.avatar = scene;
  session.avatarAsset = asset;
  session.avatarProfile = { avatarId: profileId, developmentOnly: true };
  session.mixer = new THREE.AnimationMixer(scene);
  assert.equal(session.loadEmbeddedReviewClip("wrong-profile", clipName).status, "failed");
  const result = session.loadEmbeddedReviewClip(profileId, clipName);
  assert.equal(result.status, "ready");
  assert.equal(result.diagnostics.unboundTrackCount, 0);

  const world = name => scene.getObjectByName(name).getWorldPosition(new THREE.Vector3());
  const contacts = ["LeftFoot", "RightFoot", "LeftHand", "RightHand", "Fixed_hand_rail"];
  const reference = contacts.map(world);
  const stand = world("Torso");
  session.action.play();
  for (let i = 0; i < 24; i++) {
    session.mixer.setTime(clip.duration * i / 24);
    scene.updateMatrixWorld(true);
    contacts.forEach((name, index) => {
      assert.ok(world(name).distanceTo(reference[index]) < 1e-5, name + " moved");
    });
  }
  session.mixer.setTime(clip.duration / 2);
  scene.updateMatrixWorld(true);
  const bottom = world("Torso");
  assert.ok(stand.y - bottom.y > .06 && stand.y - bottom.y < .09);
  assert.ok(Math.hypot(bottom.x - stand.x, bottom.z - stand.z) > .1);
  session.unloadMotion();
  assert.equal(session.action, null);
});
