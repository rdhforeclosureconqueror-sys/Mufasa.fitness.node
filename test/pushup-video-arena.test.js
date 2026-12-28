'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const scripts = ['pushup-video-competition.js', 'arena-video-competition.js'].map(name =>
  fs.readFileSync(require.resolve('../public/' + name), 'utf8'));

function fixture({speech = true, brokenOverlay = false, duration = 60, fetchImpl, readFails = false, exportImpl = async () => new Blob(['branded'], {type:'video/mp4'}), nativeShare, canShare = true, counterEnabled=false, counter} = {}) {
  let now = 0, serial = 0, live = true, frames = 0, audioStopped = 0, videoStopped = 0;
  const recorders = [], words = [], revoked = [], visibleLinks = [];
  const tasks = new Map(), nodes = new Map();
  const timer = (fn, ms) => {tasks.set(++serial, {at:now + ms, fn}); return serial;};
  const clear = key => tasks.delete(key);
  const flush = async () => {for (let i = 0; i < 5; i++) await Promise.resolve();};
  async function advance(ms) {
    await flush();
    const until = now + ms;
    while (true) {
      const next = [...tasks].filter(([, item]) => item.at <= until).sort((a,b) => a[1].at - b[1].at)[0];
      if (!next) break;
      now = next[1].at;
      tasks.delete(next[0]);
      next[1].fn();
      await flush();
    }
    now = until;
    await flush();
  }
  function get(id) {
    if (!nodes.has(id)) {
      const events = {};
      nodes.set(id, {id, hidden:true, textContent:'', duration, addEventListener: (name, fn) => {events[name] = fn;},
        removeEventListener(name) {delete events[name];},
        click: () => events.click(), focus() {}, pause() {}, load() {if (this.src) timer(() => events.loadedmetadata?.(), 0);},
        fire: (name) => events[name]?.(),
        removeAttribute(name) {delete this[name];}});

    }
    return nodes.get(id);
  }
  const audio = {stop() {audioStopped++;}}, videoTrack = {stop() {videoStopped++;}};
  const stream = {audio, removeTrack(track) {assert.equal(this.audio, track); this.audio = null;},
    getAudioTracks() {return this.audio ? [this.audio] : [];}, getTracks() {return [videoTrack, ...this.getAudioTracks()];}};
  class MediaRecorder {
    static isTypeSupported(type) {return type === 'video/mp4';}
    constructor(input, config) {
      assert.equal(input.getAudioTracks().length, 0);
      this.state = 'inactive';
      this.mimeType = config.mimeType;
      recorders.push(this);
    }
    start() {this.state = 'recording'; this.started = now;}
    stop() {
      this.state = 'inactive';
      this.stopped = now;
      this.ondataavailable({data:new Blob(['clip'])});
      this.onstop();
    }
  }
  const ctx = {
    drawImage() {frames++;}, setTransform() {}, clearRect() {}, beginPath() {}, moveTo() {},
    lineTo(x, y) {
      if (brokenOverlay) throw Error('overlay context lost');
      visibleLinks.push({x,y});
    }, stroke() {}
  };
  const video = {videoWidth:640, videoHeight:480, readyState:2, get currentTime() {return now / 1000;},
    style:{transform:'scaleX(-1)'}};
  const window = {
    crypto:{randomUUID: () => 'submission-test-00001'},
    fetch:fetchImpl,
    FileReader:class {
      readAsDataURL() {
        if (readFails) this.onerror();
        else {this.result = 'data:video/mp4;base64,Y2xpcA=='; this.onload();}
      }
    },
    MileleChallengeExport:{exportVideo:exportImpl},
    File:class extends Blob {constructor(parts,name,options){super(parts,options);this.name=name;}},
    navigator:{share:nativeShare,canShare:()=>canShare},
    Blob, AbortController, MediaRecorder, performance:{now: () => now}, devicePixelRatio:1,
    URL:{createObjectURL: () => 'blob:attempt', revokeObjectURL: value => revoked.push(value)},
    document:{getElementById:get, createElement: () => ({getContext: () => ctx, captureStream: () => stream})},
    setTimeout:timer, clearTimeout:clear, requestAnimationFrame: fn => timer(fn, 16), cancelAnimationFrame:clear
  };
  if (speech) {
    window.SpeechSynthesisUtterance = class {constructor(text) {this.text = text;}};
    window.speechSynthesis = {speak: word => words.push(word), cancel() {}};
  }
  if(counter)window.PocketPTArenaLiveCounter={create:()=>counter};
  for (const script of scripts) vm.runInNewContext(script, {window});
  const module = window.PocketPTArenaVideoCompetition.mount({
    video, overlay:{clientWidth:320, clientHeight:240, getContext: () => ctx}, canStart: () => live, sessionId:'arena-session-test', counterEnabled
  });
  module.render(true);
  return {module, advance, flush, words, get, recorders, visibleLinks, revoked, video, tasks, now: () => now,
    counts: () => ({frames, audioStopped, videoStopped}), loseCamera() {live = false;}};
}

