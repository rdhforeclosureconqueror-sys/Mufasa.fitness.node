"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {createApp}=require("../server"),{createAuthTokenLib}=require("../src/lib/authToken");
async function server(t,env,options={}){const prior={...process.env};Object.assign(process.env,env);const app=createApp({dataDir:fs.mkdtempSync(path.join(os.tmpdir(),"motion-lab-")),...options}),s=app.listen(0);await new Promise(r=>s.once("listening",r));t.after(()=>{s.close();for(const k of Object.keys(process.env))if(!(k in prior))delete process.env[k];Object.assign(process.env,prior);});return`http://127.0.0.1:${s.address().port}`;}
const bearer=token=>({authorization:`Bearer ${token}`});
test("Motion Lab flag fails closed with 404",async t=>{const base=await server(t,{ENABLE_MOTION_LAB:"false",NODE_ENV:"production",POCKET_PT_DATA_DIR:fs.mkdtempSync(path.join(os.tmpdir(),"pt-data-"))});assert.equal((await fetch(base+"/api/dev/motion-lab/session",{method:"POST"})).status,404);assert.equal((await fetch(base+"/dev/motion-lab")).status,404);assert.equal((await fetch(base+"/dev/motion-lab-runtime.js")).status,404);assert.equal((await fetch(base+"/dev/motion-lab-launch")).status,404);assert.equal((await fetch(base+"/dev/motion-lab-launch.js")).status,404);});
test("launch bridge rejects anonymous and ordinary members",async t=>{const base=await server(t,{ENABLE_MOTION_LAB:"true",NODE_ENV:"test",AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:"lab_admin"}),auth=createAuthTokenLib({secret:process.env.AUTH_TOKEN_SECRET||"dev-only-secret-change-me"}),member=auth.issueUserToken({userId:"member"}).token;assert.equal((await fetch(base+"/api/dev/motion-lab/session",{method:"POST"})).status,401);assert.equal((await fetch(base+"/api/dev/motion-lab/session",{method:"POST",headers:bearer(member)})).status,403);});
test("authorized launch creates an opaque, short-lived session for the complete module graph",async t=>{const base=await server(t,{ENABLE_MOTION_LAB:"true",NODE_ENV:"production",AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:"lab_admin"}),auth=createAuthTokenLib({secret:process.env.AUTH_TOKEN_SECRET||"dev-only-secret-change-me"}),admin=auth.issueUserToken({userId:"lab_admin"}).token;const launch=await fetch(base+"/api/dev/motion-lab/session",{method:"POST",headers:bearer(admin)}),body=await launch.json(),setCookie=launch.headers.get("set-cookie"),cookie=setCookie.split(";")[0];assert.equal(launch.status,201);assert.equal(body.data.navigateTo,"/dev/motion-lab");assert.match(setCookie,/HttpOnly/i);assert.match(setCookie,/Secure/i);assert.match(setCookie,/SameSite=Lax/i);assert.match(setCookie,/Path=\//i);assert.match(setCookie,/Max-Age=600/i);assert.doesNotMatch(setCookie,new RegExp(admin.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")));assert.doesNotMatch(JSON.stringify(body),/Bearer|token/i);assert.equal(launch.headers.get("location"),null);for(const route of ["/dev/motion-lab","/dev/motion-lab.css","/dev/motion-lab-bootstrap.js","/dev/motion-lab-runtime.js","/dev/motion-lab-assets/phase-e-assets.js","/dev/motion-lab-assets/avatar-profiles.js","/dev/motion-lab-assets/push-up-motion-spec.js","/dev/motion-lab-assets/squat-motion-spec.js","/dev/motion-lab-assets/lower-body-spatial-policy.js","/dev/motion-lab-assets/motion-spec-clip.js","/vendor/three/build/three.module.js","/vendor/three/examples/jsm/loaders/GLTFLoader.js","/vendor/three/examples/jsm/utils/BufferGeometryUtils.js","/motion/assets/phase-e/canonical-avatar.glb","/dev/motion-lab-avatar-assets/avaturn-push-up-source.glb","/dev/motion-lab-assets/supported-mini-squat-clip.js"]){const response=await fetch(base+route,{headers:{cookie}});assert.equal(response.status,200,route);if(route.endsWith(".js"))assert.match(response.headers.get("content-type")||"",/javascript/,route);await response.arrayBuffer();}assert.equal((await fetch(base+"/dev/motion-lab-assets/push-up-motion-spec.js")).status,401);assert.equal((await fetch(base+"/dev/motion-lab-assets/squat-motion-spec.js")).status,401);assert.equal((await fetch(base+"/motion/assets/phase-e/canonical-avatar.glb")).status,401);assert.equal((await fetch(base+"/dev/motion-lab-avatar-assets/avaturn-push-up-source.glb")).status,401);assert.equal((await fetch(base+"/dev/motion-lab-avatar-assets/supported-mini-squat-v1.glb",{headers:{cookie}})).status,404);assert.equal((await fetch(base+"/motion-lab/assets/supported-mini-squat-v1.glb",{headers:{cookie}})).status,404);});
test("expired and invalid Motion Lab sessions are rejected",async t=>{const base=await server(t,{ENABLE_MOTION_LAB:"true",NODE_ENV:"test",AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:"lab_admin"},{motionLabSessionTtlMs:10}),auth=createAuthTokenLib({secret:process.env.AUTH_TOKEN_SECRET||"dev-only-secret-change-me"}),admin=auth.issueUserToken({userId:"lab_admin"}).token,launch=await fetch(base+"/api/dev/motion-lab/session",{method:"POST",headers:bearer(admin)}),cookie=launch.headers.get("set-cookie").split(";")[0];assert.equal((await fetch(base+"/dev/motion-lab",{headers:{cookie:"PocketPTMotionLabSession=invalid-session-value-that-is-long-enough"}})).status,401);await new Promise(resolve=>setTimeout(resolve,20));assert.equal((await fetch(base+"/dev/motion-lab",{headers:{cookie}})).status,401);});
test("logout revokes issued Motion Lab sessions",async t=>{const base=await server(t,{ENABLE_MOTION_LAB:"true",NODE_ENV:"test",AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:"lab_admin"}),auth=createAuthTokenLib({secret:process.env.AUTH_TOKEN_SECRET||"dev-only-secret-change-me"}),admin=auth.issueUserToken({userId:"lab_admin"}).token,launch=await fetch(base+"/api/dev/motion-lab/session",{method:"POST",headers:bearer(admin)}),cookie=launch.headers.get("set-cookie").split(";")[0];await fetch(base+"/api/auth/logout",{method:"POST",headers:{...bearer(admin),cookie}});assert.equal((await fetch(base+"/dev/motion-lab",{headers:{cookie}})).status,401);});
test("Admin Motion Lab launcher uses a trusted first-party session handoff", () => {
  const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  const dashboard = read("public/dashboard.html");
  const directory = read("public/admin-home.html");
  const launcher = read("public/admin-motion-lab-launch.js");
  const handoff = read("motion-lab/motion-lab-launch.js");
  for (const html of [dashboard, directory]) {
    assert.match(html, /src="\/admin-motion-lab-launch\.js\?/);
    assert.doesNotMatch(html, /href="\/dev\/motion-lab"/);
  }
  assert.match(launcher, /new URL\("\/dev\/motion-lab-launch", backendOrigin\)/);
  assert.match(launcher, /window\.open\("about:blank", "_blank"\)/);
  assert.match(launcher, /window\.location\.assign\(handoff\.href\)/);
  assert.match(launcher, /handoff\.hash = new URLSearchParams\(\{ ticket: data.ticket \}\)/);
  assert.match(handoff, /history\.replaceState/);
  assert.match(handoff, /"https:\/\/milelefit\.com"/);
  assert.match(handoff, /ALLOWED_OPENER_ORIGINS\.has\(event\.origin\)/);
  assert.doesNotMatch(handoff, /postMessage\([^;]+, "\*"\)/);
  assert.match(handoff, /Authorization: `Bearer \$\{event\.data\.token\}`/);
  assert.match(handoff, /credentials: "include"/);
  const session = handoff.indexOf('fetch("/api/dev/motion-lab/session"');
  const readiness = handoff.indexOf('fetch("/api/dev/motion-lab/readiness"');
  assert.ok(session >= 0 && readiness > session);
  assert.ok(handoff.indexOf('report("readiness_check_pass")') < handoff.indexOf("window.location.replace"));
  assert.doesNotMatch(handoff, /location\.(?:href|replace).*token/);
});

test("Motion Lab launch passes are authorized, single-use and first-party", async t => {
  const base = await server(t, { ENABLE_MOTION_LAB: "true", NODE_ENV: "test", AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS: "lab_admin" });
  const auth = createAuthTokenLib({ secret: process.env.AUTH_TOKEN_SECRET || "dev-only-secret-change-me" });
  const token = auth.issueUserToken({ userId: "lab_admin" }).token;
  const issue = headers => fetch(base + "/api/dev/motion-lab/ticket", { method: "POST", headers });
  const redeem = (ticket, headers = {}) => fetch(base + "/api/dev/motion-lab/ticket/redeem", {
    method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify({ ticket })
  });
  assert.equal((await issue({})).status, 401);
  const response = await issue(bearer(token));
  assert.equal(response.status, 201);
  assert.equal(response.headers.get("set-cookie"), null);
  const { data: { ticket } } = await response.json();
  assert.equal((await redeem(ticket, { "Sec-Fetch-Site": "cross-site" })).status, 403);
  const session = await redeem(ticket);
  assert.equal(session.status, 201);
  const cookie = session.headers.get("set-cookie").split(";")[0];
  assert.equal((await redeem(ticket)).status, 401);
  assert.equal((await fetch(base + "/dev/motion-lab-avatar-assets/rashad_rugby_kit.glb", { headers: { cookie }, method: "HEAD" })).status, 200);
  assert.equal((await fetch(base + "/dev/motion-lab-avatar-assets/rashad_rugby_kit.glb", { method: "HEAD" })).status, 401);
});

test("readiness returns bounded diagnostics for every session state",async t=>{const logs=[],logger={info:(label,details)=>logs.push({label,details}),warn(){},error(){},log(){}},base=await server(t,{ENABLE_MOTION_LAB:"true",NODE_ENV:"test",AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:"lab_admin"},{motionLabSessionTtlMs:30,logger}),auth=createAuthTokenLib({secret:process.env.AUTH_TOKEN_SECRET||"dev-only-secret-change-me"}),admin=auth.issueUserToken({userId:"lab_admin"}).token,read=async cookie=>{const response=await fetch(base+"/api/dev/motion-lab/readiness",cookie?{headers:{cookie}}:{});return{status:response.status,body:await response.json()};};let result=await read();assert.equal(result.status,401);assert.equal(result.body.error.code,"cookie_missing");result=await read("PocketPTMotionLabSession=short");assert.equal(result.body.error.code,"cookie_malformed");result=await read(`PocketPTMotionLabSession=${"a".repeat(43)}`);assert.equal(result.body.error.code,"session_not_found");const launch=await fetch(base+"/api/dev/motion-lab/session",{method:"POST",headers:bearer(admin)}),cookie=launch.headers.get("set-cookie").split(";")[0];result=await read(cookie);assert.equal(result.status,200);assert.equal(result.body.data.ready,true);await new Promise(resolve=>setTimeout(resolve,40));result=await read(cookie);assert.equal(result.body.error.code,"session_expired");const diagnostics=logs.filter(entry=>entry.label==="[motion-lab-auth]").map(entry=>entry.details);assert.deepEqual(diagnostics.filter(entry=>entry.event==="readiness_checked").map(entry=>entry.state),["cookie_missing","cookie_malformed","session_not_found","valid_session","session_expired"]);const creation=diagnostics.find(entry=>entry.event==="session_created");assert.equal(creation.sessionCreated,true);assert.equal(creation.cookieName,"PocketPTMotionLabSession");assert.ok(creation.sessionIdPrefix.length<=8);assert.equal(creation.expirationSeconds,0);assert.equal(Object.hasOwn(creation,"sessionId"),false);});

test("launch failures and diagnostics are bounded and contain no credentials",()=>{const handoff=fs.readFileSync(path.join(__dirname,"../motion-lab/motion-lab-launch.js"),"utf8");for(const code of ["failure_message_origin_invalid","failure_auth_token_missing","failure_session_post_rejected","cookie_missing","cookie_malformed","session_not_found","session_expired"])assert.match(handoff,new RegExp(code));assert.doesNotMatch(handoff,/document\.cookie|report\([^)]*token|postMessage\([^;]*event\.data\.token/);});
test("static shell does not load Three or create a renderer",()=>{const html=fs.readFileSync(path.join(__dirname,"../motion-lab/index.html"),"utf8");assert.match(html,/Initialize Runtime/);assert.doesNotMatch(html,/three\.module|disposable-motion-session|WebGLRenderer/);assert.match(html,/Avatar|Skeleton|Animation|Anatomy|Muscle Metadata/i);});
test("lab is one-way isolated and has controlled failures only",()=>{const core=["public/index.html","public/dashboard.js","public/exercise-library.js"].map(f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8")).join("\n");assert.doesNotMatch(core,/MotionLabRuntime|motion-lab-bootstrap|motion-lab-runtime|phase-e-assets/);const runtime=fs.readFileSync(path.join(__dirname,"../motion-lab/motion-lab-runtime.js"),"utf8");for(const hook of ["dependency","webgl","renderer_init","runtime","context_loss","timeout","abort"])assert.match(runtime,new RegExp(hook));assert.doesNotMatch(runtime,/FBXLoader|Ch18|Silly Dancing/i);assert.match(runtime,/loadAvatar/);assert.match(runtime,/loadAnimation/);});
test("diagnostic contract has bounded safe statuses",()=>{const lab=require("../motion-lab/motion-lab-runtime");assert.deepEqual(Object.keys(lab.STATUS),["not_run","running","pass","fail","unavailable","aborted"]);assert.deepEqual(lab.result("avatar_asset","fail",4,"Bearer secret"),{stage:"avatar_asset",status:"fail",elapsedMs:4,code:"Bearer [redacted]"});});

test("workout demo publication needs the Lab session and explicit same-origin review", async t => {
  const base = await server(t, {
    ENABLE_MOTION_LAB: "true", NODE_ENV: "test", AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS: "lab_admin"
  });
  const auth = createAuthTokenLib({ secret: process.env.AUTH_TOKEN_SECRET || "dev-only-secret-change-me" });
  const token = auth.issueUserToken({ userId: "lab_admin" }).token;
  const launch = await fetch(base + "/api/dev/motion-lab/session", { method: "POST", headers: bearer(token) });
  assert.equal(launch.status, 201);
  const cookie = launch.headers.get("set-cookie").split(";")[0];
  const admin = "/api/dev/motion-lab/workout-demonstrations";
  const publicCatalog = "/api/workout-demonstrations";
  const video = fs.readFileSync(path.join(__dirname, "../public/workout-visuals/mini-squat-coach-v1.mp4"));
  const put = (id, headers, bytes = video) => fetch(base + admin + "/" + id, {
    method: "PUT", headers: { "content-type": "video/mp4", ...headers }, body: bytes
  });
  const review = { cookie, origin: base, "x-milele-demo-review": "confirmed" };

  assert.equal((await put("mini_squat", {})).status, 401);
  assert.equal((await put("mini_squat", { ...review, origin: "https://example.invalid" })).status, 403);
  assert.equal((await put("mini_squat", { cookie, origin: base })).status, 403);
  assert.equal((await put("unrecognized_movement", review)).status, 404);
  assert.equal((await put("glute_bridge", {})).status, 401);
  assert.equal((await put("glute_bridge", { cookie, origin: base })).status, 403);
  assert.equal((await put("mini_squat", review, Buffer.alloc(32))).status, 415);
  assert.deepEqual((await (await fetch(base + publicCatalog)).json()).demos, {});
  const directory = await (await fetch(base + admin, { headers: { cookie } })).json();
  assert.ok(directory.movements.some(item => item.id === "weight_shift"));
  assert.equal(directory.movements.find(item => item.id === "mini_squat").approvedPreset, "coach-mini-squat");
  const bridge = directory.movements.find(item => item.id === "glute_bridge");
  assert.equal(bridge.draftExerciseId, "glute_bridge");
  assert.equal(bridge.draftSource, "metadata");
  assert.equal(bridge.published, false);
  const authoring = await fetch(base + "/api/dev/motion-lab/exercise-draft/weight_shift?mode=authoring", { headers: { cookie } });
  assert.equal(authoring.status, 200);
  assert.equal((await authoring.json()).spec.exerciseId, "weight_shift");

  const result = await put("weight_shift", review);
  assert.equal(result.status, 201);
  const item = await result.json();
  const updated = await (await fetch(base + admin, { headers: { cookie } })).json();
  assert.equal(updated.movements.find(move => move.id === "weight_shift").published, true);
  assert.deepEqual((await (await fetch(base + publicCatalog)).json()).demos, { weight_shift: item.url });
  const media = await fetch(base + item.url, { headers: { range: "bytes=0-31" } });
  assert.equal(media.status, 206);
  assert.equal(media.headers.get("content-type"), "video/mp4");
  assert.deepEqual(Buffer.from(await media.arrayBuffer()), video.subarray(0, 32));
  assert.equal((await fetch(base + item.url.replace("weight_shift", "mini_squat"))).status, 404);
});
