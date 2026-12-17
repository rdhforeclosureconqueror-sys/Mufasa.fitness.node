(function(root,factory){var api=factory(root);if(typeof module==="object"&&module.exports)module.exports=api;else root.MotionLabRuntime=api;})(typeof globalThis!=="undefined"?globalThis:this,function(env){"use strict";
  var STATUS=Object.freeze({not_run:"NOT RUN",running:"RUNNING",pass:"PASS",fail:"FAIL",unavailable:"UNAVAILABLE",aborted:"ABORTED"});
  var STAGES=["route_gate","feature_flag","webgl_capability","three_dependency","session_create","renderer_init","render_loop","context_status","cleanup","repeated_lifecycle","gltf_loader","draco","avatar_asset","skeleton","animation_clip","anatomy_asset","muscle_metadata"];
  var state,session,host,events=[],visibilityHandlers=[],avatarRequestVersion=0;
  function now(){return env.performance?.now?.()??Date.now();} function blank(){return Object.fromEntries(STAGES.map(function(s){return[s,{stage:s,status:"not_run"}];}));}
  function safe(value){return String(value||"").replace(/Bearer\s+\S+/gi,"Bearer [redacted]").slice(0,160);}
  function set(stage,status,started,code,message){state.stages[stage]={stage:stage,status:status,elapsedMs:started==null?undefined:Math.max(0,Math.round((now()-started)*10)/10),code:code?safe(code):undefined,message:message?safe(message):undefined};log(stage+" "+STATUS[status]+(code?" "+code:""));render();return state.stages[stage];}
  function log(message){events.push({at:new Date().toISOString(),message:safe(message)});if(events.length>60)events.shift();}
  function counts(){return env.PocketPTDisposableMotionSession?.diagnostics?.()||{activeSessions:0,activeRafs:0,listeners:0,timers:0,canvases:0};}
  function viewerStatus(message){var el=env.document?.getElementById("viewerStatus");if(el)el.textContent=message;}
  function result(stage,status,elapsedMs,code,message){return Object.freeze({stage:stage,status:status,...(elapsedMs==null?{}:{elapsedMs:elapsedMs}),...(code?{code:safe(code)}:{}),...(message?{message:safe(message)}:{})});}
  function render(){updateCompatibilityControls();if(!env.document)return;var tbody=env.document.getElementById("stages");if(!tbody)return;tbody.replaceChildren();STAGES.forEach(function(key){var d=state.stages[key],tr=tbody.insertRow();[key,STATUS[d.status],d.elapsedMs==null?"—":d.elapsedMs+" ms",d.code||d.message||"—"].forEach(function(v,i){var c=tr.insertCell();c.textContent=v;if(i===1)c.className="status-"+d.status;});});var c=counts(),dl=env.document.getElementById("resources");dl.replaceChildren();[["Active Sessions",c.activeSessions],["Active RAF Owners",c.activeRafs],["Owned Listeners",c.listeners],["Owned Timers",c.timers],["Mounted Canvases",c.canvases],["Session State",session?.state||"none"]].forEach(function(x){var dt=env.document.createElement("dt"),dd=env.document.createElement("dd");dt.textContent=x[0];dd.textContent=x[1];dl.append(dt,dd);});var ad=env.document.getElementById("avatarDiagnostics");if(ad){ad.replaceChildren();var a=state.avatar||{},box=a.boundingBox,clips=(a.animations||[]).map(function(x){return x.name+" ("+x.duration+" s, "+x.trackCount+" tracks; "+x.skeletalTrackCount+" skeletal, "+x.morphTrackCount+" morph)";}).join("; ")||"none",arows=[["Profile",a.avatarProfileId||"none"],["Source",a.sourceAsset||"—"],["Nodes / meshes",a.nodeCount==null?"—":a.nodeCount+" / "+a.meshCount],["Skinned meshes / skins",a.skinnedMeshCount==null?"—":a.skinnedMeshCount+" / "+a.skinCount],["Joints",a.jointCount??"—"],["Root / skeleton root",a.rootName? a.rootName+" / "+a.skeletonRoot:"—"],["Bone sample",a.boneNameSample?.join(", ")||"—"],["Dimensions",box?Object.values(box.dimensions).map(function(v){return Number(v).toFixed(3);}).join(" × "):"—"],["Bounding center",box?Object.values(box.center).map(function(v){return Number(v).toFixed(3);}).join(", "):"—"],["Camera distance",a.cameraFit?.distance==null?"—":Number(a.cameraFit.distance).toFixed(3)],["Materials / textures",a.materialCount==null?"—":a.materialCount+" / "+a.textureCount],["Animations",a.animationCount??"—"],["Clip inventory",clips],["Sanitized raw names",a.nameNormalization?.sanitizedNameCount??"—"]];arows.forEach(function(x){var dt=env.document.createElement("dt"),dd=env.document.createElement("dd");dt.textContent=x[0];dd.textContent=x[1];ad.append(dt,dd);});}var md=env.document.getElementById("motionDiagnostics");if(md){md.replaceChildren();var d=state.motion||{},pd=session?.playbackDiagnostics?.()||{},range=d.activePlaybackRange,rows=[["Selected Thriller part",d.selectedPart||"—"],["Stable motion ID",d.motionId||"none"],["Source FBX",d.sourceFbx||"—"],["Derived runtime asset",d.runtimeAsset||"—"],["Source skeleton / profile",d.sourceSkeletonProfile||"—"],["Target avatar profile",d.targetAvatarProfile||d.avatarProfileId||state.avatar?.avatarProfileId||"none"],["Target skeleton profile",d.targetSkeletonProfile||"—"],["Retarget profile",d.retargetProfile||"—"],["FIRST FAILING BOUNDARY",d.firstFailingBoundary||"—"],["Avatar profile",d.avatarProfileId||state.avatar?.avatarProfileId||"none"],["Animation source",d.animationSource||"none"],["Binding mode",d.bindingMode||"—"],["Motion ID",d.motionId||"none"],["Fixture ID",d.fixtureId||"none"],["Skeleton profile",d.skeletonProfile||"—"],["Intended tracks",d.intendedTrackCount??"—"],["Bound tracks",d.boundTrackCount??"—"],["Exercise ID",d.exerciseId||"—"],["Phase count",d.phaseCount??"—"],["Duration",d.duration==null?"—":d.duration+" s"],["Source duration",d.sourceDuration==null?"—":d.sourceDuration+" s"],["Active playback range",range?range.mode+" ("+range.start+"–"+range.end+" s)":"—"],["Target count",d.targetCount??"—"],["Bound targets",d.boundTargetCount??d.boundTrackCount??"—"],["Unbound targets",d.unboundTargetCount??d.unboundTrackCount??"—"],["Unbound track names",d.unboundTracks?.join(", ")||"none"],["Skeletal tracks",d.skeletalTrackCount??"—"],["Morph tracks",d.morphTrackCount??"—"],["Current phase",session?.currentMotionPhase?.()||"—"],["Playback state",state.playback||pd.state||"stopped"],["Loop",pd.loop===false?"off":"on"],["Current time",Number(pd.currentTime||0).toFixed(3)+" s"],["Clip name",d.clipName||"—"],["Clip duration",d.clipDuration==null?d.sourceDuration==null?"—":d.sourceDuration+" s":d.clipDuration+" s"],["Track count",d.trackCount??"—"]];rows.forEach(function(x){var dt=env.document.createElement("dt"),dd=env.document.createElement("dd");dt.textContent=x[0];dd.textContent=x[1];md.append(dt,dd);});}var hist=env.document.getElementById("history");hist.replaceChildren();events.slice().reverse().forEach(function(e){var li=env.document.createElement("li");li.textContent=e.at.slice(11,19)+" "+e.message;hist.appendChild(li);});var life=env.document.getElementById("pageLifecycle");life.replaceChildren();[["Document visibility",env.document.visibilityState||"unknown"],["Session rendering",c.activeRafs?"running":"stopped"],["Last lifecycle event",state.lastLifecycle||"none"]].forEach(function(x){var dt=env.document.createElement("dt"),dd=env.document.createElement("dd");dt.textContent=x[0];dd.textContent=x[1];life.append(dt,dd);});}
  function options(kind){var frameCount=0,o={onError:function(error){set(error.code==="context_lost"?"context_status":"render_loop","fail",null,error.code);},onFrame:function(){if(++frameCount%15===0&&state.motion)render();}};if(kind==="webgl")o.probeCapability=function(){return{supported:false,reason:"webgl_unavailable"};};if(kind==="renderer_init"||kind==="runtime")o.injectFailure=kind;if(kind==="dependency")o.loader={probeCapability:function(){return{supported:true};},loadThree:async function(){throw Object.assign(new Error("Injected dependency failure"),{code:"dependency_load_failed"});}};return o;}
  function clearSelection(){if(state){state.avatar=null;state.motion=null;state.playback="stopped";state.avatarLoading=false;}}
  async function start(kind){
    avatarRequestVersion++;session?.dispose();session=null;clearSelection();host?.replaceChildren();
    viewerStatus("Starting Motion Lab renderer…");
    var t=now(),runtime=env.PocketPTDisposableMotionSession;
    if(!runtime){set("session_create","unavailable",t,"runtime_unavailable");viewerStatus("Motion Lab runtime unavailable; no renderer is active.");return {status:"failed",code:"runtime_unavailable"};}
    var active=runtime.createMotionSession(options(kind));session=active;set("session_create","pass",t);
    var started=now(),out=await active.start(host);
    if(session!==active)return {status:"failed",code:"session_aborted"};
    if(out.status==="ready"){
      viewerStatus("Renderer active — primitive diagnostic scene ready.");
      set("webgl_capability","pass",started);set("three_dependency","pass",started);set("renderer_init","pass",started);set("render_loop","pass",started);
      if(kind==="context_loss")active.canvas?.dispatchEvent(new Event("webglcontextlost",{cancelable:true}));
      if(kind==="runtime")await new Promise(function(r){env.requestAnimationFrame(function(){env.requestAnimationFrame(r);});});
    }else{
      viewerStatus("Renderer unavailable ("+(out.code||"runtime_failed")+").");
      var status=out.code==="session_aborted"?"aborted":out.code==="unsupported"?"unavailable":"fail",stage=out.code==="dependency_load_failed"?"three_dependency":out.code==="unsupported"?"webgl_capability":"renderer_init";
      set(stage,status,started,out.code);
    }
    render();return out;
  }
  function stop(){var t=now();avatarRequestVersion++;session?.dispose();session=null;clearSelection();viewerStatus("No renderer is active. Start a session to resume the viewer.");set("cleanup","pass",t);render();}
  async function loadAvatar(profile){
    if(!session||session.state!=="running"){var started=await start();if(started?.status!=="ready")return started;}
    profile=profile||env.PocketPTAvatarProfiles.profiles.reference;
    var active=session,version=++avatarRequestVersion,t=now();clearSelection();state.avatarLoading=true;render();
    var out=await active.loadAvatar(profile);
    if(active!==session||version!==avatarRequestVersion)return {status:"failed",code:"session_aborted"};
    state.avatarLoading=false;
    if(out.status==="ready")state.avatar=out.diagnostics;
    viewerStatus(out.status==="ready"?"Renderer active — "+profile.displayName+" loaded, lit, and camera-fitted.":"Renderer active — avatar load failed ("+(out.code||"asset_load_failed")+").");
    set("gltf_loader",out.status==="ready"?"pass":"fail",t,out.code);set("avatar_asset",out.status==="ready"?"pass":"fail",t,out.code);set("skeleton",out.status==="ready"?"pass":"fail",t,out.code,out.diagnostics?out.diagnostics.boneCount+" bones, "+out.diagnostics.skinnedMeshCount+" skinned meshes":null);
    render();return out;
  }
  function unloadAvatar(){avatarRequestVersion++;var out=session?.unloadAvatar?.()||{status:"ready"};clearSelection();viewerStatus(session?.state==="running"?"Renderer active — no avatar selected.":"No renderer is active.");render();return out;}
  function personalizedAvatarState(){
    var diagnostics=state?.avatar,profile=env.PocketPTAvatarProfiles?.profiles?.personalized;
    var mounted=Boolean(session?.state==="running"&&session?.avatar&&diagnostics?.avatarProfileId===profile?.avatarId);
    if(!mounted)return Object.freeze({mounted:false,avatar:null,avatarId:null,avatarProfile:null,skeletonProfile:null,skeleton:null,boneNames:Object.freeze([]),animations:Object.freeze([]),embeddedAnimations:Object.freeze([]),restPoseValid:false});
    return Object.freeze({mounted:true,avatar:profile,avatarId:diagnostics.avatarProfileId,avatarProfile:profile,skeletonProfile:profile?.skeletonProfile||null,skeleton:Object.freeze({bones:diagnostics.boneNames}),boneNames:diagnostics.boneNames,animations:diagnostics.animations,embeddedAnimations:diagnostics.animations,restPoseValid:false});
  }

  async function loadAnimation(){if(state.avatar?.avatarProfileId!=="phase-e-reference")return incompatible("Phase E fixture requires the Phase E reference avatar.");var t=now(),out=await session?.loadAnimation(env.PocketPTPhaseEAssets.paths.animation)||{status:"failed",code:"avatar_required"};if(out.status==="ready"){state.motion={...out.diagnostics,avatarProfileId:state.avatar?.avatarProfileId,animationSource:"phase-e-animation-fixture",bindingMode:"DIRECT / PROFILE-COMPATIBLE"};state.playback="ready";}set("animation_clip",out.status==="ready"&&out.diagnostics.unboundTrackCount===0?"pass":"fail",t,out.code,out.diagnostics?out.diagnostics.trackCount+" tracks; "+out.diagnostics.unboundTrackCount+" unbound":null);return out;}

  function incompatible(message){var out={status:"failed",code:"incompatible_avatar_profile"};viewerStatus(message);set("animation_clip","fail",null,out.code,message);return out;}
  function updateCompatibilityControls(){
    if(!env.document)return;
    var running=session?.state==="running",id=running&&!state?.avatarLoading?state?.avatar?.avatarProfileId:null;
    function disabled(name,value){var button=env.document.getElementById(name);if(button)button.disabled=value;}
    ["loadAnimation","loadPushUp"].forEach(function(name){disabled(name,id!=="phase-e-reference");});
    disabled("loadSynthesizedSquat",!running||Boolean(state?.avatarLoading));
    var squatButton=env.document.getElementById("loadSynthesizedSquat"),squatVersion=env.PocketPTSquatMotionSpec?.spec?.version;
    if(squatButton)squatButton.textContent="Load Synthesized Squat"+(squatVersion==null?"":" v"+squatVersion)+" (Reference Only)";
    disabled("loadCoachMiniSquat",!running||Boolean(state?.avatarLoading));
    ["loadNativeAnimation","nativePlaybackMode","loadExtractedAnimation"].forEach(function(name){disabled(name,id!=="avaturn-personalized-candidate");});disabled("thrillerMotion",id!=="avaturn-personalized-candidate");
    var playback=session?.playbackDiagnostics?.().state,selected=Boolean(id&&state?.motion&&playback!=="unloaded");
    ["playAnimation","restartAnimation","unloadAnimation","loopAnimation"].forEach(function(name){disabled(name,!selected);});
    disabled("pauseAnimation",!selected||playback!=="playing");disabled("resumeAnimation",!selected||playback!=="paused");disabled("stopAnimation",!selected);
    disabled("unloadAvatar",!id);disabled("stopSession",!running);
  }

  function loadNativeAnimation(){if(state.avatar?.avatarProfileId!=="avaturn-personalized-candidate")return incompatible("Native Avaturn animation requires the personalized Avaturn avatar.");var t=now(),mode=env.document?.getElementById("nativePlaybackMode")?.value||"body-window",out=session?.loadNativeAnimation?.(mode)||{status:"failed",code:"avatar_required"};if(out.status==="ready"){state.motion=out.diagnostics;state.playback="ready";viewerStatus("Native Avaturn animation selected ("+out.diagnostics.activePlaybackRange.mode+"). Press Play to begin.");}set("animation_clip",out.status==="ready"&&out.diagnostics.unboundTrackCount===0?"pass":"fail",t,out.code,out.diagnostics?out.diagnostics.trackCount+" tracks; "+out.diagnostics.boundTrackCount+" bound; "+out.diagnostics.unboundTrackCount+" unbound":null);render();return out;}
  async function loadExtractedAnimation(){if(state.avatar?.avatarProfileId!=="avaturn-personalized-candidate")return incompatible("RETARGET REQUIRED: extracted native fixture requires the personalized Avaturn avatar.");var t=now(),fixture=env.PocketPTAvaturnPushUpFixture?.fixture,out=await session?.loadExtractedAnimation?.(fixture)||{status:"failed",code:"avatar_required"};if(out.status==="ready"){state.motion=out.diagnostics;state.playback="ready";viewerStatus("Extracted independent push-up fixture selected. Press Play to begin.");}set("animation_clip",out.status==="ready"&&out.diagnostics.unboundTrackCount===0?"pass":"fail",t,out.code,out.diagnostics?out.diagnostics.intendedTrackCount+" intended; "+out.diagnostics.boundTrackCount+" bound; "+out.diagnostics.unboundTrackCount+" unbound":null);render();return out;}
  async function selectThrillerMotion(motionId){
    env.PocketPTRetargetMotionCompatibility?.markCrashBoundary?.("THRILLER_SELECT_REQUESTED",motionId);
    var motion=env.PocketPTThrillerMotionCatalog?.get?.(motionId),t=now();
    if(!motion){var catalogFail={status:"failed",code:"thriller_catalog_invalid",diagnostics:{motionId:motionId||null,firstFailingBoundary:"catalog",playbackState:"unloaded"}};state.motion=catalogFail.diagnostics;state.playback="stopped";set("animation_clip","fail",t,catalogFail.code,"FIRST FAILURE: catalog");render();return catalogFail;}
    var selected={selectedPart:motion.displayName,motionId:motion.id,sourceFbx:motion.sourceFbxPath,runtimeAsset:motion.runtimeAssetPath,sourceSkeletonProfile:motion.sourceSkeletonProfile,targetAvatarProfile:motion.targetAvatarProfile,targetSkeletonProfile:motion.targetSkeletonProfile,retargetProfile:motion.retargetProfile,bindingMode:motion.bindingMode,clipName:null,clipDuration:null,trackCount:0,intendedTrackCount:0,boundTrackCount:0,unboundTrackCount:0,unboundTracks:[],playbackState:"unloaded",firstFailingBoundary:"target avatar"};
    state.motion=selected;state.playback="stopped";session?.unloadMotion?.();
    if(state.avatar?.avatarProfileId!==motion.targetAvatarProfile){var required={status:"failed",code:"avatar_required",diagnostics:selected};viewerStatus("Load Personalized Avaturn Avatar before inspecting "+motion.displayName+".");set("animation_clip","fail",t,required.code,"FIRST FAILURE: target avatar");render();return required;}
    var out=await session?.loadIndependentRetargetedMotion?.(motion)||{status:"failed",code:"thriller_runtime_unsupported",diagnostics:{...selected,firstFailingBoundary:"loader"}};
    state.motion={...selected,...out.diagnostics,animationSource:"independent-thriller-motion"};
    if(out.status==="ready"&&out.diagnostics?.unboundTrackCount===0){state.playback="ready";viewerStatus(motion.displayName+" bound. Press Play to begin.");}
    else{state.playback="stopped";var first=state.motion.firstFailingBoundary||"loader";viewerStatus((out.code==="THRILLER_BROWSER_ASSET_REQUIRED"?"FIRST FAILURE: THRILLER_BROWSER_ASSET_REQUIRED — LOCAL BINARY ACTION REQUIRED: ":"FIRST FAILURE: "+first+" — ")+motion.runtimeAssetPath);}
    set("animation_clip",out.status==="ready"&&out.diagnostics?.unboundTrackCount===0?"pass":"fail",t,out.code,"FIRST FAILURE: "+(state.motion.firstFailingBoundary||"NONE"));render();return out;
  }

  function unloadAnimation(){var out=session?.unloadMotion?.()||{status:"ready"};state.motion=null;state.playback="stopped";viewerStatus("Animation unloaded; avatar remains in its rest pose.");render();return out;}
  async function loadMotionSpec(contract){
    var avatarId=state.avatar?.avatarProfileId,coachTarget=contract?.spec?.coachRetarget?.targetAvatarProfileId;
    var referenceCompatible=avatarId==="phase-e-reference"&&!coachTarget;
    var coachCompatible=avatarId==="avaturn-personalized-candidate"&&coachTarget===avatarId&&contract?.spec?.skeleton?.targetSkeletonProfile==="avaturn-native-v1";
    if(session?.state!=="running"||state.avatarLoading||(!referenceCompatible&&!coachCompatible))return incompatible("Development Motion Spec requires either the Phase E reference avatar or an explicitly validated Coach-retargeted contract for the personalized Avaturn avatar.");
    var t=now(),compiler=contract?.spec?.generationMetadata?.cameraCapture===true?contract.compiler:env.PocketPTMotionSpecClip,check;
    try{check=contract?.validate?.(contract.spec);}catch(_){check=null;}
    if(!check?.valid||contract?.spec?.status!=="development-test-only"){
      var invalid={status:"failed",code:"motion_spec_invalid"};set("animation_clip","fail",t,invalid.code,check?.errors?.join(", "));viewerStatus("Motion could not be loaded (motion_spec_invalid).");return invalid;
    }
    state.motion=null;state.playback="stopped";
    var out;
    try{out=session.loadMotionSpec(contract.spec,compiler);}catch(_){out={status:"failed",code:"motion_compile_failed"};}
    if(out.status==="ready"){
      state.motion={...out.diagnostics,avatarProfileId:state.avatar.avatarProfileId,animationSource:"development-motion-spec",bindingMode:coachCompatible?"CANONICAL / COACH-RETARGETED":"DIRECT / LOADER-NORMALIZED",skeletonProfile:contract?.spec?.skeleton?.targetSkeletonProfile||contract?.spec?.skeleton?.id||null,coachRetarget:contract?.spec?.coachRetarget||null};state.playback="ready";
      viewerStatus("Renderer active — "+(contract.spec.displayName||contract.spec.motionId)+" loaded. Press Play to inspect it.");
    }else{
      var failedSpatial=out.diagnostics?.lowerBodySpatialDiagnostics||out.diagnostics||{},failedConstraint=failedSpatial.firstFailedSemanticConstraint||out.diagnostics?.firstFailingBoundary?.constraint||null;
      state.motion={...out.diagnostics,avatarProfileId:state.avatar.avatarProfileId,animationSource:"rejected-development-motion-spec",firstFailingBoundary:failedConstraint||out.code||"motion_compile_failed"};state.playback="stopped";
      viewerStatus("NEW DRAFT NOT LOADED — previous motion cleared. "+(out.code||"motion_compile_failed")+(failedConstraint?"; first constraint: "+failedConstraint:""));
    }
    var failureMessage=out.diagnostics?.unboundTargets?.join(", ")||out.diagnostics?.lowerBodySpatialDiagnostics?.firstFailedSemanticConstraint||out.diagnostics?.firstFailedSemanticConstraint||out.diagnostics?.firstFailingBoundary?.constraint;
    set("animation_clip",out.status==="ready"&&out.diagnostics?.unboundTargetCount===0?"pass":"fail",t,out.code,out.status==="ready"?out.diagnostics.trackCount+" tracks; "+out.diagnostics.unboundTargetCount+" unbound targets":failureMessage);
    render();return out;
  }
  function loadPushUp(){return loadMotionSpec(env.PocketPTPushUpMotionSpec);}
  async function loadWorkoutCoach(){
    if(session?.state!=="running"||state.avatarLoading)return {status:"failed",code:"session_not_ready"};
    var profile=env.PocketPTAvatarProfiles?.profiles?.workoutCoach;
    if(!profile)return incompatible("The Rugby HQ Coach Avatar outfit is unavailable.");
    if(session.avatar&&session.avatarProfile?.assetUrl===profile.assetUrl)return {status:"ready"};
    return loadAvatar(profile);
  }
  async function loadCoachMiniSquat(){
    if(session?.state!=="running"||state.avatarLoading)return {status:"failed",code:"session_not_ready"};
    var compiler=env.PocketPTSupportedMiniSquatClip;
    if(!compiler)return incompatible("The supported mini squat motion is unavailable.");
    var avatar=await loadWorkoutCoach();
    if(avatar.status!=="ready")return avatar;
    var out=session.loadSupportedMiniSquat(compiler);
    state.motion=out.status==="ready"?{...out.diagnostics,animationSource:"coach-supported-mini-squat"}:null;
    state.playback=out.status==="ready"?"ready":"stopped";
    viewerStatus(out.status==="ready"?"Supported mini squat loaded on your Coach Avatar. Press Play.":"Supported mini squat could not load ("+out.code+").");
    set("animation_clip",out.status==="ready"?"pass":"fail",null,out.code);
    render();return out;
  }
  async function loadSynthesizedSquat(){
    if(state.avatarLoading)return {status:"failed",code:"avatar_load_in_progress"};
    if(state.avatar?.avatarProfileId!=="phase-e-reference"){
      var reference=env.PocketPTAvatarProfiles?.profiles?.reference;
      if(!reference)return {status:"failed",code:"dependency_load_failed"};
      viewerStatus("Preparing grounded synthesized squat reference avatar…");
      var out=await loadAvatar(reference);
      if(out.status!=="ready")return out;
    }
    return loadMotionSpec(env.PocketPTSquatMotionSpec);
  }

  async function failure(kind){if(kind==="timeout"||kind==="abort")stop();if(kind==="timeout"){var t=now(),s=env.PocketPTDisposableMotionSession.createMotionSession({loader:{probeCapability:function(){return{supported:true};},loadThree:function(){return new Promise(function(){});}}});session=s;set("three_dependency","running",t);await new Promise(function(r){env.setTimeout(r,30);});s.dispose();session=null;return set("three_dependency","fail",t,"load_timeout");}if(kind==="abort"){var release,s=env.PocketPTDisposableMotionSession.createMotionSession({loader:{probeCapability:function(){return{supported:true};},loadThree:function(){return new Promise(function(r){release=r;});}}});session=s;var pending=s.start(host);s.dispose();release({});var out=await pending;session=null;return set("session_create","aborted",null,out.code);}return start(kind);}
  async function stress(cycles){var t=now(),failures=0,completed=0,retained={actions:0,mixers:0,avatarRoots:0,gltfAssetReferences:0,clipsOwnedBySession:0,sceneAvatarObjects:0,pendingRequests:0};set("repeated_lifecycle","running",t);for(var i=0;i<cycles;i++){var out=await start();if(out.status==="ready")out=await loadAvatar(env.PocketPTAvatarProfiles.profiles.personalized);if(out.status==="ready")out=await loadExtractedAnimation();if(out.status==="ready"){session.play();session.pause();session.resume();session.stop();session.restart();session.setLoop(false);session.setLoop(true);unloadAnimation();unloadAvatar();}if(out.status!=="ready")failures++;else completed++;var owned=session?.ownershipDiagnostics?.()||retained;Object.keys(retained).forEach(function(key){retained[key]+=owned[key]||0;});stop();}var c=counts(),ok=failures===0&&Object.values(c).every(function(v){return v===0;})&&Object.values(retained).every(function(v){return v===0;});state.stress={cyclesRequested:cycles,cyclesCompleted:completed,failures:failures,...c,...retained,totalElapsedMs:Math.round(now()-t)};set("repeated_lifecycle",ok?"pass":"fail",t,ok?null:"resource_leak");return state.stress;}
  function reset(){stop();state={stages:blank(),lastLifecycle:"none",stress:null,avatar:null,motion:null,playback:"stopped"};events=[];host?.replaceChildren();viewerStatus("No renderer is active. Initialize Runtime, then start a session.");render();}
  function summary(){return "Motion Lab Diagnostic\n"+STAGES.map(function(k){return k+": "+STATUS[state.stages[k].status];}).join("\n");}
  function mount(node){host=node;state={stages:blank(),lastLifecycle:"none",stress:null,avatar:null,motion:null,playback:"stopped"};set("route_gate","pass");set("feature_flag","pass");var vh=function(e){state.lastLifecycle=e.type+" "+new Date().toISOString();render();};env.document.addEventListener("visibilitychange",vh);env.addEventListener("pagehide",vh);visibilityHandlers=[[env.document,"visibilitychange",vh],[env,"pagehide",vh]];render();}
  function initialize(){if(!visibilityHandlers.length&&host)mount(host);var init=env.document.getElementById("initializeRuntime");if(init)init.disabled=true;function enable(id){var el=env.document.getElementById(id);if(el)el.disabled=false;}["disposeRuntime","startSession","stopSession","stressTest","loadAvatar","loadPersonalizedAvatar","unloadAvatar","loadAnimation","loadPushUp","loadSynthesizedSquat","loadNativeAnimation","loadExtractedAnimation","nativePlaybackMode","thrillerMotion","unloadAnimation","playAnimation","pauseAnimation","resumeAnimation","stopAnimation","restartAnimation","loopAnimation"].forEach(enable);env.document.querySelectorAll("[data-failure]").forEach(function(b){b.disabled=false;b.onclick=function(){failure(b.dataset.failure);};});env.document.getElementById("startSession").onclick=function(){start();};env.document.getElementById("stopSession").onclick=stop;env.document.getElementById("loadAvatar").onclick=function(){return loadAvatar(env.PocketPTAvatarProfiles.profiles.reference);};env.document.getElementById("loadPersonalizedAvatar").onclick=function(){return loadAvatar(env.PocketPTAvatarProfiles.profiles.personalized);};env.document.getElementById("unloadAvatar").onclick=unloadAvatar;env.document.getElementById("loadAnimation").onclick=loadAnimation;env.document.getElementById("loadNativeAnimation").onclick=loadNativeAnimation;env.document.getElementById("loadExtractedAnimation").onclick=loadExtractedAnimation;var thriller=env.document.getElementById("thrillerMotion");if(thriller)thriller.onchange=function(e){if(e.target.value)return selectThrillerMotion(e.target.value);};env.document.getElementById("unloadAnimation").onclick=unloadAnimation;env.document.getElementById("loadPushUp").onclick=loadPushUp;env.document.getElementById("loadSynthesizedSquat").onclick=loadSynthesizedSquat;var coachPreview=env.document.getElementById("loadCoachMiniSquat");if(coachPreview)coachPreview.onclick=loadCoachMiniSquat;function control(name,status){return function(){if(!session||session.state!=="running")return {status:"failed",code:"animation_required"};var out=session?.[name]?.()||{status:"failed",code:"animation_required"};if(out.diagnostics&&state.motion?.motionId?.startsWith?.("thriller-part-"))state.motion={...state.motion,...out.diagnostics};state.playback=out.status!=="failed"?(out.status||status):"failed";if(out.code==="VISIBLE_AVATAR_BONES_NOT_ANIMATED")viewerStatus("FIRST FAILURE: VISIBLE_AVATAR_BONES_NOT_ANIMATED — timeline advanced but mounted avatar transforms did not change.");render();return out;};}env.document.getElementById("playAnimation").onclick=control("play","playing");env.document.getElementById("pauseAnimation").onclick=control("pause","paused");env.document.getElementById("resumeAnimation").onclick=control("resume","playing");env.document.getElementById("stopAnimation").onclick=control("stop","stopped");env.document.getElementById("restartAnimation").onclick=control("restart","playing");env.document.getElementById("loopAnimation").onchange=function(e){session?.setLoop(e.target.checked);render();};env.document.getElementById("disposeRuntime").onclick=dispose;env.document.getElementById("resetLab").onclick=reset;env.document.getElementById("stressTest").onclick=function(){stress(50);};env.document.getElementById("copySummary").onclick=function(){env.navigator.clipboard?.writeText(summary());};updateCompatibilityControls();render();}
  function dispose(){
    stop();visibilityHandlers.forEach(function(x){x[0].removeEventListener(x[1],x[2]);});visibilityHandlers=[];
    var init=env.document?.getElementById("initializeRuntime");if(init)init.disabled=false;
    ["disposeRuntime","startSession","stressTest","loadAvatar","loadPersonalizedAvatar"].forEach(function(id){var button=env.document?.getElementById(id);if(button)button.disabled=true;});
    env.document?.querySelectorAll("[data-failure]").forEach(function(button){button.disabled=true;});
  }
  return Object.freeze({STATUS:STATUS,STAGES:Object.freeze(STAGES.slice()),result:result,mount:mount,initialize:initialize,start:start,stop:stop,loadAvatar:loadAvatar,loadWorkoutCoach:loadWorkoutCoach,unloadAvatar:unloadAvatar,personalizedAvatarState:personalizedAvatarState,gymCompatibilityState:personalizedAvatarState,loadAnimation:loadAnimation,loadNativeAnimation:loadNativeAnimation,loadExtractedAnimation:loadExtractedAnimation,selectThrillerMotion:selectThrillerMotion,unloadAnimation:unloadAnimation,loadPushUp:loadPushUp,loadSynthesizedSquat:loadSynthesizedSquat,loadMotionSpec:loadMotionSpec,failure:failure,stress:stress,reset:reset,dispose:dispose,summary:summary,snapshot:function(){return{stages:state?.stages,resources:counts(),stress:state?.stress,avatar:state?.avatar,motion:state?.motion,playback:state?.playback,events:events.slice()};}});
});
