"use strict";
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {capture} = require("../test/fixtures/mi-side-capture");
const {importReport} = require("../public/motion/movement-analysis-report");
const {MI_PRIVATE_MOTION_FILES} = require("../src/config/miPrivateAssets");

const credentials = {email:"mi-test@example.invalid",password:"isolated-mi-test-password"};
Object.assign(process.env,{
  NODE_ENV:"test", MEMBERSHIP_GATE_TEST_ENFORCED:"true", AUTH_TOKEN_SECRET:"mi-browser-test-only",
  RESEND_API_KEY:"", ENABLE_MOTION_LAB:"true", ENABLE_MOVEMENT_INTELLIGENCE:"true", MOVEMENT_INTELLIGENCE_OWNER_USER_ID:"pilot_admin", AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:"pilot_admin",
  LOGIN_SEED_EMAIL:credentials.email, PILOT_LOGIN_PASSWORD:credentials.password
});
const {createWorldBridgeApp} = require("../world-bridge-server");

async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"mi-browser-"));
  const alternate=createWorldBridgeApp({dataDir:path.join(dir,"non-owner"),env:{...process.env,
    MOVEMENT_INTELLIGENCE_OWNER_USER_ID:"different-owner"}}).listen(0,"127.0.0.1");
  const disabled=createWorldBridgeApp({dataDir:path.join(dir,"disabled"),env:{...process.env,
    ENABLE_MOVEMENT_INTELLIGENCE:"false"}}).listen(0,"127.0.0.1");
  const server=createWorldBridgeApp({dataDir:path.join(dir,"owner")}).listen(0,"127.0.0.1");
  let browser;
  try{
    await new Promise(resolve=>server.once("listening",resolve));
    const base="http://127.0.0.1:"+server.address().port;
    browser=await chromium.launch({headless:true});
    const context=await browser.newContext({serviceWorkers:"block"});
    await context.route("**/*",route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
    const assets=["pose-observation-v2","recorded-movement-analysis","movement-analysis-report","motion-lab-movement-import"]
      .map(name=>base+"/dev/movement-intelligence/assets/"+name+".js");
    const ui="/dev/movement-intelligence", api="/api/dev/movement-intelligence/sessions";
    const staticAliases=MI_PRIVATE_MOTION_FILES.flatMap(name=>[
      "/motion/"+name, "/motion//"+name, "/motion%2F"+name,
      "/motion/%"+name.charCodeAt(0).toString(16)+name.slice(1),
      "/motion/sub/%2e%2e/"+name
    ]);
    async function checkStaticAliases(request,origin){
      for(const route of staticAliases){
        for(const method of ["GET","HEAD"]){
          const response=await request.fetch(origin+route,{method});
          assert.equal(response.status(),404,method+" "+route);
        }
      }
      assert.equal((await request.get(origin+"/motion/pose-observation-v2.js")).status(),200);
    }
    for(const url of [...assets,base+ui+"/assets/workspace.css",base+ui,base+api])assert.equal((await context.request.get(url)).status(),404,url);
    await checkStaticAliases(context.request,base);
    for (const app of [alternate,disabled]) {
      const origin="http://127.0.0.1:"+app.address().port;
      const other=await browser.newContext();
      const login=await other.request.post(origin+"/api/auth/login",{data:credentials});
      assert.ok(login.ok(),await login.text());
      const {token}=await login.json();
      const headers={Authorization:"Bearer "+token};
      assert.ok((await other.request.post(origin+"/api/me/trial-access/accept",{headers,data:{accepted:true}})).ok());
      assert.equal((await other.request.post(origin+"/api/dev/motion-lab/session",{headers})).status(),201);
      const ordinaryLab=await other.request.get(origin+"/dev/motion-lab");
      assert.equal(ordinaryLab.status(),200);
      assert.doesNotMatch(await ordinaryLab.text(),/Open private Movement Intelligence/);
      for(const url of [ui,api,api+"/missing",ui+"/assets/history.js",ui+"/assets/workspace.css", ...MI_PRIVATE_MOTION_FILES.flatMap(name=>[ui+"/assets/"+name,"/dev/motion-lab-assets/"+name])])
        assert.equal((await other.request.get(origin+url)).status(),404,url);
      await checkStaticAliases(other.request,origin);
      for(const [method,route] of [["POST",api],["PUT",api+"/missing/feedback"],["DELETE",api+"/missing"]])
        assert.equal((await other.request.fetch(origin+route,{method,data:{}})).status(),404);
      await other.close();
    }
    const login=await context.request.post(base+"/api/auth/login",{data:credentials});
    assert.ok(login.ok(),await login.text());
    const {token}=await login.json();
    const headers={Authorization:"Bearer "+token};
    assert.ok((await context.request.post(base+"/api/me/trial-access/accept",{headers,data:{accepted:true}})).ok());
    assert.equal((await context.request.post(base+"/api/dev/motion-lab/session",{headers})).status(),201);
    await checkStaticAliases(context.request,base);
    for(const name of MI_PRIVATE_MOTION_FILES){
      assert.equal((await context.request.get(base+ui+"/assets/"+name)).status(),200,name);
      assert.equal((await context.request.get(base+"/dev/motion-lab-assets/"+name)).status(),404,name);
    }
    const diagnosticPayload={report:{status:"matched"}};
    assert.equal((await context.request.post(base+api,{data:diagnosticPayload})).status(),403);
    assert.equal((await context.request.post(base+api,{
      data:diagnosticPayload,headers:{"Sec-Fetch-Site":"cross-site","X-MI-Request":"1"}
    })).status(),403);
    assert.equal((await context.request.post(base+api,{
      data:{report:{status:"matched"},rawRecording:"x".repeat(100000)},
      headers:{"Sec-Fetch-Site":"same-origin","X-MI-Request":"1"}
    })).status(),413);
    const lab=await context.request.get(base+"/dev/motion-lab");
    assert.match(await lab.text(),/Open private Movement Intelligence/);
    const page=await context.newPage();
    const received=new Set();
    page.on("response",res=>{if(res.ok())received.add(res.url());});
    await page.addInitScript(()=>{
      window.cameraRequests=0;
      navigator.mediaDevices.getUserMedia=async()=>{window.cameraRequests++;throw Error("Unexpected camera request");};
    });
    await page.setViewportSize({width:390,height:844});
    await page.goto(base+ui,{waitUntil:"domcontentloaded"});
    assert.equal((await context.request.get(base+ui+"/assets/workspace.css")).status(),200);
    assert.ok(await page.locator("#miCapture").isVisible());
    assert.ok(await page.locator("#miOfflineImport").isVisible());
    assert.equal(await page.locator("#miDiagnostics").getAttribute("open"),null);
    assert.equal(await page.locator("#miRawReport").getAttribute("open"),null);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),"mobile workspace must not scroll horizontally");
    for(const asset of assets)assert.ok(received.has(asset),asset);
    const file=page.locator("#miImportFile");
    const analyze=async text=>{
      const prior=await page.locator("#miHistoryStatus").textContent();
      await file.setInputFiles({name:"local.json",mimeType:"application/json",buffer:Buffer.from(text)});
      await page.locator("#miAnalyze").click();
      await page.waitForFunction(()=>!document.querySelector("#miAnalyze").disabled);
      await page.waitForFunction(previous=>{const text=document.querySelector("#miHistoryStatus").textContent;return text!==previous&&text.startsWith("Saved diagnostic");},prior);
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
    const entries=await (await context.request.get(base+api)).json();
    assert.equal(entries.length,3);
    assert.equal(new Set(entries.map(item=>item.id)).size,3);
    const id=entries.find(item=>item.status==="matched").id;
    await page.locator("#miDiagnostics > summary").click();
    await page.locator("#miSessions").selectOption(id);
    await page.locator("#miFeedback").selectOption("agrees_with_take");
    await page.locator("#miSaveFeedback").click();
    await page.waitForFunction(()=>document.querySelector("#miHistoryStatus").textContent.startsWith("Feedback saved"));
    const [diagnostic]=await Promise.all([page.waitForEvent("download"),page.locator("#miExportDiagnostic").click()]);
    const saved=JSON.parse(fs.readFileSync(await diagnostic.path(),"utf8"));
    assert.equal(saved.id,id);
    assert.equal(saved.feedback.value,"agrees_with_take");
    assert.equal(saved.report.observationQuality.length,17);
    assert.doesNotMatch(JSON.stringify(saved),/recordingId|left_ankle|sourceTimestamp|rawVideo|token/);
    page.once("dialog",dialog=>dialog.accept());
    await page.locator("#miDeleteDiagnostic").click();
    await page.waitForFunction(()=>document.querySelector("#miHistoryStatus").textContent==="Diagnostic deleted.");
    assert.equal((await context.request.get(base+api+"/"+id)).status(),404);
    await page.locator("#miReset").click();
    assert.equal(await file.inputValue(),"");
    assert.ok(await page.locator("#miDownload").isDisabled());
    assert.equal(await page.evaluate(()=>window.cameraRequests),0);
    console.log("PASS authenticated assets, import, malformed recovery, download, reset, offline camera isolation, owner-only history, feedback, export and deletion");
  }finally{
    await browser?.close();
    await Promise.all([server,alternate,disabled].map(app=>new Promise(resolve=>app.close(resolve))));
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
