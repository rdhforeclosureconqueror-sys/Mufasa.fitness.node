'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),{randomUUID}=require('node:crypto');
const {createAssessmentCapture}=require('../src/rugby/assessmentCapture');
const {createAuthorizationResolver,parseAuthorizationConfig}=require('../src/lib/authorization');
const source=fs.readFileSync(require.resolve('../public/rugby-assessments.js'),'utf8');
const html=fs.readFileSync(require.resolve('../public/rugby-assessments.html'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function page({denied=false,failReadback=false,search='',users={owner:{userId:'owner'},athlete:{userId:'athlete',rugbyProfile:{position:'wing'}}}}={}){
 const elements={},requests=[];
 const actor={userId:'owner',email:'admin@example.test',provider:'firebase',providerVerified:true};
 const service=createAssessmentCapture({userStore:{listUsers:()=>Object.values(users),loadUser:id=>structuredClone(users[id]||{userId:id}),updateUser(id,fn){users[id]=fn(structuredClone(users[id]||{userId:id}));}},authorizationResolver:createAuthorizationResolver(parseAuthorizationConfig({ADMIN_EMAILS:actor.email})),now:()=>new Date().toISOString()});
 function element(tag='div'){
  return {tag,hidden:true,value:'',children:[],dataset:{},handlers:{},disabled:false,checked:false,textContent:'',
   append(...children){this.children.push(...children);if(this.tag==='select'&&this.children.length===children.length)this.value=children[0]?.value||'';},
   replaceChildren(...children){this.children=children;if(this.tag==='select')this.value=children[0]?.value||'';},
   addEventListener(event,handler){this.handlers[event]=handler;},
   querySelector(){return this.button??=element('button');},
   querySelectorAll(selector){const all=this.children.flatMap(child=>[child,...(child.children||[])]);return all.filter(child=>selector==='select'?child.tag==='select':child.tag==='input'&&child.checked);}
  };
 }
 const document={getElementById:id=>elements[id],createElement:element,createTextNode:text=>({textContent:text})};
 for(const match of html.matchAll(/<([a-z]+)[^>]*\bid="([^"]+)"/g))elements[match[2]]=element(match[1]);
 elements['capture-athlete'].append(element('option'));
 elements['capture-trial'].value='1';elements['capture-pain'].value='unknown';elements['new-protocol-unit'].value='seconds';
 let posted=false;
 const window={RugbyWorkspaceSession:{require:async()=>({ok:true})},MaatApiClient:{request:async(path,options)=>{
  requests.push({path,options});if(denied)return {ok:false,status:403,payload:{error:{message:'Verified sign-in required'}}};
  try{
   let data;
   if(path==='/api/me/rugby/assessment-catalog')data=service.catalog(actor);
   else if(path==='/api/admin/rugby/athlete-reviews')data=[{athleteId:'athlete',name:'Athlete'}];
   else if(path==='/api/admin/rugby/assessment-catalog')data=service.configure(actor,JSON.parse(options.body));
   else if(path.endsWith('/assessment-positions')){
    const id=path.includes('/athletes/')?path.split('/')[5]:actor.userId;
    data=options?.method==='POST'?service.savePositions(actor,id,JSON.parse(options.body)):service.getPositions(actor,id);
   }
   else{
    const id=path.includes('/athletes/')?path.split('/')[5]:actor.userId;
    if(options?.method==='POST'){posted=true;data=service.record(actor,id,JSON.parse(options.body));}
    else if(failReadback&&posted)throw Error('Readback unavailable');
    else data=service.read(actor,id);
   }
   return {ok:true,payload:{ok:true,data}};
  }catch(error){return {ok:false,status:error.status||500,payload:{error:{message:error.message}}};}
 }}};
 vm.runInNewContext(source,{document,window,Date,URLSearchParams,location:{search},crypto:{randomUUID}});
 return {elements,users,requests,service,actor,setReadbackFailure(value){failReadback=value;},submit:async id=>{await elements[id].handlers.submit({preventDefault(){},currentTarget:elements[id]});await tick();}};
}
test('physical and movement capture save through the actual service and read back into history',async()=>{
 const p=page();await tick();assert.equal(p.elements.workspace.hidden,false);
 const e=p.elements;e['capture-value'].value='2.2';e['capture-notes'].value='Standing start, stopwatch, dry grass.';
 await p.submit('capture-form');assert.equal(p.users.owner.rugbyAssessmentRecords[0].value,2.2);assert.match(e.status.textContent,/saved and read back/);
 e['capture-protocol'].value='overhead_squat';e['capture-protocol'].handlers.change();assert.equal(e['capture-value'].disabled,true);
 await p.submit('capture-form');assert.equal(p.users.owner.rugbyAssessmentRecords[1].protocol.category,'movement');assert.match(e['capture-history'].children[0].textContent,/squat_depth|squat depth/);
});
test('admin configures a new physical test and combine and sees them in capture selectors',async()=>{
 const p=page();await tick();const e=p.elements;e['new-protocol-name'].value='Vertical jump';e['new-protocol-unit'].value='cm';e['new-protocol-setup'].value='Record reach and jump method consistently.';
 await p.submit('protocol-form');assert.match(e['config-status'].textContent,/saved and verified/);
 const selected=e['combine-tests'].children.find(label=>label.children[1].textContent==='Vertical jump').children[0];selected.checked=true;
 e['new-combine-name'].value='Pre-season combine';e['new-combine-setup'].value='Use identical equipment for repeat testing.';
 await p.submit('combine-form');assert.equal(e['capture-combine'].children[1].textContent,'Pre-season combine');
 e['capture-combine'].value=e['capture-combine'].children[1].value;e['capture-combine'].handlers.change();assert.equal(e['capture-protocol'].children.length,1);assert.match(e['capture-protocol'].children[0].textContent,/Vertical jump/);assert.equal(e['capture-session'].required,true);
});
test('readback failures are not presented as successful saves; retry does not duplicate the persisted record',async()=>{
 const p=page({failReadback:true});await tick();p.elements['capture-value'].value='2';p.elements['capture-notes'].value='Standing start, dry grass.';
 await p.submit('capture-form');assert.match(p.elements['capture-save-status'].textContent,/server accepted the save, but readback failed. Readback unavailable/);
 await p.submit('capture-form');assert.equal(p.users.owner.rugbyAssessmentRecords.length,1);assert.equal(p.elements['save-capture'].disabled,false);
});
test('a rejected assessment displays the server reason by the save button and preserves the form',async()=>{
 const p=page();await tick();const e=p.elements;
 e['capture-value'].value='40';e['capture-notes'].value='test';
 await p.submit('capture-form');
 assert.match(e['capture-save-status'].textContent,/Assessment not saved. Valid test date, setup notes, pain response and trial are required/);
 assert.match(e['baseline-status'].textContent,/No structured assessments/);
 assert.equal(e['capture-value'].value,'40');
 assert.equal(e['capture-notes'].value,'test');
 assert.equal(p.users.owner.rugbyAssessmentRecords,undefined);
 e['capture-notes'].value='Repeatable setup and range.';
 await p.submit('capture-form');
 assert.match(e['capture-save-status'].textContent,/saved and read back/);
 assert.equal(p.users.owner.rugbyAssessmentRecords.length,1);
});
test('denied access keeps the workspace hidden and renders an actionable error',async()=>{
 const p=page({denied:true});await tick();assert.equal(p.elements.workspace.hidden,true);assert.match(p.elements.status.textContent,/Verified sign-in required/);
});
test('saved baseline reload is read-only and preserves unsaved form input',async()=>{
 const p=page();await tick();const e=p.elements;
 assert.match(e['baseline-status'].textContent,/No structured assessments/);
 e['capture-value'].value='2.3';e['capture-notes'].value='Standing start, dry grass, stopwatch.';
 await p.submit('capture-form');assert.match(e['baseline-status'].textContent,/1 current assessment/);
 const writes=p.requests.filter(r=>r.options?.method==='POST').length;
 e['capture-value'].value='2.4';e['capture-notes'].value='Unsaved next observation.';
 await e['reload-capture'].handlers.click();
 assert.equal(p.requests.filter(r=>r.options?.method==='POST').length,writes);
 assert.equal(e['capture-value'].value,'2.4');assert.equal(e['capture-notes'].value,'Unsaved next observation.');
 assert.match(e['baseline-status'].textContent,/loaded from your account/);
});
test('failed reload does not display saved-baseline confirmation',async()=>{
 const p=page({failReadback:true});await tick();const e=p.elements;
 e['capture-value'].value='2.3';e['capture-notes'].value='Standing start, dry grass.';
 await p.submit('capture-form');assert.match(e['baseline-status'].textContent,/could not be confirmed/);
 await e['reload-capture'].handlers.click();assert.match(e['baseline-status'].textContent,/could not be checked/);
 assert.equal(e['reload-capture'].disabled,false);
 p.setReadbackFailure(false);await e['reload-capture'].handlers.click();
 assert.match(e['baseline-status'].textContent,/1 current assessment/);assert.match(e.status.textContent,/Saved results reloaded/);
});
test('position preferences save through the service and filter relevant primary/secondary menus',async()=>{
 const p=page();await tick();const e=p.elements;
 assert.equal(e['capture-primary'].children.length,16);
 e['capture-primary'].value='9';e['capture-primary'].handlers.change();
 assert.ok(e['framework-candidate'].children.some(option=>option.value==='scrum_half_service'));
 assert.equal(e['framework-candidate'].children.some(option=>option.value==='lineout_throw'),false);
 e['capture-secondary'].value='15';e['capture-secondary'].handlers.change();
 assert.ok(e['framework-candidate'].children.some(option=>option.value==='aerial_backfield'));
 await p.submit('position-form');assert.equal(p.users.owner.rugbyAssessmentPositions.primary,9);assert.equal(p.users.owner.rugbyAssessmentPositions.secondary,15);assert.equal(p.users.owner.rugbyAssessmentPositions.participationAuthorized,false);assert.match(e['position-status'].textContent,/saved and read back/);
});
test('framework registration and structured skill capture round-trip without numeric scores or approval',async()=>{
 const p=page();await tick();const e=p.elements;e['capture-primary'].value='9';e['capture-primary'].handlers.change();
 e['framework-candidate'].value='scrum_half_service';e['framework-candidate'].handlers.change();e['binding-setup'].value='Ground service from fixed positions, same ball, both directions and fixed cues.';
 await p.submit('binding-form');
 const protocol=p.service.catalog(p.actor).protocols.find(protocol=>protocol.candidateId==='scrum_half_service');assert.ok(protocol);assert.notEqual(protocol.id,'scrum_half_service');
 e['capture-protocol'].value=protocol.id;e['capture-protocol'].handlers.change();assert.equal(e['capture-value'].disabled,true);
 const controls=Object.fromEntries(e['context-fields'].children.flatMap(child=>child.children||[]).filter(child=>child.dataset?.context).map(child=>[child.dataset.context,child]));
 const context={position:'9',role:'Scrum-half',side:'bilateral',environment:'field',pressure:'controlled',readiness:'normal',conditions:'Dry grass, fixed service point and identical ball.',prompts:'Pass on cue',behavior:'Looked before pass',decision:'Left receiver selected',execution:'Accurate pass',outcome:'Receiver maintained pace',clipRef:'clip:one'};
 for(const [key,value] of Object.entries(context))controls[key].value=value;
 e['movement-fields'].children[0].children[0].value='introduced';e['capture-notes'].value='Both-side service observed at the fixed setup.';
 await p.submit('capture-form');const saved=p.users.owner.rugbyAssessmentRecords[0];assert.equal(saved.protocol.candidateId,'scrum_half_service');assert.equal(saved.context.position,9);assert.equal(saved.value,undefined);assert.equal(saved.independentlyVerified,false);assert.match(e['capture-history'].children[0].textContent,/Left receiver selected/);
 e['capture-correction'].value=saved.id;e['capture-correction'].handlers.change();
 const correctedControls=e['context-fields'].children.flatMap(child=>child.children||[]).filter(child=>child.dataset?.context);correctedControls.find(child=>child.dataset.context==='execution').value='Pass needed receiver adjustment';
 await p.submit('capture-form');assert.equal(p.users.owner.rugbyAssessmentRecords.length,2);assert.equal(p.users.owner.rugbyAssessmentRecords[1].supersedes,saved.id);assert.equal(p.users.owner.rugbyAssessmentRecords[0].context.execution,'Accurate pass');assert.match(e['capture-history'].children[1].textContent,/Superseded historical/);
});
test('selected position and candidate link to their own educational guides',async()=>{
 const p=page();await tick();const e=p.elements;e['capture-primary'].value='11';e['capture-primary'].handlers.change();assert.equal(e['position-guide'].href,'/rugby-positions/11.html');
 e['capture-secondary'].value='15';e['capture-secondary'].handlers.change();assert.equal(e['secondary-guide'].hidden,false);assert.equal(e['secondary-guide'].href,'/rugby-positions/15.html');
 e['framework-candidate'].value='cod_505_left';e['framework-candidate'].handlers.change();assert.equal(e['candidate-guide'].href,'/rugby-assessment-guides/cod_505_left.html');
});

test('admin loads the first strength procedure draft and registers it through the existing capture workflow',async()=>{
 const p=page();await tick();const e=p.elements;
 assert.equal(e['strength-procedure-draft'].hidden,true);
 e['framework-candidate'].value='lower_strength';e['framework-candidate'].handlers.change();
 assert.equal(e['strength-procedure-draft'].hidden,false);
 const before=p.requests.length;
 e['load-strength-procedure-draft'].handlers.click();
 assert.equal(p.requests.length,before);
 assert.match(e['binding-name'].value,/Goblet box squat/);
 assert.match(e['binding-setup'].value,/5 valid reps/);
 e['binding-setup'].value+=' Local fixture: box height and trial rules recorded.';
 await p.submit('binding-form');
 const definition=p.service.catalog(p.actor).protocols.find(protocol=>protocol.name===e['binding-name'].value);
 assert.equal(definition.candidateId,'lower_strength');
 assert.equal(definition.unit,'kg');
 assert.equal(definition.captureOnly,true);
 assert.equal(definition.criteriaApproved,false);
 assert.ok(e['capture-protocol'].children.some(option=>option.value===definition.id));
});

test('each familiar press link preselects its procedure and persists distinct results in the existing athlete ledger',async()=>{
 const presses=require('../data/rugby/learning/upper-presses.v1.json');
 const guide=fs.readFileSync(require.resolve('../public/rugby-assessment-guides/upper_push.html'),'utf8');
 const links=[...guide.matchAll(/href="(\/rugby-assessments.html\?candidateId=upper_push&amp;press=[^"]+)"/g)]
  .map(match=>new URL(match[1].replaceAll('&amp;','&'),'https://example.test'));
 assert.equal(links.length,4);
 const users={owner:{userId:'owner'},athlete:{userId:'athlete',rugbyAssessmentPositions:{primary:11}}};
 for(const [index,press] of presses.entries()){
  const params=links[index].searchParams;
  assert.equal(params.get('press'),press.id);
  params.set('athleteId','athlete');
  const p=page({users,search:'?'+params});await tick();const e=p.elements;
  assert.equal(e.workspace.hidden,false);assert.equal(e['framework-candidate'].value,'upper_push');
  assert.equal(e['capture-protocol'].value,press.id);assert.equal(e['press-guide-return'].hidden,false);
  assert.equal(e['capture-athlete'].value,'athlete');
  const unloaded=press.unit==='reps';
  assert.equal(e['press-side'].required,unloaded);assert.equal(e['press-reps'].required,!unloaded);
  e['capture-value'].value=unloaded?'5':'20';
  e['capture-notes'].value='Agreed range, equipment, rep target and rest recorded.';
  await p.submit('capture-form');assert.match(e['capture-save-status'].textContent,/Assessment not saved/);
  if(unloaded)e['press-side'].value='left';else e['press-reps'].value='5';
  await p.submit('capture-form');assert.match(e['capture-save-status'].textContent,/saved and read back/);
  const result=users.athlete.rugbyAssessmentRecords.at(-1);
  assert.equal(result.protocol.id,press.id);assert.equal(result.protocol.criteriaApproved,false);
  assert.deepEqual(result.pressDetails,unloaded?{side:'left'}:{validReps:5});
  assert.match(e['capture-history'].children[0].textContent,unloaded?/left arm/:/5 valid reps/);
  assert.equal(e['capture-correction'].children.length,2);
 }
 const reopened=page({users,search:'?athleteId=athlete'});
 await tick();
 assert.equal(reopened.elements['capture-history'].children.length,4);
 assert.equal(new Set(users.athlete.rugbyAssessmentRecords.map(record=>record.protocol.id)).size,4);
 assert.equal(users.owner.rugbyAssessmentRecords,undefined);
 const last=users.athlete.rugbyAssessmentRecords.at(-1);
 assert.throws(()=>reopened.service.record(reopened.actor,'athlete',{
  requestId:randomUUID(),date:last.date,pain:false,trial:1,setupNotes:last.setupNotes,
  protocolId:presses[0].id,value:20,pressDetails:{validReps:5},supersedes:last.id
 }),/same athlete and procedure/);
});
test('an unavailable press link cannot silently fall back to a different test',async()=>{
 const p=page({search:'?candidateId=upper_push&press=unavailable'});
 await tick();
 assert.equal(p.elements.workspace.hidden,true);
 assert.match(p.elements.status.textContent,/requested press is unavailable/);
 assert.equal(p.requests.some(request=>request.options?.method==='POST'),false);
});

test('each pull guide link records a distinct procedure and unilateral sides remain independent',async()=>{
 const pulls=require('../data/rugby/learning/upper-pulls.v1.json');
 const guide=fs.readFileSync(require.resolve('../public/rugby-assessment-guides/upper_pull.html'),'utf8');
 const links=[...guide.matchAll(/href="(\/rugby-assessments.html\?candidateId=upper_pull&amp;pull=[^"]+)"/g)]
  .map(match=>new URL(match[1].replaceAll('&amp;','&'),'https://example.test'));
 assert.equal(links.length,4);
 const users={owner:{userId:'owner'},athlete:{userId:'athlete',rugbyAssessmentPositions:{primary:11}}};
 for(const [index,pull] of pulls.entries()){
  const params=links[index].searchParams;
  params.set('athleteId','athlete');
  const pageUnderTest=page({users,search:'?'+params});
  await tick();
  const e=pageUnderTest.elements;
  assert.equal(e.workspace.hidden,false);
  assert.equal(e['capture-protocol'].value,pull.id);
  assert.equal(e['capture-athlete'].value,'athlete');
  assert.equal(e['pull-guide-return'].hidden,false);
  assert.equal(e['press-guide-return'].hidden,true);
  e['capture-value'].value=pull.unit==='reps'?'8':'25';
  e['capture-notes'].value='Agreed equipment, range, body angle and rest.';
  await pageUnderTest.submit('capture-form');
  assert.match(e['capture-save-status'].textContent,/Assessment not saved/);
  const inputs={side:'left',validReps:'5',bodyMassKg:'82.5',grip:'pronated',assistance:'none'};
  for(const field of pull.fields)e['pull-'+field].value=inputs[field];
  if(pull.fields.includes('validReps')){
   e['pull-validReps'].value='4';
   await pageUnderTest.submit('capture-form');
   assert.match(e['capture-save-status'].textContent,/five valid repetitions/);
   e['pull-validReps'].value='5';
  }
  await pageUnderTest.submit('capture-form');
  assert.match(e['capture-save-status'].textContent,/saved and read back/);
  const result=users.athlete.rugbyAssessmentRecords.at(-1);
  assert.equal(result.protocol.id,pull.id);
  assert.equal(result.protocol.criteriaApproved,false);
  assert.deepEqual(Object.keys(result.pullDetails),pull.fields);
  if(pull.fields.includes('side')){
   e['pull-side'].value='right';
   e['capture-value'].value=pull.unit==='reps'?'6':'22.5';
   await pageUnderTest.submit('capture-form');
   assert.match(e['capture-save-status'].textContent,/saved and read back/);
   assert.equal(users.athlete.rugbyAssessmentRecords.at(-1).pullDetails.side,'right');
   assert.equal(result.pullDetails.side,'left');
  }
 }
 const reopened=page({users,search:'?athleteId=athlete'});
 await tick();
 assert.equal(reopened.elements['capture-history'].children.length,6);
 assert.ok(reopened.elements['capture-history'].children.some(row=>/82.5 kg body mass.*grip: pronated.*assistance: none/.test(row.textContent)));
 assert.equal(users.owner.rugbyAssessmentRecords,undefined);
 assert.equal(new Set(users.athlete.rugbyAssessmentRecords.map(record=>record.protocol.id)).size,4);
 const invalid=page({search:'?candidateId=upper_pull&pull=unavailable'});
 await tick();
 assert.equal(invalid.elements.workspace.hidden,true);
 assert.match(invalid.elements.status.textContent,/requested pull is unavailable/);
});
