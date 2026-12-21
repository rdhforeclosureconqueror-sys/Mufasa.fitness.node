(function(root,factory){
  "use strict";
  if(typeof module==="object"&&module.exports)module.exports=factory(require("../../public/motion/movement-recorder"),require("../../public/motion/pose-observation-v2"));
  else root.PocketPTMIVideoEvidence=factory(root.PocketPTMovementRecorder,root.PocketPTPoseObservationV2);
})(typeof globalThis!=="undefined"?globalThis:this,function(recorder,observation){
  "use strict";
  const MAX_BYTES=100*1024*1024, SAMPLE_MS=100, DENSE_SAMPLE_MS=34;
  const DENSE_MAX_FRAMES=Math.ceil(15000/DENSE_SAMPLE_MS);
  function validateWindow({startMs,endMs,durationMs}){
    if(![startMs,endMs,durationMs].every(Number.isSafeInteger)||startMs<0||endMs>durationMs||endMs-startMs<3000||endMs-startMs>15000)throw Error("invalid_video_window");
  }
  function validateFile(file){
    if(!file||!Number.isSafeInteger(file.size)||file.size<=0||file.size>MAX_BYTES||
      (!["video/mp4","video/quicktime","video/webm"].includes(file.type)&&
      !(!file.type&&/\.(mp4|mov|webm)$/i.test(file.name||""))))throw Error("invalid_video_file");
    return true;
  }
  function create({startMs,endMs,durationMs,captureView,recordingId,engineVersion,modelVersion="2.1.3",moveNetVariant="lightning",sampleMs=SAMPLE_MS}){
    validateWindow({startMs,endMs,durationMs});
    if(!["lightning","thunder","blazepose"].includes(moveNetVariant))throw Error("invalid_video_model");
    if(!["side","front"].includes(captureView)||!/^mvr-[a-z0-9-]{1,100}$/.test(recordingId)||!/^\d+\.\d+\.\d+$/.test(engineVersion))throw Error("invalid_video_contract");
    if(![SAMPLE_MS,DENSE_SAMPLE_MS].includes(sampleMs))throw Error("invalid_sampling_interval");
    const frameLimit=sampleMs===DENSE_SAMPLE_MS?DENSE_MAX_FRAMES:251;
    const blaze=moveNetVariant==="blazepose";
    const frames=[];let contract=null;
    function add({pose,width,height,mediaTimestampMs}){
      if(!Number.isSafeInteger(mediaTimestampMs)||mediaTimestampMs<startMs||mediaTimestampMs>=endMs||
        !Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0)throw Error("invalid_video_timestamp");
      if(frames.length&&mediaTimestampMs<=frames.at(-1).sourceTimestamp)throw Error("nonmonotonic_video_timestamp");
      if(frames.length>=frameLimit)throw Error("too_many_frames");
      const observed=(blaze?observation.fromBlazePoseTfjs:observation.fromMoveNet)({pose,keypoints:pose?.keypoints||[],video:{width,height},at:mediaTimestampMs},{engineVersion,modelVersion,moveNetVariant});
      const normalized=recorder.normalizePacket(observed,{facingMode:"unknown",isMirrored:false});
      const next={engine:observed.engine,model:observed.model,schema:observed.schema,ruleset:observed.ruleset,coordinates:observed.coordinates,width,height,
        camera:{facingMode:"unknown",previewMirrored:false,flipHorizontal:true},media:{timebase:"decoded_media_ms",startMs,endMs,durationMs,requestedSampleIntervalMs:sampleMs}};
      if(contract&&JSON.stringify(next)!==JSON.stringify(contract))throw Error("capture_contract_changed");
      contract=next;
      const frame=recorder.compactFrame(normalized,mediaTimestampMs-startMs,captureView);
      frames.push({...frame,interruptedBefore:false,intervalMinimum:{}});
      return frame;
    }
    function finish(){
      if(!frames.length)throw Error("no_decoded_frames");
      return {schemaVersion:1,recordingId,source:blaze?"PocketPT BlazePose / prerecorded-video":"PocketPT MoveNet / prerecorded-video",rawVideoStored:false,
        threeDimensionalBoneRotations:false,handDetail:"wrist-only; no finger skeleton",contract,
        stopReason:"duration_complete",meta:{schemaVersion:1,source:blaze?"blazepose_prerecorded_video":"movenet_prerecorded_video",label:"Untitled video movement",
          primitiveId:null,captureView,requestedDurationMs:endMs-startMs},summary:recorder.summarize(frames),frames:frames.slice()};
    }
    return Object.freeze({add,finish});
  }
  return Object.freeze({create,validateWindow,validateFile,MAX_BYTES,SAMPLE_MS,DENSE_SAMPLE_MS});
});
