"use strict";
// Owner controls consume authoritative readback; no client-side grant creation.
(function(global){
 const ROOT="/api/admin/business-os/command",SCOUT=ROOT+"/scout",MODE="INTERNAL_EVIDENCE_GAP_ONLY";
 function create({request,document:doc=global.document,auth=()=>global.AuthStateRuntime?.getCanonicalAuthState?.(),storage, onWrite=null,uuid=()=>global.crypto.randomUUID(),clock=()=>Date.now()}={}){
  if(storage===undefined){try{storage=global.sessionStorage}catch{storage=null}}
  const $=id=>doc.getElementById(id),panel=$("scoutOwnerPanel"),intakePanel=$("marketingAssignmentPanel");
  let scope=null,summary=null,scout=null,selected="",busy=false,refreshing=false,epoch=0,loadEpoch=0,scopeKey=null,pending=null,storageOK=true;
  const status=(id,value)=>{$(id).textContent=value};
  const researchPanel=$("marketingResearchPanel");let researchKey=null,researchBusy=false;
  const google=global.CommandCenterGoogle?.create({request,document:doc,auth});
  const tiktok=global.CommandCenterTikTok?.create({request,document:doc,auth,onCallback:()=>doc.querySelector?.('[data-view="missions"]')?.click()});
  const savedPanel=$("savedFindingsPanel");let savedKey=null,savedBusy=false,savedGeneration=0;
  function syncSaved(){
   if(!savedPanel)return;
   const item=currentItem(),available=ownerMatches()&&summary?.tiktokScoutAvailable===true&&summary?.scoutPreparationAvailable===true&&item?.state==="ASSIGNED";
   const key=available?JSON.stringify([scope.organizationId,scope.ownerRef,item.workId,item.approvalRef]):null;
   if(key!==savedKey){savedKey=key;savedGeneration++;$("savedFindingsConsent").checked=false;$("savedFindingsResults").replaceChildren();status("savedFindingsStatus","");}
   savedPanel.hidden=!available;
   const ready=available&&fresh()&&!savedBusy,active=ready&&item.authorityState==="AUTHORIZED"&&Date.parse(item.expiresAt)>clock();
   $("savedFindingsConsent").disabled=!active;
   if(!active&&!savedBusy)$("savedFindingsConsent").checked=false;
   $("savedFindingsEvaluate").disabled=!active||!$("savedFindingsConsent").checked;
   $("savedFindingsRefresh").disabled=!ready;
  }
  async function savedFindings(evaluate){
   syncSaved();
   if(!savedPanel||!savedKey||savedBusy||!fresh()||(evaluate&&$("savedFindingsEvaluate").disabled))return;
   const expected=scope,at=epoch,key=savedKey,generation=savedGeneration,workId=selected,approvalRef=currentItem().approvalRef;
   const valid=()=>stillCurrent(expected,at)&&savedKey===key&&savedGeneration===generation&&selected===workId&&summary?.tiktokScoutAvailable===true;
   savedBusy=true;syncSaved();status("savedFindingsStatus",evaluate?"Evaluating saved evidence…":"Reading findings history…");
   try{
    if(evaluate){
     const latest=await request(SCOUT);
     if(!valid())return;
     const item=latest.work?.find(x=>x.workId===workId);
     if(latest.ownerRef!==expected.ownerRef||latest.organizationId!==expected.organizationId||item?.approvalRef!==approvalRef||item?.authorityState!=="AUTHORIZED"||item?.state!=="ASSIGNED"||!(Date.parse(item.expiresAt)>clock()))throw Error("Authority changed; refresh and approve again.");
     await request(SCOUT+"/saved-findings",{method:"POST",body:JSON.stringify({workId,approvalRef,approval:"EVALUATE_SAVED_TIKTOK_EVIDENCE_ONLY"})});
    }
    if(!valid())return;
    const data=await request(SCOUT+"/saved-findings/"+encodeURIComponent(workId));
    if(!valid())return;
    if(data.workId!==workId||data.executionAuthorized!==false||data.analystAdvanceAuthorized!==false||!Array.isArray(data.records)||data.records.some(r=>r.projection?.workId!==workId||r.projection.executionAuthorized!==false||r.projection.analystAdvanceAuthorized!==false||!Array.isArray(r.projection.observations)||!Array.isArray(r.projection.receiptRefs)||!Array.isArray(r.projection.unknowns)))throw Error("Findings readback mismatch");
    const results=$("savedFindingsResults");results.replaceChildren();
    for(const r of [...data.records].reverse()){
     const p=r.projection;line(results,"Version "+r.version+" · "+r.createdAt,"h4");
     line(results,"Cumulative hashtag attention only · "+p.receiptRefs.length+" saved receipts");
     for(const o of p.observations)line(results,o.name+" · Posts: "+(o.postCount??"UNKNOWN")+" · Views: "+(o.viewCount??"UNKNOWN")+" · "+o.collectedAt+" · "+o.receiptRef);
     line(results,"Unknowns: "+p.unknowns.join("; "));
     line(results,"Evidence: "+p.receiptRefs.join(", "));
    }
    status("savedFindingsStatus",data.records.length?"Saved findings verified · "+data.records.length+" version(s).":"No evaluated findings yet.");
   }catch(error){if(valid()){ $("savedFindingsResults").replaceChildren();status("savedFindingsStatus","Findings unconfirmed. Read history before retrying. "+error.message)}}
   finally{savedBusy=false;if(valid())$("savedFindingsConsent").checked=false;syncSaved()}
  }
  function syncResearch(){
   if(!researchPanel)return;
   const item=currentItem(),available=ownerMatches()&&summary?.marketingResearchAvailable===true&&summary?.scoutPreparationAvailable===true&&Boolean(item);
   const key=available?JSON.stringify([scope.organizationId,scope.ownerRef,item.workId]):null;
   if(key!==researchKey){researchKey=key;$("marketingResearchInput").value="";$("marketingResearchConsent").checked=false;$("marketingResearchResults").replaceChildren();status("marketingResearchStatus","");}
   researchPanel.hidden=!available;
   const ready=available&&fresh()&&!researchBusy;
   $("marketingResearchInput").disabled=!ready;$("marketingResearchConsent").disabled=!ready;
   $("marketingResearchImport").disabled=!ready||!$("marketingResearchConsent").checked;
   $("marketingResearchRefresh").disabled=!ready;
  }
  function renderResearch(data){
   const results=$("marketingResearchResults");results.replaceChildren();
   for(const record of data.records){
    const {receipt,intent,result}=record;
    line(results,intent.startDate+" – "+intent.endDate+" · "+intent.sourceRef,"strong");
    line(results,Object.entries(intent.metrics).map(([k,v])=>k+": "+(v===null?"UNKNOWN":v)).join(" · "));
    line(results,"Follower count observed: "+(intent.followersDate||"UNKNOWN"));
    line(results,"Scout evidence triage: "+result.assessment.disposition.replaceAll("_"," "));
    line(results,"Product readiness: UNKNOWN. This policy result does not verify product availability or demand.");
    for(const limitation of result.observations[0]?.limitations||[])line(results,limitation);
    line(results,"Owner-approved source · No Analyst advancement or external execution.");
    line(results,"Receipt: "+receipt.id);
   }
   if(!data.records.length)line(results,"No saved research for this assignment.");
  }
  async function research(importing){
   if(!researchPanel||researchBusy||!fresh()||!researchKey||!currentItem()||summary?.marketingResearchAvailable!==true)return;
   const expected=scope,at=epoch,key=researchKey,workId=selected;
   let body;
   if(importing){
    if(!$("marketingResearchConsent").checked)return;
    try{const parsed=JSON.parse($("marketingResearchInput").value);if(!parsed||Array.isArray(parsed)||typeof parsed!=="object"||Object.keys(parsed).some(k=>!["sourceRef","startDate","endDate","followersDate","metrics"].includes(k)))throw Error();body={...parsed,workId,approval:"APPROVED_AGGREGATE_RESEARCH_ONLY"}}
    catch{status("marketingResearchStatus","Enter the aggregate export JSON using the displayed format.");return}
   }
   researchBusy=true;syncResearch();status("marketingResearchStatus",importing?"Importing approved observations…":"Reading persisted observations…");
   const valid=()=>stillCurrent(expected,at)&&researchKey===key&&selected===workId&&summary?.marketingResearchAvailable===true;
   try{
    if(importing){const result=await request(ROOT+"/research",{method:"POST",body:JSON.stringify(body)});if(!valid())return;if(result.receipt?.executionAuthorized!==false||result.intent?.workId!==workId)throw Error("Receipt mismatch")}
    const data=await request(ROOT+"/research/"+encodeURIComponent(workId));
    if(!valid())return;
    if(data.workId!==workId||data.executionAuthorized!==false||!Array.isArray(data.records))throw Error("Readback mismatch");
    renderResearch(data);if(importing){$("marketingResearchConsent").checked=false;$("marketingResearchInput").value=""}
    status("marketingResearchStatus","Saved evidence observed · "+data.records.length+" record(s).");
   }catch(error){if(valid()){ $("marketingResearchResults").replaceChildren();status("marketingResearchStatus","Research not confirmed. Read saved evidence or retry the same export. "+error.message)}}
   finally{researchBusy=false;syncResearch()}
  }

  function ownerMatches(s=scope){const a=auth();return Boolean(s&&a?.isAuthenticated===true&&a.user?.id===s.ownerRef&&a.token)}
  function keyFor(s){return "mufasa.marketing.pending.v1:"+encodeURIComponent(s.organizationId)+":"+encodeURIComponent(s.ownerRef)}
  function selectionKey(){return scopeKey?scopeKey+":selected":null}
  function rememberSelection(){try{if(selectionKey()){if(selected)storage?.setItem(selectionKey(),selected);else storage?.removeItem(selectionKey())}}catch{}}
  function restoreSelection(){try{const v=storage?.getItem(selectionKey());return typeof v==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v)?v:""}catch{return ""}}
  function restore(s){
   scopeKey=keyFor(s);pending=null;storageOK=true;
   try{
    if(!storage)throw Error("storage unavailable");
    const raw=storage.getItem(scopeKey);
    if(raw){
     const v=JSON.parse(raw);
     if(!["push_up","nutrition","rugby","fitness"].includes(v.productRef)||typeof v.objective!=="string"||!v.objective.trim()||v.objective.length>300||typeof v.idempotencyKey!=="string"||!(/^[A-Za-z0-9_.:-]{1,128}$/).test(v.idempotencyKey)||Object.keys(v).length!==3)throw Error("invalid retry data");
     pending=v;
    }
   }catch{storageOK=false;status("marketingAssignmentStatus","Retry storage unavailable. Assignment submission is disabled to prevent duplicate work.")}
   $("marketingObjective").value=pending?.objective||"";
   if($("marketingProduct"))$("marketingProduct").value=pending?.productRef||"push_up";
   $("marketingObjective").readOnly=Boolean(pending);
  }
  function clearScope(){scope=null;scopeKey=null;summary=null;scout=null;selected="";pending=null;refreshing=false;epoch++;loadEpoch++;$("marketingObjective").value="";$("scoutApproveConsent").checked=false;status("marketingAssignmentStatus","");status("scoutOwnerStatus","");}
  function currentItem(){return scout?.work.find(x=>x.workId===selected)||null}
  function fresh(){return Boolean(ownerMatches()&&summary?.scoutPreparationAvailable===true&&scout&&clock()-scout.receivedAt<=20000&&!busy&&!refreshing)}
  function sync(){
   const allowed=ownerMatches()&&summary?.preparationIntakeAvailable===true;
   intakePanel.hidden=!allowed;
   $("marketingSubmit").disabled=!allowed||busy||refreshing||!storageOK;
   $("marketingObjective").readOnly=busy||refreshing||Boolean(pending);
   if($("marketingProduct"))$("marketingProduct").disabled=!allowed||busy||refreshing||Boolean(pending);
   panel.hidden=!(allowed&&summary?.scoutPreparationAvailable===true);
   const item=currentItem(),ready=fresh();
   $("scoutWorkSelect").disabled=!ready;
   $("scoutApproveConsent").disabled=!ready||!item?.canAuthorize;
   if(!item?.canAuthorize||!ownerMatches()||!summary?.scoutPreparationAvailable)$("scoutApproveConsent").checked=false;
   $("scoutAuthorize").disabled=!ready||!item?.canAuthorize||!$("scoutApproveConsent").checked;
   $("scoutPrepare").disabled=!ready||!item?.canPrepare;
   $("scoutRevoke").disabled=!ready||!item?.canRevoke;
   $("scoutRefresh").disabled=busy||refreshing||panel.hidden;
   status("scoutReadStatus",refreshing?"Refreshing · displayed findings are last observed; actions disabled.":scout?"Observed "+new Date(scout.observedAt).toLocaleString():"No current authority readback.");
   syncResearch();syncSaved();
   google?.update(scope,currentItem()?.workId||"",allowed&&summary?.googleScoutAvailable===true);
   tiktok?.update(scope,currentItem()?.workId||"",allowed&&summary?.tiktokScoutAvailable===true);
  }
  function line(parent,text,tag="p"){const el=doc.createElement(tag);el.textContent=text;parent.append(el);return el}
  function show(){
   const select=$("scoutWorkSelect"),details=$("scoutWorkDetails"),findings=$("scoutFindings");
   const old=selected;select.replaceChildren();
   const first=doc.createElement("option");first.value="";first.textContent="Choose an assignment";select.append(first);
   for(const item of scout?.work||[]){const opt=doc.createElement("option");opt.value=item.workId;opt.textContent=item.objective+" · "+item.authorityState;select.append(opt)}
   if(scout&&!currentItem()){selected=restoreSelection();if(!currentItem())selected="";}
   if(old!==selected)$("scoutApproveConsent").checked=false;
   select.value=selected;details.replaceChildren();findings.replaceChildren();
   const item=currentItem();
   if(item){
    line(details,"Authority: "+item.authorityState+" · Work: "+item.state,"strong");
    line(details,"Product: "+({push_up:"60-Second Push-Up Challenge",nutrition:"Nutrition Lab",rugby:"Rugby HQ",fitness:"Milele Fit Fitness"}[item.productRef]||"UNKNOWN"));
    if(item.expiresAt)line(details,"Expires: "+new Date(item.expiresAt).toLocaleString());
    if(item.revokedAt)line(details,"Revoked: "+new Date(item.revokedAt).toLocaleString());
    if(item.findings){
     line(findings,"Recorded findings","h3");
     line(findings,item.findings.disposition.replaceAll("_"," "),"strong");
     line(findings,"Internal evidence gaps only. No external execution or Analyst advancement.");
     for(const [title,values] of [["Unknowns",item.findings.unknowns],["Limitations",item.findings.limitations],["Evidence references",item.findings.evidenceRefs]]){
      line(findings,title,"h4");const list=doc.createElement("ul");
      for(const value of values||[])line(list,value,"li");findings.append(list);
     }
     line(findings,"Artifact: "+item.findings.artifactRef);
    }
   }else line(details,scout?.work.length?"Select your assignment to see its authority.":"No owner assignments observed.");
   sync();
  }
  async function refreshScout(){
   const seq=++loadEpoch,at=epoch,expected=scope;
   if(!ownerMatches()||summary?.scoutPreparationAvailable!==true){scout=null;refreshing=false;show();return false}
   // Preserve labelled last-observed findings during a refresh, never actionable authority.
   refreshing=true;sync();
   try{
    const result=await request(SCOUT);
    if(seq!==loadEpoch||at!==epoch)return false;
    if(!ownerMatches(expected)||summary?.scoutPreparationAvailable!==true){scout=null;refreshing=false;show();return false}
    if(result.ownerRef!==expected.ownerRef||result.organizationId!==expected.organizationId||!Array.isArray(result.work))throw Error("Owner readback mismatch");
    scout={...result,receivedAt:clock()};refreshing=false;show();return true;
   }catch(error){
    if(seq===loadEpoch&&at===epoch){scout=null;refreshing=false;show();status("scoutOwnerStatus","Authority readback unavailable. Actions disabled. "+error.message)}
    return false;
   }
  }
  function invalidate(){
   loadEpoch++;epoch++;summary=null;scout=null;refreshing=false;selected="";$("scoutApproveConsent").checked=false;show();sync();
  }
  async function update(s){
   const next=s?.marketingOwnerScope;
   if(!ownerMatches(next)||s.preparationIntakeAvailable!==true){clearScope();show();sync();return}
   const same=scope&&next.ownerRef===scope.ownerRef&&next.organizationId===scope.organizationId;
   if(!same){clearScope();scope=next;restore(next)}
   summary=s;
   if(s.scoutPreparationAvailable!==true){loadEpoch++;scout=null;refreshing=false;show();return}
   sync();
   if(!busy)await refreshScout();
  }
  function stillCurrent(expected,at){return at===epoch&&ownerMatches(expected)&&scope?.ownerRef===expected.ownerRef&&scope?.organizationId===expected.organizationId}
  async function reconcile(expected,at){
   if(!stillCurrent(expected,at))return false;
   // One post-write canonical refresh; do not clear and immediately refetch twice.
   refreshing=true;sync();
   if(onWrite)await onWrite();else await refreshScout();
   return stillCurrent(expected,at)&&fresh();
  }
  async function submit(event){
   event.preventDefault();
   if(busy||refreshing||!storageOK||!ownerMatches()||summary?.preparationIntakeAvailable!==true)return;
   const field=$("marketingObjective"),objective=field.value.trim(),expected=scope,at=epoch;
   if(!objective||objective.length>300)return;
   if(pending&&pending.objective!==objective){status("marketingAssignmentStatus","Retry the original objective first.");return}
   try{
    if(!pending){pending={productRef:$("marketingProduct")?.value||"push_up",objective,idempotencyKey:uuid()};storage.setItem(scopeKey,JSON.stringify(pending))}
   }catch{storageOK=false;sync();status("marketingAssignmentStatus","Retry storage unavailable; no request sent.");return}
   busy=true;loadEpoch++;sync();status("marketingAssignmentStatus","Submitting preparation assignment…");
   try{
    const result=await request(ROOT+"/assignments",{method:"POST",body:JSON.stringify(pending)});
    if(!stillCurrent(expected,at))return;
    if(!result.receipt?.id||result.receipt.executionAuthorized!==false||!result.work?.id)throw Error("Assignment receipt unavailable");
    storage.removeItem(scopeKey);pending=null;field.value="";selected=result.work.id;rememberSelection();
    status("marketingAssignmentStatus","Assignment saved · "+result.work.id+" · Preparation only");
   }catch(error){if(stillCurrent(expected,at))status("marketingAssignmentStatus","Assignment not confirmed. Retry the same objective and key after reload. "+error.message)}
   finally{busy=false;if(stillCurrent(expected,at))await reconcile(expected,at);sync()}
  }
  async function act(op){
   const item=currentItem(),expected=scope,at=epoch,workId=selected;
   if(!fresh()||!item||!(op==="authorize"?item.canAuthorize&&$("scoutApproveConsent").checked:op==="prepare"?item.canPrepare:item.canRevoke))return;
   busy=true;loadEpoch++;sync();status("scoutOwnerStatus","Checking latest authority…");
   try{
    const result=await request(SCOUT);
    if(!stillCurrent(expected,at)||summary?.scoutPreparationAvailable!==true||result.ownerRef!==expected.ownerRef||result.organizationId!==expected.organizationId)throw Error("Owner scope changed");
    const latest=result.work?.find(x=>x.workId===workId);
    if(!(op==="authorize"?latest?.canAuthorize:op==="prepare"?latest?.canPrepare:latest?.canRevoke))throw Error("Authority changed; review refreshed status before retrying");
    if(op==="authorize"&&latest.approvalRef!==item.approvalRef)throw Error("Authority generation changed; approve refreshed status");
    // Work-specific stable keys survive reload without storing authority in the browser.
    const body=op==="authorize"?{workId,idempotencyKey:latest.approvalRef?"scout-renewal:"+latest.approvalRef:"scout-approval:"+workId,approval:MODE}:op==="prepare"?{workId,idempotencyKey:"scout-prepare:"+workId}:{workId};
    await request(SCOUT+"/"+op,{method:"POST",body:JSON.stringify(body)});
    if(stillCurrent(expected,at))status("scoutOwnerStatus","Request returned. Confirming persisted status…");
   }catch(error){if(stillCurrent(expected,at))status("scoutOwnerStatus","Request not confirmed. Review persisted status before retrying. "+error.message)}
   finally{
    busy=false;$("scoutApproveConsent").checked=false;
    if(stillCurrent(expected,at)){const ok=await reconcile(expected,at);if(ok&&currentItem())status("scoutOwnerStatus","Observed authority: "+currentItem().authorityState+" · Work: "+currentItem().state)}
    sync();
   }
  }
  if(savedPanel){$("savedFindingsConsent").onchange=syncSaved;$("savedFindingsEvaluate").onclick=()=>savedFindings(true);$("savedFindingsRefresh").onclick=()=>savedFindings(false)}
  if(researchPanel){$("marketingResearchConsent").onchange=syncResearch;$("marketingResearchImport").onclick=()=>research(true);$("marketingResearchRefresh").onclick=()=>research(false)}
  $("marketingAssignmentForm").onsubmit=submit;
  $("scoutWorkSelect").onchange=()=>{selected=$("scoutWorkSelect").value;rememberSelection();$("scoutApproveConsent").checked=false;show()};
  $("scoutApproveConsent").onchange=sync;
  $("scoutAuthorize").onclick=()=>act("authorize");$("scoutPrepare").onclick=()=>act("prepare");$("scoutRevoke").onclick=()=>act("revoke");
  $("scoutRefresh").onclick=()=>refreshScout();
  function selectWork(id){if(scout?.work.some(x=>x.workId===id)){selected=id;rememberSelection();$("scoutApproveConsent").checked=false;show()}}
  return {update,invalidate,selectWork,sync};
 }
 global.CommandCenterMarketing=Object.freeze({create});
 if(typeof module!=="undefined")module.exports={create};
})(typeof window!=="undefined"?window:globalThis);
