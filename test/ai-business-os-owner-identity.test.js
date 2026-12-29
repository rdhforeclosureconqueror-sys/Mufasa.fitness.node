"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {createAuthorizationResolver,parseAuthorizationConfig}=require("../src/lib/authorization");
const {createAuthTokenLib}=require("../src/lib/authToken");
const {resolveAuthBridgeIdentity,normalizeGoogleUserId}=require("../src/lib/providerIdentity");
const {createApp}=require("../server");
const {createProductionCommandBrain}=require("../src/business-os/command/brain");
const ownerEmail="owner@example.invalid",otherEmail="staff@example.invalid";
const verified={userId:normalizeGoogleUserId("owner-subject"),provider:"google_oidc_verified",providerSubject:"owner-subject",providerVerified:true,providerEmailVerified:true,identityClass:"provider_verified",email:ownerEmail};
const role=(env,identity)=>createAuthorizationResolver(parseAuthorizationConfig(env)).resolveRole(identity);
test("explicit verified owner binding precedes generic admin but never promotes unverified or registered password identities",()=>{
 const env={AUTHZ_BOOTSTRAP_SUPER_ADMIN_EMAILS:" OWNER@example.invalid ",ADMIN_EMAILS:ownerEmail+","+otherEmail};
 assert.equal(role(env,verified).role,"super_admin");
 assert.equal(role(env,verified).resolutionReason,"verified_bootstrap_owner_email");
 for(const changes of [{providerEmailVerified:false},{providerEmailVerified:undefined},{providerVerified:false},{identityClass:"provider_unverified"},{provider:"password",providerSubject:ownerEmail,userId:"registered-owner"},{provider:"manual"},{userId:"different-id"},{providerSubject:"different-subject"}]){
  assert.notEqual(role(env,{...verified,...changes}).role,"super_admin");
 }
 assert.equal(role(env,{...verified,email:otherEmail}).role,"admin");
 assert.equal(role({ADMIN_EMAILS:ownerEmail},verified).role,"admin");
 assert.equal(role({AUTHZ_BOOTSTRAP_SUPER_ADMIN_EMAILS:ownerEmail},{...verified,email:"different@example.invalid"}).role,"user");
});
test("seed owner email requires explicit configured seed and explicit bootstrap pilot_admin ID",()=>{
 assert.equal(role({LOGIN_SEED_EMAIL:ownerEmail,AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:"pilot_admin"},verified).role,"super_admin");
 assert.notEqual(role({LOGIN_SEED_EMAIL:ownerEmail,AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:"some-other-id"},verified).role,"super_admin");
 assert.notEqual(role({ADMIN_EMAILS:ownerEmail,AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:"pilot_admin"},verified).role,"super_admin");
 assert.equal(role({AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:"pilot_admin"},{userId:"pilot_admin"}).role,"super_admin");
 assert.equal(role({AUTHZ_BOOTSTRAP_SUPER_ADMIN_SUBJECTS:"owner-subject"},verified).role,"super_admin");
});
test("pinned seed owner requires exact account, email, provider and signed seed credential proof",()=>{
 const env={LOGIN_SEED_EMAIL:ownerEmail,AUTHZ_BOOTSTRAP_SUPER_ADMIN_EMAILS:ownerEmail,ADMIN_EMAILS:ownerEmail};
 const seed={userId:"pilot_admin",email:ownerEmail,provider:"password",providerSubject:ownerEmail,providerVerified:true,identityClass:"provider_verified",seedOwnerCredentialVerified:true};
 assert.equal(role(env,seed).resolutionReason,"verified_bootstrap_seed_owner");
 for(const changes of [{seedOwnerCredentialVerified:false},{seedOwnerCredentialVerified:undefined},{userId:"registered-user"},{email:otherEmail},{providerSubject:otherEmail},{provider:"manual"},{providerVerified:false},{identityClass:"manual_unverified"}])assert.notEqual(role(env,{...seed,...changes}).role,"super_admin");
 assert.notEqual(role({LOGIN_SEED_EMAIL:ownerEmail,ADMIN_EMAILS:ownerEmail},seed).role,"super_admin");
 assert.notEqual(role({...env,LOGIN_SEED_EMAIL:otherEmail},seed).role,"super_admin");
 const lib=createAuthTokenLib({secret:"isolated-seed-proof-secret-32"});
 assert.equal(lib.verify(lib.issueUserToken(seed).token).seedOwnerCredentialVerified,true);
 assert.equal(lib.verify(lib.issueUserToken({...seed,userId:"registered-user"}).token).seedOwnerCredentialVerified,undefined);
});
test("owner email proof requires configured audience, issuer, expiry and verified provider email",async()=>{
 const good={sub:"owner-subject",email:ownerEmail,emailVerified:true,aud:"fixture-client",iss:"https://accounts.google.com",exp:Math.floor(Date.now()/1000)+600};
 const input={googleIdToken:"isolated-token"};
 async function check(overrides={},env={GOOGLE_OAUTH_CLIENT_ID:"fixture-client"}){
  return resolveAuthBridgeIdentity(input,{env,googleIdentityVerifier:async()=>({...good,...overrides})});
 }
 assert.equal((await check()).providerEmailVerified,true);
 for(const overrides of [{emailVerified:false},{email:null},{iss:null},{exp:null}]){
  assert.equal((await check(overrides)).providerEmailVerified,false);
 }
 assert.equal((await check({},{})).providerEmailVerified,false);
 await assert.rejects(check({aud:"wrong"}),/audience mismatch/);
 await assert.rejects(check({iss:"https://wrong.invalid"}),/issuer invalid/);
 await assert.rejects(check({exp:Math.floor(Date.now()/1000)-1}),/expired/);
});
test("signed token preserves email verification only for trusted Google claims; old tokens remain non-elevated",()=>{
 const lib=createAuthTokenLib({secret:"isolated-owner-auth-token-secret-32"});
 const {userId,...identity}=verified;
 const good=lib.verify(lib.issueUserToken({userId,...identity}).token);
 assert.equal(good.providerEmailVerified,true);
 const legacy=lib.verify(lib.issueUserToken({userId,...identity,providerEmailVerified:undefined}).token);
 assert.equal(legacy.providerEmailVerified,undefined);
 const password=lib.verify(lib.issueUserToken({userId,...identity,provider:"password"}).token);
 assert.equal(password.providerEmailVerified,undefined);
 assert.notEqual(role({AUTHZ_BOOTSTRAP_SUPER_ADMIN_EMAILS:ownerEmail},{...legacy,userId:legacy.sub}).role,"super_admin");
 const parts=lib.issueUserToken({userId,...identity,providerEmailVerified:false}).token.split(".");
 const changed=JSON.parse(Buffer.from(parts[1],"base64url").toString("utf8"));changed.providerEmailVerified=true;
 parts[1]=Buffer.from(JSON.stringify(changed)).toString("base64url");
 assert.throws(()=>lib.verify(parts.join(".")),/signature/);
});
test("HTTP verified owner role is consistent across canonical account and Council/Marketing capability; ordinary admin remains denied",async t=>{
 const settings={NODE_ENV:"test",AUTH_TOKEN_SECRET:"isolated-owner-http-secret-32-characters",GOOGLE_OAUTH_CLIENT_ID:"fixture-client",AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:"different-bootstrap-account",AUTHZ_BOOTSTRAP_SUPER_ADMIN_SUBJECTS:"",AUTHZ_BOOTSTRAP_SUPER_ADMIN_EMAILS:ownerEmail,LOGIN_SEED_EMAIL:ownerEmail,PILOT_LOGIN_PASSWORD:"isolated-owner-password",ADMIN_EMAILS:ownerEmail+","+otherEmail,AUTH_BRIDGE_ALLOW_MANUAL:"false",AUTH_BRIDGE_ALLOW_UNVERIFIED_GOOGLE:"false",DISABLE_LOGIN_FOR_PILOT:"false",RESEND_API_KEY:"",AI_BUSINESS_OS_ORGANIZATION_ID:"mufasa-fitness"};
 const previous=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));Object.assign(process.env,settings);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"owner-auth-"));
 let server;let modelCalls=0;
 t.after(async()=>{if(server){server.closeAllConnections();await new Promise(r=>server.close(r))}fs.rmSync(dir,{recursive:true,force:true});for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v}});
 const brain=createProductionCommandBrain({env:{OPENAI_API_KEY:"isolated",COMMAND_INTELLIGENCE_MODEL:"fixture",AI_BUSINESS_OS_ORGANIZATION_ID:"mufasa-fitness"},fetchImpl:async()=>{modelCalls++;throw Error("No model requests needed for authorization test")}});
 server=createApp({dataDir:dir,env:{...process.env,ENABLE_MARKETING_PREPARATION_INTAKE:"true",ENABLE_MARKETING_SCOUT_PREPARATION:"true",ENABLE_MARKETING_TIKTOK_SCOUT:"true",MARKETING_TIKTOK_VAULT_KEY:"11".repeat(32),MARKETING_TIKTOK_REDIRECT_URI:"https://example.invalid/command-center.html"},commandBrain:brain,googleIdentityVerifier:async({googleIdToken})=>({sub:googleIdToken.includes("staff")?"staff-subject":"owner-subject",email:googleIdToken.includes("staff")?otherEmail:ownerEmail,emailVerified:!googleIdToken.includes("unverified"),aud:"fixture-client",iss:"https://accounts.google.com",exp:Math.floor(Date.now()/1000)+600}),logger:{info(){},warn(){},error(){}}}).listen(0,"127.0.0.1");
 await new Promise((resolve,reject)=>{server.once("listening",resolve);server.once("error",reject)});
 async function call(route,token,body){
  const res=await fetch("http://127.0.0.1:"+server.address().port+route,{method:body?"POST":"GET",headers:{...(token?{authorization:"Bearer "+token}:{}),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});
  return {status:res.status,json:await res.json()};
 }
 async function bridge(label){const r=await call("/api/auth/bridge",null,{googleIdToken:"fixture-google-token-"+label,trustMode:"google_verified"});assert.equal(r.status,201,JSON.stringify(r.json));return r.json.data.auth.token}
 const owner=await bridge("owner"),staff=await bridge("staff"),unverified=await bridge("unverified");
 const command="/api/admin/business-os/command";
 for(const [token,expected] of [[owner,"super_admin"],[staff,"admin"],[unverified,"admin"]]){
  assert.equal((await call("/api/auth/me",token)).json.user.role,expected);
  assert.equal((await call("/api/me",token)).json.data.role,expected);
  const summary=await call(command,token);assert.equal(summary.status,200);
  assert.equal(summary.json.data.councilSessionsAvailable,expected==="super_admin");
  assert.equal(summary.json.data.preparationIntakeAvailable,expected==="super_admin");
  assert.equal(summary.json.data.tiktokScoutAvailable,expected==="super_admin");
  const tt=await call(command+"/tiktok",token);
  assert.equal(tt.status,expected==="super_admin"?200:403);
  if(expected==="super_admin"){assert.equal(tt.json.data.status,"NOT_CONNECTED");assert.equal(tt.json.data.executionAuthorized,false)}
  assert.equal((await call(command+"/tiktok/begin",token,{})).status,403);
  assert.equal((await call(command+"/tiktok/research",token,{})).status,403);
  assert.equal((await call(command+"/council",token)).status,expected==="super_admin"?200:403);
 }
 assert.equal((await call(command+"/intelligence",staff,{question:"Convene the entire Council",mode:"EXECUTIVE",conversationId:"denied"})).status,403);
 assert.equal((await call(command+"/council",null)).status,401);
 assert.equal((await call(command+"/tiktok",null)).status,401);
 const seed=await call("/api/auth/login",null,{email:ownerEmail,password:settings.PILOT_LOGIN_PASSWORD});assert.equal(seed.status,200);
 assert.equal(seed.json.user.role,"super_admin");assert.equal((await call("/api/auth/me",seed.json.token)).json.user.role,"super_admin");
 assert.equal((await call(command,seed.json.token)).json.data.councilSessionsAvailable,true);
 assert.equal((await call(command+"/council",seed.json.token)).status,200);
 const rejectedSeed=await call("/api/auth/login",null,{email:ownerEmail,password:"incorrect-password"});assert.equal(rejectedSeed.status,401);
 const registered=await call("/api/auth/register",null,{name:"Ordinary account",email:"ordinary@example.invalid",password:"isolated-registration-password"});assert.equal(registered.status,200);assert.equal((await call("/api/me",registered.json.token)).json.data.role,"user");
 assert.equal((await call(command+"/council",registered.json.token)).status,403);
 assert.equal(modelCalls,0);
});
