'use strict';
(()=>{
 const $=id=>document.getElementById(id);let data,revision=0,busy=false,pending,athletes=[],identityRevision=0,sessionInitialized=false,matchFocus;
 const endpoint=id=>'/api/admin/rugby/athletes/'+encodeURIComponent(id)+'/development-priorities';
 const reviewEndpoint=id=>endpoint(id)+(matchFocus?'?'+new URLSearchParams(matchFocus):'');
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
 function resistanceReviewForm(priority,athleteId){
  const panel=element('details','');
  panel.append(element('summary','Review resistance options'));
  const form=element('form','');
  const status=element('p','');
  status.setAttribute('role','status');
  const output=element('ul','');
  function field(label,input){
   const node=element('label',label);
   node.append(input);form.append(node);
   return input;
  }
  const date=field('Proposed session date',element('input',''));
  date.type='date';date.required=true;
  const experience=field('Training experience',element('select',''));
  for(const [value,label] of [['','Choose experience'],['beginner','Beginner'],['intermediate','Intermediate'],['advanced','Advanced']]){
   const option=element('option',label);option.value=value;experience.append(option);
  }
  experience.required=true;
  const equipmentFields=element('fieldset','');
  equipmentFields.append(element('legend','Equipment available'));
  const equipment=['dumbbell','barbell','band','machine','kettlebell','cable','other'].map(name=>{
   const item=checkbox(name,words(name));equipmentFields.append(item);return item.firstElementChild;
  });
  form.append(equipmentFields);
  const limitations=field('Exercises or movement patterns to exclude, separated by commas',element('input',''));
  limitations.maxLength=800;
  const minutes=field('Other training minutes that day (leave blank if unknown)',element('input',''));
  minutes.type='number';minutes.min='0';minutes.max='1440';minutes.step='1';
  const dates=field('Match dates in this training window (YYYY-MM-DD, separated by commas)',element('input',''));
  dates.maxLength=1300;
  const noMatches=element('input','');noMatches.type='checkbox';
  field('I checked the schedule and there are no matches in this window ',noMatches);
  const submit=element('button','Review options');
  submit.type='submit';
  form.append(submit);panel.append(form,status,output);
  const split=value=>value.split(',').map(item=>item.trim()).filter(Boolean);
  let inputVersion=0;
  form.addEventListener('input',()=>{inputVersion++;output.replaceChildren();status.textContent='';});
  form.addEventListener('submit',async event=>{
   event.preventDefault();if(submit.disabled)return;
   const expectedInputVersion=inputVersion;
   const enteredDates=split(dates.value);
   if(enteredDates.length&&noMatches.checked){
    status.textContent='Enter match dates or mark that there are no matches.';return;
   }
   output.replaceChildren();submit.disabled=true;status.textContent='Checking saved evidence and constraints…';
   const payload={sessionDate:date.value,experienceLevel:experience.value,equipment:equipment.filter(node=>node.checked).map(node=>node.value),
    limitations:split(limitations.value),...(minutes.value!==''?{sameDayMinutes:Number(minutes.value)}:{}),
    ...(enteredDates.length||noMatches.checked?{matchDates:enteredDates}:{})};
   try{
    const result=await request(endpoint(athleteId)+'/'+encodeURIComponent(priority.id)+'/resistance-review',{
     method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)
    });
    if(!panel.isConnected||expectedInputVersion!==inputVersion)return;
    status.textContent=reviewSummary(result);
    const calendar=result.matchProximity;
    const matchText=!result.calendarKnown?'Match calendar unknown.':
     ['Match calendar provided.',calendar.daysToMatch===null?'':'Next match in '+calendar.daysToMatch+' day(s).',calendar.daysSinceMatch===null?'':'Last match '+calendar.daysSinceMatch+' day(s) ago.'].filter(Boolean).join(' ');
    output.append(element('li','Catalog references only. Strength procedure and source review are still required.'),element('li',result.sameDayMinutes===null?'Same-day workload unknown.':'Other training: '+result.sameDayMinutes+' minutes reported.'),
     element('li',matchText));
    for(const candidate of result.candidates){
     const row=element('li',''),link=element('a',candidate.displayName);
     link.href='/anatomy-engine/exercise-preview.html?exercise='+encodeURIComponent(candidate.exerciseId);
     row.append(link,document.createTextNode(' · '+words(candidate.equipment)+(candidate.savedOption?' · saved option':' · alternative reference')));
     output.append(row);
    }
    if(!result.candidates.length)output.append(element('li','No references for these review conditions.'));
   }catch(error){if(panel.isConnected&&expectedInputVersion===inputVersion)status.textContent=error.message;}
   finally{submit.disabled=false;}
  });
  return panel;
 }
 function reviewSummary(review){
  if(review.decision==='REFER')return 'Pause training. Follow up on the reported pain or injury.';
  switch(review.reason){
   case 'readiness_stale_checkin':return 'On hold. Ask the athlete to complete a fresh readiness check-in.';
   case 'readiness_missing_history':
   case 'readiness_missing_checkin':return 'On hold. Ask the athlete to complete a readiness check-in.';
   case 'readiness_invalid_history':return 'On hold. Review the athlete’s check-in history.';
   case 'readiness_reported_fatigue_or_team_load':return 'On hold. Review reported fatigue or team workload.';
   case 'domain_evidence_required':return 'On hold. Link current assessment evidence for this priority.';
   case 'unknown_safety':return 'On hold. Review the athlete’s readiness and safety information.';
   default:return review.decision==='HOLD'?'On hold. See the review details.':'Coach review required before assigning training.';
  }
 }
 function priorityCard(priority,athleteId){
  const section=document.createElement('section');
  const domain=words(priority.domain);
  const title=domain.charAt(0).toUpperCase()+domain.slice(1);
  const intelligence=priority.exerciseIntelligence;
  section.append(element('h3',title+(priority.currentReviewState==='needs_re_review'?' · Review needed':'')),element('p',priority.finding));
  const [firstAssessment,...otherAssessments]=priority.evidenceSnapshots;
  if(firstAssessment){
   const measured=firstAssessment.protocol.category==='physical'?' · '+firstAssessment.value+' '+firstAssessment.unit:'';
   const additional=otherAssessments.length?' · '+otherAssessments.length+' more':'';
   section.append(element('p',firstAssessment.protocol.name+measured+additional));
  }
  if(!priority.evidenceCurrent) section.append(element('p','The supporting assessment has changed. Review the current result.'));
  else if(priority.sourceContextReview?.state==='context_unavailable') section.append(element('p','The assessment is linked. Its procedure and source still need review.'));
  else if(priority.currentReviewState==='needs_re_review') section.append(element('p','Review the saved assessment source details.'));
  if(intelligence) section.append(element('p',reviewSummary(intelligence)));

  if(priority.domain==='strength'&&priority.priorityType==='physical_capacity')section.append(resistanceReviewForm(priority,athleteId));

  const details=element('details','');
  details.className='priority-review-details';
  details.append(element('summary','Coaching notes and assessment details'));
  for(const [label,value] of [['Reasoning',priority.rationale],['Other explanation',priority.alternative],['Retest plan',priority.retestPlan]]){
   details.append(element('h4',label),element('p',value));
  }
  details.append(element('h4','Supporting assessments'));
  const assessments=element('ul','');
  for(const record of priority.evidenceSnapshots)assessments.append(element('li',evidenceLabel(record)));
  details.append(assessments,sourceContextDetail(priority));
  if(priority.exerciseOptions.length)details.append(element('p','Saved exercise options · '+priority.exerciseOptions.map(option=>option.displayName).join(', ')));

  if(intelligence){
   details.append(element('h4','Review requirements'),element('p',intelligence.decision+' · '+words(intelligence.reason)),
    element('p',intelligence.evidenceSupportsDomain?'The assessment matches the priority domain. Coach interpretation is required.':'The assessment evidence is insufficient or unrelated to the priority.'));
   const requirements=element('ul','');
   for(const requirement of intelligence.reviewRequirements)requirements.append(element('li',requirement));
   details.append(requirements,element('h4','How to repeat the assessment'));
   const retest=element('ul','');
   for(const requirement of intelligence.retest.requirements)retest.append(element('li',requirement));
   details.append(retest);
   for(const candidate of intelligence.candidates){
    details.append(element('p',candidate.displayName+' · '+candidate.decision+' · '+words(candidate.reason)+(candidate.catalogReviewRequired?' · Catalog reference requires review.':'')));
    if(candidate.referenceUrl){
     const link=element('a','View '+candidate.displayName+' in Intentional Movement');
     link.href=candidate.referenceUrl;
     details.append(link);
    }
   }
   details.append(element('p','Training authorization is required.'));
  }
  details.append(element('p','Recorded by '+priority.recordedBy+' on '+priority.recordedAt));
  section.append(details);
  return section;
 }
 function renderJobCoverage(coverage){
  const target=$('combine-job-coverage');
  target.replaceChildren();
  if(!coverage?.length){
   target.append(element('p','Choose a position in Assessments and combines to see its job and assessment coverage.'));
   return;
  }
  for(const position of coverage){
   const details=element('details','');
   const counts=position.jobs.filter(job=>job.evidence.some(record=>record.relationship==='direct_job_record')).length;
   details.append(element('summary',position.name+' · '+counts+' of '+position.jobs.length+' jobs with a direct record'));
   if(position.sharedGuides.length){
    details.append(element('h3','Assessment guides shared across jobs'));
    const list=element('ul','');
    for(const group of position.sharedGuides)list.append(element('li',group.assessment+' · '+group.jobs.map(job=>job.job).join(', ')));
    details.append(list);
   }
   for(const phase of ['Attack','Defence']){
    details.append(element('h3',phase));
    const list=element('ul','');
    for(const job of position.jobs.filter(item=>item.phase===phase)){
     const row=element('li','');
     row.append(element('strong',job.job),element('p',job.observe),
      element('p',job.assessment ? 'Assessment guide · '+job.assessment : 'Coach-defined field observation needed.'));
     for(const record of job.evidence){
      const relation=record.relationship==='direct_job_record'?'Direct job record':'Review connection before using';
      row.append(element('p',relation+' · '+record.assessment+' · '+record.date));
     }
     list.append(row);
    }
    details.append(list);
   }
   target.append(details);
  }
 }
 function combineBlock(group,result,editable){
  const {priority,jobs}=group;
  const title=priority.field?.name||priority.field?.task||words(priority.domain);
  const tierLabel=['','Main focus','Build','Maintain'];
  const block=element('article','');
  block.append(element('h4',tierLabel[group.tier]+' · '+title));
  for(const detail of [priority.finding,priority.field?.setup,priority.field?.emphasis,priority.field?.nextAction,
    priority.field?.taskOptions?.join(' · '),priority.gym?.blocks.map(item=>item.exercise.displayName).join(' · '),
    priority.field?.score?.length?'Watch for · '+priority.field.score.join(' · '):null,
    priority.retest?'Retest · '+priority.retest:null].filter(Boolean)) block.append(element('p',detail));
  const details=element('details','');
  details.append(element('summary','Jobs covered and supporting evidence'));
  for(const job of jobs){
   details.append(element('h5',job.phase+' · '+job.job),element('p',tierLabel[job.tier]+' · '+job.scope),
    element('p',job.assessment+' · '+job.date+' · '+words(job.state)),
    element('p','Registered procedure · '+job.method),element('p',job.rubric));
   for(const source of job.sources.filter(source=>/^https:\/\//i.test(source.url))){
    const link=element('a',source.use);link.href=source.url;
    const row=element('p','Published reference · ');row.append(link);details.append(row);
   }
  }
  block.append(details);
  if(editable&&result.domains.some(domain=>domain.domain===priority.domain)){
   const input={
    domain:priority.domain,priorityType:'technical_execution',evidenceIds:[...new Set(jobs.map(job=>job.evidenceId))].slice(0,10),exerciseIds:[],
    finding:'Work on '+title+'.',
    rationale:([priority.finding,'Current coach observations support work for '+[...new Set(jobs.map(job=>job.job))].join(', ')+'.'].filter(Boolean).join(' ')).slice(0,2000),
    alternative:'Review the recorded setup and repeat the job at comparable practice pressure.',
    retestPlan:(priority.retest||'Observe the same job under the same registered procedure.').slice(0,1000)
   };
   const actions=element('div','');
   addSuggestionActions(actions,input,result,'Use block and save priority','Adjust priority');
   block.append(actions);
  }
  return block;
 }
 async function rerankCombine(result,focus){
  const seq=revision,id=result.athlete.athleteId,previous=matchFocus;
  matchFocus=focus;
  $('post-combine-preview').replaceChildren(element('p','Updating the workout draft…'));
  try{
   const refreshed=await request(reviewEndpoint(id));
   if(seq!==revision||data!==result)return;
   result.postCombinePreview=refreshed.postCombinePreview;
   renderCombinePreview(result.postCombinePreview,result);
  }catch(error){
   if(seq!==revision||data!==result)return;
   matchFocus=previous;
   renderCombinePreview(result.postCombinePreview,result);
   $('status').textContent=error.message;
  }
 }
 function renderCombinePreview(previews,result){
  const target=$('post-combine-preview');
  target.replaceChildren();
  if(!previews?.length){
   target.append(element('p','Choose a position in Assessments and combines to see a draft.'));
   return;
  }
  for(const preview of previews){
   const card=element('section','');
   card.append(element('h3',preview.name));
   const jobs=result.jobCoverage?.find(entry=>entry.position===preview.position)?.jobs||[];
   if(jobs.length){
    const label=element('label','Match-critical job for this review');
    const select=element('select','');
    for(const [value,title] of [['','Rank by assessment and job coverage'],...jobs.map(job=>[job.job,job.phase+' · '+job.job])]){
     const option=element('option',title);option.value=value;select.append(option);
    }
    select.value=preview.matchJob||'';
    select.addEventListener('change',()=>{
     if(busy||data!==result){select.value=preview.matchJob||'';return;}
     return rerankCombine(result,select.value?{matchPosition:preview.position,matchJob:select.value}:undefined);
    });
    label.append(select);card.append(label);
    if(preview.matchJob) card.append(element('p','Match emphasis · '+preview.matchJob+'. A supported Main focus for this job takes precedence.'));
   }
   const gaps=preview.followUps.filter(item=>item.mayChangeOrder);
   if(gaps.length){
    card.append(element('p','Open findings could change the order of this draft.'));
    const list=element('ul','');
    for(const gap of gaps){
     const measurement=Number.isFinite(gap.measurement)?' · '+gap.measurement+' '+gap.unit:'';
     list.append(element('li',gap.job+' · '+gap.assessment+measurement+' · '+gap.reason));
    }
    card.append(list);
   }
   if(preview.state==='hold'||preview.state==='refer'){
    card.append(element('p','Review readiness before drafting training.'));
   }else{
    if(!preview.priorities.length)card.append(element('p','No current job observation supports an improvement block yet.'));
    for(const group of preview.priorities)card.append(combineBlock(group,result,true));
    for(const [label,groups] of [['Other eligible blocks',preview.otherOptions],['Optional maintenance',preview.maintenance]]){
     if(!groups.length)continue;
     const options=element('details','');options.append(element('summary',label));
     for(const group of groups)options.append(combineBlock(group,result,group.tier!==3));
     card.append(options);
    }
   }
   const followUps=[...preview.followUps.filter(item=>!item.mayChangeOrder),...preview.unresolved];
   if(followUps.length){
    const details=element('details','');
    details.append(element('summary','Findings to review · '+followUps.length));
    for(const finding of followUps)details.append(element('p',[finding.job,finding.assessment,words(finding.reason)].join(' · ')));
    card.append(details);
   }
   target.append(card);
  }
 }
 function render(result){renderComparison(result);renderJobCoverage(result.jobCoverage);data=result;renderCombinePreview(result.postCombinePreview,result);$('workspace').hidden=false;$('capture').href='/rugby-assessments.html?athleteId='+encodeURIComponent(result.athlete.athleteId);$('gates').replaceChildren(...result.reasons.map(reason=>element('li',reason)));
  $('evidence').replaceChildren(...result.evidence.map(record=>checkbox(record.id,evidenceLabel(record))));
  if(!result.evidence.length)$('evidence').append(element('p','No current captured assessments. Record evidence before saving a priority.'));
  $('domain').replaceChildren(...result.domains.map(link=>{const option=element('option',words(link.domain));option.value=link.domain;return option;}));domain();
  const suggestions=result.suggestions||[];
  $('suggestions').replaceChildren(...(suggestions.length?suggestions.map(suggestion=>suggestionCard(suggestion,result))
   :[element('p','No unsaved suggestion for the current assessment results. You can write a working priority below.')]));
  $('history').replaceChildren(...result.priorities.map(priority=>priorityCard(priority,result.athlete.athleteId)));
  if(!result.priorities.length)$('history').append(element('p','No working priorities saved yet.'));$('save').disabled=!result.evidence.length;
 }
 async function load(){clearComparison();$('sprint-comparison').hidden=true;const id=$('athlete').value,seq=++revision;data=undefined;$('workspace').hidden=true;$('history').replaceChildren();$('suggestions').replaceChildren();$('combine-job-coverage').replaceChildren();$('post-combine-preview').replaceChildren();$('evidence').replaceChildren();const query=id?'?athleteId='+encodeURIComponent(id):'';$('review-link').href='/rugby-athlete-review.html'+query;const url=new URL(location.href);if(id)url.searchParams.set('athleteId',id);else url.searchParams.delete('athleteId');window.history.replaceState(null,'',url);if(!athletes.some(a=>a.athleteId===id)){$('status').textContent='Choose an available athlete. No other account was selected.';return;}$('status').textContent='Loading current evidence…';try{const result=await request(reviewEndpoint(id));if(seq!==revision)return;render(result);$('status').textContent='Working-priority review is active.';}catch(error){if(seq===revision)$('status').textContent=error.message;}}
 window.addEventListener?.('auth:changed',()=>{if(!sessionInitialized)return;identityRevision++;revision++;clearComparison();data=undefined;pending=undefined;matchFocus=undefined;athletes=[];clearForm();$('workspace').hidden=true;$('sprint-comparison').hidden=true;$('history').replaceChildren();$('suggestions').replaceChildren();$('combine-job-coverage').replaceChildren();$('post-combine-preview').replaceChildren();$('evidence').replaceChildren();$('athlete').replaceChildren();$('athlete').disabled=true;$('status').textContent='Account changed. Reload this page to select an authorized athlete.';});
 function clearForm(){for(const id of ['finding','rationale','alternative','retest'])$(id).value='';$('kind').value='needs_more_evidence';}
 $('athlete').addEventListener('change',()=>{pending=undefined;matchFocus=undefined;clearForm();load();});$('domain').addEventListener('change',domain);
 const selected=id=>Array.from($(id).querySelectorAll('input:checked')).map(input=>input.value);
 function suggestionCard(suggestion, result){
  const {input}=suggestion,section=element('article','');
  section.append(element('h3',input.finding),element('p',input.rationale),
   element('p',input.alternative),element('p','Retest · '+input.retestPlan));
  if(suggestion.reason) section.append(element('p',suggestion.reason));
  if(suggestion.context) section.append(element('p','Recorded role · '+suggestion.context));
  if(suggestion.needsSafetyReview) section.append(element('p','Review readiness or reported concerns before considering training.'));
  addSuggestionActions(section,input,result,'Use suggestion and save','Edit suggestion');
  return section;
 }
 function addSuggestionActions(section,input,result,acceptLabel,editLabel){
  const accept=element('button',acceptLabel),edit=element('button',editLabel);
  accept.type=edit.type='button';
  const current=()=>data===result&&$('athlete').value===result.athlete.athleteId;
  accept.addEventListener('click',()=>{if(current())return savePriority(input,accept);});
  edit.addEventListener('click',()=>{
   if(!current()||busy)return;
   $('domain').value=input.domain;domain();$('kind').value=input.priorityType;
   for(const checkbox of $('evidence').querySelectorAll('input[type="checkbox"]')) checkbox.checked=input.evidenceIds.includes(checkbox.value);
   for(const [field,key] of [['finding','finding'],['rationale','rationale'],['alternative','alternative'],['retest','retestPlan']]) $(field).value=input[key];
   $('finding').focus?.();
  });
  section.append(accept,edit);
 }
 async function savePriority(input,button){
  if(busy||!data)return;
  const id=$('athlete').value,seq=revision;
  const current=()=>seq===revision&&id===$('athlete').value;
  const fingerprint=JSON.stringify(input);if(!pending||pending.fingerprint!==fingerprint)pending={fingerprint,requestId:crypto.randomUUID()};
  busy=true;button.disabled=true;$('athlete').disabled=true;$('save').disabled=true;$('status').textContent='Saving working priority…';
  try{
   const saved=await request(endpoint(id),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...input,requestId:pending.requestId})}),readback=await request(reviewEndpoint(id));
   if(!current())return;
   if(!readback.priorities.some(priority=>priority.id===saved.id))throw Error('Save could not be confirmed. Retry without changing the form.');
   render(readback);pending=undefined;clearForm();$('status').textContent='Working priority saved and read back. Training and stage unchanged.';
  }catch(error){if(current())$('status').textContent=error.message;}
  finally{busy=false;if(current()){button.disabled=false;$('athlete').disabled=false;$('save').disabled=!data?.evidence.length;}}
 }
 $('priority').addEventListener('submit',event=>{
  event.preventDefault();
  return savePriority({domain:$('domain').value,priorityType:$('kind').value,evidenceIds:selected('evidence'),exerciseIds:selected('exercises'),finding:$('finding').value,rationale:$('rationale').value,alternative:$('alternative').value,retestPlan:$('retest').value},$('save'));
 });
 request('/api/admin/rugby/athlete-reviews').then(roster=>{athletes=roster;for(const athlete of athletes){const option=element('option',athlete.name);option.value=athlete.athleteId;$('athlete').append(option);}const params=new URLSearchParams(location.search),wanted=params.get('athleteId');$('athlete').disabled=!athletes.length;
  if(params.has('athleteId')){if((params.getAll('athleteId').length!==1||!athletes.some(a=>a.athleteId===wanted))){$('athlete').value='';$('status').textContent='Requested athlete is unavailable or not authorized. Choose an available athlete. No other account was selected.';return;}$('athlete').value=wanted;load();}
  else $('status').textContent=athletes.length?'Choose an athlete to review working priorities.':'No saved athletes yet.';
 }).catch(error=>{$('status').textContent=error.message;});
})();
