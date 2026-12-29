"use strict";
// Server-only OAuth credential vault. Caller must supply authenticated scope and
// a deployment-managed 256-bit key; never expose this API or its tokens to UI.
// Single writer per owner, including across processes sharing the same volume.
// A stale lock or interrupted refresh fails closed; operator recovery required.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const contract=require("./tiktok-social-contract");
const fail=code=>Object.assign(new Error(code),{code});
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/.test(x);
const token=x=>typeof x==="string"&&x.length>0&&x.length<=4096&&!/\s/.test(x);
const time=x=>Number.isSafeInteger(x)&&x>=0;
const sha=x=>crypto.createHash("sha256").update(x).digest("hex");
function createTikTokCredentialVault({directory,key,clock=Date.now,transport,metadata,refreshSkewMs=60000}={}){
 if(!path.isAbsolute(directory||"")||!Buffer.isBuffer(key)||key.length!==32||
    typeof clock!=="function"||typeof transport?.exchange!=="function"||
    !Number.isSafeInteger(refreshSkewMs)||refreshSkewMs<0||refreshSkewMs>300000)
    throw fail("tiktok_vault_configuration");
 contract.checkAuthorizationMetadata(metadata);
 const secret=Buffer.from(key);
 const now=()=>{const t=clock();if(!time(t))throw fail("tiktok_vault_clock");return t};
 function scope(i){
  if(!id(i?.organizationId)||!id(i?.actorRef))throw fail("tiktok_vault_scope_denied");
  const aad=JSON.stringify(["tiktok-social-v1",i.organizationId,i.actorRef]);
  return {aad,file:path.join(directory,sha(aad)+".json")};
 }
 function validate(r){
  if(!r||r.version!==1||!["AUTHORIZED_UNVERIFIED","REAUTH_REQUIRED"].includes(r.state)||
    !token(r.clientId)||!token(r.accessToken)||!token(r.refreshToken)||
    !time(r.authorizedAt)||!time(r.accessExpiresAt)||!time(r.refreshExpiresAt)||
    r.accessExpiresAt<=r.authorizedAt||r.refreshExpiresAt<=r.authorizedAt||
    typeof r.scope!=="string"||r.scope.length>8192)throw fail("tiktok_vault_corrupt");
  return r;
 }
 function read(s){
  let raw;
  try{const st=fs.lstatSync(s.file);if(!st.isFile()||st.size>65536)throw Error();raw=fs.readFileSync(s.file,"utf8")}
  catch(e){if(e.code==="ENOENT")return null;throw fail("tiktok_vault_unavailable")}
  try{
   const e=JSON.parse(raw);if(e.version!==1||typeof e.iv!=="string"||typeof e.tag!=="string"||typeof e.ciphertext!=="string")throw Error();
   const iv=Buffer.from(e.iv,"base64"),tag=Buffer.from(e.tag,"base64");
   if(iv.length!==12||tag.length!==16)throw Error();
   const d=crypto.createDecipheriv("aes-256-gcm",secret,iv);d.setAAD(Buffer.from(s.aad));d.setAuthTag(tag);
   return validate(JSON.parse(Buffer.concat([d.update(Buffer.from(e.ciphertext,"base64")),d.final()]).toString("utf8")));
  }catch{throw fail("tiktok_vault_corrupt")}
 }
 function syncDir(){const fd=fs.openSync(directory,"r");try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}}
 function write(s,r){
  validate(r);const iv=crypto.randomBytes(12),c=crypto.createCipheriv("aes-256-gcm",secret,iv);
  c.setAAD(Buffer.from(s.aad));const ciphertext=Buffer.concat([c.update(JSON.stringify(r),"utf8"),c.final()]);
  const raw=JSON.stringify({version:1,iv:iv.toString("base64"),tag:c.getAuthTag().toString("base64"),ciphertext:ciphertext.toString("base64")});
  if(Buffer.byteLength(raw)>65536)throw fail("tiktok_vault_capacity");
  const tmp=s.file+"."+crypto.randomUUID()+".tmp";
  try{const fd=fs.openSync(tmp,"wx",0o600);try{fs.writeFileSync(fd,raw);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
   fs.renameSync(tmp,s.file);syncDir();
  }finally{fs.rmSync(tmp,{force:true})}
 }
 async function locked(s,fn){
  fs.mkdirSync(directory,{recursive:true,mode:0o700});let fd;
  try{fd=fs.openSync(s.file+".lock","wx",0o600)}catch{throw fail("tiktok_vault_busy")}
  try{return await fn()}finally{fs.closeSync(fd);fs.unlinkSync(s.file+".lock");syncDir()}
 }
 function normalize(clientId,response,t,prior){
  const secs=(x,max)=>Number.isSafeInteger(x)&&x>0&&x<=max;
  if(!token(clientId)||response?.token_type!=="Bearer"||!token(response.access_token)||!token(response.refresh_token)||
    !secs(response.expires_in,86400)||!secs(response.refresh_token_expires_in,31536000)||
    typeof response.scope!=="string"||!response.scope.trim()||response.scope.length>8192)
    throw fail("tiktok_token_response_invalid");
  const authorizedAt=prior?.authorizedAt??t;
  const refreshExpiresAt=Math.min(t+response.refresh_token_expires_in*1000,authorizedAt+31536000000,prior?.refreshExpiresAt??Infinity);
  if(refreshExpiresAt<=t)throw fail("tiktok_reauthorization_required");
  return validate({version:1,state:"AUTHORIZED_UNVERIFIED",clientId,accessToken:response.access_token,
    refreshToken:response.refresh_token,scope:response.scope,authorizedAt,
    accessExpiresAt:Math.min(t+response.expires_in*1000,refreshExpiresAt),refreshExpiresAt});
 }
 // A successful exchange is not proof of the intended TikTok account identity.
 function summary(r,t){return !r?{status:"NOT_CONNECTED"}:
   {status:r.state==="REAUTH_REQUIRED"||r.refreshExpiresAt<=t?"REAUTH_REQUIRED":"AUTHORIZED_UNVERIFIED",
     accessExpiresAt:r.accessExpiresAt,refreshExpiresAt:r.refreshExpiresAt}}
 function status(identity){const s=scope(identity);return summary(read(s),now())}
 async function storeAuthorization(identity,{clientId,response}={}){
  const s=scope(identity);
  return locked(s,()=>{const t=now();read(s);const r=normalize(clientId,response,t,null);write(s,r);return summary(r,t)});
 }
 async function getAccessToken(identity){
  const s=scope(identity);
  return locked(s,async()=>{
   const r=read(s),t=now();
   if(!r||r.state==="REAUTH_REQUIRED"||r.refreshExpiresAt<=t)throw fail("tiktok_reauthorization_required");
   if(r.accessExpiresAt>t+refreshSkewMs)return r.accessToken;
   // Durable intent before refresh prevents replaying a potentially rotated
   // refresh token after a timeout, malformed response, or process crash.
   write(s,{...r,state:"REAUTH_REQUIRED"});
   try{
    const response=await transport.exchange(metadata,contract.refreshBody({clientId:r.clientId,refreshToken:r.refreshToken}));
    const updated=normalize(r.clientId,response,now(),r);write(s,updated);return updated.accessToken;
   }catch{throw fail("tiktok_reauthorization_required")}
  });
 }
 // Disable local access durably before attempting provider revocation.
 // Retry remains possible after a partial failure; credentials are never returned.
 async function revokeAuthorization(identity){
  const s=scope(identity);
  return locked(s,async()=>{
   const r=read(s);
   if(!r)return {status:"NOT_CONNECTED",providerRevoked:false};
   write(s,{...r,state:"REAUTH_REQUIRED"});
   if(typeof transport.revoke!=="function")throw fail("tiktok_revocation_unconfirmed");
   try{
    for(const [tokenType,value] of [["access_token",r.accessToken],["refresh_token",r.refreshToken]]){
     const result=await transport.revoke(metadata,contract.revokeBody({clientId:r.clientId,token:value,tokenType}));
     // Social MCP developer guide shows an empty JSON object on success;
     // also accept an explicit true. Never treat a false/error as success.
     if(!result||typeof result!=="object"||Array.isArray(result)||
       !(Object.keys(result).length===0||(Object.keys(result).length===1&&result.revoked===true)))throw Error();
    }
    fs.rmSync(s.file,{force:true});syncDir();
    return {status:"NOT_CONNECTED",providerRevoked:true};
   }catch{throw fail("tiktok_revocation_unconfirmed")}
  });
 }
 // Local disconnect only. Provider revocation is a separate operation.
 async function forget(identity){const s=scope(identity);return locked(s,()=>{fs.rmSync(s.file,{force:true});syncDir();return {status:"NOT_CONNECTED"}})}
 return Object.freeze({status,storeAuthorization,getAccessToken,revokeAuthorization,forget});
}
module.exports={createTikTokCredentialVault};
