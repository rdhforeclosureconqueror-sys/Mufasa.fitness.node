"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const os = require("node:os");
const path = require("node:path");
const fs = require("node:fs");
const { createUserStore } = require("../src/repositories/userStore");
const { createFreeRunClubCommunityService, DAY_MS } = require("../src/services/freeRunClubCommunityService");

function fixture(t) {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "runclub-"));
  t.after(() => fs.rmSync(userDir, { recursive: true, force: true }));
  const store = createUserStore({ userDir });
  store.saveUser({ userId: "u1", email: "runner@example.com", name: "Runner" });
  let now = Date.parse("2026-09-01T12:00:00Z");
  const service = createFreeRunClubCommunityService({ userStore: store, clock: () => now });
  return { service, advance: ms => { now += ms; } };
}

const profile = {
  displayName: "Runner",
  age: 30,
  sex: "Prefer not to say",
  state: "Texas",
  runningGoal: "Run my first 10K",
  experienceLevel: "Beginner",
  notRunningProbably: "making pancakes",
  communityJoke: "I run for breakfast",
  profileUseConsent: true,
  photoSharingConsent: true
};

test("profile requires explicit profile-use permission", t => {
  const { service } = fixture(t);
  assert.throws(() => service.saveProfile("u1", { ...profile, profileUseConsent: false }), /permission/i);
  assert.equal(service.getProfile("u1"), null);
});

test("board posts expire after 24 hours", t => {
  const { service, advance } = fixture(t);
  service.saveProfile("u1", profile);
  service.createPost("u1", { text: "Morning miles" });
  assert.equal(service.board(["u1"]).length, 1);
  advance(DAY_MS + 1);
  assert.equal(service.board(["u1"]).length, 0);
});

test("photo posts require intentional photo permission", t => {
  const { service } = fixture(t);
  const imageData = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN6sAAAAASUVORK5CYII=";
  service.saveProfile("u1", { ...profile, photoSharingConsent: false });
  assert.throws(() => service.createPost("u1", { imageData }), /Photo sharing permission/);
  assert.equal(service.board(["u1"]).length, 0);
  service.saveProfile("u1", profile);
  assert.equal(service.createPost("u1", { imageData }).imageData, imageData);
});

test("diagnostic reports earliest failed boundary", t => {
  const { service } = fixture(t);
  assert.equal(service.diagnostic("u1").firstFailure, "profile");
  service.saveProfile("u1", profile);
  assert.equal(service.diagnostic("u1").firstFailure, null);
});
