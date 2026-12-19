"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createApp } = require("../server");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("direct workout shell receives the enabled avatar flag and exposes provisioning modes", async (t) => {
  const app = createApp({ env: { ...process.env, NODE_ENV: "test", ENABLE_AVATAR_FEATURE: "true" }, dataDir: fs.mkdtempSync(path.join(os.tmpdir(), "pt-avatar-recovery-")) });
  const server = app.listen(0);
  t.after(() => server.close());
  await new Promise((resolve) => server.once("listening", resolve));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/workout.html`);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /window\.ENABLE_AVATAR_FEATURE = true/);
  assert.doesNotMatch(html, /__ENABLE_AVATAR_FEATURE__/);
  assert.match(html, /id="avatarCreateBtn"[^>]*>[^<]*Create Avatar/);
  assert.match(html, /value="avatar_overlay"[^>]*>Avatar Overlay/);
  assert.match(html, /value="avatar_only"[^>]*>Avatar Only/);
  const chooser = html.match(/<input\b[^>]*\bid="avatarFileInput"[^>]*>/g) || [];
  assert.equal(chooser.length, 1);
  assert.equal(chooser[0], '<input id="avatarFileInput" type="file" />');
});

test("canonical saved avatar activation reaches the visible workout presentation on every device", () => {
  const shell = read("public/workout.html");
  const runtime = read("public/avatar-runtime.js");

  assert.match(shell, /function activateSavedAvatarPresentation/);
  assert.match(shell, /targetMode = currentMode === "avatar_only" \? "avatar_only" : "avatar_overlay"/);
  assert.match(shell, /activatePresentation: activateSavedAvatarPresentation/);
  assert.match(shell, /id="workoutPresentation"[^>]+data-avatar-state="none"[^>]+data-avatar-presentation="camera"/);
  assert.match(shell, /setPresentationState: setSavedAvatarPresentationState/);
  assert.match(shell, /mounted = Boolean\(runtime\?\.avatarRoot/);
  assert.match(shell, /presentation\.dataset\.avatarState = "active"/);
  assert.match(runtime, /await b\.activatePresentation\?\.\(\{ source, avatar: nextAvatar \}\)/);
  assert.match(runtime, /avatar_presentation_not_activated/);
  assert.match(runtime, /traceState\('profile_ready'/);
  assert.match(runtime, /traceState\('mounted'/);
  assert.match(runtime, /retargetState: 'ARMED'/);
  assert.match(runtime, /presentation === 'ACTIVE'/);
  assert.match(runtime, /avatar-runtime:presentation-state/);

  const mounted = runtime.indexOf("b.setActiveAvatarAsset?.({ ...nextAvatar, runtimeStatus })");
  const presented = runtime.indexOf("await b.activatePresentation?.({ source, avatar: nextAvatar })");
  const success = runtime.indexOf("b.setAssetStatus?.(`Avatar asset found");
  assert.ok(mounted < presented, "the asset must mount before presentation is selected");
  assert.ok(presented < success, "the runtime must not report success before the public UI is selected");
});

test("auth completion does not misreport a valid signed-out state as propagation failure", () => {
  const orchestrator = read("public/runtime-orchestrator.js");
  assert.doesNotMatch(orchestrator, /CRITICAL: AUTH NOT PROPAGATED/);
  assert.match(orchestrator, /authenticatedAtReady/);
});

test("Motion Lab readiness handshake survives the new-window listener race without weakening origin checks", async () => {
  const vm=require("node:vm"), messages=[], requests=[], navigations=[];
  let listener, tick, cleared=0;
  const opener={postMessage:(data,origin)=>messages.push({data,origin})};
  const location={origin:"https://backend.example",pathname:"/dev/motion-lab-launch",search:"",hash:"",replace:value=>navigations.push(value)};
  const window={opener,location,PocketPTMotionLabLaunchConfig:{allowedOrigins:["https://preview.example"]},addEventListener:(type,fn)=>{if(type==="message")listener=fn;},setInterval:(fn,ms)=>{assert.equal(ms,250);tick=fn;return 1;},clearInterval:()=>{cleared++;}};
  const elements={status:{textContent:""},launchRecovery:{hidden:true}};
  vm.runInNewContext(read("motion-lab/motion-lab-launch.js"),{window,document:{getElementById:id=>elements[id]},URL,URLSearchParams,console:{log(){},error(){}},fetch:async(url,options)=>{requests.push({url,options});return {ok:true,json:async()=>({data:{navigateTo:"/dev/motion-lab"}})};}});
  const ready=()=>messages.filter(m=>m.data.type==="pocketpt:motion-lab-ready");
  const initial=ready().length;assert.ok(initial>0);tick();assert.equal(ready().length,initial*2);
  for(let i=0;i<18;i++)tick();assert.equal(cleared,1,"readiness retry is bounded");
  const auth={type:"pocketpt:motion-lab-auth",token:"fixture-only"};
  await listener({source:{},origin:"https://milelefit.com",data:auth});
  await listener({source:opener,origin:"https://milelefit.com.evil.example",data:auth});
  assert.equal(requests.length,0);assert.equal(navigations.length,0);
  await listener({source:opener,origin:"https://preview.example",data:auth});
  assert.deepEqual(requests.map(x=>x.url),["/api/dev/motion-lab/session","/api/dev/motion-lab/readiness"]);
  assert.equal(requests[0].options.headers.Authorization,"Bearer fixture-only");assert.equal(requests[0].options.credentials,"include");
  assert.deepEqual(navigations,["/dev/motion-lab"]);
  await listener({source:opener,origin:"https://preview.example",data:auth});assert.equal(requests.length,2);
  assert.ok(messages.every(m=>m.origin!=="*"));assert.equal(messages.at(-1).origin,"https://preview.example");
});
