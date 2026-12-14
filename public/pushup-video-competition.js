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
class CompetitionRecordingController{
 constructor({video,overlay,drawPose,canStart=()=>false,onState=()=>{},onComplete=()=>{},onError=()=>{}}){Object.assign(this,{video,overlay,drawPose,canStart,onState,onComplete,onError});this.state='idle';this.generation=0;}
 start(){
  if(!isVisualOnlyEnabled()||this.state!=='idle'||!this.canStart()||!this.video.videoWidth)return false;
  const token=++this.generation;this.state='preparing';this.onState(this.state);this.timer=global.setTimeout(()=>{if(token===this.generation)this.begin(token);},3000);return true;
 }
 begin(token){
  try{
   if(!this.canStart())throw Error('Camera unavailable');
   const R=global.MediaRecorder;if(!R)throw Error('Recording unsupported');
   const canvas=global.document.createElement('canvas');const scale=Math.min(1,1280/this.video.videoWidth,720/this.video.videoHeight);canvas.width=Math.max(2,Math.floor(this.video.videoWidth*scale/2)*2);canvas.height=Math.max(2,Math.floor(this.video.videoHeight*scale/2)*2);
   const ctx=canvas.getContext('2d');if(!ctx||!canvas.captureStream)throw Error('Canvas recording unsupported');
   const draw=()=>{ctx.drawImage(this.video,0,0,canvas.width,canvas.height);if(this.drawPose)this.drawPose(canvas,ctx);};draw();
   this.stream=canvas.captureStream(24);for(const t of this.stream.getAudioTracks()){this.stream.removeTrack(t);t.stop();}
   const mime=chooseMime(R);this.recorder=new R(this.stream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:1200000});const rec=this.recorder;let chunks=[],bytes=0;
   rec.ondataavailable=e=>{if(token!==this.generation)return;bytes+=e.data.size;if(bytes>MAX_BYTES){chunks=[];this.fail(Error('Video exceeds 12 MiB'));return;}if(e.data.size)chunks.push(e.data);};
   rec.onerror=()=>{if(token===this.generation)this.fail(Error('Recording failed'));};
   rec.onstop=()=>{if(token!==this.generation)return;const blob=new global.Blob(chunks,{type:rec.mimeType||mime});chunks=[];this.cleanup();if(!blob.size){this.onError(Error('Empty recording'));return;}this.onComplete(blob);};
   rec.start(1000);this.state='recording';this.onState(this.state);const deadline=global.performance.now()+60000;
   const tick=()=>{if(token!==this.generation||this.state!=='recording')return;try{if(global.performance.now()>=deadline){this.finish();return;}draw();this.raf=global.requestAnimationFrame(tick);}catch(e){this.fail(e);}};
   this.raf=global.requestAnimationFrame(tick);this.timer=global.setTimeout(()=>{if(token===this.generation)this.finish();},60000);
  }catch(e){this.fail(e);}
 }
 finish(){if(this.state!=='recording')return;this.state='stopping';this.onState(this.state);global.cancelAnimationFrame(this.raf);global.clearTimeout(this.timer);try{this.recorder.stop();}catch(e){this.fail(e);}}
 cleanup(){global.clearTimeout(this.timer);global.cancelAnimationFrame(this.raf);for(const t of this.stream?.getTracks()||[])t.stop();this.stream=null;this.recorder=null;this.state='idle';this.onState(this.state);}
 cancel(){++this.generation;try{if(this.recorder&&this.recorder.state!=='inactive')this.recorder.stop();}finally{this.cleanup();}}
 fail(e){this.cancel();this.onError(e);}
}
class CompetitionReview {
 constructor({url=global.URL,onChange=()=>{}}={}){this.url=url;this.onChange=onChange;this.blob=null;this.objectUrl=null;this.count=null;}
 load(blob){if(!blob||!blob.size||blob.size>MAX_BYTES||!/^video\//.test(blob.type))throw Error('Invalid recording');const next=this.url.createObjectURL(blob);this.clear();this.blob=blob;this.objectUrl=next;this.onChange(this);return next;}
 setCount(value){if(!this.blob||!/^\d+$/.test(String(value))||!Number.isSafeInteger(Number(value))||Number(value)>10000){this.count=null;return false;}this.count=Number(value);return true;}
 draft(){return this.blob&&this.count!==null?{video:this.blob,claimedCount:this.count,status:'unverified'}:null;}
 clear(){if(this.objectUrl)this.url.revokeObjectURL(this.objectUrl);this.blob=null;this.objectUrl=null;this.count=null;this.onChange(this);}
}
global.PushUpVideoCompetition=Object.freeze({CompetitionReview,INTERNAL_FLAG,isVisualOnlyEnabled,VisualOnlyCompetitionMode,CompetitionRecordingController,chooseMime,MAX_BYTES});
})(window);