test('arena instructions finish once, then GO starts a full silent attempt and local playback', async () => {
  const f = fixture();
  const start = f.get('arenaStartVideo'), status = f.get('arenaVideoStatus');
  assert.equal(start.hidden, false);
  assert.equal(start.click(), true);
  assert.equal(start.click(), false);
  assert.match(f.words[0].text, /Position your body sideways/);
  await f.advance(4000);
  assert.equal(f.words.length, 1);
  assert.equal(f.recorders.length, 0);
  f.words[0].onend();
  await f.flush();
  assert.equal(status.textContent, '3');
  await f.advance(2999);
  assert.equal(f.recorders.length, 0);
  await f.advance(1);
  assert.deepEqual(f.words.slice(1).map(word => word.text), ['Three', 'Two', 'One', 'Go!']);
  assert.equal(f.recorders[0].started, 7000);
  await f.advance(30000);
  assert.equal(status.textContent, '30 seconds remaining');
  await f.advance(29999);
  assert.equal(f.get('arenaVideoPlayback').hidden, true);
  await f.advance(1);
  assert.equal(f.recorders[0].stopped - f.recorders[0].started, 60000);
  assert.equal(f.get('arenaVideoPlayback').src, 'blob:attempt');
  assert.equal(f.get('arenaVideoPlayback').hidden, false);
  assert.equal(f.counts().audioStopped, 1);
  assert.equal(f.counts().videoStopped, 1);
  f.get('arenaRetakeVideo').click();
  assert.deepEqual(f.revoked, ['blob:attempt']);
  assert.equal(start.hidden, false);
  assert.equal(f.get('arenaVideoPlayback').hidden, true);
});

test('optional owner feedback shares exact recorder Go/deadline and raw pose timing without setting claimed count',async()=>{
 const clocks=[],poses=[];let resets=0;
 const f=fixture({speech:false,counterEnabled:true,counter:{reset(){resets++;},onState(){},onClock:e=>clocks.push(e),observePose:(...args)=>poses.push(args),dispose(){}}});
 f.get('arenaStartVideo').click();await f.advance(8000);
 assert.equal(clocks[0].phase,'start');assert.equal(clocks[0].now,8000);assert.equal(clocks[0].deadline,68000);
 const raw={video:{width:640,height:480},pose:{score:.95},keypoints:[]},timing={observedAt:8100,receivedAt:8120};
 f.module.observePose(raw,timing);assert.equal(poses[0][0],raw);assert.equal(poses[0][1],timing);
 assert.equal(f.get('arenaStartVideo').click(),false);assert.equal(resets,1,'repeated Start cannot discard active counter evidence');
 assert.equal(f.get('arenaClaimedCount').value,undefined);
 await f.advance(60000);assert.equal(clocks.at(-1).phase,'finish');assert.equal(clocks.at(-1).now,68000);
 assert.match(f.get('arenaVideoStatus').textContent,/Recording complete/);
});

