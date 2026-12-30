"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const {collectInventory, auditInventory, movementRoutes} = require("../scripts/route-authorization-inventory");
const mi = `const ui = "/dev/movement-intelligence"; const api = "/api/dev/movement-intelligence";
app.get(ui,gate,handler); app.get(ui+"/assets/:filename",gate,handler);
router.get("/sessions",handler); router.get("/sessions/:id",handler);
router.post("/sessions",handler); router.put("/sessions/:id/feedback",handler);
router.delete("/sessions/:id",handler); app.use(api,router);`;
const expected = ["GET /dev/movement-intelligence", "GET /dev/movement-intelligence/assets/:filename",
  "GET /api/dev/movement-intelligence/sessions", "GET /api/dev/movement-intelligence/sessions/:id",
  "POST /api/dev/movement-intelligence/sessions", "PUT /api/dev/movement-intelligence/sessions/:id/feedback",
  "DELETE /api/dev/movement-intelligence/sessions/:id"];
test("MI source paths include both private pages and all five API methods",()=>{
  assert.deepEqual(movementRoutes(mi).sort(),expected.sort());
});
test("MI source discovery includes new literal routes and fails on unsupported route expressions or missing mount",()=>{
  assert.ok(movementRoutes(mi+'\nrouter.get("/new",handler);').includes("GET /api/dev/movement-intelligence/new"));
  assert.throws(()=>movementRoutes(mi+'\nrouter.get(dynamicPath,handler);'),/source drift/);
  assert.throws(()=>movementRoutes(mi.replace('app.use(api,router);','')),/API mount/);
});
test("inventory includes reviewed modules and shell and detects missing mount",t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"route-inventory-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const write=(file,source)=>{const f=path.join(dir,file);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,source);};
  const server=`app.get("/health",handler); installAdminWorkspaceRoutes({app}); installCommunityCardRoutes({app}); installMovementIntelligence({app}); app.use(express.static(PUBLIC_DIR));`;
  write("server.js",server);write("world-bridge-server.js","installRugbyProfileRoutes({app});");
  write("src/routes/adminWorkspaceRoutes.js","app.get('/api/admin/workspace',handler);");
  write("src/routes/communityCardRoutes.js","app.get('/api/me/community-card',handler); app.put('/api/me/community-card',handler);");
  write("src/routes/rugbyProfileRoutes.js","app.get('/api/me/rugby/evidence',handler);");
  write("src/motion-intelligence/routes.js",mi);write("public/community-entrance.html","<!doctype html>");
  assert.deepEqual(collectInventory(dir),[...expected,"GET /health","GET /api/admin/workspace","GET /api/me/community-card","PUT /api/me/community-card","GET /api/me/rugby/evidence","GET /community-entrance.html"].sort());
  write("server.js",server.replace("installCommunityCardRoutes({app});",""));
  assert.throws(()=>collectInventory(dir),/installer/);
});
test("audit retains missing, stale, duplicate and incomplete controls",()=>{
  const ok={method:"GET",path:"/ok",authentication:"required",ownership:"self",publicOutput:"private"};
  const result=auditInventory(["GET /ok","GET /missing"],[ok,ok,{method:"POST",path:"/stale",authentication:"public"},{method:"POST",path:"/mi",authentication:"owner-motion-lab-session",ownership:"owner",featureFlag:"ENABLE_MOVEMENT_INTELLIGENCE",publicOutput:"private"}]);
  assert.deepEqual(result,{missing:["GET /missing"],stale:["POST /mi","POST /stale"],duplicates:["GET /ok"],incomplete:["POST /mi","POST /stale"]});
});

test("Council constant-prefix routes are inventoried without hiding expression drift",()=>{
 const {councilRoutes}=require("../scripts/route-authorization-inventory");
 const source='const councilPath="/api/admin/business-os/command/council"; app.get(councilPath,guard,handler); app.post(councilPath+"/:sessionId/advance",guard,handler);';
 assert.deepEqual(councilRoutes(source),["GET /api/admin/business-os/command/council","POST /api/admin/business-os/command/council/:sessionId/advance"]);
 assert.throws(()=>councilRoutes(source.replace('const councilPath="/api/admin/business-os/command/council";','')),/Council path constant/);
 assert.throws(()=>councilRoutes(source.replace('+"/:sessionId/advance"','+dynamicSuffix')),/unrecognized Council/);
 assert.deepEqual(councilRoutes('app.get("/other",handler);'),[]);
});
