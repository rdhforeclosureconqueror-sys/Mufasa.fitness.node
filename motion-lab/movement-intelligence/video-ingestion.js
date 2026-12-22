(function(window,document){
  "use strict";
  const $=id=>document.getElementById(id), input=$("miVideoFile"), video=$("miVideoPreview"), view=$("miVideoView"), model=$("miVideoModel"),
    start=$("miVideoStart"), length=$("miVideoLength"), sampling=$("miVideoSampling"), process=$("miVideoProcess"), cancel=$("miVideoCancel"),
    save=$("miVideoSave"), use=$("miVideoUse"), clear=$("miVideoClear"), status=$("miVideoStatus"), progress=$("miVideoProgress");
  const mirror=$("miVideoMirror"),directStart=$("miDirectMotionStart");
  const api=window.PocketPTMIVideoEvidence;
  if(!input||!api||!window.PoseRuntime)return;
  let url=null, file=null, durationMs=0, take=null, saved=false, busy=false, controller=null, loadingTimer=null,probedDuration=false;
  const say=message=>status.textContent=message;
  function controls(){
    input.disabled=busy;view.disabled=busy;model.disabled=busy;start.disabled=busy;length.disabled=busy||sampling?.value==="attempt";if(sampling)sampling.disabled=busy;
    process.disabled=busy||!durationMs||!file||!!(take&&!saved)||typeof video.requestVideoFrameCallback!=="function";
    cancel.disabled=!busy||!controller||controller.signal.aborted;
    save.disabled=busy||!take||saved;use.disabled=busy||!take;
    use.textContent=take?.contract?.media?.attemptKind==="push_up_60_seconds"?"Use for attempt replay":"Use in analysis";
    if(mirror)mirror.disabled=busy||!take||!window.PocketPTMIUniversalImport;
    if(directStart)directStart.disabled=busy;
    clear.disabled=busy||(!file&&!take);
    video.controls=!busy;
    video.classList.toggle('mi-decoding',busy&&!!controller);
  }
  function release(){
    window.clearTimeout(loadingTimer);loadingTimer=null;
    video.pause();video.removeAttribute("src");video.load();
    if(url)URL.revokeObjectURL(url);url=null;file=null;durationMs=0;probedDuration=false;input.value="";
  }
  function reset(){
    release();take=null;saved=false;progress.value=0;controls();
  }
  function abandon(){
    return !take||saved||window.confirm("Discard the unsaved video evidence?");
  }
  directStart?.addEventListener("click",()=>{
    if(busy)return;
    view.value="front";sampling.value="baseline";sampling.dispatchEvent(new Event("change"));
    length.value="5";start.value="0";
    $("miVideo").scrollIntoView({block:"start"});input.focus({preventScroll:true});
    say("Movement reconstruction: choose a front-facing video, process 5–10 seconds, then Build movement avatar directly.");
  });
  input.addEventListener("change",()=>{
    const next=input.files?.[0];
    if(!abandon()){input.value="";return;}
    reset();if(!next)return;
    try{
      api.validateFile(next);file=next;url=URL.createObjectURL(next);
      say("Loading local video preview…");video.src=url;video.load();
      loadingTimer=window.setTimeout(()=>{if(!durationMs&&!busy){reset();say("Video could not be decoded. Try a supported MP4, MOV or WebM.");}},15000);
    }catch(_){reset();say("Choose a nonempty MP4, MOV or WebM video no larger than 100 MiB.");}
    controls();
  });
  function readMetadata(){
    if(!file||busy||durationMs)return;
    if(video.duration===Infinity){
      // Some Arena MediaRecorder WebM files reveal their duration only on seek.
      if(!probedDuration){
        probedDuration=true;
        try{video.currentTime=1e6;}catch(_){reset();say("Video duration could not be read. Try a supported MP4, MOV or WebM.");}
      }
      return;
    }
    if(!video.videoWidth||!video.videoHeight)return;
    window.clearTimeout(loadingTimer);loadingTimer=null;
    if(!Number.isFinite(video.duration)||video.duration<3||!video.videoWidth||!video.videoHeight){reset();say("Video must contain at least three seconds of decodable footage.");return;}
    durationMs=Math.floor(video.duration*1000);
    if(probedDuration)video.currentTime=0;
    start.max=String(Math.max(0,(durationMs-3000)/1000));start.value="0";
    length.value=sampling?.value==="attempt"?"60":String(Math.min(5,Math.floor(durationMs/1000)));
    say(typeof video.requestVideoFrameCallback==="function"?"Preview ready. Choose the movement segment and process the video.":"This browser cannot provide decoded-frame timestamps. Use a current compatible browser.");
    controls();
  }
  for(const event of ["loadedmetadata","durationchange","seeked"])video.addEventListener(event,readMetadata);
  sampling?.addEventListener("change",()=>{
    const full=sampling.value==="attempt";
    length.max=sampling.value==="dense"?"15":"60";
    length.value=full?"60":String(Math.min(Number(length.max),Math.max(3,Number(length.value)||5)));
    say(full?"Choose the moment the attempt starts. Keep the athlete in a side view for the next 60 seconds.":"Choose the movement segment and process the video.");
    controls();
  });
  video.addEventListener("error",()=>{if(file&&!busy){reset();say("Unsupported or damaged video. Try a compatible MP4, MOV or WebM.");}});
  function abortError(){return new DOMException("Video processing canceled","AbortError");}
  // Snapshot the actual presented frame inside the browser callback; do not
  // substitute seek target or inference completion time for its media timestamp.
  function sampleAttempt(target,previous,signal,canvas,playback){
    return new Promise((resolve,reject)=>{
      if(signal.aborted){reject(abortError());return;}
      let callback=null,timer=null,finished=false;
      function finish(error,value){
        if(finished)return;finished=true;
        if(callback!==null)video.cancelVideoFrameCallback?.(callback);
        window.clearTimeout(timer);signal.removeEventListener("abort",onAbort);
        video.removeEventListener("error",onError);
        if(playback)video.pause();
        error?reject(error):resolve(value);
      }
      const onAbort=()=>finish(abortError()),onError=()=>finish(Error("video_decode_failed"));
      function request(){
        callback=video.requestVideoFrameCallback((_now,metadata)=>{
          callback=null;
          if(signal.aborted){finish(abortError());return;}
          const timestamp=Math.round(metadata.mediaTime*1000);
          // Never reuse an old frame, or infer a timestamp from currentTime.
          if(!Number.isSafeInteger(timestamp)||timestamp<=previous||Math.abs(timestamp-target)>250||
             (playback&&timestamp<target-50)){request();return;}
          try{
            if(!video.videoWidth||!video.videoHeight)throw Error("video_dimensions_missing");
            canvas.width=video.videoWidth;canvas.height=video.videoHeight;
            canvas.getContext("2d").drawImage(video,0,0);
            finish(null,{timestamp,width:canvas.width,height:canvas.height});
          }catch(error){finish(error);}
        });
      }
      signal.addEventListener("abort",onAbort,{once:true});video.addEventListener("error",onError,{once:true});
      timer=window.setTimeout(()=>finish(Error("decoded_frame_timeout")),playback?8000:2500);
      try{
        request();
        video.currentTime=(playback?Math.max(0,target-200):target)/1000;
        if(playback){
          video.muted=true;
          Promise.resolve(video.play()).catch(error=>{if(!finished)finish(Error("decoded_frame_playback_failed:"+(error?.name||"unknown")));});
        }
      }catch(error){finish(error);}
    });
  }
  async function sample(target,previous,signal,canvas){
    try{return await sampleAttempt(target,previous,signal,canvas,false);}
    catch(error){
      if(signal.aborted||error?.message!=="decoded_frame_timeout")throw error;
      say("Recovering stalled video frame at "+(target/1000).toFixed(1)+"s. Keep this page open…");
      try{return await sampleAttempt(target,previous,signal,canvas,true);}
      catch(retryError){
        if(signal.aborted)throw abortError();
        throw Error((retryError?.message||"decoded_frame_timeout")+" at "+(target/1000).toFixed(1)+"s");
      }
    }
  }
  // Decode in presentation order. A small canvas pool lets inference run
  // alongside playback, and pauses decoding when inference falls behind.
  function sampleSequentially({begin,end,interval,signal,onFrame,rate=.5}){
    return new Promise((resolve,reject)=>{
      const available=Array.from({length:4},()=>document.createElement("canvas"));
      const pending=[];
      const originalRate=video.playbackRate;
      let callback=null,timeout=null,processing=false,stopped=false,failure=null;
      let previous=-1,nextTarget=begin;
      const endVideo=()=>stop(),failVideo=()=>stop(Error("video_decode_failed")),abort=()=>stop(abortError());

      function watchdog(){
        window.clearTimeout(timeout);
        if(!stopped)timeout=window.setTimeout(()=>stop(Error("decoded_frame_timeout")),8000);
      }
      function completeIfReady(){
        if(!stopped||processing||pending.length)return;
        signal.removeEventListener("abort",abort);
        video.playbackRate=originalRate;
        failure?reject(failure):resolve();
      }
      function stop(error){
        if(stopped){
          if(error){failure=error;pending.length=0;completeIfReady();}
          return;
        }
        stopped=true;failure=error||null;
        if(failure)pending.length=0;
        video.pause();
        if(callback!==null)video.cancelVideoFrameCallback?.(callback);
        window.clearTimeout(timeout);
        video.removeEventListener("ended",endVideo);
        video.removeEventListener("error",failVideo);
        completeIfReady();
      }
      function request(){
        if(stopped||callback!==null||!available.length)return;
        callback=video.requestVideoFrameCallback(presented);
      }
      function resume(){
        if(stopped||!available.length)return;
        watchdog();
        request();
        if(video.paused)Promise.resolve(video.play()).catch(error=>{
          if(!stopped)stop(Error("decoded_frame_playback_failed:"+(error?.name||"unknown")));
        });
      }
      async function drain(){
        if(processing)return;
        processing=true;
        try{
          while(pending.length&&!failure){
            const frame=pending.shift();
            await onFrame(frame);
            available.push(frame.canvas);
            resume();
          }
        }catch(error){stop(error);}
        finally{processing=false;completeIfReady();}
      }
      function presented(_now,metadata){
        callback=null;
        if(stopped)return;
        const timestamp=Math.round(metadata.mediaTime*1000);
        if(!Number.isSafeInteger(timestamp)||video.seeking||timestamp<begin||timestamp<=previous){request();return;}
        previous=timestamp;
        watchdog();
        if(timestamp>=end||nextTarget>=end){stop();return;}
        // Quantize against media time with half an interval of rounding
        // tolerance so 30 fps source frames are not sampled every other frame.
        const limit=timestamp+interval/2;
        if(limit>=nextTarget){
          nextTarget+=interval*(Math.floor((limit-nextTarget)/interval)+1);
          const canvas=available.pop();
          try{
            const scale=Math.min(1,960/Math.max(video.videoWidth,video.videoHeight));
            const width=Math.max(1,Math.round(video.videoWidth*scale)),height=Math.max(1,Math.round(video.videoHeight*scale));
            if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
            canvas.getContext("2d").drawImage(video,0,0,width,height);
            pending.push({canvas,width,height,timestamp});
            if(!available.length)video.pause();
            void drain();
          }catch(error){stop(error);return;}
        }
        request();
      }
      signal.addEventListener("abort",abort,{once:true});
      video.addEventListener("ended",endVideo,{once:true});
      video.addEventListener("error",failVideo,{once:true});
      if(signal.aborted){abort();return;}
      try{
        video.muted=true;
        video.playbackRate=rate;
        video.currentTime=begin/1000;
        resume();
      }catch(error){stop(error);}
    });
  }
  process.addEventListener("click",async()=>{
    if(process.disabled||busy)return;
    const fullAttempt=sampling?.value==="attempt";
    const begin=Math.round(Number(start.value)*1000), span=fullAttempt?api.ATTEMPT_MS:Math.round(Number(length.value)*1000), end=begin+span;
    if(sampling?.value==="dense"&&span>15000){say("Dense sampling supports up to 15 seconds. Select Standard for longer recordings.");return;}
    if(fullAttempt&&view.value!=="side"){say("Full attempts require a side-view recording.");return;}
    try{api.validateWindow({startMs:begin,endMs:end,durationMs,fullAttempt});}
    catch(_){say(fullAttempt?"Choose a start followed by a full 60 seconds of footage.":"Choose a 3–60 second segment within the video.");return;}
    if(!window.PocketPTMICapture?.acquireExternal()){say("Finish, save or discard the current live-camera take and turn off its camera first.");return;}
    busy=true;controller=new AbortController();const signal=controller.signal;take=null;saved=false;progress.value=0;video.pause();controls();
    let detector=null;
    try{
      const moveNetVariant=model.value;
      const dense=sampling?.value==="dense";
      const sampleMs=dense?api.DENSE_SAMPLE_MS:api.SAMPLE_MS;
      say("Loading "+(moveNetVariant==="blazepose"?"BlazePose Full":"MoveNet "+moveNetVariant)+" for video…");
      detector=await window.PoseRuntime.initMoveNetDetector({mobileDevice:true,miVideoModel:moveNetVariant});
      if(signal.aborted)throw abortError();
      const builder=api.create({startMs:begin,endMs:end,durationMs,captureView:view.value,
        recordingId:"mvr-video-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,9),
        engineVersion:window.tf?.version?.tfjs||window.tf?.version_core,moveNetVariant,sampleMs,fullAttempt});
      let accepted=0;
      const onFrame=async({canvas,width,height,timestamp})=>{
        if(signal.aborted)throw abortError();
        const poses=await detector.estimatePoses(canvas,{flipHorizontal:true},timestamp);
        if(signal.aborted)throw abortError();
        builder.add({pose:poses?.[0]||null,width,height,mediaTimestampMs:timestamp});
        accepted++;
        progress.value=Math.round(100*(timestamp-begin)/span);
        say("Processing video… "+progress.value+"% · "+accepted+" decoded samples · "+sampleMs+" ms target");
      };
      if(dense||fullAttempt||span>15000){
        await sampleSequentially({begin,end,interval:sampleMs,signal,onFrame,rate:dense ? .5 : .75});
      }else{
        const canvas=document.createElement("canvas");
        let previous=-1;
        for(let target=begin+sampleMs;target<end;target+=sampleMs){
          if(signal.aborted)throw abortError();
          if(target<=previous)continue;
          const frame=await sample(target,previous,signal,canvas);
          if(frame&&frame.timestamp>=begin&&frame.timestamp<end&&frame.timestamp>previous){
            await onFrame({canvas,...frame});
            previous=frame.timestamp;
          }
        }
      }
      take=builder.finish();progress.value=100;
      say("Video processed: "+take.summary.usableFrameCount+"/"+take.summary.frameCount+" usable skeletal frames. Save or analyze the evidence. Model: "+moveNetVariant+" · "+sampleMs+" ms target.");
    }catch(error){
      take=null;
      if(signal.aborted){progress.value=0;release();say("Video processing canceled.");}
      else {const message=error?.message||"unknown_error";say("Video processing failed ("+message+"). "+(/(?:missing_dependency|missing detector dependency|script_load_failed|TensorFlow|WebGL|backend|tfRuntime)/i.test(message)?"Tracking engine could not initialize. Retry processing; changing the clip will not resolve this engine error.":/decoded_frame_(timeout|playback_failed)/.test(message)?"The browser stalled while decoding a frame. Retry with the page visible; no incomplete evidence was saved.":"Check the video and segment, then retry."));}
    }finally{
      try{detector?.dispose?.();}catch(_){}
      controller=null;busy=false;window.PocketPTMICapture.releaseExternal();controls();
    }
  });
  cancel.addEventListener("click",()=>{controller?.abort();say("Canceling video processing…");controls();});
  clear.addEventListener("click",()=>{if(!busy&&abandon()){reset();say("Choose a video to begin.");}});
  save.addEventListener("click",async()=>{
    if(!take||busy)return;busy=true;controls();
    try{await window.PocketPTMILibrary.save(take);saved=true;say("Video evidence saved to My Recordings.");$("miLibrary").scrollIntoView({block:"start"});}
    catch(_){say("Could not save locally. The processed evidence remains available.");}
    finally{busy=false;controls();}
  });
  mirror?.addEventListener("click",()=>{
    if(!take||busy)return;
    try{
      window.PocketPTMIUniversalImport.build(take);
      say("Movement targets ready. Generate the avatar in the preview below.");
    }catch(error){say("Movement reconstruction blocked: "+(error?.message||"invalid_recording"));}
  });
  use.addEventListener("click",()=>{
    if(take&&!busy)try{window.PocketPTMILibrary.transfer(JSON.stringify(take),take.recordingId,{fullAttempt:take.contract.media.attemptKind==="push_up_60_seconds",frontMotion:take.meta.captureView==="front"&&take.meta.requestedDurationMs>=5000&&take.meta.requestedDurationMs<=10000});}catch(_){say("Could not transfer recording. Save it and export from My Recordings.");}
  });
  window.PocketPTMIVideoPreview=Object.freeze({
    seek(recordingId,relativeMs){
      if(busy||!file||!url||!take||take.recordingId!==recordingId||!take.frames.some(frame=>frame.t===relativeMs))return false;
      const mediaMs=take.contract.media.startMs+relativeMs;
      if(!Number.isFinite(mediaMs)||mediaMs<0||mediaMs>durationMs)return false;
      try{video.pause();video.currentTime=mediaMs/1000;video.scrollIntoView({block:"center"});video.focus({preventScroll:true});return true;}catch(_){return false;}
    }
  });
  function leave(){controller?.abort();if(!controller)release();}
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&controller)leave();});
  window.addEventListener("pagehide",leave);
  controls();
})(window,document);
