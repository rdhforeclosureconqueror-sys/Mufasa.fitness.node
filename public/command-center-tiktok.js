"use strict";
(function(global){
 const ROOT="/api/admin/business-os/command/tiktok";
 // The OAuth return is captured before the other page scripts load. Do not
 // persist the code, include it in API URLs, or send it to other origins.
 let returned=null;
 if(global.location&&global.history){
  const url=new URL(global.location.href);
  if(url.searchParams.has("code")||url.searchParams.has("state")||url.searchParams.has("error")){
   const codes=url.searchParams.getAll("code"),states=url.searchParams.getAll("state");
   if(codes.length===1&&states.length===1&&!url.searchParams.has("error")&&codes[0].length>0&&codes[0].length<=4096&&/^[A-Za-z0-9_-]{43}$/.test(states[0]))
    returned={code:codes[0],state:states[0]};
   for(const k of ["code","state","error","error_description"])url.searchParams.delete(k);
   global.history.replaceState(null,"",url.pathname+url.search+url.hash);
  }
 }
 function create({request,document:doc=global.document,auth=()=>global.AuthStateRuntime?.getCanonicalAuthState?.(),navigate=url=>global.location.assign(url),onCallback=()=>{}}={}){
  const $=id=>doc.getElementById(id),panel=$("tiktokScoutPanel");
  if(!panel)return null;
  let scope=null,workId="",busy=false,generation=0,connection=null,verified=null,available=false,callbackOffered=false,batch=null,workGeneration=0;
  const batchPanel=$("tiktokBatchPanel");
  const batchSay=value=>{const el=$("tiktokBatchStatus");if(el)el.textContent=value};
  let statusTimer=null,statusReading=false,batchState=null;
  function stopStatus(){if(statusTimer!==null){global.clearTimeout(statusTimer);statusTimer=null}}
  function confirmed(data,w,completed){return data?.workId===w&&data.executionAuthorized===false&&Array.isArray(data.records)&&completed.every(x=>data.records.some(e=>e.receipt.id===x.receiptId&&e.receipt.workId===w&&e.receipt.analystAdvanceAuthorized===false&&typeof e.result.keyword==="string"&&typeof x.keyword==="string"&&e.result.keyword.toLowerCase()===x.keyword.toLowerCase()&&e.receipt.executionAuthorized===false&&e.receipt.provider==="TIKTOK_SOCIAL_MCP"))}
  async function readBatchStatus(){
   if(statusReading||!batchPanel||!workId||!available||!ownerMatches())return;
   const s=scope,g=generation,w=workId,wg=workGeneration;statusReading=true;
   try{const r=await request(ROOT+"/batch-status/"+encodeURIComponent(w));
    if(!current(s,g)||w!==workId||wg!==workGeneration)return;
    if(r.workId!==w||r.executionAuthorized!==false||r.analystAdvanceAuthorized!==false||!["NOT_STARTED","RUNNING","PARTIAL","COMPLETE","UNCERTAIN"].includes(r.status)||!Array.isArray(r.completed)||!Array.isArray(r.remaining))return;
    if(r.status==="COMPLETE"){
     const data=await request(ROOT+"/research/"+encodeURIComponent(w));
     if(!current(s,g)||w!==workId||wg!==workGeneration)return;
     if(!r.completed.length||r.remaining.length||!confirmed(data,w,r.completed))throw Error("Batch readback mismatch");
     render(data,w);say("COMPLETE · "+r.completed.length+" of "+r.completed.length+" queries confirmed. Saved evidence verified.");
    }
    batchState=r.status;
    if(r.status!=="NOT_STARTED")batchSay(r.status+" · "+r.completed.length+" of "+(r.completed.length+r.remaining.length)+" queries confirmed. "+(r.status==="RUNNING"?"Scout is working. Do not resubmit.":r.status==="COMPLETE"?"Saved results available.":r.status==="UNCERTAIN"?"Outcome uncertain. Review saved evidence.":"Saved evidence preserved; review before resuming."));
    syncButtons();
   }catch{if(current(s,g)&&w===workId&&wg===workGeneration)batchSay("Status readback unconfirmed · Read saved evidence before retrying.");}finally{statusReading=false;if(available&&workId&&ownerMatches()&&typeof global.setTimeout==="function"){const same=current(s,g)&&w===workId&&wg===workGeneration;if(!same||batchState==="RUNNING"){stopStatus();statusTimer=global.setTimeout(readBatchStatus,same?3000:0)}}}
  }
  function resetBatch(){batchSay("");batch=null;if(batchPanel){$("tiktokBatchPlan").replaceChildren();$("tiktokBatchConsent").checked=false}}
  const say=value=>{$("tiktokScoutStatus").textContent=value};
  const line=(el,value)=>{const p=doc.createElement("p");p.textContent=value;el.append(p)};
  function ownerMatches(s=scope){const a=auth();return Boolean(s&&a?.isAuthenticated===true&&a.user?.id===s.ownerRef&&a.token)}
  function current(s,g){return available&&generation===g&&ownerMatches(s)&&scope?.ownerRef===s.ownerRef&&scope?.organizationId===s.organizationId}
  function syncButtons(){
   const enabled=available&&ownerMatches()&&!busy;
   panel.hidden=!available||!ownerMatches();
   $("tiktokScoutConsent").disabled=!enabled;
   $("tiktokScoutConnect").disabled=!enabled||!$("tiktokScoutConsent").checked;
   $("tiktokScoutVerify").disabled=!enabled||!connection||connection.status==="NOT_CONNECTED"||connection.status==="REAUTH_REQUIRED";
   $("tiktokScoutRefresh").disabled=!enabled;
   $("tiktokScoutDisconnect").disabled=!enabled||!connection||connection.status==="NOT_CONNECTED";
   $("tiktokScoutComplete").hidden=!callbackOffered;
   $("tiktokScoutComplete").disabled=!enabled||!callbackOffered;
   $("tiktokScoutKeyword").disabled=!enabled||!workId;
   $("tiktokScoutResearchConsent").disabled=!enabled||!workId;
   $("tiktokScoutRun").disabled=!enabled||!workId||!verified||!$("tiktokScoutResearchConsent").checked;
   $("tiktokScoutRead").disabled=!enabled||!workId;
   if(batchPanel){const hint=$("tiktokBatchHint");if(hint)hint.textContent=!workId?"Select a marketing assignment above.":busy?"TikTok request in progress.":!enabled?"Owner authorization unavailable.":!batch?"Preview the selected assignment to generate research queries.":!verified?"Verify account live, then preview again.":"Review and approve this exact plan."; $("tiktokBatchPreview").disabled=!enabled||!workId;$("tiktokBatchConsent").disabled=!enabled||!batch;$("tiktokBatchRun").disabled=!enabled||!verified||!batch||!$("tiktokBatchConsent").checked||batchState==="RUNNING";}
  }
  function clear(){stopStatus();batchState=null;generation++;workGeneration++;resetBatch();scope=null;workId="";available=false;connection=null;verified=null;callbackOffered=false;
   $("tiktokScoutResults").replaceChildren();$("tiktokScoutConsent").checked=false;$("tiktokScoutResearchConsent").checked=false;say("");syncButtons()}
  async function operation(fn,batchOperation=false,recoverBatch=false){
   if(busy||!available||!ownerMatches())return;
   const s=scope,g=generation,w=workId,wg=workGeneration;busy=true;syncButtons();
   const valid=()=>current(s,g),validWork=()=>valid()&&w===workId&&wg===workGeneration;
   try{await fn({valid,validWork,workId:w})}
   catch(error){if(valid()){
    const msg=String(error?.message||"");
    const safe=msg.match(/TikTok request rejected or unconfirmed: (tiktok_[a-z0-9_]{1,120}|oauth_[a-z0-9_]{1,120})$/);
    const http=msg.match(/^Command state unavailable \((\d{3}|NETWORK)\):/);
    const detail=safe?safe[1]:msg==="Invalid authorization URL"?"authorization_url_invalid":http?"http_"+http[1]:"request_unconfirmed";
    if(detail==="http_403"){verified=null;resetBatch();}
    if(batchOperation&&validWork())batchSay("Automatic research not confirmed · "+detail);
    say("Request not confirmed · "+detail+(detail.startsWith("tiktok_research_tool_error")?". Research not saved. Verify the account if needed; do not reconnect unless authorization has expired.":". Read saved evidence and verify the owner session before retrying. Reconnect only if authorization has expired."));
    if(recoverBatch&&validWork())await readBatchStatus();
   }}
   finally{busy=false;syncButtons()}
  }
  const post=(route,body={})=>request(ROOT+route,{method:"POST",body:JSON.stringify(body),timeoutMs:65000});
  function showStatus(r){if(r?.executionAuthorized!==false||!["NOT_CONNECTED","AUTHORIZED_UNVERIFIED","REAUTH_REQUIRED"].includes(r.status))throw Error("Invalid status");
   connection=r;if(r.status!=="AUTHORIZED_UNVERIFIED"){verified=null;resetBatch();}if(verified&&r.status==="AUTHORIZED_UNVERIFIED"){say("CONNECTED · @"+verified.account.username+" · Followers: "+(verified.account.followers??"UNKNOWN")+" · Last verified "+new Date(verified.verifiedAt).toLocaleString());}else say(r.status.replaceAll("_"," ")+" · Verify account to confirm live access.")}
  function showVerified(r){if(r?.status!=="CONNECTED_VERIFIED_NOW"||r.executionAuthorized!==false||r.account?.username?.toLowerCase()!=="milelefit"||!Number.isFinite(Date.parse(r.verifiedAt)))throw Error("Unverified account");
   verified=r;connection={status:"AUTHORIZED_UNVERIFIED"};say("CONNECTED · @"+r.account.username+" · Followers: "+(r.account.followers??"UNKNOWN")+" · Verified "+new Date(r.verifiedAt).toLocaleString())}
  function refresh(){return operation(async({valid})=>{const r=await request(ROOT);if(valid())showStatus(r)})}
  function render(data,w){if(data?.executionAuthorized!==false||data.workId!==w||!Array.isArray(data.records))throw Error("Invalid evidence");
   const el=$("tiktokScoutResults");el.replaceChildren();
   if(!data.records.length)line(el,"No saved TikTok research for this assignment.");
   for(const e of data.records){
    if(e.receipt?.workId!==w||e.receipt.provider!=="TIKTOK_SOCIAL_MCP"||e.receipt.executionAuthorized!==false||!Array.isArray(e.result?.suggestions))throw Error("Invalid receipt");
    line(el,e.receipt.collectedAt+" · TikTok Social MCP · "+e.result.keyword);
    line(el,"Followers: "+(e.result.account.followers??"UNKNOWN"));
    for(const s of e.result.suggestions)line(el,"#"+s.name+" · Posts: "+(s.postCount??"UNKNOWN")+" · Views: "+(s.viewCount??"UNKNOWN"));
    for(const l of e.receipt.limitations||[])line(el,l);
    line(el,"Receipt: "+e.receipt.id);
   }
  }
  $("tiktokScoutConsent").onchange=syncButtons;
  $("tiktokScoutResearchConsent").onchange=syncButtons;
  $("tiktokScoutConnect").onclick=()=>operation(async({valid})=>{
   if(!$("tiktokScoutConsent").checked)return;
   const r=await post("/begin",{approval:"CONNECT_TIKTOK_READ_ONLY"});if(!valid())return;
   const u=new URL(r.authorizationUrl);
   if(r.executionAuthorized!==false||u.origin!=="https://business-api.tiktok.com"||!/^\/open_mcp\/tt-ads-mcp-organic-social\/oauth\/tiktok\/authorize\/?$/.test(u.pathname)||u.username||u.password)throw Error("Invalid authorization URL");
   $("tiktokScoutConsent").checked=false;navigate(u.href);
  });
  $("tiktokScoutComplete").onclick=()=>operation(async({valid})=>{
   if(!returned||!callbackOffered)return;
   const payload=returned;returned=null;callbackOffered=false;
   const r=await post("/complete",payload);if(valid())showVerified(r);
  });
  $("tiktokScoutVerify").onclick=()=>operation(async({valid})=>{verified=null;resetBatch();const r=await post("/verify");if(valid())showVerified(r)});
  $("tiktokScoutRefresh").onclick=refresh;
  $("tiktokScoutDisconnect").onclick=()=>operation(async({valid})=>{
   if(!global.confirm("Disconnect Scout and revoke its TikTok authorization?"))return;
   verified=null;resetBatch();const r=await post("/disconnect",{approval:"REVOKE_TIKTOK_ACCESS"});if(valid()&&r.status==="NOT_CONNECTED"){verified=null;connection=r;say(r.providerRevoked?"Disconnected · TikTok authorization revoked.":"No stored authorization to revoke.")}
  });
  $("tiktokScoutRead").onclick=()=>operation(async({validWork,workId:w})=>{if(!w)return;const data=await request(ROOT+"/research/"+encodeURIComponent(w));if(validWork())render(data,w)});
  $("tiktokScoutRun").onclick=()=>operation(async({validWork,workId:w})=>{
   if(!w||!verified||!$("tiktokScoutResearchConsent").checked)return;
   const keyword=$("tiktokScoutKeyword").value.trim();if(!keyword||keyword.length>80)return;
   $("tiktokScoutResearchConsent").checked=false;
   const r=await post("/research",{workId:w,keyword,approval:"APPROVE_TIKTOK_READ_ONLY_RESEARCH"});
   if(!validWork())return;if(r.receipt?.workId!==w||r.receipt.executionAuthorized!==false)throw Error("Invalid receipt");
   const data=await request(ROOT+"/research/"+encodeURIComponent(w));if(validWork())render(data,w);
  });
  if(batchPanel){
   $("tiktokBatchConsent").onchange=syncButtons;
   $("tiktokBatchPreview").onclick=()=>operation(async({validWork,workId:w})=>{
    resetBatch();if(!w)return;batchSay("Generating research plan…");
    const p=await request(ROOT+"/batch/"+encodeURIComponent(w));if(!validWork())return;
    if(p.workId!==w||p.executionAuthorized!==false||!["nutrition","rugby","fitness"].includes(p.product)||!Array.isArray(p.keywords)||!p.keywords.length||p.keywords.length>5||p.keywords.some(k=>typeof k!=="string"||!k.trim()||k.length>80))throw Error("Invalid plan");
    batch=p;line($("tiktokBatchPlan"),"Product: "+p.product);for(const k of p.keywords)line($("tiktokBatchPlan"),k);batchSay("Plan ready · "+p.keywords.length+" queries. Review before approving.");
   },true);
   $("tiktokBatchRun").onclick=()=>operation(async({validWork,workId:w})=>{
    if(!batch||batch.workId!==w||!verified||!$("tiktokBatchConsent").checked)return;
    const keywords=[...batch.keywords];resetBatch();batchState="RUNNING";if(typeof global.setTimeout==="function"){stopStatus();statusTimer=global.setTimeout(readBatchStatus,1000)}say("Running approved research plan…");batchSay("Running approved research plan…");
    const r=await post("/batch",{workId:w,keywords,approval:"APPROVE_TIKTOK_PRODUCT_READ_ONLY_RESEARCH"});
    if(!validWork())return;
    if(!["COMPLETE","PARTIAL","RUNNING","UNCERTAIN"].includes(r.status)||r.executionAuthorized!==false||r.analystAdvanceAuthorized!==false||!Array.isArray(r.completed))throw Error("Invalid batch result");
    batchState=r.status;if(r.status==="RUNNING"){await readBatchStatus();return}stopStatus();
    const data=await request(ROOT+"/research/"+encodeURIComponent(w));if(!validWork())return;
    if(!confirmed(data,w,r.completed)||r.status==="COMPLETE"&&(r.completed.length!==keywords.length||!keywords.every(k=>r.completed.filter(e=>e.keyword===k).length===1)))throw Error("Batch readback mismatch");render(data,w);
    say(r.status+" · "+r.completed.length+" of "+keywords.length+" queries confirmed. "+(r.status==="PARTIAL"?"Read saved evidence before authorizing another plan.":"Saved evidence verified."));
    const reason=r.status==="PARTIAL"&&typeof r.reason==="string"&&["GRANT_UNAVAILABLE","ACQUISITION_UNCONFIRMED","RETRY_BUDGET_EXHAUSTED"].includes(r.reason)?r.reason:"";
    const stage=typeof r.failureStage==="string"&&/^FF0[12345678]_[A-Z]+$/.test(r.failureStage)?r.failureStage:"";
    const code=typeof r.failureCode==="string"&&/^(tiktok_[a-z0-9_]{1,120}|receipt_invalid|acquisition_unknown)$/.test(r.failureCode)?r.failureCode:"";
    batchSay(r.status+" · "+r.completed.length+" of "+keywords.length+" queries confirmed."+(reason?" · "+reason:"")+(reason==="RETRY_BUDGET_EXHAUSTED"&&Number.isFinite(Date.parse(r.retryAfter))?" · Retry after "+new Date(r.retryAfter).toLocaleString():"")+(stage?" · "+stage:"")+(code?" · "+code:"")+(r.status==="PARTIAL"&&keywords.find(k=>!r.completed.some(e=>e.keyword===k))?" · Unconfirmed query: "+keywords.find(k=>!r.completed.some(e=>e.keyword===k)):""));
   },true,true);
  }
  function update(next,w,enabled){
   if(!enabled||!ownerMatches(next)){if(available)clear();return}
   const changed=!scope||scope.ownerRef!==next.ownerRef||scope.organizationId!==next.organizationId;
   if(changed){clear();scope=next;available=true;callbackOffered=Boolean(returned);if(callbackOffered){say("TikTok returned authorization. Confirm with this signed-in owner.");onCallback()}else say("Read connection status before research.")}
   if(workId!==w){stopStatus();batchState=null;workGeneration++;resetBatch();workId=w||"";$("tiktokScoutResults").replaceChildren();$("tiktokScoutResearchConsent").checked=false;if(workId&&typeof global.setTimeout==="function")statusTimer=global.setTimeout(readBatchStatus,0);}
   syncButtons();
  }
  return {update,invalidate:clear};
 }
 global.CommandCenterTikTok=Object.freeze({create});
 if(typeof module!=="undefined")module.exports={create};
})(typeof window!=="undefined"?window:globalThis);
