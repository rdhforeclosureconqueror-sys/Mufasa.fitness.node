(function(window,document){
  "use strict";
  const $=id=>document.getElementById(id);
  const build=$("miAvatarBuild"),mode=$("miAvatarMode"),play=$("miAvatarPlay"),restart=$("miAvatarRestart"),close=$("miAvatarClose"),scrub=$("miAvatarScrub"),viewer=$("miAvatarViewer"),status=$("miAvatarStatus"),exportButton=$("miAvatarExport");
  if(![build,mode,play,restart,close,scrub,viewer,status,exportButton].every(Boolean))return;
  const base="/dev/movement-intelligence/assets/";
  const dependencies=[
    ["shared3d-loader.js","PocketPTShared3DLoader"],
    ["avatar-motion-intelligence-core.js","PocketPTAvatarMotionIntelligenceCore"],
    ["motion-lab-intelligence-adapter.js","PocketPTMotionLabIntelligenceAdapter"],
    ["lower-body-spatial-policy.js","PocketPTLowerBodySpatialPolicy"],
    ["motion-spec-clip.js","PocketPTMotionSpecClip"],
    ["disposable-motion-session.js","PocketPTDisposableMotionSession"]
  ];
  let plan=null,active=null,generation=0,report=null,loading=null;
  const say=value=>{status.textContent=value;};
  function controls(){
    const ready=!!active?.ready;
    build.disabled=!plan||!!active;
    mode.disabled=!!active;
    close.disabled=!active;
    for(const el of [play,restart,scrub])el.disabled=!ready;
    exportButton.disabled=!report;
    play.textContent=ready&&active.session.action?.isRunning()?"Pause":"Play avatar";
  }
  function release(current){
    if(!current||current.released)return;
    current.released=true;
    current.session?.dispose();
    window.PocketPTMICapture?.releaseExternal();
  }
  function stop(message,keepReport=false){
    generation++;const current=active;active=null;release(current);
    if(!keepReport)report=null;
    viewer.replaceChildren();scrub.value="0";scrub.max="1";
    say(message||"Build planar rig targets first.");controls();
  }
  function setPlan(next){
    plan=next||null;
    stop(plan?"Choose a preview mode and generate an experimental avatar.":"Build planar rig targets first.");
  }
  async function loadDependencies(){
    if(loading)return loading;
    loading=(async()=>{
      for(const [name,global] of dependencies){
        if(window[global])continue;
        await new Promise((resolve,reject)=>{
          const script=document.createElement("script");
          script.src=base+name+"?v=mi-avatar-preview-v1";
          script.onload=()=>window[global]?resolve():reject(Error("dependency_missing:"+name));
          script.onerror=()=>{script.remove();reject(Error("dependency_failed:"+name));};
          document.head.appendChild(script);
        });
      }
    })();
    try{await loading;}finally{loading=null;}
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
  function diagnosticText(d){
    const lines=["EXPERIMENTAL 3D AVATAR · "+(d.supportJointConstraintsPassed?"inferred support-joint constraints passed":"observed side only — no contact solve"),
      d.frameCount+" source samples · "+d.durationMs+" ms · "+d.trackCount+" tracks",
      "Observed side: "+d.selectedSide+" · opposite side: "+d.oppositeSide,
      "Ground contact, full-body accuracy and publication NOT VERIFIED.",
      "Depth and axial twist are inferred, not measured. No scoring or animation approval."];
    if(d.supportJointConstraintsPassed)lines.push("Maximum interpolated support drift: "+d.maxInterpolatedSupportResidualWorldUnits.toFixed(4)+" rig units; limit "+d.allowedSupportResidualWorldUnits.toFixed(4));
    return lines.join("\n");
  }
  build.addEventListener("click",async()=>{
    if(!plan||active)return;
    if(!window.PocketPTMICapture?.acquireExternal()){say("Turn off the camera and finish, save or discard any active take before avatar preview.");return;}
    const current={token:++generation,plan,mode:mode.value,session:null,ready:false,released:false};
    active=current;report=null;controls();say("Loading existing 3D avatar viewer…");
    const valid=()=>active===current&&current.token===generation;
    try{
      await loadDependencies();if(!valid())return;
      const runtime=window.PocketPTDisposableMotionSession,compiler=window.PocketPTMotionSpecClip;
      current.session=runtime.createMotionSession({showProbe:false,onError:error=>{
        if(valid())stop("Avatar viewer stopped: "+(error?.code||"runtime_failed"),true);
      },onFrame:session=>{
        if(!valid()||!current.ready)return;
        scrub.value=String(Math.round((session.action?.time||0)*1000));
        play.textContent=session.action?.isRunning()?"Pause":"Play avatar";
      }});
      const started=await current.session.start(viewer);if(!valid())return;
      if(started.status!=="ready")throw Error(started.code||"viewer_start_failed");
      const avatar=await current.session.loadAvatar({avatarId:"avaturn-personalized-candidate",assetUrl:base+"coach-avatar.glb",developmentOnly:true});
      if(!valid())return;
      if(avatar.status!=="ready")throw Error(avatar.code||"coach_load_failed");
      const spec={motionId:"mi_experimental_observed_preview",exerciseId:"push_up",durationSeconds:current.plan.durationMs/1000,loop:false,phases:[{id:"start",normalizedTime:0},{id:"finish",normalizedTime:1}]};
      const compile=current.mode==="supported"?compiler.compileObservedSupportedPlan:compiler.compileObservedPlan;
      const out=current.session.loadMotionSpec(spec,{compile:(THREE,_spec,rig)=>compile(THREE,current.plan,rig)});
      if(out.status!=="ready"){
        report={schemaVersion:1,mode:current.mode,status:"rejected",recordingId:current.plan.recordingId,code:out.code,diagnostics:out.diagnostics||null,officialScoring:false,animationEligible:false};
        stop("Avatar reconstruction rejected: "+(out.code||"compile_failed")+". Export diagnostics. You may explicitly choose observed-side-only preview for debugging; it is not a full push-up reconstruction.",true);return;
      }
      current.session.setLoop(false);current.session.action.clampWhenFinished=true;
      scrub.max=String(current.plan.durationMs);
      fitCycle(current.session,current.plan.frames.map(f=>f.elapsedMs/1000));
      report={schemaVersion:1,mode:current.mode,status:"experimental_preview_ready",recordingId:current.plan.recordingId,diagnostics:out.diagnostics,officialScoring:false,animationEligible:false};
      current.ready=true;say(diagnosticText(out.diagnostics));controls();
    }catch(error){
      if(valid()){
        report={schemaVersion:1,mode:current.mode,status:"rejected",recordingId:current.plan.recordingId,code:error?.message||"preview_failed",officialScoring:false,animationEligible:false};
        stop("Avatar preview failed: "+report.code,true);
      }
    }
  });
  play.addEventListener("click",()=>{
    const s=active?.ready&&active.session;if(!s)return;
    if(s.action.isRunning())s.pause();
    else if(s.action.time>=s.sessionClip.duration-.0001)s.restart();
    else s.play();
    controls();
  });
  restart.addEventListener("click",()=>{if(active?.ready){active.session.restart();controls();}});
  scrub.addEventListener("input",()=>{if(active?.ready){poseAt(active.session,Number(scrub.value)/1000);controls();}});
  close.addEventListener("click",()=>stop("Avatar preview closed. Generate again to inspect another mode.",true));
  mode.addEventListener("change",()=>{report=null;controls();say(plan?"Generate the selected experimental preview.":"Build planar rig targets first.");});
  exportButton.addEventListener("click",()=>{
    if(!report)return;
    const url=window.URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"}));
    const link=document.createElement("a");link.href=url;link.download="movement-avatar-preview-diagnostics.json";document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>window.URL.revokeObjectURL(url),1000);
  });
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&active)stop("Avatar preview closed while page was hidden.",true);});
  $("miObservedReplay")?.addEventListener("toggle",()=>{if(!$("miObservedReplay").open&&active)stop("Avatar preview closed.",true);});
  window.addEventListener("pagehide",()=>stop("Avatar preview closed."));
  window.PocketPTMIAvatarPreview=Object.freeze({setPlan});
  controls();
})(window,document);
