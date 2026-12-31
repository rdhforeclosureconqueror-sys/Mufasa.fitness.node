"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const fail=code=>Object.assign(Error(code),{code,status:503});
function createBatchExecutionState(directory){
 function location(scope){return path.join(directory,crypto.createHash("sha256").update(JSON.stringify(scope)).digest("hex")+".json")}
 function read(scope){
  try{const r=JSON.parse(fs.readFileSync(location(scope),"utf8"));if(r.version!==1||!["RUNNING","PARTIAL","COMPLETE","UNCERTAIN"].includes(r.status)||typeof r.planHash!=="string"||!Array.isArray(r.completed))throw Error();return r}catch(e){if(e.code==="ENOENT")return null;throw fail("tiktok_batch_state_invalid")}
 }
 function save(scope,state){
  fs.mkdirSync(directory,{recursive:true,mode:0o700});
  const file=location(scope),tmp=file+"."+crypto.randomUUID()+".tmp";
  try{const fd=fs.openSync(tmp,"wx",0o600);try{fs.writeFileSync(fd,JSON.stringify({...state,version:1}));fs.fsyncSync(fd)}finally{fs.closeSync(fd)}fs.renameSync(tmp,file);const d=fs.openSync(directory,"r");try{fs.fsyncSync(d)}finally{fs.closeSync(d)}}finally{fs.rmSync(tmp,{force:true})}
 }
 // Immutable generation claims prevent two recovery contenders from replacing
 // the same abandoned lock. Only a proven dead local process permits takeover.
 function identity(pid){
  try{return {boot:fs.readFileSync("/proc/sys/kernel/random/boot_id","utf8").trim(),namespace:fs.readlinkSync("/proc/self/ns/pid"),pid,start:fs.readFileSync("/proc/"+pid+"/stat","utf8").split(") ").pop().split(" ")[19]}}catch{return null}
 }
 function dead(owner){
  const self=identity(process.pid);
  if(!self||!owner||owner.boot!==self.boot||owner.namespace!==self.namespace||!Number.isSafeInteger(owner.pid)||owner.pid<=0||typeof owner.start!=="string")return false;
  const current=identity(owner.pid);
  if(current)return current.start!==owner.start;
  try{process.kill(owner.pid,0);return false}catch(e){return e.code==="ESRCH"}
 }
 function latest(scope){
  const base=location(scope)+".claim";
  let n=0;
  while(fs.existsSync(base+"."+n))n++;
  return {next:base+"."+n,last:n?base+"."+(n-1):null};
 }
 function lockStatus(scope){
  if(fs.existsSync(location(scope)+".lock"))return "UNCERTAIN";
  const {last}=latest(scope);if(!last||fs.existsSync(last+".released"))return "FREE";
  const owner=JSON.parse(fs.readFileSync(last,"utf8"));
  return dead(owner)||Date.now()-fs.statSync(last).mtimeMs>120000?"UNCERTAIN":"RUNNING";
 }
 function acquire(scope){
  fs.mkdirSync(directory,{recursive:true,mode:0o700});
  if(fs.existsSync(location(scope)+".lock"))return null;
  const {next,last}=latest(scope);
  if(last&&!fs.existsSync(last+".released")&&!dead(JSON.parse(fs.readFileSync(last,"utf8"))))return null;
  const tmp=next+"."+crypto.randomUUID()+".tmp";
  try{
   fs.writeFileSync(tmp,JSON.stringify(identity(process.pid)),{flag:"wx",mode:0o600});
   try{fs.linkSync(tmp,next)}catch(e){if(e.code==="EEXIST")return null;throw e}
  }finally{fs.rmSync(tmp,{force:true})}
  let released=false;return ()=>{if(released)return;fs.writeFileSync(next+".released","",{flag:"wx",mode:0o600});released=true};
 }
 return Object.freeze({read,save,acquire,lockStatus});
}
module.exports={createBatchExecutionState};
