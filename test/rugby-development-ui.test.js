'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{randomUUID}=require('node:crypto');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function dom(){const elements={};function node(){return {dataset:{},children:[],handlers:{},value:'',hidden:false,textContent:'',checked:false,append(...children){this.children.push(...children);},replaceChildren(...children){this.children=children;},addEventListener(event,handler){this.handlers[event]=handler;},querySelectorAll(selector){return this.children.flatMap(child=>child.children).filter(child=>child.type==='checkbox'&&(!selector?.includes(':checked')||child.checked));}};}return {elements,document:{getElementById(id){return elements[id]??=node();},createElement:node}};}
const ok=data=>({ok:true,payload:{ok:true,data}});
test('supporting evidence labels distinguish trial, combine session and structured rugby context',async()=>{const data=snapshot();data.evidence[0]={...data.evidence[0],trial:2,combine:{name:'Quins combine',sessionName:'Initial baseline'},context:{side:'left',pressure:'opposed',decision:'pass',outcome:'retained'}};const p=page(async path=>ok(path.endsWith('athlete-reviews')?[{athleteId:'a',name:'A'}]:data));await tick();const label=p.elements.evidence.children[0].children[1].textContent;for(const expected of ['Trial 2','Quins combine','Initial baseline','side: left','pressure: opposed','decision: pass','outcome: retained','Record record'])assert.ok(label.includes(expected),expected);});
function snapshot(id='a'){return {athlete:{athleteId:id},reasons:['Current readiness: HOLD'],evidence:[{id:'record',date:'2026-11-27',protocol:{name:'Sprint',category:'physical'},value:2,unit:'seconds',pain:false,setupNotes:'Dry grass'}],domains:[{domain:'acceleration',question:'Check acceleration?',interpretation:'Compare technique.',exerciseFamilies:['Strength'],retest:'Same timing.',exerciseOptions:[{exerciseId:'front_squat',displayName:'Front Squat'}]}],priorities:[]};}
function page(request,search="?athleteId=a",restore){const p=dom();p.events={};for(const match of fs.readFileSync(require.resolve('../public/rugby-development-review.html'),'utf8').matchAll(/id="([^"]+)"/g))p.document.getElementById(match[1]);p.elements.workspace.hidden=true;for(const id of ['athlete','domain']){const element=p.elements[id];const append=element.append,replace=element.replaceChildren;element.append=function(...children){append.call(this,...children);if(!this.value)this.value=children[0]?.value||'';};element.replaceChildren=function(...children){replace.call(this,...children);this.value=children[0]?.value||'';};}vm.runInNewContext(fs.readFileSync(require.resolve('../public/rugby-development-review.js'),'utf8'),{document:p.document,window:{addEventListener:(event,fn)=>{p.events[event]=fn;},history:{replaceState(){}},RugbyWorkspaceSession:{require:async()=>{restore?.(p);return {ok:true};}},MaatApiClient:{request}},location:{search,href:'https://milelefit.com/rugby-development-review.html'+search},URL,URLSearchParams,crypto:{randomUUID}});return p;}
test('checklist restores ticks, saves only boolean states and resets; broken storage is usable',()=>{let saved='{"position":true}';const p=dom();vm.runInNewContext(fs.readFileSync(require.resolve('../public/rugby-acceptance-checklist.js'),'utf8'),{document:p.document,localStorage:{getItem:()=>saved,setItem:(key,value)=>{saved=value;}}});const inputs=p.elements.checks.children.map(label=>label.children[0]);assert.equal(inputs[1].checked,true);assert.match(p.elements.progress.textContent,/1 of 13/);inputs[0].checked=true;inputs[0].handlers.change();assert.equal(JSON.parse(saved).signin,true);assert.ok(Object.values(JSON.parse(saved)).every(value=>typeof value==='boolean'));p.elements.reset.handlers.click();assert.ok(inputs.every(input=>!input.checked));const broken=dom();vm.runInNewContext(fs.readFileSync(require.resolve('../public/rugby-acceptance-checklist.js'),'utf8'),{document:broken.document,localStorage:{getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}}});assert.match(broken.elements.progress.textContent,/unavailable/);});
test('development page sends JSON, verifies saved readback and clears form; athlete switch clears reasoning',async()=>{const result=snapshot();let posted;const p=page(async(path,options)=>{if(options?.method==='POST'){posted=JSON.parse(options.body);assert.equal(options.headers['Content-Type'],'application/json');result.priorities=[{id:'saved',currentReviewState:'working_priority',domain:'acceleration',finding:posted.finding,rationale:posted.rationale,alternative:posted.alternative,retestPlan:posted.retestPlan,recordedBy:'owner',recordedAt:'today',evidenceSnapshots:result.evidence,exerciseOptions:[],evidenceCurrent:true}];return ok({id:'saved'});}return ok(path.endsWith('athlete-reviews')?[{athleteId:'a',name:'A'}]:result);});await tick();p.elements.athlete.value='a';p.elements.domain.value='acceleration';p.elements.kind.value='needs_more_evidence';p.elements.evidence.children[0].children[0].checked=true;for(const id of ['finding','rationale','alternative','retest'])p.elements[id].value='Review the same test again';await p.elements.priority.handlers.submit({preventDefault(){}});assert.equal(posted.evidenceIds[0],'record');assert.match(p.elements.status.textContent,/saved and read back/);assert.equal(p.elements.finding.value,'');p.elements.finding.value='Old athlete';p.elements.athlete.handlers.change();assert.equal(p.elements.finding.value,'');});
test('stale athlete responses are ignored and denied access exposes no workspace',async()=>{const responses=[];const p=page(path=>path.endsWith('athlete-reviews')?Promise.resolve(ok([{athleteId:'a',name:'A'},{athleteId:'b',name:'B'}])):new Promise(done=>{responses.push(done);}));await tick();p.elements.athlete.value='b';p.elements.athlete.handlers.change();await tick();responses[1](ok(snapshot('b')));await tick();responses[0](ok(snapshot('a')));await tick();assert.match(p.elements.capture.href,/athleteId=b/);assert.equal(p.elements.workspace.hidden,false);const denied=page(async()=>({ok:false,response:{status:403}}));await tick();assert.match(denied.elements.status.textContent,/admin/);assert.equal(denied.elements.workspace.hidden,true);});
test('failed save retains values and request ID for safe retry',async()=>{const ids=[];const p=page(async(path,options)=>{if(options){ids.push(JSON.parse(options.body).requestId);return {ok:false,status:500};}return ok(path.endsWith('athlete-reviews')?[{athleteId:'a',name:'A'}]:snapshot());});await tick();p.elements.domain.value='acceleration';p.elements.kind.value='needs_more_evidence';for(const id of ['finding','rationale','alternative','retest'])p.elements[id].value='Keep this finding';for(let i=0;i<2;i++)await p.elements.priority.handlers.submit({preventDefault(){}});assert.equal(ids[0],ids[1]);assert.equal(p.elements.finding.value,'Keep this finding');assert.equal(p.elements.athlete.disabled,false);});

