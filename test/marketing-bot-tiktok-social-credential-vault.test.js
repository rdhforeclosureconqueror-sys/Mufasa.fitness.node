"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto");
const c=require("../src/business-os/scout/tiktok-social-contract");
const {createTikTokCredentialVault}=require("../src/business-os/scout/tiktok-social-credential-vault");
const a={actorRef:"owner-a",organizationId:"org-a"},b={actorRef:"owner-b",organizationId:"org-a"};
const metadata={issuer:c.AUTHORITY,authorization_endpoint:c.AUTHORITY+"/tiktok/authorize",registration_endpoint:c.AUTHORITY+"/tiktok/register",token_endpoint:c.AUTHORITY+"/tiktok/token",revocation_endpoint:c.AUTHORITY+"/tiktok/revoke"};
const response=(over={})=>({token_type:"Bearer",access_token:"test-access-1",refresh_token:"test-refresh-1",expires_in:86400,refresh_token_expires_in:31536000,scope:"video.list user.info.username",...over});
function fixture(t,exchange){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),"scout-tiktok-vault-")),key=crypto.randomBytes(32);
 t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
 let time=1000000;const opts={directory,key,metadata,clock:()=>time,transport:{exchange:exchange|| (async()=>response({access_token:"test-access-2",refresh_token:"test-refresh-2"}))}};
 return {directory,key,opts,advance:ms=>{time+=ms},vault:createTikTokCredentialVault(opts),restart:()=>createTikTokCredentialVault(opts)};
}
const auth=(v,i=a,r=response())=>v.storeAuthorization(i,{clientId:"client-1",response:r});
test("encrypted credentials survive restart, scope and status never expose tokens",async t=>{
 const f=fixture(t);assert.deepEqual(f.vault.status(a),{status:"NOT_CONNECTED"});
 const status=await auth(f.vault);assert.equal(status.status,"AUTHORIZED_UNVERIFIED");
 assert.equal(Object.hasOwn(status,"accessToken"),false);
 const names=fs.readdirSync(f.directory);assert.equal(names.length,1);
 const file=path.join(f.directory,names[0]),raw=fs.readFileSync(file,"utf8");
 assert.equal(raw.includes("test-access-1"),false);assert.equal(raw.includes("test-refresh-1"),false);
 assert.equal(fs.statSync(file).mode&0o777,0o600);
 assert.equal(await f.restart().getAccessToken(a),"test-access-1");
 assert.equal(f.vault.status(b).status,"NOT_CONNECTED");
 assert.equal(f.vault.status({...a,organizationId:"org-b"}).status,"NOT_CONNECTED");
 await assert.rejects(f.vault.getAccessToken(b),/tiktok_reauthorization_required/);
 assert.throws(()=>f.vault.status({actorRef:"../evil",organizationId:"org-a"}),/scope_denied/);
});
test("tampered ciphertext, wrong key and copied ciphertext across owners fail closed",async t=>{
 const f=fixture(t);await auth(f.vault);
 const file=path.join(f.directory,fs.readdirSync(f.directory)[0]),original=fs.readFileSync(file);
 const wrong=createTikTokCredentialVault({...f.opts,key:crypto.randomBytes(32)});
 assert.throws(()=>wrong.status(a),/tiktok_vault_corrupt/);
 await auth(f.vault,b);const other=fs.readdirSync(f.directory).map(n=>path.join(f.directory,n)).find(n=>n!==file);
 fs.writeFileSync(other,original);assert.throws(()=>f.vault.status(b),/tiktok_vault_corrupt/);
 const e=JSON.parse(original);const bytes=Buffer.from(e.ciphertext,"base64");bytes[0]^=1;e.ciphertext=bytes.toString("base64");fs.writeFileSync(file,JSON.stringify(e));
 assert.throws(()=>f.vault.status(a),/tiktok_vault_corrupt/);
});
test("refresh rotates both tokens atomically and never extends original authorization window",async t=>{
 let calls=0;const f=fixture(t,async(m,form)=>{calls++;assert.equal(form.get("refresh_token"),"test-refresh-1");assert.equal(form.get("client_id"),"client-1");return response({access_token:"test-access-2",refresh_token:"test-refresh-2"})});
 const original=await auth(f.vault);assert.equal(await f.vault.getAccessToken(a),"test-access-1");assert.equal(calls,0);
 f.advance(86350000);assert.equal(await f.vault.getAccessToken(a),"test-access-2");assert.equal(calls,1);
 assert.equal(f.restart().status(a).refreshExpiresAt,original.refreshExpiresAt);
 assert.equal(await f.restart().getAccessToken(a),"test-access-2");assert.equal(calls,1);
});
test("failed refresh persists reconnect requirement and redacts provider errors",async t=>{
 let calls=0;const f=fixture(t,async()=>{calls++;throw Error("secret upstream token")});await auth(f.vault);
 f.advance(86400000);
 await assert.rejects(f.vault.getAccessToken(a),e=>e.message==="tiktok_reauthorization_required");
 assert.equal(f.restart().status(a).status,"REAUTH_REQUIRED");
 await assert.rejects(f.restart().getAccessToken(a),/tiktok_reauthorization_required/);assert.equal(calls,1);
 await auth(f.vault);assert.equal(f.vault.status(a).status,"AUTHORIZED_UNVERIFIED");
});
test("refresh concurrency denies a second writer and restart honors rotated result",async t=>{
 let release,started;const ready=new Promise(r=>{started=r});
 const f=fixture(t,async()=>{started();return new Promise(r=>{release=r})});
 await auth(f.vault);f.advance(86400000);
 const first=f.vault.getAccessToken(a);await ready;
 await assert.rejects(f.restart().getAccessToken(a),/tiktok_vault_busy/);
 release(response({access_token:"test-access-2",refresh_token:"test-refresh-2"}));assert.equal(await first,"test-access-2");
 assert.equal(await f.restart().getAccessToken(a),"test-access-2");
});
test("malformed token responses, expiry and local disconnect",async t=>{
 const f=fixture(t);
 for(const bad of [{token_type:"Basic"},{expires_in:0},{refresh_token_expires_in:31536001},{refresh_token:""},{scope:""}])
  await assert.rejects(auth(f.vault,a,response(bad)),/tiktok_token_response_invalid/);
 await auth(f.vault);f.advance(31536000000);
 assert.equal(f.vault.status(a).status,"REAUTH_REQUIRED");await assert.rejects(f.vault.getAccessToken(a),/tiktok_reauthorization_required/);
 assert.deepEqual(await f.vault.forget(a),{status:"NOT_CONNECTED"});assert.equal(f.restart().status(a).status,"NOT_CONNECTED");
});

