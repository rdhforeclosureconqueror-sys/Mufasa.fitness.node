'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=name=>fs.readFileSync(require.resolve('../public/'+name),'utf8');
function links(query,hrefs){
 const anchors=hrefs.map(href=>({href,getAttribute(){return this.href;},setAttribute(_,v){this.href=v;}}));
 vm.runInNewContext(read('rugby-journey-links.js'),{URL,URLSearchParams,location:{origin:'https://milele.example',search:query},document:{querySelectorAll:()=>anchors}});
 return anchors.map(a=>a.href);
}
test('approved campaign context follows direct Rugby and nested registration destinations',()=>{
 const result=links('?utm_source=nfc&utm_medium=card&utm_campaign=rugby_baseline',[
  '/rugby-assessments.html#saved-results','/rugby-player.html?from=baseline',
  '/login.html?mode=register&returnTo=%2Frugby-assessments.html%23saved-results'
 ]);
 for(const href of result){const u=new URL(href,'https://milele.example'),target=u.pathname==='/login.html'?new URL(u.searchParams.get('returnTo'),u):u;assert.equal(target.searchParams.get('utm_campaign'),'rugby_baseline');}
 assert.equal(new URL(result[0],'https://milele.example').hash,'#saved-results');
 const login=new URL(result[2],'https://milele.example');assert.equal(login.searchParams.get('mode'),'register');assert.equal(new URL(login.searchParams.get('returnTo'),login).hash,'#saved-results');
});
test('duplicates, unapproved data and unsafe/unrelated destinations do not propagate',()=>{
 const hrefs=['https://other.example/rugby-player.html','/login.html?returnTo=https%3A%2F%2Fother.example%2Frugby-player.html','/private-sessions.html'];
 assert.deepEqual(links('?utm_source=nfc',hrefs),hrefs);
 const u=new URL(links('?utm_source=nfc&utm_source=other&utm_campaign=%3Cscript%3E&email=person@example.test',['/rugby-assessments.html'])[0],'https://milele.example');
 assert.equal(u.search,'');
 assert.deepEqual(links('', ['/rugby-player.html']),['/rugby-player.html']);
});
async function submitLogin(returnTo,{register=true}={}){
 const elements=Object.fromEntries(['form','status','mode','title','nameRow','name','rememberRow','password','submit','email','remember'].map(id=>[id,{value:id==='email'?'athlete@example.invalid':id==='password'?'fixture-password':'Athlete',checked:false}]));
 let destination=null,request;
 const location={origin:'https://milele.example',search:'?'+new URLSearchParams({returnTo,...(register?{mode:'register'}:{})}),replace:v=>{destination=v;}};
 const window={location,MaatApiClient:{resolve:p=>location.origin+p}};
 vm.runInNewContext(read('auth-navigation.js'),{window,URL});
 const runtime={persistCanonicalAuthState:async()=>({ok:true}),refreshAuthStatus:async()=>({ok:true})};
 vm.runInNewContext(read('login.js'),{window,location,document:{querySelector:s=>elements[s.slice(1)]},URL,URLSearchParams,Date,console:{warn(){}},AuthStateRuntime:runtime,fetch:async(url,options)=>{request={url,body:JSON.parse(options.body)};return {ok:true,status:200,headers:{get:()=>null},json:async()=>({token:'isolated-fixture',user:{id:'athlete'}})};}});
 await elements.form.onsubmit({preventDefault(){}});
 return {destination,request};
}
test('Rugby registration and login return to the exact assessment path, query and section',async()=>{
 const target='/rugby-assessments.html?utm_campaign=rugby_baseline#saved-results';
 for(const register of [true,false])assert.equal((await submitLogin(target,{register})).destination,target);
 assert.equal((await submitLogin('/rugby-player.html?utm_source=nfc#baseline-title')).destination,'/rugby-player.html?utm_source=nfc#baseline-title');
});
test('registration return remains narrow and rejects outside or lookalike destinations',async()=>{
 for(const target of ['https://other.example/rugby-assessments.html','//other.example/rugby-assessments.html','/rugby-assessments.html.evil','/dashboard.html'])assert.equal((await submitLogin(target)).destination,'/trial.html');
 assert.equal((await submitLogin('/free-run-club.html')).destination,'/free-run-club.html');
 assert.equal((await submitLogin('/community-hub.html')).destination,'/community-hub.html');
});
