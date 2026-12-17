(function(root){
'use strict';
async function validateExport(blob,{signal}={}){
 if(!blob?.size||!/^video\//.test(blob.type))throw Error('Encoded video is empty or has an invalid format.');
 const probe=root.document.createElement('video'),url=root.URL.createObjectURL(blob);
 let timer,abort;
 try{
 probe.muted=true;probe.playsInline=true;probe.preload='auto';
 await new Promise((resolve,reject)=>{
 let settled=false;
 const done=e=>{if(settled)return;settled=true;root.clearTimeout(timer);probe.onloadeddata=probe.onerror=probe.ondurationchange=probe.onseeked=null;signal?.removeEventListener('abort',abort);e?reject(e):resolve();};
 const check=()=>{
 if(!probe.videoWidth||!probe.videoHeight||probe.readyState<2)return;
 if(!Number.isFinite(probe.duration)){if(!probe.seeking){try{probe.currentTime=1e6;}catch(e){done(e);}}return;}
 if(probe.duration<59||probe.duration>62)return done(Error('Branded video duration is invalid: '+probe.duration.toFixed(1)+' seconds.'));
 done();
 };
 abort=()=>done(Error('Export cancelled'));signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)return abort();
 timer=root.setTimeout(()=>done(Error('Branded video could not be validated. Original video unchanged.')),15000);
 probe.onloadeddata=probe.ondurationchange=probe.onseeked=check;
 probe.onerror=()=>done(Error('Branded video cannot be decoded. Original video unchanged.'));
 probe.src=url;
 });
 return blob;
 }finally{root.clearTimeout(timer);signal?.removeEventListener('abort',abort);probe.pause();probe.removeAttribute('src');probe.load();root.URL.revokeObjectURL(url);}
}
async function exportVideo(blob,{signal,onProgress=()=>{},start=0}={}){
 if(!blob||!/^video\//.test(blob.type)||!Number.isFinite(start)||start<0)throw Error('Select a valid video.');
 const video=root.document.createElement('video'),canvas=root.document.createElement('canvas');
 const url=root.URL.createObjectURL(blob);let stream,recorder,raf,timeout,abort;
 try{
 video.muted=true;video.playsInline=true;video.preload='auto';
 await new Promise((resolve,reject)=>{
 const done=e=>{root.clearTimeout(timeout);video.onloadeddata=video.onerror=null;signal?.removeEventListener('abort',abort);e?reject(e):resolve();};
 abort=()=>done(Error('Export cancelled'));signal?.addEventListener('abort',abort,{once:true});
 if(signal?.aborted)return abort();
 timeout=root.setTimeout(()=>done(Error('Video loading timed out')),15000);
 video.onloadeddata=()=>done();video.onerror=()=>done(Error('Cannot decode video'));video.src=url;
 });
 if(!Number.isFinite(video.duration)){
 await new Promise((resolve,reject)=>{
 const done=e=>{root.clearTimeout(timeout);video.removeEventListener('durationchange',check);video.removeEventListener('seeked',check);signal?.removeEventListener('abort',abort);e?reject(e):resolve();};
 const check=()=>{if(Number.isFinite(video.duration))done();};
 abort=()=>done(Error('Export cancelled'));signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)return abort();
 timeout=root.setTimeout(()=>done(Error('Could not determine video duration')),10000);
 video.addEventListener('durationchange',check);video.addEventListener('seeked',check);
 try{video.currentTime=1e6;check();}catch(e){done(e);}
 });
 }
 if(!Number.isFinite(video.duration)||video.duration-start<59.5)throw Error('Select a full 60-second video interval.');
 if(video.currentTime!==start||video.seeking){await new Promise((resolve,reject)=>{const done=e=>{root.clearTimeout(timeout);video.onseeked=null;signal?.removeEventListener('abort',abort);e?reject(e):resolve();};abort=()=>done(Error('Export cancelled'));signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)return abort();timeout=root.setTimeout(()=>done(Error('Seek timed out')),10000);video.onseeked=()=>done();video.currentTime=start;});}
 const scale=Math.min(1,1280/Math.max(video.videoWidth,video.videoHeight));
 canvas.width=Math.max(2,Math.floor(video.videoWidth*scale/2)*2);canvas.height=Math.max(2,Math.floor(video.videoHeight*scale/2)*2);
 const ctx=canvas.getContext('2d');if(!ctx||!canvas.captureStream||!root.MediaRecorder||!root.MileleChallengeBranding)throw Error('Branded export is unavailable on this browser.');
 const draw=()=>{ctx.drawImage(video,0,0,canvas.width,canvas.height);root.MileleChallengeBranding.draw(ctx,canvas.width,canvas.height,Math.max(0,video.currentTime-start));};
 draw();stream=canvas.captureStream(24);
 const mime=['video/mp4','video/webm;codecs=vp8','video/webm'].find(t=>root.MediaRecorder.isTypeSupported?.(t));
 recorder=new root.MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:2000000});
 const encoded=await new Promise((resolve,reject)=>{
 let chunks=[],finished=false,stopping=false;
 const fail=e=>{if(finished)return;finished=true;reject(e);};
 abort=()=>fail(Error('Export cancelled'));signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)return abort();
 recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
 recorder.onerror=()=>fail(Error('Video export failed'));
 recorder.onstop=()=>{if(finished)return;finished=true;const result=new root.Blob(chunks,{type:recorder.mimeType||mime||'video/webm'});result.size?resolve(result):reject(Error('Empty export'));};
 const tick=()=>{if(finished||stopping)return;try{draw();const elapsed=video.currentTime-start;onProgress(Math.min(1,elapsed/60));if(elapsed>=60||video.ended){if(elapsed<59.5)return fail(Error('Video ended early'));stopping=true;video.pause();recorder.stop();return;}raf=root.requestAnimationFrame(tick);}catch(e){fail(e);}};
 timeout=root.setTimeout(()=>fail(Error('Export timed out')),90000);
 // Do not record playback startup or explicit buffering gaps.
 const pauseCapture=()=>{if(!finished&&!stopping&&recorder.state==='recording'){try{recorder.pause();}catch(e){fail(e);}}};
 const resumeCapture=()=>{if(!finished&&!stopping&&recorder.state==='paused'){try{recorder.resume();}catch(e){fail(e);}}};
 video.onwaiting=video.onstalled=pauseCapture;
 video.onplaying=resumeCapture;
 try{Promise.resolve(video.play()).then(()=>{if(finished)return;draw();recorder.start(1000);tick();},fail).catch(fail);}catch(e){fail(e);}
 });
 stream?.getTracks().forEach(t=>t.stop());
 root.clearTimeout(timeout);signal?.removeEventListener('abort',abort);
 return await validateExport(encoded,{signal});
 }finally{root.clearTimeout(timeout);root.cancelAnimationFrame(raf);signal?.removeEventListener('abort',abort);video.onwaiting=video.onstalled=video.onplaying=null;video.pause();if(recorder&&recorder.state!=='inactive'){try{recorder.stop();}catch(_){}}stream?.getTracks().forEach(t=>t.stop());video.removeAttribute('src');video.load();root.URL.revokeObjectURL(url);}
}
root.MileleChallengeExport=Object.freeze({exportVideo,validateExport});
})(window);
