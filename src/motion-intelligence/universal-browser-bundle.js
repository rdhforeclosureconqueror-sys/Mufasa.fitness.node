"use strict";
const fs=require("node:fs"),path=require("node:path");
const publicModules=["pose-observation-v2","avatar-motion-intelligence-core","universal-motion-targets","recorded-movement-analysis"];
const privateModules=["universal-front-sequence","universal-front-arm-calibration","universal-front-limb-candidate","universal-elbow-qualification","universal-arm-sequence","universal-arm-execution","universal-arm-binding","universal-arm-clip","motion-asset","motion-asset-library","ghost-clock","rep-timeline","live-measurements","live-attempt","practice-comparison"];
// Fixed repository-owned sources only. No request-derived path, eval or remote code.
function buildUniversalBrowserBundle(rootDir,{counterOnly=false}={}){
 const shared=counterOnly?["pose-observation-v2","recorded-movement-analysis"]:publicModules;
 const privateSources=counterOnly?["live-measurements","live-attempt"]:privateModules;
 const files=["public/generic-exercise-sequence-engine","public/exercise-sequence-definitions",...shared.map(n=>"public/motion/"+n),...privateSources.map(n=>"motion-lab/movement-intelligence/"+n)];
 const allowed=new Set(files);
 const factories=files.map(id=>{
  const source=fs.readFileSync(path.join(rootDir,id+".js"),"utf8");
  const rewritten=source.replace(/require\(['"]([^'"]+)['"]\)/g,(_match,relative)=>{
   const target=path.posix.normalize(path.posix.join(path.posix.dirname(id),relative));
   if(!allowed.has(target))throw Error("unapproved_universal_dependency:"+target);
   return "require("+JSON.stringify(target)+")";
  });
  return JSON.stringify(id)+":function(module,exports,require){\n"+rewritten+"\n}";
 });
 const exports=counterOnly?'root.PocketPTMILiveCounter=Object.freeze({fromMoveNet:load("public/motion/pose-observation-v2").fromMoveNet,createLiveAttempt:load(prefix+"live-attempt").createLiveAttempt});':
 'root.PocketPTMIUniversal=Object.freeze({buildFrontImportTargets:load("public/motion/universal-motion-targets").buildFrontImportTargets,compileFrontImportSequence:load(prefix+"universal-front-sequence").compileFrontImportSequence,resolveArmBindings:load(prefix+"universal-arm-binding").resolveArmBindings,buildArmClip:load(prefix+"universal-arm-clip").buildArmClip,motionAsset:load(prefix+"motion-asset"),assetLibrary:load(prefix+"motion-asset-library"),ghostClock:load(prefix+"ghost-clock"),repTimeline:load(prefix+"rep-timeline"),liveAttempt:load(prefix+"live-attempt"),practiceComparison:load(prefix+"practice-comparison")});';
 return '(function(root){"use strict";const factories={'+factories.join(",")+'};const cache=Object.create(null);function load(id){if(cache[id])return cache[id].exports;if(!Object.hasOwn(factories,id))throw Error("unknown_universal_module");const m={exports:{}};cache[id]=m;factories[id](m,m.exports,load);return m.exports;}const prefix="motion-lab/movement-intelligence/";'+exports+'})(globalThis);';
}
module.exports={buildUniversalBrowserBundle,buildLiveCounterBrowserBundle:rootDir=>buildUniversalBrowserBundle(rootDir,{counterOnly:true})};
