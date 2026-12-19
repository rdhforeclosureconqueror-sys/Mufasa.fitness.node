"use strict";
const { chromium }=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {spawnSync}=require("node:child_process");
const {importReport,calibrateReport}=require("../public/motion/movement-analysis-report");
async function main(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"mi-blaze-"));
 let browser;
 try{
  const file=path.join(dir,"fixture.webm");
  const ff=spawnSync("ffmpeg",["-hide_banner","-loglevel","error","-f","lavfi","-i","testsrc2=size=320x240:rate=15","-t","4","-c:v","libvpx","-y",file],{encoding:"utf8"});
  assert.equal(ff.status,0,ff.stderr);
  const html=fs.readFileSync(path.join(__dirname,"../motion-lab/movement-intelligence/index.html"),"utf8");
  const section=html.match(/<section id="miVideo"[\s\S]*?<\/section>/)[0];
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage();
  await page.route("https://mi-fixture.invalid/",route=>route.fulfill({contentType:"text/html",body:section+'<section id="miLibrary"></section>'}));
  await page.goto("https://mi-fixture.invalid/");
  await page.evaluate(()=>{
   window.tf={version:{tfjs:"4.14.0"}};
   window.PocketPTMICapture={acquireExternal:()=>true,releaseExternal:()=>{window.released=true;}};
   window.PocketPTMILibrary={save:async take=>{window.savedTake=take;},transfer:json=>{window.transferredTake=JSON.parse(json);}};
   window.PoseRuntime={initMoveNetDetector:async options=>{
    window.selectedVariant=options.miVideoModel;
    const points=[["right_shoulder",.7,.3],["right_elbow",.7,.5],["right_wrist",.7,.7],["right_hip",.4,.3],["right_knee",.2,.3],["right_ankle",.1,.3]];
    return {estimatePoses:async canvas=>[{score:.99,keypoints:points.map(([name,x,y])=>({name,x:x*canvas.width,y:y*canvas.height,score:.99})),keypoints3D:[{x:1,y:2,z:3}]}],dispose(){window.disposed=true;}};
   }};
  });
  for(const asset of ["public/motion/pose-observation-v2.js","public/motion/normalized-pose.js","public/motion/movement-recorder.js","motion-lab/movement-intelligence/video-evidence.js","motion-lab/movement-intelligence/video-ingestion.js"])
   await page.addScriptTag({path:path.join(__dirname,"..",asset)});
  await page.locator("#miVideoFile").setInputFiles(file);
  await page.waitForFunction(()=>!document.querySelector("#miVideoProcess").disabled);
  await page.locator("#miVideoLength").fill("3");
  await page.locator("#miVideoModel").selectOption("blazepose");
  await page.locator("#miVideoProcess").click();
  await page.waitForFunction(()=>document.querySelector("#miVideoStatus").textContent.startsWith("Video processed:"),null,{timeout:90000});
  await page.locator("#miVideoUse").click();
  const take=await page.evaluate(()=>window.transferredTake);
  assert.equal(await page.evaluate(()=>window.selectedVariant),"blazepose");
  assert.equal(await page.evaluate(()=>window.released&&window.disposed),true);
  assert.equal(take.contract.model.id,"BlazePose.Full");
  assert.equal(take.meta.source,"blazepose_prerecorded_video");
  assert.equal(take.contract.coordinates.depth,"unsupported");
  assert.ok(take.frames.length>=10);
  assert.ok(take.frames.every((f,i)=>f.sourceTimestamp===f.t&&(!i||f.sourceTimestamp>take.frames[i-1].sourceTimestamp)));
  assert.ok(take.frames.every(f=>f.joints.right_wrist.authoritative));
  assert.notEqual(importReport(JSON.stringify(take)).status,"invalid_input");
  assert.equal(calibrateReport(JSON.stringify(take)).model,"BlazePose.Full");
  await page.locator("#miVideoSave").click();
  await page.waitForFunction(()=>!!window.savedTake);
  assert.deepEqual(await page.evaluate(()=>window.savedTake),take);
  console.log("PASS isolated Chromium BlazePose video selection, native decoding, model provenance, calibration, save and transfer (synthetic detector)");
 }finally{await browser?.close();fs.rmSync(dir,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
