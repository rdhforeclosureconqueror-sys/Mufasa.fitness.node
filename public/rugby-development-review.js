'use strict';
(()=>{
 const $=id=>document.getElementById(id);let data,revision=0,busy=false,pending,athletes=[],identityRevision=0,sessionInitialized=false;
 const endpoint=id=>'/api/admin/rugby/athletes/'+encodeURIComponent(id)+'/development-priorities';
 const words=value=>String(value).replaceAll('_',' ');
 function element(tag,text){const node=document.createElement(tag);node.textContent=text;return node;}
 async function request(path,options){const identity=identityRevision;await window.RugbyWorkspaceSession.require();sessionInitialized=true;if(identity!==identityRevision)throw Error('Account changed. Reload this page.');const r=await window.MaatApiClient.request(path,options);if(identity!==identityRevision)throw Error('Account changed. Reload this page.');const status=r.response?.status??r.status;if(!r.ok||r.payload?.ok!==true)throw Error(status===401?'Please sign in.':status===403?'Verified admin access is required.':r.payload?.error?.message||'Request failed. Please retry.');return r.payload.data;}
 function checkbox(value,text){const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=value;label.append(input,element('span',text));return label;}
 function evidenceLabel(record){const value=record.protocol.category==='physical'?record.value+' '+record.unit:Object.entries(record.observations).map(([key,value])=>words(key)+': '+words(value)).join('; ');return [record.date,record.protocol.name,'Trial '+record.trial,value,record.combine?'Combine: '+record.combine.name+'; session: '+record.combine.sessionName:'No combine session',...Object.entries(record.context||{}).map(([key,value])=>words(key)+': '+words(value)),'pain: '+(record.pain===null?'unknown':record.pain?'yes':'no'),record.setupNotes,'Record '+record.id].join(' · ');}
 function domain(){const link=data.domains.find(link=>link.domain===$('domain').value);$('guidance').textContent=[link.question,link.interpretation,'Exercise families: '+link.exerciseFamilies.join(', '),link.retest].join(' ');$('exercises').replaceChildren(...link.exerciseOptions.map(option=>checkbox(option.exerciseId,option.displayName)));if(!link.exerciseOptions.length)$('exercises').append(element('p','This menu has drill families for review but no registered exercise options yet.'));}
 let comparisonRevision=0,activeComparison,pendingNote;
 const methodLabels={timingMethod:"Timing method",startProcedure:"Start and timing trigger",equipment:"Equipment",surface:"Surface",footwear:"Footwear",warmup:"Warm-up",recovery:"Recovery",trialRule:"Trial selection",conditions:"Conditions",readiness:"Reported readiness"};
 function clearComparison(){
  comparisonRevision++;activeComparison=undefined;pendingNote=undefined;
  $('comparison-status').textContent='';$('comparison-details').replaceChildren();
  $('comparison-notes').hidden=true;$('comparison-note-history').replaceChildren();
  $('comparison-note').value='';$('comparison-note-status').textContent='';$('save-comparison-note').disabled=false;
 }
 function renderNotes(notes){
  $('comparison-note-history').replaceChildren(...(notes||[]).map(note=>element('li',note.note+' · '+note.recordedAt)));
 }
 function renderComparison(result){clearComparison();const records=result.evidence.filter(r=>r.protocol.id==='sprint_10m');$('sprint-comparison').hidden=records.length<2;for(const id of ['comparison-baseline','comparison-retest'])$(id).replaceChildren(...records.map(r=>{const option=element('option',r.date+' · trial '+r.trial+' · '+r.value+' '+r.unit+' · '+r.id);option.value=r.id;return option;}));if(records.length>1)$('comparison-retest').value=records[1].id;}
 for(const id of ['comparison-baseline','comparison-retest'])$(id).addEventListener('change',clearComparison);
 $('compare-sprints').addEventListener('click',async()=>{clearComparison();const seq=comparisonRevision,athlete=$('athlete').value,query=new URLSearchParams({baselineId:$('comparison-baseline').value,retestId:$('comparison-retest').value});$('comparison-status').textContent='Checking current records and recorded procedures…';try{const path='/api/admin/rugby/athletes/'+encodeURIComponent(athlete)+'/assessment-comparison';
 const result=await request(path+'?'+query);if(seq!==comparisonRevision||athlete!==$('athlete').value)return;$('comparison-status').textContent=result.state==='not_comparable'?'Not comparable under the recorded conditions.':'Requires coach review; comparability is not established.';$('comparison-details').replaceChildren(...result.reasons.map(reason=>element('li',words(reason))),element('li','Baseline: '+result.baseline.value+' '+result.baseline.unit+' · '+result.baseline.date),element('li','Later result: '+result.retest.value+' '+result.retest.unit+' · '+result.retest.date),element('li','No improvement, scientific validity or training authorization established.'));for(const [label,record] of [['Baseline',result.baseline],['Later result',result.retest]]){if(record.methodContext)for(const [key,value]of Object.entries(record.methodContext))$('comparison-details').append(element('li',label+' · '+(methodLabels[key]||words(key))+': '+words(value)));else $('comparison-details').append(element('li',label+' · procedure metadata is missing or unsupported.'));}
 if(!result.reasons.some(reason=>['choose_two_different_records','retest_must_be_on_a_later_date','unsupported_protocol_version_or_metric'].includes(reason))){
  activeComparison={path,query,seq,athlete,baselineId:result.baseline.id,retestId:result.retest.id};
  renderNotes(result.reviewNotes);$('comparison-notes').hidden=false;
 }
 }catch(error){if(seq===comparisonRevision)$('comparison-status').textContent=error.message;}});
 $('comparison-note-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const selected=activeComparison,note=$('comparison-note').value.trim(),button=$('save-comparison-note');
  if(!selected||button.disabled)return;
  const stillSelected=()=>activeComparison===selected&&$('athlete').value===selected.athlete;
  if(!pendingNote||pendingNote.note!==note)pendingNote={note,requestId:crypto.randomUUID()};
  button.disabled=true;$('comparison-note-status').textContent='Saving review note…';
  try{
   const payload={...pendingNote,baselineId:selected.baselineId,retestId:selected.retestId};
   const saved=await request(selected.path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
   if(!stillSelected())return;
   const readback=await request(selected.path+'?'+selected.query);
   if(!stillSelected())return;
   if(!readback.reviewNotes?.some(entry=>entry.id===saved.id))throw Error('Save could not be confirmed. Retry the same note.');
   renderNotes(readback.reviewNotes);pendingNote=undefined;
   if($('comparison-note').value.trim()===note)$('comparison-note').value='';
   $('comparison-note-status').textContent='Review note saved.';
  }catch(error){if(stillSelected())$('comparison-note-status').textContent=error.message;}
  finally{if(stillSelected())button.disabled=false;}
 });
 function sourceContextDetail(priority){
  const detail=document.createElement('details');detail.className='priority-source-context';detail.dataset.priorityId=priority.id;
  detail.append(element('summary','Saved assessment source context · '+words(priority.sourceContextReview?.state||'not_recorded')));
  detail.append(element('p',priority.sourceContextReview?.notice||'No source context was recorded with this historical priority.'));
  const saved=priority.sourceContextSnapshot;
  if(saved){
   for(const record of saved.records||[])detail.append(element('p','Supporting record '+record.evidenceId+' · '+words(record.status)));
   if(saved.context){detail.append(element('p',saved.context.notice));for(const ref of saved.context.relatedSources||[]){
    const row=element('p',ref.id+' · '+ref.label+' · Related context only; not an applied rule. ');
    if(typeof ref.url==='string'&&/^https:\/\/github\.com\/rdhforeclosureconqueror-sys\/Mufasa\.fitness\.node\/blob\/(?:[a-f0-9]{40}|main)\/data\/rugby\//.test(ref.url)){
     const link=element('a',ref.revisionPinned?'Inspect saved repository source':'Inspect repository source (revision was not pinned)');link.href=ref.url;link.target='_blank';link.rel='noopener noreferrer';row.append(link);
    }
    detail.append(row);
   }}
  }
  detail.append(element('p','Context does not approve a procedure, verify competency or authorize training.'));
  return detail;
 }
 function render(result){renderComparison(result);data=result;$('workspace').hidden=false;$('capture').href='/rugby-assessments.html?athleteId='+encodeURIComponent(result.athlete.athleteId);$('gates').replaceChildren(...result.reasons.map(reason=>element('li',reason)));
  $('evidence').replaceChildren(...result.evidence.map(record=>checkbox(record.id,evidenceLabel(record))));
  if(!result.evidence.length)$('evidence').append(element('p','No current captured assessments. Record evidence before saving a priority.'));
  $('domain').replaceChildren(...result.domains.map(link=>{const option=element('option',words(link.domain));option.value=link.domain;return option;}));domain();
  $('history').replaceChildren(...result.priorities.map(priority=>{const section=document.createElement('section');section.append(element('h3',words(priority.currentReviewState)+' · '+words(priority.domain)),element('p',priority.finding),element('p','Reasoning: '+priority.rationale),element('p','Alternative: '+priority.alternative),element('p','Retest: '+priority.retestPlan),element('p','Recorded by '+priority.recordedBy+' on '+priority.recordedAt),element('p','Supporting records: '+priority.evidenceSnapshots.map(evidenceLabel).join('; ')),element('p','Exercise options: '+(priority.exerciseOptions.map(option=>option.displayName).join(', ')||'None selected.')),element('p',priority.evidenceCurrent?'Supporting records are still current.':'Supporting evidence has been corrected. Re-review this priority before using it.'));section.append(sourceContextDetail(priority));const intelligence=priority.exerciseIntelligence;if(intelligence){section.append(element('p','Exercise review: '+intelligence.decision+' · '+words(intelligence.reason)),element('p','Domain evidence: '+(intelligence.evidenceSupportsDomain?'Matched; coaching interpretation remains required.':'Insufficient or unrelated; no exercise justification.')),element('p','Comparable retest: '+intelligence.retest.requirements.join('; ')),element('p','Review required: '+intelligence.reviewRequirements.join('; ')));for(const candidate of intelligence.candidates){section.append(element('p',candidate.displayName+' · '+candidate.decision+' · '+words(candidate.reason)+(candidate.catalogReviewRequired?' · Catalog reference requires review.':'')));if(candidate.referenceUrl){const link=element('a','View '+candidate.displayName+' in Intentional Movement');link.href=candidate.referenceUrl;section.append(link);}}section.append(element('p','Reference options only. Training is not authorized.'));}return section;}));
  if(!result.priorities.length)$('history').append(element('p','No working priorities saved yet.'));$('save').disabled=!result.evidence.length;
 }
 async function load(){clearComparison();$('sprint-comparison').hidden=true;const id=$('athlete').value,seq=++revision;data=undefined;$('workspace').hidden=true;$('history').replaceChildren();$('evidence').replaceChildren();const query=id?'?athleteId='+encodeURIComponent(id):'';$('review-link').href='/rugby-athlete-review.html'+query;const url=new URL(location.href);if(id)url.searchParams.set('athleteId',id);else url.searchParams.delete('athleteId');window.history.replaceState(null,'',url);if(!athletes.some(a=>a.athleteId===id)){$('status').textContent='Choose an available athlete. No other account was selected.';return;}$('status').textContent='Loading current evidence…';try{const result=await request(endpoint(id));if(seq!==revision)return;render(result);$('status').textContent='Working-priority review is active.';}catch(error){if(seq===revision)$('status').textContent=error.message;}}
 window.addEventListener?.('auth:changed',()=>{if(!sessionInitialized)return;identityRevision++;revision++;clearComparison();data=undefined;pending=undefined;athletes=[];clearForm();$('workspace').hidden=true;$('sprint-comparison').hidden=true;$('history').replaceChildren();$('evidence').replaceChildren();$('athlete').replaceChildren();$('athlete').disabled=true;$('status').textContent='Account changed. Reload this page to select an authorized athlete.';});
 function clearForm(){for(const id of ['finding','rationale','alternative','retest'])$(id).value='';$('kind').value='needs_more_evidence';}
 $('athlete').addEventListener('change',()=>{pending=undefined;clearForm();load();});$('domain').addEventListener('change',domain);
 const selected=id=>Array.from($(id).querySelectorAll('input:checked')).map(input=>input.value);
 $('priority').addEventListener('submit',async event=>{event.preventDefault();if(busy)return;const id=$('athlete').value;
  const input={domain:$('domain').value,priorityType:$('kind').value,evidenceIds:selected('evidence'),exerciseIds:selected('exercises'),finding:$('finding').value,rationale:$('rationale').value,alternative:$('alternative').value,retestPlan:$('retest').value};
  const fingerprint=JSON.stringify(input);if(!pending||pending.fingerprint!==fingerprint)pending={fingerprint,requestId:crypto.randomUUID()};
  busy=true;$('athlete').disabled=true;$('save').disabled=true;$('status').textContent='Saving working priority…';
  try{const saved=await request(endpoint(id),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...input,requestId:pending.requestId})}),readback=await request(endpoint(id));if(!readback.priorities.some(priority=>priority.id===saved.id))throw Error('Save could not be confirmed. Retry without changing the form.');render(readback);pending=undefined;clearForm();$('status').textContent='Working priority saved and read back. Training and stage unchanged.';}catch(error){$('status').textContent=error.message;}finally{busy=false;$('athlete').disabled=false;$('save').disabled=!data?.evidence.length;}
 });
 request('/api/admin/rugby/athlete-reviews').then(roster=>{athletes=roster;for(const athlete of athletes){const option=element('option',athlete.name);option.value=athlete.athleteId;$('athlete').append(option);}const params=new URLSearchParams(location.search),wanted=params.get('athleteId');$('athlete').disabled=!athletes.length;
  if(params.has('athleteId')){if((params.getAll('athleteId').length!==1||!athletes.some(a=>a.athleteId===wanted))){$('athlete').value='';$('status').textContent='Requested athlete is unavailable or not authorized. Choose an available athlete. No other account was selected.';return;}$('athlete').value=wanted;load();}
  else $('status').textContent=athletes.length?'Choose an athlete to review working priorities.':'No saved athletes yet.';
 }).catch(error=>{$('status').textContent=error.message;});
})();
