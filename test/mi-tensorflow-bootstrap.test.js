"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const source=name=>fs.readFileSync(path.join(__dirname,"../public",name),"utf8");
const scripts=["https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.14.0/dist/tf.min.js","https://cdn.jsdelivr.net/npm/@tensorflow-models/pose-detection@2.1.3/dist/pose-detection.min.js"];
function runtime({partial=false,fail=false}={}){
 let active="webgl",loads=[],created=0,configs=[];
 const tf={ready:async()=>{},setBackend:async name=>{active=name;return true;},getBackend:()=>active,findBackendFactory:()=>true,scalar:()=>({data:async()=>[3],dispose(){}})};
 const detector={estimatePoses:async()=>[]};
 const poseDetection={SupportedModels:{MoveNet:"MoveNet",BlazePose:"BlazePose"},movenet:{modelType:{SINGLEPOSE_LIGHTNING:"lightning",SINGLEPOSE_THUNDER:"thunder"}},createDetector:async(_model,config)=>{configs.push(config.modelType);if(_model==='BlazePose')configs.push(config.runtime);created++;return detector;}};
 const context=vm.createContext({console:{log(){},warn(){},error(){}},performance:{now:()=>0},document:{getElementById:()=>null,createElement:()=>({}),head:{appendChild(script){loads.push(script.src);if(script.src===scripts[0])context.tf=fail?{}:tf;else context.poseDetection=poseDetection;script.onload();}}}});
 context.window=context;
 if(partial){context.tf={version:{tfjs:"partial"}};context.poseDetection={};}
 vm.runInContext(source("runtime-state.js"),context);
 context.RuntimeState.initHeadRuntime({initialScripts:[],poseScripts:scripts});
 vm.runInContext(source("pose-runtime.js"),context);
 return {context,loads,detector,configs,created:()=>created};
}
test("cold bootstrap and partial globals resolve actual dependencies before detector initialization",async()=>{
 for(const partial of [false,true]){
  const f=runtime({partial});
  assert.equal(await f.context.PoseRuntime.initMoveNetDetector({mobileDevice:true}),f.detector);
  assert.deepEqual(f.loads,scripts);
  assert.equal(f.created(),1);
 }
});
test("incomplete TensorFlow script fails before invoking ready or creating detector",async()=>{
 const f=runtime({partial:true,fail:true});
 await assert.rejects(f.context.PoseRuntime.initMoveNetDetector({}),/missing_dependency:tf:after_script_load/);
 assert.equal(f.created(),0);
 assert.deepEqual(f.loads,[scripts[0]]);
});

test("Thunder is explicit and Lightning remains the default",async()=>{
 const f=runtime();
 await f.context.PoseRuntime.initMoveNetDetector({miVideoModel:"thunder"});
 await f.context.PoseRuntime.initMoveNetDetector({});
 assert.deepEqual(f.configs,["thunder","lightning"]);
 await assert.rejects(f.context.PoseRuntime.initMoveNetDetector({miVideoModel:"unknown"}),/unsupported_mi_video_model/);
});

test("BlazePose Full uses the existing TensorFlow.js backend explicitly",async()=>{
 const f=runtime();
 await f.context.PoseRuntime.initMoveNetDetector({miVideoModel:"blazepose"});
 await f.context.PoseRuntime.initMoveNetDetector({});
 assert.deepEqual(f.configs,["full","tfjs","lightning"]);
});
