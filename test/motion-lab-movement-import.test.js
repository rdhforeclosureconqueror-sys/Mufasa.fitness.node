'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const api=require('../public/motion/movement-analysis-report');
const source=fs.readFileSync(path.join(__dirname,'../public/motion/motion-lab-movement-import.js'),'utf8');
const valid=JSON.stringify({schemaVersion:1,recordingId:'fixture',frames:[{t:0,quality:{usable:false},joints:{}}]});
function harness(authority=api){
  const elements={};
  for(const id of ['miImportFile','miImportSide','miAnalyze','miReset','miDownload','miReport','miStatus','miCalibrate','miCalibrationResult','miCalibrationExport','miStamp','miStampResult','miStampExport']){
    const handlers={};
    elements[id]={disabled:false,value:'',textContent:'',addEventListener(event,fn){handlers[event]=fn;},fire(event){return handlers[event]();}};
  }
  const file=elements.miImportFile;
  let files=[],value='';
  Object.defineProperties(file,{files:{get:()=>files},value:{get:()=>value,set(v){value=v;if(v==='')files=[];}}});
  const downloads=[],revoked=[],timers=[];
  let blob;
  const document={getElementById:id=>elements[id],body:{appendChild(){}},createElement(tag){assert.equal(tag,'a');return {click(){downloads.push({href:this.href,name:this.download});},remove(){}};}};
  const window={PocketPTMovementAnalysisReport:authority,URL:{createObjectURL(b){blob=b;return 'blob:test';},revokeObjectURL(u){revoked.push(u);}},setTimeout(fn){timers.push(fn);}};
  vm.runInNewContext(source,{window,document,Blob});
  function select(text,options={}){files=[{size:Buffer.byteLength(text),text:async()=>text,...options}];value='selected';file.fire('change');}
  return {e:elements,select,downloads,revoked,timers,getBlob:()=>blob};
}
test('local import, export, malformed file recovery and reset',async()=>{
  const h=harness(),e=h.e;
  assert.equal(e.miAnalyze.disabled,true);
  h.select(valid);
  await e.miAnalyze.fire('click');
  const report=JSON.parse(e.miReport.value);
  assert.deepEqual(report,api.importReport(valid));
  assert.equal(e.miDownload.disabled,false);
  e.miDownload.fire('click');
  assert.deepEqual(h.downloads,[{href:'blob:test',name:'movement-analysis-report.json'}]);
  assert.deepEqual(JSON.parse(await h.getBlob().text()),report);
  h.timers[0]();assert.deepEqual(h.revoked,['blob:test']);
  h.select('{');
  assert.equal(e.miReport.value,'');
  assert.equal(e.miDownload.disabled,true);
  await e.miAnalyze.fire('click');
  assert.match(e.miStatus.textContent,/invalid_json/);
  assert.equal(e.miAnalyze.disabled,false);
  assert.equal(e.miDownload.disabled,true);
  h.select(valid);await e.miAnalyze.fire('click');
  assert.equal(e.miDownload.disabled,false);
  e.miReset.fire('click');
  assert.equal(e.miReport.value,'');assert.equal(e.miAnalyze.disabled,true);assert.equal(e.miDownload.disabled,true);
  e.miDownload.fire('click');assert.equal(h.downloads.length,1);
});
test('reset and file replacement invalidate pending reads',async()=>{
  for(const action of ['reset','replace','side']){
    const h=harness(),e=h.e;let resolve;
    h.select(valid,{text:()=>new Promise(r=>{resolve=r;})});
    const pending=e.miAnalyze.fire('click');
    if(action==='reset')e.miReset.fire('click');
    else if(action==='replace')h.select('{');
    else {e.miImportSide.value='right';e.miImportSide.fire('change');}
    resolve(valid);await pending;
    assert.equal(e.miReport.value,'');assert.equal(e.miDownload.disabled,true);
    assert.equal(e.miAnalyze.disabled,action==='reset');
  }
});
test('oversized file rejected before reading; unavailable dependency stays disabled',async()=>{
  const h=harness();let reads=0;
  h.select(valid,{size:api.MAX_ATTEMPT_BYTES+1,text:async()=>{reads++;return valid;}});
  await h.e.miAnalyze.fire('click');
  assert.equal(reads,0);assert.match(h.e.miStatus.textContent,/recording_too_large/);
  assert.equal(h.e.miDownload.disabled,true);
  const missing=harness(null);
  missing.select(valid);
  assert.equal(missing.e.miAnalyze.disabled,true);
  assert.equal(missing.e.miDownload.disabled,true);
});

