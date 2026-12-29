"use strict";
// Single-process, short-lived pending OAuth transactions. A restart deliberately
// invalidates pending logins. Routes must derive identity from authenticated
// server context, not browser-supplied identifiers. No tokens are persisted here.
const crypto=require("node:crypto");
const contract=require("./tiktok-social-contract");
const fail=code=>Object.assign(new Error(code),{code});
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/.test(x);
const digest=x=>crypto.createHash("sha256").update(x).digest("hex");
function createPendingOAuth({redirectUri,clock=Date.now,ttlMs=300000,maxPending=64}={}){
  contract.registrationBody(redirectUri);
  if(typeof clock!=="function"||!Number.isSafeInteger(ttlMs)||ttlMs<1000||ttlMs>600000||
     !Number.isSafeInteger(maxPending)||maxPending<1||maxPending>256)throw fail("invalid_oauth_configuration");
  const records=new Map();
  const now=()=>{const t=clock();if(!Number.isSafeInteger(t)||t<0)throw fail("invalid_oauth_clock");return t};
  const actor=i=>{
    if(!id(i?.actorRef)||!id(i?.organizationId))throw fail("oauth_scope_denied");
    return JSON.stringify([i.organizationId,i.actorRef]);
  };
  const prune=t=>{for(const [key,r] of records)if(r.expiresAt<=t)records.delete(key)};
  function begin(identity,{clientId,metadata}={}){
    const owner=actor(identity),t=now();prune(t);
    const p=contract.createPkce();
    const url=contract.authorizationUrl(metadata,{clientId,redirectUri,...p});
    // One outstanding login per owner: initiating another invalidates the first.
    for(const [key,r] of records)if(r.owner===owner)records.delete(key);
    if(records.size>=maxPending)throw fail("oauth_pending_capacity");
    records.set(digest(p.state),{owner,clientId,verifier:p.verifier,expiresAt:t+ttlMs});
    return Object.freeze({authorizationUrl:url,expiresAt:t+ttlMs});
  }
  function consume(identity,{state,code}={}){
    const owner=actor(identity),t=now();prune(t);
    if(typeof state!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(state))throw fail("oauth_state_invalid");
    const key=digest(state),r=records.get(key);
    if(!r||r.owner!==owner)throw fail("oauth_state_invalid");
    // Consume before exchange; failed or ambiguous exchanges require a fresh login.
    records.delete(key);
    return contract.exchangeBody({clientId:r.clientId,redirectUri,verifier:r.verifier,code});
  }
  function cancel(identity){const owner=actor(identity);for(const [key,r] of records)if(r.owner===owner)records.delete(key)}
  return Object.freeze({begin,consume,cancel});
}
module.exports={createPendingOAuth};
