"use strict";
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {capture} = require("../test/fixtures/mi-side-capture");
const {importReport} = require("../public/motion/movement-analysis-report");

const credentials = {email:"mi-test@example.invalid",password:"isolated-mi-test-password"};
Object.assign(process.env,{
  NODE_ENV:"test", MEMBERSHIP_GATE_TEST_ENFORCED:"true", AUTH_TOKEN_SECRET:"mi-browser-test-only",
  RESEND_API_KEY:"", ENABLE_MOTION_LAB:"true", AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:"pilot_admin",
  LOGIN_SEED_EMAIL:credentials.email, PILOT_LOGIN_PASSWORD:credentials.password
});
const {createWorldBridgeApp} = require("../world-bridge-server");

async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"mi-browser-"));
  const server=createWorldBridgeApp({dataDir:dir}).listen(0,"127.0.0.1");
  let browser;
  try{
    await new Promise(resolve=>server.once("listening",resolve));
    const base="http://127.0.0.1:"+server.address().port;
    browser=await chromium.launch({headless:true});
    const context=await browser.newContext({serviceWorkers:"block"});
    await context.route("**/*",route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
    const assets=["pose-observation-v2","recorded-movement-analysis","movement-analysis-report","motion-lab-movement-import"]
      .map(name=>base+"/dev/motion-lab-assets/"+name+".js");
    for(const asset of assets)assert.ok([401,403].includes((await context.request.get(asset)).status()),asset);
    const login=await context.request.post(base+"/api/auth/login",{data:credentials});
    assert.ok(login.ok(),await login.text());
    const {token}=await login.json();
    const headers={Authorization:"Bearer "+token};
    assert.ok((await context.request.post(base+"/api/me/trial-access/accept",{headers,data:{accepted:true}})).ok());
    assert.equal((await context.request.post(base+"/api/dev/motion-lab/session",{headers})).status(),201);
    const page=await context.newPage();
    const received=new Set();
    page.on("response",res=>{if(res.ok())received.add(res.url());});
    await page.addInitScript(()=>{
      window.cameraRequests=0;
      navigator.mediaDevices.getUserMedia=async()=>{window.cameraRequests++;throw Error("Unexpected camera request");};
    });
    await page.goto(base+"/dev/motion-lab#miOfflineImport",{waitUntil:"domcontentloaded"});
    for(const asset of assets)assert.ok(received.has(asset),asset);
    const file=page.locator("#miImportFile");
    const analyze=async text=>{
      await file.setInputFiles({name:"local.json",mimeType:"application/json",buffer:Buffer.from(text)});
      await page.locator("#miAnalyze").click();
      await page.waitForFunction(()=>!document.querySelector("#miAnalyze").disabled);
    };
    const input=JSON.stringify(capture({sides:["right"]}));
    const expected=importReport(input);
    assert.equal(expected.status,"matched");
    await analyze(input);
    assert.deepEqual(JSON.parse(await page.locator("#miReport").inputValue()),expected);
    await analyze("{");
    assert.match(await page.locator("#miStatus").textContent(),/invalid_json/);
    assert.ok(await page.locator("#miDownload").isDisabled());
    await analyze(input);
    const [download]=await Promise.all([page.waitForEvent("download"),page.locator("#miDownload").click()]);
    assert.deepEqual(JSON.parse(fs.readFileSync(await download.path(),"utf8")),expected);
    await page.locator("#miReset").click();
    assert.equal(await file.inputValue(),"");
    assert.ok(await page.locator("#miDownload").isDisabled());
    assert.equal(await page.evaluate(()=>window.cameraRequests),0);
    console.log("PASS authenticated assets, import, malformed recovery, download, reset and offline camera isolation");
  }finally{
    await browser?.close();
    await new Promise(resolve=>server.close(resolve));
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
