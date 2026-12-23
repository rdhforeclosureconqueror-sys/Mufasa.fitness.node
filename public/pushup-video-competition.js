(function installPushUpVideoCompetition(global){
'use strict';
const INTERNAL_FLAG='pushupCompetitionVisualOnly';
function isVisualOnlyEnabled(){return global.__MUFASA_INTERNAL_FLAGS__?.[INTERNAL_FLAG]===true;}
class VisualOnlyCompetitionMode{
 constructor({canvas,renderer}){if(!canvas||!renderer)throw new Error('A competition overlay canvas and renderer are required.');this.canvas=canvas;this.renderer=renderer;this.enabled=false;this.lastFrame=null;}
 enable(){if(!isVisualOnlyEnabled())return false;this.enabled=true;this.canvas.hidden=false;this.canvas.setAttribute('aria-hidden','false');return true;}
 observePose(frame){if(!this.enabled||!frame)return false;this.lastFrame=frame;this.renderer.draw(frame,'rgba(91, 192, 255, .95)');return true;}
 resize(transform){if(!this.enabled||!transform)return;this.renderer.setTransform(transform);if(this.lastFrame)this.renderer.draw(this.lastFrame,'rgba(91, 192, 255, .95)');}
 disable(){this.enabled=false;this.lastFrame=null;this.renderer.context?.clearRect(0,0,this.canvas.width,this.canvas.height);this.canvas.hidden=true;this.canvas.setAttribute('aria-hidden','true');}
}

// Internal capture primitive. No network, scoring, or persistent storage.
const MAX_BYTES=12*1024*1024;
function chooseMime(Recorder){return ['video/mp4','video/webm;codecs=vp8','video/webm'].find(t=>Recorder.isTypeSupported?.(t))||'';}
const DURATION_MS = 60000;
function videoFrameRect(sourceWidth, sourceHeight, width, height) {
 const scale = Math.min(width / sourceWidth, height / sourceHeight);
 const w = sourceWidth * scale, h = sourceHeight * scale;
 return {x:(width - w) / 2, y:(height - h) / 2, w, h, scale};
}

class CompetitionRecordingController {
 constructor({video, drawPose, enabled = isVisualOnlyEnabled, prepare, monitorCamera = false,
   canStart = () => false, onState = () => {}, onRemaining = () => {}, onComplete = () => {}, onError = () => {}, onClock = null}) {
  Object.assign(this, {video, drawPose, enabled, prepare, monitorCamera, canStart, onState, onRemaining, onComplete, onError});
  this.state = 'idle';
  this.generation = 0;
  this.onClock = typeof onClock === 'function' ? onClock : null;
  this.clockActive = false;
 }

 emitClock(phase, now) {
  if (!this.onClock) return;
  try {
   this.onClock(Object.freeze({phase, generation:this.generation, startedAt:this.startedAt,
    deadline:this.deadline, now, elapsedMs:Math.max(0,Math.min(DURATION_MS,now-this.startedAt))}));
  } catch (_) {
   // Optional presentation must never interrupt official evidence recording.
   this.onClock = null;
  }
 }

 start() {
  if (!this.enabled() || this.state !== 'idle' || !this.canStart() || !this.video.videoWidth) return false;
  const token = ++this.generation;
  this.state = 'preparing';
  this.onState(this.state);
  if (this.prepare) {
   this.preparation = new global.AbortController();
   const signal = this.preparation.signal;
   try {
    Promise.resolve(this.prepare(signal, () => this.begin(token))).catch(error => {
     if (this.generation === token) this.fail(error);
    });
   } catch (error) {
    this.fail(error);
   }
  } else {
   this.timer = global.setTimeout(() => this.begin(token), 3000);
  }
  return true;
 }

 begin(token) {
  if (token !== this.generation || this.state !== 'preparing') return;
  try {
   if (!this.canStart()) throw Error('The camera is unavailable. Enable it and try again.');
   const Recorder = global.MediaRecorder;
   if (!Recorder) throw Error('Video recording is unavailable in this browser.');
   const canvas = global.document.createElement('canvas');
   const {videoWidth, videoHeight} = this.video;
   const portrait = videoHeight > videoWidth;
   const scale = Math.min(1, (portrait ? 720 : 1280) / videoWidth, (portrait ? 1280 : 720) / videoHeight);
   canvas.width = Math.max(2, Math.floor(videoWidth * scale / 2) * 2);
   canvas.height = Math.max(2, Math.floor(videoHeight * scale / 2) * 2);
   const ctx = canvas.getContext('2d');
   let overlayAvailable = Boolean(this.drawPose);
   const draw = () => {
    const rect = videoFrameRect(this.video.videoWidth, this.video.videoHeight, canvas.width, canvas.height);
    ctx.clearRect?.(0, 0, canvas.width, canvas.height);
    ctx.drawImage(this.video, rect.x, rect.y, rect.w, rect.h);
    if (overlayAvailable) {
     try {this.drawPose(canvas, ctx, rect);} catch (_) {overlayAvailable = false;}
    }
   };
   if (!ctx || !canvas.captureStream) throw Error('Video recording with this camera is unavailable in this browser.');
   draw();
   this.stream = canvas.captureStream(24);
   for (const track of this.stream.getAudioTracks()) {this.stream.removeTrack(track); track.stop();}
   const mime = chooseMime(Recorder);
   const recorder = new Recorder(this.stream, {...(mime ? {mimeType:mime} : {}), videoBitsPerSecond:1200000});
   this.recorder = recorder;
   let chunks = [], bytes = 0;
   recorder.ondataavailable = ({data}) => {
    if (token !== this.generation) return;
    bytes += data.size;
    if (bytes > MAX_BYTES) {chunks = []; this.fail(Error('Video exceeds 12 MiB. Please retake the challenge.')); return;}
    if (data.size) chunks.push(data);
   };
   recorder.onerror = () => {
    if (token === this.generation) this.interrupt('Recording failed. Please retake the challenge.');
   };
   recorder.onpause = () => {
    if (token === this.generation) this.interrupt();
   };
   recorder.onstop = () => {
    if (token !== this.generation) return;
    if (this.state !== 'stopping') {this.interrupt(); return;}
    const blob = new global.Blob(chunks, {type:recorder.mimeType || mime});
    chunks = [];
    this.cleanup();
    if (!blob.size) {this.onError(Error('The camera recorded an empty video. Please retake the challenge.')); return;}
    this.onComplete(blob);
   };

   recorder.start(1000);
   this.state = 'recording';
   const startedAt = global.performance.now();
   this.startedAt = startedAt;
   this.deadline = startedAt + DURATION_MS;
   this.clockActive = true;
   let remaining = 60, lastDraw = startedAt, lastVideoTime = this.video.currentTime, lastVideoAt = startedAt;
   const checkCamera = now => {
    if (!this.monitorCamera) return true;
    if (!this.canStart() || this.video.readyState < 2 || now - lastVideoAt > 1500) {
     this.interrupt('The camera feed was interrupted. Please retake the challenge.');
     return false;
    }
    if (this.video.currentTime !== lastVideoTime) {
     lastVideoTime = this.video.currentTime;
     lastVideoAt = now;
    }
    return true;
   };
   const tick = () => {
    if (token !== this.generation || this.state !== 'recording') return;
    const now = global.performance.now();
    if (!checkCamera(now)) return;
    if (now >= this.deadline) {this.finish(); return;}
    this.emitClock('tick', now);
    const seconds = Math.ceil((this.deadline - now) / 1000);
    if (remaining !== seconds) {remaining = seconds; this.onRemaining(seconds);}
    try {
     if (now - lastDraw >= 1000 / 24) {
      draw();
      lastDraw = now - ((now - lastDraw) % (1000 / 24));
     }
     this.raf = global.requestAnimationFrame(tick);
    } catch (error) {this.fail(error);}
   };
   const stopOnDeadline = () => {
    if (token !== this.generation || this.state !== 'recording') return;
    const now = global.performance.now();
    if (now < this.deadline) {this.timer = global.setTimeout(stopOnDeadline, this.deadline - now); return;}
    if (checkCamera(now)) this.finish();
   };
   this.onState(this.state);
   this.onRemaining(remaining);
   this.emitClock('start', startedAt);
   this.raf = global.requestAnimationFrame(tick);
   this.timer = global.setTimeout(stopOnDeadline, DURATION_MS);
  } catch (error) {this.fail(error);}
 }

 finish() {
  if (this.state !== 'recording') return;
  const now = global.performance.now();
  if (now < this.deadline || now > this.deadline + 1000) {this.interrupt(); return;}
  this.state = 'stopping';
  this.clockActive = false;
  this.emitClock('finish', this.deadline);
  this.onState(this.state);
  global.cancelAnimationFrame(this.raf);
  global.clearTimeout(this.timer);
  this.timer = global.setTimeout(() => this.interrupt('The video could not be finalized. Please retake the challenge.'), 5000);
  try {this.recorder.stop();} catch (error) {this.fail(error);}
 }

 cleanup() {
  global.clearTimeout(this.timer);
  global.cancelAnimationFrame(this.raf);
  this.preparation?.abort();
  this.preparation = null;
  for (const track of this.stream?.getTracks() || []) track.stop();
  this.stream = null;
  this.recorder = null;
  this.state = 'idle';
  this.onState(this.state);
 }

 cancel() {
  if (this.state === 'idle') return;
  if (this.clockActive) {
   this.clockActive = false;
   this.emitClock('cancel', global.performance.now());
  }
  ++this.generation;
  try {
   if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
  } catch (_) {
   // Recorder failures can race the camera shutdown.
  } finally {this.cleanup();}
 }

 interrupt(message = 'Recording was interrupted. Please retake the challenge.') {
  if (this.state !== 'idle') this.fail(Error(message));
 }

 fail(error) {this.cancel(); this.onError(error);}
}
class CompetitionReview {
 constructor({url=global.URL,onChange=()=>{}}={}){this.url=url;this.onChange=onChange;this.blob=null;this.objectUrl=null;this.count=null;}
 load(blob){if(!blob||!blob.size||blob.size>MAX_BYTES||!/^video\//.test(blob.type))throw Error('Invalid recording');const next=this.url.createObjectURL(blob);this.clear();this.blob=blob;this.objectUrl=next;this.onChange(this);return next;}
 setCount(value){if(!this.blob||!/^\d+$/.test(String(value))||!Number.isSafeInteger(Number(value))||Number(value)>10000){this.count=null;return false;}this.count=Number(value);return true;}
 draft(){return this.blob&&this.count!==null?{video:this.blob,claimedCount:this.count,status:'unverified'}:null;}
 clear(){if(this.objectUrl)this.url.revokeObjectURL(this.objectUrl);this.blob=null;this.objectUrl=null;this.count=null;this.onChange(this);}
}
global.PushUpVideoCompetition=Object.freeze({CompetitionReview,INTERNAL_FLAG,isVisualOnlyEnabled,VisualOnlyCompetitionMode,CompetitionRecordingController,videoFrameRect,chooseMime,MAX_BYTES});
})(window);