test('history renders eligibility restrictions and Intentional Movement reference links',async()=>{const data=snapshot();data.priorities=[{id:'p',domain:'acceleration',currentReviewState:'working_priority',finding:'Review sprint',rationale:'Check timing',alternative:'Surface',retestPlan:'Same timing',recordedBy:'owner',recordedAt:'today',evidenceSnapshots:data.evidence,exerciseOptions:[],evidenceCurrent:true,exerciseIntelligence:{decision:'HOLD',reason:'readiness_stale_checkin',evidenceSupportsDomain:true,retest:{requirements:['Same protocol']},reviewRequirements:['Independent competency'],candidates:[{displayName:'Front Squat',decision:'HOLD',reason:'unknown_safety',referenceUrl:'/anatomy-engine/exercise-preview.html?exercise=front_squat'}]}}];const p=page(async path=>ok(path.endsWith('athlete-reviews')?[{athleteId:'a',name:'A'}]:data));await tick();const children=p.elements.history.children[0].children;assert.ok(children.some(c=>c.textContent.includes('fresh readiness check-in')));assert.ok(children.every(c=>!c.textContent.includes('Same protocol')));const details=children.find(c=>c.className==='priority-review-details');assert.ok(!details.open);assert.ok(details.children.some(c=>c.href==='/anatomy-engine/exercise-preview.html?exercise=front_squat'));assert.ok(details.children.some(c=>c.textContent.includes('Training authorization is required')));});