test('insufficient evidence explains both sides without relaxing confidence',async()=>{
 const r=require('./fixtures/mi-side-capture').recording();
 for(const f of r.frames)Object.assign(f.joints.left_elbow,{confidence:.55,detectorConfidence:.55,trackingConfidence:.55});
 const h=harness();h.select(JSON.stringify(r));await h.e.miAnalyze.fire('click');
 assert.match(h.e.miStatus.textContent,/Capture-quality frames: 17\/17/);
 assert.match(h.e.miStatus.textContent,/Required joint confidence: 75%/);
 assert.match(h.e.miStatus.textContent,/elbow 17\/17 rejected \(low confidence: 17\)/);
 assert.match(h.e.miStatus.textContent,/Right: 0 accepted/);
 assert.equal(JSON.parse(h.e.miReport.value).usableFrameCount,0);
});

test('experimental calibration uses separate local output and clears on reset',async()=>{
 const h=harness(),r=require('./fixtures/mi-side-capture').recording();
 h.select(JSON.stringify(r));await h.e.miCalibrate.fire('click');
 assert.match(h.e.miCalibrationResult.textContent,/EXPERIMENTAL ONLY/);
 assert.match(h.e.miCalibrationResult.textContent,/35% minimum confidence/);
 assert.match(h.e.miCalibrationResult.textContent,/75% minimum confidence/);
 assert.equal(h.e.miDownload.disabled,true);
 assert.equal(h.e.miCalibrationExport.disabled,false);
 h.e.miCalibrationExport.fire('click');
 assert.equal(h.downloads[0].name,'movement-confidence-calibration.json');
 assert.equal(JSON.parse(await h.getBlob().text()).officialScoring,false);
 h.e.miReset.fire('click');
 assert.equal(h.e.miCalibrationResult.textContent,'');
 assert.equal(h.e.miCalibrationExport.disabled,true);
});

test('experimental position stamps export separately, honor a fixed side and clear on reset',async()=>{
 const h=harness();h.select(JSON.stringify(require('./fixtures/mi-side-capture').recording()));
 h.e.miImportSide.value='left';h.e.miImportSide.fire('change');
 await h.e.miStamp.fire('click');
 assert.match(h.e.miStampResult.textContent,/LEFT side locked/);
 assert.match(h.e.miStampResult.textContent,/Candidate repetitions: 0/);
 assert.equal(h.e.miStampExport.disabled,false);
 assert.equal(h.e.miDownload.disabled,true);
 h.e.miStampExport.fire('click');
 assert.equal(h.downloads[0].name,'movement-position-stamps.json');
 const result=JSON.parse(await h.getBlob().text());
 assert.equal(result.sideSelection,'manual_lock');assert.equal(result.officialScoring,false);
 h.e.miReset.fire('click');assert.equal(h.e.miStampResult.textContent,'');assert.equal(h.e.miStampExport.disabled,true);
});

test('position diagnosis exposes timestamped windows and concrete blockers',async()=>{
 const h=harness();h.select(JSON.stringify(require('./fixtures/mi-side-capture').recording()));
 await h.e.miStamp.fire('click');
 assert.match(h.e.miStampResult.textContent,/POSITION WINDOW DIAGNOSTICS/);
 assert.match(h.e.miStampResult.textContent,/Maximum elbow:/);
 assert.match(h.e.miStampResult.textContent,/FRAME TIMELINE/);
 assert.match(h.e.miStampResult.textContent,/persistent runs/);
 h.e.miStampExport.fire('click');
 assert.ok(JSON.parse(await h.getBlob().text()).positionDiagnostics);
});