test('throwing optional owner counter is disposed while recording and video review still complete',async()=>{
 let disposed=0;
 const f=fixture({speech:false,counterEnabled:true,counter:{reset(){},onState(){},onClock(){throw Error('optional counter failed');},dispose(){disposed++;}}});
 f.get('arenaStartVideo').click();await f.advance(68000);
 assert.equal(disposed,1);assert.match(f.get('arenaVideoStatus').textContent,/Recording complete/);
 assert.equal(f.get('arenaRetakeVideo').hidden,false);
});

test('without speech and pose, preparation, visible countdown and video still work', async () => {
  const f = fixture({speech:false});
  f.get('arenaStartVideo').click();
  await f.advance(5000);
  assert.equal(f.get('arenaVideoStatus').textContent, '3');
  await f.advance(63000);
  assert.equal(f.recorders[0].stopped - f.recorders[0].started, 60000);
  assert.ok(f.counts().frames > 1300);
  assert.equal(f.visibleLinks.length, 0);
});

test('a speech timeout is bounded and leaving the mat cancels preparation and active video', async () => {
  const f = fixture();
  f.get('arenaStartVideo').click();
  await f.advance(1000);
  f.module.stop();
  await f.advance(20000);
  assert.equal(f.recorders.length, 0);
  assert.equal(f.words[0].onend, null);
  f.get('arenaStartVideo').click();
  await f.advance(23000);
  assert.equal(f.recorders[0].state, 'recording');
  f.module.stop();
  assert.equal(f.recorders[0].state, 'inactive');
  assert.equal(f.get('arenaVideoPlayback').hidden, true);
  await f.advance(60000);
  assert.equal(f.get('arenaVideoPlayback').hidden, true);
  assert.equal(f.tasks.size, 0);
});

test('weak joints coast briefly, expire and reacquire in the new orientation', async () => {
  const f = fixture();
  const packet = (score, width = 640, height = 480) => ({
    video:{width,height}, keypoints:[{name:'left_shoulder',x:50,y:80,score}, {name:'left_elbow',x:60,y:100,score}]
  });
  f.module.observePose(packet(.9));
  assert.deepEqual(f.visibleLinks.at(-1), {x:290,y:50});
  await f.advance(100);
  f.module.observePose(packet(.1));
  assert.equal(f.visibleLinks.length, 2);
  await f.advance(101);
  f.module.observePose(packet(.1));
  assert.equal(f.visibleLinks.length, 2);
  f.video.videoWidth = 480;
  f.video.videoHeight = 640;
  f.module.clearPose();
  f.module.observePose(packet(.9));
  assert.equal(f.visibleLinks.length, 2);
  f.module.observePose(packet(.9,480,640));
  assert.deepEqual(f.visibleLinks.at(-1), {x:227.5,y:37.5});
});

test('overlay exceptions leave the recording healthy and a real camera interruption discards it', async () => {
  const f = fixture({speech:false, brokenOverlay:true});
  f.get('arenaStartVideo').click();
  await f.advance(8000);
  f.module.observePose({video:{width:640,height:480},keypoints:[
    {name:'left_shoulder',x:50,y:80,score:.9}, {name:'left_elbow',x:60,y:100,score:.9}
  ]});
  await f.advance(60000);
  assert.equal(f.get('arenaVideoPlayback').hidden, false);
  const interrupted = fixture({speech:false});
  interrupted.get('arenaStartVideo').click();
  await interrupted.advance(9000);
  interrupted.loseCamera();
  await interrupted.advance(1000);
  assert.equal(interrupted.get('arenaVideoPlayback').hidden, true);
  assert.match(interrupted.get('arenaVideoStatus').textContent, /camera feed was interrupted/);
});

test('a short encoder output cannot pass after the 60-second wall-clock timer', async () => {
  const f = fixture({speech:false, duration:38});
  f.get('arenaStartVideo').click();
  await f.advance(68000);
  assert.equal(f.get('arenaVideoPlayback').hidden, true);
  assert.equal(f.get('arenaStartVideo').hidden, false);
  assert.match(f.get('arenaVideoStatus').textContent, /did not contain a full 60-second attempt/);
  assert.deepEqual(f.revoked, ['blob:attempt']);
});

