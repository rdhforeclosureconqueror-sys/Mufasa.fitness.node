"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {createDiagnosticHistory,RETENTION_MS}=require("../src/motion-intelligence/diagnostics");
const {capture}=require("./fixtures/mi-side-capture");
const {importReport}=require("../public/motion/movement-analysis-report");

test("stores only bounded diagnostic fields and expires entries across restart",t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"mi-history-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  let time=1700000000000;
  const options={directory:dir,build:"test-build",commit:"01234567",now:()=>time};
  const history=createDiagnosticHistory(options);
  const source=capture({sides:["right"]});
  const report=importReport(JSON.stringify(source));
  Object.assign(report,{rawRecording:source,token:"private-token",recordingId:"member-name"});
  report.reasonCodes.push("member@email.invalid");
  report.observationQuality[0].landmarks={left_wrist:{x:0,y:0}};
  const first=history.add({report,rawVideo:"private-video",processingMs:12});
  const second=history.add({report:{status:"import_rejected",reasonCodes:["invalid_json"]}});
  assert.notEqual(first.id,second.id);
  assert.equal(first.report.status,"matched");
  assert.equal(first.report.observationQuality.length,17);
  assert.equal(first.report.phaseEvents.length,5);
  assert.equal(first.report.processingMs,12);
  const stored=fs.readFileSync(path.join(dir,first.id+".json"),"utf8");
  assert.doesNotMatch(stored,/private-token|private-video|member-name|left_wrist|member@email|rawRecording/);
  assert.equal(history.feedback(first.id,"member@email.invalid"),null);
  assert.equal(history.feedback(first.id,"agrees_with_take").feedback.value,"agrees_with_take");
  assert.equal(history.get("../something"),null);
  assert.equal(history.remove(second.id),true);
  assert.equal(history.get(second.id),null);
  time+=RETENTION_MS;
  assert.deepEqual(createDiagnosticHistory(options).list(),[]);
  assert.deepEqual(fs.readdirSync(dir),[]);
});

test("owner can delete history entries to make space without silently losing old sessions",t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"mi-cap-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const history=createDiagnosticHistory({directory:dir,build:"fixture",commit:null});
  let first;
  for(let i=0;i<60;i++){
    const entry=history.add({report:{status:"import_rejected"}});
    first ||= entry.id;
  }
  assert.equal(history.add({report:{status:"import_rejected"}}).historyFull,true);
  assert.ok(history.get(first));
  assert.ok(history.remove(first));
  assert.ok(history.add({report:{status:"import_rejected"}}).id);
});

test("records interruption timing without transmitting source timestamps",()=>{
  const interrupted=capture({between(packet){
    for(const point of packet.keypoints)if(point.name.endsWith("_elbow"))point.cached=true;
  }});
  const report=importReport(JSON.stringify(interrupted));
  assert.equal(report.segmentCount,2);
  assert.equal(report.repetitions.length,0);
  assert.equal(report.observationQuality.find(frame=>frame.interrupted).timestampMs,2400);
});
