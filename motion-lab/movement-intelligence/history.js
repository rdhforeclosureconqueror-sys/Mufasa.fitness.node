(function(window,document){
  "use strict";
  const api="/api/dev/movement-intelligence/sessions";
  const byId=id=>document.getElementById(id);
  const sessions=byId("miSessions"), feedback=byId("miFeedback"), status=byId("miHistoryStatus");
  const actions=[byId("miSaveFeedback"),byId("miExportDiagnostic"),byId("miDeleteDiagnostic")];
  let entries=[], refreshVersion=0;
  async function request(path="",method="GET",body){
    const response=await window.fetch(api+path,{
      method,cache:"no-store",credentials:"same-origin",
      headers:{"X-MI-Request":"1",...(body?{"Content-Type":"application/json"}:{})},
      body:body?JSON.stringify(body):undefined
    });
    if(response.status===409)throw Error("History is full. Delete a session to make room.");
    if(response.status===404)throw Error("Open a fresh owner Motion Lab session and try again.");
    if(!response.ok)throw Error("Diagnostic history request failed.");
    return response.status===204?null:response.json();
  }
  function select(){
    const entry=entries.find(item=>item.id===sessions.value);
    actions.forEach(button=>{button.disabled=!entry;});
    feedback.value=entry?.feedback?.value || "agrees_with_take";
  }
  async function refresh(preferredId=sessions.value){
    const version=++refreshVersion;
    const items=await request();
    if(version!==refreshVersion)return;
    entries=items;
    sessions.replaceChildren(new Option("Choose a session",""));
    for(const {id,createdAtMs,status} of entries){
      sessions.add(new Option(new Date(createdAtMs).toLocaleString()+" · "+status+" · "+id.slice(0,8),id));
    }
    sessions.value=entries.some(item=>item.id===preferredId)?preferredId:"";
    select();
  }
  async function act(callback){
    try{await callback();}catch(error){status.textContent=error.message;}
  }
  function pathFor(id){return "/"+encodeURIComponent(id);}
  sessions.addEventListener("change",select);
  byId("miRefreshHistory").addEventListener("click",()=>act(async()=>{
    await refresh();status.textContent="Diagnostic history refreshed.";
  }));
  actions[0].addEventListener("click",()=>act(async()=>{
    const id=sessions.value;
    if(!id)return;
    await request(pathFor(id)+"/feedback","PUT",{value:feedback.value});
    await refresh(id);
    status.textContent="Feedback saved for "+id+".";
  }));
  actions[1].addEventListener("click",()=>act(async()=>{
    const id=sessions.value;
    if(!id)return;
    const entry=await request(pathFor(id));
    const url=window.URL.createObjectURL(new Blob([JSON.stringify(entry,null,2)],{type:"application/json"}));
    const anchor=document.createElement("a");
    anchor.href=url;
    anchor.download="movement-diagnostic-"+id+".json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(()=>window.URL.revokeObjectURL(url),1000);
    status.textContent="Sanitized diagnostic exported.";
  }));
  actions[2].addEventListener("click",()=>act(async()=>{
    const id=sessions.value;
    if(!id||!window.confirm("Delete this diagnostic report and its feedback?"))return;
    await request(pathFor(id),"DELETE");
    await refresh("");
    status.textContent="Diagnostic deleted.";
  }));
  window.PocketPTMovementDiagnostics={record(report,processingMs){
    act(async()=>{
      // Submit analysis results only. The server projects a fixed diagnostic schema.
      const {recordingId,...summary}=report;
      const entry=await request("","POST",{report:summary,processingMs});
      await refresh(entry.id);
      status.textContent="Saved diagnostic "+entry.id+".";
    });
  }};
  select();
  act(()=>refresh());
})(window,document);
