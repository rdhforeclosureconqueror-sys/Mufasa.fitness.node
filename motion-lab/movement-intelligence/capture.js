(function(window,document){
  "use strict";
  const $=id=>document.getElementById(id);
  const video=$("miCameraVideo"), overlay=$("overlay"), enable=$("miEnableCamera"), disable=$("miDisableCamera"),
    record=$("miRecord"), stop=$("miStopRecording"), status=$("miCaptureStatus"), view=$("miCaptureView"),
    duration=$("miCaptureDuration"), save=$("miSaveCapture"), use=$("miUseCapture"), summary=$("miCaptureSummary"), discard=$("miDiscardCapture");
  if(!video||!enable||!window.PoseRuntime||!window.PocketPTMovementRecorder||!window.RuntimeState)return;
  const api=window.PocketPTMovementRecorder;
  const MIN_CONFIDENCE=0.35; // Existing MovementRecorder evidence floor.
  const pose=window.PoseRuntime;
  const dependencies=[
    "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.14.0/dist/tf.es2017.min.js",
    "https://cdn.jsdelivr.net/npm/@tensorflow-models/pose-detection@2.1.3/dist/pose-detection.min.js"
  ];
  window.RuntimeState.initHeadRuntime({initialScripts:[],poseScripts:dependencies});
  // Isolate this recorder from unrelated or late global pose events.
  const evidence=new EventTarget();
  let generation=0,stream=null,detector=null,loop=null,pending=false,readyAt=0,countdown=null,remaining=0,latest=null;
  let readyTimer=null, saved=false, saving=false, externalBusy=false;
  const recorder=new api.MovementRecorder({eventTarget:evidence,cameraState:()=>({
    live:!!stream?.getVideoTracks().some(t=>t.readyState==="live"),
    facingMode:stream?.getVideoTracks()[0]?.getSettings?.().facingMode||"unknown",
    isMirrored:false,flipHorizontal:true
  })});
  const say=message=>{if(status.textContent!==message)status.textContent=message;};
  const live=()=>!!stream?.getVideoTracks().some(t=>t.readyState==="live");
  const fresh=()=>live()&&Date.now()-readyAt<900;
  const capturing=()=>recorder.state==="RECORDING";
  function controls(){
    enable.disabled=externalBusy||pending||live()||capturing()||saving;
    disable.disabled=!pending&&!stream;
    record.disabled=externalBusy||saving||pending||!fresh()||capturing()||countdown!==null||!!(latest&&!saved);
    stop.disabled=!capturing()&&countdown===null;
    view.disabled=capturing()||countdown!==null;
    duration.disabled=view.disabled;
    save.disabled=saving||!latest||!latest.frames.length||saved||capturing();
    use.disabled=saving||!latest||!latest.frames.length||capturing();
    discard.disabled=saving||!latest||saved||capturing();
  }
  function clearCountdown(){if(countdown!==null)window.clearInterval(countdown);countdown=null;remaining=0;}
  function shutdown(reason,message){
    generation++;clearCountdown();
    if(readyTimer!==null)window.clearInterval(readyTimer);readyTimer=null;
    readyAt=0;
    if(capturing())recorder.stop(reason);
    loop?.stop();loop=null;
    // The runtime guards in-flight inference after stop. Retain no active camera.
    try{detector?.dispose?.();}catch(_){}detector=null;
    const old=stream;stream=null;
    old?.getTracks().forEach(t=>t.stop());
    video.pause();video.srcObject=null;
    overlay?.getContext("2d")?.clearRect(0,0,overlay.width,overlay.height);
    say(message);controls();
  }
  function observedReady(packet){
    try {
      const frame=api.normalizePacket(packet,{isMirrored:false});
      if(!frame||frame.presentationOnly||!frame.confidence.bodyDetected||frame.confidence.overall<MIN_CONFIDENCE)return false;
      const observed=name=>{const j=frame.jointEvidence?.[name];return j?.authoritative===true&&j.provenance==="OBSERVED_MODEL"&&j.detectorConfidence>=MIN_CONFIDENCE&&j.trackingConfidence>=MIN_CONFIDENCE;};
      const chain=side=>["shoulder","elbow","wrist","hip","knee","ankle"].every(j=>observed(side+"_"+j));
      return view.value==="side"?(chain("left")||chain("right")):chain("left")&&chain("right");
    }catch(_){return false;}
  }
  function readiness(){
    if(pending||!live()||capturing()||countdown!==null)return;
    say(fresh()?(latest&&!saved?"Recording captured. Save or discard it before recording again.":"Ready to record."):
      "Tracking: position your whole body in the camera view.");
    controls();
  }
  enable.addEventListener("click",async()=>{
    if(externalBusy||pending||live())return;
    if(!navigator.mediaDevices?.getUserMedia){say("Camera unavailable. Open this page in a supported secure browser.");return;}
    const token=++generation;pending=true;say("Connecting camera…");controls();
    try {
      const acquired=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"user"},width:{ideal:640},height:{ideal:480}}});
      if(token!==generation){acquired.getTracks().forEach(t=>t.stop());return;}
      stream=acquired;
      stream.getVideoTracks().forEach(t=>t.addEventListener("ended",()=>{if(token===generation)shutdown("camera_stopped","Camera disconnected.");},{once:true}));
      video.srcObject=stream;
      await video.play();
      if(token!==generation)return;
      say("Loading MoveNet…");
      const loaded=await pose.initMoveNetDetector({mobileDevice:true});
      if(token!==generation){loaded?.dispose?.();return;}
      detector=loaded;
      loop=pose.startPoseLoop({detector,video,isRunning:()=>token===generation&&live(),
        onPoseFrame:detail=>{
          if(token!==generation||!live())return;
          readyAt=observedReady(detail.poseObservation||detail.posePacket)?Date.now():0;
          evidence.dispatchEvent(new CustomEvent("pose-runtime:frame",{detail}));
          readiness();
        },
        onError:()=>{if(token===generation)shutdown("tracking_error","Tracking failed. Enable camera to retry.");}
      });
      readyTimer=window.setInterval(readiness,250);
      say("Tracking: position your whole body in the camera view.");
    }catch(error){
      if(token===generation)shutdown("camera_stopped",error?.name==="NotAllowedError"?"Camera permission denied. Allow camera access and retry.":"Camera or tracking unavailable. Enable camera to retry.");
    }finally{pending=false;controls();}
  });
  disable.addEventListener("click",()=>shutdown("camera_stopped","Camera off."));
  view.addEventListener("change",()=>{readyAt=0;readiness();});
  record.addEventListener("click",()=>{
    if(record.disabled||!fresh())return;
    remaining=3;say("Recording starts in 3…");countdown=window.setInterval(()=>{
      if(!live()||!fresh()){clearCountdown();say("Tracking lost. Reposition and try again.");controls();return;}
      remaining--;
      if(remaining>0){say("Recording starts in "+remaining+"…");return;}
      clearCountdown();
      try{
        recorder.start({label:"Untitled movement "+new Date().toISOString(),durationMs:Number(duration.value),captureView:view.value});
        latest=null;saved=false;summary.textContent="";
        say("Recording… perform your movement.");controls();
      }catch(_){say("Recording could not start. Try again.");controls();}
    },1000);
    controls();
  });
  stop.addEventListener("click",()=>{
    if(countdown!==null){clearCountdown();readiness();return;}
    if(capturing())recorder.stop("manual");
  });
  recorder.subscribe(snapshot=>{
    if(snapshot.state==="RECORDING"){
      say("Recording… "+Math.floor((Date.now()-snapshot.startedAt)/1000)+" seconds");
    }else if(snapshot.state==="RECORDED"){
      latest=snapshot.latest;saved=false;
      summary.textContent=latest.summary.frameCount+" captured frames · "+latest.summary.usableFrameCount+" usable · "+(latest.summary.durationMs/1000).toFixed(1)+" seconds. "+(latest.frames.length?"Save the skeletal evidence or analyze it.":"No frames captured; retry.");
      if(latest.frames.length===0)saved=true;
      say("Recording ended.");controls();
      // Release the camera when the take ends, even at the automatic limit.
      if(stream)window.queueMicrotask(()=>{if(!capturing()&&stream)shutdown("duration_complete","Recording ended. Camera off.");});
    }
  });
  // Saving is confirmed only after the IndexedDB transaction commits.
  save.addEventListener("click",async()=>{
    if(!latest?.frames.length||saving)return;
    const take=latest;saving=true;controls();
    try{
      if(!window.PocketPTMILibrary)throw Error("library_unavailable");
      await window.PocketPTMILibrary.save(take);
      if(latest===take)saved=true;
      say("Recording saved to My Recordings.");
      $("miLibrary").scrollIntoView({block:"start"});
    }catch(error){
      say(error?.message==="library_full"?"Library full. Export and delete a saved take first.":"Could not save locally. Current take retained; use advanced export to back it up.");
    }finally{saving=false;controls();}
  });
  discard.addEventListener("click",()=>{
    if(!latest||saved||saving||!window.confirm("Discard this unsaved recording?"))return;
    latest=null;saved=false;recorder.reset();summary.textContent="";say("Unsaved recording discarded.");controls();
  });
  use.addEventListener("click",()=>{
    if(!latest?.frames.length)return;
    const input=$("miImportFile");
    try{
      const transfer=new DataTransfer();
      transfer.items.add(new File([JSON.stringify(latest)],latest.recordingId+".json",{type:"application/json"}));
      input.files=transfer.files;input.dispatchEvent(new Event("change",{bubbles:true}));
      $("miOfflineImport").scrollIntoView({block:"start"});$("miAnalyze").focus({preventScroll:true});
      // Transfer is not persistence; still require export before overwriting.
    }catch(_){say("Automatic transfer unavailable. Export JSON and choose it in Analyze.");}
  });
  $("miExportUnsaved")?.addEventListener("click",()=>{
    if(latest?.frames.length)try{window.PocketPTMILibrary.download(JSON.stringify(latest),latest.recordingId);}catch(_){say("Export failed. Current take retained.");}
    else say("No recording available to export.");
  });
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&(stream||pending))shutdown("camera_stopped","Camera off while page is hidden.");});
  window.addEventListener("pagehide",()=>shutdown("camera_stopped","Camera off."));
  window.PocketPTMICapture=Object.freeze({
    acquireExternal(){if(externalBusy||pending||live()||capturing()||saving||countdown!==null||(latest&&!saved))return false;externalBusy=true;controls();return true;},
    releaseExternal(){externalBusy=false;controls();}
  });
  controls();
})(window,document);
