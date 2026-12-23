(function(window,document){
  'use strict';
  const file=document.getElementById('miImportFile'),side=document.getElementById('miImportSide'),analyze=document.getElementById('miAnalyze'),reset=document.getElementById('miReset'),download=document.getElementById('miDownload'),output=document.getElementById('miReport'),status=document.getElementById('miStatus');
  if(!file||!side||!analyze||!reset||!download||!output||!status)return;
  const api=window.PocketPTMovementAnalysisReport;
  const calibrate=document.getElementById('miCalibrate'),calibrationOutput=document.getElementById('miCalibrationResult'),calibrationExport=document.getElementById('miCalibrationExport');
  const stampButton=document.getElementById('miStamp'),stampOutput=document.getElementById('miStampResult'),stampExport=document.getElementById('miStampExport');
  const refTop=document.getElementById('miManualTop'),refBottom=document.getElementById('miManualBottom'),refRun=document.getElementById('miManualCompare'),refOutput=document.getElementById('miManualResult'),refExport=document.getElementById('miManualExport'),refPreviewTop=document.getElementById('miManualPreviewTop'),refPreviewBottom=document.getElementById('miManualPreviewBottom');
  const replaySelect=document.getElementById('miReplayCycle'),replayBuild=document.getElementById('miReplayBuild'),replayPlay=document.getElementById('miReplayPlay'),replayScrub=document.getElementById('miReplayScrub'),replayOutput=document.getElementById('miReplayStatus'),replayGraph=document.getElementById('miReplayGraph'),replayExport=document.getElementById('miReplayExport');
  const replayEnabled=!!(replaySelect&&replayBuild&&replayPlay&&replayScrub&&replayOutput&&replayGraph&&replayExport);
  const planBuild=document.getElementById('miPlanBuild'),planStatus=document.getElementById('miPlanStatus'),planExport=document.getElementById('miPlanExport');
  const planEnabled=!!(planBuild&&planStatus&&planExport);
  const squatBuild=document.getElementById('miSquatPlanBuild'),attemptBuild=document.getElementById('miAttemptPlanBuild');
  const universalBuild=document.getElementById('miUniversalPlanBuild');
  let planarPlan=null,planGeneration=0;
  function clearPlan(){
    planGeneration++;planarPlan=null;window.PocketPTMIAvatarPreview?.setPlan(null);
    if(universalBuild)universalBuild.disabled=!window.PocketPTMIUniversal||!file.files?.length;
    if(squatBuild)squatBuild.disabled=!api?.planarTargetReport||!file.files?.length;
    if(attemptBuild)attemptBuild.disabled=!api?.fullAttemptTargetReport||!file.files?.length;
  if(planEnabled){planBuild.disabled=true;planExport.disabled=true;planStatus.textContent='Build targets from an observed cycle or a side-view squat.';}
  }
  function buildDirectMotion(recording){
    clearPlan();
    if(!window.PocketPTMIUniversal)throw new TypeError("Movement engine unavailable. Reload the authorized lab.");
    const targets=window.PocketPTMIUniversal.buildFrontImportTargets(recording);
    planarPlan={...targets,universalFront:true,recording};
    planStatus.textContent="FRONTAL ARM EXPERIMENT · "+targets.sourceSampleCount+" samples · "+targets.durationMs+" ms. Upper arms only; no exercise recognition or scoring.";
    window.PocketPTMIAvatarPreview.setPlan(planarPlan);
    document.getElementById("miObservedReplay").open=true;
    const button=document.getElementById("miAvatarBuild");
    button.scrollIntoView({block:"center"});button.focus({preventScroll:true});
    return targets;
  }
  window.PocketPTMIUniversalImport=Object.freeze({build:buildDirectMotion});
  if(planEnabled){
    planBuild.addEventListener('click',async()=>{
      if(planBuild.disabled||!replay||!referenceReport)return;
      const token=++planGeneration,selected=file.files?.[0],source=referenceReport.personalized,cycleIndex=replay.cycleIndex;
      planarPlan=null;window.PocketPTMIAvatarPreview?.setPlan(null);planBuild.disabled=true;planExport.disabled=true;planStatus.textContent='Mapping observed samples to planar rig targets…';
      try{
        if(!selected||selected.size>(api.MAX_ATTEMPT_BYTES??api.MAX_BYTES))throw new TypeError('recording_unavailable');
        const text=await selected.text();
        if(token!==planGeneration)return;
        planarPlan=api.planarTargetReport(text,{side:source.selectedSide,cycleIndex,referenceTimestamps:{topMs:source.references.top.timestampMs,bottomMs:source.references.bottom.timestampMs}});
        const p=planarPlan,fmt=n=>n===null?'unavailable':n.toFixed(3);
        planStatus.textContent=['EXPERIMENTAL PLANAR TARGETS · '+p.selectedSide.toUpperCase(),
          p.frameCount+' measured frames · '+p.durationMs+' ms',
          'Bottom extremum: '+p.phaseAnchors.bottomExtremumMs+' ms elapsed; confirmation: '+p.phaseAnchors.bottomStampMs+' ms',
          ...Object.entries(p.segmentDiagnostics).map(([id,d])=>id+': '+d.observedFrames+'/'+p.frameCount+' directions; maximum projected length deviation '+(d.maximumRelativeDeviation===null?'unavailable':(100*d.maximumRelativeDeviation).toFixed(1)+'%')),
          'Wrist maximum projected displacement: '+fmt(p.contactDiagnostics.wrist.maxProjectedDisplacement)+' torso units',
          'Ankle maximum projected displacement: '+fmt(p.contactDiagnostics.ankle.maxProjectedDisplacement)+' torso units',
          'Depth assumed planar; opposite side and twist unobserved. Rig binding and ground contact NOT VERIFIED. No avatar animation or scoring approval.'].join('\n');
        planExport.disabled=false;window.PocketPTMIAvatarPreview?.setPlan(planarPlan);
      }catch(error){if(token===planGeneration)planStatus.textContent='Plan rejected: '+(error?.message||'invalid_plan');}
      finally{if(token===planGeneration)planBuild.disabled=false;}
    });
    squatBuild?.addEventListener('click',async()=>{
      const selected=file.files?.[0];
      if(squatBuild.disabled||!selected)return;
      const selectedSide=side.value||undefined;
      clearPlan();const token=planGeneration;
      squatBuild.disabled=true;planStatus.textContent='Qualifying the first complete side-view squat…';
      try{
        if(selected.size>(api.MAX_ATTEMPT_BYTES??api.MAX_BYTES))throw new TypeError('recording_too_large');
        const text=await selected.text();
        if(token!==planGeneration)return;
        planarPlan=api.planarTargetReport(text,{side:selectedSide,exerciseId:'bodyweight_squat'});
        planStatus.textContent='SIDE-VIEW SQUAT · '+planarPlan.selectedSide.toUpperCase()+' · '+
          planarPlan.frameCount+' measured samples · '+planarPlan.durationMs+' ms. Set chest direction to match the standing pose.';
        planExport.disabled=false;window.PocketPTMIAvatarPreview?.setPlan(planarPlan);
      }catch(error){if(token===planGeneration)planStatus.textContent='Squat targets rejected: '+(error?.message||'invalid_plan');}
      finally{if(token===planGeneration){squatBuild.disabled=false;planBuild.disabled=!replay;}}
    });
    attemptBuild?.addEventListener('click',async()=>{
      const selected=file.files?.[0];
      if(attemptBuild.disabled||!selected)return;
      const selectedSide=side.value||undefined;
      clearPlan();const token=planGeneration;
      attemptBuild.disabled=true;planStatus.textContent='Checking tracking across the selected recording…';
      try{
        if(selected.size>api.MAX_ATTEMPT_BYTES)throw new TypeError('recording_too_large');
        const text=await selected.text();
        if(token!==planGeneration)return;
        const input=JSON.parse(text);
        planarPlan=input.contract?.media?.attemptKind?api.fullAttemptTargetReport(text,{side:selectedSide}):api.continuousTargetReport(text,{side:selectedSide});
        let repNote='';
        if(planarPlan.attemptKind==='push_up_60_seconds'){
          planarPlan.repTimeline=null;
          try{
            const candidate=api.repetitionReport(text,{side:planarPlan.selectedSide,protocol:'bottom-first',fullAttempt:true});
            if(candidate.recordingId!==planarPlan.recordingId||candidate.selectedSide!==planarPlan.selectedSide||!candidate.usableFrameCount)throw Error('rep_evidence_unavailable');
            planarPlan.repTimeline=window.PocketPTMIUniversal.repTimeline.fromReport(candidate,planarPlan.durationMs);
            repNote=' Candidate repetitions: '+planarPlan.repTimeline.events.length+'.';
          }catch(error){repNote=' Repetition evidence unavailable: '+(error?.message||'invalid_rep_evidence')+'.';}
        }
        planStatus.textContent=planarPlan.frameCount+'/'+planarPlan.sourceSampleCount+
          ' samples have a visible side-view push-up pose. Generate the avatar to check which ranges can play.'+repNote;
        planExport.disabled=false;window.PocketPTMIAvatarPreview?.setPlan(planarPlan);
      }catch(error){
        if(token===planGeneration)planStatus.textContent=error?.message==='full_side_view_attempt_required'?
          'Process a video with the Full 60-second push-up attempt option first.':
          'Attempt rejected: '+(error?.message||'invalid_plan');
      }finally{if(token===planGeneration){attemptBuild.disabled=false;planBuild.disabled=!replay;}}
    });
    universalBuild?.addEventListener('click',async()=>{
      const selected=file.files?.[0];if(universalBuild.disabled||!selected)return;
      clearPlan();const token=planGeneration;universalBuild.disabled=true;
      try{
        if(selected.size>api.MAX_BYTES)throw new TypeError('recording_too_large');
        const recording=JSON.parse(await selected.text());if(token!==planGeneration)return;
        const targets=window.PocketPTMIUniversal.buildFrontImportTargets(recording);
        planarPlan={...targets,universalFront:true,recording};
        planStatus.textContent='FRONTAL ARM EXPERIMENT · '+targets.sourceSampleCount+' samples · '+targets.durationMs+' ms. Generate avatar; upper arms only, no exercise recognition or scoring.';
        window.PocketPTMIAvatarPreview?.setPlan(planarPlan);
      }catch(error){if(token===planGeneration)planStatus.textContent='Frontal motion rejected: '+error.message;}
      finally{if(token===planGeneration)universalBuild.disabled=false;}
    });
    planExport.addEventListener('click',()=>{
      if(!planarPlan)return;
      const url=window.URL.createObjectURL(new Blob([JSON.stringify(planarPlan,null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='movement-planar-rig-targets.json';document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>window.URL.revokeObjectURL(url),1000);
    });
  }
  let replay=null,replayAnimation=null,replayGeneration=0;
  function pauseReplay(){
    if(replayAnimation!==null)window.cancelAnimationFrame(replayAnimation);
    replayAnimation=null;if(replayEnabled)replayPlay.textContent='Play observed cycle';
  }
  function clearReplay(){
    replayGeneration++;pauseReplay();replay=null;clearPlan();
    if(!replayEnabled)return;
    replaySelect.replaceChildren(new Option('Select candidate cycle',''));
    for(const el of [replaySelect,replayBuild,replayPlay,replayScrub,replayExport])el.disabled=true;
    replayScrub.value='0';replayGraph.replaceChildren();
    replayOutput.textContent='Run personalized reference comparison first.';
  }
  function loadReplayCycles(p){
    clearReplay();if(!replayEnabled)return;
    for(const [i,rep] of p.repetitions.entries())replaySelect.add(new Option('Cycle '+(i+1)+' · '+rep.startMs+'–'+rep.endMs+' ms',String(i)));
    replaySelect.disabled=!p.repetitions.length;
    replayOutput.textContent=p.repetitions.length?'Choose a candidate cycle to reconstruct.':'No complete candidate cycle available.';
  }
  function drawReplay(elapsed){
    if(!replay)return;
    elapsed=Math.max(0,Math.min(replay.durationMs,elapsed));
    const f=replay.frames.findLast(p=>p.elapsedMs<=elapsed)||replay.frames[0];
    replayScrub.value=String(Math.round(elapsed));replayGraph.replaceChildren();
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
    // Fixed image coordinates, including original aspect ratio; never infer depth.
    const width=360,height=width*replay.height/replay.width;
    svg.setAttribute('viewBox','0 0 '+width+' '+height);
    svg.setAttribute('role','img');svg.setAttribute('aria-label','Observed '+replay.selectedSide+' side skeleton at '+f.timestampMs+' milliseconds');
    const add=(tag,attrs)=>{
      const el=document.createElementNS(ns,tag);
      for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
      svg.appendChild(el);
    };
    for(const [a,b] of [['shoulder','elbow'],['elbow','wrist'],['shoulder','hip'],['hip','knee'],['knee','ankle']]){
      const u=f.joints[a],v=f.joints[b];if(!u||!v)continue;
      add('line',{x1:u.x*width,y1:u.y*height,x2:v.x*width,y2:v.y*height,stroke:'#36b781','stroke-width':3,'stroke-linecap':'round'});
    }
    for(const p of Object.values(f.joints))if(p)add('circle',{cx:p.x*width,cy:p.y*height,r:3,fill:'#d7b65e'});
    replayGraph.appendChild(svg);
    replayOutput.textContent='Observed 2D only · '+replay.selectedSide.toUpperCase()+' · '+f.timestampMs+' ms source-relative · '+f.elapsedMs+'/'+replay.durationMs+' ms · elbow '+f.elbowAngleDegrees.toFixed(1)+'° · '+replay.frameCount+' measured frames. '+(!f.joints.knee?'Knee unavailable at this sample. ':'')+'No inferred depth or avatar approval.';
  }
  if(replayEnabled){
    replaySelect.addEventListener('change',()=>{
      replayGeneration++;pauseReplay();replay=null;clearPlan();replayGraph.replaceChildren();replayPlay.disabled=true;replayScrub.disabled=true;replayExport.disabled=true;
      replayBuild.disabled=replaySelect.value==='';
    });
    replayBuild.addEventListener('click',async()=>{
      if(replayBuild.disabled||!referenceReport)return;
      const token=++replayGeneration,source=referenceReport.personalized,cycleIndex=Number(replaySelect.value),selected=file.files?.[0];
      pauseReplay();replay=null;clearPlan();replayGraph.replaceChildren();replayPlay.disabled=true;replayScrub.disabled=true;replayExport.disabled=true;replayBuild.disabled=true;
      try{
        const text=await selected.text();
        if(token!==replayGeneration)return;
        replay=api.reconstructReport(text,{side:source.selectedSide,cycleIndex,referenceTimestamps:{topMs:source.references.top.timestampMs,bottomMs:source.references.bottom.timestampMs}});
        replayScrub.max=String(replay.durationMs);replayScrub.disabled=false;replayPlay.disabled=false;replayExport.disabled=false;drawReplay(0);if(planEnabled)planBuild.disabled=false;
      }catch(error){if(token===replayGeneration)replayOutput.textContent='Reconstruction rejected: '+(error?.message||'invalid_cycle');}
      finally{if(token===replayGeneration)replayBuild.disabled=false;}
    });
    replayPlay.addEventListener('click',()=>{
      if(!replay)return;
      if(replayAnimation!==null){pauseReplay();return;}
      const start=Number(replayScrub.value)>=replay.durationMs?0:Number(replayScrub.value),began=window.performance.now();
      replayPlay.textContent='Pause';
      const tick=now=>{
        const elapsed=Math.min(replay.durationMs,start+now-began);drawReplay(elapsed);
        if(elapsed>=replay.durationMs)pauseReplay();else replayAnimation=window.requestAnimationFrame(tick);
      };
      replayAnimation=window.requestAnimationFrame(tick);
    });
    replayScrub.addEventListener('input',()=>{pauseReplay();drawReplay(Number(replayScrub.value));});
    replayExport.addEventListener('click',()=>{
      if(!replay)return;
      const url=window.URL.createObjectURL(new Blob([JSON.stringify(replay,null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='movement-observed-cycle.json';document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>window.URL.revokeObjectURL(url),1000);
    });
    window.addEventListener('pagehide',pauseReplay);
  }
  const refsEnabled=!!(refTop&&refBottom&&refRun&&refOutput&&refExport&&refPreviewTop&&refPreviewBottom);
  let generation=0,referenceGeneration=0,report=null,calibration=null,stampReport=null,referenceReport=null;
  const count=document.getElementById('miCount'),ledger=document.getElementById('miLedger');
  const protocol=document.getElementById('miProtocol'),saveLedger=document.getElementById('miLedgerExport');
  const openingBottom=document.getElementById('miVerifiedOpeningBottom');
  const observedTurns=document.getElementById('miObservedTurns');
  let ledgerReport=null,ledgerGeneration=0;
  function clearLedger(){
    if(!count)return;
    ledgerGeneration++;
    ledgerReport=null;
    ledger.textContent='';
    saveLedger.disabled=true;
    count.disabled=!api?.repetitionReport||!file.files?.length;
  }
  if(count){
    for(const el of [refTop,refBottom,protocol])el.addEventListener('change',clearLedger);
    openingBottom?.addEventListener('change',clearLedger);
    observedTurns?.addEventListener('change',clearLedger);
    const clearOpeningReview=()=>{if(openingBottom)openingBottom.checked=false;};
    file.addEventListener('change',clearOpeningReview);
    side.addEventListener('change',clearOpeningReview);
    protocol.addEventListener('change',()=>{
      clearOpeningReview();
      if(openingBottom)openingBottom.disabled=protocol.value!=='bottom-first';
      if(observedTurns)observedTurns.disabled=protocol.value!=='bottom-first';
    });
    reset.addEventListener('click',()=>{
      protocol.value='bottom-first';
      if(openingBottom)openingBottom.disabled=false;
      if(observedTurns){observedTurns.disabled=false;observedTurns.checked=false;}
      clearOpeningReview();
    });
    count.addEventListener('click',async()=>{
      clearLedger();
      const token=ledgerGeneration,selected=file.files?.[0];
      if(!selected)return;
      count.disabled=true;
      try{
        if(selected.size>(api.MAX_ATTEMPT_BYTES??api.MAX_BYTES))throw new TypeError('recording_too_large');
        if(Boolean(refTop.value)!==Boolean(refBottom.value))throw new TypeError('Select both references or clear both.');
        const referenceTimestamps=refTop.value?{topMs:Number(refTop.value),bottomMs:Number(refBottom.value)}:undefined;
        const text=await selected.text();
        if(token!==ledgerGeneration)return;
        const release=document.getElementById('miReps').dataset.release;
        const metadata=release&&release!=='MI_RELEASE'?JSON.parse(decodeURIComponent(release)):{};
        const r=api.repetitionReport(text,{...metadata,side:side.value||undefined,protocol:protocol.value,referenceTimestamps,verifiedOpeningBottom:openingBottom?.checked===true,
          allowObservedTurns:observedTurns?.checked===true});
        const describe=p=>p.position+' '+p.sourceTimestampMs+' ms'+(p.evidenceSource?' (owner confirmed)':p.confirmation==='observed_turn'?' (turn confirmed)':'');
        ledger.textContent=[
          'Candidate repetitions: '+r.candidateCount+' · '+r.protocol+' · '+r.selectedSide+' side',
          r.usableFrameCount+'/'+r.frameCount+' usable frames · '+r.calibrationSource,
          'Top '+(r.policy.topMinimumDegrees===undefined?r.policy.topDegrees.toFixed(1)+'° (±10°)':'at least '+r.policy.topMinimumDegrees.toFixed(1)+'°')+' · bottom '+r.policy.bottomDegrees.toFixed(1)+'° (±10°)',
          ...(r.openingReview?[r.openingReview.applied?'Opening bottom supplied by owner review.':'Opening review unused. No qualifying top at the start of tracking.']:[]),
          'Position confirmation: '+(r.policy.turnConfirmation?'two qualifying frames or an observed turn':'two qualifying frames'),
          'Source video timeline',
          ...r.repetitions.map((rep,i)=>'#'+(i+1)+' '+rep.positions.map(describe).join(' → ')),
          'Qualified stamps: '+r.stamps.map(describe).join(', '),
          ...r.reasons,...r.incomplete.map(c=>c.reason==='fresh_ascent_before_return_bottom'
            ?'Review '+c.reviewSourceTimestampMs+' ms · New ascent before a confirmed bottom. Earlier attempt omitted.'
            :c.reason+' · '+c.state+' after '+describe(c.positions.at(-1))),
          ...r.interruptions.map(f=>'Tracking interruption at '+f.sourceTimestampMs+' ms'),
          ...r.samples.filter(s=>s.zone==='rejected').map(s=>'Rejected at '+(r.media.startMs+s.timestampMs)+' ms'),
          'Candidate evidence only. No official score.'
        ].join('\n');
        ledgerReport=r;
        saveLedger.disabled=false;
      }catch(error){if(token===ledgerGeneration)ledger.textContent='Rep analysis rejected: '+error.message;}
      finally{if(token===ledgerGeneration)count.disabled=false;}
    });
    saveLedger.addEventListener('click',()=>{
      if(!ledgerReport)return;
      const url=window.URL.createObjectURL(new Blob([JSON.stringify(ledgerReport,null,2)],{type:'application/json'}));
      const link=document.createElement('a');
      link.href=url;link.download='push-up-'+ledgerReport.sessionId+'.json';link.click();
      setTimeout(()=>window.URL.revokeObjectURL(url),1000);
    });
  }
  function resetReferences(){
    clearLedger();
    referenceGeneration++;referenceReport=null;clearReplay();
    if(!refsEnabled)return;
    for(const el of [refTop,refBottom]){el.replaceChildren(new Option('Select qualified frame',''));el.disabled=true;}
    for(const el of [refRun,refExport,refPreviewTop,refPreviewBottom])el.disabled=true;
    refOutput.textContent='Run fixed position stamps first to load qualified prerecorded samples.';
  }
  function referenceControls(){
    if(!refsEnabled)return;
    refRun.disabled=!stampReport?.referenceSelectionAvailable||!refTop.value||!refBottom.value||refTop.value===refBottom.value;
    refPreviewTop.disabled=!refTop.value;refPreviewBottom.disabled=!refBottom.value;
    refExport.disabled=!referenceReport;
  }
  function populateReferences(r){
    if(!refsEnabled||!r.referenceSelectionAvailable)return;
    const samples=r.samples.filter(p=>p.zone!=='rejected'&&Number.isFinite(p.elbowAngleDegrees));
    for(const el of [refTop,refBottom]){
      for(const p of samples)el.add(new Option(p.timestampMs+' ms · '+p.elbowAngleDegrees.toFixed(1)+'° · segment '+p.segmentIndex,String(p.timestampMs)));
      el.disabled=!samples.length;
    }
    refOutput.textContent=samples.length+' qualified samples on the '+r.selectedSide+' side. Select visually confirmed top and bottom references. Times are relative to the processed segment. The original evidence stays unchanged.';
    referenceControls();
  }
  if(refsEnabled){
    for(const el of [refTop,refBottom])el.addEventListener('change',()=>{
      referenceGeneration++;referenceReport=null;clearReplay();refOutput.textContent='Reference selection changed. Compare to evaluate the new windows.';referenceControls();
    });
    for(const [btn,select] of [[refPreviewTop,refTop],[refPreviewBottom,refBottom]])btn.addEventListener('click',()=>{
      if(!window.PocketPTMIVideoPreview?.seek(stampReport?.recordingId,Number(select.value)))refOutput.textContent='Matching source video is not loaded in this session. Use the relative timestamps to review the original separately; no video is stored.';
    });
    refRun.addEventListener('click',async()=>{
      if(refRun.disabled)return;
      const token=generation,refToken=++referenceGeneration,selected=file.files?.[0],topMs=Number(refTop.value),bottomMs=Number(refBottom.value),lockedSide=stampReport.selectedSide;
      referenceReport=null;clearReplay();refExport.disabled=true;refRun.disabled=true;
      try{
        const text=await selected.text();
        if(token!==generation||refToken!==referenceGeneration||topMs!==Number(refTop.value)||bottomMs!==Number(refBottom.value)||stampReport?.selectedSide!==lockedSide)return;
        referenceReport=api.compareReferenceReport(text,{side:lockedSide,topMs,bottomMs});
        const {baseline,personalized:p}=referenceReport;
        loadReplayCycles(p);
        const fmt=r=>r.elbowAngleDegrees.toFixed(1)+'° at '+r.timestampMs+' ms';
        refOutput.textContent=['EXPERIMENTAL ONLY · '+p.selectedSide.toUpperCase()+' side locked',
          'Top reference: '+fmt(p.references.top),'Bottom reference: '+fmt(p.references.bottom),
          'Personalized windows: top '+(p.policy.topDegrees-10).toFixed(1)+'–'+Math.min(180,p.policy.topDegrees+10).toFixed(1)+'°; bottom '+Math.max(0,p.policy.bottomDegrees-10).toFixed(1)+'–'+(p.policy.bottomDegrees+10).toFixed(1)+'°',
          'Fixed candidate repetitions: '+baseline.repetitions.length,'Personalized candidate repetitions: '+p.repetitions.length,
          'Fixed stamps: '+baseline.stamps.length+'; personalized stamps: '+p.stamps.length,
          ...p.repetitions.map(rep=>'Candidate cycle: '+rep.startMs+' → '+rep.bottomMs+' → '+rep.endMs+' ms'),
          ...p.segmentSummaries.map(seg=>'Segment '+seg.segmentIndex+': '+seg.lastState.replaceAll('_',' ')),
          'Same 75% confidence, two consecutive frames, and gap rules. Not official scoring or animation approval.'].join('\n');
      }catch(error){if(token===generation&&refToken===referenceGeneration)refOutput.textContent='Reference comparison rejected: '+(error?.message||'invalid_reference');}
      finally{if(token===generation&&refToken===referenceGeneration)referenceControls();}
    });
    refExport.addEventListener('click',()=>{
      if(!referenceReport)return;
      const url=window.URL.createObjectURL(new Blob([JSON.stringify(referenceReport,null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='movement-reference-comparison.json';
      document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>window.URL.revokeObjectURL(url),1000);
    });
  }
  function clear(message){generation++;resetReferences();report=null;calibration=null;stampReport=null;if(stampOutput)stampOutput.textContent='';document.getElementById('miStampGraph')?.replaceChildren();if(stampExport)stampExport.disabled=true;if(stampButton)stampButton.disabled=!api?.stampReport||!file.files?.length;if(calibrationOutput)calibrationOutput.textContent='';if(calibrationExport)calibrationExport.disabled=true;if(calibrate)calibrate.disabled=!api?.calibrateReport||!file.files?.length;output.value='';download.disabled=true;status.textContent=message;analyze.disabled=!api||!file.files?.length;}
  file.addEventListener('change',()=>clear('Select Analyze to inspect the local recording.'));
  side.addEventListener('change',()=>clear('Side changed. Analyze again.'));
  reset.addEventListener('click',()=>{file.value='';side.value='';clear('No recording selected.');});
  analyze.addEventListener('click',async()=>{
    clear('Analyzing local recording…');
    const token=generation,selected=file.files?.[0];
    if(!api||!selected){clear('Select a recording first.');return;}
    analyze.disabled=true;
    const started=window.performance?.now();
    let diagnostic=null;
    try{
      if(selected.size>(api.MAX_ATTEMPT_BYTES??api.MAX_BYTES))throw new TypeError('recording_too_large');
      const text=await selected.text();
      if(token!==generation)return;
      report=api.importReport(text,{side:side.value||undefined});
      diagnostic=report;
      output.value=JSON.stringify(report,null,2);
      status.textContent='Candidate: standard push-up — '+report.status+'; '+report.usableFrameCount+'/'+report.frameCount+' usable frames; '+report.repetitions.length+' candidate sequence(s). Not an official score or animation approval.';
      const q=report.evidenceQualification;
      if(q){
        const label=s=>s[0].toUpperCase()+s.slice(1);
        const detail=s=>{
          const info=q.bySide[s];
          const rejected=Object.entries(info.joints).filter(([,v])=>v.rejected>0)
            .sort((a,b)=>b[1].rejected-a[1].rejected);
          const joints=rejected.map(([name,v])=>name+' '+v.rejected+'/'+q.qualifiedFrameCount+' rejected ('+Object.entries(v.reasons).map(([k,n])=>k.replaceAll('_',' ')+': '+n).join(', ')+')').join('; ');
          return label(s)+': '+info.usableFrameCount+' accepted'+(joints?'; '+joints:'')+'.';
        };
        status.textContent+=' Capture-quality frames: '+q.captureUsableFrameCount+'/'+report.frameCount+
          '. Eligible for landmark checks: '+q.qualifiedFrameCount+'. Required joint confidence: '+Math.round(q.minimumLandmarkConfidence*100)+'%. '+
          detail('left')+' '+detail('right')+(report.reasonCodes.includes('tracking_evidence_missing')?' See technical report for first-failure counts.':'');
      }
      download.disabled=false;
    }catch(error){if(token!==generation)return;diagnostic={status:'import_rejected',reasonCodes:[error instanceof TypeError ? error.message : 'read_failed']};clear('Import rejected: '+(error?.message||'invalid_recording'));}
    finally{
      if(token===generation)analyze.disabled=false;
      if(diagnostic)window.PocketPTMovementDiagnostics?.record(diagnostic,
        started === undefined ? null : window.performance.now()-started);
    }
  });
  if(calibrate&&calibrationOutput&&calibrationExport){
    calibrate.addEventListener('click',async()=>{
      if(calibrate.disabled)return;
      const token=generation,selected=file.files?.[0];
      if(!selected)return;
      calibration=null;calibrate.disabled=true;calibrationExport.disabled=true;calibrationOutput.textContent='Comparing confidence levels…';
      try{
        if(selected.size>(api.MAX_ATTEMPT_BYTES??api.MAX_BYTES))throw new TypeError('recording_too_large');
        const text=await selected.text();
        if(token!==generation)return;
        calibration=api.calibrateReport(text);
        const range=m=>m.samples?m.min.toFixed(1)+'–'+m.max.toFixed(1)+'° ('+m.samples+' samples)':'No measurement';
        calibrationOutput.textContent='EXPERIMENTAL ONLY · '+calibration.model+' · '+calibration.captureUsableFrameCount+'/'+calibration.frameCount+' capture-quality frames\n'+calibration.trials.map(trial=>
          '\n'+Math.round(trial.minimumLandmarkConfidence*100)+'% minimum confidence\n'+['left','right'].map(side=>{
            const v=trial.sides[side];
            return side.toUpperCase()+': '+v.acceptedFrames+' accepted; '+v.segments+' segments; longest run '+v.longestRun+' frames / '+v.longestDurationMs+' ms; '+v.candidateSequences+' candidate sequences.\nElbow: '+range(v.measurements.elbow_angle)+'; alignment deviation: '+range(v.measurements.body_alignment)+' (all accepted segments)';
          }).join('\n')).join('\n')+'\n\nNot approved for scoring or animation.';
        calibrationExport.disabled=false;
      }catch(error){if(token===generation)calibrationOutput.textContent='Calibration rejected: '+(error?.message||'invalid_recording');}
      finally{if(token===generation)calibrate.disabled=false;}
    });
    calibrationExport.addEventListener('click',()=>{
      if(!calibration)return;
      const url=window.URL.createObjectURL(new Blob([JSON.stringify(calibration,null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='movement-confidence-calibration.json';
      document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>window.URL.revokeObjectURL(url),1000);
    });
  }
  const stampGraph=document.getElementById('miStampGraph');
  function formatPositionDiagnostics(r){
    const d=r.positionDiagnostics;
    if(!d)return '';
    const fmt=p=>p?p.elbowAngleDegrees.toFixed(1)+'° at '+p.timestampMs+' ms':'No measurement';
    const lines=['','POSITION WINDOW DIAGNOSTICS','Minimum elbow: '+fmt(d.extrema.minimum),'Maximum elbow: '+fmt(d.extrema.maximum)];
    for(const pos of ['top','bottom']){
      const w=d.windows[pos];
      lines.push(pos.toUpperCase()+': '+w.matchingFrames+' matching frames; longest run '+w.longestRun+'; '+w.persistentRuns+' persistent runs.');
    }
    lines.push('First persistent position: '+(d.firstPersistentPosition||'none'));
    if(!d.windows.top.persistentRuns)lines.push('Initial top stamp blocked: fewer than '+r.policy.minimumConsecutiveFrames+' consecutive top-window frames.');
    else if(d.firstPersistentPosition==='bottom')lines.push('Bottom observed before first persistent top; counting still requires a complete top-bottom-top cycle.');
    if(!d.windows.bottom.persistentRuns)lines.push('Bottom stamp blocked: insufficient consecutive bottom-window frames.');
    lines.push('Window runs:',...d.windowRuns.map(w=>w.position.toUpperCase()+' '+w.startMs+'–'+w.endMs+' ms · '+w.frames+' frame(s) · '+(w.persistenceMet?'persistent':'too short')));
    lines.push('FRAME TIMELINE · time / elbow / alignment / zone',...r.samples.map(p=>p.timestampMs+' ms · '+(Number.isFinite(p.elbowAngleDegrees)?p.elbowAngleDegrees.toFixed(1)+'°':'—')+' · '+(Number.isFinite(p.alignmentDeviationDegrees)?p.alignmentDeviationDegrees.toFixed(1)+'°':'—')+' · '+p.zone+' · segment '+p.segmentIndex));
    return '\n'+lines.join('\n');
  }
  function renderAngleTimeline(r){
    if(!stampGraph)return;
    stampGraph.replaceChildren();
    if(!r.samples.length)return;
    const svgNS='http://www.w3.org/2000/svg',svg=document.createElementNS(svgNS,'svg');
    svg.setAttribute('viewBox','0 0 360 190');svg.setAttribute('role','img');svg.setAttribute('aria-label','Timestamped elbow angles with top and bottom position windows; gaps are not joined.');
    const add=(tag,attrs,label)=>{
      const el=document.createElementNS(svgNS,tag);
      for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
      if(label!==undefined)el.textContent=label;
      svg.appendChild(el);return el;
    };
    const max=Math.max(1,...r.samples.map(p=>p.timestampMs));
    const x=t=>35+t/max*310,y=a=>155-a/180*140;
    for(const [target,color] of [[r.policy.topDegrees,'#2b9b71'],[r.policy.bottomDegrees,'#c59640']]){
      const low=Math.max(0,target-r.policy.toleranceDegrees),high=Math.min(180,target+r.policy.toleranceDegrees);
      add('rect',{x:35,y:y(high),width:310,height:y(low)-y(high),fill:color,opacity:.22});
    }
    for(const a of [0,45,90,135,180]){
      add('line',{x1:35,x2:345,y1:y(a),y2:y(a),stroke:'currentColor',opacity:.15});
      add('text',{x:30,y:y(a)+3,'text-anchor':'end','font-size':10,fill:'currentColor'},a+'°');
    }
    let previous=null;
    for(const sample of r.samples){
      if(!Number.isFinite(sample.elbowAngleDegrees)||sample.zone==='rejected'){previous=null;continue;}
      const angle=sample.elbowAngleDegrees;
      if(previous&&previous.segmentIndex===sample.segmentIndex&&sample.timestampMs-previous.timestampMs<=r.policy.maximumGapMs)
        add('line',{x1:x(previous.timestampMs),y1:y(previous.elbowAngleDegrees),x2:x(sample.timestampMs),y2:y(angle),stroke:'currentColor','stroke-width':1.6});
      add('circle',{cx:x(sample.timestampMs),cy:y(angle),r:2.6,fill:sample.zone==='top'?'#2b9b71':sample.zone==='bottom'?'#c59640':'currentColor'});
      previous=sample;
    }
    add('text',{x:35,y:173,'font-size':10,fill:'currentColor'},'0 ms');
    add('text',{x:345,y:173,'font-size':10,fill:'currentColor','text-anchor':'end'},max+' ms');
    stampGraph.appendChild(svg);
  }
  if(stampButton&&stampOutput&&stampExport){
    stampButton.addEventListener('click',async()=>{
      if(stampButton.disabled)return;
      const token=generation,selected=file.files?.[0];
      if(!selected)return;
      stampReport=null;resetReferences();stampGraph?.replaceChildren();stampButton.disabled=true;stampExport.disabled=true;stampOutput.textContent='Evaluating locked-side positions…';
      try{
        if(selected.size>(api.MAX_ATTEMPT_BYTES??api.MAX_BYTES))throw new TypeError('recording_too_large');
        const text=await selected.text();
        if(token!==generation)return;
        stampReport=api.stampReport(text,{side:side.value||undefined});
        const r=stampReport;
        stampOutput.textContent='EXPERIMENTAL ONLY · '+r.model+' · '+r.selectedSide.toUpperCase()+' side locked\n'+r.usableFrameCount+'/'+r.frameCount+' qualified frames; '+r.segmentCount+' uninterrupted segments.\nCandidate repetitions: '+r.repetitions.length+'\nPosition stamps: '+r.stamps.length+'\n'+r.stamps.map(p=>p.position.toUpperCase()+' · '+p.timestampMs+' ms · '+p.elbowAngleDegrees.toFixed(1)+'°').join('\n')+'\n'+r.segmentSummaries.map(s=>'Segment '+s.segmentIndex+': '+s.lastState.replaceAll('_',' ')+'; '+s.alignmentRejected+' alignment/measurement rejections').join('\n')+'\nNot approved for scoring or animation.';
        stampOutput.textContent+=formatPositionDiagnostics(r);
        renderAngleTimeline(r);
        populateReferences(r);
        stampExport.disabled=false;
      }catch(error){if(token===generation)stampOutput.textContent='Position stamping rejected: '+(error?.message||'invalid_recording');}
      finally{if(token===generation)stampButton.disabled=false;}
    });
    stampExport.addEventListener('click',()=>{
      if(!stampReport)return;
      const url=window.URL.createObjectURL(new Blob([JSON.stringify(stampReport,null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='movement-position-stamps.json';
      document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>window.URL.revokeObjectURL(url),1000);
    });
  }
  download.addEventListener('click',()=>{
    if(!report)return;
    const url=window.URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='movement-analysis-report.json';
    document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>window.URL.revokeObjectURL(url),1000);
  });
  clear(api?'No recording selected.':'Analysis dependency unavailable. Reload the authorized lab.');
})(window,document);
