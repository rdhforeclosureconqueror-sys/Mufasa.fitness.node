"use strict";
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const path=require("node:path");
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
 try{
 const page=await browser.newPage();
 await page.addScriptTag({path:path.resolve("public/challenge-video-branding.js")});
 await page.addScriptTag({path:path.resolve("public/challenge-video-export.js")});
 const results=await page.evaluate(async()=>{
  const canvas=document.createElement("canvas");canvas.width=320;canvas.height=240;
  const ctx=canvas.getContext("2d"),stream=canvas.captureStream(24);
  const recorder=new MediaRecorder(stream,{mimeType:"video/webm;codecs=vp8"});
  const chunks=[];recorder.ondataavailable=e=>chunks.push(e.data);
  const stopped=new Promise(resolve=>recorder.onstop=resolve);
  const start=performance.now();
  const timer=setInterval(()=>{ctx.fillStyle="#163b32";ctx.fillRect(0,0,320,240);ctx.fillStyle="white";ctx.fillText(String((performance.now()-start)/1000),20,40);},40);
  recorder.start(1000);
  await new Promise(resolve=>setTimeout(resolve,60500));
  recorder.stop();await stopped;clearInterval(timer);stream.getTracks().forEach(t=>t.stop());
  const original=new Blob(chunks,{type:recorder.mimeType});
  const nativePlay=HTMLMediaElement.prototype.play;
  let interrupted=false;
  HTMLMediaElement.prototype.play=async function(){
   await new Promise(resolve=>setTimeout(resolve,2500));
   const result=await nativePlay.call(this);
   const video=this;
   setTimeout(()=>{
    if(video.paused||video.ended)return;
    video.pause();video.dispatchEvent(new Event("waiting"));interrupted=true;
    setTimeout(()=>{nativePlay.call(video).catch(()=>{});},3000);
   },10000);
   return result;
  };
  let output;
  try{output=await window.MileleChallengeExport.exportVideo(original);}
  finally{HTMLMediaElement.prototype.play=nativePlay;}
  if(!interrupted)throw Error("Controlled interruption did not execute");
  const probe=document.createElement("video"),url=URL.createObjectURL(output);
  try{
   const duration=await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error("Duration probe timeout")),15000);
    const check=()=>{if(Number.isFinite(probe.duration)){clearTimeout(timeout);resolve(probe.duration);}else if(!probe.seeking){probe.currentTime=1e6;}};
    probe.onloadeddata=probe.ondurationchange=probe.onseeked=check;
    probe.onerror=()=>{clearTimeout(timeout);reject(Error("Decode failure"));};probe.src=url;
   });
   return {duration,bytes:output.size,type:output.type,interrupted};
  }finally{probe.removeAttribute("src");probe.load();URL.revokeObjectURL(url);}
 });
 assert.ok(results.duration>=59&&results.duration<=62,JSON.stringify(results));
 assert.ok(results.bytes>0);console.log(JSON.stringify(results));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