test('missing or unavailable URL selection never loads another athlete; explicit selection recovers',async()=>{
 for(const search of ['', '?athleteId=missing', '?athleteId=']){
  const calls=[];const p=page(async path=>{calls.push(path);return ok(path.endsWith('athlete-reviews')?[{athleteId:'a',name:'A'}]:snapshot());},search);
  await tick();assert.equal(calls.length,1);assert.equal(p.elements.workspace.hidden,true);assert.match(p.elements.status.textContent,/Choose|unavailable/);
  p.elements.athlete.value='a';p.elements.athlete.handlers.change();await tick();assert.equal(calls.length,2);assert.equal(p.elements.workspace.hidden,false);assert.match(p.elements['review-link'].href,/athleteId=a/);
 }
});

 test('saved source details preserve qualified references and reject executable URLs',async()=>{const data=snapshot();data.priorities=[{id:'p',domain:'acceleration',currentReviewState:'working_priority',finding:'Review sprint',rationale:'Check timing',alternative:'Surface',retestPlan:'Same timing',recordedBy:'owner',recordedAt:'today',evidenceSnapshots:data.evidence,exerciseOptions:[],evidenceCurrent:true,sourceContextReview:{state:'context_unchanged',notice:'Context only'},sourceContextSnapshot:{records:[{evidenceId:'record',status:'context_available'}],context:{notice:'Not independent verification',relatedSources:[{id:'archive:M1-05',label:'Archive context',url:'https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/blob/'+'a'.repeat(40)+'/data/rugby/test.json',revisionPinned:true},{id:'bad',label:'Unsafe',url:'javascript:alert(1)'}]}}}];const p=page(async path=>ok(path.endsWith('athlete-reviews')?[{athleteId:'a',name:'A'}]:data));await tick();const detail=p.elements.history.children[0].children.find(c=>c.className==='priority-review-details').children.find(c=>c.className==='priority-source-context');assert.ok(detail);assert.match(detail.children[0].textContent,/context unchanged/);const links=detail.children.flatMap(c=>c.children).filter(c=>c.href);assert.equal(links.length,1);assert.match(links[0].href,/blob\/a{40}\/data/);p.elements.athlete.value='';p.elements.athlete.handlers.change();assert.equal(p.elements.history.children.length,0);});

test('account change clears source history and ignores the pending previous-account response',async()=>{let resolve;const p=page(path=>path.endsWith('athlete-reviews')?Promise.resolve(ok([{athleteId:'a',name:'A'}])):new Promise(r=>{resolve=r;}));await tick();p.events['auth:changed']();resolve(ok(snapshot()));await tick();assert.equal(p.elements.workspace.hidden,true);assert.equal(p.elements.history.children.length,0);assert.equal(p.elements.athlete.disabled,true);});

test('initial session restoration is allowed before any private request or rendered history',async()=>{let restored=false;const p=page(async path=>ok(path.endsWith('athlete-reviews')?[{athleteId:'a',name:'A'}]:snapshot()),'?athleteId=a',p=>{if(!restored){restored=true;p.events['auth:changed']();}});await tick();assert.equal(p.elements.workspace.hidden,false);assert.match(p.elements.status.textContent,/review is active/);});


test('coach sees a suggestion without writes and can accept it or edit the same evidence',async()=>{
 const result=snapshot(),input={domain:'acceleration',priorityType:'needs_more_evidence',finding:'Review first steps',rationale:'Check the current sprint result',alternative:'Check for timing differences',retestPlan:'Repeat a comparable test',evidenceIds:['record'],exerciseIds:[]};
 result.suggestions=[{input,needsSafetyReview:false}];
 const posted=[];
 const p=page(async(path,options)=>{
  if(options?.method==='POST'){
   posted.push(JSON.parse(options.body));result.suggestions=[];
   result.priorities=[{...input,id:'saved',evidenceSnapshots:result.evidence,exerciseOptions:[],evidenceCurrent:true,currentReviewState:'working_priority'}];
   return ok({id:'saved'});
  }
  return ok(path.endsWith('athlete-reviews')?[{athleteId:'a',name:'A'},{athleteId:'b',name:'B'}]:path.includes('/b/')?snapshot('b'):result);
 });
 await tick();
 assert.equal(posted.length,0);
 const buttons=p.elements.suggestions.children[0].children.filter(node=>node.type==='button');
 const [accept,edit]=buttons;
 assert.equal(accept.textContent,'Use suggestion and save');
 edit.handlers.click();
 assert.equal(p.elements.finding.value,input.finding);
 assert.equal(p.elements.evidence.children[0].children[0].checked,true);
 await accept.handlers.click();
 assert.equal(posted.length,1);
 assert.deepEqual(posted[0].evidenceIds,['record']);
 assert.equal(posted[0].finding,input.finding);
 assert.match(p.elements.status.textContent,/saved and read back/);
 p.elements.athlete.value='b';p.elements.athlete.handlers.change();await tick();
 await accept.handlers.click();
 assert.equal(posted.length,1);
 assert.match(p.elements.suggestions.children[0].textContent,/No unsaved suggestion/);
});

