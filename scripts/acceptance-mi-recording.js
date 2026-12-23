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
    for(const url of [...assets,base+ui+"/assets/workspace.css",base+ui+"/assets/capture.js",base+ui+"/assets/library.js",base+ui+"/assets/video-evidence.js",base+ui+"/assets/video-ingestion.js",base+ui+"/assets/recorded-reconstruction.js",base+ui+"/assets/universal-browser.js",base+ui,base+api])assert.equal((await context.request.get(url)).status(),404,url);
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
      for(const url of [ui,api,api+"/missing",ui+"/assets/history.js",ui+"/assets/workspace.css",ui+"/assets/capture.js",ui+"/assets/library.js",ui+"/assets/video-evidence.js",ui+"/assets/video-ingestion.js",ui+"/assets/recorded-reconstruction.js",ui+"/assets/universal-browser.js", ...MI_PRIVATE_MOTION_FILES.flatMap(name=>[ui+"/assets/"+name,"/dev/motion-lab-assets/"+name])])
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
    // Exercise the real ticket launcher and fixed destination, not a mocked session.
    const launchContext=await browser.newContext({serviceWorkers:"block"});
    await launchContext.route("**/*",route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
    const ticketResponse=await launchContext.request.post(base+"/api/dev/motion-lab/ticket",{headers});
    assert.ok(ticketResponse.ok(),await ticketResponse.text());
    const {data:launchData}=await ticketResponse.json();
    const launchPage=await launchContext.newPage();
    await launchPage.goto(base+"/dev/motion-lab-launch?destination=movement-intelligence#ticket="+launchData.ticket);
    await launchPage.waitForURL(base+ui);
    assert.ok(await launchPage.locator("#miCapture").isVisible());
    assert.equal(new URL(launchPage.url()).hash,"");
    await launchContext.close();
    console.log("PASS Chromium one-time ticket handoff to owner Movement Intelligence");
    // Real distribution bundles, no synthetic tf or poseDetection globals.
    // Serve pinned npm bytes at the exact production CDN URLs to exercise the
    // production document CSP deterministically without external CDN outages.
    const bundleContext=await browser.newContext({serviceWorkers:"block"});
    const bundlePage=await bundleContext.newPage();
    const tfUrl="https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.14.0/dist/tf.es2017.min.js";
    const poseUrl="https://cdn.jsdelivr.net/npm/@tensorflow-models/pose-detection@2.1.3/dist/pose-detection.min.js";
    const bundlePaths=new Map([
      [tfUrl,path.join(path.dirname(require.resolve("@tensorflow/tfjs/package.json")),"dist","tf.es2017.min.js")],
      [poseUrl,path.join(path.dirname(require.resolve("@tensorflow-models/pose-detection/package.json")),"dist","pose-detection.min.js")]
    ]);
    const loadedBundles=new Set(),pageErrors=[];
    bundlePage.on("pageerror",error=>pageErrors.push(error.message));
    await bundleContext.route("**/*",route=>{
      const url=route.request().url();
      if(bundlePaths.has(url)){loadedBundles.add(url);return route.fulfill({path:bundlePaths.get(url),contentType:"application/javascript",headers:{"access-control-allow-origin":"*"}});}
      return new URL(url).origin===base?route.continue():route.abort();
    });
    assert.equal((await bundleContext.request.post(base+"/api/dev/motion-lab/session",{headers})).status(),201);
    const bundleResponse=await bundlePage.goto(base+ui);
    assert.ok(bundleResponse.ok());
    const csp=bundleResponse.headers()["content-security-policy"];
    assert.ok(csp.includes(tfUrl));
    assert.doesNotMatch(csp,/'unsafe-eval'/);
    const actual=await bundlePage.evaluate(async()=>{
      await window.__ensurePoseRuntime();
      const tf=window.tf;
      if(!await tf.setBackend("cpu"))throw Error("CPU backend unavailable");
      await tf.ready();
      const scalar=tf.scalar(3);
      try{return {version:tf.version.tfjs,scalar:(await scalar.data())[0],detector:typeof window.poseDetection.createDetector,backend:tf.getBackend()};}
      finally{scalar.dispose();}
    });
    assert.deepEqual(actual,{version:"4.14.0",scalar:3,detector:"function",backend:"cpu"});
    assert.deepEqual([...loadedBundles].sort(),[tfUrl,poseUrl].sort());
    assert.deepEqual(pageErrors,[]);
    await bundleContext.close();
    console.log("PASS real pinned TensorFlow and pose-detection bundles execute under production MI CSP; CPU tensor probe");

    // Test the real directory rendering against controlled, verified-admin API responses.
    const directoryContext=await browser.newContext({serviceWorkers:"block"});
    const directoryPage=await directoryContext.newPage();
    const directoryMarkup='<body data-workspace-page="admin"><p id="workspace-status"></p><button id="workspace-retry"></button><div id="admin-directory"><select id="admin-category"></select><input id="admin-search"><div id="admin-count"></div><div id="admin-tools"></div></div><script src="/workspace-navigation.js"></script></body>';
    let directoryState="owner_mismatch";
    await directoryPage.addInitScript(()=>{
      window.AuthStateRuntime={getCanonicalAuthState:()=>({isAuthenticated:true,token:"fixture",user:{id:"fixture-owner-id",role:"admin"}}),whenReady:async()=>{}};
      window.MaatApiClient={origin:()=>location.origin};
    });
    await directoryContext.route(base+"/mi-directory-test",route=>route.fulfill({contentType:"text/html",body:directoryMarkup}));
    await directoryContext.route(base+"/api/admin/workspace",route=>route.fulfill({json:{ok:true,data:{userId:"fixture-owner-id",role:"admin",movementIntelligenceStatus:directoryState,tools:directoryState==="available"?[{id:"movement-intelligence",label:"Movement Intelligence",href:"/dev/movement-intelligence",action:"launch-movement-intelligence",category:"Diagnostics and labs",description:"Private workspace"}]:[]}}}));
    for(const [value,expected] of [["owner_mismatch","does not match"],["disabled","disabled"],["owner_not_configured","missing or invalid"],["available","authorization verified"],[undefined,"diagnostic unavailable"]]){
      directoryState=value;
      await directoryPage.goto(base+"/mi-directory-test");
      await directoryPage.locator("#mi-access-status").waitFor();
      assert.ok((await directoryPage.locator("#mi-access-status").textContent()).includes(expected));
      assert.ok((await directoryPage.locator("#mi-access-status").textContent()).includes("fixture-owner-id"));
      assert.equal(await directoryPage.locator("[data-movement-intelligence]").count(),value==="available"?1:0);
    }
    await directoryContext.close();
    console.log("PASS Chromium admin directory diagnostic rendering with controlled API responses");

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
    page.on("response",res=>{if(res.ok()){const u=new URL(res.url());received.add(u.origin+u.pathname);}});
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
    assert.match(await page.locator("#miStatus").textContent(),/Required joint confidence: 75%/);
    await page.locator("#miCalibration > summary").click();
    await page.locator("#miCalibrate").click();
    await page.waitForFunction(()=>document.querySelector("#miCalibrationResult").textContent.includes("EXPERIMENTAL ONLY"));
    assert.match(await page.locator("#miCalibrationResult").textContent(),/75% minimum confidence/);
    const [calibrationDownload]=await Promise.all([page.waitForEvent("download"),page.locator("#miCalibrationExport").click()]);
    const calibration=JSON.parse(fs.readFileSync(await calibrationDownload.path(),"utf8"));
    assert.equal(calibration.officialScoring,false);
    assert.equal(calibration.animationEligible,false);
    assert.deepEqual(calibration.trials.map(t=>t.minimumLandmarkConfidence),[.35,.45,.55,.65,.75]);
    assert.equal((await (await context.request.get(base+api)).json()).length,1);
    assert.equal(await page.evaluate(()=>window.cameraRequests),0);
    console.log("PASS experimental confidence comparison, isolated local export and unchanged diagnostic history");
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
    const {cycleVideo,cycles}=require('../test/fixtures/mi-cycle-video');
    await file.setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(cycleVideo(cycles(5))))});
    await page.locator('#miCount').click();
    const [ledgerDownload]=await Promise.all([page.waitForEvent('download'),page.locator('#miLedgerExport').click()]);
    const ledger=JSON.parse(fs.readFileSync(await ledgerDownload.path(),'utf8'));
    assert.equal(ledger.candidateCount,5);
    assert.deepEqual(ledger.repetitions.map(r=>r.positions[2].sourceTimestampMs),[2700,3300,3900,4500,5100]);
    await page.locator('#miProtocol').selectOption('top-first');
    assert.ok(await page.locator('#miLedgerExport').isDisabled());
    await page.locator('#miCount').click();
    await page.waitForFunction(()=>document.querySelector('#miLedger').textContent.includes('Candidate repetitions: 4'));
    await page.locator('#miReset').click();
    assert.equal(await page.locator('#miLedger').textContent(),'');
    assert.equal(await page.evaluate(()=>window.cameraRequests),0);
    const reviewInput=Buffer.from(JSON.stringify(cycleVideo([179,179,65,65,179,179,65,65])));
    await file.setInputFiles({name:'reviewed-opening.json',mimeType:'application/json',buffer:reviewInput});
    await page.locator('#miCount').click();
    await page.waitForFunction(()=>document.querySelector('#miLedger').textContent.includes('Candidate repetitions: 1'));
    await page.locator('#miVerifiedOpeningBottom').check();
    await page.locator('#miCount').click();
    const [reviewedDownload]=await Promise.all([page.waitForEvent('download'),page.locator('#miLedgerExport').click()]);
    const reviewed=JSON.parse(fs.readFileSync(await reviewedDownload.path(),'utf8'));
    assert.equal(reviewed.candidateCount,2);
    assert.equal(reviewed.repetitions[0].positions[0].evidenceSource,'owner_confirmed_opening_bottom');
    assert.match(await page.locator('#miLedger').textContent(),/owner confirmed/);
    await file.setInputFiles({name:'another-take.json',mimeType:'application/json',buffer:reviewInput});
    assert.equal(await page.locator('#miVerifiedOpeningBottom').isChecked(),false);
    await page.locator('#miReset').click();
    const stitched=cycleVideo([163,163,120,100,114,163,163,65,65,163,163,65,65]);
    await file.setInputFiles({name:'stitched-attempt.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(stitched))});
    await page.locator('#miVerifiedOpeningBottom').check();
    await page.locator('#miCount').click();
    await page.waitForFunction(()=>document.querySelector('#miLedger').textContent.includes('Review 2600 ms'));
    assert.match(await page.locator('#miLedger').textContent(),/Candidate repetitions: 1/);
    await page.locator('#miReset').click();
    console.log('PASS reviewer sees the skipped stitched attempt and later clean rep');
    const brief=cycleVideo([65,65,125,163,125,65,65]);
    await file.setInputFiles({name:'brief-turn.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(brief))});
    await page.locator('#miCount').click();
    await page.waitForFunction(()=>document.querySelector('#miLedger').textContent.includes('Candidate repetitions: 0'));
    await page.locator('#miObservedTurns').check();
    await page.locator('#miCount').click();
    await page.waitForFunction(()=>document.querySelector('#miLedger').textContent.includes('top 2300 ms (turn confirmed)'));
    assert.match(await page.locator('#miLedger').textContent(),/Candidate repetitions: 1/);
    assert.equal(await page.evaluate(()=>window.cameraRequests),0);
    await page.locator('#miReset').click();
    console.log('PASS same saved evidence recounted with observed turn confirmation and no camera');

    const {referenceVideo,sideViewSquatVideo,fullMinuteVideo}=require("../test/fixtures/mi-cycle-video");
    const reconstructionTake=referenceVideo([153,152,144,110,87,94,120,152,157,142,110,68,70,90,110,130,140]);
    await file.setInputFiles({name:"recorded-side-cycle.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(reconstructionTake))});
    await page.locator("#miStamp").click();
    await page.locator("#miManualReferences > summary").click();
    await page.locator("#miManualTop").selectOption("0");
    await page.locator("#miManualBottom").selectOption("1200");
    await page.locator("#miManualCompare").click();
    await page.locator("#miObservedReplay > summary").click();
    await page.locator("#miReplayCycle").selectOption("0");
    await page.locator("#miReplayBuild").click();
    await page.locator("#miPlanBuild").click();
    assert.equal(await page.locator("#miAvatarMode").inputValue(),"reconstructed");
    await page.locator("#miAvatarBuild").click();
    await page.waitForFunction(()=>!document.querySelector("#miAvatarExport").disabled);
    assert.match(await page.locator("#miAvatarStatus").textContent(),/RECORDED CONSTRAINT RECONSTRUCTION · experimental preview/);
    assert.equal(await page.locator("#miAvatarViewer canvas").count(),1);
    const [avatarDownload]=await Promise.all([page.waitForEvent("download"),page.locator("#miAvatarExport").click()]);
    const avatarReport=JSON.parse(fs.readFileSync(await avatarDownload.path(),"utf8"));
    assert.equal(avatarReport.recordingId,reconstructionTake.recordingId);
    assert.equal(avatarReport.diagnostics.rigProfile,"avaturn-native-v1");
    assert.equal(avatarReport.diagnostics.solverStatus,"accepted");
    assert.equal(avatarReport.diagnostics.temporalValidationStatus,"sampled_skeleton_passed");
    assert.equal(avatarReport.diagnostics.contactSolvingStatus,"inferred_palm_anchor_bounded");
    assert.ok(avatarReport.diagnostics.palm.fingerTracks>0);
    assert.ok(avatarReport.diagnostics.palm.maximumNormalErrorDegrees<.1);
    assert.equal(avatarReport.diagnostics.acceptedFrameCount,avatarReport.sourceSampleCount);
    assert.ok(avatarReport.diagnostics.trackCount>=4);
    await page.locator("#miAvatarPlay").click();
    await page.waitForFunction(()=>Number(document.querySelector("#miAvatarScrub").value)>50);
    await page.locator("#miAvatarRestart").click();
    await page.locator("#miAvatarClose").click();
    assert.equal(await page.locator("#miAvatarViewer canvas").count(),0);
    await page.locator("#miAvatarChest").selectOption("left");
    await page.locator("#miAvatarBuild").click();
    await page.waitForFunction(()=>!document.querySelector("#miAvatarExport").disabled);
    assert.match(await page.locator("#miAvatarStatus").textContent(),/RECORDED_CHEST_DIRECTION_CONFLICT/);
    assert.equal(await page.locator("#miAvatarViewer canvas").count(),0);
    await page.locator("#miReset").click();
    assert.ok(await page.locator("#miAvatarBuild").isDisabled());
    assert.equal(await page.evaluate(()=>window.cameraRequests),0);
    console.log("PASS owner recording-to-constraint preview, playback, rejection, disposal and camera isolation");
    const squatTake=sideViewSquatVideo();
    await file.setInputFiles({name:"recorded-squat.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(squatTake))});
    await page.locator("#miSquatPlanBuild").click();
    await page.locator("#miAvatarChest").selectOption("left");
    await page.locator("#miAvatarBuild").click();
    await page.waitForFunction(()=>!document.querySelector("#miAvatarExport").disabled);
    const [squatDownload]=await Promise.all([page.waitForEvent("download"),page.locator("#miAvatarExport").click()]);
    const squatReport=JSON.parse(fs.readFileSync(await squatDownload.path(),"utf8"));
    assert.equal(squatReport.recordingId,squatTake.recordingId);
    assert.equal(squatReport.diagnostics.exerciseId,"bodyweight_squat");
    assert.equal(squatReport.diagnostics.solverStatus,"accepted");
    assert.equal(squatReport.diagnostics.trackCount,4);
    assert.equal(squatReport.diagnostics.palm,undefined);
    await page.locator("#miAvatarPlay").click();
    await page.waitForFunction(()=>Number(document.querySelector("#miAvatarScrub").value)>50);
    await page.locator("#miReset").click();
    assert.equal(await page.locator("#miAvatarViewer canvas").count(),0);
    assert.equal(await page.evaluate(()=>window.cameraRequests),0);
    console.log("PASS first complete side-view squat reaches the private avatar with the shared compiler");
    // Observe the real session in the test only; no production debug hook.
    await page.evaluate(()=>{
      const proto=window.PocketPTDisposableMotionSession.DisposableMotionSession.prototype;
      const original=proto.loadMotionSpec;
      proto.loadMotionSpec=function(...args){
        window.miContinuityTestSession=this;
        return original.apply(this,args);
      };
      window.miRestoreContinuityProbe=()=>{proto.loadMotionSpec=original;delete window.miContinuityTestSession;delete window.miRestoreContinuityProbe;};
    });
    const {create:makeFrontEvidence}=require("../motion-lab/movement-intelligence/video-evidence");
    const frontBuilder=makeFrontEvidence({startMs:0,endMs:5000,durationMs:5000,captureView:"front",recordingId:"mvr-front-browser",engineVersion:"4.14.0"});
    for(let i=0;i<50;i++){
      const keypoints=[],a=Math.PI/2*Math.sin(Math.PI*i/49);
      for(const [side,x,sign] of [["left",.35,-1],["right",.65,1]]){
        const angle=side==="left"?a:0;
        for(const [name,px,py] of [["shoulder",x,.2],["elbow",x+sign*.10*Math.sin(angle),.2+.133333*Math.cos(angle)],["wrist",x+sign*.18*Math.sin(angle),.2+.24*Math.cos(angle)],["hip",x,.5],["knee",x,.7],["ankle",x,.9]])
          keypoints.push({name:side+"_"+name,x:px*640,y:py*480,score:.99});
      }
      frontBuilder.add({pose:{score:.99,keypoints},width:640,height:480,mediaTimestampMs:i*100});
    }
    const frontTake=frontBuilder.finish();
    await page.locator("#miDirectMotionStart").click();
    assert.equal(await page.locator("#miVideoView").inputValue(),"front");
    assert.equal(await page.locator("#miVideoLength").inputValue(),"5");
    await page.evaluate(take=>window.PocketPTMIUniversalImport.build(take),frontTake);
    assert.equal(await page.locator("#miAvatarBuild").isEnabled(),true);
    await page.locator("#miVideoView").selectOption("side");
    await file.setInputFiles({name:"front-motion.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(frontTake))});
    await page.locator("#miUniversalPlanBuild").click();
    await page.locator("#miAvatarBuild").click();
    await page.waitForFunction(()=>!document.querySelector("#miAvatarExport").disabled);
    assert.match(await page.locator("#miAvatarStatus").textContent(),/FRONTAL ARM EXPERIMENT · upper arms only/);
    assert.equal(await page.locator("#miAvatarViewer canvas").count(),1);
    assert.equal(await page.locator("#miAvatarScrub").getAttribute("max"),"5000");
    const [frontDownload]=await Promise.all([page.waitForEvent("download"),page.locator("#miAvatarExport").click()]);
    const frontReport=JSON.parse(fs.readFileSync(await frontDownload.path(),"utf8"));
    assert.equal(frontReport.diagnostics.scope,"frontal_upper_arms_only");
    assert.equal(frontReport.animationEligible,false);
    const movement=await page.evaluate(()=>{
      const s=window.miContinuityTestSession;
      s.action.paused=true;s.action.time=0;s.mixer.update(0);s.avatar.updateMatrixWorld(true);
      const tracks=s.sessionClip.tracks;
      const upper=tracks[0].name.split(".")[0],bone=s.avatar.getObjectByProperty("uuid",upper);
      const q=bone.quaternion.clone();
      s.action.time=2.4;s.mixer.update(0);s.avatar.updateMatrixWorld(true);
      return q.angleTo(bone.quaternion);
    });
    assert.ok(movement>.5,"frontal upper arm must actually rotate");
    assert.equal(await page.locator("#miAssetSave").isEnabled(),true,await page.locator("#miAssetStatus").textContent());
    await page.locator("#miAssetName").fill("Frontal movement acceptance");
    await page.locator("#miAssetSave").click();
    await page.waitForFunction(()=>document.querySelector("#miAssetStatus").textContent.includes("saved in this browser"));
    await page.locator("#miAvatarPlay").click();
    await page.waitForFunction(()=>Number(document.querySelector("#miAvatarScrub").value)>2450);
    await page.locator("#miAvatarClose").click();
    assert.equal(await page.locator("#miAvatarViewer canvas").count(),0);
    assert.equal(await page.evaluate(()=>window.cameraRequests),0);
    await page.locator("#miReset").click();
    await page.locator("#miObservedReplay").evaluate(el=>el.open=true);
    const assetId=await page.locator("#miAssetSelect").inputValue();
    assert.ok(assetId);
    const savedMotionAsset=await page.evaluate(async id=>window.PocketPTMIUniversal.assetLibrary.createLibrary(window.indexedDB).load(id),assetId);
    assert.equal(savedMotionAsset.asset.durationMs,5000);
    assert.equal(savedMotionAsset.ranges,null);
    await page.locator("#miAssetReplay").click();
    await page.waitForFunction(()=>!document.querySelector("#miAvatarExport").disabled);
    assert.match(await page.locator("#miAvatarStatus").textContent(),/Saved experimental animation/);
    const restoredMovement=await page.evaluate(()=>{
      const s=window.miContinuityTestSession;
      s.action.paused=true;s.action.time=0;s.mixer.update(0);
      const bone=s.avatar.getObjectByProperty("uuid",s.sessionClip.tracks[0].name.split(".")[0]),q=bone.quaternion.clone();
      s.action.time=2.4;s.mixer.update(0);return q.angleTo(bone.quaternion);
    });
    assert.ok(Math.abs(restoredMovement-movement)<.001);
    await page.locator("#miAvatarClose").click();
    assert.equal(await page.evaluate(()=>window.cameraRequests),0);
    console.log("PASS saved motion asset reloads from IndexedDB and replays original bone rotation without source recording or camera");
    console.log("PASS owner frontal evidence reaches visible avatar and moves a real upper-arm bone");
    const previousAttempt=fullMinuteVideo();
    const expectedRepTimeline=await page.evaluate(recording=>{
      const api=window.PocketPTMovementAnalysisReport;
      const text=JSON.stringify(recording);
      const plan=api.fullAttemptTargetReport(text);
      const report=api.repetitionReport(text,{side:plan.selectedSide,protocol:'bottom-first',fullAttempt:true});
      if(!report.usableFrameCount)throw Error('fixture_missing_rep_evidence');
      return window.PocketPTMIUniversal.repTimeline.fromReport(report,60000);
    },previousAttempt);
    await file.setInputFiles({name:"previous-attempt.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(previousAttempt))});
    await page.locator("#miAttemptPlanBuild").click();
    await page.locator("#miAvatarBuild").click();
    await page.waitForFunction(()=>!document.querySelector("#miAvatarExport").disabled);
    assert.match(await page.locator("#miAvatarStatus").textContent(),/ME VS ME · PREVIOUS ATTEMPT REPLAY · experimental preview/);
    assert.equal(await page.locator("#miAvatarScrub").getAttribute("max"),"60000");
    const [attemptDownload]=await Promise.all([page.waitForEvent("download"),page.locator("#miAvatarExport").click()]);
    const attemptReport=JSON.parse(fs.readFileSync(await attemptDownload.path(),"utf8"));
    assert.equal(attemptReport.diagnostics.clipDuration,60);
    assert.equal(attemptReport.sourceSampleCount,600);
    assert.deepEqual(attemptReport.diagnostics.timelineRanges,[{startMs:0,endMs:29900},{startMs:30900,endMs:59900}]);
    const skeletalSnapshot=()=>page.evaluate(()=>{
      const s=window.miContinuityTestSession,bones=[];
      s.avatar.traverse(n=>{if(n.isBone)bones.push([n.name,...n.position.toArray(),...n.quaternion.toArray()]);});
      return {visible:s.avatar.visible,time:s.action.time,bones};
    });
    await page.locator("#miAvatarScrub").fill("29900");
    const qualifiedPose=await skeletalSnapshot();
    assert.ok(qualifiedPose.visible&&qualifiedPose.bones.length>0);
    await page.locator("#miAvatarScrub").fill("30500");
    assert.deepEqual(await skeletalSnapshot(),qualifiedPose);
    assert.equal(await page.locator("#miAvatarTrackingGap").isVisible(),true);
    assert.match(await page.locator("#miAvatarTrackingGap").textContent(),/holding last qualified pose/);
    await page.waitForTimeout(150);
    assert.equal(await page.locator("#miAvatarScrub").inputValue(),"30500");
    assert.equal(await page.locator("#miAvatarAttemptClock").textContent(),"0:30 remaining");
    assert.deepEqual(await skeletalSnapshot(),qualifiedPose);
    await page.locator("#miAvatarScrub").fill("31000");
    const recoveredPose=await skeletalSnapshot();
    assert.equal(recoveredPose.visible,true);
    assert.ok(Math.abs(recoveredPose.time-31)<.001);
    assert.equal(await page.locator("#miAvatarTrackingGap").isVisible(),false);

    // Advance only performance time. A single late display frame must
    // still seek to the deadline rather than stretching the practice clock.
    await page.evaluate(()=>{
      const now=performance.now.bind(performance);
      window.miTestAttemptOffset=0;
      Object.defineProperty(performance,"now",{configurable:true,value:()=>now()+window.miTestAttemptOffset});
    });
    await page.locator("#miAvatarRestart").click();
    await page.evaluate(()=>{window.miTestAttemptOffset=60000;});
    await page.waitForFunction(()=>document.querySelector("#miAvatarScrub").value==="60000");
    assert.equal(await page.locator("#miAvatarAttemptClock").textContent(),"0:00 remaining");
    assert.equal(await page.locator("#miAvatarPlay").textContent(),"Play avatar");
    await page.evaluate(()=>{delete performance.now;delete window.miTestAttemptOffset;});
    assert.equal(await page.locator("#miAssetSave").isEnabled(),true,await page.locator("#miAssetStatus").textContent());
    await page.locator("#miAssetName").fill("Full minute acceptance");
    await page.locator("#miAssetSave").click();
    await page.waitForFunction(()=>document.querySelector("#miAssetStatus").textContent.includes("saved in this browser"));
    await page.locator("#miReset").click();
    await page.locator("#miObservedReplay").evaluate(el=>el.open=true);
    await page.locator("#miAssetReplay").click();
    await page.waitForFunction(()=>!document.querySelector("#miAvatarExport").disabled);
    assert.match(await page.locator("#miAvatarStatus").textContent(),/Saved experimental animation · 60 seconds/);
    const savedAttemptId=await page.locator("#miAssetSelect").inputValue();
    const savedAttempt=await page.evaluate(id=>window.PocketPTMIUniversal.assetLibrary.createLibrary(indexedDB).load(id),savedAttemptId);
    assert.deepEqual(savedAttempt.repTimeline,expectedRepTimeline);
    assert.equal(await page.locator("#miPreviousRepCount").textContent(),"Previous candidate reps: 0");
    assert.equal(await page.locator("#miAvatarScrub").getAttribute("max"),"60000");
    await page.locator("#miAvatarScrub").fill("30500");
    const restoredGapPose=await skeletalSnapshot();
    assert.ok(Math.abs(restoredGapPose.time-qualifiedPose.time)<.001);
    assert.equal(await page.locator("#miAvatarTrackingGap").isVisible(),true);
    for(let i=0;i<qualifiedPose.bones.length;i++){
      assert.equal(restoredGapPose.bones[i][0],qualifiedPose.bones[i][0]);
      for(let k=1;k<qualifiedPose.bones[i].length;k++)assert.ok(Math.abs(restoredGapPose.bones[i][k]-qualifiedPose.bones[i][k])<.0001);
    }
    await page.locator("#miAvatarScrub").fill("60000");
    assert.equal(await page.locator("#miAvatarAttemptClock").textContent(),"0:00 remaining");
    await page.evaluate(()=>{
      window.miOpponentClock=window.PocketPTMIAvatarPreview.prepareOpponent();
    });
    assert.equal(await page.locator("#miAvatarPlay").isDisabled(),true);
    assert.equal(await page.locator("#miAvatarScrub").inputValue(),"0");
    await page.evaluate(()=>window.miOpponentClock({phase:"start",generation:7,startedAt:1000,deadline:61000,now:1000}));
    await page.evaluate(()=>window.miOpponentClock({phase:"tick",generation:7,now:31500}));
    assert.equal(await page.locator("#miPreviousRepCount").textContent(),"Previous candidate reps: "+expectedRepTimeline.events.filter(e=>e.endMs<=30500).length);
    const externalGapPose=await skeletalSnapshot();
    assert.ok(Math.abs(externalGapPose.time-qualifiedPose.time)<.001);
    assert.equal(await page.locator("#miAvatarTrackingGap").isVisible(),true);
    for(let i=0;i<qualifiedPose.bones.length;i++){
      assert.equal(externalGapPose.bones[i][0],qualifiedPose.bones[i][0]);
      for(let k=1;k<qualifiedPose.bones[i].length;k++)assert.ok(Math.abs(externalGapPose.bones[i][k]-qualifiedPose.bones[i][k])<.0001);
    }
    await page.evaluate(()=>window.miOpponentClock({phase:"tick",generation:8,now:50000}));
    assert.equal(await page.locator("#miAvatarScrub").inputValue(),"30500");
    await page.evaluate(()=>window.miOpponentClock({phase:"finish",generation:7,now:61000}));
    assert.equal(await page.locator("#miAvatarScrub").inputValue(),"60000");
    assert.equal(await page.locator("#miAvatarAttemptClock").textContent(),"0:00 remaining");
    assert.match(await page.locator("#miAvatarStatus").textContent(),/opponent finished/);
    assert.equal(await page.locator("#miPreviousRepCount").textContent(),"Previous candidate reps: "+expectedRepTimeline.events.length);
    console.log("PASS original candidate repetition evidence persists and follows external opponent clock");
    await page.evaluate(()=>{delete window.miOpponentClock;window.miRestoreContinuityProbe();});
    console.log("PASS external host clock drives real saved avatar, preserves gap pose and ignores stale generation");
    console.log("PASS full-minute saved motion asset restores qualified pose, tracking gap and exact deadline");
    await page.locator("#miReset").click();
    assert.equal(await page.locator("#miAvatarViewer canvas").count(),0);
    assert.equal(await page.evaluate(()=>window.cameraRequests),0);
    console.log("PASS full-minute playback uses one clock, marks missing motion and stops at 60 seconds");

    console.log('PASS minimum extension and clip-scoped reviewed opening bottom in owner lab');
    console.log('PASS owner synthetic bottom-first 5, legacy 4, original timestamps, offline export and reset');
    // Real browser camera/recorder lifecycle with a synthetic stream and detector.
    // This is not physical MoveNet accuracy or real model-download acceptance.
    const capturePage=await context.newPage();
    await capturePage.setViewportSize({width:390,height:844});
    await capturePage.addInitScript(()=>{
      window.cameraRequests=0;window.syntheticVisible=false;window.syntheticTracks=[];
      let backend="webgl";
      window.tf={version:{tfjs:"4.14.0"},ready:async()=>{},findBackendFactory:()=>true,
        setBackend:async value=>{backend=value;return true;},getBackend:()=>backend,
        scalar:()=>({data:async()=>[3],dispose(){}})};
      const names=["nose","left_eye","right_eye","left_ear","right_ear","left_shoulder","right_shoulder","left_elbow","right_elbow","left_wrist","right_wrist","left_hip","right_hip","left_knee","right_knee","left_ankle","right_ankle"];
      const positions=[[310,60],[300,55],[320,55],[290,65],[330,65],[270,120],[350,120],[250,180],[370,180],[240,240],[380,240],[290,250],[330,250],[285,330],[335,330],[280,420],[340,420]];
      window.poseDetection={SupportedModels:{MoveNet:"MoveNet"},movenet:{modelType:{SINGLEPOSE_LIGHTNING:"lightning",SINGLEPOSE_THUNDER:"thunder"}},
        createDetector:async(_model,config)=>{
          window.miSelectedModel=config.modelType;
          return {estimatePoses:async(canvas,_options,timestamp)=>{
            if(window.miPracticeSynthetic){
              const index=window.miPracticeSamples=(window.miPracticeSamples||0)+1;
              const angle=(index<=3||index>6?65:165)*Math.PI/180;
              const geometry={shoulder:[200,100],elbow:[200,200],wrist:[200+100*Math.sin(angle),200-100*Math.cos(angle)],hip:[400,100],ankle:[600,100]};
              return [{score:.99,keypoints:Object.entries(geometry).map(([name,[x,y]])=>({name:"left_"+name,x,y,score:.99}))}];
            }
            if(window.miTestFullAttempt){
              const a=(125+35*Math.cos(2*Math.PI*timestamp/2500))*Math.PI/360;
              const y=.8-.3*Math.sin(a);
              const geometry={shoulder:[.7,y],elbow:[.7+.15*Math.cos(a),(.8+y)/2],wrist:[.7,.8],
                hip:[.4,y],knee:[.24,y],ankle:[.1,y]};
              return [{score:.99,keypoints:Object.entries(geometry).map(([name,[x,y]])=>
                ({name:"left_"+name,x:x*canvas.width,y:y*canvas.height,score:.99}))}];
            }
            return window.syntheticVisible?[{score:.95,keypoints:names.map((name,i)=>({name,x:positions[i][0],y:positions[i][1],score:.95}))}]:[];
          },dispose(){}};
        }};
      navigator.mediaDevices.getUserMedia=async constraints=>{
        if(constraints.audio!==false)throw Error("unexpected microphone request");
        window.cameraRequests++;
        const canvas=document.createElement("canvas");canvas.width=640;canvas.height=480;
        const ctx=canvas.getContext("2d");ctx.fillRect(0,0,640,480);
        const stream=canvas.captureStream(20);window.syntheticTracks.push(...stream.getTracks());
        const timer=setInterval(()=>{if(stream.getTracks().every(t=>t.readyState==="ended"))clearInterval(timer);else ctx.fillRect(0,0,640,480);},50);
        return stream;
      };
    });
    await capturePage.goto(base+ui,{waitUntil:"domcontentloaded"});
    // The saved full-minute asset is shared by pages in this owner browser context.
    await capturePage.locator("#miObservedReplay").evaluate(el=>el.open=true);
    await capturePage.waitForFunction(()=>Array.from(document.querySelector("#miAssetSelect").options).some(o=>o.textContent.includes("Full minute acceptance")));
    const opponentId=await capturePage.locator("#miAssetSelect").evaluate(el=>Array.from(el.options).find(o=>o.textContent.includes("Full minute acceptance")).value);
    await capturePage.locator("#miAssetSelect").selectOption(opponentId);
    await capturePage.locator("#miAssetReplay").click();
    await capturePage.waitForFunction(()=>!document.querySelector("#miPracticeEnable").disabled);
    assert.equal(await capturePage.evaluate(()=>window.cameraRequests),0);
    await capturePage.locator("#miPracticeEnable").click();
    await capturePage.waitForFunction(()=>!document.querySelector("#miPracticeStart").disabled);
    assert.equal(await capturePage.locator("#miAvatarViewer canvas").count(),1);
    assert.equal(await capturePage.locator("#miEnableCamera").isDisabled(),true);
    assert.equal(await capturePage.evaluate(()=>window.cameraRequests),1);
    await capturePage.evaluate(()=>{window.miPracticeSynthetic=true;window.miPracticeSamples=0;});
    await capturePage.locator("#miPracticeStart").click();
    await capturePage.waitForFunction(()=>document.querySelector("#miAvatarStatus").textContent.includes("opponent running"));
    await capturePage.waitForFunction(()=>Number(document.querySelector("#miAvatarScrub").value)>100);
    await capturePage.waitForFunction(()=>document.querySelector("#miLiveRepCount").textContent==="Current candidate reps: 1");
    await capturePage.waitForFunction(()=>document.querySelector("#miPracticeComparison").textContent.includes("Candidate comparison:"));
    await capturePage.locator("#miPracticeCancel").click();
    assert.match(await capturePage.locator("#miPracticeComparison").textContent(),/practice cancelled/);
    await capturePage.waitForFunction(()=>window.syntheticTracks.every(t=>t.readyState==="ended"));
    assert.match(await capturePage.locator("#miAvatarStatus").textContent(),/opponent cancelled/);
    await capturePage.locator("#miAvatarClose").click();
    assert.equal(await capturePage.locator("#miAvatarViewer canvas").count(),0);
    console.log("PASS private practice camera and saved WebGL avatar coexist, synchronize and release resources");
    await capturePage.reload({waitUntil:"domcontentloaded"});
    const ready=capturePage.locator("#miRecord");
    await capturePage.waitForFunction(()=>!document.querySelector("#miEnableCamera").disabled);
    assert.equal(await capturePage.evaluate(()=>window.cameraRequests),0);
    assert.ok(await ready.isDisabled());
    await capturePage.locator("#miEnableCamera").click();
    await capturePage.waitForFunction(()=>document.querySelector("#miCaptureStatus").textContent.startsWith("Tracking:"));
    assert.ok(await ready.isDisabled());
    await capturePage.evaluate(()=>window.syntheticVisible=true);
    await capturePage.waitForFunction(()=>!document.querySelector("#miRecord").disabled);
    await ready.click();
    await capturePage.waitForFunction(()=>document.querySelector("#miCaptureStatus").textContent.startsWith("Recording…"));
    await capturePage.waitForTimeout(650);
    await capturePage.locator("#miStopRecording").click();
    await capturePage.waitForFunction(()=>window.syntheticTracks.every(t=>t.readyState==="ended"));
    assert.match(await capturePage.locator("#miCaptureSummary").textContent(),/[1-9][0-9]* captured frames/);
    assert.ok(await capturePage.locator("#miSaveCapture").isEnabled());
    await capturePage.locator("#miUseCapture").click();
    assert.ok(await capturePage.locator("#miAnalyze").isEnabled());
    const take=await capturePage.locator("#miImportFile").evaluate(async input=>JSON.parse(await input.files[0].text()));
    assert.equal(take.meta.primitiveId,null);
    assert.equal(take.meta.captureView,"side");
    assert.equal(take.rawVideoStored,false);
    assert.ok(take.frames.length>0);
    assert.equal(take.contract.camera.previewMirrored,false);
    assert.equal(take.contract.camera.flipHorizontal,true);
    await capturePage.locator("#miSaveCapture").click();
    await capturePage.waitForFunction(()=>document.querySelector("#miCaptureStatus").textContent==="Recording saved to My Recordings.");
    assert.equal(await capturePage.locator("#miLibrarySelect").inputValue(),take.recordingId);
    await capturePage.locator("#miLibraryName").fill("My first push-up");
    await capturePage.locator("#miLibraryCategory").selectOption("upper_push");
    await capturePage.locator("#miLibraryUpdate").click();
    await capturePage.waitForFunction(()=>document.querySelector("#miLibraryStatus").textContent.startsWith("Movement details saved"));
    await capturePage.locator("#miLibrary details > summary").click();
    const [captureDownload]=await Promise.all([capturePage.waitForEvent("download"),capturePage.locator("#miLibraryExport").click()]);
    assert.deepEqual(JSON.parse(fs.readFileSync(await captureDownload.path(),"utf8")),take);
    await capturePage.locator("#miEnableCamera").click();
    await capturePage.waitForFunction(()=>!document.querySelector("#miRecord").disabled);
    await capturePage.locator("#miDisableCamera").click();
    await capturePage.waitForFunction(()=>window.syntheticTracks.every(t=>t.readyState==="ended"));
    assert.equal(await capturePage.evaluate(()=>window.cameraRequests),2);
    // Reopen the browser-local library without needing camera permission.
    await capturePage.reload({waitUntil:"domcontentloaded"});
    await capturePage.waitForFunction(()=>!document.querySelector("#miLibrarySelect").disabled);
    await capturePage.locator("#miLibrarySelect").selectOption(take.recordingId);
    assert.equal(await capturePage.locator("#miLibraryName").inputValue(),"My first push-up");
    assert.equal(await capturePage.locator("#miLibraryCategory").inputValue(),"upper_push");
    await capturePage.locator("#miLibraryAnalyze").click();
    assert.deepEqual(await capturePage.locator("#miImportFile").evaluate(async input=>JSON.parse(await input.files[0].text())),take);
    assert.equal(await capturePage.evaluate(()=>window.cameraRequests),0);
    await capturePage.locator("#miLibrary details > summary").click();
    capturePage.once("dialog",dialog=>dialog.accept());
    await capturePage.locator("#miLibraryDelete").click();
    await capturePage.waitForFunction(()=>document.querySelector("#miLibraryStatus").textContent==="Recording deleted from this browser.");
    assert.ok(await capturePage.locator("#miLibrarySelect").isDisabled());
    await capturePage.reload({waitUntil:"domcontentloaded"});
    await capturePage.waitForFunction(()=>document.querySelector("#miLibraryStatus").textContent.startsWith("0 of 50"));
    assert.ok(await capturePage.locator("#miLibrarySelect").isDisabled());
    // Real browser decoding and media-frame callbacks; synthetic pose detector.
    const videoPath=path.join(dir,"mi-test.webm");
    const generated=require("node:child_process").spawnSync("ffmpeg",["-hide_banner","-loglevel","error","-f","lavfi","-i","testsrc2=size=320x240:rate=15","-t","4","-c:v","libvpx","-y",videoPath],{encoding:"utf8"});
    assert.equal(generated.status,0,generated.stderr||String(generated.error||"ffmpeg failed"));
    const videoFile=capturePage.locator("#miVideoFile");
    await videoFile.setInputFiles({name:"wrong.png",mimeType:"image/png",buffer:Buffer.from("not a video")});
    await capturePage.waitForFunction(()=>document.querySelector("#miVideoStatus").textContent.startsWith("Choose a nonempty"));
    await videoFile.setInputFiles(videoPath);
    await capturePage.waitForFunction(()=>!document.querySelector("#miVideoProcess").disabled);
    await capturePage.locator("#miVideoSampling").selectOption("attempt");
    await capturePage.locator("#miVideoProcess").click();
    assert.match(await capturePage.locator("#miVideoStatus").textContent(),/full 60 seconds/);
    await capturePage.locator("#miVideoSampling").selectOption("baseline");
    await capturePage.locator("#miVideoLength").fill("3");
    await capturePage.evaluate(()=>window.syntheticVisible=true);
    // Reproduce a paused-seek callback that never arrives midway through decoding.
    // Native frame callbacks and actual media timestamps are still used for recovery.
    await capturePage.evaluate(()=>{
      const v=document.querySelector("#miVideoPreview"), nativeRequest=v.requestVideoFrameCallback.bind(v), nativePlay=v.play.bind(v);
      let requested=0;window.miDroppedFrameCallbacks=0;window.miRecoveryPlayCalls=0;
      v.requestVideoFrameCallback=callback=>{
        requested++;
        if(requested===14){window.miDroppedFrameCallbacks++;return nativeRequest(()=>{});}
        return nativeRequest(callback);
      };
      v.play=()=>{window.miRecoveryPlayCalls++;return nativePlay();};
    });
    await capturePage.locator("#miVideoModel").selectOption("thunder");
    await capturePage.locator("#miVideoProcess").click();
    await capturePage.waitForFunction(()=>document.querySelector("#miVideoStatus").textContent.startsWith("Video processed:"),null,{timeout:90000});
    assert.equal(await capturePage.evaluate(()=>window.cameraRequests),0);
    // Direct action must be available immediately after processing, even before JSON transfer.
    assert.equal(await capturePage.locator("#miVideoMirror").isEnabled(),true);
    await capturePage.locator("#miVideoMirror").click();
    assert.match(await capturePage.locator("#miVideoStatus").textContent(),/camera angle must be Front/);
    assert.equal(await capturePage.locator("#miImportFile").evaluate(input=>input.files.length),0);
    await capturePage.locator("#miVideoUse").click();
    const videoTake=await capturePage.locator("#miImportFile").evaluate(async input=>JSON.parse(await input.files[0].text()));
    assert.equal(await capturePage.evaluate(()=>window.miDroppedFrameCallbacks),1);
    assert.ok(await capturePage.evaluate(()=>window.miRecoveryPlayCalls)>=1);
    assert.equal(await capturePage.locator("#miVideoPreview").evaluate(v=>v.paused),true);
    assert.equal(await capturePage.evaluate(()=>window.miSelectedModel),"thunder");
    assert.equal(videoTake.contract.model.id,"MoveNet.SinglePose.Thunder");
    assert.equal(videoTake.meta.source,"movenet_prerecorded_video");
    assert.equal(videoTake.contract.media.timebase,"decoded_media_ms");
    assert.equal(videoTake.rawVideoStored,false);
    assert.ok(videoTake.frames.length>=10);
    assert.ok(videoTake.frames.every((f,i)=>f.sourceTimestamp===f.t&&(!i||f.sourceTimestamp>videoTake.frames[i-1].sourceTimestamp)));
    assert.notEqual(importReport(JSON.stringify(videoTake)).status,"invalid_input");
    await capturePage.locator("#miCount").click();
    await capturePage.waitForFunction(()=>!document.querySelector("#miLedgerExport").disabled);
    assert.match(await capturePage.locator("#miLedger").textContent(),/Candidate repetitions:/);
    assert.equal(await capturePage.evaluate(()=>window.cameraRequests),0);
    await capturePage.locator("#miVideoSave").click();
    await capturePage.waitForFunction(()=>document.querySelector("#miVideoStatus").textContent==="Video evidence saved to My Recordings.");
    assert.equal(await capturePage.locator("#miLibrarySelect").inputValue(),videoTake.recordingId);
    await capturePage.reload({waitUntil:"domcontentloaded"});
    await capturePage.waitForFunction(()=>!document.querySelector("#miLibrarySelect").disabled);
    await capturePage.locator("#miLibrarySelect").selectOption(videoTake.recordingId);
    await capturePage.locator("#miLibraryAnalyze").click();
    assert.deepEqual(await capturePage.locator("#miImportFile").evaluate(async input=>JSON.parse(await input.files[0].text())),videoTake);
    assert.equal(await capturePage.evaluate(()=>window.cameraRequests),0);
    console.log("PASS prerecorded video decode, missing frame callback recovery, media timestamps, local save and reopen without camera");
    // Decode a whole native WebM from the upload picker and reopen the saved
    // evidence. Use a slightly short MediaRecorder-style tail.
    const minutePath=path.join(dir,"mi-previous-attempt.webm");
    const minute=require("node:child_process").spawnSync("ffmpeg",["-hide_banner","-loglevel","error","-f","lavfi",
      "-i","color=c=black:size=160x120:rate=15","-t","59.8","-c:v","libvpx","-y",minutePath],{encoding:"utf8"});
    assert.equal(minute.status,0,minute.stderr||String(minute.error||"ffmpeg failed"));
    await videoFile.setInputFiles(minutePath);
    await capturePage.waitForFunction(()=>!document.querySelector("#miVideoProcess").disabled);
    await capturePage.evaluate(()=>{window.miTestFullAttempt=true;});
    await capturePage.locator("#miVideoSampling").selectOption("attempt");
    await capturePage.locator("#miVideoProcess").click();
    await capturePage.waitForFunction(()=>document.querySelector("#miVideoStatus").textContent.startsWith("Video processed:"),null,{timeout:150000});
    await capturePage.locator("#miVideoUse").click();
    const minuteTake=await capturePage.locator("#miImportFile").evaluate(async input=>JSON.parse(await input.files[0].text()));
    assert.equal(minuteTake.contract.media.attemptKind,"push_up_60_seconds");
    assert.ok(minuteTake.frames.length>500);
    assert.ok(minuteTake.frames.at(-1).sourceTimestamp>59000);
    await capturePage.locator("#miVideoSave").click();
    await capturePage.waitForFunction(()=>document.querySelector("#miVideoStatus").textContent==="Video evidence saved to My Recordings.");
    await capturePage.reload({waitUntil:"domcontentloaded"});
    await capturePage.waitForFunction(()=>!document.querySelector("#miLibrarySelect").disabled);
    await capturePage.locator("#miLibrarySelect").selectOption(minuteTake.recordingId);
    await capturePage.locator("#miLibraryAnalyze").click();
    assert.equal(await capturePage.locator("#miObservedReplay").getAttribute("open"),"");
    await capturePage.locator("#miAttemptPlanBuild").click();
    await capturePage.locator("#miAvatarBuild").click();
    await capturePage.waitForFunction(()=>!document.querySelector("#miAvatarExport").disabled);
    assert.match(await capturePage.locator("#miAvatarStatus").textContent(),/ME VS ME · PREVIOUS ATTEMPT REPLAY · experimental preview/);
    assert.equal(await capturePage.locator("#miAvatarScrub").getAttribute("max"),"60000");
    assert.equal(await capturePage.evaluate(()=>window.cameraRequests),0);
    console.log("PASS uploaded one-minute WebM decodes, saves and reopens as an avatar attempt");
    await capturePage.close();
    console.log("PASS record-first synthetic camera lifecycle, tracking readiness, JSON transfer/export and repeated camera shutdown");
    console.log("PASS authenticated assets, import, malformed recovery, download, reset, offline camera isolation, owner-only history, feedback, export and deletion");
  }finally{
    await browser?.close();
    await Promise.all([server,alternate,disabled].map(app=>new Promise(resolve=>app.close(resolve))));
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
