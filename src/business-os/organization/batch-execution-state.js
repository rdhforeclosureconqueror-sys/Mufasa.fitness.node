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
 // Kernel advisory locks follow the open file description, not a PID or
 // container identity. The parent retains the descriptor after flock exits.
 // Never unlink the lock inode. Missing flock or unsupported storage fails closed.
 function acquire(scope){
  fs.mkdirSync(directory,{recursive:true,mode:0o700});
  if(fs.existsSync(location(scope)+".lock"))return null;
  const fd=fs.openSync(location(scope)+".flock","a+",0o600);
  try{
   const result=require("node:child_process").spawnSync("flock",["-n","-E","75","3"],{stdio:["ignore","ignore","ignore",fd],timeout:5000});
   if(result.status===75){fs.closeSync(fd);return null}
   if(result.error||result.status!==0)throw fail("tiktok_batch_lock_unavailable");
  }catch(e){fs.closeSync(fd);throw e}
  let released=false;return ()=>{if(!released){released=true;fs.closeSync(fd)}};
 }
 function lockStatus(scope){
  if(fs.existsSync(location(scope)+".lock"))return "UNCERTAIN";
  const release=acquire(scope);
  if(!release)return "RUNNING";
  release();return read(scope)?.status==="RUNNING"?"UNCERTAIN":"FREE";
 }
 function preflight(){
  fs.mkdirSync(directory,{recursive:true,mode:0o700});
  const probe=fs.mkdtempSync(path.join(directory,".probe-"));
  let release;
  try{
   const state=createBatchExecutionState(probe),scope=["runtime-probe"];
   release=state.acquire(scope);
   if(!release)throw fail("tiktok_batch_lock_unavailable");
   const competing=state.acquire(scope);
   if(competing){competing();throw fail("tiktok_batch_lock_unavailable")}
   release();release=null;
   const recovered=state.acquire(scope);
   if(!recovered)throw fail("tiktok_batch_lock_unavailable");
   recovered();return true;
  }finally{if(release)release();fs.rmSync(probe,{recursive:true,force:true})}
 }
 return Object.freeze({read,save,acquire,lockStatus,preflight});
}
module.exports={createBatchExecutionState};
