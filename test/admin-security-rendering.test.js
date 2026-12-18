"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const source=name=>fs.readFileSync(path.join(__dirname,"../public",name),"utf8");
function node(tag){return {tag,children:[],dataset:{},textContent:"",classList:{add(){},remove(){}},append(...v){this.children.push(...v)},appendChild(v){this.children.push(v)},replaceChildren(...v){this.children=v},addEventListener(){},set innerHTML(v){throw Error("Unexpected HTML interpretation")}}}
test("first failure diagnostics render backend commit identifiers as text",async()=>{
 const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,node(id));return nodes.get(id)};
 const location={origin:"https://fixture.test"},window={location};
 const marker="<img src=x>";
 const fetch=async url=>({ok:true,status:200,json:async()=>({commit:url.includes("__frontend")?marker:"different"})});
 const s=source("admin-first-failure.js");
 assert.doesNotMatch(s,/\.innerHTML\s*=/);
 await vm.runInNewContext(s.replace("runBtn.addEventListener(\"click\",run);run();","runBtn.addEventListener(\"click\",run);return run();"),{window,location,fetch,document:{getElementById:get,createElement:node}});
 assert.match(get("summary").children[1].textContent,/<img src=x>/);
 assert.equal(get("run").disabled,false);
 assert.equal(get("checks").children.length,15);
});
test("extraction workspace preserves controls and renders readiness blockers as text",async()=>{
 const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,node(id));return nodes.get(id)};
 const marker="<img src=x onerror=alert(1)>";
 const document={readyState:"complete",getElementById:get,createElement:node,createTextNode:v=>v,querySelectorAll:()=>[],querySelector:()=>get("decision"),body:node("body")};
 const window={MaatApiClient:{request:async()=>({ok:true,payload:{data:{boards:{launch:[{title:marker,status:"BLOCKED",blocker:marker,priority:"CRITICAL"}]}}}})}};
 const s=source("admin-extraction.js");
 assert.doesNotMatch(s,/\.innerHTML\s*=/);
 await vm.runInNewContext(s.replace("evaluate();loadReadiness();}","evaluate();return loadReadiness();}").replace("else boot();","else return boot();"),{window,document});
 assert.equal(get("ship-list").children.length,9);
 assert.equal(get("ship-list").children[0].children[0].type,"checkbox");
 assert.equal(get("ship-list").children[0].children[0].dataset.check,"ship.landing");
 assert.equal(get("readiness-summary").children.length,6);
 assert.ok(get("first-boundary").children[0].textContent.includes(marker));
 assert.ok(get("first-boundary").children[2].textContent.includes(marker));
 assert.match(get("launch-decision-title").textContent,/BLOCKED/);
});
