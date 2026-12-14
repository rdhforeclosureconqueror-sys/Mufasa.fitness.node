"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "../public/push-up-challenge.html"), "utf8");
test("video competition preview is explicitly unavailable", () => {
  const section = html.match(/<section class="card" aria-labelledby="videoCompetitionTitle">([\s\S]*?)<\/section>/);
  assert.ok(section);
  assert.match(section[1], /not yet open/);
  assert.match(section[1], /no audio/);
  assert.match(section[1], /unverified until staff review/);
  assert.doesNotMatch(section[1], /<(?:button|input|form)\b/i);
});
test("existing camera and practice controls remain present and IDs unique", () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ["camera","liveSkeleton","cameraBtn","practiceBtn","challengeBtn","finishBtn","sideConfirmed"]) assert.ok(ids.includes(id), id);
});
