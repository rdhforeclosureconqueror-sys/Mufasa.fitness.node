"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const policy=require("../config/intentional-html-sinks");
const reviewed=[
  [
    "public/community-entrance.js",
    "a76d416346371f053e8acd0298222eebb752ab0c",
    2
  ],
  [
    "public/eight-limbs-adinkra.js",
    "e6e3c944b9c0adc942cbdc1616cd62eab58cf820",
    3
  ],
  [
    "public/mindfulness-snapshot-v1.js",
    "e944b577ebc81bdc1578cfe59842b46770712b2a",
    2
  ],
  [
    "public/mirror-debug-center.js",
    "c8b5d70eed5c7227d2b4ee575ef48c7a3ec56535",
    2
  ],
  [
    "public/mirror-motion-live-acceptance-controls.js",
    "31dbd7937f14c6b95b1a39b591f80cee9597ed36",
    1
  ],
  [
    "public/push-up-challenge-page.js",
    "ed94a8d01766f686a7138dd98ce67e459d68c0c4",
    3
  ],
  [
    "public/sound-assessment.js",
    "79296c440e27e19cbed75b5e57b808c065984fd9",
    2
  ]
];
for(const [file,sha,count] of reviewed)test(file+" remains the individually reviewed rendering source",()=>{
 const data=fs.readFileSync(path.join(__dirname,"..",file));
 const actual=crypto.createHash("sha1").update("blob "+data.length+"\0").update(data).digest("hex");
 assert.equal(actual,sha,"Rendering source changed: re-review all sink data flows and update evidence before changing this pin");
 assert.equal([...data.toString("utf8").matchAll(/\.(?:innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\(|document\.write\s*\(/g)].length,count);
 assert.ok(policy[file]?.includes("Exact reviewed source"));
});
