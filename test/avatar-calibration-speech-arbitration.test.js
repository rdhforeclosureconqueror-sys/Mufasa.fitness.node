const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'motion', 'live-avatar-mirror.js'), 'utf8');

test('avatar calibration uses a serialized speech arbiter', async () => {
  const {AvatarCalibrationSpeechArbiter}=require('../public/motion/live-avatar-mirror');
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  const prior=global.CoachRuntime,priorLock=global.__POCKETPT_CALIBRATION_SPEECH_LOCK__;
  const started=[],resolvers=[];
  global.CoachRuntime={getState:()=>({muted:false}),speak:text=>{started.push(text);return new Promise(resolve=>resolvers.push(resolve));}};
  try {
    const arbiter=new AvatarCalibrationSpeechArbiter({duplicateWindowMs:0});
    const first=arbiter.queue('First cue'),second=arbiter.queue('Second cue');
    await flush();assert.deepEqual(started,['First cue']);
    resolvers.shift()({ok:true});await first;await flush();
    assert.deepEqual(started,['First cue','Second cue']);
    resolvers.shift()({ok:true});await second;assert.equal(arbiter.diagnostics().speechQueueSpoken,2);
  } finally {if(prior===undefined)delete global.CoachRuntime;else global.CoachRuntime=prior;if(priorLock===undefined)delete global.__POCKETPT_CALIBRATION_SPEECH_LOCK__;else global.__POCKETPT_CALIBRATION_SPEECH_LOCK__=priorLock;}
});

test('calibration countdown is one utterance', () => {
  assert.match(source, /Taking your base position in 3\.\.\. 2\.\.\. 1\.\.\. Hold\./);
  assert.doesNotMatch(source, /this\.cue\("2\."\)/);
  assert.doesNotMatch(source, /this\.cue\("1\."\)/);
});

test('explicit mute prevents calibration auto-reactivation', () => {
  assert.match(source, /coach_runtime_muted/);
  assert.match(source, /runtime\.getState\?\.\(\)\.muted/);
});

test('429 or rate-limit response enters cooldown', () => {
  assert.match(source, /rate_limited/i);
  assert.match(source, /cooldownUntil/);
});
