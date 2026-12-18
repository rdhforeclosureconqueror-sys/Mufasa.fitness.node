"use strict";
// Real Chromium DOM with controlled API fixtures; no production requests or credentials.
const {chromium}=require("playwright");
const assert=require("node:assert/strict"),path=require("node:path");
const marker='<img src=x onerror="window.injected=true">';
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage();
  await page.route("**/*",r=>r.abort());
  await page.setContent('<p id="status"></p><table><tbody id="rows"></tbody></table>');
  await page.evaluate(marker=>{window.AuthNavigation={requireUser:async()=>({ok:true})};window.AuthStateRuntime={getAuthToken:()=>"fixture"};window.MaatApiClient={request:async()=>({ok:true,payload:{data:[{event:marker,name:marker,email:marker,before:marker,createdAt:0,after:{response:marker}}]}})}},marker);
  await page.addScriptTag({path:path.join(__dirname,"../public/admin-event-checkins.js")});
  await page.waitForFunction(()=>document.querySelectorAll("#rows td").length===6);
  assert.equal(await page.locator("#rows td").first().textContent(),marker);
  assert.equal(await page.locator("#rows img").count(),0);
  assert.equal(await page.locator("#rows td").last().textContent(),"Complete");
  await page.reload();
  await page.setContent('<p id="status"></p><table><tbody id="rows"></tbody></table>');
  await page.evaluate(()=>{window.AuthNavigation={requireUser:async()=>({ok:false,reason:"fixture denial"})};window.MaatApiClient={request:async()=>{window.requested=true}}});
  await page.addScriptTag({path:path.join(__dirname,"../public/admin-event-checkins.js")});
  await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Sign in required"));
  assert.equal(await page.locator("#rows tr").count(),0);
  assert.equal(await page.evaluate(()=>Boolean(window.requested)),false);
  console.log("PASS Chromium event check-in literal rendering and denied UI");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