test("provider revocation disables access before network use and supports retry after partial failure",async t=>{
 const f=fixture(t);let calls=[],failRefresh=true;
 const transport={...f.opts.transport,revoke:async(_meta,form)=>{
  const kind=form.get("token_type_hint");calls.push([kind,form.get("token"),form.get("client_id")]);
  assert.equal(f.restart().status(a).status,"REAUTH_REQUIRED");
  if(kind==="refresh_token"&&failRefresh)return {revoked:false};
  return kind==="access_token"?{}:{revoked:true};
 }};
 const v=createTikTokCredentialVault({...f.opts,transport});await auth(v);
 await assert.rejects(v.revokeAuthorization(a),/tiktok_revocation_unconfirmed/);
 assert.equal(f.restart().status(a).status,"REAUTH_REQUIRED");
 await assert.rejects(f.restart().getAccessToken(a),/tiktok_reauthorization_required/);
 failRefresh=false;
 assert.deepEqual(await v.revokeAuthorization(a),{status:"NOT_CONNECTED",providerRevoked:true});
 assert.deepEqual(calls,[["access_token","test-access-1","client-1"],["refresh_token","test-refresh-1","client-1"],["access_token","test-access-1","client-1"],["refresh_token","test-refresh-1","client-1"]]);
 assert.equal(f.restart().status(a).status,"NOT_CONNECTED");
 assert.deepEqual(await v.revokeAuthorization(a),{status:"NOT_CONNECTED",providerRevoked:false});
});
