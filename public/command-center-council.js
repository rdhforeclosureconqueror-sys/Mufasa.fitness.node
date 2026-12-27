(()=>{"use strict";
const URL="/api/admin/business-os/command/council";
const full=/\b(full|all|every|entire|whole)\b[\s\S]{0,40}\b(council|personalit(?:y|ies)|perspectives?)\b|\b(council|personalit(?:y|ies)|perspectives?)\b[\s\S]{0,40}\b(full|all|every|entire|whole)\b/i;
const next=/^\s*(next|continue|go on|keep going|resume)\s*[.!?]*$/i;
const seats=["CLARKE","BEN_JOCHANNAN","MALCOLM_X","GARVEY","PAYTON","ALI","THOTH","MAAT"];
const label=s=>({CLARKE:"Clarke",BEN_JOCHANNAN:"Ben-Jochannan",MALCOLM_X:"Malcolm X",GARVEY:"Garvey",PAYTON:"Payton",ALI:"Ali",THOTH:"Thoth",MAAT:"Ma’at"}[s]||s);
const $=id=>document.getElementById(id),el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n};
function create({request,getOwner,isCommandBusy,onBusy,createVoiceControls,onClearVoice,onReadMode,onCompose,getMode}){
 let owner=null,enabled=false,generation=0,session=null,operation=null,continuous=false,pendingStart=null,discovery=null,needsReadback=false;
 const panel=$("councilSessionPanel"),status=$("councilStatus"),select=$("councilSessions"),progress=$("councilProgress"),results=$("councilResults"),nextButton=$("councilNext"),autoButton=$("councilContinuous"),pauseButton=$("councilPause"),startButton=$("councilStart"),restoreButton=$("councilRestore");
 function valid(g){return g===generation&&enabled&&getOwner()===owner}
 function buttons(){
  const busy=Boolean(operation)||isCommandBusy();
  const active=session?.status==="PARTIAL";
  nextButton.disabled=busy||!active||needsReadback;
  autoButton.disabled=busy||!active||needsReadback;
  pauseButton.disabled=!operation&&!continuous;
  startButton.disabled=busy;
  restoreButton.disabled=busy||!select.value;
  select.disabled=busy;
 }
 function show(s){
  if(session&&session.sessionId!==s.sessionId){onClearVoice?.();results.replaceChildren()}
  session=s;panel.hidden=!enabled;progress.max=s.total;progress.value=s.completed;
  $("councilCount").textContent=s.completed+" / "+s.total+" perspectives saved";
  $("councilObjective").textContent=s.question;
  $("councilEvidence").textContent="Evidence captured "+s.createdAt+" · "+s.evidenceSources.length+" scoped sources · no execution authority";
  $("councilSeatList").replaceChildren(...seats.map((seat,i)=>el("li",label(seat)+" — "+(i<s.completed?"Saved":i===s.completed&&s.status==="PARTIAL"?"Next":"Pending"))));
  const existing=new Map(Array.from(results.children).map(n=>[n.dataset.councilSeat,n]));
  const expected=new Set(s.checkpoints.map(c=>c.seat));
  for(const child of Array.from(results.children))if(!expected.has(child.dataset.councilSeat))child.remove();
  for(const checkpoint of s.checkpoints){
   if(existing.has(checkpoint.seat))continue;
   const section=el("article");section.className="assistant council-assessment";section.dataset.councilSeat=checkpoint.seat;
   section.append(el("b",label(checkpoint.seat)+" · SAVED"));
   const parts=[label(checkpoint.seat)];
   for(const c of checkpoint.claims){const text=c.findingType.replaceAll("_"," ")+" · "+c.classification+": "+c.statement;parts.push(text);section.append(el("p",text));if(c.evidenceRefs.length)section.append(el("small","Evidence: "+c.evidenceRefs.join(", ")))}
   if(checkpoint.materialGaps.length){parts.push("Material gaps: "+checkpoint.materialGaps.join("; "));section.append(el("p",parts.at(-1)))}
   section.append(createVoiceControls(parts.join("\n")));results.append(section);
  }
  if(!Array.from(select.options).some(o=>o.value===s.sessionId)){const o=el("option",s.question.slice(0,75));o.value=s.sessionId;select.append(o)}
  select.value=s.sessionId;needsReadback=false;buttons();
 }
 function message(text){status.textContent=text;buttons()}
 function clear(){onClearVoice?.();session=null;needsReadback=false;results.replaceChildren();$("councilSeatList").replaceChildren();$("councilObjective").textContent="";$("councilCount").textContent="No session selected";$("councilEvidence").textContent="";progress.value=0;select.replaceChildren(el("option","Choose saved session"));select.options[0].value="";buttons()}
 function invalidate(){
  const wasBusy=Boolean(operation);generation++;continuous=false;operation?.controller.abort();operation=null;discovery=null;pendingStart=null;owner=null;enabled=false;panel.hidden=true;clear();if(wasBusy)onBusy(false);
 }
 async function discover(){
  if(!enabled||discovery||operation)return;
  const g=generation;
  const task=(async()=>{try{
   const data=await request(URL);if(!valid(g)||operation)return;
   const previous=session?.sessionId||select.value;
   select.replaceChildren(el("option","Choose saved session"));select.options[0].value="";
   for(const s of data.sessions){const o=el("option",s.completed+"/"+s.total+" · "+s.status+" · "+s.question.slice(0,75));o.value=s.sessionId;select.append(o)}
   if(previous&&data.sessions.some(s=>s.sessionId===previous))select.value=previous;
   else if(data.sessions.length)select.value=data.sessions.find(s=>s.status==="PARTIAL")?.sessionId||data.sessions[0].sessionId;
   if(!session&&select.value)message("Saved Council session available. Select Restore to resume.");
   else if(!session)message("Start with a Council question.");
  }catch(error){if(valid(g))message("Council session discovery unavailable. "+error.message)}finally{if(valid(g)){discovery=null;buttons()}}})();
  discovery=task;await task;
 }
 function update(data){
  const current=getOwner(),allowed=Boolean(current&&data?.councilSessionsAvailable);
  if(current===owner&&allowed===enabled)return;
  invalidate();owner=current;enabled=allowed;panel.hidden=!enabled;if(enabled)discover();
 }
 async function run(fn){
  if(!enabled||operation||isCommandBusy())return false;
  const g=generation,op={controller:new AbortController()};operation=op;onBusy(true);buttons();
  const timer=setTimeout(()=>op.controller.abort(),85000);
  try{await fn(g,op.controller.signal);return valid(g)}
  catch(error){if(valid(g)){continuous=false;needsReadback=Boolean(session);message((op.controller.signal.aborted?"Paused or cancelled.":"Council request failed: "+error.message)+" Restore the saved session before retrying a stage.")}return false}
  finally{clearTimeout(timer);if(valid(g)&&operation===op){operation=null;onBusy(false);buttons()}}
 }
 async function restore(){
  const id=select.value;if(!id)return;
  continuous=false;await run(async(g,signal)=>{const s=await request(URL+"/"+encodeURIComponent(id),{signal});if(valid(g)){show(s);onReadMode?.();message(s.status==="COMPLETE"?"Council complete.":s.status==="EXPIRED"?"Evidence expired; start a new session.":"Restored. Continue with "+label(s.nextSeat)+".")}})
 }
 async function start(question){
  if(!question.trim())return;
  continuous=false;const mode=getMode();
  if(!pendingStart||pendingStart.question!==question||pendingStart.mode!==mode)pendingStart={sessionId:crypto.randomUUID(),question,mode};
  const body=pendingStart;
  const success=await run(async(g,signal)=>{
   message("Capturing the Council objective and evidence…");
   const s=await request(URL,{method:"POST",timeoutMs:85000,signal,body:JSON.stringify(body)});
   if(!valid(g))return;show(s);pendingStart=null;$("question").value="";onReadMode?.();message("Session saved. Ready for "+label(s.nextSeat)+".")
  });
  if(success&&session?.status==="PARTIAL"&&document.getElementById("intelligencePanel").classList.contains("open"))await advance();
 }
 async function advance(){
  if(!session||session.status!=="PARTIAL"||needsReadback||operation||!enabled)return;
  const id=session.sessionId,index=session.completed;
  const success=await run(async(g,signal)=>{
   message(label(session.nextSeat)+" is reasoning and validating evidence…");
   const result=await request(URL+"/"+encodeURIComponent(id)+"/advance",{method:"POST",timeoutMs:85000,signal,body:JSON.stringify({expectedIndex:index,requestId:crypto.randomUUID()})});
   if(!valid(g))return;show(result.session);onReadMode?.();
   if(!result.ok){continuous=false;message(label(result.seat)+" incomplete ("+result.code+"). Earlier perspectives remain saved. Retry this stage.");return}
   message(session.status==="COMPLETE"?"Council complete · all eight perspectives saved.":label(result.seat)+" saved. Next: "+label(session.nextSeat)+".");
  });
  if(success&&continuous&&session?.status==="PARTIAL"&&document.getElementById("intelligencePanel").classList.contains("open")&&document.visibilityState!=="hidden")await advance();
  else if(session?.status==="COMPLETE"||!success||document.visibilityState==="hidden")continuous=false;
  buttons();
 }
 function pause(){continuous=false;if(operation){operation.controller.abort();needsReadback=Boolean(session)}message("Paused. Restore saved progress before resuming if a request was interrupted.")}
 function handles(question){return enabled&&(full.test(question)||(next.test(question)&&Boolean(session?.status==="PARTIAL")))}
 async function submit(question){if(next.test(question)&&session){$("question").value="";if(needsReadback){message("Restore the saved session before continuing.");return}await advance()}else await start(question)}
 startButton.onclick=()=>{const question=$("question").value.trim();if(!question){onCompose?.();message("Enter the Council objective in the instruction field.");return}start(question)};
 nextButton.onclick=()=>{continuous=false;advance()};
 autoButton.onclick=()=>{continuous=true;advance()};
 pauseButton.onclick=pause;
 restoreButton.onclick=restore;
 select.onchange=buttons;
 document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"&&(continuous||operation))pause()});
 function accept(s){if(!enabled||!s||!valid(generation))return false;continuous=false;show(s);onReadMode?.();message(s.status==="COMPLETE"?"Council complete.":s.status==="EXPIRED"?"Evidence expired; start a new session.":"Session saved. Continue with "+label(s.nextSeat)+".");return true}
 return Object.freeze({update,invalidate,handles,submit,pause,accept,busy:()=>Boolean(operation),refresh:discover,sync:buttons});
}
window.CommandCouncilSession=Object.freeze({create});
})();