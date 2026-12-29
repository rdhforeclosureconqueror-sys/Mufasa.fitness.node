"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
test("studio handles selection, caption and local export",()=>{
  const elements={},events={},revoked=[],downloads=[];
  for(const id of ["videoFile","preview","caption","status","export","count"]){
    elements[id]={value:"",disabled:id==="export",removeAttribute(){},load(){},addEventListener(name,fn){events[id+":"+name]=fn;}};
  }
  let blob;
  class FakeBlob{constructor(parts){blob=parts.join("");}}
  const ctx={document:{getElementById:id=>elements[id],createElement:()=>({click(){downloads.push(this.download);}})},
    window:{addEventListener(name,fn){events[name]=fn;}},URL:{createObjectURL:()=>"blob:test",revokeObjectURL:u=>revoked.push(u)},Blob:FakeBlob,setTimeout:fn=>fn()};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../public/tiktok-studio.js"),"utf8"),ctx);
  elements.videoFile.files=[{name:"clip.webm",type:"video/webm",size:12}];events["videoFile:change"]();
  assert.equal(elements.export.disabled,false);
  elements.caption.value="Training";events["caption:input"]();assert.equal(elements.count.textContent,"8 characters");
  events["export:click"]();assert.deepEqual(JSON.parse(blob),{videoName:"clip.webm",caption:"Training"});
  assert.deepEqual(downloads,["tiktok-post-details.json"]);events.pagehide();assert.ok(revoked.length>=2);
  elements.videoFile.files=[];events["videoFile:change"]();assert.equal(elements.export.disabled,true);
});
