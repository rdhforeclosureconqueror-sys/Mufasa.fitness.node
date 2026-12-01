"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { createWorkoutTextInterpreter, normalizeDraft, validateInput } = require("../src/services/workoutTextInterpreter");
const emptySet = () => ({ reps: null, load: null, duration: null, distance: null });
function fixture() {
 const text = "I completed three sets of ten pushup at 20 lb. Then two sets of Plank for 30-second holds. Finished Run for 1 mile.";
 return { text, draft: { exercises: [
  { name: "pushup", sourceText: "three sets of ten pushup at 20 lb", setCountText: "three sets", sets: Array.from({length:3},()=>({...emptySet(),reps:"ten",load:"20 lb"})), questions: [] },
  { name: "Plank", sourceText: "two sets of Plank for 30-second holds", setCountText: "two sets", sets: Array.from({length:2},()=>({...emptySet(),duration:"30-second"})), questions: [] },
  { name: "Run", sourceText: "Run for 1 mile", setCountText: null, sets:[{...emptySet(),distance:"1 mile"}], questions: [] }
 ], unresolved: [] } };
}
test("source-grounded narrative becomes editable doses with unit conversion and missing-detail warnings", () => {
 const {text,draft}=fixture(),result=normalizeDraft(draft,text);
 assert.equal(result.exercises[0].sets.length,3); assert.equal(result.exercises[0].sets[0].reps,10); assert.equal(result.exercises[0].sets[0].loadKg,9.071847);
 assert.equal(result.exercises[1].sets[0].durationSeconds,30); assert.equal(result.exercises[2].sets[0].distanceMeters,1609.344);
 assert.equal(result.requiresReview,true); assert.match(result.questions.join(" "),/Set count was not stated/); assert.match(result.questions.join(" "),/not matched/);
 assert.equal(result.sources[0].text,draft.exercises[0].sourceText); assert.equal(result.exercises[0].confirmCustom,undefined);
 const timed="I completed one set Run for two minutes over 1 km.";const converted=normalizeDraft({exercises:[{name:"Run",sourceText:timed,setCountText:"one set",sets:[{reps:null,load:null,duration:"two minutes",distance:"1 km"}],questions:[]}],unresolved:[]},timed);assert.equal(converted.exercises[0].sets[0].durationSeconds,120);assert.equal(converted.exercises[0].sets[0].distanceMeters,1000);
});
test("rejects invented names, invented metrics, missing units, inconsistent set counts, malformed and excessive output",()=>{
 for(const mutate of [
  d=>d.exercises[0].name="invented exercise", d=>d.exercises[0].sourceText="not in source", d=>d.exercises[0].sets[0].reps="eleven", d=>d.exercises[0].sets[0].load="20", d=>d.exercises[0].sets[0].duration="30",
  d=>d.exercises[0].sets.pop(), d=>d.exercises[0].setCountText=null, d=>d.exercises[0].questions=[{}],d=>d.unresolved=[{sourceText:"invented",question:"check"}],d=>d.exercises[0].sets[0].reps=10
 ]) {const {text,draft}=fixture(); mutate(draft);assert.throws(()=>normalizeDraft(draft,text),e=>e.code==="AI_DRAFT_INVALID");}
 for(const value of [null,{}, {exercises:[],unresolved:[]}, {exercises:Array(26).fill({}),unresolved:[]}]) assert.throws(()=>normalizeDraft(value,"source"));
});
test("does not convert unknown dose, unclear units or future plans into fabricated completed work",()=>{
 const text="Bench press, weight 135; I will run tomorrow.";
 const result=normalizeDraft({exercises:[{name:"Bench press",sourceText:"Bench press, weight 135",setCountText:null,sets:[emptySet()],questions:["What load unit and reps did you complete?"]}],unresolved:[{sourceText:"I will run tomorrow.",question:"This is a future plan; do not log as completed."}]},text);
 assert.deepEqual(result.exercises[0].sets,[{}]);assert.match(result.questions.join(" "),/needs reps/);assert.match(result.questions.join(" "),/future plan/);
 const plans=normalizeDraft({exercises:[],unresolved:[{sourceText:text,question:"Describe completed work."}]},text);assert.equal(plans.exercises.length,0);
});
test("numeric and name evidence cannot be substrings of larger quantities or other words",()=>{
 const raw=(sourceText,name,reps)=>({exercises:[{name,sourceText,setCountText:null,sets:[{...emptySet(),reps}],questions:[]}],unresolved:[]});
 for(const [text,name,reps] of [["pushup 100 reps","pushup","10"],["pushup -10 reps","pushup","10"],["pushup 1.5 reps","pushup","1"],["Tomorrow ten reps","Row","ten"]])assert.throws(()=>normalizeDraft(raw(text,name,reps),text),e=>e.code==="AI_DRAFT_INVALID");
 const text="pushup 3x10";const draft=raw(text,"pushup","10");draft.exercises[0].setCountText="3";draft.exercises[0].sets=Array.from({length:3},()=>({...emptySet(),reps:"10"}));assert.equal(normalizeDraft(draft,text).exercises[0].sets.length,3);
});
test("provider request is structured, bounded, private, data-only and returns normalized draft",async()=>{
 const {text,draft}=fixture();let payload;
 const service=createWorkoutTextInterpreter({env:{OPENAI_API_KEY:"test-key",OPENAI_MODEL:"existing-configured-model"},fetchImpl:async(url,options)=>{
  assert.equal(url,"https://api.openai.com/v1/responses");payload=JSON.parse(options.body);assert.equal(payload.store,false);assert.equal(payload.model,"existing-configured-model");assert.equal(payload.text.format.strict,true);assert.equal(payload.max_output_tokens,10000);assert.deepEqual(JSON.parse(payload.input),{workoutText:text});assert.match(payload.instructions,/untrusted data/);assert.ok(options.signal);
  return {ok:true,json:async()=>({status:"completed",output:[{content:[{type:"output_text",text:JSON.stringify(draft)}]}]})};
 }});
 const result=await service.interpret(text);assert.equal(result.exercises.length,3);assert.doesNotMatch(payload.input,/userId|profile|medical|history/);
});
test("input validation, missing provider, provider failure, malformed/truncated/refused output and timeout fail closed",async()=>{
 for(const input of [null,{}, {text:" "},{text:"a".repeat(8001)}])assert.throws(()=>validateInput(input),e=>e.status===400);
 assert.equal(validateInput({text:" hello "}),"hello");assert.throws(()=>createWorkoutTextInterpreter({env:{}}).assertAvailable(),e=>e.status===503);
 for(const provider of [
  async()=>({ok:false}), async()=>({ok:true,json:async()=>({status:"incomplete",output:[]})}),async()=>({ok:true,json:async()=>({output:[{content:[{type:"refusal",refusal:"No"}]}]})}),async()=>({ok:true,json:async()=>({output:[{content:[{type:"output_text",text:"not-json"}]}]})}),async()=>{throw new Error("secret provider diagnostic");}
 ])await assert.rejects(()=>createWorkoutTextInterpreter({env:{OPENAI_API_KEY:"test"},fetchImpl:provider}).interpret("hello"),e=>[422,502].includes(e.status)&&!e.message.includes("secret"));
 const timeout=createWorkoutTextInterpreter({env:{OPENAI_API_KEY:"test"},timeoutMs:5,fetchImpl:(_url,options)=>new Promise((resolve,reject)=>options.signal.addEventListener("abort",()=>{const e=new Error("aborted");e.name="AbortError";reject(e);} ))});
 await assert.rejects(()=>timeout.interpret("hello"),e=>e.status===504);
});

