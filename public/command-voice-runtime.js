(function initCommandVoiceRuntime(global) {
  "use strict";
  const FAILURE=Object.freeze({REQUEST:"VOICE_SYNTHESIS_REQUEST_FAILURE",AUTH:"VOICE_AUTHENTICATION_FAILURE",PROVIDER:"VOICE_PROVIDER_FAILURE",PLAYBACK:"VOICE_PLAYBACK_FAILURE",CANCELLED:"VOICE_CANCELLED"});
  function spokenText(value){return String(value||"").replace(/\s*\(command-evidence:[^)]+\)/g,"").replace(/^\s*(BRAIN|EVIDENCE|TOOLS?|LATENCY|TELEMETRY|INTERNAL CLASSIFICATION)\b.*$/gim,"").replace(/\[(OBSERVED_FACT|SUPPORTED_INFERENCE|HYPOTHESIS|UNKNOWN|RECOMMENDATION|ACTION_REQUIRING_AUTHORITY)\]\s*/g,"").replace(/\n{3,}/g,"\n\n").trim()}
  function chunks(text,limit=950){const out=[];let rest=spokenText(text);while(rest.length>limit){let at=Math.max(rest.lastIndexOf(". ",limit),rest.lastIndexOf("\n",limit));if(at<limit/2)at=limit;out.push(rest.slice(0,at+1).trim());rest=rest.slice(at+1).trim()}if(rest)out.push(rest);return out}
  function create(options={}){
    const audio=options.audio||global.document?.createElement?.("audio"),request=options.request||global.MaatApiClient?.request,status=options.onStatus||(()=>{});
    let generation=0,urls=[],activeResolve=null,activeRequest=null,audioStart=null,deviceUtterance=null,kind=null,phase="IDLE",attempt=0,startTimer=null;
    const emit=(state,firstFailure=null)=>{phase=state;status({state,firstFailure})};
    const release=()=>{urls.forEach(url=>global.URL?.revokeObjectURL?.(url));urls=[]};
    const clearStartTimer=()=>{if(startTimer!==null)global.clearTimeout?.(startTimer);startTimer=null};
    const cancelled=()=>({ok:false,cancelled:true,code:FAILURE.CANCELLED});
    function stop(reason="owner_stop"){
      generation++;attempt++;clearStartTimer();
      activeRequest?.abort();activeRequest=null;
      const wasDevice=kind==="device";kind=null;audioStart=null;
      if(audio){audio.onended=null;audio.onerror=null;try{audio.pause?.();audio.currentTime=0;audio.removeAttribute?.("src")}catch(_){}}
      if(wasDevice){try{global.speechSynthesis?.cancel()}catch(_){}}
      deviceUtterance=null;
      if(activeResolve){const finish=activeResolve;activeResolve=null;finish("cancelled")}
      release();emit("STOPPED",{code:FAILURE.CANCELLED,reason});return {ok:true,cancelled:true};
    }
    function fail(mine,code,detail={}){
      if(mine!==generation)return cancelled();
      kind=null;audioStart=null;clearStartTimer();release();emit("ERROR",{code,...detail});return {ok:false,code};
    }
    function pause(){
      if(kind==="device"&&phase==="SPEAKING · DEVICE VOICE"){
        try{global.speechSynthesis.pause();emit("PAUSED");return true}catch(_){return false}
      }
      if(kind!=="ai"||!audio||audio.paused)return false;
      attempt++;clearStartTimer();audio.pause();emit("PAUSED");return true;
    }
    function resume(){
      if(kind==="device"&&phase==="PAUSED"){
        try{global.speechSynthesis.resume();emit("SPEAKING · DEVICE VOICE");return true}catch(_){return false}
      }
      if(kind!=="ai"||!audioStart||!["PAUSED","READY · TAP RESUME"].includes(phase))return false;
      // Invoke play directly from the owner's new gesture, using the already synthesized audio.
      audioStart(false);return true;
    }
    function playAudio(mine){
      return new Promise(resolve=>{
        let settled=false;
        const finish=outcome=>{
          if(settled)return;settled=true;
          if(activeResolve===finish){activeResolve=null;audioStart=null;clearStartTimer();audio.onended=null;audio.onerror=null}
          resolve(outcome);
        };
        activeResolve=finish;
        audio.onended=()=>finish("ended");audio.onerror=()=>finish("error");
        audioStart=(allowGestureRetry)=>{
          const serial=++attempt;clearStartTimer();emit("STARTING AUDIO");
          const current=()=>mine===generation&&!settled&&serial===attempt;
          const blocked=()=>{
            if(!current())return;
            attempt++;clearStartTimer();try{audio.pause()}catch(_){}
            if(allowGestureRetry)emit("READY · TAP RESUME",{code:FAILURE.PLAYBACK,reason:"user_gesture_required"});
            else finish("error");
          };
          if(typeof global.setTimeout==="function")startTimer=global.setTimeout(blocked,12000);
          try{
            Promise.resolve(audio.play()).then(()=>{if(current()){clearStartTimer();emit("SPEAKING")}}).catch(error=>{
              if(!current())return;clearStartTimer();
              if(error?.name==="NotAllowedError")blocked();else finish("error");
            });
          }catch(error){if(error?.name==="NotAllowedError")blocked();else finish("error")}
        };
        audioStart(true);
      });
    }
    async function play(text,preferences={}){
      stop("replaced_by_new_playback");const mine=generation,parts=chunks(text);
      if(!parts.length||!audio||typeof request!=="function")return fail(mine,FAILURE.REQUEST);
      kind="ai";
      for(const part of parts){
        if(mine!==generation)return cancelled();
        emit("SYNTHESIZING");let result,blob,controller,timer;
        try{
          if(typeof global.AbortController==="function"){
            controller=new global.AbortController();activeRequest=controller;
            if(typeof global.setTimeout==="function")timer=global.setTimeout(()=>controller.abort(),30000);
          }
          result=await request("/api/speak",{method:"POST",body:{text:part,...preferences},parseResponse:false,timeoutMs:30000,...(controller?{signal:controller.signal}:{})});
          if(mine!==generation)return cancelled();
          if(!result?.ok){
            const http=result?.response?.status,code=http===401||http===403?FAILURE.AUTH:http>=500?FAILURE.PROVIDER:FAILURE.REQUEST;
            return fail(mine,code,{status:http||null});
          }
          blob=await result.response.blob();
          if(mine!==generation)return cancelled();
          if(!blob||blob.size===0||(blob.type&&!/^(audio\/|application\/octet-stream)/i.test(blob.type)))return fail(mine,FAILURE.PROVIDER,{reason:"invalid_audio_response"});
        }catch(error){return mine!==generation?cancelled():fail(mine,FAILURE.REQUEST,{reason:error?.name==="AbortError"?"request_timeout":"request_or_audio_read_failed"})}
        finally{if(timer!==undefined)global.clearTimeout?.(timer);if(activeRequest===controller)activeRequest=null}
        try{
          const url=global.URL.createObjectURL(blob);urls.push(url);audio.src=url;
          const outcome=await playAudio(mine);
          if(mine!==generation||outcome==="cancelled")return cancelled();
          if(outcome!=="ended")return fail(mine,FAILURE.PLAYBACK);
          release();audio.removeAttribute?.("src");
        }catch(_error){return fail(mine,FAILURE.PLAYBACK)}
      }
      if(mine!==generation)return cancelled();
      kind=null;release();emit("COMPLETE");return {ok:true};
    }
    async function playDevice(text){
      stop("replaced_by_device_playback");const mine=generation,parts=chunks(text);
      if(!parts.length||!global.speechSynthesis||typeof global.SpeechSynthesisUtterance!=="function")return fail(mine,FAILURE.PLAYBACK,{reason:"device_voice_unavailable"});
      kind="device";
      for(const part of parts){
        if(mine!==generation)return cancelled();
        emit("STARTING DEVICE VOICE");
        const outcome=await new Promise(resolve=>{
          let settled=false;
          const finish=value=>{
            if(settled)return;settled=true;
            if(activeResolve===finish){activeResolve=null;deviceUtterance=null;clearStartTimer()}
            resolve(value);
          };
          activeResolve=finish;
          try{
            const utterance=new global.SpeechSynthesisUtterance(part);deviceUtterance=utterance;utterance.rate=.96;
            utterance.onstart=()=>{if(mine===generation&&!settled){clearStartTimer();emit("SPEAKING · DEVICE VOICE")}};
            utterance.onend=()=>finish("ended");utterance.onerror=()=>finish("error");
            if(typeof global.setTimeout==="function")startTimer=global.setTimeout(()=>{finish("error");try{global.speechSynthesis.cancel()}catch(_){}},12000);
            // First utterance is invoked synchronously inside the explicit Device voice click.
            global.speechSynthesis.speak(utterance);
          }catch(_){finish("error")}
        });
        if(mine!==generation||outcome==="cancelled")return cancelled();
        if(outcome!=="ended")return fail(mine,FAILURE.PLAYBACK,{reason:"device_voice_failed"});
      }
      kind=null;emit("COMPLETE");return {ok:true};
    }
    return Object.freeze({play,playDevice,pause,resume,stop,getState:()=>({phase,paused:phase==="PAUSED",active:Boolean(kind)}),FAILURE});
  }
  global.CommandVoiceRuntime=Object.freeze({create,spokenText,chunks,FAILURE});
})(typeof window!=="undefined"?window:globalThis);
