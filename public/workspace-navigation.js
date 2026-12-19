(function(global){
 'use strict';
 const doc=document,home=doc.body?.dataset.workspacePage==='admin',legacy=location.pathname==='/dashboard.html'&&new URLSearchParams(location.search).get('workspace')==='admin';
 let generation=0,controller=null,tools=[],verified=false;
 const $=id=>doc.getElementById(id),state=()=>global.AuthStateRuntime?.getCanonicalAuthState?.();
 const bar=doc.createElement('nav');bar.className='workspace-switch';bar.hidden=true;bar.setAttribute('aria-label','Workspace view');doc.body.prepend(bar);
 function status(text){if($('workspace-status'))$('workspace-status').textContent=text;}
 function clear(){doc.querySelectorAll('[data-rugby-admin-only]').forEach(element=>{element.hidden=true;});verified=false;tools=[];bar.hidden=true;bar.replaceChildren();if($('admin-tools'))$('admin-tools').replaceChildren();if($('admin-directory'))$('admin-directory').hidden=true;doc.body.dataset.workspaceContext=home||legacy?'pending':'customer';}
 function link(label,href,current){const a=doc.createElement('a');a.textContent=label;a.href=href;if(current)a.setAttribute('aria-current','page');return a;}
 function directory(){
  const query=($('admin-search')?.value||'').trim().toLowerCase(),category=$('admin-category')?.value||'';
  const found=tools.filter(t=>(!category||t.category===category)&&(!query||`${t.label} ${t.description} ${t.category}`.toLowerCase().includes(query)));
  $('admin-tools').replaceChildren();$('admin-count').textContent=found.length?`${found.length} tools`:'No matching tools. Try another search or area.';
  for(const area of [...new Set(found.map(t=>t.category))]){const section=doc.createElement('section'),heading=doc.createElement('h2'),grid=doc.createElement('div');heading.textContent=area;grid.className='admin-tool-grid';section.append(heading,grid);for(const tool of found.filter(t=>t.category===area)){const a=link('',tool.href),title=doc.createElement('strong'),description=doc.createElement('p');a.className='admin-tool-card';if(tool.action==='launch-motion-lab'||tool.action==='launch-movement-intelligence')a.dataset.motionLabLaunch='';if(tool.action==='launch-movement-intelligence')a.dataset.movementIntelligence='';title.textContent=tool.label;description.textContent=tool.description;a.append(title,description);grid.append(a);}$('admin-tools').append(section);}
 }
 async function refresh(){
  const run=++generation;controller?.abort();clear();if($('workspace-retry'))$('workspace-retry').hidden=true;
  const auth=state();if(!auth?.isAuthenticated||!auth.token){status('Sign in to access administration.');if(home||legacy){bar.append(link('Sign in','/login.html?returnTo='+encodeURIComponent(location.pathname+(legacy?'?workspace=admin':''))));bar.hidden=false;}return;}
  const club=auth.user?.rugbyClub;
  if(club?.role==='coach' && /^\/(?:rugby(?:-player|-assessments|-athlete-review|-development-review)?|fitness|nutrition)\.html$/.test(location.pathname)){
   bar.append(link('Rugby HQ','/rugby.html',location.pathname==='/rugby.html'),
    link('Coaching Admin','/rugby-club-admin.html?club='+encodeURIComponent(club.slug)),
    link('Fitness Lab','/fitness.html',location.pathname==='/fitness.html'),
    link('Nutrition Lab','/nutrition.html',location.pathname==='/nutrition.html'));
   bar.hidden=false;
   return;
  }
  const roles=[auth.user?.role,...(auth.user?.roles||[])];if(!roles.some(r=>['admin','super_admin'].includes(r))){status('Administrator access is required. Use the customer experience with your current account.');return;}
  const token=auth.token,userId=auth.user?.id||auth.user?.userId;controller=new AbortController();const requestController=controller;const timeout=setTimeout(()=>requestController.abort(),12000);
  try{
   const response=await fetch((global.MaatApiClient?.origin?.()||global.MAAT_BACKEND_ORIGIN||'https://mufasa-fitness-node.onrender.com')+'/api/admin/workspace',{headers:{authorization:'Bearer '+token},cache:'no-store',signal:requestController.signal});
   const result=await response.json();if(run!==generation||state()?.token!==token)return;
   if(!response.ok)throw Error(response.status===403?'Administrator access is required.':response.status===401?'Your session needs to be verified again. Sign in and retry.':'Administration is unavailable. Retry the access check.');
   if(result?.ok!==true||result.data?.userId!==userId||!['admin','super_admin'].includes(result.data.role)||!Array.isArray(result.data.tools))throw Error('Administration verification failed.');
   // Fixed local navigation only, even if a malformed server response is received.
   tools=result.data.tools.filter(t=>typeof t.href==='string'&&/^\/(?!\/)[a-zA-Z0-9/_?=.-]+$/.test(t.href));verified=true;doc.querySelectorAll('[data-rugby-admin-only]').forEach(element=>{element.hidden=false;});
   if(!tools.some(t=>t.href==='/exercise-gif-review.html'))tools.push({label:'GIF Review Lab',href:'/exercise-gif-review.html',category:'Exercise Management',description:'Inspect uploaded exercise animations and verify movement identity before publication.'});
   const admin=home||legacy||doc.body.dataset.workspacePage==='admin-tool'||(location.pathname==='/rugby-assessments.html'&&new URLSearchParams(location.search).has('athleteId'));doc.body.dataset.workspaceContext=admin?'admin':'customer';
   const label=doc.createElement('strong');label.textContent=admin?'Admin view':'Customer view';bar.append(label,link('Admin Home','/admin-home.html',home),link('Customer view','/community-hub.html',!admin));
   if(admin){bar.append(link('My Fitness','/fitness.html'),link('My Rugby HQ','/rugby-player.html'),link('Mindfulness','/mindfulness.html'));}
   const note=doc.createElement('small');note.textContent='Same account. Your existing permissions and membership still apply.';bar.append(note);bar.hidden=false;
   if(home){status('Administrator access verified. Choose a tool below.');const miState=result.data.movementIntelligenceStatus;const messages={disabled:'Movement Intelligence is disabled in server configuration.',owner_not_configured:'Movement Intelligence owner configuration is missing or invalid.',owner_mismatch:'Movement Intelligence owner account does not match this authenticated account.',available:'Movement Intelligence authorization verified.'};if(messages[miState]){const details=doc.createElement('span');details.id='mi-access-status';details.textContent=' '+messages[miState]+' Your authenticated account ID: '+result.data.userId; $('workspace-status').append(details);}else if(!tools.some(t=>t.id==='movement-intelligence')){const details=doc.createElement('span');details.id='mi-access-status';details.textContent=' Movement Intelligence diagnostic unavailable. Your authenticated account ID: '+result.data.userId; $('workspace-status').append(details);}const categories=$('admin-category');categories.replaceChildren(new Option('All areas',''));for(const area of [...new Set(tools.map(t=>t.category))])categories.add(new Option(area,area));$('admin-directory').hidden=false;directory();}
  }catch(error){if(run!==generation)return;clear();status(error.message||'Access check unavailable.');if($('workspace-retry'))$('workspace-retry').hidden=false;}
  finally{clearTimeout(timeout);}
 }
 $('admin-search')?.addEventListener('input',()=>{if(verified)directory();});$('admin-category')?.addEventListener('change',()=>{if(verified)directory();});$('workspace-retry')?.addEventListener('click',refresh);
 global.addEventListener('auth:changed',()=>{++generation;controller?.abort();clear();refresh();});
 global.addEventListener('pageshow',event=>{if(event.persisted)refresh();});
 clear();Promise.resolve(global.AuthStateRuntime?.whenReady?.()).then(refresh).catch(()=>{clear();status('Session verification unavailable. Reload to retry.');});
})(window);
