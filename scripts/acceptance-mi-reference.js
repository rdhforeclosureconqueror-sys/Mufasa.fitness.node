"use strict";
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
async function main(){
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage();
  const html=fs.readFileSync(path.join(__dirname,"../motion-lab/movement-intelligence/index.html"),"utf8");
  const section=html.match(/<section id="miCapture"[\s\S]*?<\/section>/)[0];
  await page.route("https://mi-reference.invalid/",route=>route.fulfill({contentType:"text/html",body:section+'<section id="miLibrary"></section>'}));
  await page.goto("https://mi-reference.invalid/");
  await page.evaluate(()=>{
   window.RuntimeState={initHeadRuntime(){}};
   window.mode="stalled";window.score=.5;
   window.PocketPTMILibrary={save:async take=>{window.savedTake=take;},download:(json)=>{window.referenceExport=JSON.parse(json);}};
   navigator.mediaDevices.getUserMedia=async()=>{
    const canvas=document.createElement("canvas");canvas.width=640;canvas.height=480;
    const ctx=canvas.getContext("2d");ctx.fillRect(0,0,640,480);
    const stream=canvas.captureStream(20);
    window.tracks=stream.getTracks();
    const timer=setInterval(()=>{if(window.tracks.every(t=>t.readyState==="ended"))clearInterval(timer);else ctx.fillRect(0,0,640,480);},50);
    return stream;
   };
   window.PoseRuntime={initMoveNetDetector:async()=>({dispose(){}}),startPoseLoop({onPoseFrame,isRunning}){
    const timer=setInterval(()=>{
     if(!isRunning()||window.mode==="stalled")return;
     const points=[["shoulder",420,130],["elbow",400,200],["wrist",410,270],["hip",250,130],["knee",150,130],["ankle",60,130]].map(([name,x,y])=>({name:"left_"+name,x,y,score:window.score}));
     const at=Date.now();
     onPoseFrame({posePacket:{at,video:{width:640,height:480},keypoints:points,pose:{score:window.score,keypoints:points}},inferenceMs:10});
    },70);return {stop(){clearInterval(timer);}};
   }};
  });
  for(const asset of ["public/motion/pose-observation-v2.js","public/motion/normalized-pose.js","public/motion/movement-recorder.js","motion-lab/movement-intelligence/capture.js"])
   await page.addScriptTag({path:path.join(__dirname,"..",asset)});
  await page.locator("#miReferenceCalibration summary").click();
  await page.locator("#miEnableCamera").click();
  await page.waitForFunction(()=>!document.querySelector("#miRefTop").disabled);
  await page.locator("#miRefSide").selectOption("left");
  let start=Date.now();
  await page.locator("#miRefTop").click();
  await page.waitForFunction(()=>document.querySelector("#miRefStatus").textContent.includes("Snapshot attempt finished"),null,{timeout:6000});
  assert.ok(Date.now()-start>=2800&&Date.now()-start<5500);
  assert.match(await page.locator("#miRefStatus").textContent(),/no fresh observation/);
  await page.locator("#miRefExport").click();
  let ref=await page.evaluate(()=>window.referenceExport);
  assert.equal(ref.top.qualified,false);
  assert.equal(ref.top.frame,null);
  assert.equal(ref.top.side,"left");
  assert.ok(await page.locator("#miRefBottom").isEnabled());
  await page.evaluate(()=>{window.mode="frames";window.score=.5;});
  await page.locator("#miRefBottom").click();
  await page.waitForFunction(()=>document.querySelector("#miRefStatus").textContent.includes("Snapshot attempt finished"),null,{timeout:6000});
  await page.locator("#miRefExport").click();
  ref=await page.evaluate(()=>window.referenceExport);
  assert.equal(ref.bottom.qualified,false);
  assert.equal(ref.bottom.status,"review_low_confidence");
  assert.ok(Number.isFinite(ref.bottom.elbowAngleDegrees));
  assert.ok(await page.locator("#miRefRecord").isEnabled());
  await page.evaluate(()=>{window.score=.95;});
  await page.locator("#miRefTop").click();
  await page.waitForFunction(()=>document.querySelector("#miRefStatus").textContent.includes("Snapshot attempt finished"),null,{timeout:6000});
  assert.ok(await page.locator("#miRefRecord").isDisabled());
  await page.locator("#miRefBottom").click();
  await page.waitForFunction(()=>document.querySelector("#miRefStatus").textContent.includes("Snapshot attempt finished"),null,{timeout:6000});
  await page.locator("#miRefExport").click();
  ref=await page.evaluate(()=>window.referenceExport);
  assert.equal(ref.top.qualified,true);
  assert.equal(ref.bottom.qualified,true);
  assert.equal(ref.top.side,ref.bottom.side);
  assert.ok(ref.top.deadlineMs-ref.top.sourceAtEstimateMs<=500);
  assert.equal(ref.rawVideoStored,false);
  await page.evaluate(()=>{window.mode="stalled";});
  await page.locator("#miRefRecord").click();
  await page.waitForFunction(()=>document.querySelector("#miCaptureStatus").textContent.startsWith("Recording…"),null,{timeout:6000});
  await page.evaluate(()=>{window.mode="frames";window.score=.5;});
  await page.waitForTimeout(600);
  await page.locator("#miStopRecording").click();
  await page.waitForFunction(()=>!document.querySelector("#miSaveCapture").disabled);
  await page.locator("#miSaveCapture").click();
  await page.waitForFunction(()=>!!window.savedTake);
  const take=await page.evaluate(()=>window.savedTake);
  assert.deepEqual(take.referenceCalibration,ref);
  assert.ok(take.frames.length>0);
  assert.equal(take.referenceCalibration.officialScoring,false);
  assert.ok(await page.evaluate(()=>window.tracks.every(t=>t.readyState==="ended")));
  console.log("PASS three-second reference snapshots under stalled and low-confidence tracking, same-side retakes, guided recording, local reference metadata and camera shutdown");
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
