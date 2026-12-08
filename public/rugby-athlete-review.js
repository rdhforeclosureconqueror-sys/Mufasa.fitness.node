'use strict';
(()=>{
 const $=id=>document.getElementById(id);let revision=0,identityRevision=0,spoken='';
 let athletes=[],activeFeedback,pendingFeedback;
 function rememberAthlete(){const url=new URL(location.href);if($('athlete').value)url.searchParams.set('athleteId',$('athlete').value);else url.searchParams.delete('athleteId');window.history.replaceState(null,'',url);}
 const nav=document.createElement('p'),priorityLink=document.createElement('a'),checklistLink=document.createElement('a');
 priorityLink.href='/rugby-development-review.html';priorityLink.textContent='Review development priorities';checklistLink.href='/rugby-acceptance-checklist.html';checklistLink.textContent='Your testing checklist';nav.append(priorityLink,document.createTextNode(' · '),checklistLink);document.querySelector('main').prepend(nav);
 async function request(path,options){
  const startingIdentity=identityRevision;
  await window.RugbyWorkspaceSession.require();
  if(options&&startingIdentity!==identityRevision)throw Error('Account changed. Reload to verify this review.');
  const token=window.AuthStateRuntime?.getAuthToken?.(),identity=identityRevision;
  const response=await window.MaatApiClient.request(path,options);
  if(identity!==identityRevision||token!==window.AuthStateRuntime?.getAuthToken?.())throw Error('Account changed. Reload to verify this review.');
  const status=response.response?.status??response.status;
  if(!response.ok&&[400,409].includes(status))throw Error(response.payload?.error?.message||'Could not save feedback.');
  if(!response.ok||response.payload?.ok!==true)throw Error(status===403?'Verified coaching access or platform admin access is required.':status===401?'Please sign in to review athletes.':'Could not load saved athlete records. Please retry.');
  return response.payload.data;
 }
 const words=value=>String(value||'unknown').replaceAll('_',' ');
 const readinessReasons={
  missing_history:'No saved check-in is available.',
  missing_checkin:'No saved check-in is available.',
  invalid_history:'The saved check-ins could not be reviewed.',
  stale_checkin:'The saved check-in is from an earlier date.',
  reported_pain_or_injury:'The check-in reports pain or an injury concern.',
  reported_fatigue_or_team_load:'The check-in reports fatigue or high team load.',
  coach_safety_review_required:'The saved check-in needs coach review.',
  detailed_readiness_or_privacy_review_required:'The saved check-in needs more context for review.'
 };
 function readinessSummary(readiness){
  const label=readiness.status==='REVIEW_REQUIRED'?'Coach review needed':words(readiness.status);
  const reason=Object.hasOwn(readinessReasons,readiness.reason)?readinessReasons[readiness.reason]:'Check-in context is unavailable.';
  const date=readiness.date?'Check-in date: '+readiness.date+'.':'';
  return ['Readiness: '+label+'.',reason,date].filter(Boolean).join(' ');
 }
 function list(id,items){$(id).replaceChildren(...items.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));}
 function sourceContext(data){
  const target=$('assessment-source-traces');target.replaceChildren();const spoken=[],bindings=new Map((data.assessmentSourceContext?.records||[]).map(binding=>[binding.evidenceId,binding]));
  for(const record of data.developmentAssessments||[]){
   const binding=bindings.get(record.id);if(!binding)continue;const trace={...data.assessmentSourceContext.context,...binding};
   const details=document.createElement('details'),heading=document.createElement('summary'),description=document.createElement('p');
   details.dataset.evidenceId=record.id;
   heading.textContent=record.date+' · '+record.protocol.name+' · Trial '+record.trial+' — '+words(trace.status);
   if(trace.status==='context_available'){
    description.textContent=(trace.definitionKind==='builtin_capture'?'Local capture definition':'Registered candidate capture')+' revision '+trace.captureDefinitionVersion+'. Candidate '+trace.candidate.id+' v'+trace.candidate.version+' is a local coaching proposal. Proposed registry version: '+(trace.proposedRegistry.protocolVersion===null?'unverified':trace.proposedRegistry.protocolVersion)+'. Scoring approval is not established.';
    const notice=document.createElement('p');notice.textContent=trace.notice;
    const sources=document.createElement('ul');
    for(const source of trace.relatedSources){const li=document.createElement('li'),label=document.createElement('span'),a=document.createElement('a');label.textContent=source.id+' · '+(source.label||words(source.classification))+'. Related context only; not an applied rule. ';a.textContent=source.revisionPinned?'Inspect pinned repository source':'Inspect repository source (revision unavailable)';a.rel='noopener noreferrer';a.target='_blank';li.append(label);if(typeof source.url==='string'&&/^https:\/\/github\.com\/rdhforeclosureconqueror-sys\/Mufasa\.fitness\.node\/blob\/(?:main|[a-f0-9]{40})\/data\/rugby\//.test(source.url)){a.href=source.url;li.append(a);}sources.append(li);}
    const technical=document.createElement('details'),title=document.createElement('summary'),list=document.createElement('ul');title.textContent='Technical source identities';
    for(const source of [trace.candidate,trace.proposedRegistry,...trace.relatedSources]){const li=document.createElement('li');li.textContent=source.path+' · SHA-256 '+source.artifactSha256+(source.recordSha256?' · record SHA-256 '+source.recordSha256:'');list.append(li);}
    technical.append(title,list);details.append(heading,description,notice,sources,technical);
    spoken.push(record.date+' '+record.protocol.name+'. Local definition matched. Source context remains unverified; no scoring or training approval.');
   }else{description.textContent=trace.reason||'This assessment does not yet have a mapped source context. Its saved result remains available above.';details.append(heading,description);spoken.push(description.textContent);}
   target.append(details);
  }
  $('source-trace-section').hidden=!target.children.length;return spoken;
 }
 function renderFeedback(notes){
  list('checkin-feedback-items',notes.map(entry=>entry.note));
 }
 function clearFeedback(){
  activeFeedback=undefined;pendingFeedback=undefined;
  $('checkin-feedback').hidden=true;
  $('checkin-feedback-note').value='';
  $('checkin-feedback-save').disabled=false;
  $('checkin-feedback-status').textContent='';
  renderFeedback([]);
 }
 $('checkin-feedback-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const selected=activeFeedback,button=$('checkin-feedback-save');
  if(!selected||button.disabled)return;
  const note=$('checkin-feedback-note').value.trim();
  if(note.length<5){$('checkin-feedback-status').textContent='Enter at least five characters.';return;}
  if(pendingFeedback?.note!==note)pendingFeedback={note,requestId:crypto.randomUUID()};
  button.disabled=true;
  $('checkin-feedback-status').textContent='Saving feedback…';
  try{
   const saved=await request(selected.path+'/checkin-feedback',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...pendingFeedback,checkinKey:selected.checkinKey})
   });
   if(activeFeedback!==selected)return;
   const current=await request(selected.path+selected.query);
   if(activeFeedback!==selected)return;
   if(!current.checkinFeedback?.notes.some(entry=>entry.id===saved.id))throw Error('Feedback could not be read back. Reload the review before retrying.');
   renderFeedback(current.checkinFeedback.notes);
   pendingFeedback=undefined;
   $('checkin-feedback-note').value='';
   $('checkin-feedback-status').textContent='Feedback saved for the athlete.';
  }catch(error){if(activeFeedback===selected)$('checkin-feedback-status').textContent=error.message;}
  finally{if(activeFeedback===selected)button.disabled=false;}
 });
 function clear(){revision++;clearFeedback();$('result').hidden=true;$('readiness').textContent='';$('assessment-source-traces').replaceChildren();$('source-trace-section').hidden=true;spoken='';priorityLink.href='/rugby-development-review.html'+($('athlete').value?'?athleteId='+encodeURIComponent($('athlete').value):'');window.speechSynthesis?.cancel();}
 $('selection').addEventListener('change',()=>{clear();rememberAthlete();});
 $('selection').addEventListener('submit',async event=>{
  event.preventDefault();clear();if(!athletes.some(a=>a.athleteId===$('athlete').value)){$('status').textContent='Choose an available athlete to review. No other account was selected.';return;}rememberAthlete();const selected=revision;$('review').disabled=true;$('status').textContent='Loading saved evidence…';
  try{
   const path='/api/admin/rugby/athlete-reviews/'+encodeURIComponent($('athlete').value);
   const query='?stageId='+encodeURIComponent($('stage').value);
   const data=await request(path+query);
   if(selected!==revision)return;
   const positionLine=data.positions?.primary?'Assessment menu positions: primary '+data.positions.primary+(data.positions.secondary?', secondary '+data.positions.secondary:'')+'.':'';
   $('athlete-name').textContent=data.athlete.name;$('summary').textContent=data.summary+(positionLine?' '+positionLine:'');
   const readiness=readinessSummary(data.readiness);$('readiness').textContent=readiness;
   if(data.checkinFeedback?.checkinKey){
    activeFeedback={path,query,checkinKey:data.checkinFeedback.checkinKey};
    renderFeedback(data.checkinFeedback.notes);
    $('checkin-feedback').hidden=false;
   }
   const assessments=data.assessments.map(item=>item.measurement?words(item.measurement.type)+': '+item.measurement.value+' '+item.measurement.unit+', '+item.measurement.date+'. Coach review: '+words(item.review)+'.':'A linked measurement is unavailable and cannot be used.');
   for(const item of data.developmentAssessments||[]){
    const result=item.protocol.category==='physical'?item.value+' '+item.unit:Object.entries(item.observations).map(([key,value])=>words(key)+': '+words(value)).join('; ');
    const context=Object.entries(item.context||{}).map(([key,value])=>words(key)+': '+words(value)).join('; ');
    const press=item.pressDetails;
    const pressDetail=press?(press.side?' · '+press.side+' arm':' · '+press.validReps+' valid reps'):'';
    const pullDetail=Object.entries(item.pullDetails||{}).map(([key,value])=>' · '+({side:'tested arm',validReps:'valid repetitions',bodyMassKg:'body mass (kg)',grip:'grip',assistance:'assistance'}[key]||key)+': '+value).join('');
    assessments.push(item.date+' · '+item.protocol.name+' · '+result+pressDetail+pullDetail+' · '+words(item.source)+' · pain: '+(item.pain===null?'unknown':item.pain?'yes':'no')+'. '+(item.combine?item.combine.name+' / '+item.combine.sessionName+'. ':'')+item.setupNotes+(context?' Context: '+context+'. Review required.':''));
   }
   $('capture-link').href='/rugby-assessments.html?athleteId='+encodeURIComponent(data.athlete.athleteId);
   priorityLink.href='/rugby-development-review.html?athleteId='+encodeURIComponent(data.athlete.athleteId);
   if(!assessments.length)assessments.push('No linked assessment evidence recorded yet.');list('assessments',assessments);
   $('legacy').textContent=data.legacyAssessmentCount?data.legacyAssessmentCount+' older or unlinked assessment records remain outside this review.':'';
   const sourceSpeech=sourceContext(data);
   const competency=data.competency, competencySpeech=[];
   $('competency-section').hidden=!competency;
   $('position-reviews').replaceChildren();
   if(competency){
    const status=competency.safetyReviewRequired?'Safety review required before progression.':'Evidence review only; no competency or clearance confirmed.';
    $('competency-status').textContent=status;
    const lines=competency.priorities.map(p=>[words(p.kind),p.category?words(p.category):'',p.reason||'',(p.observed||[]).map(words).join(', '),p.evidenceIds.length?'Evidence: '+p.evidenceIds.join(', '):''].filter(Boolean).join(' · '));
    list('competency-priorities',lines);
    competencySpeech.push(status,...lines);
    for(const position of competency.positionReviews){
     const details=document.createElement('details'),heading=document.createElement('summary'),demands=document.createElement('p'),items=document.createElement('ul');
     const captured=position.requirements.filter(r=>r.status==='captured_review_required').length;
     heading.textContent=position.name+' — '+captured+'/'+position.requirements.length+' requirements with position-linked evidence';
     demands.textContent=position.demands.join('; ')+'. '+position.roleAssignmentNote;
     for(const requirement of position.requirements){const li=document.createElement('li');li.textContent=words(requirement.candidateId)+': '+words(requirement.status)+(requirement.evidenceIds.length?' · Evidence: '+requirement.evidenceIds.join(', '):'');items.append(li);}
     details.append(heading,demands,items);$('position-reviews').append(details);competencySpeech.push(heading.textContent,demands.textContent);
    }
    $('competency-next').href=priorityLink.href;
   }
   const c=data.criteria;const criteria='Inspecting '+data.reviewTargetStage+'. Minimum score '+c.minimumScore+'. Observe on '+c.candidateMinimumDistinctDays+' different days across at least '+c.candidateMinimumSpanDays+' days. Dimensions: '+c.proposedDimensions.map(words).join(', ')+'. Contexts: '+c.candidateContexts.map(words).join(', ')+'.';
   $('criteria').textContent=criteria;list('gaps',data.gaps);
   spoken=[data.athlete.name,data.summary,positionLine,readiness,...assessments,...sourceSpeech,...competencySpeech,criteria,'These are candidate requirements.',...data.gaps].join(' ');
   $('listen').hidden=!window.speechSynthesis;$('result').hidden=false;$('status').textContent='Review loaded from saved records. Athlete stage unchanged.';
  }catch(error){if(selected===revision)$('status').textContent=error.message;}finally{$('review').disabled=false;}
 });
 $('listen').addEventListener('click',()=>{window.speechSynthesis.cancel();window.speechSynthesis.speak(new SpeechSynthesisUtterance(spoken));});
 window.addEventListener?.('auth:changed',()=>{identityRevision++;clear();athletes=[];$('selection').hidden=true;$('athlete').replaceChildren();const blank=document.createElement('option');blank.value='';blank.textContent='Choose an athlete';$('athlete').append(blank);$('assessments').replaceChildren();$('status').textContent='Account changed. Reload to verify this review.';});
 request('/api/admin/rugby/athlete-reviews').then(roster=>{
  athletes=roster;
  for(const athlete of athletes){const option=document.createElement('option');option.value=athlete.athleteId;option.textContent=athlete.name;$('athlete').append(option);}
  $('selection').hidden=!athletes.length;const params=new URLSearchParams(location.search),target=params.get('athleteId');
  if(params.has('athleteId')){
   if((params.getAll('athleteId').length!==1||!athletes.some(athlete=>athlete.athleteId===target))){$('athlete').value='';$('status').textContent='Requested athlete is unavailable or not authorized. Choose an available athlete. No other account was selected.';return;}
   $('athlete').value=target;clear();$('selection').requestSubmit();
  }else $('status').textContent=athletes.length?'Choose an athlete and a stage to inspect.':'No saved Rugby athlete records yet. Save a profile or assessment in Rugby HQ first.';
 }).catch(error=>{$('status').textContent=error.message;});
})();
