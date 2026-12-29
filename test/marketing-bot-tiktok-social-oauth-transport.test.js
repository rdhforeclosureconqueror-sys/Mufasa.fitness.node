"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const c=require("../src/business-os/scout/tiktok-social-contract");
const {createOAuthTransport}=require("../src/business-os/scout/tiktok-social-oauth-transport");
const meta={issuer:c.AUTHORITY,authorization_endpoint:c.AUTHORITY+"/tiktok/authorize",
 registration_endpoint:c.AUTHORITY+"/tiktok/register",token_endpoint:c.AUTHORITY+"/tiktok/token",revocation_endpoint:c.AUTHORITY+"/tiktok/revoke"};
const json=(body,opts={})=>new Response(body,{headers:{"content-type":"application/json",...opts.headers},status:opts.status||200});
test("metadata and exchange use pinned HTTPS targets, no redirects",async()=>{
 const calls=[];const t=createOAuthTransport({fetchImpl:async(url,opts)=>{calls.push({url,opts});return json('{"ok":true}')}});
 assert.deepEqual(await t.metadata(c.AUTH_METADATA),{ok:true});
 const form=c.refreshBody({clientId:"client",refreshToken:"r"});
 assert.deepEqual(await t.exchange(meta,form),{ok:true});
 assert.equal(calls[0].opts.method,"GET");assert.equal(calls[1].url,meta.token_endpoint);
 assert.equal(calls[1].opts.redirect,"error");assert.equal(calls[1].opts.body,form.toString());
 await assert.rejects(t.metadata("https://evil.example"),/tiktok_endpoint_denied/);
 await assert.rejects(t.exchange({...meta,token_endpoint:"https://evil.example"},form));
 assert.equal(calls.length,2);
});
test("rejects oversized streaming or declared responses, invalid type and JSON",async()=>{
 for(const [response,error] of [
  [json('{"a":"12345678901234567890"}'),/tiktok_response_size/],
  [json('{}',{headers:{"content-length":"100"}}),/tiktok_response_size/],
  [new Response('{}',{headers:{"content-type":"text/html"}}),/tiktok_response_type/],
  [json('invalid'),/tiktok_invalid_json/],[json('[]'),/tiktok_invalid_json/],
  [json('{}',{status:429}),/tiktok_http_429/]
 ]){
  const t=createOAuthTransport({maxBytes:16,fetchImpl:async()=>response});
  await assert.rejects(t.metadata(c.AUTH_METADATA),error);
 }
});
test("transport redacts upstream exceptions and aborts timed-out requests",async()=>{
 const t=createOAuthTransport({fetchImpl:async()=>{throw Error("secret token")}});
 await assert.rejects(t.metadata(c.AUTH_METADATA),e=>e.message==="tiktok_transport_error");
 const slow=createOAuthTransport({timeoutMs:5,fetchImpl:async(url,{signal})=>new Promise((resolve,reject)=>signal.addEventListener("abort",()=>reject(Error("sensitive")),{once:true}))});
 await assert.rejects(slow.metadata(c.AUTH_METADATA),e=>e.message==="tiktok_timeout");
});
