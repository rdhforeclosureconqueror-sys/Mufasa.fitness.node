"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const c=require("../src/integrations/tiktok/content-posting-oauth");
const uri="https://example.com/auth/tiktok/callback";
test("authorization uses Content Posting scope and registered redirect",()=>{
  const s=c.state(),u=new URL(c.authorizationUrl({clientKey:"key",redirectUri:uri,csrfState:s}));
  assert.equal(u.origin+u.pathname,"https://www.tiktok.com/v2/auth/authorize/");
  assert.equal(u.searchParams.get("scope"),"video.publish");
  assert.equal(u.searchParams.get("redirect_uri"),uri);
  assert.equal(u.searchParams.get("state"),s);
  assert.throws(()=>c.authorizationUrl({clientKey:"key",redirectUri:"http://example.com/",csrfState:s}));
  assert.throws(()=>c.authorizationUrl({clientKey:"key",redirectUri:uri+"?x=1",csrfState:s}));
});
test("callback rejects mismatched, duplicate and denied state",()=>{
  const s=c.state(),p=new URLSearchParams({state:s,code:"a+b"});
  assert.equal(c.callbackCode(p,s),"a+b");
  assert.throws(()=>c.callbackCode(p,c.state()));
  p.append("state",s);assert.throws(()=>c.callbackCode(p,s));
  assert.throws(()=>c.callbackCode(new URLSearchParams({state:s,error:"access_denied"}),s));
});
test("server exchange form preserves code and requires secret",()=>{
  const f=c.exchangeForm({clientKey:"key",clientSecret:"secret",redirectUri:uri,code:"a+b"});
  assert.equal(f.get("grant_type"),"authorization_code");assert.equal(f.get("code"),"a+b");
  assert.throws(()=>c.exchangeForm({clientKey:"key",redirectUri:uri,code:"x"}));
});
