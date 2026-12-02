'use strict';
(()=>{
 const $=id=>document.getElementById(id);let revision=0,spoken='';
 let athletes=[];
 function rememberAthlete(){const url=new URL(location.href);if($('athlete').value)url.searchParams.set('athleteId',$('athlete').value);else url.searchParams.delete('athleteId');window.history.replaceState(null,'',url);}
 const nav=document.createElement('p'),priorityLink=document.createElement('a'),checklistLink=document.createElement('a');
 priorityLink.href='/rugby-development-review.html';priorityLink.textContent='Review development priorities';checklistLink.href='/rugby-acceptance-checklist.html';checklistLink.textContent='Your testing checklist';nav.append(priorityLink,document.createTextNode(' · '),checklistLink);document.querySelector('main').prepend(nav);
 async function request(path){
  await window.RugbyWorkspaceSession.require();
  const response=await window.MaatApiClient.request(path);
  const status=response.response?.status??response.status;
  if(!response.ok||response.payload?.ok!==true)throw Error(status===403?'Verified admin access is required.':status===401?'Please sign in to review athletes.':'Could not load saved athlete records. Please retry.');
  return response.payload.data;
 }
 const words=value=>String(value||'unknown').replaceAll('_',' ');
 function list(id,items){$(id).replaceChildren(...items.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));}
 function clear(){revision++;$('result').hidden=true;spoken='';priorityLink.href='/rugby-development-review.html'+($('athlete').value?'?athleteId='+encodeURIComponent($('athlete').value):'');window.speechSynthesis?.cancel();}
 $('selection').addEventListener('change',()=>{clear();rememberAthlete();});
 $('selection').addEventListener('submit',async event=>{
  event.preventDefault();clear();if(!athletes.some(a=>a.athleteId===$('athlete').value)){$('status').textContent='Choose an available athlete to review. No other account was selected.';return;}rememberAthlete();const selected=revision;$('review').disabled=true;$('status').textContent='Loading saved evidence…';
  try{
   const data=await request('/api/admin/rugby/athlete-reviews/'+encodeURIComponent($('athlete').value)+'?stageId='+encodeURIComponent($('stage').value));
   if(selected!==revision)return;
   const positionLine=data.positions?.primary?'Assessment menu positions: primary '+data.positions.primary+(data.positions.secondary?', secondary '+data.positions.secondary:'')+'.':'';
   $('athlete-name').textContent=data.athlete.name;$('summary').textContent=data.summary+(positionLine?' '+positionLine:'');
   const readiness='Readiness: '+words(data.readiness.status)+'. '+words(data.readiness.reason)+'.';$('readiness').textContent=readiness;
   const assessments=data.assessments.map(item=>item.measurement?words(item.measurement.type)+': '+item.measurement.value+' '+item.measurement.unit+', '+item.measurement.date+'. Coach review: '+words(item.review)+'.':'A linked measurement is unavailable and cannot be used.');
   for(const item of data.developmentAssessments||[]){
    const result=item.protocol.category==='physical'?item.value+' '+item.unit:Object.entries(item.observations).map(([key,value])=>words(key)+': '+words(value)).join('; ');
    const context=Object.entries(item.context||{}).map(([key,value])=>words(key)+': '+words(value)).join('; ');
    assessments.push(item.date+' · '+item.protocol.name+' · '+result+' · '+words(item.source)+' · pain: '+(item.pain===null?'unknown':item.pain?'yes':'no')+'. '+(item.combine?item.combine.name+' / '+item.combine.sessionName+'. ':'')+item.setupNotes+(context?' Context: '+context+'. Review required.':''));
   }
   $('capture-link').href='/rugby-assessments.html?athleteId='+encodeURIComponent(data.athlete.athleteId);
   priorityLink.href='/rugby-development-review.html?athleteId='+encodeURIComponent(data.athlete.athleteId);
   if(!assessments.length)assessments.push('No linked assessment evidence recorded yet.');list('assessments',assessments);
   $('legacy').textContent=data.legacyAssessmentCount?data.legacyAssessmentCount+' older or unlinked assessment records remain outside this review.':'';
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
   spoken=[data.athlete.name,data.summary,positionLine,readiness,...assessments,...competencySpeech,criteria,'These are candidate requirements.',...data.gaps].join(' ');
   $('listen').hidden=!window.speechSynthesis;$('result').hidden=false;$('status').textContent='Review loaded from saved records. Athlete stage unchanged.';
  }catch(error){if(selected===revision)$('status').textContent=error.message;}finally{$('review').disabled=false;}
 });
 $('listen').addEventListener('click',()=>{window.speechSynthesis.cancel();window.speechSynthesis.speak(new SpeechSynthesisUtterance(spoken));});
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
