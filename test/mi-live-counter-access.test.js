'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),express=require('express'),vm=require('node:vm');
const {createWorldBridge}=require('../src/world/worldBridge');
const env={ENABLE_MOTION_LAB:'true',ENABLE_MOVEMENT_INTELLIGENCE:'true',MOVEMENT_INTELLIGENCE_OWNER_USER_ID:'owner'};
async function fixture(t,config={}){
 let now=1000,revoked=false;
 const bridge=createWorldBridge({env:{...env,...config},rootDir:require('node:path').resolve(__dirname,'..'),now:()=>now,ttlMs:60000,secureCookie:false,isRevokedJti:()=>revoked});
 const app=express();bridge.register(app);const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 t.after(()=>{server.closeAllConnections();server.close();});
 function session(auth={userId:'owner',providerVerified:true,provider:'verified'},room='lions_den',recording=true){
  const entry=bridge.exchangeTicket(bridge.createTicket({...auth,jti:'session-token'},room,recording).ticket);
  return {cookie:bridge.constants.ARENA_COOKIE+'='+entry.credential,payload:bridge.bootstrap(entry.session)};
 }
 const request=(cookie='',query='')=>fetch('http://127.0.0.1:'+server.address().port+'/api/game/mi-counter.js'+query,{headers:{cookie}});
 return {session,request,expire:()=>{now+=60001;},revoke:()=>{revoked=true;}};
}
test('only configured verified owner in recording session gets counter capability and minimal executable bundle',async t=>{
 const f=await fixture(t),owner=f.session();
 assert.equal(owner.payload.experimentalPushupCounter,true);
 const r=await f.request(owner.cookie);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');
 assert.match(r.headers.get('vary'),/Cookie/);
 const source=await r.text();assert.doesNotMatch(source,/buildArmClip|assetLibrary|universal-front-sequence/);
 const context=vm.createContext({});vm.runInContext(source,context);
 assert.equal(typeof context.PocketPTMILiveCounter.fromMoveNet,'function');
 const attempt=context.PocketPTMILiveCounter.createLiveAttempt({side:'left'});
 assert.equal(attempt.snapshot().officialScoring,false);assert.equal(context.PocketPTMIUniversal,undefined);
});
test('unsigned, other-owner, unverified, bypass, wrong-room and non-recording sessions cannot fetch cached bundle',async t=>{
 const f=await fixture(t);assert.equal((await f.request(f.session().cookie)).status,200);
 const invalid=[
  f.session({userId:'other',providerVerified:true,provider:'verified'}),
  f.session({userId:'owner',providerVerified:false,provider:'verified'}),
  f.session({userId:'owner',providerVerified:true,provider:'pilot_bypass'}),
  f.session({userId:'owner',providerVerified:true,provider:'verified',identityClass:'pilot_bypass'}),
  f.session(undefined,'community'),f.session(undefined,'lions_den',false)
 ];
 for(const entry of invalid){
  assert.equal(entry.payload.experimentalPushupCounter,undefined);
  const r=await f.request(entry.cookie,'?owner=owner&experimentalPushupCounter=true');
  assert.equal(r.status,404);assert.equal(r.headers.get('cache-control'),'private, no-store');
 }
 assert.equal((await f.request()).status,404);
 f.revoke();assert.equal((await f.request(f.session().cookie)).status,404);
});
test('expired owner session and disabled/missing policy cannot expose a counter',async t=>{
 const f=await fixture(t),owner=f.session();f.expire();assert.equal((await f.request(owner.cookie)).status,404);
 for(const config of [{ENABLE_MOTION_LAB:'false'},{ENABLE_MOVEMENT_INTELLIGENCE:'false'},{MOVEMENT_INTELLIGENCE_OWNER_USER_ID:''}]){
  const other=await fixture(t,config),entry=other.session();
  assert.equal(entry.payload.experimentalPushupCounter,undefined);assert.equal((await other.request(entry.cookie)).status,404);
 }
});

test('production app wiring supplies the same configured policy to the arena counter gate',async t=>{
 const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mi-counter-app-'));
 const app=require('../world-bridge-server').createWorldBridgeApp({dataDir:dir,env:{...process.env,...env,NODE_ENV:'test'},worldBridgeSecureCookie:false});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 t.after(()=>{server.closeAllConnections();server.close();fs.rmSync(dir,{recursive:true,force:true});});
 const bridge=app.locals.pocketPTWorldBridge;
 const entry=bridge.exchangeTicket(bridge.createTicket({userId:'owner',providerVerified:true,provider:'verified'},'lions_den',true).ticket);
 const headers={cookie:bridge.constants.ARENA_COOKIE+'='+entry.credential};
 const base='http://127.0.0.1:'+server.address().port;
 const bootstrap=await fetch(base+'/api/game/bootstrap',{headers});assert.equal(bootstrap.status,200);
 assert.equal((await bootstrap.json()).data.experimentalPushupCounter,true);
 const bundle=await fetch(base+'/api/game/mi-counter.js',{headers});assert.equal(bundle.status,200);assert.equal(bundle.headers.get('cache-control'),'private, no-store');
 assert.equal((await fetch(base+'/api/game/mi-counter.js')).status,404);
});
