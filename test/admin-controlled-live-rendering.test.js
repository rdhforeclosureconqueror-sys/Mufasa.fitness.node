"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const source=fs.readFileSync(path.join(__dirname,"../public/admin-controlled-live.js"),"utf8");

test("controlled-live dashboard preserves layout and renders API values as literal text",async()=>{
 const nodes=new Map();
 function element(tag){
  return {tag,className:"",textContent:"",children:[],
   append(...children){this.children.push(...children)},
   replaceChildren(...children){this.children=children},
   set innerHTML(value){throw Error("Unexpected HTML interpretation")}
  };
 }
 const document={
  createElement:element,
  querySelector(id){if(!nodes.has(id))nodes.set(id,element(id));return nodes.get(id)}
 };
 const literal='<img src=x onerror="alert(1)">';
 await vm.runInNewContext(source,{document,fetch:async()=>({json:async()=>({data:{humanActionRequired:literal,testAState:literal}})})});
 assert.equal(nodes.get("#action").textContent,"HUMAN ACTION REQUIRED: "+literal);
 const cards=nodes.get("#summary").children;
 assert.equal(cards.length,12);
 assert.equal(cards[0].tag,"article");
 assert.equal(cards[0].className,"card");
 assert.equal(cards[0].children[0].className,"label");
 assert.equal(cards[0].children[0].textContent,"Test A state");
 assert.equal(cards[0].children[1].tag,"strong");
 assert.equal(cards[0].children[1].textContent,literal);
 assert.equal(cards[1].children[1].textContent,"NOT OBSERVED");
 assert.equal(nodes.get("#failure").textContent,JSON.stringify("NONE",null,2));
 assert.equal(nodes.get("#exceptions").textContent,"[]");
 assert.equal(nodes.get("#evidence").textContent,"[]");
});

test("controlled-live dashboard retains failure messaging",async()=>{
 const nodes={};
 const document={querySelector(id){return nodes[id]??={textContent:""}}};
 await vm.runInNewContext(source,{document,fetch:async()=>{throw Error("unavailable")}});
 assert.equal(nodes["#action"].textContent,"HUMAN ACTION REQUIRED: COMMAND CENTER UNAVAILABLE");
 assert.equal(nodes["#failure"].textContent,"unavailable");
});
