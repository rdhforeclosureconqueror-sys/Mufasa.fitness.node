"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=name=>fs.readFileSync(path.join(__dirname,"..","public",name),"utf8");
test("Community Hub keeps Nutrition direct and Retention Journey optional",()=>{
 const hub=read("community-hub.html");
 assert.match(hub,/id="optionalRetentionJourney"/);
 assert.match(hub,/href="\/retention-journey-start\.html\?source=community-hub"/);
 assert.match(hub,/href="\/nutrition\.html"/);
 // Customer Hub keeps its existing nutrition/retention destinations but no longer probes admin events.
 assert.match(hub,/data-admin-tool id="ownerFitnessLinks" hidden/);
 assert.match(hub,/workspace-navigation\.js/);
 assert.doesNotMatch(read("community-hub.js"),/api\("\/api\/admin\/community\/events"/);
 assert.ok(require('../src/config/adminWorkspaceCatalog').some(tool=>tool.href==='/rugby-policy-dashboard.html'));
 assert.doesNotMatch(read("rugby-player.html"),/href="\/rugby-policy-dashboard\.html"/);
 assert.match(read("rugby-policy-dashboard.html"),/href="\/rugby-player\.html"/);
 assert.doesNotMatch(hub,/href="\/trial\.html">🥗 Nutrition/);
});
test("Community-initiated retention returns to Community Hub instead of PocketPT",()=>{
 const source=read("retention-journey-start.js");
 assert.match(source,/const\s+communityMode\s*=\s*new URLSearchParams\(location\.search\)\.get\("source"\)\s*===\s*"community-hub"/);
 assert.match(source,/communityMode\s*\?\s*"\/community-hub\.html\?journey=completed"\s*:\s*"\/workout\.html\?journey=1"/);
 assert.match(read("retention-journey-start.html"),/Back to My Community Hub/);
});
