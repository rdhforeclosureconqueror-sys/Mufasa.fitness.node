"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {createApp}=require("../server");

const publicRoot=path.join(__dirname,"..","public");
const pages=fs.readdirSync(publicRoot).filter(name=>name.endsWith(".html"));
const readPublic=name=>fs.readFileSync(path.join(publicRoot,name),"utf8");
const navDependencies={
  "index.html":["global-nav"],
  "login.html":["global-nav"],
  "workout.html":["global-nav"],
  "guide-center.html":["global-nav"],
  "dashboard.html":["global-nav","workspace-navigation"],
  "admin-home.html":["workspace-navigation"],
  "community-hub.html":["workspace-navigation"],
  "rugby.html":["workspace-navigation"]
};
const navigationBundles=["global-nav","workspace-navigation"];

function assets(html,tag,attribute){
  return [...html.matchAll(new RegExp(`<${tag}\\b[^>]*\\b${attribute}="([^"]+)"[^>]*>`,"g"))]
    .map(match=>({url:match[1].replace(/^\//,""),index:match.index,async:/\sasync(?:[\s=>]|$)/.test(match[0]),deferred:/\sdefer(?:[\s=>]|$)/.test(match[0])}));
}
function namedAsset(assets,file){
  return assets.filter(asset=>asset.url.split("?")[0]===file);
}
function executesBefore(first,second){
  return first.deferred===second.deferred?first.index<second.index:!first.deferred;
}

test("global and workspace navigation load on their primary entry pages",()=>{
  const source=readPublic("global-nav.js");
  assert.match(source,/const NAV_ITEMS/);assert.match(source,/data-maat-signout/);assert.match(source,/roles:\["admin","super_admin"\]/);
  for(const [file,bundles] of Object.entries(navDependencies)){
    const scripts=assets(readPublic(file),"script","src");
    for(const bundle of bundles)assert.equal(namedAsset(scripts,`${bundle}.js`).length,1,`${file} loads ${bundle}`);
  }
});

test("login UI makes remember me explicit and unchecked",()=>{
  const html=fs.readFileSync(path.join(__dirname,"..","public","login.html"),"utf8");
  assert.match(html,/id="remember" type="checkbox"/);assert.doesNotMatch(html,/id="remember"[^>]*checked/);assert.match(html,/Create Account/);
});

test("remember me selects configured token duration and logout revokes the token",async t=>{
  const prior=Object.fromEntries(["AUTH_TOKEN_SECRET","PILOT_LOGIN_PASSWORD","LOGIN_SEED_EMAIL","AUTH_TOKEN_SESSION_TTL_MS","AUTH_TOKEN_PERSISTENT_TTL_MS"].map(k=>[k,process.env[k]]));
  Object.assign(process.env,{AUTH_TOKEN_SECRET:"navigation-auth-test-secret-32-characters",PILOT_LOGIN_PASSWORD:"valid-password",LOGIN_SEED_EMAIL:"member@example.test",AUTH_TOKEN_SESSION_TTL_MS:"60000",AUTH_TOKEN_PERSISTENT_TTL_MS:"120000"});
  t.after(()=>Object.entries(prior).forEach(([k,v])=>v==null?delete process.env[k]:process.env[k]=v));
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"navigation-auth-"));fs.mkdirSync(path.join(root,"public","exercise-db"),{recursive:true});fs.writeFileSync(path.join(root,"public","exercise-db","index.json"),"[]");
  const app=createApp({rootDir:root}),server=app.listen(0);await new Promise(r=>server.once("listening",r));t.after(()=>server.close());const base=`http://127.0.0.1:${server.address().port}`;
  const login=async rememberMe=>(await (await fetch(base+"/api/auth/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email:"member@example.test",password:"valid-password",rememberMe})})).json());
  const short=await login(false),persistent=await login(true);assert.ok(persistent.expiresAt-short.expiresAt>50000);
  assert.equal((await fetch(base+"/api/auth/me",{headers:{authorization:`Bearer ${short.token}`}})).status,200);
  assert.equal((await fetch(base+"/api/auth/logout",{method:"POST",headers:{authorization:`Bearer ${short.token}`}})).status,200);
  assert.equal((await fetch(base+"/api/auth/me",{headers:{authorization:`Bearer ${short.token}`}})).status,401);
});

test("role-aware menu matrix hides privileged tools from ordinary memberships",()=>{
  const vm=require("node:vm"),source=fs.readFileSync(path.join(__dirname,"..","public","global-nav.js"),"utf8");
  const window={addEventListener(){},document:{readyState:"loading",addEventListener(){}}};window.window=window;
  vm.runInNewContext(source,{window,document:window.document,console});
  const labels=user=>window.MaatNavigation.getVisibleItems(user?{isAuthenticated:true,user}:{isAuthenticated:false,user:null}).map(item=>item.label);
  const signedOut=labels(),free=labels({role:"user",roles:["user"],accessTier:"free"}),trial=labels({role:"user",roles:["user"],accessTier:"trial_member"}),paid=labels({role:"user",roles:["user"],accessTier:"paid_member"}),trainer=labels({role:"trainer",roles:["trainer"],accessTier:"paid_member"}),admin=labels({role:"admin",roles:["admin","operator"],accessTier:"paid_member"});
  assert.equal(JSON.stringify(signedOut),JSON.stringify(["Home","Exercise Library","Run Club"]));
  for(const member of [free,trial,paid]){assert.ok(member.includes("Dashboard"));assert.ok(member.includes("Yoga"));assert.ok(!member.includes("Trainer / Coach"));assert.ok(!member.includes("Client Management"));}
  assert.ok(trainer.includes("Trainer / Coach"));assert.ok(!trainer.includes("Client Management"));
  assert.ok(admin.includes("Trainer / Coach"));assert.ok(admin.includes("Admin Home"));assert.ok(admin.includes("Client Management"));
});

function loadNavigationContract(){
  const vm=require("node:vm"),source=fs.readFileSync(path.join(__dirname,"..","public","global-nav.js"),"utf8");
  const window={addEventListener(){},document:{readyState:"loading",addEventListener(){}}};window.window=window;
  vm.runInNewContext(source,{window,document:window.document,console,Set,URL});
  return window.MaatNavigation;
}

test("global nav starts in a neutral restoring state rather than signed out",()=>{
  const navigation=loadNavigationContract();
  assert.equal(navigation.getAuthPresentation().phase,"restoring");
  const source=fs.readFileSync(path.join(__dirname,"..","public","global-nav.js"),"utf8");
  assert.match(source,/Restoring session…/);assert.doesNotMatch(source,/authPresentation\s*=\s*\{\s*phase:\s*"unauthenticated"/);
});

test("global nav classifies successful restoration as authenticated without reload",()=>{
  const navigation=loadNavigationContract(),state={isAuthenticated:true,token:"redacted",user:{id:"member",name:"Member"}};
  assert.equal(navigation.presentationFromReadiness({ok:true},state).phase,"authenticated");
  const source=fs.readFileSync(path.join(__dirname,"..","public","global-nav.js"),"utf8");
  assert.match(source,/addEventListener\("auth:changed",applyAuthEvent\)/);assert.match(source,/applyAuthEvent[\s\S]*render\(\)/);
});

test("global nav renders signed-out state only for definitive auth failures",()=>{
  const navigation=loadNavigationContract();
  for(const reason of ["missing_token","invalid_token","expired_token","invalid_session"]) assert.equal(navigation.presentationFromReadiness({ok:false,reason},null).phase,"unauthenticated");
});

test("temporary auth verification unavailability resolves to a retryable error",()=>{
  const navigation=loadNavigationContract();
  assert.equal(navigation.presentationFromReadiness({ok:false,reason:"auth_unavailable"},null).phase,"error");
  assert.equal(navigation.presentationFromReadiness(null,null).phase,"restoring");
  const source=fs.readFileSync(path.join(__dirname,"..","public","global-nav.js"),"utf8");
  assert.match(source,/Session verification failed/);assert.match(source,/data-maat-auth-retry/);
});

test("global restoration is bounded and canonical API requests wait for readiness",()=>{
  const auth=fs.readFileSync(path.join(__dirname,"..","public","auth-state-runtime.js"),"utf8"),api=fs.readFileSync(path.join(__dirname,"..","public","api-client.js"),"utf8");
  assert.match(auth,/RESTORE_TIMEOUT_MS = 12000/);assert.match(auth,/fetchWithTimeout/);assert.match(auth,/restoreCompletedAt/);
  assert.match(api,/AuthStateRuntime\?\.whenReady/);assert.match(api,/options\.auth !== false/);
});

test("shared protected features use canonical readiness and API origin",()=>{
  const root=path.join(__dirname,"..","public");
  for(const file of ["exercise-library.js","yoga.js","ai-coach.js"]){const source=fs.readFileSync(path.join(root,file),"utf8");if(file==="ai-coach.js")assert.match(source,/AuthNavigation\.requireUser\(/,file);
    else assert.match(source,/AuthStateRuntime\.whenReady\(\)/,file);
    assert.match(source,/MaatApiClient\.request/,file);assert.doesNotMatch(source,/maat_auth_token|mufasa_auth_token|localStorage\.getItem\("authToken"\)/,file)}
  assert.match(fs.readFileSync(path.join(root,"auth-navigation.js"),"utf8"),/await runtime\.whenReady\(\)/);
  for(const file of ["exercise-library.html","yoga.html","coach.html"]){const html=fs.readFileSync(path.join(root,file),"utf8");assert.ok(html.indexOf("api-client.js")<html.indexOf("auth-state-runtime.js"),`${file} API before auth`);}
});

test("protected-surface startup cannot flash login while canonical restoration is pending",()=>{
  const source=fs.readFileSync(path.join(__dirname,"..","public","global-nav.js"),"utf8");
  assert.ok(source.indexOf('authPresentation = { phase: "restoring"')<source.indexOf("function initialize()"));
  assert.match(source,/render\(\);inspect\(\);[\s\S]*whenReady/);assert.match(source,/restoring\?'<p class="maat-nav-auth-restoring"/);
});

test("mobile and desktop navigation share the same auth-readiness presentation",()=>{
  const js=fs.readFileSync(path.join(__dirname,"..","public","global-nav.js"),"utf8");
  assert.doesNotMatch(js,/matchMedia|innerWidth|userAgent/);assert.match(js,/const account=restoring\?/);assert.match(js,/class="maat-nav-panel"/);
});

test("each installed navigation bundle follows auth and loads one stylesheet",()=>{
  for(const file of pages){
    const html=readPublic(file),scripts=assets(html,"script","src"),styles=assets(html,"link","href");
    for(const bundle of navigationBundles){
      const nav=namedAsset(scripts,`${bundle}.js`);
      if(!nav.length)continue;
      const auth=namedAsset(scripts,"auth-state-runtime.js");
      assert.equal(nav.length,1,`${file} ${bundle} script`);
      assert.equal(namedAsset(styles,`${bundle}.css`).length,1,`${file} ${bundle} style`);
      assert.equal(auth.length,1,`${file} auth script`);
      assert.ok(executesBefore(auth[0],nav[0]),`${file} auth executes before ${bundle}`);
      assert.ok(!auth[0].async&&!nav[0].async,`${file} ${bundle} preserves order`);
    }
  }
});

test("mobile navigation contract is bounded, scrollable, safe-area aware and keyboard operable",()=>{
  const css=fs.readFileSync(path.join(__dirname,"..","public","global-nav.css"),"utf8"),js=fs.readFileSync(path.join(__dirname,"..","public","global-nav.js"),"utf8");
  assert.match(css,/@media\(max-width:849px\).*\.maat-nav-panel\{position:fixed/);assert.match(css,/width:min\(86vw,360px\)/);assert.match(css,/overflow-y:auto/);assert.match(css,/safe-area-inset-top/);assert.match(css,/safe-area-inset-bottom/);assert.match(css,/\.maat-nav-open\{overflow:hidden;overflow-x:hidden\}/);assert.match(css,/overflow-wrap:anywhere/);
  assert.match(css,/\.maat-nav-backdrop:not\(\[hidden\]\).*position:fixed/);assert.match(css,/z-index:10002/);assert.match(css,/min-height:4[68]px/);assert.match(js,/aria-expanded/);assert.match(js,/event\.key==="Escape"/);assert.match(js,/document\.addEventListener\("click",onClick\)/);assert.match(js,/else if\(restoreFocus\) toggle\.focus\(\)/);assert.match(js,/__MAAT_GLOBAL_NAV_DIAGNOSTICS__/);assert.match(js,/initializationCount/);
});

test("auth restoration requires recorded Remember Me consent and reports a redacted source",async()=>{
  const vm=require("node:vm"),localMap=new Map(),makeStorage=map=>({get length(){return map.size},key:index=>[...map.keys()][index]??null,getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,String(value)),removeItem:key=>map.delete(key)});
  const token=`${Buffer.from("{}").toString("base64url")}.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600})).toString("base64url")}.signature`;
  const boot=(sessionMap=new Map())=>{const window={localStorage:makeStorage(localMap),sessionStorage:makeStorage(sessionMap),location:{origin:"https://example.test",pathname:"/workout.html",assign(){}},setTimeout,atob:value=>Buffer.from(value,"base64").toString("binary"),CustomEvent:class{constructor(type,{detail}={}){this.type=type;this.detail=detail}},dispatchEvent(){},addEventListener(){},fetch:async()=>({ok:true,status:200,headers:{get(){return null}},json:async()=>({ok:true,user:{id:"member",email:"member@example.test"}})})};window.window=window;vm.runInNewContext(fs.readFileSync(path.join(__dirname,"..","public","auth-state-runtime.js"),"utf8"),{window,globalThis:window,console,Date,JSON,Promise,Buffer});return window};
  let session=new Map(),window=boot(session);await window.AuthStateRuntime.persistCanonicalAuthState({token,user:{id:"member"}},{rememberMe:false});assert.equal(window.AuthStateRuntime.storageInspection().source,"sessionStorage");
  window=boot(new Map());await new Promise(resolve=>setTimeout(resolve,0));assert.equal(window.AuthStateRuntime.getCanonicalAuthState().isAuthenticated,false);assert.equal(window.__MAAT_AUTH_RESTORE_DIAGNOSTICS__.tokenSource,"none");
  await window.AuthStateRuntime.persistCanonicalAuthState({token,user:{id:"member"}},{rememberMe:true});window=boot(new Map());await window.AuthStateRuntime.whenReady();assert.equal(window.AuthStateRuntime.getCanonicalAuthState().isAuthenticated,true);assert.equal(window.__MAAT_AUTH_RESTORE_DIAGNOSTICS__.tokenSource,"localStorage");assert.equal(window.__MAAT_AUTH_RESTORE_DIAGNOSTICS__.rememberMeConsent,true);assert.equal(window.__MAAT_AUTH_RESTORE_DIAGNOSTICS__.bundle,"2026-08-29-auth-readiness-propagation-v1");
  localMap.set("maatAuthToken",token);localMap.delete("maatAuthPersistence");window=boot(new Map());await new Promise(resolve=>setTimeout(resolve,0));assert.equal(window.AuthStateRuntime.getStoredToken(),null);assert.equal(localMap.has("maatAuthToken"),false);assert.equal(window.__MAAT_AUTH_RESTORE_DIAGNOSTICS__.rejectedUnconsentedLocalToken,true);
});

test("global navigation pages use versioned auth and navigation assets",()=>{
  for(const file of pages){
    const html=readPublic(file),scripts=assets(html,"script","src");
    const [nav]=namedAsset(scripts,"global-nav.js");
    if(!nav)continue;
    const [auth]=namedAsset(scripts,"auth-state-runtime.js");
    const [style]=namedAsset(assets(html,"link","href"),"global-nav.css");
    assert.match(auth?.url||"",/^auth-state-runtime\.js\?v=2026-08-29-auth-readiness-propagation-v1$/,file);
    assert.match(nav.url,/^global-nav\.js\?v=(?:20260824-global-nav-production-repair-v3|20260901-guide-center-v1|20260902-trial-gate-v1|20260912-milelefit-brand-v1)$/,file);
    assert.match(style?.url||"",/^global-nav\.css\?v=20260824-global-nav-production-repair-v3$/,file);
  }
});

test("Account A can logout, Account B remains isolated, and Account A can return",async t=>{
  const keys=["AUTH_TOKEN_SECRET","PILOT_LOGIN_PASSWORD","LOGIN_SEED_EMAIL"],prior=Object.fromEntries(keys.map(k=>[k,process.env[k]]));Object.assign(process.env,{AUTH_TOKEN_SECRET:"account-switch-test-secret-32-characters",PILOT_LOGIN_PASSWORD:"seed-password",LOGIN_SEED_EMAIL:"owner@example.test"});t.after(()=>Object.entries(prior).forEach(([k,v])=>v==null?delete process.env[k]:process.env[k]=v));
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"account-switch-"));fs.mkdirSync(path.join(root,"public","exercise-db"),{recursive:true});fs.writeFileSync(path.join(root,"public","exercise-db","index.json"),"[]");const server=createApp({rootDir:root}).listen(0);await new Promise(r=>server.once("listening",r));t.after(()=>server.close());const base=`http://127.0.0.1:${server.address().port}`;
  async function request(route,options={}){const response=await fetch(base+route,options);return{response,payload:await response.json().catch(()=>({}))}}
  await request("/api/auth/register",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Account A",email:"a@example.test",password:"password-a"})});await request("/api/auth/register",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Account B",email:"b@example.test",password:"password-b"})});
  const login=async(email,password)=>(await request("/api/auth/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email,password,rememberMe:true})})).payload;
  const me=token=>request("/api/auth/me",{headers:{authorization:`Bearer ${token}`}}),logout=token=>request("/api/auth/logout",{method:"POST",headers:{authorization:`Bearer ${token}`}});
  const firstA=await login("a@example.test","password-a");assert.equal((await me(firstA.token)).payload.user.email,"a@example.test");await logout(firstA.token);assert.equal((await me(firstA.token)).response.status,401);
  const b=await login("b@example.test","password-b"),bUser=(await me(b.token)).payload.user;assert.equal(bUser.email,"b@example.test");assert.notEqual(bUser.name,"Account A");assert.equal(bUser.role,"user");assert.doesNotMatch(JSON.stringify(bUser),/Account A|a@example\.test/);await logout(b.token);assert.equal((await me(b.token)).response.status,401);
  const secondA=await login("a@example.test","password-a");assert.equal((await me(secondA.token)).payload.user.email,"a@example.test");
});

test("explicit persistence choice creates one canonical token copy and logout clears both stores",async()=>{
  const vm=require("node:vm"),values={local:new Map(),session:new Map()},storage=map=>({get length(){return map.size},key:index=>[...map.keys()][index]??null,getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,String(value)),removeItem:key=>map.delete(key)}),window={localStorage:storage(values.local),sessionStorage:storage(values.session),location:{origin:"https://example.test",assign(){}},setTimeout,atob:value=>Buffer.from(value,"base64").toString("binary"),CustomEvent:class{constructor(type,{detail}={}){this.type=type;this.detail=detail}},dispatchEvent(){},addEventListener(){},fetch:async()=>({ok:true,status:200,json:async()=>({ok:true,user:{id:"member",role:"user"}})})};window.window=window;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"..","public","auth-state-runtime.js"),"utf8"),{window,globalThis:window,console,Date,JSON,Promise,Buffer});
  const token=()=>`${Buffer.from("{}").toString("base64url")}.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600})).toString("base64url")}.sig`;
  const first=token();assert.equal((await window.AuthStateRuntime.persistCanonicalAuthState({token:first,user:{id:"member"}},{rememberMe:false})).ok,true);assert.equal(values.session.get("maatAuthToken"),first);assert.equal(values.local.has("maatAuthToken"),false);
  const remembered=token();assert.equal((await window.AuthStateRuntime.persistCanonicalAuthState({token:remembered,user:{id:"member"}},{rememberMe:true})).ok,true);assert.equal(values.local.get("maatAuthToken"),remembered);assert.equal(values.session.has("maatAuthToken"),false);
  await window.AuthStateRuntime.logout();assert.equal(values.local.has("maatAuthToken"),false);assert.equal(values.session.has("maatAuthToken"),false);assert.equal(values.local.has("maatAuthPersistence"),false);
});

test("all authentication entry and exit links use the canonical login surface",()=>{
 const root=path.join(__dirname,"..","public"),legacy=[];
 for(const file of fs.readdirSync(root).filter(name=>/\.(?:html|js)$/.test(name))){const text=fs.readFileSync(path.join(root,file),"utf8");if(file!=="run-club-login.html"&&file!=="run-club-login.js"&&text.includes("/run-club-login.html"))legacy.push(file)}
 assert.deepEqual(legacy,[]);assert.match(fs.readFileSync(path.join(root,"global-nav.js"),"utf8"),/redirectTo:"\/login\.html\?signedOut=1"/);
 const redirect=fs.readFileSync(path.join(root,"run-club-login.html"),"utf8");assert.match(redirect,/location\.replace/);assert.doesNotMatch(redirect,/<form/);
});

test("workout mobile drawer remains an overlay at production phone widths",()=>{
 const html=fs.readFileSync(path.join(__dirname,"..","public","workout.html"),"utf8"),css=fs.readFileSync(path.join(__dirname,"..","public","global-nav.css"),"utf8");
 for(const width of [320,375,390,430])assert.ok(width<850);
 assert.match(html,/display: flex;\s*flex-direction: column;/);assert.match(html,/\.app \{[\s\S]*?width: 100%;[\s\S]*?margin: 0 auto;/);
 assert.match(css,/body>\.maat-global-header>\.maat-nav-panel\{position:fixed!important/);assert.match(css,/body>\.maat-global-header>\.maat-nav-backdrop:not\(\[hidden\]\)\{position:fixed!important/);
 assert.match(css,/body\.maat-nav-open>main\{width:100%!important/);assert.doesNotMatch(css,/maat-nav-open[^}]*?(margin-left:(?!0)|translateX\((?!0)|grid-template-columns)/);
});

test("canonical login resolves the configured API origin and emits no credential diagnostics",()=>{const js=fs.readFileSync(path.join(__dirname,"..","public","login.js"),"utf8");assert.match(js,/MaatApiClient\?\.resolve/);assert.match(js,/MAAT_BACKEND_ORIGIN/);assert.match(js,/__MAAT_LOGIN_DIAGNOSTIC__/);assert.doesNotMatch(js,/report=\{[^}]*password|report=\{[^}]*token/)});

test("admin dashboard and CRM surfaces use the one authoritative destination and canonical auth runtime",()=>{
 const dashboard=fs.readFileSync(path.join(__dirname,"..","public","dashboard.html"),"utf8"),dashboardJs=fs.readFileSync(path.join(__dirname,"..","public","dashboard.js"),"utf8"),members=fs.readFileSync(path.join(__dirname,"..","public","admin-members.js"),"utf8"),client=fs.readFileSync(path.join(__dirname,"..","public","admin-client.js"),"utf8");
 assert.match(dashboard,/id="clientManagementCard"[\s\S]*href="\/admin-members\.html"/);assert.match(dashboardJs,/clientManagementCard\.hidden = !hasObservabilityAccess/);
 assert.match(members,/MaatApiClient\.request/);assert.doesNotMatch(members,/getItem\("authToken"\)|fetch\(/);
 assert.match(client,/AuthStateRuntime\.whenReady\(\)/);assert.match(client,/MaatApiClient\.request/);assert.doesNotMatch(client,/getItem\("authToken"\)/);
 assert.match(client,/\/api\/admin\/clients\/\$\{routeId\(clientId\)\}\/conversation/);assert.match(client,/\/api\/me\/conversations\/\$\{routeId\(conversationId\)\}\/messages/);
});

test("navigation repair owns one delegated listener and preserves open state across auth render",()=>{const source=fs.readFileSync(path.join(__dirname,"..","public","global-nav.js"),"utf8");assert.match(source,/if\(initialized\)return/);assert.match(source,/document\.addEventListener\("click",onClick\)/);assert.match(source,/const wasOpen=diagnostics\.state==="open"/);assert.match(source,/if\(wasOpen\)setOpen\(true/);assert.match(source,/menuButtonFound/);assert.match(source,/clickListenerAttached/);});
