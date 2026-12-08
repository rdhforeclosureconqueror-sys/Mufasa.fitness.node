'use strict';
(()=>{
 const $=id=>document.getElementById(id);let catalog,revision=0,pendingSubmission=null,positionRevision=0,contextInputs={},savedRecords=[],bindingCandidateId=null;
 let guidedCandidateId = null;
 const pullKeys=['side','validReps','bodyMassKg','grip','assistance'];
 const jobs = window.RugbyPositionJobs && window.createRugbyJobBrowser?.($('rugby-job-browser'), openJobCapture);
 const strengthProcedureDraft={
  name:'Goblet box squat · 5 controlled reps · v1',
  setup:'Proposed local test for adults familiar with the goblet squat, under qualified coaching supervision. Use one dumbbell held at the chest and a stable box of recorded height. Count a rep when the athlete lowers under control, lightly touches the box without sitting or bouncing, then returns to standing without assistance. Record the actual dumbbell mass in kg and the number of valid reps. A completed result requires 5 valid reps at a coach-selected submaximal load. Stop for pain, injury concern, or loss of control. For a comparable retest, match box height, stance, footwear, equipment, warm-up, rest and trial rules. Record the exact local setup and trial rules before use.'
 };
 const words=value=>String(value).replaceAll('_',' ');
 async function api(path,body){
  await window.RugbyWorkspaceSession.require();
  const response=await window.MaatApiClient.request(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
  const status=response.response?.status??response.status;
  if(!response.ok||response.payload?.ok!==true){
   const error=Error(response.payload?.error?.message||(status===401?'Please sign in first.':'Could not access assessment records.'));
   error.status=status;
   throw error;
  }
  return response.payload.data;
 }
 function syncAthleteLinks(){
  const id=$('capture-athlete').value,query=id?'?athleteId='+encodeURIComponent(id):'';
  for(const [link,path] of [['athlete-review-link','/rugby-athlete-review.html'],['development-review-link','/rugby-development-review.html']]){$(link).href=path+query;$(link).hidden=!catalog?.canConfigure||!id;}
 }
 function rememberAthlete(){const url=new URL(location.href);if($('capture-athlete').value)url.searchParams.set('athleteId',$('capture-athlete').value);else url.searchParams.delete('athleteId');window.history.replaceState(null,'',url);syncAthleteLinks();}
 function option(value,label){const item=document.createElement('option');item.value=value;item.textContent=label;return item;}
 function endpoint(){return $('capture-athlete').value?'/api/admin/rugby/athletes/'+encodeURIComponent($('capture-athlete').value)+'/assessment-records':'/api/me/rugby/assessment-records';}
 function positionEndpoint(){return endpoint().replace('assessment-records','assessment-positions');}
 function relevantIds(){
  const selected=[$('capture-primary').value,$('capture-secondary').value].filter(Boolean).map(Number);
  if(!selected.length)return new Set((catalog.candidateAssessments||[]).map(item=>item.id));
  const ids = new Set((catalog.positionProfiles||[]).filter(profile=>selected.includes(profile.number)).flatMap(profile=>[...profile.assessmentIds,...Object.values(profile.alternatives).flat()]));
  if (guidedCandidateId) ids.add(guidedCandidateId);
  return ids;
 }
 function openJobCapture(candidateId, protocolId, positionNumber, role) {
  if ($('save-capture').disabled || $('binding-form').querySelector('button').disabled) return;
  guidedCandidateId = candidateId;
  $('capture-combine').value = '';
  renderPositionMenu();
  $('framework-candidate').value = candidateId;
  $('framework-candidate').closest('details').open = true;
  renderCandidate();

  if (protocolId) {
   $('capture-protocol').value = protocolId;
   clearMethod();
   renderProtocol();
   contextInputs.position.value = String(positionNumber);
   contextInputs.role.value = role;
   $('capture-protocol').focus();
  } else {
   $('binding-name').focus();
  }
 }
 function renderCandidate(){
  const candidate=(catalog.candidateAssessments||[]).find(item=>item.id===$('framework-candidate').value);if(!candidate)return;
  if(bindingCandidateId!==candidate.id){$('binding-name').value=candidate.name;$('binding-setup').value='';bindingCandidateId=candidate.id;}
  $('candidate-guide').href='/rugby-assessment-guides/'+encodeURIComponent(candidate.id)+'.html';
  $('candidate-procedure').textContent=candidate.name+'. '+candidate.procedure;
  $('candidate-validity').replaceChildren(...candidate.validityCriteria.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
  $('candidate-stop').textContent=candidate.stopRule;
  const bindings=catalog.protocols.filter(item=>item.candidateId===candidate.id);
  const hasStandardPresses=candidate.id==='upper_push'&&catalog.protocols.some(item=>item.pressMeasurement);
  const hasStandardPulls=candidate.id==='upper_pull'&&catalog.protocols.some(item=>item.pullMeasurement);
  $('candidate-bindings').textContent=hasStandardPulls?'Choose a familiar pull from the Test dropdown. Each exercise has its own performance records.':hasStandardPresses?'Choose a familiar press from the Test dropdown. Each exercise has its own performance records.':bindings.length?bindings.length+' local capture procedure(s) registered. Select one in the test dropdown below.':'No exact local procedure registered. Existing similarly named tests do not establish procedure equivalence.';
  $('binding-form').hidden=!catalog.canConfigure;
  const draft=$('strength-procedure-draft');
  if(draft)draft.hidden=!catalog.canConfigure||candidate.id!=='lower_strength';
 }
 function renderPositionMenu(){
  const primary=$('capture-primary').value,secondary=$('capture-secondary').value;
  $('position-guide').href=primary?'/rugby-positions/'+encodeURIComponent(primary)+'.html':'/rugby-learning.html#positions';
  $('secondary-guide').hidden=!secondary;$('secondary-guide').href=secondary?'/rugby-positions/'+encodeURIComponent(secondary)+'.html':'/rugby-learning.html#positions';
  const previous=$('framework-candidate').value,ids=relevantIds();
  $('framework-candidate').replaceChildren(...(catalog.candidateAssessments||[]).filter(item=>ids.has(item.id)).map(item=>option(item.id,item.name+' · '+item.mode)));
  if(ids.has(previous))$('framework-candidate').value=previous;
  const requested=new URLSearchParams(location.search).get('candidateId');
  if(!previous&&requested&&ids.has(requested))$('framework-candidate').value=requested;
  const selected=[$('capture-primary').value,$('capture-secondary').value].filter(Boolean).map(Number);
  $('position-demands').textContent=(catalog.positionProfiles||[]).filter(profile=>selected.includes(profile.number)).map(profile=>profile.number+' · '+profile.name+': '+profile.demands.join('; ')).join(' | ')||'All positions shown. Relevant menus are options, not a requirement to perform every test.';
  renderCandidate();renderProtocols();
 }
 async function loadPositions(){
  const selected=++positionRevision,path=positionEndpoint();const saved=await api(path);if(selected!==positionRevision)return;
  $('capture-primary').value=saved.primary?String(saved.primary):'';$('capture-secondary').value=saved.secondary?String(saved.secondary):'';renderPositionMenu();
 }
 function renderContext(protocol){
  contextInputs={};$('context-fields').replaceChildren();$('context-fields').hidden=!protocol.candidateId;if(!protocol.candidateId)return;
  const heading=document.createElement('p');heading.textContent='Record actual context. These entries require review and do not authorize contact or progression.';$('context-fields').append(heading);
  function field(key,labelText,values){
   const label=document.createElement('label'),control=document.createElement(values?'select':'input');label.textContent=labelText;control.dataset.context=key;control.required=key!=='clipRef';control.maxLength=key==='conditions'?1000:key==='role'||key==='supervisor'?100:300;
   if(values)for(const value of values)control.append(option(value,words(value)));
   label.append(control);$('context-fields').append(label);contextInputs[key]=control;return control;
  }
  const position=field('position','Position observed',['',...(catalog.positionProfiles||[]).map(profile=>String(profile.number))]);position.value=$('capture-primary').value;
  field('role','Actual role / task');field('side','Side / shoulder',['unknown','left','right','bilateral','not_applicable']);
  field('environment','Environment',['training','gym','field','match','simulator','other']);field('pressure','Pressure',['unknown','unopposed','controlled','live']);field('readiness','Reported readiness',['unknown','fresh','normal','fatigued','pain']);field('conditions','Equipment, surface, approach and setup conditions');
  if(protocol.observationKeys?.includes('development_state'))for(const key of ['prompts','behavior','decision','execution','outcome','clipRef'])field(key,words(key)+(key==='clipRef'?' (optional reference)':' · enter not assessed if unknown'));
  if(protocol.candidateId==='reactive_tracking'){
   const limiter=field('trackingLimiter','What broke down first?',['unclear','late_read','cut_control']);
   limiter.replaceChildren(option('unclear','Unclear or no breakdown observed'),option('late_read','Late or incorrect first read'),option('cut_control','Correct read, lost control in the cut'));
  }
  if(protocol.candidateSnapshot.contact){field('supervisor','Supervisor name (or not recorded)');field('supervision','Supervision evidence',['not_established','qualified_reported']);field('contactLevel','Contact level',['unknown','no_contact','walkthrough','controlled','live']);field('space','Space / equipment / environment');field('prerequisites','Prerequisites observed',['not_assessed','not_demonstrated','demonstrated']);}
 }
 function renderCorrections(){
  const previous=$('capture-correction').value;
  const superseded=new Set(savedRecords.map(record=>record.supersedes).filter(Boolean));
  $('capture-correction').replaceChildren(option('','New result'),...savedRecords.filter(record=>record.protocol.id===$('capture-protocol').value&&!superseded.has(record.id)).map(record=>option(record.id,'Correct '+record.date+' · trial '+record.trial+' · '+record.id)));
  if(savedRecords.some(record=>record.id===previous&&record.protocol.id===$('capture-protocol').value&&!superseded.has(record.id)))$('capture-correction').value=previous;
 }
 const methodKeys=['timingMethod','startProcedure','equipment','surface','footwear','warmup','recovery','trialRule','conditions','readiness'];
 function renderMethod(){const protocol=catalog?.protocols.find(p=>p.id===$('capture-protocol').value),supported=protocol?.id==='sprint_10m'&&protocol.version===1&&!protocol.candidateId;const enabled=supported&&$('method-enabled').checked;$('sprint-procedure').hidden=!supported;$('method-fields').hidden=!enabled;for(const key of methodKeys){$('method-'+key).disabled=!enabled;$('method-'+key).required=enabled;}}
 function clearMethod(){ $('method-enabled').checked=false;for(const key of methodKeys)$('method-'+key).value=key==='readiness'?'unknown':'';renderMethod();}
 $('method-enabled').addEventListener('change',renderMethod);
 function renderProtocol(){
  const protocol=catalog.protocols.find(item=>item.id===$('capture-protocol').value);if(!protocol)return;
  const movement=protocol.category!=='physical';$('protocol-setup').textContent=protocol.setup+(protocol.candidateSnapshot?' '+protocol.candidateSnapshot.validityCriteria.join(' ')+' '+protocol.candidateSnapshot.stopRule:'');$('physical-fields').hidden=movement;$('movement-fields').hidden=!movement;$('capture-value').required=!movement;$('capture-value').disabled=movement;$('capture-value').value='';$('capture-unit').textContent=protocol.pullMeasurement||protocol.pressMeasurement||('Measurement ('+(protocol.unit||'')+')');
  $('capture-value').step=protocol.unit==='reps'?'1':'any';
  $('press-guide-return').hidden=!protocol.pressMeasurement;
  const pressFields=[['press-reps',protocol.pressMeasurement&&protocol.unit==='kg'],['press-side',protocol.pressMeasurement&&protocol.unit==='reps']];
  $('pull-guide-return').hidden=!protocol.pullMeasurement;
  const pullFields=pullKeys.map(key=>['pull-'+key,protocol.pullFields?.includes(key)]);
  for(const [id,enabled] of [...pressFields,...pullFields]){
   $(id+'-label').hidden=!enabled;$(id).disabled=!enabled;$(id).required=Boolean(enabled);$(id).value='';
  }
  $('movement-fields').replaceChildren();
  for(const key of protocol.observationKeys||[]){const label=document.createElement('label'),select=document.createElement('select');label.textContent=words(key);select.dataset.observation=key;for(const value of protocol.observationValues?.[key]||['not_assessed','observed','not_observed'])select.append(option(value,words(value)));label.append(select);$('movement-fields').append(label);}
  renderMethod();renderContext(protocol);
  renderCorrections();
 }
 function renderProtocols(){
  const combine=catalog.combines.find(item=>item.id===$('capture-combine').value);
  $('session-label').hidden=!combine;$('capture-session').required=!!combine;if(!combine)$('capture-session').value='';
  const relevant=relevantIds();
  const previousVariant=catalog.protocols.find(item=>item.id===$('capture-protocol').value&&(item.pressMeasurement||item.pullMeasurement));
  $('capture-protocol').replaceChildren(...catalog.protocols.filter(item=>combine?combine.protocolIds.includes(item.id):!item.candidateId||relevant.has(item.candidateId)).map(item=>option(item.id,item.name+' · '+item.category)));
  if(previousVariant&&(!combine||combine.protocolIds.includes(previousVariant.id)))$('capture-protocol').value=previousVariant.id;
  renderProtocol();
 }
 async function loadCatalog(){
  catalog=await api('/api/me/rugby/assessment-catalog');
  const primary=$('capture-primary').value,secondary=$('capture-secondary').value;
  for(const id of ['capture-primary','capture-secondary'])$(id).replaceChildren(option('','Not specified'),...(catalog.positionProfiles||[]).map(profile=>option(String(profile.number),profile.number+' · '+profile.name)));
  $('capture-primary').value=primary;$('capture-secondary').value=secondary;
  $('capture-combine').replaceChildren(option('','Standalone assessment'),...catalog.combines.map(item=>option(item.id,item.name)));
  $('combine-tests').replaceChildren();
  for(const protocol of catalog.protocols){const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=protocol.id;label.append(input,document.createTextNode(protocol.name));$('combine-tests').append(label);}
  $('configuration').hidden=!catalog.canConfigure;renderPositionMenu();
  if (jobs) {
   jobs.update(catalog);
   $('rugby-job-browser').hidden = false;
  }
 }
 function describe(record){
  const result=record.protocol.category==='physical'?record.value+' '+record.unit:Object.entries(record.observations).map(([key,value])=>words(key)+': '+words(value)).join('; ');
  const press=record.pressDetails;
  const pull=record.pullDetails;
  const detail=pull?[
   pull.side&&pull.side+' arm',pull.validReps&&pull.validReps+' valid reps',
   pull.bodyMassKg&&pull.bodyMassKg+' kg body mass',pull.grip&&'grip: '+pull.grip,pull.assistance&&'assistance: '+pull.assistance
  ].filter(Boolean).join(' · '):press?(press.side?press.side+' arm':press.validReps+' valid reps'):'';
  return [record.date,record.protocol.name,result,detail,'trial '+record.trial,words(record.source),'pain: '+(record.pain===null?'unknown':record.pain?'yes':'no'),record.combine?record.combine.name+' / '+record.combine.sessionName:'Standalone assessment',record.setupNotes,record.protocol.id==='sprint_10m'?(record.methodSnapshot?.schemaVersion===1&&record.methodSnapshot.context?.timingMethod?'Recorded sprint procedure: '+words(record.methodSnapshot.context.timingMethod)+' · declared, not independently verified':'Sprint procedure identity not recorded'):'',...Object.entries(record.context||{}).map(([key,value])=>words(key)+': '+words(value))].filter(Boolean).join(' · ');
 }
 async function history(){
  const selected=++revision,path=endpoint();$('capture-history').replaceChildren();$('baseline-status').textContent='Checking saved results…';
  const records=await api(path);if(selected!==revision)return records;savedRecords=records;renderCorrections();
  const superseded=new Set(records.map(record=>record.supersedes).filter(Boolean));
  const items=records.length?records.slice().reverse().map(record=>(superseded.has(record.id)?'Superseded historical result · ':'')+(record.supersedes?'Correction · ':'')+describe(record)):['No movement or physical assessment records saved through this workflow yet.'];
  $('capture-history').replaceChildren(...items.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
  const count=records.filter(record=>!superseded.has(record.id)).length;
  $('baseline-status').textContent=count?count+' current assessment record(s) loaded from '+($('capture-athlete').value?'the selected athlete record.':'your account.'):'No structured assessments saved for this athlete yet. Choose an appropriate procedure and record a result when ready.';
  return records;
 }
 $('reload-capture').addEventListener('click',async()=>{
  const button=$('reload-capture');button.disabled=true;
  try{await history();$('status').textContent='Saved results reloaded from the athlete record. Your form entries are unchanged.';}catch(error){$('baseline-status').textContent='Saved results could not be checked. Please retry. ';$('status').textContent=error.message;}finally{button.disabled=false;}
 });
 $('capture-combine').addEventListener('change',renderProtocols);$('capture-protocol').addEventListener('change',()=>{clearMethod();renderProtocol();});
 $('capture-athlete').addEventListener('change',()=>{const saveStatus=$('capture-save-status');if(saveStatus)saveStatus.textContent='';guidedCandidateId=null;rememberAthlete();clearMethod();savedRecords=[];pendingSubmission=null;$('capture-primary').value='';$('capture-secondary').value='';$('capture-value').value='';$('capture-notes').value='';$('capture-pain').value='unknown';$('capture-trial').value='1';renderPositionMenu();history().catch(error=>{$('status').textContent=error.message;});loadPositions().catch(error=>{$('position-status').textContent=error.message;});});
 $('capture-correction').addEventListener('change',()=>{
  const record=savedRecords.find(record=>record.id===$('capture-correction').value);if(!record)return;
  $('capture-combine').value=record.combine?.id||'';renderProtocols();$('capture-protocol').value=record.protocol.id;renderProtocol();$('capture-correction').value=record.id;$('capture-session').value=record.combine?.sessionName||'';
  $('capture-date').value=record.date;$('capture-trial').value=String(record.trial);$('capture-pain').value=record.pain===null?'unknown':record.pain?'yes':'no';$('capture-notes').value=record.setupNotes;
  clearMethod();if(record.methodSnapshot?.schemaVersion===1&&record.methodSnapshot.context){$('method-enabled').checked=true;for(const key of methodKeys)$('method-'+key).value=record.methodSnapshot.context[key];renderMethod();}
  if(record.protocol.category==='physical')$('capture-value').value=String(record.value);
  if(record.pressDetails?.side)$('press-side').value=record.pressDetails.side;
  if(record.pressDetails?.validReps!==undefined)$('press-reps').value=String(record.pressDetails.validReps);
  for(const [key,value] of Object.entries(record.pullDetails||{}))if(pullKeys.includes(key))$('pull-'+key).value=String(value);
  for(const select of $('movement-fields').querySelectorAll('select'))select.value=record.observations?.[select.dataset.observation]||'not_assessed';
  for(const [key,input] of Object.entries(contextInputs))input.value=String(record.context?.[key]??'');
 });
 for(const id of ['capture-primary','capture-secondary'])$(id).addEventListener('change',()=>{guidedCandidateId=null;renderPositionMenu();});
 $('framework-candidate').addEventListener('change',renderCandidate);
 $('load-strength-procedure-draft')?.addEventListener('click',()=>{
  if(!catalog?.canConfigure||$('framework-candidate').value!=='lower_strength')return;
  $('binding-name').value=strengthProcedureDraft.name;
  $('binding-setup').value=strengthProcedureDraft.setup;
 });
 $('position-form').addEventListener('submit',async event=>{
  event.preventDefault();const path=positionEndpoint(),target=$('capture-athlete').value,button=event.currentTarget.querySelector('button');button.disabled=true;
  try{const value={primary:Number($('capture-primary').value),secondary:$('capture-secondary').value?Number($('capture-secondary').value):null};await api(path,value);const saved=await api(path);if(saved.primary!==value.primary||saved.secondary!==value.secondary)throw Error('Position readback failed');if(target===$('capture-athlete').value)$('position-status').textContent='Position preferences saved and read back. No participation or stage assigned.';}
  catch(error){$('position-status').textContent=error.message;}finally{button.disabled=false;}
 });
 $('capture-form').addEventListener('submit',async event=>{
  event.preventDefault();$('save-capture').disabled=true;$('capture-athlete').disabled=true;
  const saveStatus=$('capture-save-status')||$('status');
  saveStatus.textContent='Saving assessment…';
  let saveReturned=false;
  try{
   const protocol=catalog.protocols.find(item=>item.id===$('capture-protocol').value);
   const body={protocolId:protocol.id,date:$('capture-date').value,trial:Number($('capture-trial').value),pain:$('capture-pain').value==='unknown'?null:$('capture-pain').value==='yes',setupNotes:$('capture-notes').value};
   if(protocol.category==='physical')body.value=Number($('capture-value').value);
   else body.observations=Object.fromEntries([...$('movement-fields').querySelectorAll('select')].map(select=>[select.dataset.observation,select.value]));
   if(protocol.id==='sprint_10m'&&!protocol.candidateId&&$('method-enabled').checked)body.methodContext=Object.fromEntries(methodKeys.map(key=>[key,$('method-'+key).value]));
   if(protocol.pressMeasurement)body.pressDetails=protocol.unit==='reps'
    ?{side:$('press-side').value}
    :{validReps:$('press-reps').value===''?null:Number($('press-reps').value)};
   if(protocol.pullFields)body.pullDetails=Object.fromEntries(protocol.pullFields.map(key=>{
    const value=$('pull-'+key).value;
    return [key,key==='validReps'||key==='bodyMassKg'?(value===''?null:Number(value)):value];
   }));
   if(protocol.candidateId)body.context=Object.fromEntries(Object.entries(contextInputs).map(([key,control])=>[key,key==='position'?Number(control.value):control.value]));
   if($('capture-correction').value)body.supersedes=$('capture-correction').value;
   if($('capture-combine').value){body.combineId=$('capture-combine').value;body.sessionName=$('capture-session').value;}
   const fingerprint=endpoint()+JSON.stringify(body);
   if(pendingSubmission?.fingerprint!==fingerprint)pendingSubmission={fingerprint,requestId:crypto.randomUUID()};
   body.requestId=pendingSubmission.requestId;
   const saved=await api(endpoint(),body);
   saveReturned=true;
   saveStatus.textContent='Checking the saved result…';
   const records=await history();
   if(!records.some(record=>record.id===saved.id))throw Error('The result did not appear in saved results.');
   pendingSubmission=null;
   saveStatus.textContent=$('status').textContent='Assessment saved and read back from the athlete record. It is available in athlete evidence review.';
  }catch(error){
   $('status').textContent=error.message;
   if(!saveReturned&&[400,401,403,404,409,429].includes(error.status)){
    saveStatus.textContent='Assessment not saved. '+error.message;
   }else{
    const retry='Reload saved results or retry the unchanged submission.';
    $('baseline-status').textContent='The save could not be confirmed. '+retry;
    saveStatus.textContent=(saveReturned?'The server accepted the save, but readback failed. ':'The save could not be confirmed. ')+error.message+' '+retry;
   }
  }finally{$('save-capture').disabled=false;$('capture-athlete').disabled=false;}
 });
 async function saveConfig(form,body){
  const button=form.querySelector('button');button.disabled=true;
  try{const saved=await api('/api/admin/rugby/assessment-catalog',body);await loadCatalog();if(![...catalog.protocols,...catalog.combines].some(item=>item.id===saved.id))throw Error('Definition readback could not be verified.');$('config-status').textContent='Definition saved and verified. Select it in the assessment form above.';}
  catch(error){$('config-status').textContent=error.message;}finally{button.disabled=false;}
 }
 $('protocol-form').addEventListener('submit',event=>{event.preventDefault();saveConfig(event.currentTarget,{kind:'physical_test',name:$('new-protocol-name').value,unit:$('new-protocol-unit').value,setup:$('new-protocol-setup').value});});
 $('combine-form').addEventListener('submit',event=>{event.preventDefault();saveConfig(event.currentTarget,{kind:'combine',name:$('new-combine-name').value,setup:$('new-combine-setup').value,protocolIds:[...$('combine-tests').querySelectorAll('input:checked')].map(input=>input.value)});});
 $('binding-form').addEventListener('submit',event=>{event.preventDefault();saveConfig(event.currentTarget,{kind:'candidate_capture',candidateId:$('framework-candidate').value,name:$('binding-name').value,setup:$('binding-setup').value});});
 const today=new Date();$('capture-date').value=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-');
 (async()=>{
  try{await loadCatalog();const params=new URLSearchParams(location.search),requested=params.has('athleteId'),target=params.get('athleteId');
   if(catalog.canConfigure){const athletes=await api('/api/admin/rugby/athlete-reviews');for(const athlete of athletes)$('capture-athlete').append(option(athlete.athleteId,athlete.name+' · coach recording'));
    if(requested&&(params.getAll('athleteId').length!==1||!athletes.some(athlete=>athlete.athleteId===target)))throw Error('Requested athlete is unavailable or not authorized. Return to Rugby HQ or athlete review and choose an available athlete. No other account was selected.');
    if(requested)$('capture-athlete').value=target;
   }else if(requested)throw Error('Verified coaching access or platform admin access is required to open a selected athlete. Return to Rugby HQ to open your own assessments.');
   const variants=[['press','upper_push'],['pull','upper_pull']].filter(([key])=>params.has(key));
   let variantId;
   if(variants.length){
    const [key,candidate]=variants[0];
    variantId=params.get(key);
    const protocol=catalog.protocols.find(item=>item.id===variantId&&item[key+'Measurement']);
    if(variants.length!==1||params.getAll(key).length!==1||params.get('candidateId')!==candidate||!protocol)
     throw Error('The requested '+key+' is unavailable. Return to its assessment guide and choose an exercise again.');
    guidedCandidateId=candidate;
   }
   syncAthleteLinks();await loadPositions();
   if(variantId){
    $('framework-candidate').value=guidedCandidateId;renderCandidate();
    $('capture-protocol').value=variantId;renderProtocol();
   }
   await history();$('workspace').hidden=false;$('status').textContent='Movement, physical and rugby-skill capture is active.';
   if(variantId&&location.hash==='#capture-form')$('capture-form').scrollIntoView();
  }catch(error){$('status').textContent=error.message;}
 })();
})();