test('position coverage shows guide groups and direct evidence, then clears on athlete switch',async()=>{
 const result=snapshot();
 result.jobCoverage=[{position:11,name:'Left wing',sharedGuides:[{assessment:'Attack decision',
  jobs:[{job:'Finish wide'},{job:'Hold width'}]}],jobs:[
  {phase:'Attack',job:'Finish wide',observe:'Choose a finishing line.',assessment:'Attack decision',
   evidence:[{date:'2026-12-05',assessment:'Attack decision',relationship:'direct_job_record'}]},
  {phase:'Attack',job:'Hold width',observe:'Stay available to support.',assessment:'Attack decision',
   evidence:[{date:'2026-12-05',assessment:'Attack decision',relationship:'coach_link_required'}]}
 ]}];
 const p=page(async path=>ok(path.endsWith('athlete-reviews')?[{athleteId:'a',name:'A'},{athleteId:'b',name:'B'}]:path.endsWith('/b/development-priorities')?snapshot('b'):result));
 await tick();
 const target=p.elements['combine-job-coverage'];
 const text=node=>[node.textContent,...node.children.flatMap(child=>text(child))];
 assert(text(target).some(line=>line.includes('1 of 2 jobs with a direct record')));
 assert(text(target).some(line=>line.includes('Attack decision · Finish wide, Hold width')));
 assert(text(target).some(line=>line.includes('Review connection before using')));
 p.elements.athlete.value='b';
 p.elements.athlete.handlers.change();
 assert.equal(target.children.length,0);
 await tick();
 assert.match(target.children[0].textContent,/Choose a position/);
});

test('post-combine draft shows the evidence and lets the coach adjust it without a write',async()=>{
 const result=snapshot(),posts=[];
 result.postCombinePreview=[{name:'Left wing',state:'template_review',maintenance:[],otherOptions:[],unresolved:[],followUps:[],
  priorities:[{tier:1,priority:{domain:'acceleration',field:{name:'Practice first steps'}},
   jobs:[{phase:'Attack',job:'Chase the kick',tier:1,scope:'First steps',assessment:'Field observation',date:'2026-12-06',
    state:'assisted',method:'Two lanes on grass',rubric:'Milele Fit coaching rubric',evidenceId:'record',
    sources:[{url:'https://passport.world.rugby/',use:'Position demands'},{url:'javascript:alert(1)',use:'Unsafe'}]}]}]}];
 const p=page(async(path,options)=>{
  if(options?.method==='POST')posts.push(options);
  return ok(path.endsWith('athlete-reviews')?[{athleteId:'a',name:'A'}]:result);
 });
 await tick();
 const target=p.elements['post-combine-preview'];
 const descendants=node=>[node,...node.children.flatMap(descendants)];
 const nodes=descendants(target);
 assert(nodes.some(node=>node.textContent==='Main focus · Practice first steps'));
 assert(nodes.some(node=>node.textContent==='Attack · Chase the kick'));
 assert.equal(nodes.filter(node=>node.href).length,1);
 nodes.find(node=>node.textContent==='Adjust priority').handlers.click();
 assert.equal(p.elements.finding.value,'Work on Practice first steps.');
 assert.equal(p.elements.evidence.children[0].children[0].checked,true);
 assert.equal(posts.length,0);
 p.events['auth:changed']();
 assert.equal(target.children.length,0);
});

test('draft shows ranking gaps above the blocks and sends a match focus only for the selected athlete',async()=>{
 const result=snapshot(),requests=[];
 result.jobCoverage=[{position:11,name:'Left wing',jobs:[{job:'Chase the kick',phase:'Attack',observe:'Track the cue',evidence:[]}],sharedGuides:[]}];
 result.postCombinePreview=[{position:11,name:'Left wing',state:'template_review',priorities:[],otherOptions:[],maintenance:[],unresolved:[],
  followUps:[{job:'Chase the kick',assessment:'40 m sprint',mayChangeOrder:true,measurement:5.2,unit:'seconds',reason:'Needs local benchmark.'}]}];
 const p=page(async(path,options)=>{
  if(path.endsWith('athlete-reviews'))return ok([{athleteId:'a',name:'A'},{athleteId:'b',name:'B'}]);
  requests.push({path,options});
  return ok(path.includes('/b/')?snapshot('b'):result);
 });
 await tick();
 const section=p.elements['post-combine-preview'].children[0];
 assert(section.children.some(child=>child.textContent==='Open findings could change the order of this draft.'));
 assert(section.children.some(child=>child.children.some(row=>row.textContent.includes('5.2 seconds'))));
 const select=section.children[1].children[0];
 select.value='Chase the kick';select.handlers.change();
 await tick();
 assert.match(requests[1].path,/matchPosition=11&matchJob=Chase\+the\+kick/);
 assert.equal(requests[1].options,undefined);
 p.elements.athlete.value='b';p.elements.athlete.handlers.change();
 await tick();
 assert.match(requests[2].path,/\/b\/development-priorities$/);
});
