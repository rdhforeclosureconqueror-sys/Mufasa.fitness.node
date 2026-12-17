(function installPushUpChallengePage(global){
'use strict';
function onReady(fn){if(global.document.readyState==='loading')global.document.addEventListener('DOMContentLoaded',fn,{once:true});else fn();}
onReady(async function boot(){
 if(new URLSearchParams(global.location.search).get('internalVideoTest')==='1'){
  try{
   for(let i=0;i<40&&!global.APP_AUTH?.token;i++)await new Promise(resolve=>global.setTimeout(resolve,250));
   const token=global.APP_AUTH?.token,origin=global.MaatApiClient?.origin?.()||global.RuntimeState?.getEndpoints?.()?.nodeBaseUrl||global.RuntimeState?.getBackendOrigin?.()||global.MAAT_BACKEND_ORIGIN||global.MAAT_NODE_BASE_URL||global.__MAAT_RUNTIME_CONFIG__?.backendOrigin;
   if(!token||!origin)throw Error('Sign in as an administrator first.');
   const response=await global.fetch(new URL('/api/challenges/pushup/video-test-access',origin),{headers:{Authorization:'Bearer '+token},cache:'no-store'});
   const payload=await response.json(),access=payload.data??payload;
   if(!response.ok||access.enabled!==true||token!==global.APP_AUTH?.token)throw Error('Internal testing is unavailable for this account.');
   if(!access.emailConfigured)throw Error('Email delivery is not configured.');
   global.__MUFASA_INTERNAL_FLAGS__={...global.__MUFASA_INTERNAL_FLAGS__,pushupCompetitionVisualOnly:true};
  }catch(error){
   const notice=global.document.createElement('p');notice.setAttribute('role','alert');notice.textContent='Video test unavailable: '+error.message;global.document.getElementById('videoStage')?.insertAdjacentElement('beforebegin',notice);
  }
 }

 const C=global.PushUpChallenge,$=id=>global.document.getElementById(id),profile=C.getPushUpProfile(),video=$('camera'),stage=$('videoStage');
 const storage=new C.PersonalBestStore(),previous=storage.best(),comparison=new C.ComparisonEngine(),recorder=new C.PerformanceRecorder({profile,userId:global.APP_AUTH?.getUser?.()?.id||'local-user'}),reps=new C.RepetitionEventEngine(),session=new C.ExerciseSessionEngine({profile,recorder,repetitions:reps}),definition=global.ExerciseChallenge.definitionFromDocument(global.document),challenge=new global.ExerciseChallenge.ChallengeController({definition,session,preview:global.__guidedSequencePlayer});
 const live=new C.GhostRenderer($('liveSkeleton')),ghost=new C.GhostRenderer($('ghostSkeleton')),camera=new C.CameraController({video});
 const competitionCanvas=$('competitionPoseOverlay'),competitionMode=global.PushUpVideoCompetition&&competitionCanvas?new global.PushUpVideoCompetition.VisualOnlyCompetitionMode({canvas:competitionCanvas,renderer:new C.GhostRenderer(competitionCanvas)}):null;competitionMode?.enable();
 const cameraBtn=$('cameraBtn'),switchBtn=$('switchCameraBtn'),cameraSelect=$('cameraSelect'),retryBtn=$('retryBtn'),practiceBtn=$('practiceBtn'),challengeBtn=$('challengeBtn'),finishBtn=$('finishBtn'),sideConfirmed=$('sideConfirmed');
 const query=new URLSearchParams(global.location.search),debug=query.get('poseDebug')==='1'||query.get('sequenceDebug')==='1';let detector=null,capture=null,engineReady=false,cameraActive=false,booting=false,ghostStart=0,lastFrame=null,resizeObserver=null;
 challenge.applyMetadata(global.document);$('poseDebug').hidden=!debug;$('cameraGuidance').textContent=profile.cameraGuidance;practiceBtn.disabled=challengeBtn.disabled=finishBtn.disabled=true;cameraBtn.disabled=true;
 /* Camera errors include NotAllowedError, NotFoundError, and browsers that does not support camera capture. */
 function status(message,bad=false){$('cameraStatus').textContent=message;$('cameraStatus').className=bad?'bad':'muted';}
 function diagnostic(event,detail={}){const entry=Object.freeze({event,...detail});const trace=global.__pushUpChallengeDiagnostics||(global.__pushUpChallengeDiagnostics=[]);trace.push(entry);if(trace.length>100)trace.shift();try{global.dispatchEvent(new CustomEvent('pocketpt:push-up-diagnostic',{detail:entry}));}catch(_){}try{global.console?.info?.('[PUSH_UP_DIAGNOSTIC]',entry);}catch(_){}return entry;}
 function cameraFailure(error){const name=String(error?.name||'').toLowerCase(),code=String(error?.code||'').toLowerCase();if(name==='notallowederror'||name==='securityerror')return'permission';if(name==='notfounderror'||name==='overconstrainederror')return'device';if(code==='video_playback_failed'||name==='notreadableerror'||name==='aborterror')return'stream';return'unknown';}
 let competitionRecorder=null,competitionReview=null,reviewControls=null;
 function recordingBusy(){return Boolean(competitionRecorder&&competitionRecorder.state!=='idle');}
 if(competitionMode?.enabled){
  const panel=global.document.createElement('section');panel.setAttribute('aria-label','Internal competition recording');
  panel.innerHTML='<h2>60-second video challenge</h2><p>Position your full body sideways to the camera. Recording is silent.</p><button type="button" data-start>Start recording</button> <button type="button" data-cancel disabled>Cancel</button><p data-state role="status"></p><div data-review hidden><video controls playsinline muted style="width:100%;max-height:420px"></video><label>Claimed repetitions <input type="number" min="0" max="10000" step="1" inputmode="numeric"></label> <button type="button" data-retake>Discard and retake</button> <button type="button" data-confirm disabled>Confirm count</button><p><label><input type="checkbox" data-consent> I consent to staff receiving and reviewing this video by email for internal testing. No public posting is authorized by this test.</label></p><button type="button" data-submit disabled>Submit for verification</button><p data-result role="status"></p></div>';
  stage.insertAdjacentElement('afterend',panel);
  const feed=global.document.createElement('section');feed.setAttribute('aria-label','Internal competition attempts');feed.innerHTML='<h2>Recent video attempts</h2><p>Internal testing only. Counts are not official until verified.</p><button type="button" data-refresh>Refresh attempts</button><p data-feed-status role="status"></p><div data-attempts></div>';panel.insertAdjacentElement('afterend',feed);
  const refresh=feed.querySelector('[data-refresh]'),feedStatus=feed.querySelector('[data-feed-status]'),attempts=feed.querySelector('[data-attempts]');
  function competitionEndpoint(route){const origin=global.MaatApiClient?.origin?.()||global.RuntimeState?.getEndpoints?.()?.nodeBaseUrl||global.RuntimeState?.getBackendOrigin?.()||global.MAAT_BACKEND_ORIGIN||global.MAAT_NODE_BASE_URL||global.__MAAT_RUNTIME_CONFIG__?.backendOrigin;if(!origin)throw Error('Backend unavailable');return new URL('/api/challenges/pushup/'+route,origin).href;}
  let feedGeneration=0;
  async function refreshAttempts(){
   const generation=++feedGeneration,token=global.APP_AUTH?.token;attempts.replaceChildren();refresh.disabled=true;feedStatus.textContent='Loading attempts…';
   try{
    if(!token)throw Error('Sign in required');
    const response=await global.fetch(competitionEndpoint('video-attempts'),{headers:{Authorization:'Bearer '+token},cache:'no-store'});
    const payload=await response.json();const rows=payload.data?.attempts??payload.attempts;
    if(!response.ok||!Array.isArray(rows))throw Error('Feed unavailable');
    if(generation!==feedGeneration||token!==global.APP_AUTH?.token)return;
    for(const row of rows){
     const item=global.document.createElement('article'),heading=global.document.createElement('h3'),detail=global.document.createElement('p'),date=global.document.createElement('p');
     heading.textContent=String(row.displayName||'Internal participant');
     const verified=row.status==='verified'&&Number.isInteger(row.officialCount);
     detail.textContent=verified?row.officialCount+' reps — Verified (claimed '+row.claimedCount+')':row.claimedCount+' reps — Unverified';
     const time=new Date(row.submittedAt);date.textContent=Number.isNaN(time.getTime())?'':time.toLocaleString();
     item.append(heading,detail,date);attempts.append(item);
    }
    feedStatus.textContent=rows.length?'Showing recent attempts.':'No attempts submitted yet.';
   }catch(error){if(generation===feedGeneration)feedStatus.textContent='Attempts unavailable. Sign in as an administrator and retry.';}
   finally{if(generation===feedGeneration)refresh.disabled=false;}
  }
  refresh.onclick=refreshAttempts;
  const admin=global.document.createElement('section');admin.setAttribute('aria-label','Administrator verification');admin.innerHTML='<h2>Administrator verification</h2><p>Review the matching Gmail attachment before confirming valid repetitions. Confirmation cannot be overwritten here.</p><button type="button" data-review-refresh>Refresh review queue</button><p role="status"></p><div data-queue></div>';feed.insertAdjacentElement('afterend',admin);
  const queue=admin.querySelector('[data-queue]'),adminStatus=admin.querySelector('[role=status]'),queueRefresh=admin.querySelector('button');let queueGeneration=0,verifying=false;
  async function refreshQueue(){
   if(verifying)return;
   const generation=++queueGeneration,token=global.APP_AUTH?.token;queue.replaceChildren();queueRefresh.disabled=true;adminStatus.textContent='Loading review queue…';
   try{
    if(!token)throw Error('Sign in required');
    const response=await global.fetch(competitionEndpoint('video-review'),{headers:{Authorization:'Bearer '+token},cache:'no-store'});const payload=await response.json(),rows=payload.data?.attempts??payload.attempts;
    if(!response.ok||!Array.isArray(rows))throw Error('Queue unavailable');
    if(generation!==queueGeneration||token!==global.APP_AUTH?.token)return;
    for(const row of rows){
     const article=global.document.createElement('article'),heading=global.document.createElement('h3'),reference=global.document.createElement('p'),label=global.document.createElement('label'),input=global.document.createElement('input'),checkLabel=global.document.createElement('label'),check=global.document.createElement('input'),button=global.document.createElement('button'),message=global.document.createElement('p');
     heading.textContent=row.displayName+' — '+row.claimedCount+' claimed reps';reference.textContent='Member ID: '+row.memberId+' · Gmail attachment: pushup-'+row.submissionId+' (.mp4 or .webm)';
     input.type='number';input.min='0';input.max='10000';input.step='1';input.inputMode='numeric';label.append('Official valid repetitions ',input);
     check.type='checkbox';checkLabel.append(check,' I reviewed the matching video and confirm this count.');
     button.type='button';button.textContent='Confirm official count';button.disabled=true;message.setAttribute('role','status');
     const valid=()=>/^\d+$/.test(input.value)&&Number(input.value)<=10000&&check.checked;
     const update=()=>{button.disabled=verifying||!valid();};input.oninput=check.onchange=update;
     button.onclick=async()=>{
      if(verifying||!valid()||token!==global.APP_AUTH?.token)return;
      verifying=true;button.disabled=input.disabled=check.disabled=queueRefresh.disabled=true;message.textContent='Saving verification…';
      try{
       const res=await global.fetch(competitionEndpoint('video-attempts/'+encodeURIComponent(row.id)+'/verify'),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({officialCount:Number(input.value)})});
       const body=await res.json();if(!res.ok||(body.data?.attempt??body.attempt)?.status!=='verified')throw Error('Verification not confirmed');
       verifying=false;await Promise.all([refreshQueue(),refreshAttempts()]);
      }catch(error){message.textContent='Verification not confirmed. Refresh the queue before retrying.';}
      finally{verifying=false;input.disabled=check.disabled=queueRefresh.disabled=false;update();}
     };
     article.append(heading,reference,label,checkLabel,button,message);queue.append(article);
    }
    adminStatus.textContent=rows.length?'Review pending submissions.':'No submissions awaiting verification.';
   }catch(error){if(generation===queueGeneration)adminStatus.textContent='Review queue unavailable. Sign in as an administrator and retry.';}
   finally{if(generation===queueGeneration)queueRefresh.disabled=false;}
  }
  queueRefresh.onclick=refreshQueue;
  void refreshQueue();void refreshAttempts();
  const q=s=>panel.querySelector(s), playback=q('video'),count=q('input[type=number]'),review=q('[data-review]'),confirm=q('[data-confirm]'),result=q('[data-result]');
  const consent=q('[data-consent]'),submit=q('[data-submit]'),retake=q('[data-retake]');let sending=false,submissionId=null,confirmed=false,accepted=false,attempted=false;
  function submissionControls(){submit.disabled=sending||accepted||!confirmed||!consent.checked||!competitionReview?.draft();count.disabled=confirm.disabled=sending||attempted;retake.disabled=sending;consent.disabled=sending||attempted;}
  competitionReview=new global.PushUpVideoCompetition.CompetitionReview({onChange:model=>{playback.pause();if(model.objectUrl)playback.src=model.objectUrl;else{playback.removeAttribute('src');playback.load();}review.hidden=!model.blob;count.value='';consent.checked=false;submissionId=null;confirmed=false;accepted=false;attempted=false;result.textContent='';submissionControls();confirm.disabled=true;}});
  reviewControls=()=>{q('[data-start]').disabled=recordingBusy()||!cameraActive||camera.loading||!sideConfirmed.checked||session.state==='active'||!!competitionReview.blob;q('[data-cancel]').disabled=!recordingBusy();};
  count.oninput=()=>{confirmed=false;const valid=competitionReview.setCount(count.value);submissionControls();confirm.disabled=!valid;result.textContent='';};
  confirm.onclick=()=>{if(competitionReview.draft()){confirmed=true;result.textContent='Count confirmed — unverified.';submissionControls();}};
  consent.onchange=submissionControls;
  submit.onclick=async()=>{
   const draft=competitionReview.draft(),token=global.APP_AUTH?.token;
   if(sending||accepted||!confirmed||!consent.checked||!draft)return;
   if(!token){result.textContent='Sign in as an administrator before submitting.';return;}
   sending=true;attempted=true;submissionControls();result.textContent='Sending video for review…';
   try{
    submissionId ||= global.crypto.randomUUID();
    const encoded=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('Video could not be read'));reader.readAsDataURL(draft.video);});
    const response=await global.fetch(competitionEndpoint('video-submissions'),{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({submissionId,claimedCount:draft.claimedCount,videoBase64:encoded,mime:draft.video.type.split(';')[0],consent:true})});
    const payload=await response.json();if(!response.ok||!(payload.data?.accepted===true||payload.accepted===true))throw Error('Submission not accepted');
    competitionReview.clear();accepted=true;result.textContent='Email accepted for delivery. Your count is unverified.';q('[data-state]').textContent=result.textContent;void refreshAttempts();void refreshQueue();
   }catch(error){result.textContent='Submission not confirmed. Retry the same recording and count.';}
   finally{sending=false;submissionControls();controls();}
  };
  q('[data-retake]').onclick=()=>{competitionReview.clear();controls();};
  q('[data-start]').onclick=()=>competitionRecorder.start();
  q('[data-cancel]').onclick=()=>competitionRecorder.cancel();
  competitionRecorder=new global.PushUpVideoCompetition.CompetitionRecordingController({video,drawPose:(canvas,ctx)=>{if(!lastFrame||lastFrame.trackingState===C.TRACKING_STATES.LOST)return;const layer=global.document.createElement('canvas');layer.width=canvas.width;layer.height=canvas.height;const renderer=new C.GhostRenderer(layer);renderer.setTransform(C.createVideoScreenTransform({sourceWidth:video.videoWidth,sourceHeight:video.videoHeight,containerWidth:canvas.width,containerHeight:canvas.height,objectFit:'contain',isMirrored:false,devicePixelRatio:1}));renderer.draw(lastFrame,'rgba(91,192,255,.95)');ctx.drawImage(layer,0,0);},canStart:()=>cameraActive&&!camera.loading&&sideConfirmed.checked&&session.state!=='active'&&!competitionReview.blob,onState:state=>{q('[data-state]').textContent=({preparing:'Get into position — recording starts in 3 seconds.',recording:'Recording — 60 seconds.',stopping:'Preparing playback.',idle:''})[state];controls();},onComplete:blob=>{try{competitionReview.load(blob);status('Internal recording complete.');}catch(error){status(error.message,true);}controls();},onError:error=>status(error.message,true)});
  global.__pushUpInternalRecording={start:()=>competitionRecorder.start(),cancel:()=>competitionRecorder.cancel(),draft:()=>competitionReview.draft()};
 }
 function trackingReady(){return Boolean(lastFrame?.trackingState===C.TRACKING_STATES.LOCKED&&lastFrame.analysisUsable);}
 function controls(){reviewControls?.();const active=session.state==='active'||recordingBusy(),ready=engineReady&&cameraActive&&sideConfirmed.checked&&trackingReady()&&!active;practiceBtn.disabled=!ready;challengeBtn.disabled=!ready;finishBtn.disabled=session.state!=='active';cameraSelect.disabled=!cameraActive||active||camera.loading;switchBtn.disabled=!cameraActive||camera.devices.length<2||active||camera.loading;switchBtn.hidden=camera.devices.length<2;if(active){cameraSelect.title=switchBtn.title='Finish the current session before switching cameras.';}else{cameraSelect.title=switchBtn.title='';}}
 function populate(){cameraSelect.replaceChildren(...camera.devices.map(device=>{const option=global.document.createElement('option');option.value=device.deviceId;option.textContent=device.friendlyLabel;option.selected=device.deviceId===camera.selectedDeviceId;return option;}));$('currentCamera').textContent=cameraActive?`Camera active: ${camera.selectedCameraLabel}`:'No camera active.';}
 function layout(){if(!video.videoWidth||!video.videoHeight)return;const rect=stage.getBoundingClientRect(),dpr=global.devicePixelRatio||1;for(const canvas of [$('liveSkeleton'),$('ghostSkeleton'),competitionCanvas].filter(Boolean)){canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);}const transform=C.createVideoScreenTransform({sourceWidth:video.videoWidth,sourceHeight:video.videoHeight,containerWidth:rect.width,containerHeight:rect.height,objectFit:'cover',isMirrored:camera.isMirrored,devicePixelRatio:dpr});live.setTransform(transform);ghost.setTransform(transform);competitionMode?.resize(transform);stage.classList.toggle('mirrored',camera.isMirrored);if(lastFrame)live.draw(lastFrame,'rgba(68,223,145,.9)');if(debug){const preview=global.__guidedSequencePlayer;$('poseDebug').textContent=JSON.stringify({source:[video.videoWidth,video.videoHeight],canvas:[$('liveSkeleton').width,$('liveSkeleton').height],container:[rect.width,rect.height],devicePixelRatio:dpr,...camera.state,scale:transform.scale,offsetX:transform.offsetX,offsetY:transform.offsetY,...capture?.diagnostics(),validationTelemetry:recorder.developerTelemetry(),sequenceExpected:session.sequenceMatcher?.expected(),confidencePerRequiredLandmark:lastFrame?.landmarkDiagnostics,previewInitializationState:global.__gesePreviewInitializationError?'failed':global.__gesePreviewInitialized?'initialized':'pending',previewInitializationError:global.__gesePreviewInitializationError||null,activePreviewTimerCount:preview?.activeTimerCount?.()||0,currentPreviewPhase:$('movementPreview')?.dataset.expectedPhase||null,currentLiveExpectedPhase:session.state==='active'?session.sequenceMatcher?.expected():null,previewMode:preview?.mode||'UNAVAILABLE',reducedMotion:global.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false,visibilityState:global.document.visibilityState,lastPhaseAdvanceTimestamp:preview?.lastAdvanceTimestamp||null,geseDefinitionId:session.sequenceMatcher?.definition?.sequenceId||null,geseFingerprint:session.sequenceMatcher?.engine?.templateFingerprint||null,eventCorrelationStatus:session.correlator?.status?.()||null},null,2);}}
 function resetTracking(){capture?.resetTracking();lastFrame=null;live.context?.clearRect(0,0,live.canvas.width,live.canvas.height);controls();}
 const trackingMessages={SEARCHING:'Looking for your side-view pose…',STABILIZING:'Pose found — stabilizing…',LOCKED:'Pose locked',DEGRADED:'Tracking reduced — keep your full body visible.',RECOVERING:'Pose found — stabilizing…',LOST:'Pose lost — return to the camera view.'};
 function renderFrame(frame){const changed=lastFrame?.trackingState!==frame.trackingState;lastFrame=frame;live.draw(frame,'rgba(68,223,145,.9)');competitionMode?.observePose(frame);$('confidence').textContent=trackingMessages[frame.trackingState]||'Looking for pose…';$('confidence').className=frame.trackingState===C.TRACKING_STATES.LOCKED?'ok':frame.trackingState===C.TRACKING_STATES.LOST?'bad':'muted';if(changed)status(frame.trackingState===C.TRACKING_STATES.LOCKED?`Pose locked · Camera active: ${camera.selectedCameraLabel}. No raw video will be saved.`:trackingMessages[frame.trackingState],frame.trackingState===C.TRACKING_STATES.LOST);if(session.state==='active'){const event=challenge.observe(frame);$('reps').textContent=String(reps.count);if(frame.analysisUsable&&frame.trackingState===C.TRACKING_STATES.LOCKED){const d=C.alignmentDeviation(frame.landmarks),max=profile.poseAnalysis.rules[0].thresholds.maximumDeviationDegrees;$('alignment').textContent=d==null?'Form analysis limited to supported measurements.':d<=max?`Supported alignment: within ${max}° validated maximum.`:`Supported alignment: deviation exceeds ${max}°; keep hips in line with shoulders.`;}else $('alignment').textContent='Tracking unclear. Analysis and sequence matching are paused.';if(event.legacyEvent)$('reps').animate?.([{transform:'scale(1.25)'},{transform:'scale(1)'}],{duration:250});if(session.mode==='challenge'&&previous)ghost.draw(ghost.frameAt(previous,Date.now()-ghostStart));}controls();if(debug)layout();}
 async function initializePoseEngine(){if(booting)return;booting=true;engineReady=false;cameraBtn.disabled=true;cameraBtn.textContent='Loading pose engine…';retryBtn.hidden=true;status('Loading pose engine…');try{if(!global.isSecureContext)throw Object.assign(new Error('Camera access requires HTTPS or localhost.'),{code:'INSECURE_CONTEXT'});if(typeof global.__ensurePoseRuntime!=='function')throw new Error('TensorFlow dependency loader is unavailable.');await global.__ensurePoseRuntime();await global.tf.ready();if(!global.poseDetection?.SupportedModels?.MoveNet||!global.PoseRuntime?.initMoveNetDetector)throw new Error('MoveNet runtime is unavailable.');diagnostic('pose_runtime_started');detector=await global.PoseRuntime.initMoveNetDetector({ensurePoseRuntime:global.__ensurePoseRuntime});diagnostic('pose_model_ready');engineReady=true;cameraBtn.disabled=false;cameraBtn.textContent='Enable Camera';status('Pose engine ready. Camera permission required.');}catch(error){diagnostic('camera_failed_pose_runtime',{code:error?.code||'runtime'});status(error.code==='INSECURE_CONTEXT'?'Camera access requires HTTPS.':`Pose engine failed to load: ${error.message}`,true);retryBtn.hidden=false;}finally{booting=false;controls();}}
 async function activate(deviceId,initial=false){if(session.state==='active'||recordingBusy()){status('Finish the current session before switching cameras.',true);return;}cameraBtn.disabled=true;switchBtn.disabled=true;status(initial?'Requesting front camera…':'Switching camera…');capture?.stop();resetTracking();try{diagnostic('camera_request_started',{mode:initial?'initial':'switch'});if(initial)await camera.initial();else await camera.switchTo(deviceId);diagnostic('camera_permission_granted');cameraActive=true;populate();layout();diagnostic('camera_stream_ready',{facing:camera.selectedFacingMode==='environment'?'rear':'front'});capture=new C.PoseCaptureEngine({profile,onFrame:renderFrame,onStatus:message=>status(message)});await capture.start(video,{detector});diagnostic('camera_frame_loop_started');cameraBtn.hidden=true;status(`Camera active: ${camera.selectedCameraLabel}. Hold still while pose tracking stabilizes.`);}catch(error){cameraActive=false;diagnostic(`camera_failed_${cameraFailure(error)}`,{code:error?.code||error?.name||'unknown'});status(C.cameraErrorMessage(error),true);retryBtn.hidden=false;cameraBtn.hidden=false;cameraBtn.disabled=false;}controls();}
 cameraBtn.onclick=()=>engineReady&&detector&&activate('',true);cameraSelect.onchange=()=>activate(cameraSelect.value);switchBtn.onclick=()=>{if(session.state==='active'||recordingBusy()){status('Finish the current session before switching cameras.',true);return;}const index=camera.devices.findIndex(d=>d.deviceId===camera.selectedDeviceId),next=camera.devices[(index+1)%camera.devices.length];if(next)activate(next.deviceId);};
 function start(mode){if(recordingBusy())return;if(!engineReady||!detector||!cameraActive||!sideConfirmed.checked){status('Stable pose tracking, an active camera, and confirmed side view are required.',true);controls();return;}if(!trackingReady()){status('Stable pose tracking is required.',true);controls();return;}capture.resetTracking();lastFrame=null;challenge.start(mode,{requiredViewEstablished:true});ghostStart=Date.now();$('mode').textContent=mode==='practice'?'Practice':'Challenge';$('reps').textContent='0';$('summary').textContent=challenge.configuration.completion.activeMessage;controls();}
 practiceBtn.onclick=()=>start('practice');challengeBtn.onclick=()=>start('challenge');sideConfirmed.onchange=controls;retryBtn.onclick=initializePoseEngine;retryBtn.addEventListener('click',()=>{if(engineReady)activate(cameraSelect.value||'',!cameraActive);});
 finishBtn.onclick=()=>{if(session.state!=='active')return;const result=challenge.finish(),s=result.summary;$('summary').textContent=`${s.valid?'Valid':'Not comparable'} session\n${s.validRepetitions} ${challenge.configuration.completion.repetitionLabel} · ${(s.completionTimeMs/1000).toFixed(1)} seconds\n${s.usableFramePercentage.toFixed(0)}% usable frames · ${(s.overallConfidence*100).toFixed(0)}% confidence\n${(s.totalTrackingLossDurationMs/1000).toFixed(1)}s tracking loss · ${(s.longestContinuousDropoutMs/1000).toFixed(1)}s longest dropout · ${s.recoveryEvents} recoveries${result.invalidationReason?`\nReason: ${result.invalidationReason}`:''}`;if(result.mode==='challenge'&&s.valid)storage.save(result);const versus=previous&&comparison.compare(result,previous);$('comparison').textContent=versus?.compatible?`${versus.repetitionDelta>=0?'+':''}${versus.repetitionDelta} repetitions; ${(versus.completionTimeDeltaMs/1000).toFixed(1)}s completion-time difference.`:'No compatible previous valid session for this result.';controls();};
 video.addEventListener('loadedmetadata',layout);for(const event of ['resize','orientationchange','fullscreenchange'])global.addEventListener(event,layout);resizeObserver=global.ResizeObserver?new global.ResizeObserver(layout):null;resizeObserver?.observe(stage);global.addEventListener('pagehide',()=>{competitionRecorder?.cancel();competitionReview?.clear();capture?.stop();camera.stop();resizeObserver?.disconnect();});global.__pushUpChallengeBootstrap={initializePoseEngine,updateStarts:controls,cameraController:camera,recalculateOverlay:layout};initializePoseEngine();

 /* ── 3D motion preview ─────────────────────────────────────────────────────
    Mounted as a sibling to the camera path. Success or failure here MUST NOT
    affect camera readiness, repetition counting, or Practice/Challenge gating.
 ─────────────────────────────────────────────────────────────────────────── */
 (function mountMotionPreview(){
   try{
     const container=$('motionPreviewContainer'),fallbackSvg=$('motionFallbackSvg'),viewControls=$('motionViewControls');
     if(!container||typeof global.ProductMotionPreview?.create!=='function')return;
     function setUsable(usable){container.style.visibility=usable?'visible':'hidden';container.style.pointerEvents=usable?'auto':'none';container.setAttribute('aria-hidden',String(!usable));if(fallbackSvg)fallbackSvg.style.display=usable?'none':'';if(viewControls){viewControls.hidden=!usable;if(!usable)viewControls.onclick=null;}}
     setUsable(false);
     const preview=global.ProductMotionPreview.create({
       container,
       exerciseId:'push-up',
       autoplay:true,
       onDiagnostic(entry){diagnostic(entry.event,entry.code?{code:entry.code}:{});},
       onStatus(){},
       onError(){setUsable(false);}
     });
     global.addEventListener('pagehide',()=>{const controls=$('motionViewControls');if(controls){controls.onclick=null;controls.hidden=true;}preview.dispose();},{once:true});
     global.__pushUpMotionPreview=preview;
     preview.mount().then(result=>{
       const controls=$('motionViewControls'),status=preview.getStatus?.();
       const usable=Boolean(result?.ok&&controls&&(status==='playing'||status==='ready')&&preview.resetView?.());
       setUsable(usable);
       if(!usable)return;
       controls.onclick=event=>{const view=event.target?.dataset?.motionView;if(!view)return;if(view==='reset')preview.resetView();else preview.setView(view);};
     }).catch(()=>setUsable(false));
   }catch(_){}
 })();
});
})(window);
