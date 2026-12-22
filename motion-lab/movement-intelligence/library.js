(function(window,document){
  "use strict";
  const $=id=>document.getElementById(id);
  const select=$("miLibrarySelect"), name=$("miLibraryName"), category=$("miLibraryCategory"), info=$("miLibraryInfo"), status=$("miLibraryStatus"),
    edit=$("miLibraryUpdate"), analyze=$("miLibraryAnalyze"), exportBtn=$("miLibraryExport"), remove=$("miLibraryDelete");
  if(!select||!window.PocketPTMovementAnalysisReport)return;
  const MAX_RECORDINGS=50;
  const categories=["unclassified","upper_push","upper_pull","squat","lunge","hinge","jump","rotation","locomotion","balance","custom"];
  let opening=null, entries=[], busy=false, generation=0;
  const say=message=>status.textContent=message;
  function open(){
    if(!opening)opening=new Promise((resolve,reject)=>{
      const request=window.indexedDB.open("milelefit-private-mi-recordings-v1",1);
      request.onupgradeneeded=()=>request.result.createObjectStore("takes",{keyPath:"id"});
      request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();opening=null;};resolve(db);};
      request.onerror=()=>reject(request.error);
      request.onblocked=()=>reject(new Error("library_blocked"));
    }).catch(error=>{opening=null;throw error;});
    return opening;
  }
  async function transaction(mode,work){
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("takes",mode), store=tx.objectStore("takes");let value,problem;
      tx.oncomplete=()=>resolve(value);
      tx.onabort=()=>reject(problem||tx.error||new Error("library_transaction_aborted"));
      tx.onerror=()=>{};
      const done=result=>{value=result;};
      const fail=error=>{problem=error;try{tx.abort();}catch(_){reject(error);}};
      try{work(store,done,fail);}catch(error){fail(error);}
    });
  }
  function encode(recording){
    if(recording?.schemaVersion!==1||!Array.isArray(recording.frames)||!recording.frames.length||recording.frames.length>window.PocketPTMovementAnalysisReport.frameLimit(recording)||
      recording.rawVideoStored!==false||typeof recording.recordingId!=="string"||!/^mvr-[a-z0-9-]{1,100}$/.test(recording.recordingId))throw Error("invalid_recording");
    const json=JSON.stringify(recording);
    if(new TextEncoder().encode(json).length>window.PocketPTMovementAnalysisReport.byteLimit(recording))throw Error("recording_too_large");
    return json;
  }
  async function save(recording){
    const json=encode(recording), id=recording.recordingId;
    const fullAttempt=recording.contract?.media?.attemptKind==="push_up_60_seconds";
    await transaction("readwrite",(store,done,fail)=>{
      const existing=store.get(id);
      existing.onsuccess=()=>{
        if(existing.result){if(existing.result.json!==json){fail(Error("recording_identity_conflict"));return;}done(id);return;}
        const count=store.count();
        count.onsuccess=()=>{
          if(count.result>=MAX_RECORDINGS){fail(Error("library_full"));return;}
          const put=store.add({id,json,name:"Untitled movement",category:"unclassified",createdAt:Date.now(),
            view:recording.meta?.captureView||"unknown",durationMs:fullAttempt?60000:(recording.summary?.durationMs||0),
            fullAttempt,frames:recording.frames.length});
          put.onsuccess=()=>done(id);
        };
      };
    });
    await refresh(id);
    return id;
  }
  const selected=()=>entries.find(item=>item.id===select.value);
  function controls(){
    const item=selected();select.disabled=busy||!entries.length;
    for(const el of [name,category,edit,analyze,exportBtn,remove])el.disabled=busy||!item;
  }
  function show(){
    const item=selected();name.value=item?.name||"";category.value=item?.category||"unclassified";
    info.textContent=item?item.view+" view · "+(item.durationMs/1000).toFixed(1)+" seconds · "+item.frames+" frames":"No recording selected.";
    analyze.textContent=item?.fullAttempt?"Open saved attempt replay":"Analyze saved recording";
    controls();
  }
  async function refresh(prefer=select.value){
    const token=++generation;
    try{
      const rows=await transaction("readonly",(store,done)=>{const req=store.getAll();req.onsuccess=()=>done(req.result);});
      if(token!==generation)return;
      entries=rows.sort((a,b)=>b.createdAt-a.createdAt);
      select.replaceChildren(new Option(entries.length?"Choose a recording":"No saved recordings",""));
      for(const item of entries)select.add(new Option(item.name+" — "+new Date(item.createdAt).toLocaleString(),item.id));
      select.value=entries.some(item=>item.id===prefer)?prefer:"";
      say(entries.length+" of "+MAX_RECORDINGS+" local recordings. ");show();
    }catch(_){if(token===generation){entries=[];select.replaceChildren(new Option("Library unavailable",""));say("Local storage unavailable. You can still export recording JSON.");show();}}
  }
  async function run(action){
    if(busy)return;
    busy=true;controls();
    try{await action();}catch(error){say(error?.message==="library_full"?"Library full. Export and delete an existing take first.":"Could not complete library action. Your original recording has not been changed.");}
    finally{busy=false;controls();}
  }
  function transfer(json,id,{fullAttempt=false,frontMotion=false}={}){
    const input=$("miImportFile"), data=new DataTransfer();
    data.items.add(new File([json],id+".json",{type:"application/json"}));
    input.files=data.files;input.dispatchEvent(new Event("change",{bubbles:true}));
    if(frontMotion&&$("miUniversalPlanBuild")){
      $("miObservedReplay").open=true;
      $("miUniversalPlanBuild").scrollIntoView({block:"center"});
      $("miUniversalPlanBuild").focus({preventScroll:true});
    }else if(fullAttempt&&$("miAttemptPlanBuild")){
      $("miObservedReplay").open=true;
      $("miAttemptPlanBuild").scrollIntoView({block:"center"});
      $("miAttemptPlanBuild").focus({preventScroll:true});
    }else{
      $("miOfflineImport").scrollIntoView({block:"start"});$("miAnalyze").focus({preventScroll:true});
    }
  }
  function download(json,id){
    const url=URL.createObjectURL(new Blob([json],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download=id+".json";document.body.appendChild(a);a.click();a.remove();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  select.addEventListener("change",show);
  edit.addEventListener("click",()=>run(async()=>{
    const item=selected();if(!item)return;
    const title=name.value.trim();
    if(!title||title.length>100||!categories.includes(category.value)){say("Enter a name (1–100 characters) and select a category.");return;}
    const classification=category.value;
    await transaction("readwrite",(store,done,fail)=>{
      const req=store.get(item.id);req.onsuccess=()=>{
        if(!req.result){fail(Error("recording_missing"));return;}
        const put=store.put({...req.result,name:title,category:classification});put.onsuccess=()=>done();
      };
    });
    await refresh(item.id);say("Movement details saved. Original skeletal evidence unchanged.");
  }));
  analyze.addEventListener("click",()=>{const item=selected();if(item)try{transfer(item.json,item.id,{fullAttempt:item.fullAttempt});}catch(_){say("Unable to transfer. Export JSON and import manually.");}});
  exportBtn.addEventListener("click",()=>{const item=selected();if(item)try{download(item.json,item.id);}catch(_){say("Export failed. Recording remains saved.");}});
  remove.addEventListener("click",()=>run(async()=>{
    const item=selected();if(!item||!window.confirm("Delete this recording from this browser?"))return;
    await transaction("readwrite",(store,done)=>{const req=store.delete(item.id);req.onsuccess=()=>done();});
    await refresh("");say("Recording deleted from this browser.");
  }));
  window.addEventListener("pageshow",event=>{if(event.persisted)refresh();});
  window.PocketPTMILibrary=Object.freeze({save,transfer,download});
  refresh();
})(window,document);
