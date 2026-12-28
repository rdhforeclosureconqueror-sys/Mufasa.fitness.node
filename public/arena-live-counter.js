(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.PocketPTArenaLiveCounter=api;
})(typeof window==='undefined'?globalThis:window,function(){
  'use strict';
  function create({root,container,video}){
    const doc=root.document;
    const section=doc.createElement('section');
    section.setAttribute('aria-label','Owner experimental repetition counter');
    const title=doc.createElement('h3');title.textContent='Owner test · unofficial counter';
    const label=doc.createElement('label'),enabled=doc.createElement('input');
    enabled.type='checkbox';label.append(enabled,' Enable experimental count');
    const sideLabel=doc.createElement('label'),side=doc.createElement('select');
    sideLabel.append(' Visible side ',side);
    for(const value of ['left','right']){
      const option=doc.createElement('option');option.value=value;option.textContent=value==='left'?'Left':'Right';side.append(option);
    }
    side.value='left';
    const count=doc.createElement('p'),status=doc.createElement('p'),notice=doc.createElement('p');
    count.textContent='Estimated repetitions: unavailable';
    status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    notice.textContent='Experimental feedback only. Start on the ground, rise, then return to the ground. Official results require administrator video review. Counts are not submitted or saved.';
    section.append(title,label,sideLabel,count,status,notice);container.append(section);
    let library=null,load=null,attempt=null,host=null,busy=false,disposed=false,serial=0,failed=false,lastQualifiedAt=null;
    const unavailable=message=>{attempt=null;failed=true;count.textContent='Estimated repetitions: unavailable';status.textContent=message;};
    function controls(){enabled.disabled=side.disabled=busy||disposed;}
    function show(snapshot,now){
      if(!snapshot)return;
      count.textContent=snapshot.available?'Estimated repetitions: '+snapshot.candidateCount:'Estimated repetitions: unavailable';
      if(snapshot.state==='cancelled')status.textContent='Cancelled — no completed result.';
      else if(snapshot.state==='finished')status.textContent=snapshot.available?'60-second owner test complete · '+snapshot.side+' side · unofficial.':'Complete · insufficient tracking evidence.';
      else if(snapshot.state==='running')status.textContent=lastQualifiedAt!==null&&now-lastQualifiedAt<=500?
        'Tracking '+snapshot.side+' side · unofficial.':'Tracking unavailable — count paused.';
    }
    function loadLibrary(){
      if(root.PocketPTMILiveCounter)return Promise.resolve(root.PocketPTMILiveCounter);
      if(load)return load;
      load=new Promise((resolve,reject)=>{
        const script=doc.createElement('script');
        const finish=error=>{
          root.clearTimeout(timer);script.onload=script.onerror=null;script.remove();
          if(error)reject(error);else resolve(root.PocketPTMILiveCounter);
        };
        const timer=root.setTimeout(()=>finish(Error('counter_load_timeout')),10000);
        script.src='/api/game/mi-counter.js';script.async=true;
        script.onload=()=>finish(root.PocketPTMILiveCounter?null:Error('counter_library_missing'));
        script.onerror=()=>finish(Error('counter_access_unavailable'));
        doc.head.append(script);
      }).finally(()=>{load=null;});
      return load;
    }
    enabled.addEventListener('change',async()=>{
      const current=++serial;
      if(!enabled.checked){attempt=null;host=null;failed=false;count.textContent='Estimated repetitions: unavailable';status.textContent='Experimental count disabled.';return;}
      status.textContent='Loading private counter…';
      try{
        const result=await loadLibrary();
        if(disposed||current!==serial||!enabled.checked)return;
        if(typeof result?.fromMoveNet!=='function'||typeof result?.createLiveAttempt!=='function')throw Error('counter_library_invalid');
        library=result;
        if(!busy)status.textContent='Ready. Choose the visible side before starting the recording.';
      }catch(_){if(!disposed&&current===serial)unavailable('Counter unavailable. Recording is still available; re-enable to retry.');}
    });
    status.textContent='Optional owner test. Recording works with the counter disabled.';
    return Object.freeze({
      onState(state){if(disposed)return;busy=state!=='idle';controls();},
      onClock(event){
        if(disposed)return;
        try{
          if(event.phase==='start'){
            host=event;lastQualifiedAt=null;failed=false;attempt=null;
            if(enabled.checked&&library){attempt=library.createLiveAttempt({side:side.value});show(attempt.onClock(event),event.now);}
            else if(enabled.checked)unavailable('Counter was not ready at Go. Recording continues without a count.');
          }else if(attempt){show(attempt.onClock(event),event.now);}
        }catch(_){unavailable('Counter stopped. Recording continues without a count.');}
      },
      observePose(packet,timing){
        if(disposed||failed||!attempt||attempt.snapshot().state!=='running')return;
        try{
          if(!Number.isFinite(timing?.observedAt)||!Number.isFinite(timing?.receivedAt)){
            unavailable('Observation timing unavailable. Recording continues without a count.');return;
          }
          // Only raw model observations and their inference-start time enter the counter.
          // The overlay's smoothed/cached display joints never enter this path.
          const before=attempt.snapshot().usableSamples;
          const geometryMatches=packet?.video?.width===video.videoWidth&&packet?.video?.height===video.videoHeight;
          const observation=geometryMatches?library.fromMoveNet(packet,{engineVersion:root.tf?.version?.tfjs||'unknown'}):null;
          const snapshot=attempt.observe(observation,{generation:host.generation,...timing});
          lastQualifiedAt=snapshot.usableSamples>before?timing.receivedAt:null;
          show(snapshot,timing.receivedAt);
        }catch(_){unavailable('Counter stopped. Recording continues without a count.');}
      },
      reset(){
        if(disposed)return;
        attempt=null;host=null;failed=false;lastQualifiedAt=null;count.textContent='Estimated repetitions: unavailable';
        status.textContent=!enabled.checked?'Experimental count disabled.':library?'Ready for a new owner test.':
          load?'Loading private counter…':'Counter unavailable. Recording is still available; re-enable to retry.';
      },
      dispose(){disposed=true;serial++;attempt=null;host=null;controls();section.remove();}
    });
  }
  return Object.freeze({create});
});
