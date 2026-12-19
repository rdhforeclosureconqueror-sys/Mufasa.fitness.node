"use strict";
const fs = require("node:fs");
const path = require("node:path");
const {randomUUID} = require("node:crypto");

const RETENTION_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 60;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const choices = (value, values) => values.includes(value) ? value : null;
const bounded = (value, min, max) => Number.isFinite(value) && value >= min && value <= max ? value : null;
const formatted = (value, pattern) => typeof value === "string" && pattern.test(value) ? value : null;
const limited = (value, count, project) => Array.isArray(value) ? value.slice(0, count).map(project).filter(Boolean) : [];
const statuses = ["matched","incomplete","insufficient_evidence","invalid_input","import_rejected"];
const reasons = ["recording_too_large","invalid_json","invalid_recording","too_many_frames","invalid_timestamp",
  "invalid_image_geometry","inconsistent_image_geometry","invalid_aspect_ratio","conflicting_aspect_ratio",
  "image_geometry_unverified","invalid_recording_source","invalid_observation_contract","camera_unverified",
  "invalid_capture_window","invalid_source_timestamp","invalid_video_window","invalid_video_timestamp","tracking_evidence_missing","segmented_evidence",
  "sequence_not_completed","biomechanical_and_runtime_acceptance_required","read_failed"];
const phases = ["top","lowering","bottom","rising","top_complete"];
const measurements = {
  elbow_angle:"degrees", body_alignment:"degrees",
  shoulder_to_hip:"image_heights", shoulder_vertical:"torso_lengths"
};
const feedbackValues = ["agrees_with_take","unexpected_phase","tracking_issue","measurement_issue","browser_issue","needs_review"];

function phase(event) {
  const phaseId = choices(event?.phaseId, phases);
  const timestampMs = bounded(event?.timestampMs, 0, 15000);
  return phaseId && timestampMs !== null ? {phaseId, timestampMs} : null;
}

function sanitize(body) {
  const report = body?.report;
  const status = choices(report?.status, statuses);
  if (!status) return null;
  const p = report.provenance;
  return {
    status, inputSource:["movenet_prerecorded_video","blazepose_prerecorded_video"].includes(p?.source)?"prerecorded_video":"recorder_json",
    candidateExerciseId:choices(report.candidateExerciseId, ["push_up"]),
    sequenceId:choices(report.sequenceId, ["push_up_standard_v1"]),
    sequenceVersion:bounded(report.sequenceVersion,1,10),
    templateFingerprint:formatted(report.templateFingerprint,/^sha256:[a-f0-9]{64}$/),
    selectedSide:choices(report.selectedSide, ["left","right"]),
    reasonCodes:limited(report.reasonCodes, 16, code => choices(code, reasons)),
    recording:{
      width:bounded(report.geometry?.width,1,16384), height:bounded(report.geometry?.height,1,16384),
      durationMs:bounded(report.durationMs,0,15000), frameCount:bounded(report.frameCount,0,251),
      usableFrameCount:bounded(report.usableFrameCount,0,251), usableRatio:bounded(report.usableRatio,0,1),
      captureView:choices(p?.captureView,["side"]),
      facingMode:choices(p?.facingMode,["user","environment","unknown"]),
      previewMirrored:typeof p?.previewMirrored === "boolean" ? p.previewMirrored : null,
      flipHorizontal:typeof p?.flipHorizontal === "boolean" ? p.flipHorizontal : null,
      model:choices(p?.model,p?.source==="blazepose_prerecorded_video"?["BlazePose.Full"]:p?.source==="movenet_prerecorded_video"?["MoveNet.SinglePose.Lightning","MoveNet.SinglePose.Thunder"]:["MoveNet.SinglePose.Lightning"]),
      modelVersion:formatted(p?.modelVersion,/^\d{1,3}\.\d{1,3}\.\d{1,3}$/),
      engineVersion:formatted(p?.engineVersion,/^\d{1,3}\.\d{1,3}\.\d{1,3}$/),
      observationVersion:choices(p?.observationVersion,[2])
    },
    observationQuality:limited(report.observationQuality,251,frame=>{
      const timestampMs=bounded(frame?.timestampMs,0,15000);
      if(timestampMs===null)return null;
      return {timestampMs,usable:frame.usable===true,
        confidence:bounded(frame.confidence,0,1), interrupted:frame.interrupted===true};
    }),
    continuity:{
      maxObservedGapMs:bounded(report.maxObservedGapMs,0,15000),
      segmentCount:bounded(report.segmentCount,0,251)
    },
    phaseEvents:limited(report.phaseEvents,251,phase),
    repetitions:limited(report.repetitions,51,rep=>{
      const startMs=bounded(rep?.startMs,0,15000),endMs=bounded(rep?.endMs,0,15000);
      return startMs!==null && endMs!==null && endMs>=startMs ?
        {startMs,endMs,phaseTimesMs:limited(rep.phaseTimesMs,5,phase)} : null;
    }),
    measurements:limited(report.measurements,4,m=>{
      if(!Object.hasOwn(measurements,m?.id))return null;
      return {id:m.id,unit:measurements[m.id],min:bounded(m.min,-10000,10000),
        max:bounded(m.max,-10000,10000),validSampleCount:bounded(m.validSampleCount,0,251)};
    }),
    animation:{eligible:false,state:"unavailable"},
    processingMs:bounded(body.processingMs,0,120000)
  };
}

function createDiagnosticHistory({directory, build, commit, now = Date.now}) {
  const file = id => path.join(directory, id+".json");
  function list() {
    fs.mkdirSync(directory, {recursive:true, mode:0o700});
    const reports = [];
    const cutoff = now() - RETENTION_MS;
    for (const entry of fs.readdirSync(directory,{withFileTypes:true})) {
      const id=entry.name.slice(0,-5);
      if (!entry.isFile() || !entry.name.endsWith(".json") || !UUID.test(id)) continue;
      const item = JSON.parse(fs.readFileSync(file(id),"utf8"));
      if (item.createdAtMs <= cutoff) fs.unlinkSync(file(id));
      else reports.push(item);
    }
    return reports.sort((a,b)=>b.createdAtMs-a.createdAtMs || b.id.localeCompare(a.id));
  }
  function write(item) {
    const temp=path.join(directory,randomUUID()+".tmp");
    try{
      fs.writeFileSync(temp,JSON.stringify(item),{mode:0o600,flag:"wx"});
      fs.renameSync(temp,file(item.id));
    }finally{
      fs.rmSync(temp,{force:true});
    }
    return item;
  }
  function add(body) {
    const report=sanitize(body);
    if(!report)return null;
    const retained=list();
    if(retained.length >= MAX_SESSIONS) return {historyFull:true};
    return write({schemaVersion:1,id:randomUUID(),createdAtMs:now(),build,commit,report,feedback:null});
  }
  function get(id) {
    if(!UUID.test(id))return null;
    return list().find(item=>item.id===id) || null;
  }
  return {
    list,add,get,
    feedback(id,value) {
      const entry=get(id);
      return entry && feedbackValues.includes(value) ? write({...entry,feedback:{value,recordedAtMs:now()}}) : null;
    },
    remove(id) {
      if(!get(id))return false;
      fs.unlinkSync(file(id));
      return true;
    }
  };
}
module.exports={createDiagnosticHistory, sanitize, RETENTION_MS};
