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
 function lockStatus(scope){
  const lock=location(scope)+".lock";
  try{const st=fs.statSync(lock);return Date.now()-st.mtimeMs>120000?"UNCERTAIN":"RUNNING"}catch(e){if(e.code==="ENOENT")return "FREE";throw e}
 }
 function acquire(scope){
  fs.mkdirSync(directory,{recursive:true,mode:0o700});
  const lock=location(scope)+".lock";let fd;
  try{fd=fs.openSync(lock,"wx",0o600)}catch(e){if(e.code==="EEXIST")return null;throw e}
  let released=false;return ()=>{if(released)return;released=true;fs.closeSync(fd);fs.unlinkSync(lock)};
 }
 return Object.freeze({read,save,acquire,lockStatus});
}
module.exports={createBatchExecutionState};
