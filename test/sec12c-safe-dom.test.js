"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
for(const file of ["public/community-hub.js","public/community-presence-hub.js","public/event-studio.js","public/command-center.js","public/world-bridge-launch.js","public/residential-wellness.js"])test(file+" has no inventoried HTML sink",()=>assert.doesNotMatch(fs.readFileSync(path.join(__dirname,"..",file),"utf8"),/\.(?:innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\(|document\.write\s*\(/));
