(function(window,document){
  "use strict";
  const $=id=>document.getElementById(id);
  const build=$("miAvatarBuild"),mode=$("miAvatarMode"),play=$("miAvatarPlay"),restart=$("miAvatarRestart"),close=$("miAvatarClose"),scrub=$("miAvatarScrub"),viewer=$("miAvatarViewer"),status=$("miAvatarStatus"),exportButton=$("miAvatarExport");
  const chest=$("miAvatarChest"),chestField=$("miAvatarChestField");
  const attemptClock=$("miAvatarAttemptClock"),trackingGap=$("miAvatarTrackingGap");
  if(![build,mode,chest,chestField,play,restart,close,scrub,viewer,status,exportButton].every(Boolean))return;
  const base="/dev/movement-intelligence/assets/";
  const dependencies=[
    ["shared3d-loader.js","PocketPTShared3DLoader"],
    ["avatar-motion-intelligence-core.js","PocketPTAvatarMotionIntelligenceCore"],
    ["motion-lab-intelligence-adapter.js","PocketPTMotionLabIntelligenceAdapter"],
    ["lower-body-spatial-policy.js","PocketPTLowerBodySpatialPolicy"],
    ["motion-spec-clip.js","PocketPTMotionSpecClip"],
    ["disposable-motion-session.js","PocketPTDisposableMotionSession"]
  ];
  const reconstructionDependencies=[
    ["personal-avatar-compatibility.js","PocketPTPersonalAvatarCompatibility"],
    ["motion-support-operator-policy.js","PocketPTMotionSupportOperatorPolicy"],
    ["recorded-reconstruction.js","PocketPTMIRecordedReconstruction"]
  ];
  let plan=null,active=null,generation=0,report=null,lastExercise=null;
  const dependencyLoads=new Map();
  const assetName=$("miAssetName"),assetSave=$("miAssetSave"),assetSelect=$("miAssetSelect"),assetReplay=$("miAssetReplay"),assetDelete=$("miAssetDelete"),assetStatus=$("miAssetStatus");
  const assetAPI=window.PocketPTMIUniversal?.motionAsset;
  const assetLibrary=window.PocketPTMIUniversal?.assetLibrary?.createLibrary(window.indexedDB);
  let assetBusy=false;
  const practiceEnable=$("miPracticeEnable"),practicePanel=$("miPracticePanel"),practiceVideo=$("miPracticeVideo"),practiceStart=$("miPracticeStart"),practiceCancel=$("miPracticeCancel"),practiceStatus=$("miPracticeStatus");
  const practiceSide=$("miPracticeSide"),liveRepCount=$("miLiveRepCount");
  function showLive(snapshot){
    if(liveRepCount)liveRepCount.textContent="Current candidate reps: "+(snapshot?.available?snapshot.candidateCount:"unavailable");
  }
  function showComparison(current,p,snapshot){
    const el=$("miPracticeComparison");if(!el)return;
    const result=window.PocketPTMIUniversal.practiceComparison.compare({live:snapshot,previous:current.plan.savedAsset?.repTimeline,elapsedMs:Math.max(0,Math.min(60000,current.elapsedMs??0))});
    let label="Comparison: waiting for practice";
    if(result.status==="cancelled")label="Comparison: practice cancelled — no final result";
    else if(result.status==="insufficient_evidence")label="Comparison: insufficient repetition evidence";
    else if(result.difference!==null){
      const delta=result.difference;
      label=(result.state==="finished"?"Completed candidate comparison: ":"Candidate comparison: ")+(delta>0?"+":"")+delta+" reps versus previous";
    }
    if(el.textContent!==label)el.textContent=label;
  }
  function runPracticeInference(current,p){
    const valid=()=>active===current&&current.practice===p;
    let lastVideoTime=-1;
    async function frame(){
      if(!valid())return;
      if(p.host?.phase==="start"||p.host?.phase==="tick"){
        const observedAt=performance.now(),host=p.host;
        if(observedAt<host.deadline&&practiceVideo.readyState>=2&&practiceVideo.currentTime!==lastVideoTime){
          lastVideoTime=practiceVideo.currentTime;
          try{
            const poses=await p.detector.estimatePoses(practiceVideo,{flipHorizontal:false});
            if(!valid())return;
            const packet=window.PocketPTPoseObservationV2.fromMoveNet(window.PoseRuntime.normalizePosePacket(poses?.[0],practiceVideo));
            const snapshot=p.live.observe(packet,{generation:host.generation,observedAt,receivedAt:performance.now()});
            showLive(snapshot);showComparison(current,p,snapshot);
          }catch(error){if(valid())stopPractice(current,"Practice tracking failed: "+(error?.message||"inference error"));return;}
        }
      }
      if(valid())p.raf=requestAnimationFrame(frame);
    }
    p.raf=requestAnimationFrame(frame);
  }
  function practiceSay(message){if(practiceStatus)practiceStatus.textContent=message;}
  function practiceEligible(current){
    const e=current?.plan.savedAsset;
    return !!(current?.ready&&!current.ghost&&!current.practice&&e?.asset.scope==="recorded-attempt"&&e.asset.durationMs===60000&&e.ranges?.length);
  }
  function stopPractice(current,message){
    const p=current?.practice;if(!p)return;
    current.practice=null;
    p.controller?.cancel();
    if(p.raf!=null)cancelAnimationFrame(p.raf);
    try{p.detector?.dispose?.();}catch(_){}
    if(practiceSide)practiceSide.disabled=false;
    for(const track of p.stream?.getTracks()||[])track.stop();
    if(practiceVideo)practiceVideo.srcObject=null;
    if(practiceStart)practiceStart.disabled=true;
    practiceSay(message);
    controls();
  }
  const assetSay=message=>{if(assetStatus)assetStatus.textContent=message;};
  async function assetBinding(session){
    const q=window.PocketPTPersonalAvatarCompatibility.qualifyCanonicalRig(session.avatar);
    if(q.status!=="ready")throw Error("asset_rig_unqualified");
    const bindings={},rest=[];
    for(const [id,name] of Object.entries(q.canonicalMap).sort(([a],[b])=>a.localeCompare(b))){
      const bone=session.avatar.getObjectByName(name);
      if(!bone?.isBone)throw Error("asset_bone_missing");
      bindings[id]=bone.uuid;
      rest.push([id,name,bone.parent?.name,bone.position.toArray(),bone.quaternion.toArray(),bone.scale.toArray()]);
    }
    // Preserve auxiliary finger tracks without claiming a canonical anatomical mapping.
    // These IDs are native-rig scoped and cannot be retargeted to another calibration.
    const native=[];
    session.avatar.traverse(bone=>{if(bone.isBone)native.push(bone);});
    const names=new Set();
    for(const bone of native.sort((a,b)=>a.name.localeCompare(b.name))){
      if(!bone.name||names.has(bone.name))throw Error("asset_native_bone_ambiguous");
      names.add(bone.name);
      if(!Object.values(bindings).includes(bone.uuid)){
        const id="native_"+Array.from(new TextEncoder().encode(bone.name),b=>b.toString(16).padStart(2,"0")).join("");
        if(id.length>128)throw Error("asset_native_bone_name_too_long");
        bindings[id]=bone.uuid;
        rest.push([id,bone.name,bone.parent?.name,bone.position.toArray(),bone.quaternion.toArray(),bone.scale.toArray()]);
      }
    }
    const bytes=new TextEncoder().encode(JSON.stringify(["avaturn-native-v1",rest]));
    const hash=await window.crypto.subtle.digest("SHA-256",bytes);
    return {bindings,id:Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("")};
  }
  async function refreshAssets(prefer=assetSelect?.value){
    if(!assetLibrary||!assetSelect)return;
    const rows=await assetLibrary.list();
    assetSelect.replaceChildren(new Option("Choose a saved asset",""));
    for(const row of rows)assetSelect.add(new Option(row.name+" · "+(row.durationMs/1000).toFixed(1)+" s",row.id));
    assetSelect.value=rows.some(row=>row.id===prefer)?prefer:"";controls();
  }
  async function assetAction(work){
    if(assetBusy)return;assetBusy=true;controls();
    try{await work();}catch(e){assetSay("Motion asset action failed: "+(e?.message||"unknown"));}
    finally{assetBusy=false;controls();}
  }
  const say=value=>{status.textContent=value;};
  const isPlaying=current=>current?.ranges?current.attemptStartedAt!=null:current?.session?.action?.isRunning();
  function controls(){
    const ready=!!active?.ready;
    build.disabled=!plan||!!active;
    mode.disabled=!!active||!!plan?.savedAsset||!!plan?.universalFront||plan?.exerciseId==="bodyweight_squat"||!!(plan?.attemptKind||plan?.replayKind);
    chest.disabled=!!active;
    chestField.hidden=!!plan?.savedAsset||!!plan?.universalFront||mode.value!=="reconstructed"||!!(plan?.attemptKind||plan?.replayKind);
    close.disabled=!active;
    for(const el of [play,restart,scrub])el.disabled=!ready||!!active?.ghost;
    exportButton.disabled=!report;
    if(assetSave)assetSave.disabled=assetBusy||!assetLibrary||!active?.assetCandidate;
    if(assetReplay)assetReplay.disabled=assetBusy||!assetLibrary||!!active||!assetSelect?.value;
    if(assetDelete)assetDelete.disabled=assetBusy||!assetLibrary||!assetSelect?.value;
    if(assetSelect)assetSelect.disabled=assetBusy;
    if(practiceEnable)practiceEnable.disabled=!practiceEligible(active);
    play.textContent=ready&&isPlaying(active)?"Pause":"Play avatar";
  }
  function release(current){
    if(!current||current.released)return;
    current.released=true;
    stopPractice(current,"Practice camera off.");
    current.ghost?.cancel();
    current.session?.dispose();
    window.PocketPTMICapture?.releaseExternal();
  }
  function stop(message,keepReport=false){
    generation++;const current=active;active=null;release(current);
    if(!keepReport)report=null;
    if(practicePanel)practicePanel.hidden=true;
    viewer.replaceChildren();scrub.value="0";scrub.max="1";
    if(attemptClock)attemptClock.hidden=true;
    if($("miPreviousRepCount"))$("miPreviousRepCount").hidden=true;
    if(trackingGap)trackingGap.hidden=true;
    say(message||"Build planar rig targets first.");controls();
  }
  function setPlan(next){
    plan=next||null;
    if(plan){
      const exercise=plan.universalFront?"frontal_arm_experiment":plan.exerciseId??"push_up";
      if(plan.universalFront||plan.savedAsset){mode.value="reconstructed";}
      else if(plan.attemptKind||plan.replayKind){
        mode.value="reconstructed";chest.value="down";
      }else if(exercise==="bodyweight_squat"){
        mode.value="reconstructed";
        if(chest.value==="down"||chest.value==="up")chest.value="left";
      }else if(lastExercise==="bodyweight_squat"||lastExercise==="frontal_arm_experiment"){
        chest.value="down";
      }
      lastExercise=exercise;
    }
    stop(plan?"Choose a preview mode and generate an experimental avatar.":"Build planar rig targets first.");
  }
  function loadScripts(list){
    if(dependencyLoads.has(list))return dependencyLoads.get(list);
    const pending=(async()=>{
      for(const [name,global] of list){
        if(window[global])continue;
        await new Promise((resolve,reject)=>{
          const script=document.createElement("script");
          const rejectLoad=reason=>{script.remove();reject(Error(reason+":"+name));};
          script.src=base+name+"?v=mi-full-attempt-v1";
          script.onload=()=>window[global]?resolve():rejectLoad("dependency_missing");
          script.onerror=()=>rejectLoad("dependency_failed");
          document.head.appendChild(script);
        });
      }
    })().catch(error=>{dependencyLoads.delete(list);throw error;});
    dependencyLoads.set(list,pending);
    return pending;
  }
  async function loadDependencies(mode){
    await loadScripts(dependencies);
    if(mode==="reconstructed")await loadScripts(reconstructionDependencies);
  }
  function poseAt(session,seconds){
    const action=session.action;
    action.enabled=true;action.paused=true;action.play();
    action.time=Math.max(0,Math.min(session.sessionClip.duration,seconds));
    session.mixer.update(0);session.avatar.updateMatrixWorld(true);
  }
  function fitCycle(session,times){
    const T=session.THREE,box=new T.Box3(),point=new T.Vector3();
    // Compute a camera envelope from the animated rig, not from its upright
    // bind pose. No new renderer or playback clock is introduced.
    for(const time of times){
      poseAt(session,time);
      session.avatar.traverse(n=>{if(n.isBone)box.expandByPoint(n.getWorldPosition(point));});
    }
    poseAt(session,0);
    const size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
    const padding=Math.max(size.x,size.y,size.z)*.15;
    size.addScalar(padding*2);
    const fit=window.PocketPTDisposableMotionSession.calculateCameraFit(size,center,session.camera.aspect,session.camera.fov,1.2);
    session.camera.position.set(center.x,center.y,center.z+fit.distance);
    session.camera.near=fit.near;session.camera.far=fit.far;
    session.camera.lookAt(center);session.camera.updateProjectionMatrix();
  }
  function updateAttemptFrame(current){
    if(current.attemptStartedAt==null)return;
    const elapsedMs=Math.min(current.plan.durationMs,window.performance.now()-current.attemptStartedAt);
    updateAttemptView(current,elapsedMs);
    if(elapsedMs>=current.plan.durationMs)current.attemptStartedAt=null;
  }
  function startAttempt(current,elapsedMs){
    current.attemptStartedAt=window.performance.now()-elapsedMs;
    updateAttemptView(current,elapsedMs);
  }
  function updateAttemptView(current,elapsedMs){
    if(!current.ranges)return;
    current.elapsedMs=elapsedMs;
    const counter=$("miPreviousRepCount");
    if(counter){
      const timeline=current.plan.savedAsset?.repTimeline??current.plan.repTimeline;
      counter.hidden=current.plan.durationMs!==60000;
      if(!counter.hidden){
        const label=timeline?"Previous candidate reps: "+window.PocketPTMIUniversal.repTimeline.countAt(timeline,elapsedMs):"Previous candidate reps: unavailable";
        if(counter.textContent!==label)counter.textContent=label;
      }
    }
    const qualified=current.ranges.some(range=>elapsedMs>=range.startMs&&elapsedMs<=range.endMs);
    const previous=current.ranges.filter(range=>range.endMs<elapsedMs).at(-1);
    const poseMs=qualified?elapsedMs:previous?.endMs??current.ranges[0]?.startMs;
    current.session.avatar.visible=Number.isFinite(poseMs);
    if(Number.isFinite(poseMs))poseAt(current.session,poseMs/1000);
    if(trackingGap){
      trackingGap.hidden=qualified;
      trackingGap.textContent=previous?"Tracking gap — holding last qualified pose; recording clock continues.":"Tracking gap — showing first qualified pose; recording clock continues.";
    }
    if(attemptClock){
      attemptClock.hidden=false;
      const remaining=Math.max(0,Math.ceil((current.plan.durationMs-elapsedMs)/1000));
      const text=String(Math.floor(remaining/60))+":"+String(remaining%60).padStart(2,"0")+" remaining";
      if(attemptClock.textContent!==text)attemptClock.textContent=text;
    }
  }
  function compileUniversal(T,plan,rig){
    const api=window.PocketPTMIUniversal,compat=window.PocketPTPersonalAvatarCompatibility;
    const bindings=api.resolveArmBindings(rig,compat.calibrateBodyFrame(T,rig,{restPoseValid:true}));
    const plane={provenance:"explicit_frontal_plane_prior",imageRight:[1,0,0],imageUp:[0,1,0]};
    const targets=new Map(plan.frames.map(f=>[f.elapsedMs,f]));
    const sequence=api.compileFrontImportSequence(T,rig,bindings,plan.recording,plane,({frame})=>{
      const target=targets.get(frame.elapsedMs);
      for(const side of ["left","right"]){
        const b=bindings[side],direction=target?.segments[side+"_upperArm"];
        if(!b.upper.quaternion.toArray().every(Number.isFinite)||Math.abs(b.upper.quaternion.length()-1)>1e-5)return false;
        if(direction){
          const actual=b.elbow.getWorldPosition(new T.Vector3()).sub(b.upper.getWorldPosition(new T.Vector3()));
          if(actual.length()<1e-6||actual.normalize().angleTo(new T.Vector3(direction.x,direction.y,0))>.01)return false;
        }
      }
      return true;
    });
    const {clip}=api.buildArmClip(T,bindings,sequence);
    return {status:"ready",clip,diagnostics:{scope:sequence.scope,durationMs:sequence.durationMs,frameCount:sequence.frames.length,trackingDiagnostics:sequence.trackingDiagnostics,depth:"unobserved",animationEligible:false,officialScoring:false}};
  }
  function universalStatus(d){
    return ["FRONTAL ARM EXPERIMENT · upper arms only",d.frameCount+" samples · "+d.durationMs+" ms","Missing observations hold prior local rotation. Elbows, torso, legs, depth and anatomical accuracy are not qualified. No scoring or animation approval."].join("\\n");
  }
  function diagnosticText(d){
    const lines=["EXPERIMENTAL 3D AVATAR · "+(d.supportJointConstraintsPassed?"inferred support-joint constraints passed":"observed side only — no contact solve"),
      d.frameCount+" source samples · "+d.durationMs+" ms · "+d.trackCount+" tracks",
      "Observed side: "+d.selectedSide+" · opposite side: "+d.oppositeSide,
      "Ground contact, full-body accuracy and publication NOT VERIFIED.",
      "Depth and axial twist are inferred, not measured. No scoring or animation approval."];
    if(d.supportJointConstraintsPassed)lines.push("Maximum interpolated support drift: "+d.maxInterpolatedSupportResidualWorldUnits.toFixed(4)+" rig units; limit "+d.allowedSupportResidualWorldUnits.toFixed(4));
    return lines.join("\n");
  }
  function reconstructionStatus(report){
    const d=report.diagnostics;
    const lines=[(report.attemptKind?"ME VS ME · PREVIOUS ATTEMPT REPLAY":"RECORDED CONSTRAINT RECONSTRUCTION")+" · "+(report.status==="rejected"?"rejected":"experimental preview"),
      "Build "+(report.build??"unknown")+" · "+(report.commit??"unknown"),
      "Recording "+report.recordingId+" · "+(d?.rigProfile??"avaturn-native-v1"),
      report.sourceSampleCount+" source samples · "+(d?.trackCount??0)+" tracks",
      "Observed side: "+report.observedSide+" · opposite side: unobserved",
      "Solver: "+(d?.solverStatus??"not_run")+" · support: "+(d?.contactSolvingStatus??"not_run").replaceAll("_"," "),
      "Temporal validation: "+(d?.temporalValidationStatus??"not_run"),
      (d?.acceptedFrameCount??0)+" accepted · "+(d?.rejectedFrameCount??0)+" rejected · "+(d?.unprocessedFrameCount??report.sourceSampleCount)+" unprocessed",
      "Animation eligibility: no · depth unobserved · chest direction: "+(d?.chestDirection??"unavailable")];
    if(d?.timelineRanges){
      lines.push((d.timelineCoverageMs/1000).toFixed(1)+" of "+(d.durationMs/1000).toFixed(1)+" seconds with playable motion");
      if(d.firstFailure)lines.push("First rejected pose: "+d.firstFailure.code+" at "+d.firstFailure.timestampMs+" ms");
    }
    if(d?.palm){
      lines.push(d.palm.fingerTracks+" finger tracks · inferred palm down");
      if(d.palm.anchorEligible)lines.push("Remaining palm drift: "+d.palm.maximumRemainingDriftWorldUnits.toFixed(4)+" rig units");
    }
    if(report.code){
      const failure=d?.firstFailure;
      const timestamp=failure?.mediaTimestampMs!=null?" at video "+failure.mediaTimestampMs+" ms":
        failure?.timestampMs!=null?" at recording "+failure.timestampMs+" ms":"";
      lines.push("First failure: "+report.code+timestamp);
    }
    return lines.join("\n");
  }
  build.addEventListener("click",async()=>{
    if(!plan||active)return;
    if(!window.PocketPTMICapture?.acquireExternal()){say("Turn off the camera and finish, save or discard any active take before avatar preview.");return;}
    const current={token:++generation,plan,mode:mode.value,chestDirection:chest.value,session:null,ready:false,released:false};
    const releaseValue=$("miReps")?.dataset?.release;
    let releaseInfo={};
    try{if(releaseValue&&releaseValue!=="MI_RELEASE")releaseInfo=JSON.parse(decodeURIComponent(releaseValue))||{};}catch(_){}
    const metadata={schemaVersion:1,mode:current.mode,recordingId:current.plan.recordingId,
      observedSide:current.plan.selectedSide,sourceSampleCount:current.plan.sourceSampleCount??current.plan.frameCount,
      ...(current.plan.attemptKind?{attemptKind:current.plan.attemptKind}:{}),build:releaseInfo.build??null,
      commit:releaseInfo.commit??null,officialScoring:false,animationEligible:false};
    active=current;report=null;controls();say("Loading existing 3D avatar viewer…");
    const valid=()=>active===current&&current.token===generation;
    try{
      await loadDependencies(current.mode);if(!valid())return;
      const runtime=window.PocketPTDisposableMotionSession,compiler=window.PocketPTMotionSpecClip;
      current.session=runtime.createMotionSession({showProbe:false,onError:error=>{
        if(valid())stop("Avatar viewer stopped: "+(error?.code||"runtime_failed"),true);
      },onFrame:session=>{
        if(!valid()||!current.ready)return;
        if(current.ranges&&!current.ghost)updateAttemptFrame(current);
        const elapsedMs=current.ranges?(current.elapsedMs??0):Math.round((session.action?.time||0)*1000);
        scrub.value=String(elapsedMs);
        play.textContent=isPlaying(current)?"Pause":"Play avatar";
      }});
      const started=await current.session.start(viewer);if(!valid())return;
      if(started.status!=="ready")throw Error(started.code||"viewer_start_failed");
      const avatar=await current.session.loadAvatar({avatarId:"avaturn-personalized-candidate",skeletonProfile:"avaturn-native-v1",assetUrl:base+"coach-avatar.glb",developmentOnly:true});
      if(!valid())return;
      if(avatar.status!=="ready")throw Error(avatar.code||"coach_load_failed");
      let binding=null;
      if(assetAPI&&current.mode==="reconstructed"){
        try{binding=await assetBinding(current.session);}catch(e){assetSay("Asset calibration unavailable: "+e.message);}
        if(!valid())return;
      }
      const spec={motionId:"mi_experimental_observed_preview",exerciseId:current.plan.universalFront?"frontal_arm_experiment":current.plan.exerciseId??"push_up",durationSeconds:current.plan.durationMs/1000,loop:false,phases:[{id:"start",normalizedTime:0},{id:"finish",normalizedTime:1}]};
      const reconstructed=current.mode==="reconstructed";
      const compile=reconstructed?window.PocketPTMIRecordedReconstruction.compile:
        current.mode==="supported"?compiler.compileObservedSupportedPlan:compiler.compileObservedPlan;
      let attemptResult=null;
      if(current.plan.attemptKind||current.plan.replayKind){
        const s=current.session;
        s.avatar.visible=false;
        attemptResult=await window.PocketPTMIRecordedReconstruction.compileAttempt(
          s.THREE,current.plan,s.avatar,s.avatarProfile.skeletonProfile,{
            isCanceled:()=>!valid(),
            yieldTask:()=>new Promise(resolve=>window.setTimeout(resolve,0)),
            onProgress:(done,total)=>{if(valid())say("Reconstructing attempt… "+done+" of "+total+" sections");}
          });
        if(!valid())return;
      }
      const out=current.session.loadMotionSpec(spec,{compile:(THREE,_spec,rig)=>
        current.plan.savedAsset?{status:"ready",clip:assetAPI.toClip(THREE,current.plan.savedAsset.asset,binding?.bindings,binding?.id),diagnostics:{timelineRanges:current.plan.savedAsset.ranges,animationEligible:false,officialScoring:false}}:
        current.plan.universalFront?compileUniversal(THREE,current.plan,rig):attemptResult??compile(THREE,current.plan,rig,current.session.avatarProfile.skeletonProfile,current.chestDirection)});
      if(out.status!=="ready"){
        report={...metadata,status:"rejected",code:out.code,diagnostics:out.diagnostics||null};
        stop(current.plan.universalFront?"Frontal avatar rejected: "+(out.code||"compile_failed"):reconstructed?reconstructionStatus(report):"Avatar reconstruction rejected: "+(out.code||"compile_failed")+". Export diagnostics.",true);return;
      }
      current.session.setLoop(false);current.session.action.clampWhenFinished=true;
      scrub.max=String(current.plan.durationMs);
      current.ranges=out.diagnostics.timelineRanges??null;
      const fitTimes=current.ranges?
        current.ranges.flatMap(({startMs,endMs})=>[startMs,(startMs+endMs)/2,endMs]).map(ms=>ms/1000):
        current.plan.savedAsset?[0,current.plan.durationMs/2000,current.plan.durationMs/1000]:current.plan.frames.map(f=>f.elapsedMs/1000);
      fitCycle(current.session,fitTimes);
      updateAttemptView(current,0);
      report={...metadata,status:"experimental_preview_ready",diagnostics:out.diagnostics};
      if(binding&&!current.plan.savedAsset){
        try{
          const asset=assetAPI.fromClip(current.session.sessionClip,binding.bindings,{recordingId:current.plan.recordingId??current.plan.recording?.recordingId,rigCalibrationId:binding.id,scope:current.plan.universalFront?"frontal-arms":current.plan.attemptKind||current.plan.replayKind?"recorded-attempt":"recorded-motion"});
          current.assetCandidate={asset,ranges:current.ranges,...(current.plan.attemptKind==='push_up_60_seconds'?{repTimeline:current.plan.repTimeline??null}:{})};
          assetSay("Experimental motion asset ready to save.");
        }catch(e){assetSay("This preview cannot yet be saved: "+e.message);}
      }
      current.ready=true;say(current.plan.savedAsset?"Saved experimental animation · "+current.plan.durationMs/1000+" seconds · no source video processing. "+(current.ranges?"Original tracking gaps preserved.":"Coverage unqualified."):current.plan.universalFront?universalStatus(out.diagnostics):reconstructed?reconstructionStatus(report):diagnosticText(out.diagnostics));controls();
    }catch(error){
      if(valid()){
        report={...metadata,status:"rejected",code:error?.message||"preview_failed"};
        stop(current.plan.universalFront?"Frontal avatar rejected: "+report.code:current.mode==="reconstructed"?reconstructionStatus(report):"Avatar preview failed: "+report.code,true);
      }
    }
  });
  play.addEventListener("click",()=>{
    const s=active?.ready&&active.session;if(!s||active.ghost)return;
    if(active.ranges){
      if(isPlaying(active)){updateAttemptFrame(active);active.attemptStartedAt=null;}
      else startAttempt(active,(active.elapsedMs??0)>=active.plan.durationMs?0:(active.elapsedMs??0));
    }else if(s.action.isRunning())s.pause();
    else if(s.action.time>=s.sessionClip.duration-.0001)s.restart();
    else s.play();
    controls();
  });
  restart.addEventListener("click",()=>{
    if(!active?.ready||active.ghost)return;
    if(active.ranges)startAttempt(active,0);
    else active.session.restart();
    controls();
  });
  scrub.addEventListener("input",()=>{
    if(!active?.ready||active.ghost)return;
    active.attemptStartedAt=null;
    const elapsedMs=Number(scrub.value);
    if(active.ranges)updateAttemptView(active,elapsedMs);else poseAt(active.session,elapsedMs/1000);controls();
  });
  close.addEventListener("click",()=>stop("Avatar preview closed. Generate again to inspect another mode.",true));
  function selectionChanged(){
    report=null;controls();say(plan?"Generate the selected experimental preview.":"Build planar rig targets first.");
  }
  mode.addEventListener("change",selectionChanged);
  chest.addEventListener("change",selectionChanged);
  exportButton.addEventListener("click",()=>{
    if(!report)return;
    const url=window.URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"}));
    const link=document.createElement("a");link.href=url;link.download="movement-avatar-preview-diagnostics.json";document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>window.URL.revokeObjectURL(url),1000);
  });
  assetSelect?.addEventListener("change",controls);
  assetSave?.addEventListener("click",()=>assetAction(async()=>{
    const candidate=active?.assetCandidate;if(!candidate)return;
    const id="asset-"+window.crypto.randomUUID();
    await assetLibrary.save({schemaVersion:1,id,name:assetName.value,createdAt:Date.now(),approval:"experimental_only",...candidate});
    await refreshAssets(id);assetSay("Motion asset saved in this browser.");
  }));
  assetReplay?.addEventListener("click",()=>assetAction(async()=>{
    if(active)return;
    const entry=await assetLibrary.load(assetSelect.value);
    if(active)return;
    setPlan({savedAsset:entry,recordingId:entry.asset.recordingId,durationMs:entry.asset.durationMs,frames:[]});
    build.click();
  }));
  assetDelete?.addEventListener("click",()=>assetAction(async()=>{
    if(!window.confirm("Delete this local motion asset?"))return;
    await assetLibrary.remove(assetSelect.value);await refreshAssets("");assetSay("Motion asset deleted.");
  }));
  if(assetLibrary)refreshAssets().catch(e=>assetSay("Motion asset library unavailable: "+e.message));
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&active)stop("Avatar preview closed while page was hidden.",true);});
  $("miObservedReplay")?.addEventListener("toggle",()=>{if(!$("miObservedReplay").open&&active)stop("Avatar preview closed.",true);});
  window.addEventListener("pagehide",()=>stop("Avatar preview closed."));
  // The host owns the clock. A prepared, saved attempt can be driven only
  // by a single generation-bound observer; no camera or scoring side effects.
  function prepareOpponent(){
    const current=active;
    if(!current?.ready||!current.plan.savedAsset||current.ghost)throw Error("opponent_not_ready");
    const ghost=window.PocketPTMIUniversal.ghostClock.createGhost(current.plan.savedAsset);
    current.attemptStartedAt=null;
    current.ghost=ghost;
    updateAttemptView(current,0);controls();
    let hostGeneration=null;
    return function onClock(event){
      if(active!==current||current.released)return;
      if(event?.phase==="start"){
        if(hostGeneration!==null)throw Error("opponent_already_started");
        const snapshot=ghost.begin(event);hostGeneration=event.generation;
        updateAttemptView(current,snapshot.elapsedMs);
        say("Me vs Me · experimental opponent running");
      }else{
        if(hostGeneration===null||event?.generation!==hostGeneration)return;
        if(event.phase==="cancel"){
          ghost.cancel();say("Me vs Me · opponent cancelled");
        }else if(event.phase==="tick"||event.phase==="finish"){
          const snapshot=ghost.tick(event.now);
          updateAttemptView(current,snapshot.elapsedMs);
          if(snapshot.state==="finished")say("Me vs Me · 60-second opponent finished");
        }
      }
      scrub.value=String(current.elapsedMs??0);controls();
    };
  }
  practiceEnable?.addEventListener("click",async()=>{
    const current=active;if(!practiceEligible(current))return;
    const p={stream:null,controller:null};current.practice=p;controls();
    showLive(null);if($("miPracticeComparison"))$("miPracticeComparison").textContent="Comparison: waiting for practice";if(practiceSide)practiceSide.disabled=true;
    practicePanel.hidden=false;practiceSay("Connecting private practice camera…");
    try{
      const stream=await window.navigator.mediaDevices.getUserMedia({video:{facingMode:"user"},audio:false});
      if(active!==current||current.practice!==p){stream.getTracks().forEach(t=>t.stop());return;}
      p.stream=stream;
      for(const track of stream.getVideoTracks())track.addEventListener("ended",()=>{if(current.practice===p)stopPractice(current,"Practice camera disconnected.");},{once:true});
      practiceVideo.srcObject=stream;await practiceVideo.play();
      if(active!==current||current.practice!==p)return;
      practiceSay("Loading MoveNet for private practice…");
      const detector=await window.PoseRuntime.initMoveNetDetector({mobileDevice:true});
      if(active!==current||current.practice!==p){detector?.dispose?.();return;}
      p.detector=detector;
      p.live=window.PocketPTMIUniversal.liveAttempt.createLiveAttempt({side:practiceSide.value});
      const observer=prepareOpponent();
      const Controller=window.PushUpVideoCompetition.CompetitionRecordingController;
      p.controller=new Controller({video:practiceVideo,enabled:()=>true,monitorCamera:true,
        canStart:()=>active===current&&current.practice===p&&stream.getVideoTracks().some(t=>t.readyState==="live"),
        onClock:event=>{observer(event);p.host=event;const snapshot=p.live.onClock(event);showLive(snapshot);showComparison(current,p,snapshot);},
        onState:state=>{if(current.practice!==p)return;if(state==="preparing")practiceSay("Get ready — 3 seconds");if(state==="recording")practiceSay("GO — practice only");if(state==="stopping")practiceSay("Finishing practice…");},
        onRemaining:seconds=>practiceSay("Practice · "+seconds+" seconds remaining"),
        onComplete:()=>stopPractice(current,"Practice complete — video discarded. No official score."),
        onError:error=>stopPractice(current,"Practice stopped: "+error.message)});
      runPracticeInference(current,p);
      practiceStart.disabled=false;practiceSay("Ready — position your full body side-on and start.");
    }catch(error){if(current.practice===p)stopPractice(current,"Practice unavailable: "+(error?.message||"camera failed"));}
  });
  practiceStart?.addEventListener("click",()=>{
    const p=active?.practice;if(p?.controller?.start())practiceStart.disabled=true;
  });
  practiceCancel?.addEventListener("click",()=>{if(active)stopPractice(active,"Practice ended — no entry saved.");});
  window.PocketPTMIAvatarPreview=Object.freeze({setPlan,prepareOpponent});
  controls();
})(window,document);
