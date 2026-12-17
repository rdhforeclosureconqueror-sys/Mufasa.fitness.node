"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const html = fs.readFileSync(path.join(__dirname, "../public/push-up-challenge.html"), "utf8");
const competitionSource = fs.readFileSync(path.join(__dirname, "../public/pushup-video-competition.js"), "utf8");
test("practice page links to the official arena without accepting evidence", () => {
  const section = html.match(/<section class="card" aria-labelledby="videoCompetitionTitle">([\s\S]*?)<\/section>/);
  assert.ok(section);
  assert.match(section[1], /href="\/push-up\.html"/);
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

test("silent recording runs preparation and capture then releases tracks",()=>{
 const timers=new Map();let id=0,now=0,stopped=0,completed=null;
 const stream={getAudioTracks:()=>[],getTracks:()=>[{stop(){stopped++;}}]};
 class Recorder{static isTypeSupported(t){return t==="video/mp4";}constructor(s,o){this.mimeType=o.mimeType;this.state="inactive";}start(){this.state="recording";}stop(){this.state="inactive";this.ondataavailable({data:new Blob(["video"])});this.onstop();}}
 const window={__MUFASA_INTERNAL_FLAGS__:{pushupCompetitionVisualOnly:true},MediaRecorder:Recorder,Blob,performance:{now:()=>now},setTimeout(fn,ms){timers.set(++id,{fn,ms});return id;},clearTimeout(i){timers.delete(i);},requestAnimationFrame(){return 999;},cancelAnimationFrame(){},document:{createElement:()=>({getContext:()=>({drawImage(){}}),captureStream:()=>stream})}};
 vm.runInNewContext(competitionSource,{window});const C=window.PushUpVideoCompetition;const c=new C.CompetitionRecordingController({video:{videoWidth:1280,videoHeight:720},canStart:()=>true,onComplete:b=>completed=b});
 assert.equal(c.start(),true);assert.equal(c.state,"preparing");assert.equal(c.start(),false);
 let entry=[...timers.values()].find(t=>t.ms===3000);assert.ok(entry);now=3000;entry.fn();assert.equal(c.state,"recording");
 entry=[...timers.values()].find(t=>t.ms===60000);assert.ok(entry);now=63000;entry.fn();assert.equal(c.state,"idle");assert.equal(completed.size,5);assert.equal(stopped,1);
 assert.equal(c.start(),true);c.cancel();assert.equal(c.state,"idle");
});
test("legacy finish remains disabled outside legacy active session",()=>{
 const page=fs.readFileSync(path.join(__dirname,"../public/push-up-challenge-page.js"),"utf8");
 assert.match(page,/finishBtn.disabled=session.state!==['"]active['"]/);
 assert.match(page,/isMirrored:false,devicePixelRatio:1/);
});

test("review keeps claimed counts unverified and releases playback URLs",()=>{
 const window={};vm.runInNewContext(competitionSource,{window});const C=window.PushUpVideoCompetition;
 const revoked=[];let serial=0;const review=new C.CompetitionReview({url:{createObjectURL:()=>String(++serial),revokeObjectURL:u=>revoked.push(u)}});
 const video=new Blob(["clip"],{type:"video/mp4"});
 assert.equal(review.draft(),null);assert.equal(review.setCount("12"),false);
 assert.equal(review.load(video),"1");
 for(const invalid of ["","-1","1.5","1e2","10001","NaN"]){assert.equal(review.setCount(invalid),false);assert.equal(review.draft(),null);}
 assert.equal(review.setCount("0"),true);assert.equal(review.draft().claimedCount,0);
 assert.equal(review.setCount("42"),true);assert.equal(review.draft().claimedCount,42);assert.equal(review.draft().status,"unverified");assert.equal(review.draft().video,video);
 review.load(video);assert.deepEqual(revoked,["1"]);assert.equal(review.draft(),null);
 review.clear();assert.deepEqual(revoked,["1","2"]);assert.equal(review.blob,null);assert.equal(review.draft(),null);
 assert.throws(()=>review.load(new Blob(["x"],{type:"text/plain"})),/Invalid recording/);
});
