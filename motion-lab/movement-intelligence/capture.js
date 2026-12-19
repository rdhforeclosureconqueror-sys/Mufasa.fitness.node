(function(window,document){
  "use strict";
  const $=id=>document.getElementById(id);
  const video=$("miCameraVideo"), overlay=$("overlay"), enable=$("miEnableCamera"), disable=$("miDisableCamera"),
    record=$("miRecord"), stop=$("miStopRecording"), status=$("miCaptureStatus"), view=$("miCaptureView"),
    duration=$("miCaptureDuration"), save=$("miSaveCapture"), use=$("miUseCapture"), summary=$("miCaptureSummary"), discard=$("miDiscardCapture");
  if(!video||!enable||!window.PoseRuntime||!window.PocketPTMovementRecorder||!window.RuntimeState)return;
  const refTop=$("miRefTop"),refBottom=$("miRefBottom"),refRecord=$("miRefRecord"),refReset=$("miRefReset"),refExport=$("miRefExport"),refStatus=$("miRefStatus"),refSide=$("miRefSide");
  const api=window.PocketPTMovementRecorder;
  const referenceEnabled=!!(refTop&&refBottom&&refRecord&&refReset&&refExport&&refStatus&&refSide);
  let referenceTimer=null,referenceTick=null,referenceDeadline=0,referenceFrames=[],referencePair={top:null,bottom:null},referenceLock=null,activeReference=null;
  const referenceSay=message=>{if(refStatus)refStatus.textContent=message;};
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
    record.disabled=referenceTimer!==null||externalBusy||saving||pending||!fresh()||capturing()||countdown!==null||!!(latest&&!saved);
    stop.disabled=!capturing()&&countdown===null;
    view.disabled=capturing()||countdown!==null||referenceTimer!==null;
    duration.disabled=view.disabled;
    save.disabled=saving||!latest||!latest.frames.length||saved||capturing();
    use.disabled=saving||!latest||!latest.frames.length||capturing();
    discard.disabled=saving||!latest||saved||capturing();
    referenceControls();
  }
  function referenceControls(){
    if(!referenceEnabled)return;
    const blocked=externalBusy||!live()||capturing()||saving||countdown!==null||referenceTimer!==null||!!(latest&&!saved)||view.value!=="side";
    refTop.disabled=blocked;refBottom.disabled=blocked||referencePair.top?.cameraSession!==generation;
    refRecord.disabled=blocked||referencePair.top?.cameraSession!==generation||referencePair.bottom?.cameraSession!==generation;
    refSide.disabled=referenceTimer!==null||capturing()||!!referencePair.top;
    refReset.disabled=capturing()||(referenceTimer===null&&!referencePair.top&&!referencePair.bottom);
    refExport.disabled=!referencePair.top&&!referencePair.bottom;
  }
  function cancelReference(){
    if(referenceTimer!==null)window.clearTimeout(referenceTimer);
    if(referenceTick!==null)window.clearInterval(referenceTick);
    referenceTimer=null;referenceTick=null;referenceDeadline=0;referenceFrames=[];
  }
  function clearReferences(message){
    cancelReference();referencePair={top:null,bottom:null};referenceLock=null;
    referenceSay(message);controls();
  }
  function referenceEvidence(detail){
    if(referenceTimer===null)return;
    const receivedAt=Date.now(),inferenceMs=detail.inferenceMs;
    try{
      const normalized=api.normalizePacket(detail.poseObservation||detail.posePacket,{isMirrored:false});
      if(!normalized||normalized.presentationOnly||!Number.isSafeInteger(normalized.timestamp)||!Number.isFinite(inferenceMs)||inferenceMs<0)return;
      const sourceAt=normalized.timestamp-Math.ceil(inferenceMs);
      if(normalized.timestamp>receivedAt||sourceAt>referenceDeadline||receivedAt>referenceDeadline||sourceAt<referenceDeadline-500)return;
      const frame=api.compactFrame(normalized,0,"side");
      if(referenceFrames.some(item=>item.frame.sourceTimestamp===frame.sourceTimestamp))return;
      referenceFrames.push({sourceAt,receivedAt,frame,model:normalized.source.detector,engine:normalized.source.engine});
      if(referenceFrames.length>12)referenceFrames.shift();
    }catch(_){}
  }
  const jointNames=["shoulder","elbow","wrist","hip","ankle"];
  function chainConfidence(frame,side){
    const joints=jointNames.map(name=>frame?.joints?.[side+"_"+name]);
    return joints.every(j=>j?.authoritative&&Number.isFinite(j.confidence)&&Number.isFinite(j.trackingConfidence))
      ?Math.min(...joints.flatMap(j=>[j.confidence,j.trackingConfidence])):0;
  }
  function captureReference(position,deadline){
    const sample=referenceFrames.filter(item=>item.sourceAt>=deadline-500&&item.sourceAt<=deadline&&item.receivedAt<=deadline).sort((a,b)=>b.sourceAt-a.sourceAt)[0]||null;
    const frame=sample?.frame;
    if(!referenceLock&&frame){
      if(refSide.value==="left"||refSide.value==="right")referenceLock=refSide.value;
      else if(Math.max(chainConfidence(frame,"left"),chainConfidence(frame,"right"))>0)
        referenceLock=chainConfidence(frame,"left")>=chainConfidence(frame,"right")?"left":"right";
    }
    const confidence=referenceLock&&frame?chainConfidence(frame,referenceLock):null;
    const angle=referenceLock&&frame?frame.derivedAngles?.[referenceLock+"Elbow"]??null:null;
    const qualified=!!(frame?.quality?.usable&&Number.isFinite(angle)&&confidence>=.75);
    return {position,cameraSession:generation,deadlineMs:deadline,capturedAtMs:Date.now(),side:referenceLock,sourceAtEstimateMs:sample?.sourceAt??null,
      receivedAtMs:sample?.receivedAt??null,model:sample?.model??null,engine:sample?.engine??null,
      status:qualified?"qualified":frame?"review_low_confidence":"no_fresh_observation",
      elbowAngleDegrees:angle,minimumChainConfidence:confidence,frame:frame??null,qualified};
  }
  function describeReferences(){
    return ["top","bottom"].map(position=>{
      const ref=referencePair[position];
      if(!ref)return position.toUpperCase()+": not captured";
      return position.toUpperCase()+": "+(Number.isFinite(ref.elbowAngleDegrees)?ref.elbowAngleDegrees.toFixed(1)+"°":"no angle")+" · "+ref.status.replaceAll("_"," ")+" · "+(ref.side||"side unavailable");
    }).join("\n");
  }
  function referenceDocument(){
    return {schemaVersion:1,mode:"experimental_countdown_references",officialScoring:false,animationEligible:false,
      rawVideoStored:false,side:referenceLock,sourceClock:"pose_completion_minus_inference_duration_estimate",maximumSourceAgeMs:500,minimumQualificationConfidence:.75,
      top:referencePair.top,bottom:referencePair.bottom};
  }
  function startReference(position){
    if(!referenceEnabled||referenceTimer!==null||!live()||capturing()||countdown!==null||view.value!=="side")return;
    if(position==="top"){referencePair={top:null,bottom:null};referenceLock=refSide.value||null;}
    else if(!referencePair.top)return;
    referenceFrames=[];referenceDeadline=Date.now()+3000;
    const tick=()=>referenceSay(position.toUpperCase()+" snapshot in "+Math.max(1,Math.ceil((referenceDeadline-Date.now())/1000))+"…");
    referenceTimer=window.setTimeout(()=>{
      const ref=captureReference(position,referenceDeadline);
      cancelReference();referencePair[position]=ref;
      referenceSay(describeReferences()+"\nSnapshot attempt finished. Retake or continue; no waiting for confidence.");
      controls();
    },3000);
    referenceTick=window.setInterval(tick,100);tick();controls();
  }
  if(referenceEnabled){
    refTop.addEventListener("click",()=>{if(!refTop.disabled)startReference("top");});
    refBottom.addEventListener("click",()=>{if(!refBottom.disabled)startReference("bottom");});
    refReset.addEventListener("click",()=>clearReferences("Reference snapshots cleared."));
    refExport.addEventListener("click",()=>{
      if(!referencePair.top&&!referencePair.bottom)return;
      try{window.PocketPTMILibrary.download(JSON.stringify(referenceDocument(),null,2),"movement-reference-"+Date.now());}
      catch(_){referenceSay("Reference export failed; snapshots retained.");}
    });
    refRecord.addEventListener("click",()=>{
      if(refRecord.disabled)return;
      startMovementCountdown(true);
    });
  }
  function clearCountdown(){if(countdown!==null)window.clearInterval(countdown);countdown=null;remaining=0;}
  function shutdown(reason,message){
    generation++;clearCountdown();
    if(referenceTimer!==null){cancelReference();referenceSay("Snapshot canceled because camera was turned off or disconnected.");}
    referenceFrames=[];
    if(readyTimer!==null)window.clearInterval(readyTimer);readyTimer=null;
    readyAt=0;
    if(capturing())recorder.stop(reason);else activeReference=null;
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
      controls();
      if(token!==generation)return;
      say("Loading MoveNet…");
      const loaded=await pose.initMoveNetDetector({mobileDevice:true});
      if(token!==generation){loaded?.dispose?.();return;}
      detector=loaded;
      loop=pose.startPoseLoop({detector,video,isRunning:()=>token===generation&&live(),
        onPoseFrame:detail=>{
          if(token!==generation||!live())return;
          referenceEvidence(detail);
          readyAt=observedReady(detail.poseObservation||detail.posePacket)?Date.now():0;
          evidence.dispatchEvent(new CustomEvent("pose-runtime:frame",{detail}));
          readiness();
        },
        onError:()=>{if(token!==generation)return;if(referenceTimer!==null||referencePair.top||activeReference){readyAt=0;referenceFrames=[];loop?.stop();say("Tracking failed. Reference countdown remains time-controlled; turn camera off and retry tracking if needed.");controls();}else shutdown("tracking_error","Tracking failed. Enable camera to retry.");}
      });
      readyTimer=window.setInterval(readiness,250);
      say("Tracking: position your whole body in the camera view.");
    }catch(error){
      if(token===generation&&live()&&(referenceTimer!==null||referencePair.top)){readyAt=0;referenceFrames=[];say("Tracking initialization failed; snapshot attempts remain available.");}
      else if(token===generation)shutdown("camera_stopped",error?.name==="NotAllowedError"?"Camera permission denied. Allow camera access and retry.":"Camera or tracking unavailable. Enable camera to retry.");
    }finally{pending=false;controls();}
  });
  disable.addEventListener("click",()=>shutdown("camera_stopped","Camera off."));
  view.addEventListener("change",()=>{readyAt=0;if(referenceEnabled)clearReferences("Camera view changed; capture new references.");readiness();});
  function startMovementCountdown(withReferences=false){
    if(withReferences?refRecord.disabled:record.disabled||!fresh())return;
    activeReference=withReferences?referenceDocument():null;
    const deadline=Date.now()+3000;
    remaining=3;say("Recording starts in 3…");countdown=window.setInterval(()=>{
      if(!live()||(!withReferences&&!fresh())){clearCountdown();activeReference=null;say("Tracking lost. Reposition and try again.");controls();return;}
      remaining=withReferences?Math.max(0,Math.ceil((deadline-Date.now())/1000)):remaining-1;
      if(remaining>0){say("Recording starts in "+remaining+"…");return;}
      clearCountdown();
      try{
        recorder.start({label:"Untitled movement "+new Date().toISOString(),durationMs:Number(duration.value),captureView:view.value});
        latest=null;saved=false;summary.textContent="";
        say("Recording… perform your movement.");controls();
      }catch(_){activeReference=null;say("Recording could not start. Try again.");controls();}
    },withReferences?100:1000);
    controls();
  }
  record.addEventListener("click",()=>startMovementCountdown(false));
  stop.addEventListener("click",()=>{
    if(countdown!==null){clearCountdown();activeReference=null;readiness();return;}
    if(capturing())recorder.stop("manual");
  });
  recorder.subscribe(snapshot=>{
    if(snapshot.state==="RECORDING"){
      say("Recording… "+Math.floor((Date.now()-snapshot.startedAt)/1000)+" seconds");
    }else if(snapshot.state==="RECORDED"){
      latest=activeReference?Object.freeze({...snapshot.latest,referenceCalibration:activeReference}):snapshot.latest;activeReference=null;saved=false;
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
