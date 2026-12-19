"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync(require("node:path").join(__dirname,"../public/admin-event-checkins.js"),"utf8");
test("event check-ins render attendee fields as inert text",async()=>{
 const node=tag=>({tag,textContent:"",children:[],append(...v){this.children.push(...v)},replaceChildren(...v){this.children=v},set innerHTML(v){throw Error("HTML interpretation")}});
 const status=node("status"),rows=node("tbody"),marker='<img src=x onerror=alert(1)>';
 const window={AuthNavigation:{requireUser:async()=>({ok:true})},AuthStateRuntime:{getCanonicalAuthState:()=>({user:{role:"admin"}}),getAuthToken:()=>"fixture"},MaatApiClient:{request:async()=>({ok:true,payload:{data:[{event:marker,name:marker,email:marker,createdAt:0,before:marker,after:{response:marker}},{event:"second",createdAt:0}]}})}};
 await vm.runInNewContext(source,{window,location:{pathname:"/admin-event-checkins.html",search:""},document:{getElementById:id=>id==="status"?status:rows,createElement:node}});
 assert.equal(status.textContent,"2 event check-in(s)");
 assert.equal(rows.children.length,2);
 const cells=rows.children[0].children;
 assert.equal(cells.length,6);
 for(const i of [0,1,3,4])assert.equal(cells[i].textContent,marker);
 assert.equal(cells[1].children[0].textContent,marker);
 assert.equal(cells[5].textContent,"Complete");
 assert.equal(rows.children[1].children[4].textContent,"—");
 assert.equal(rows.children[1].children[5].textContent,"Awaiting reflection");
});
