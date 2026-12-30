"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {create}=require("../public/command-center-google");
const scope={ownerRef:"owner",organizationId:"org"};
function fixture(){const nodes=new Map(),element=()=>({disabled:false,hidden:false,checked:false,value:"GA4",textContent:"",children:[],append(x){this.children.push(x)},replaceChildren(){this.children=[]}}),doc={getElementById:id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id)},createElement:element};
 let auth={isAuthenticated:true,user:{id:"owner"},token:"fixture"},failed=false,wait=null;const calls=[];
 const ui=create({document:doc,auth:()=>auth,uuid:()=>"req-1",request:async(url,opts)=>{calls.push({url,opts});if(wait)await wait;
  if(!url.includes("research"))return {authentication:"CONFIGURED_UNVERIFIED",sources:[{source:"GA4",status:"CONFIGURED_UNVERIFIED"}],executionAuthorized:false};
  if(opts){if(failed)throw Error("secret-provider-content");return {receipt:{workId:"work",requestId:"req-1",executionAuthorized:false}}}
  return {workId:"work",executionAuthorized:false,records:[{receipt:{id:"receipt",workId:"work",provider:"GOOGLE",executionAuthorized:false,collectedAt:"now"},result:{source:"GA4",resource:"123",window:{startDate:"2026-12-22",endDate:"2026-12-28"},coverage:"RETURNED_REPORT",rows:[{dimension:"<script>bad</script>",metrics:{sessions:0,eventCount:null}}],limitations:[]}}]};
 }});return {ui,$:doc.getElementById,calls,fail:v=>{failed=v},wait:v=>{wait=v},logout:()=>{auth=null}};
}
test("Google panel retrieves for selected owner assignment and renders zero versus unknown as text",async()=>{
 const f=fixture(),$=f.$;f.ui.update(scope,"work",true);assert.equal($("googleScoutRun").disabled,true);await $("googleScoutRefresh").onclick();$("googleScoutConsent").checked=true;$("googleScoutConsent").onchange();assert.equal($("googleScoutRun").disabled,false);
 await $("googleScoutRun").onclick();const body=JSON.parse(f.calls.find(x=>x.opts).opts.body);assert.equal(body.workId,"work");assert.equal(body.source,"GA4");assert.equal(body.approval,"APPROVE_GOOGLE_READ_ONLY_RESEARCH");
 assert.match($("googleScoutResults").children.map(x=>x.textContent).join(" "),/<script>bad<\/script>.*sessions: 0.*eventCount: UNKNOWN/);
 f.ui.update(scope,"other",true);assert.equal($("googleScoutResults").children.length,0);f.logout();f.ui.update(scope,"other",true);assert.equal($("googleScoutPanel").hidden,true);
});
test("ambiguous retrieval retries the same request and redacts provider failures",async()=>{
 const f=fixture(),$=f.$;f.ui.update(scope,"work",true);await $("googleScoutRefresh").onclick();$("googleScoutConsent").checked=true;f.fail(true);await $("googleScoutRun").onclick();assert.ok(!$("googleScoutStatus").textContent.includes("secret-provider-content"));assert.equal($("googleScoutSource").disabled,true);
 f.fail(false);await $("googleScoutRun").onclick();assert.deepEqual(f.calls.filter(x=>x.opts).map(x=>JSON.parse(x.opts.body).requestId),["req-1","req-1"]);
});
test("late response cannot render into another selected assignment",async()=>{
 const f=fixture(),$=f.$;f.ui.update(scope,"work",true);let release;f.wait(new Promise(r=>{release=r}));const read=$("googleScoutRead").onclick();f.ui.update(scope,"other",true);release();await read;assert.equal($("googleScoutResults").children.length,0);
});
