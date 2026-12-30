"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {create}=require("../public/command-center-marketing");
test("GRM-02C.5 restores selected assignment only from current owner readback",async()=>{
 const storageMap=new Map(),storage={getItem:k=>storageMap.get(k)||null,setItem:(k,v)=>storageMap.set(k,v),removeItem:k=>storageMap.delete(k)};
 const scope={ownerRef:"owner-a",organizationId:"org-a"};
 const summary={marketingOwnerScope:scope,preparationIntakeAvailable:true,scoutPreparationAvailable:true,tiktokScoutAvailable:true};
 let work=[{workId:"work-a",objective:"Nutrition",authorityState:"AUTHORIZED",state:"ASSIGNED"},{workId:"work-b",objective:"Fitness",authorityState:"AUTHORIZED",state:"ASSIGNED"}];
 const updates=[];
 const prior=global.CommandCenterTikTok;
 global.CommandCenterTikTok={create:()=>({update:(s,w,e)=>updates.push({s,w,e})})};
 function fixture(){
  const elements=new Map(),element=()=>({value:"",checked:false,children:[],append(x){this.children.push(x)},replaceChildren(){this.children=[]}});
  const doc={getElementById:id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id)},createElement:element};
  const ui=create({document:doc,storage,auth:()=>({isAuthenticated:true,user:{id:"owner-a"},token:"fixture"}),request:async()=>({...scope,work,observedAt:new Date().toISOString()})});
  return {ui,$:doc.getElementById};
 }
 try{
  let f=fixture();await f.ui.update(summary);f.$("scoutWorkSelect").value="work-b";f.$("scoutWorkSelect").onchange();
  assert.equal(updates.at(-1).w,"work-b");
  f=fixture();await f.ui.update(summary);assert.equal(f.$("scoutWorkSelect").value,"work-b");assert.equal(updates.at(-1).w,"work-b");
  work=work.filter(x=>x.workId!=="work-b");await f.ui.update(summary);assert.equal(f.$("scoutWorkSelect").value,"");assert.equal(updates.at(-1).w,"");
 }finally{global.CommandCenterTikTok=prior}
});
