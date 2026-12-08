'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../public/rugby-athlete-review.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function page(request,search=""){
 const elements={};
 function element(tag){return {tag,dataset:{},hidden:true,value:'',textContent:'',children:[],handlers:{},append(...children){this.children.push(...children);},replaceChildren(...children){this.children=children;},addEventListener(event,handler){this.handlers[event]=handler;}};}
 const main=element();main.prepend=child=>main.children.unshift(child);
 const document={getElementById(id){return elements[id]??=element();},createElement:element,createTextNode:element,querySelector(){return main;}};
 for(const match of fs.readFileSync(require.resolve('../public/rugby-athlete-review.html'),'utf8').matchAll(/id="([^"]+)"/g))document.getElementById(match[1]);
 const events={};let authToken='fixture-token';
 const spoken=[];const window={addEventListener:(event,handler)=>events[event]=handler,AuthStateRuntime:{getAuthToken:()=>authToken},history:{replaceState(){}},RugbyWorkspaceSession:{require:async()=>({ok:true})},MaatApiClient:{request},speechSynthesis:{cancel(){},speak(value){spoken.push(value.text);}}};
 elements.selection.requestSubmit=()=>elements.selection.handlers.submit({preventDefault(){}});
 vm.runInNewContext(source,{document,window,URL,URLSearchParams,location:{search,href:'https://milelefit.com/rugby-athlete-review.html'+search},SpeechSynthesisUtterance:function(text){this.text=text;}});
 return {elements,spoken,main,changeAccount(keepToken=false){if(!keepToken)authToken='changed-token';events['auth:changed']?.();}};
}
const success=data=>({ok:true,payload:{ok:true,data}});
test('review loads actual response, renders text safely and speaks the same evidence',async()=>{
 const data={athlete:{name:'<script>athlete</script>'},summary:'Review active',readiness:{status:'HOLD',reason:'missing_history'},assessments:[{measurement:{type:'sprint_10m',value:2,unit:'seconds',date:'2026-11-27'},review:'unverified'}],legacyAssessmentCount:0,criteria:{minimumScore:4,candidateMinimumDistinctDays:2,candidateMinimumSpanDays:1,proposedDimensions:['control'],candidateContexts:['basic_control']},reviewTargetStage:'BM-01',gaps:['Coach observation needed']};
 const p=page(async path=>success(path.includes('?')?data:[{athleteId:'a',name:'Athlete'}]));await tick();
 p.elements.athlete.value='a';p.elements.stage.value='BM-01';await p.elements.selection.handlers.submit({preventDefault(){}});
 assert.equal(p.elements.result.hidden,false);assert.equal(p.elements['athlete-name'].textContent,data.athlete.name);
 assert.match(p.elements.assessments.children[0].textContent,/2 seconds/);
 p.elements.listen.handlers.click();assert.match(p.spoken[0],/Coach observation needed/);
});
test('authorization failures expose no review; empty roster has an actionable message',async()=>{
 const denied=page(async()=>({ok:false,response:{status:403}}));await tick();assert.match(denied.elements.status.textContent,/coaching access/);assert.equal(denied.elements.selection.hidden,true);
 const empty=page(async()=>success([]));await tick();assert.equal(empty.elements.selection.hidden,true);assert.match(empty.elements.status.textContent,/Save a profile/);
});
test('switching selection while a request is pending prevents stale evidence display',async()=>{
 let resolve;const p=page(path=>path.includes('?')?new Promise(done=>{resolve=done;}):Promise.resolve(success([{athleteId:'a',name:'A'}])));await tick();
 p.elements.athlete.value='a';p.elements.stage.value='BM-01';const pending=p.elements.selection.handlers.submit({preventDefault(){}});
 await tick();
 p.elements.selection.handlers.change();resolve(success({}));await pending;
 assert.equal(p.elements.result.hidden,true);assert.equal(p.elements.review.disabled,false);
});
test('visible development link follows selected athlete before a new review loads',async()=>{const p=page(async()=>success([{athleteId:'a',name:'A'},{athleteId:'b',name:'B'}]));await tick();p.elements.athlete.value='a';p.elements.selection.handlers.change();assert.match(p.main.children[0].children[0].href,/athleteId=a/);p.elements.athlete.value='b';p.elements.selection.handlers.change();assert.match(p.main.children[0].children[0].href,/athleteId=b/);});

test('unavailable requested athlete never triggers review or first-person fallback',async()=>{const paths=[];const p=page(async path=>{paths.push(path);return success([{athleteId:'a',name:'A'}]);},'?athleteId=missing');await tick();assert.equal(paths.length,1);assert.equal(p.elements.athlete.value,'');assert.equal(p.elements.result.hidden,true);assert.match(p.elements.status.textContent,/unavailable/);});

