"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {isVideo,postDetails}=require("../public/tiktok-studio");
test("only nonempty videos can be prepared",()=>{
  for(const file of [null,{}, {name:"x",type:"image/png",size:1},{name:"x",type:"video/mp4",size:0}])assert.equal(isVideo(file),false);
  assert.equal(isVideo({name:"clip.mp4",type:"video/mp4",size:12}),true);
});
test("export contains editable caption and filename only",()=>{
  assert.deepEqual(postDetails({name:"clip.mp4",type:"video/mp4",size:12},"Hello"),{videoName:"clip.mp4",caption:"Hello"});
  assert.throws(()=>postDetails(null,""),/video_required/);
});
