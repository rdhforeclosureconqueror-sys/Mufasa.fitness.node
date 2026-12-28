"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../public/admin-controlled-live.js"),"utf8");
function node(tag){return {tag,children:[],textContent:"",append(...children){this.children.push(...children)},replaceChildren(...children){this.children=children},set innerHTML(value){throw new Error("Unsafe HTML assignment")}}}
test("controlled live dashboard uses inert text for API values and preserves card layout",async()=>{
 const nodes=Object.fromEntries(["action","summary","failure","exceptions","evidence"].map(id=>["#"+id,node(id)]));
 const marker="<img src=x onerror=alert(1)> & text";
 await vm.runInNewContext(source,{document:{querySelector:id=>nodes[id],createElement:node},fetch:async()=>({json:async()=>({data:{humanActionRequired:marker,testAState:marker,qaState:{value:marker},exceptions:[marker],evidence:[marker]}})})});
 assert.equal(nodes["#summary"].children.length,12);
 assert.equal(nodes["#summary"].children[0].className,"card");
 assert.equal(nodes["#summary"].children[0].children[0].textContent,"Test A state");
 assert.equal(nodes["#summary"].children[0].children[1].textContent,marker);
 assert.equal(nodes["#summary"].children[1].children[1].textContent,"NOT OBSERVED");
 assert.ok(nodes["#action"].textContent.includes(marker));
 assert.ok(nodes["#exceptions"].textContent.includes(marker));
 assert.ok(nodes["#evidence"].textContent.includes(marker));
 assert.equal(nodes["#summary"].children[5].children[1].textContent,JSON.stringify({value:marker}));
});
test("controlled live dashboard reports fetch failure as inert text",async()=>{
 const nodes=Object.fromEntries(["action","failure"].map(id=>["#"+id,node(id)]));
 const marker="<b>unavailable</b>";
 await vm.runInNewContext(source,{document:{querySelector:id=>nodes[id]},fetch:async()=>{throw new Error(marker)}});
 assert.equal(nodes["#failure"].textContent,marker);
 assert.match(nodes["#action"].textContent,/UNAVAILABLE/);
});