function sourceReview(){return {athlete:{name:'Source Athlete',athleteId:'a'},summary:'Review active',readiness:{status:'HOLD',reason:'missing_history'},assessments:[],developmentAssessments:[{id:'record-a',date:'2026-12-01',trial:1,protocol:{name:'10 m sprint',category:'physical'},value:2.1,unit:'seconds',pain:false,source:'athlete_self_report',setupNotes:'Actual fixture notes'}],assessmentSourceContext:{schemaVersion:1,records:[{evidenceId:'record-a',status:'context_available',definitionKind:'builtin_capture',captureDefinitionVersion:1}],context:{candidate:{id:'acceleration_10m',version:1,path:'data/rugby/candidate.json',artifactSha256:'c'.repeat(64)},proposedRegistry:{protocolVersion:null,path:'data/rugby/proposed.json',artifactSha256:'d'.repeat(64)},relatedSources:[{id:'<script>unsafe</script>',classification:'unverified',url:'javascript:alert(1)',path:'data/rugby/source.json',artifactSha256:'a'.repeat(64),recordSha256:'b'.repeat(64)}],notice:'Current repository context only; not an applied rule.'}},legacyAssessmentCount:0,criteria:{minimumScore:4,candidateMinimumDistinctDays:2,candidateMinimumSpanDays:1,proposedDimensions:['control'],candidateContexts:['basic_control']},reviewTargetStage:'BM-01',gaps:[]};}
test('source context is collapsed, text-safe, bound to current evidence and included in read-aloud',async()=>{
 const data=sourceReview(),p=page(async url=>success(url.includes('?')?data:[{athleteId:'a',name:'A'}]));await tick();p.elements.athlete.value='a';p.elements.stage.value='BM-01';await p.elements.selection.handlers.submit({preventDefault(){}});
 assert.equal(p.elements['source-trace-section'].hidden,false);const detail=p.elements['assessment-source-traces'].children[0];assert.equal(detail.tag,'details');assert.match(detail.children[0].textContent,/2026-12-01.*10 m sprint.*Trial 1/);assert.match(detail.children[1].textContent,/unverified/);
 function flatten(node){return [node,...(node.children||[]).flatMap(flatten)];}const nodes=flatten(detail);assert.ok(nodes.some(n=>n.textContent.includes('<script>unsafe</script>')));assert.equal(nodes.some(n=>n.href?.startsWith('javascript:')),false);
 p.elements.listen.handlers.click();assert.match(p.spoken[0],/Source context remains unverified/);
 p.elements.selection.handlers.change();assert.equal(p.elements['source-trace-section'].hidden,true);assert.equal(p.elements['assessment-source-traces'].children.length,0);
});
test('auth changes remove source context and a late previous-account result cannot repaint it',async()=>{
 let resolve;const p=page(url=>url.includes('?')?new Promise(done=>resolve=done):Promise.resolve(success([{athleteId:'a',name:'A'}])));await tick();p.elements.athlete.value='a';p.elements.stage.value='BM-01';const pending=p.elements.selection.handlers.submit({preventDefault(){}});await tick();p.changeAccount();resolve(success(sourceReview()));await pending;
 assert.equal(p.elements.result.hidden,true);assert.equal(p.elements['source-trace-section'].hidden,true);assert.equal(p.elements['assessment-source-traces'].children.length,0);assert.equal(p.elements.selection.hidden,true);
});

test('same-token role/auth invalidation also rejects an in-flight roster',async()=>{
 let resolve;const p=page(()=>new Promise(done=>resolve=done));await tick();p.changeAccount(true);resolve(success([{athleteId:'old-private-athlete',name:'Old Private Name'}]));await tick();
 assert.equal(p.elements.selection.hidden,true);assert.equal(p.elements.athlete.children.some(n=>n.textContent==='Old Private Name'),false);
});

test('dated check-in is displayed and spoken for the selected athlete and cleared on switch',async()=>{
 const first=sourceReview();
 first.readiness={status:'HOLD',reason:'stale_checkin',date:'2026-12-01'};
 const second={...sourceReview(),athlete:{athleteId:'b',name:'Second Athlete'},readiness:{status:'HOLD',reason:'missing_history'}};
 const p=page(async url=>success(!url.includes('?')?[{athleteId:'a',name:'A'},{athleteId:'b',name:'B'}]:url.includes('/b?')?second:first));
 await tick();
 p.elements.athlete.value='a';p.elements.stage.value='BM-01';
 await p.elements.selection.handlers.submit({preventDefault(){}});
 assert.match(p.elements.readiness.textContent,/earlier date.*Check-in date: 2026-12-01/);
 p.elements.listen.handlers.click();
 assert.match(p.spoken[0],/Check-in date: 2026-12-01/);
 p.elements.athlete.value='b';
 p.elements.selection.handlers.change();
 assert.equal(p.elements.readiness.textContent,'');
 await p.elements.selection.handlers.submit({preventDefault(){}});
 assert.match(p.elements.readiness.textContent,/No saved check-in/);
 assert.doesNotMatch(p.elements.readiness.textContent,/2026-12-01/);
});
