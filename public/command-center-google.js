"use strict";
(function(global){
 const ROOT="/api/admin/business-os/command/google";
 const LABELS={GA4:"Google Analytics",GOOGLE_SEARCH_CONSOLE:"Website Search Console",GOOGLE_SEARCH_CONSOLE_TIKTOK:"TikTok in Google Search"};
 function create({request,document:doc=global.document,auth=()=>global.AuthStateRuntime?.getCanonicalAuthState?.(),uuid=()=>global.crypto.randomUUID()}={}){
  const $=id=>doc.getElementById(id),panel=$("googleScoutPanel");if(!panel)return null;
  let scope=null,workId="",available=false,busy=false,generation=0,configuration=null,pending=null;
  const say=s=>{$("googleScoutStatus").textContent=s};
  const line=(parent,text)=>{const el=doc.createElement("p");el.textContent=text;parent.append(el)};
  const ownerMatches=(s=scope)=>{const a=auth();return Boolean(s&&a?.isAuthenticated===true&&a.user?.id===s.ownerRef&&a.token)};
  function sync(){const enabled=available&&ownerMatches()&&!busy;panel.hidden=!available||!ownerMatches();
   $("googleScoutRefresh").disabled=!enabled;$("googleScoutRead").disabled=!enabled||!workId;
   $("googleScoutSource").disabled=!enabled||Boolean(pending);$("googleScoutConsent").disabled=!enabled||!workId;
   const configured=configuration?.authentication==="CONFIGURED_UNVERIFIED"&&configuration.sources.some(s=>s.source===$("googleScoutSource").value&&s.status==="CONFIGURED_UNVERIFIED");
   $("googleScoutRun").disabled=!enabled||!workId||!configured||!$("googleScoutConsent").checked;
   $("googleScoutRun").textContent=pending?"Retry same retrieval":"Retrieve Google evidence";
  }
  function clear(){generation++;scope=null;workId="";available=false;configuration=null;pending=null;$("googleScoutConsent").checked=false;$("googleScoutResults").replaceChildren();say("");sync()}
  async function operation(fn){if(busy||!available||!ownerMatches())return;const s=scope,g=generation,w=workId;busy=true;sync();
   const valid=()=>available&&generation===g&&ownerMatches(s)&&scope?.ownerRef===s.ownerRef&&scope?.organizationId===s.organizationId;
   const validWork=()=>valid()&&workId===w;
   try{await fn({valid,validWork,workId:w})}catch(e){if(validWork()){
    const code=String(e?.message||"").match(/Google request rejected or unconfirmed: (google_[a-z0-9_]{1,80})$/)?.[1]||"google_request_unconfirmed";
    say("Retrieval not confirmed · "+code+". Check setup or read saved evidence. Retry uses the same request while this page stays open.");
   }}finally{busy=false;sync()}
  }
  function render(data,w){if(data?.workId!==w||data.executionAuthorized!==false||!Array.isArray(data.records))throw Error();
   const el=$("googleScoutResults");el.replaceChildren();if(!data.records.length)line(el,"No saved Google evidence for this assignment.");
   for(const {receipt:r,result:v} of data.records){if(r?.workId!==w||r.provider!=="GOOGLE"||r.executionAuthorized!==false||!LABELS[v?.source]||!Array.isArray(v.rows))throw Error();
    line(el,LABELS[v.source]+" · "+v.resource+" · "+v.window.startDate+" to "+v.window.endDate);
    line(el,"Retrieved "+r.collectedAt+" · Coverage: "+v.coverage+" · Reporting timezone: "+(v.providerTimeZone||"UNKNOWN"));
    if(!v.rows.length)line(el,"No rows returned. Data may still be processing; activity and tracking are unconfirmed.");
    for(const row of v.rows)line(el,row.dimension+" · "+Object.entries(row.metrics).map(([k,n])=>k+": "+(n??"UNKNOWN")).join(" · "));
    for(const limitation of v.limitations)line(el,limitation);
    line(el,"Receipt: "+r.id);
   }
  }
  $("googleScoutRefresh").onclick=()=>operation(async({valid})=>{const r=await request(ROOT);if(!valid())return;if(r?.executionAuthorized!==false||!Array.isArray(r.sources))throw Error();configuration=r;
   say(r.authentication.replaceAll("_"," ")+" · "+r.sources.map(s=>LABELS[s.source]+": "+s.status.replaceAll("_"," ")).join(" · ")+". A saved retrieval confirms access at that time.");});
  $("googleScoutRead").onclick=()=>operation(async({validWork,workId:w})=>{const r=await request(ROOT+"/research/"+encodeURIComponent(w));if(validWork())render(r,w)});
  $("googleScoutRun").onclick=()=>operation(async({validWork,workId:w})=>{
   if(!w||!$("googleScoutConsent").checked)return;
   const body=pending||{workId:w,source:$("googleScoutSource").value,requestId:uuid(),approval:"APPROVE_GOOGLE_READ_ONLY_RESEARCH"};pending=body;
   const r=await request(ROOT+"/research",{method:"POST",body:JSON.stringify(body),timeoutMs:40000});if(!validWork())return;
   if(r.receipt?.workId!==w||r.receipt.requestId!==body.requestId||r.receipt.executionAuthorized!==false)throw Error();pending=null;$("googleScoutConsent").checked=false;
   say("Google evidence saved. This does not advance Analyst or authorize a campaign.");
   const data=await request(ROOT+"/research/"+encodeURIComponent(w));if(validWork())render(data,w);
  });
  $("googleScoutConsent").onchange=sync;$("googleScoutSource").onchange=sync;
  function update(next,w,enabled){if(!enabled||!ownerMatches(next)){if(available)clear();return}
   if(!scope||scope.ownerRef!==next.ownerRef||scope.organizationId!==next.organizationId){clear();scope=next;available=true;say("Check Google setup before retrieving evidence.")}
   if(workId!==w){generation++;workId=w||"";pending=null;$("googleScoutConsent").checked=false;$("googleScoutResults").replaceChildren()}
   sync();
  }
  return {update,invalidate:clear};
 }
 global.CommandCenterGoogle=Object.freeze({create});if(typeof module!=="undefined")module.exports={create};
})(typeof window!=="undefined"?window:globalThis);
