"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
test("admin pages initialize auth before API requests",()=>{
 for(const file of ["public/admin-members.html","public/admin-event-checkins.html"]){
 const html=fs.readFileSync(file,"utf8");
 const auth=html.indexOf('src="/auth-state-runtime.js');
 const api=html.indexOf('src="/api-client.js');
 const page=html.indexOf('src="'+file.replace("public","").replace(".html",".js"));
 assert.ok(api>=0&&api<auth&&auth<page,file+" must load the API client before auth restoration and both before page code");
 }
 const apiSource=fs.readFileSync("public/api-client.js","utf8");
 const readiness=apiSource.indexOf("await global.AuthStateRuntime.whenReady()");
 assert.ok(readiness>=0&&readiness<apiSource.indexOf("await global.fetch(request)"));
});
test("event attendee page preserves backend auth error",()=>{
 const source=fs.readFileSync("public/admin-event-checkins.js","utf8");
 assert.match(source,/typeof result\.payload\?\.error==="string"/);
});
