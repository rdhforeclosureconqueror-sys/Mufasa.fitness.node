'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=path=>fs.readFileSync(require.resolve('../public/'+path),'utf8');
function session({authenticated=false,reason='missing_token',whenReady}={}){const redirects=[];const location={origin:'https://milelefit.com',pathname:'/rugby-development-review.html',search:'?athleteId=athlete-2',hash:'#history',replace:target=>redirects.push(target)};const user={userId:'admin'};const window={location,AuthStateRuntime:{whenReady:whenReady||(async()=>({ok:authenticated,reason})),getCanonicalAuthState:()=>authenticated?{isAuthenticated:true,token:'test-token',user}:{isAuthenticated:false}}};const context={window,location,URL};vm.runInNewContext(read('auth-navigation.js'),context);vm.runInNewContext(read('rugby-workspace-session.js'),context);return {window,redirects,user};}
test('signed-out workspace returns through canonical sign-in to the exact athlete and section',async()=>{const p=session();await assert.rejects(p.window.RugbyWorkspaceSession.require(),/return to this Rugby HQ page/);assert.equal(p.redirects.length,1);const target=new URL(p.redirects[0],'https://milelefit.com');assert.equal(target.pathname,'/login.html');assert.equal(target.searchParams.get('returnTo'),'/rugby-development-review.html?athleteId=athlete-2#history');});
test('signed-in workspace reuses the current session without redirecting',async()=>{const p=session({authenticated:true});const result=await p.window.RugbyWorkspaceSession.require();assert.equal(result.user.userId,'admin');assert.equal(p.redirects.length,0);});
test('temporary authentication failures do not create sign-in loops',async()=>{const p=session({reason:'auth_unavailable'});await assert.rejects(p.window.RugbyWorkspaceSession.require(),/retry/);assert.equal(p.redirects.length,0);});
test('workspace waits for canonical session initialization',async()=>{let ready;const p=session({authenticated:true,whenReady:()=>new Promise(resolve=>{ready=resolve;})});let finished=false;const result=p.window.RugbyWorkspaceSession.require().then(()=>{finished=true;});await Promise.resolve();assert.equal(finished,false);ready({ok:true});await result;assert.equal(finished,true);});
test('customer Rugby HQ retains self-assessments and routes administrative destinations through Admin Home',()=>{const player=read('rugby-player.html');assert.ok(player.includes('href="/rugby-assessments.html"'));assert.ok(player.includes('/workspace-navigation.js'));assert.ok(!player.includes('href="/rugby-development-review.html"'));const catalog=require('../src/config/adminWorkspaceCatalog');for(const destination of ['/rugby-development-review.html','/rugby-acceptance-checklist.html']){assert.ok(catalog.some(tool=>tool.href===destination));assert.ok(read('rugby-assessments.html').includes('href="'+destination+'"'));}});
test('all protected workspaces load canonical auth and session guard before their entry script',()=>{
 for(const name of ['rugby-assessments','rugby-athlete-review','rugby-development-review']){
  const html=read(name+'.html');
  const scripts=Array.from(html.matchAll(/<script src="([^"]+)" defer>/g),match=>match[1].split('?')[0]);
  const expected=['/auth-state-runtime.js','/auth-navigation.js','/rugby-workspace-session.js','/'+name+'.js'];
  assert.deepEqual(scripts.filter(script=>expected.includes(script)),expected);
  assert.ok(read(name+'.js').includes('await window.RugbyWorkspaceSession.require();'));
 }
});
