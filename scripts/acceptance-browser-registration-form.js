"use strict";
// Real customer-facing registration DOM automation on a disposable local server.
// This is not production E2E; no real customer data, messages, or payments.
const {chromium}=require("playwright");
const {createApp}=require("../server");
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto");
const keys=["AUTH_TOKEN_SECRET","PILOT_LOGIN_PASSWORD","LOGIN_SEED_EMAIL","AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS"];
const prior=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
Object.assign(process.env,{NODE_ENV:"test",AUTH_TOKEN_SECRET:"acceptance-dom-registration-secret-32-characters",PILOT_LOGIN_PASSWORD:"isolated-dom-admin-password",LOGIN_SEED_EMAIL:"isolated-dom-admin@example.invalid",AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:"pilot_admin"});
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"milele-dom-registration-"));
let server,browser,firstFailure=null;
const checks=[];
(async()=>{
 try{
  server=createApp({dataDir:dir}).listen(0,"127.0.0.1");
  await new Promise((resolve,reject)=>{server.once("listening",resolve);server.once("error",reject)});
  browser=await chromium.launch({headless:true});
  const base="http://127.0.0.1:"+server.address().port;
  const page=await browser.newPage({serviceWorkers:"block"});
  // Residential wellness reads MAAT_BACKEND_ORIGIN directly and does not load runtime-config.js.
  // Seed the isolated API origin on every new document before application scripts execute.
  await page.addInitScript(origin=>{window.MAAT_BACKEND_ORIGIN=origin;},base);
  // Keep browser registration local: production runtime config points at Render.
  await page.route("**/runtime-config.js*",async route=>{
   const response=await route.fetch();
   const body=(await response.text()).replace("https://mufasa-fitness-node.onrender.com",base);
   await route.fulfill({response,body,contentType:"application/javascript"});
  });
  const email="dom-"+crypto.randomBytes(12).toString("hex")+"@example.invalid";
  const password=crypto.randomBytes(24).toString("hex");
  async function step(id,fn){try{await fn();checks.push({id,status:"PASS_BROWSER_DOM"});}catch(error){firstFailure={id,reason:String(error.message).slice(0,260)};checks.push({id,status:"FAIL",reason:firstFailure.reason});throw error;}}
  await step("open-registration",async()=>{await page.goto(base+"/login.html?mode=register&returnTo=%2Ffree-run-club.html&utm_source=tiktok&utm_medium=social&utm_campaign=chakra_series",{waitUntil:"domcontentloaded"});await assert.doesNotReject(()=>page.locator("#name").waitFor({state:"visible",timeout:8000}));assert.equal(await page.locator("#title").innerText(),"Create Account");});
  await step("fill-registration-form",async()=>{await page.locator("#name").fill("Isolated DOM Member");await page.locator("#email").fill(email);await page.locator("#password").fill(password);});
  await step("submit-registration-form",async()=>{await page.locator("#submit").click();try{await page.waitForURL(url=>url.pathname==="/free-run-club.html",{timeout:15000});}catch(error){const evidence=await page.evaluate(()=>({path:location.pathname,status:document.querySelector("#status")?.textContent,diagnostic:window.__MAAT_LOGIN_DIAGNOSTIC__||null,endpoint:window.MaatApiClient?.resolve?.("/api/auth/register")||null}));throw Error("Registration did not navigate: "+JSON.stringify(evidence)+"; "+error.message);}});
  let customerId;
  await step("verify-authenticated-session",async()=>{await page.goto(base+"/login.html",{waitUntil:"domcontentloaded"});await page.waitForFunction(()=>Boolean(window.AuthStateRuntime?.getAuthToken?.()),{timeout:8000});const result=await page.evaluate(async()=>{const token=window.AuthStateRuntime?.getAuthToken?.();if(!token)return {status:0};const response=await fetch("/api/auth/me",{headers:{authorization:"Bearer "+token}});return {status:response.status,payload:await response.json()};});assert.equal(result.status,200,JSON.stringify(result));assert.equal(result.payload.user.email,email);customerId=result.payload.user.id;assert.ok(customerId);});
  await step("verify-run-club-entry-context",async()=>{
   const result=await page.evaluate(async()=>{
    const token=window.AuthStateRuntime?.getAuthToken?.();
    const response=await fetch("/api/auth/me",{headers:{authorization:"Bearer "+token}});
    return {status:response.status,payload:await response.json()};
   });
   assert.equal(result.status,200,JSON.stringify(result));
   assert.equal(result.payload.user.accessTier,"free_run_club",JSON.stringify(result.payload));
  });
  await step("open-wellness-consent",async()=>{await page.goto(base+"/residential-wellness.html",{waitUntil:"domcontentloaded"});await page.locator("#wellnessForm").waitFor({state:"visible",timeout:8000});});
  await step("submit-wellness-consent",async()=>{await page.locator('[name="interest"][value="yoga"]').check();await page.locator("#communicationConsent").check();await page.locator("#communityInviteConsent").check();await page.locator("#submit").click();try{await page.locator("#success").waitFor({state:"visible",timeout:10000});}catch(error){const evidence=await page.evaluate(()=>({url:location.href,status:document.querySelector("#status")?.textContent,authenticated:Boolean(window.AuthStateRuntime?.getAuthToken?.()),apiOrigin:window.MAAT_BACKEND_ORIGIN,formPresent:Boolean(document.querySelector("#wellnessForm"))}));throw Error("Wellness form failed: "+JSON.stringify(evidence)+"; "+error.message);}assert.match(await page.locator("#summary").innerText(),/Yoga/);});
  await step("open-private-session-form",async()=>{
   await page.goto(base+"/private-sessions.html?source=community",{waitUntil:"domcontentloaded"});
   await page.locator("#quoteForm").waitFor({state:"visible",timeout:12000});
  });
  await step("submit-private-session-request",async()=>{
   await page.locator('input[name="services"][value="yoga"]').check();
   await page.locator('[name="locationPreference"]').selectOption("outside");
   await page.locator('[name="sessionsPerWeek"]').selectOption("1");
   await page.locator('[name="paymentPreference"]').selectOption("per_session");
   await page.locator('[name="budgetRange"]').selectOption("under_200");
   await page.locator('[name="preferredSchedule"]').fill("Saturday morning");
   await page.locator("#submitQuote").click();
   try{await page.waitForURL(url=>url.pathname==="/community-trial-offer.html",{timeout:12000,waitUntil:"domcontentloaded"});}catch(error){const evidence=await page.evaluate(()=>({url:location.href,status:document.querySelector("#status")?.textContent,formVisible:!document.querySelector("#quoteForm")?.hidden,apiOrigin:window.MAAT_BACKEND_ORIGIN}));throw Error("Private session did not reach trial: "+JSON.stringify(evidence)+"; "+error.message);}
   const result=await page.evaluate(async()=>{
    const token=window.AuthStateRuntime?.getAuthToken?.();
    const response=await fetch("/api/me/private-coaching/quote",{headers:{authorization:"Bearer "+token}});
    return {status:response.status,payload:await response.json()};
   });
   assert.equal(result.status,200,JSON.stringify(result));
   assert.ok(JSON.stringify(result.payload).includes("yoga"),JSON.stringify(result.payload));
  });
  await step("activate-seven-day-trial",async()=>{
   await page.locator("#agree").check();
   await page.locator("#accept").click();
   await page.waitForURL(url=>url.pathname==="/community-hub.html"&&url.searchParams.get("trial")==="accepted",{timeout:15000});
  });
  let eventId;
  await step("seed-isolated-confirmed-event",async()=>{
   const result=await page.evaluate(async()=>{
    const call=async(url,method,token,body)=>{const response=await fetch(url,{method,headers:{authorization:"Bearer "+token,...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});return {status:response.status,data:await response.json()};};
    const login=await call("/api/auth/login","POST","",{email:"isolated-dom-admin@example.invalid",password:"isolated-dom-admin-password"});
    if(login.status!==200)throw Error("isolated admin login "+JSON.stringify(login));
    const startAt=new Date(Date.now()+7*24*60*60*1000);
    const endAt=new Date(startAt.getTime()+60*60*1000);
    const created=await call("/api/admin/community/events","POST",login.data.token,{title:"Isolated DOM Yoga RSVP",location:"Test Park",type:"yoga",capacity:3,startAt:startAt.toISOString(),endAt:endAt.toISOString()});
    if(created.status!==201)throw Error("isolated event create "+JSON.stringify(created));
    const id=created.data.data.event.eventId;
    const published=await call("/api/admin/community/events/"+id,"PATCH",login.data.token,{status:"confirmed"});
    if(published.status!==200)throw Error("isolated event publish "+JSON.stringify(published));
    return id;
   });
   eventId=result;assert.ok(eventId);
  });
  await step("open-community-event",async()=>{await page.goto(base+"/community-hub.html",{waitUntil:"domcontentloaded"});await page.locator('[data-rsvp="'+eventId+'"]').waitFor({state:"visible",timeout:12000});});
  await step("click-real-rsvp-button",async()=>{await page.locator('[data-rsvp="'+eventId+'"]').click();await page.locator('[data-rsvp="'+eventId+'"][data-going="true"]').waitFor({state:"visible",timeout:12000});assert.match(await page.locator('[data-rsvp="'+eventId+'"]').innerText(),/Cancel RSVP/);});
  const adminPage=await browser.newPage({serviceWorkers:"block"});
  await adminPage.addInitScript(origin=>{window.MAAT_BACKEND_ORIGIN=origin;},base);
  await adminPage.route("**/runtime-config.js*",async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace("https://mufasa-fitness-node.onrender.com",base),contentType:"application/javascript"});});
  await step("admin-login-real-form",async()=>{await adminPage.goto(base+"/login.html",{waitUntil:"domcontentloaded"});await adminPage.locator("#email").fill("isolated-dom-admin@example.invalid");await adminPage.locator("#password").fill("isolated-dom-admin-password");await adminPage.locator("#submit").click();await adminPage.waitForFunction(()=>Boolean(window.AuthStateRuntime?.getAuthToken?.()),null,{timeout:12000});await adminPage.waitForURL(url=>url.pathname==="/dashboard.html",{timeout:12000});});
  await step("crm-readback-after-real-registration",async()=>{
   const result=await adminPage.evaluate(async memberEmail=>{
    const token=window.AuthStateRuntime?.getAuthToken?.();
    const response=await fetch("/api/admin/members?search="+encodeURIComponent(memberEmail),{headers:{authorization:"Bearer "+token}});
    return {status:response.status,payload:await response.json()};
   },email);
   assert.equal(result.status,200,JSON.stringify(result));
   assert.ok(result.payload.data?.members?.some(member=>member.userId===customerId&&member.acquisition?.utm_source==="tiktok"&&member.acquisition?.utm_medium==="social"&&member.acquisition?.utm_campaign==="chakra_series"),JSON.stringify(result.payload));
  });
  await step("open-admin-attendance",async()=>{await adminPage.goto(base+"/event-studio.html",{waitUntil:"domcontentloaded"});await adminPage.locator('[data-attendance="'+eventId+'"]').waitFor({state:"visible",timeout:12000});});
  await step("check-in-through-real-admin-control",async()=>{
   const dialogs=[];const checkInRequests=[];adminPage.on("response",async response=>{if(response.request().method()!=="POST"||!response.url().includes("/attendance/")||!response.url().endsWith("/check-in"))return;let body="";try{body=(await response.text()).slice(0,500);}catch(error){body="response body unavailable: "+String(error.message);}checkInRequests.push({status:response.status(),url:new URL(response.url()).pathname,body});});adminPage.on("requestfailed",request=>{if(request.method()==="POST"&&request.url().endsWith("/check-in"))checkInRequests.push({transportFailure:request.failure()?.errorText||"unknown",url:new URL(request.url()).pathname});});adminPage.on("dialog",async dialog=>{dialogs.push({type:dialog.type(),message:dialog.message()});if(dialog.type()==="prompt")await dialog.accept("1");else await dialog.accept();});
   // Native prompt/confirm handling is asynchronous. Observe the actual successful
   // write and final alert before reading persistence, rather than racing the dialogs.
   const posted=adminPage.waitForResponse(response=>response.request().method()==="POST"&&response.url().includes("/attendance/")&&response.url().endsWith("/check-in"),{timeout:12000});
   const finalDialog=adminPage.waitForEvent("dialog",{predicate:dialog=>dialog.type()==="alert",timeout:12000});
   const [checkInResponse]=await Promise.all([posted,finalDialog,adminPage.locator('[data-attendance="'+eventId+'"]').click()]);
   assert.equal(checkInResponse.status(),200,"Check-in must succeed before persistence verification");
   await adminPage.waitForFunction(async id=>{const token=window.AuthStateRuntime?.getAuthToken?.();if(!token)return false;const response=await fetch("/api/admin/community/events/"+encodeURIComponent(id)+"/attendance",{headers:{authorization:"Bearer "+token}});if(!response.ok)return false;const payload=await response.json();return Boolean(payload.data?.attendees?.some(a=>a.checkedInAt));},eventId,{timeout:12000});
   const receipt=await adminPage.evaluate(async id=>{const token=window.AuthStateRuntime?.getAuthToken?.();const response=await fetch("/api/admin/community/events/"+encodeURIComponent(id)+"/attendance",{headers:{authorization:"Bearer "+token}});return {status:response.status,data:await response.json()};},eventId);
   assert.equal(receipt.status,200,JSON.stringify(receipt));
   assert.ok(receipt.data.data.attendees.some(a=>a.checkedInAt),JSON.stringify({attendees:receipt.data.data.attendees,dialogs,checkInRequests,formStatus:await adminPage.locator("#formStatus").innerText(),guestEndpoint:await adminPage.evaluate(async id=>{const token=window.AuthStateRuntime?.getAuthToken?.();const response=await fetch("/api/admin/community/events/"+id+"/guest-attendance",{headers:{authorization:"Bearer "+token}});return {status:response.status,body:await response.text()};},eventId)}));
   assert.ok(dialogs.some(d=>d.type==="prompt")&&dialogs.some(d=>d.type==="confirm")&&dialogs.some(d=>d.type==="alert"),JSON.stringify(dialogs));
  });
 }catch(error){firstFailure=firstFailure||{id:"setup",reason:String(error.message).slice(0,260)}}
 finally{
  if(browser)await browser.close();
  if(server?.listening)await new Promise(resolve=>server.close(()=>resolve()));
  fs.rmSync(dir,{recursive:true,force:true});
  for(const [key,value] of Object.entries(prior)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
 }
 const cleanupVerified=!fs.existsSync(dir);
 console.log(JSON.stringify({mode:"ISOLATED_CHROMIUM_REAL_REGISTRATION_FORM",passed:!firstFailure&&cleanupVerified,firstFailure,checks,cleanupVerified,fullCustomerJourneyCertified:false,productionBrowserCertified:false},null,2));
 if(firstFailure||!cleanupVerified)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1});
