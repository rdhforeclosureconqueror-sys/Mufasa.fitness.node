"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const c=require("../src/business-os/scout/tiktok-social-contract");
const {createPendingOAuth}=require("../src/business-os/scout/tiktok-social-pending-oauth");
const metadata={issuer:c.AUTHORITY,authorization_endpoint:c.AUTHORITY+"/tiktok/authorize",
  registration_endpoint:c.AUTHORITY+"/tiktok/register",token_endpoint:c.AUTHORITY+"/tiktok/token",
  revocation_endpoint:c.AUTHORITY+"/tiktok/revoke"};
const redirectUri="https://example.com/scout/tiktok/callback";
const a={actorRef:"owner-a",organizationId:"org-a"},b={actorRef:"owner-b",organizationId:"org-a"};
const opts={clientId:"client",metadata};
const state=x=>new URL(x.authorizationUrl).searchParams.get("state");
test("state is owner and organization bound; only one successful consume",()=>{
 const s=createPendingOAuth({redirectUri});
 const first=s.begin(a,opts),url=new URL(first.authorizationUrl);
 assert.equal(Object.hasOwn(first,"verifier"),false);
 const input={state:state(first),code:"code"};
 assert.throws(()=>s.consume(b,input),/oauth_state_invalid/);
 assert.throws(()=>s.consume({...a,organizationId:"org-b"},input),/oauth_state_invalid/);
 const body=s.consume(a,input);
 assert.equal(body.get("client_id"),"client");
 assert.equal(body.get("redirect_uri"),redirectUri);
 assert.equal(body.get("code"),"code");
 assert.equal(crypto.createHash("sha256").update(body.get("code_verifier")).digest("base64url"),url.searchParams.get("code_challenge"));
 assert.throws(()=>s.consume(a,input),/oauth_state_invalid/);
});
test("expired, cancelled, superseded and restart transactions fail closed",()=>{
 let now=1000;const s=createPendingOAuth({redirectUri,clock:()=>now,ttlMs:1000});
 const x=s.begin(a,opts);now=2000;
 assert.throws(()=>s.consume(a,{state:state(x),code:"c"}),/oauth_state_invalid/);
 const y=s.begin(a,opts),z=s.begin(a,opts);
 assert.throws(()=>s.consume(a,{state:state(y),code:"c"}),/oauth_state_invalid/);
 const fresh=createPendingOAuth({redirectUri});
 assert.throws(()=>fresh.consume(a,{state:state(z),code:"c"}),/oauth_state_invalid/);
 s.cancel(a);
 assert.throws(()=>s.consume(a,{state:state(z),code:"c"}),/oauth_state_invalid/);
});
test("pending capacity bounded and invalid identities rejected",()=>{
 let now=1000;const s=createPendingOAuth({redirectUri,clock:()=>now,ttlMs:1000,maxPending:1});
 assert.throws(()=>s.begin({},opts),/oauth_scope_denied/);
 s.begin(a,opts);assert.throws(()=>s.begin(b,opts),/oauth_pending_capacity/);
 now=2000;assert.doesNotThrow(()=>s.begin(b,opts));
});
test("invalid code burns matching state, requiring fresh consent",()=>{
 const s=createPendingOAuth({redirectUri});const x=s.begin(a,opts);
 assert.throws(()=>s.consume(a,{state:state(x),code:""}));
 assert.throws(()=>s.consume(a,{state:state(x),code:"c"}),/oauth_state_invalid/);
});
