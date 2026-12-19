"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {installAdminWorkspaceRoutes}=require("../src/routes/adminWorkspaceRoutes");
function invoke(auth,env,role="admin"){
 let handler;const app={get(_path,_auth,fn){handler=fn;}};
 installAdminWorkspaceRoutes({app,requireAuth(){},authorizationResolver:{resolveRole:()=>({role})},env});
 let status=200,body;const res={set(){},status(n){status=n;return this;},json(v){body=v;return this;}};
 handler({auth},res);return {status,body};
}
const env={ENABLE_MOTION_LAB:"true",ENABLE_MOVEMENT_INTELLIGENCE:"true",MOVEMENT_INTELLIGENCE_OWNER_USER_ID:"owner"};
const auth={userId:"owner",providerVerified:true,provider:"verified"};
test("MI navigation is visible only to verified configured owner with both flags",()=>{
 const has=(a,e,r)=>invoke(a,e,r).body?.data?.tools.some(t=>t.id==="movement-intelligence");
 assert.equal(has(auth,env),true);
 assert.equal(has({...auth,userId:"other"},env),false);
 assert.equal(has(auth,{...env,ENABLE_MOVEMENT_INTELLIGENCE:"false"}),false);
 assert.equal(has(auth,{...env,ENABLE_MOTION_LAB:"false"}),false);
 assert.equal(has(auth,{...env,MOVEMENT_INTELLIGENCE_OWNER_USER_ID:""}),false);
 assert.equal(invoke({...auth,providerVerified:false},env).status,403);
 assert.equal(invoke({...auth,provider:"pilot_bypass"},env).status,403);
 assert.equal(invoke(auth,env,"member").status,403);
 assert.ok(invoke(auth,env).body.data.tools.some(t=>t.action==="launch-motion-lab"));
});

test("directory diagnostic identifies owner mismatch without exposing configured identity",()=>{
 assert.equal(invoke(auth,env).body.data.movementIntelligenceStatus,"available");
 assert.equal(invoke({...auth,userId:"other"},env).body.data.movementIntelligenceStatus,"owner_mismatch");
 assert.equal(invoke(auth,{...env,ENABLE_MOVEMENT_INTELLIGENCE:"false"}).body.data.movementIntelligenceStatus,"disabled");
 assert.equal(invoke(auth,{...env,MOVEMENT_INTELLIGENCE_OWNER_USER_ID:""}).body.data.movementIntelligenceStatus,"owner_not_configured");
 assert.doesNotMatch(JSON.stringify(invoke({...auth,userId:"other"},env).body),/"ownerId"/);
});
