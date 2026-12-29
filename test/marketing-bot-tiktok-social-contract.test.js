"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const c=require("../src/business-os/scout/tiktok-social-contract");
const meta={issuer:c.AUTHORITY,authorization_endpoint:c.AUTHORITY+"/tiktok/authorize",
  registration_endpoint:c.AUTHORITY+"/tiktok/register",token_endpoint:c.AUTHORITY+"/tiktok/token",
  revocation_endpoint:c.AUTHORITY+"/tiktok/revoke"};
const redirectUri="https://example.com/scout/tiktok/callback";
test("TikTok discovery validates the documented resource and issuer",()=>{
  assert.equal(c.checkResourceMetadata({resource:c.RESOURCE,authorization_servers:[c.AUTHORITY]}),c.AUTH_METADATA);
  assert.equal(c.checkAuthorizationMetadata(meta).token,meta.token_endpoint);
  assert.throws(()=>c.checkResourceMetadata({resource:c.RESOURCE,authorization_servers:["https://evil.example"]}));
  assert.throws(()=>c.checkAuthorizationMetadata({...meta,issuer:"https://evil.example"}));
});
test("rejects off-provider, modified or credential-bearing OAuth URLs",()=>{
  for(const token_endpoint of ["https://evil.example/token",meta.token_endpoint+"?redirect=x",
    meta.token_endpoint+"#fragment",meta.token_endpoint.replace("https:","http:"),
    meta.token_endpoint.replace("business-api","user@business-api")]){
    assert.throws(()=>c.checkAuthorizationMetadata({...meta,token_endpoint}));
  }
});
test("registration accepts only canonical HTTPS callbacks and code flow",()=>{
  assert.deepEqual(c.registrationBody(redirectUri),{client_name:"Milele Fit SMART Scout",
    redirect_uris:[redirectUri],token_endpoint_auth_method:"none",
    grant_types:["authorization_code","refresh_token"],response_types:["code"]});
  for(const u of ["http://example.com/x","https://example.com/x?next=x","https://example.com/x#x","https://user@example.com/x"]){
    assert.throws(()=>c.registrationBody(u));
  }
});
test("PKCE binds S256 challenge and independent fresh state to authorize URL",()=>{
  const p=c.createPkce(),q=c.createPkce();
  assert.equal(p.verifier.length,43);assert.equal(p.state.length,43);
  assert.equal(p.challenge,crypto.createHash("sha256").update(p.verifier).digest("base64url"));
  assert.notEqual(p.state,q.state);assert.notEqual(p.verifier,q.verifier);
  const url=new URL(c.authorizationUrl(meta,{clientId:"client",redirectUri,...p}));
  assert.equal(url.searchParams.get("state"),p.state);
  assert.equal(url.searchParams.get("code_challenge"),p.challenge);
  assert.equal(url.searchParams.get("code_challenge_method"),"S256");
  assert.equal(url.searchParams.get("resource"),c.RESOURCE);
  assert.equal(url.searchParams.get("redirect_uri"),redirectUri);
  assert.equal(url.searchParams.has("code_verifier"),false);
  assert.throws(()=>c.authorizationUrl(meta,{clientId:"client",redirectUri,...p,state:"bad"}));
});
test("exchange, refresh and revocation forms have explicit grant fields",()=>{
  const {verifier}=c.createPkce();
  assert.deepEqual(Object.fromEntries(c.exchangeBody({clientId:"client",redirectUri,verifier,code:"a&b"})),
    {grant_type:"authorization_code",code:"a&b",code_verifier:verifier,redirect_uri:redirectUri,client_id:"client"});
  assert.deepEqual(Object.fromEntries(c.refreshBody({clientId:"client",refreshToken:"r"})),
    {grant_type:"refresh_token",refresh_token:"r",client_id:"client"});
  assert.deepEqual(Object.fromEntries(c.revokeBody({clientId:"client",token:"r",tokenType:"refresh_token"})),
    {client_id:"client",token:"r",token_type_hint:"refresh_token"});
  assert.throws(()=>c.exchangeBody({clientId:"client",redirectUri,verifier:"bad",code:"a"}));
  assert.throws(()=>c.refreshBody({clientId:"client",refreshToken:""}));
  assert.throws(()=>c.revokeBody({clientId:"client",token:"r",tokenType:"unknown"}));
});
test("discovery cannot expand local research allowlist even with readOnlyHint",()=>{
  const t=(name,readOnlyHint=true,type="object")=>({name,annotations:{readOnlyHint},inputSchema:{type}});
  assert.deepEqual(c.approvedToolNames([
    t("account_user_get"),t("account_user_get"),t("discovery_search"),
    t("account_user_comment_create"),t("video_publish"),t("arbitrary"),t("discovery_cml_list_get",false),
    t("account_user_benchmark_get",true,"string"),{name:"account_user_post_list_get"}
  ]),["account_user_get","discovery_search"]);
  assert.deepEqual(c.approvedToolNames([]),[]);
  assert.throws(()=>c.approvedToolNames({}));
});
