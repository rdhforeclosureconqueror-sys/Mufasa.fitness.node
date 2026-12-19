"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"..");
const staticFiles=["rugby-attack-intelligence.js","rugby-iq-quiz.js","rugby-tactical-board.js","rugby-three-v-two.js","rugby-watch-first.js"];
const removed=["public/stepping-into-greatness.js","public/trainer-navigation.js","public/transformation-profile.js","public/rugby-player.html"];
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const sink=/\.(?:innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\(|document\.write\s*\(/g;
for(const file of staticFiles)test(file+" has one fixed HTML shell",()=>{const source=read("public/"+file);assert.equal([...source.matchAll(sink)].length,1);const match=source.match(/\.innerHTML\s*=\s*`([^`]*)`\s*;/);assert.ok(match);assert.ok(!match[1].includes("$"+"{"));assert.ok(require("../config/intentional-html-sinks")["public/"+file]);});
for(const file of removed)test(file+" has no inventoried HTML sink",()=>assert.equal([...read(file).matchAll(sink)].length,0));
