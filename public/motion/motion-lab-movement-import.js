(function(window,document){
  'use strict';
  const file=document.getElementById('miImportFile'),side=document.getElementById('miImportSide'),analyze=document.getElementById('miAnalyze'),reset=document.getElementById('miReset'),download=document.getElementById('miDownload'),output=document.getElementById('miReport'),status=document.getElementById('miStatus');
  if(!file||!side||!analyze||!reset||!download||!output||!status)return;
  const api=window.PocketPTMovementAnalysisReport;
  const calibrate=document.getElementById('miCalibrate'),calibrationOutput=document.getElementById('miCalibrationResult'),calibrationExport=document.getElementById('miCalibrationExport');
  const stampButton=document.getElementById('miStamp'),stampOutput=document.getElementById('miStampResult'),stampExport=document.getElementById('miStampExport');
  let generation=0,report=null,calibration=null,stampReport=null;
  function clear(message){generation++;report=null;calibration=null;stampReport=null;if(stampOutput)stampOutput.textContent='';document.getElementById('miStampGraph')?.replaceChildren();if(stampExport)stampExport.disabled=true;if(stampButton)stampButton.disabled=!api?.stampReport||!file.files?.length;if(calibrationOutput)calibrationOutput.textContent='';if(calibrationExport)calibrationExport.disabled=true;if(calibrate)calibrate.disabled=!api?.calibrateReport||!file.files?.length;output.value='';download.disabled=true;status.textContent=message;analyze.disabled=!api||!file.files?.length;}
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
      if(selected.size>api.MAX_BYTES)throw new TypeError('recording_too_large');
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
        if(selected.size>api.MAX_BYTES)throw new TypeError('recording_too_large');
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
      stampReport=null;stampGraph?.replaceChildren();stampButton.disabled=true;stampExport.disabled=true;stampOutput.textContent='Evaluating locked-side positions…';
      try{
        if(selected.size>api.MAX_BYTES)throw new TypeError('recording_too_large');
        const text=await selected.text();
        if(token!==generation)return;
        stampReport=api.stampReport(text,{side:side.value||undefined});
        const r=stampReport;
        stampOutput.textContent='EXPERIMENTAL ONLY · '+r.model+' · '+r.selectedSide.toUpperCase()+' side locked\n'+r.usableFrameCount+'/'+r.frameCount+' qualified frames; '+r.segmentCount+' uninterrupted segments.\nCandidate repetitions: '+r.repetitions.length+'\nPosition stamps: '+r.stamps.length+'\n'+r.stamps.map(p=>p.position.toUpperCase()+' · '+p.timestampMs+' ms · '+p.elbowAngleDegrees.toFixed(1)+'°').join('\n')+'\n'+r.segmentSummaries.map(s=>'Segment '+s.segmentIndex+': '+s.lastState.replaceAll('_',' ')+'; '+s.alignmentRejected+' alignment/measurement rejections').join('\n')+'\nNot approved for scoring or animation.';
        stampOutput.textContent+=formatPositionDiagnostics(r);
        renderAngleTimeline(r);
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
