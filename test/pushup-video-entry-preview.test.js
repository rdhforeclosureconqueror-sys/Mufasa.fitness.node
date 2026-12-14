"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const html = fs.readFileSync(path.join(__dirname, "../public/push-up-challenge.html"), "utf8");
const competitionSource = fs.readFileSync(path.join(__dirname, "../public/pushup-video-competition.js"), "utf8");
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
test("visual-only competition overlay is internal-gated and scoring-independent", () => {
  const window = {};
  vm.runInNewContext(competitionSource, { window });
  const draws = [];
  const canvas = { hidden: true, width: 960, height: 540, setAttribute(name, value) { this[name] = value; } };
  const renderer = { draw(frame, color) { draws.push({ frame, color }); }, setTransform() {}, context: { clearRect() {} } };
  const mode = new window.PushUpVideoCompetition.VisualOnlyCompetitionMode({ canvas, renderer });
  assert.equal(mode.enable(), false);
  assert.equal(mode.observePose({ landmarks: [] }), false);
  assert.equal(canvas.hidden, true);

  window.__MUFASA_INTERNAL_FLAGS__ = { pushupCompetitionVisualOnly: true };
  assert.equal(mode.enable(), true);
  assert.equal(mode.observePose({ landmarks: [{ x: 0.5, y: 0.5 }] }), true);
  assert.equal(draws.length, 1);
  assert.equal(canvas.hidden, false);
  assert.doesNotMatch(competitionSource, /RepetitionEventEngine|alignmentDeviation|challenge\.observe|email/i);
});
test("competition overlay ships hidden with no public competition control", () => {
  assert.match(html, /id="competitionPoseOverlay"[^>]*aria-hidden="true"[^>]*hidden/);
  assert.match(html, /pushup-video-competition\.js/);
  const section = html.match(/<section class="card" aria-labelledby="videoCompetitionTitle">([\s\S]*?)<\/section>/);
  assert.ok(section);
  assert.match(section[1], /internal feature gate/);
  assert.doesNotMatch(section[1], /<(?:button|input|form)\b/i);
});

test("recording MIME preference, size bound and default denial",()=>{
 const window={};vm.runInNewContext(competitionSource,{window});const C=window.PushUpVideoCompetition;
 assert.equal(C.chooseMime({isTypeSupported:t=>t==="video/mp4"}),"video/mp4");
 assert.equal(C.chooseMime({isTypeSupported:t=>t==="video/webm"}),"video/webm");
 assert.equal(C.MAX_BYTES,12*1024*1024);
 const controller=new C.CompetitionRecordingController({video:{videoWidth:1280},canStart:()=>true});assert.equal(controller.start(),false);
});
