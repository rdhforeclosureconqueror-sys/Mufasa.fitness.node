"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {create}=require("../public/command-center-marketing");
function fixture(){
 const scope={ownerRef:"owner",organizationId:"org"},now=Date.parse("2027-01-01T00:00:00Z");
 const work=["a","b"].map(workId=>({workId,objective:workId,state:"ASSIGNED",authorityState:"AUTHORIZED",approvalRef:"approval-"+workId,expiresAt:new Date(now+60000).toISOString()}));
 const summary={marketingOwnerScope:scope,preparationIntakeAvailable:true,scoutPreparationAvailable:true,tiktokScoutAvailable:true};
 const elements=new Map(),element=()=>({value:"",checked:false,children:[],append(x){this.children.push(x)},replaceChildren(){this.children=[]}});
 const doc={getElementById:id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id)},createElement:element};
 const calls=[],map=new Map();let defer=null;
 const ui=create({document:doc,clock:()=>now,storage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)},auth:()=>({isAuthenticated:true,user:{id:"owner"},token:"fixture"}),request:async(url,options)=>{
  calls.push({url,options});
  if(url.endsWith("/scout"))return {...scope,work,observedAt:new Date(now).toISOString()};
  if(options?.method==="POST")return {};
  if(defer)await defer;
  return {workId:"a",executionAuthorized:false,analystAdvanceAuthorized:false,records:[{version:2,createdAt:new Date(now).toISOString(),projection:{workId:"a",executionAuthorized:false,analystAdvanceAuthorized:false,observations:[],receiptRefs:["receipt"],unknowns:["Demand"]}}]};
 }});
 return {ui,$:doc.getElementById,summary,calls,work,delay:p=>defer=p};
}
test("saved findings requires explicit consent and confirms persisted history without provider calls",async()=>{
 const f=fixture();await f.ui.update(f.summary);f.ui.selectWork("a");
 assert.equal(f.$("savedFindingsEvaluate").disabled,true);
 await f.$("savedFindingsEvaluate").onclick();assert.equal(f.calls.filter(c=>c.options?.method==="POST").length,0);
 f.$("savedFindingsConsent").checked=true;f.$("savedFindingsConsent").onchange();
 await f.$("savedFindingsEvaluate").onclick();
 const posts=f.calls.filter(c=>c.options?.method==="POST");assert.equal(posts.length,1);
 assert.deepEqual(JSON.parse(posts[0].options.body),{workId:"a",approvalRef:"approval-a",approval:"EVALUATE_SAVED_TIKTOK_EVIDENCE_ONLY"});
 assert.match(f.$("savedFindingsStatus").textContent,/verified/);assert.equal(f.$("savedFindingsConsent").checked,false);
 assert.ok(f.calls.every(c=>!c.url.includes("/tiktok/")));
});
test("saved findings rejects stale readback after assignment switch",async()=>{
 const f=fixture();await f.ui.update(f.summary);f.ui.selectWork("a");
 let resolve;f.delay(new Promise(r=>resolve=r));const pending=f.$("savedFindingsRefresh").onclick();
 f.ui.selectWork("b");resolve();await pending;
 assert.equal(f.$("savedFindingsResults").children.length,0);
 assert.equal(f.$("savedFindingsConsent").checked,false);
});
test("saved findings refuses changed authority generation before POST",async()=>{
 const f=fixture();await f.ui.update(f.summary);f.ui.selectWork("a");
 f.$("savedFindingsConsent").checked=true;f.$("savedFindingsConsent").onchange();
 f.work[0]={...f.work[0],approvalRef:"renewed"};
 await f.$("savedFindingsEvaluate").onclick();assert.equal(f.calls.filter(c=>c.options?.method==="POST").length,0);
});