async function prepareSubmission(f) {
  f.get('arenaStartVideo').click();
  await f.advance(68000);
  f.get('arenaConfirmVideo').click();
  f.get('arenaClaimedCount').value = '0';
  f.get('arenaVideoConsent').checked = true;
}

test('accepted zero-count submission restores recording controls', async () => {
  const calls = [];
  const f = fixture({speech:false, fetchImpl:async (url, options) => {
    calls.push({url,options});
    return {ok:true,json:async()=>({ok:true,data:{accepted:true}})};
  }});
  await prepareSubmission(f);
  await f.get('arenaSubmitVideo').click();
  assert.equal(calls[0].url, '/api/game/pushup-video-submissions');
  assert.equal(calls[0].options.headers['x-arena-session'], 'arena-session-test');
  assert.equal(JSON.parse(calls[0].options.body).claimedCount, 0);
  assert.equal(f.get('arenaStartVideo').hidden, false);
  assert.equal(f.get('arenaVideoPlayback').hidden, true);
  assert.equal(f.get('arenaSubmission').hidden, true);
  assert.match(f.get('arenaVideoStatus').textContent, /administrator review/);
  assert.equal(f.get('arenaStartVideo').click(), true);
  f.module.stop();
});

test('uncertain upload retains video and retries identical submission', async () => {
  const bodies = [];
  const f = fixture({speech:false, fetchImpl:async (_, options) => {
    bodies.push(options.body); throw Error('network');
  }});
  await prepareSubmission(f);
  await f.get('arenaSubmitVideo').click();
  await f.get('arenaSubmitVideo').click();
  assert.equal(bodies[0], bodies[1]);
  assert.equal(f.get('arenaVideoPlayback').hidden, false);
  assert.equal(f.get('arenaRetakeVideo').disabled, true);
  f.module.stop();
});

test('local preparation failure allows retaking the recording', async () => {
  const f = fixture({speech:false, readFails:true});
  await prepareSubmission(f);
  await f.get('arenaSubmitVideo').click();
  assert.equal(f.get('arenaRetakeVideo').disabled, false);
  assert.equal(f.get('arenaClaimedCount').disabled, false);
  f.get('arenaRetakeVideo').click();
  assert.equal(f.get('arenaStartVideo').hidden, false);
});


test('original review and submitted evidence never enable participant distribution', async () => {
  const calls=[];
  const f=fixture({speech:false, nativeShare: data=>calls.push(data), fetchImpl:async()=>({ok:true,json:async()=>({accepted:true})})});
  await prepareSubmission(f);
  assert.equal(f.get('arenaShareVideo').hidden,true);
  await f.get('arenaShareVideo').click();
  assert.match(f.get('arenaBrandStatus').textContent,/Create or retry/);
  await f.get('arenaSubmitVideo').click();
  assert.equal(f.get('arenaShareVideo').hidden,true);
  await f.get('arenaShareVideo').click();
  assert.equal(calls.length,0);
  assert.equal(f.get('arenaBrandDownload').hidden,true);
});

test('validated branded file alone is shared; completion and native cancellation preserve review and fields', async () => {
  for(const cancel of [false,true]) {
    let payload;
    const branded=new Blob(['validated-brand'],{type:'video/mp4'});
    const f=fixture({speech:false,exportImpl:async()=>branded,nativeShare:async data=>{
      payload=data;
      // Promise may settle before the browser delivers visibilitychange.
      if(cancel)throw Object.assign(Error('cancelled'),{name:'AbortError'});
    }});
    await prepareSubmission(f);
    await f.get('arenaBrandExport').click();
    assert.equal(f.get('arenaShareVideo').hidden,false);
    await f.get('arenaShareVideo').click();
    f.loseCamera();f.module.suspend();f.module.render(true);
    assert.equal(await payload.files[0].text(),'validated-brand');
    assert.equal(payload.files[0].name,'milelefit-push-up-branded.mp4');
    assert.equal(f.get('arenaVideoPlayback').hidden,false);
    assert.equal(f.get('arenaSubmission').hidden,false);
    assert.equal(f.get('arenaClaimedCount').value,'0');
    assert.equal(f.get('arenaVideoConsent').checked,true);
    assert.equal(f.get('arenaBrandPreview').hidden,false);
    assert.equal(f.get('arenaBrandDownload').hidden,false);
    assert.equal(f.get('arenaShareVideo').hidden,false);
    f.module.stop();
    assert.equal(f.get('arenaShareVideo').hidden,true);
    assert.equal(f.get('arenaBrandDownload').href,undefined);
    assert.equal(f.get('arenaBrandPreview').src,undefined);
    assert.equal(f.get('arenaClaimedCount').value,'');
  }
});

test('unsupported native file sharing points only to existing branded download', async () => {
  const f=fixture({speech:false,canShare:false,nativeShare:()=>assert.fail('native share unsupported')});
  await prepareSubmission(f);await f.get('arenaBrandExport').click();
  await f.get('arenaShareVideo').click();
  assert.match(f.get('arenaBrandStatus').textContent,/Download the branded video/);
  assert.equal(f.get('arenaBrandDownload').hidden,false);
  assert.equal(f.get('arenaBrandDownload').download,'milelefit-push-up-challenge.mp4');
});

test('export failure, cancellation and input changes invalidate artifacts, including late resolutions after reset', async () => {
  for(const action of ['fail','cancel','input','upload','reset']) {
    let complete,fail;
    let pending=false;
    const f=fixture({speech:false,exportImpl:()=> pending ? new Promise((resolve,reject)=>{complete=resolve;fail=reject;}) : Promise.resolve(new Blob(['branded'],{type:'video/mp4'}))});
    await prepareSubmission(f);await f.get('arenaBrandExport').click();
    if(action==='input'||action==='upload') {
      f.get(action==='input'?'arenaBrandStart':'arenaBrandUpload').fire(action==='input'?'input':'change');
    } else {
      pending=true;const job=f.get('arenaBrandExport').click();
      assert.equal(f.get('arenaShareVideo').hidden,true);
      if(action==='fail')fail(Error('bad encoding'));
      else {
        if(action==='cancel')f.get('arenaBrandCancel').click();
        else f.module.stop();
        complete(new Blob(['stale'],{type:'video/mp4'}));
      }
      await job;
    }
    assert.equal(f.get('arenaShareVideo').hidden,true,action);
    assert.equal(f.get('arenaBrandDownload').hidden,true,action);
    await f.get('arenaShareVideo').click();
    assert.match(f.get('arenaBrandStatus').textContent,/Create or retry/,action);
  }
});

test('suspension retains uncertain submission identity and retry payload', async () => {
  const bodies=[];
  const f=fixture({speech:false,fetchImpl:async(_,o)=>{bodies.push(o.body);throw Error('offline');}});
  await prepareSubmission(f);await f.get('arenaSubmitVideo').click();
  f.loseCamera();f.module.suspend();f.module.render(true);
  await f.get('arenaSubmitVideo').click();
  assert.equal(bodies.length,2);assert.equal(bodies[0],bodies[1]);
  assert.equal(f.get('arenaVideoPlayback').hidden,false);
});


test('backgrounding before native sharing resolves preserves branded output and repeat sharing', async () => {
  let settle,shares=0;
  const f=fixture({speech:false,nativeShare:()=>{shares++;return new Promise(resolve=>{settle=resolve;});}});
  await prepareSubmission(f);await f.get('arenaBrandExport').click();
  const pending=f.get('arenaShareVideo').click();
  f.loseCamera();f.module.suspend();f.module.render(true);
  assert.equal(f.get('arenaShareVideo').disabled,true);
  assert.equal(f.get('arenaVideoPlayback').hidden,false);
  settle();await pending;
  assert.equal(f.get('arenaShareVideo').disabled,false);
  const again=f.get('arenaShareVideo').click();settle();await again;
  assert.equal(shares,2);
});
