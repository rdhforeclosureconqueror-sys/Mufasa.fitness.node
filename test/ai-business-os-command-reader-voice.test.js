"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../public/command-voice-runtime.js"),"utf8");
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function harness({request,device=false}={}){
 const events=[],calls=[],revoked=[],speech={calls:[],cancelled:0,paused:0,resumed:0,speak(u){this.calls.push(u)},cancel(){this.cancelled++},pause(){this.paused++},resume(){this.resumed++}};
 let attempts=0,behavior=()=>Promise.resolve();
 const audio={paused:true,src:"",currentTime:0,onended:null,onerror:null,removeAttribute(){this.src=""},pause(){this.paused=true},play(){attempts++;const p=behavior();return Promise.resolve(p).then(()=>{this.paused=false})}};
 const scope={setTimeout,clearTimeout,AbortController,URL:{createObjectURL:()=>"blob:fixture-"+calls.length,revokeObjectURL:url=>revoked.push(url)},document:{createElement:()=>audio}};
 if(device){scope.speechSynthesis=speech;scope.SpeechSynthesisUtterance=function(text){this.text=text}}
 vm.runInNewContext(source,scope);
 const runtime=scope.CommandVoiceRuntime.create({audio,request:async(url,options)=>{calls.push({url,options});return request?request(url,options):{ok:true,response:{blob:async()=>({size:12,type:"audio/mpeg"})}}},onStatus:r=>events.push(r)});
 return {runtime,audio,speech,calls,events,revoked,api:scope.CommandVoiceRuntime,attempts:()=>attempts,setBehavior:fn=>behavior=fn,state:()=>events.at(-1)?.state};
}
test("reader voice: browser gesture block preserves synthesized audio for explicit Resume",async()=>{
 const h=harness();let blocked=true;
 h.setBehavior(()=>{if(blocked){blocked=false;return Promise.reject(Object.assign(Error("gesture"),{name:"NotAllowedError"}))}return Promise.resolve()});
 const playback=h.runtime.play("Read the saved assessment.");
 await tick();assert.equal(h.state(),"READY · TAP RESUME");assert.equal(h.calls.length,1);assert.equal(h.runtime.getState().active,true);
 assert.equal(h.runtime.resume(),true);await tick();assert.equal(h.state(),"SPEAKING");
 assert.equal(h.runtime.pause(),true);assert.equal(h.state(),"PAUSED");
 assert.equal(h.runtime.resume(),true);await tick();assert.equal(h.state(),"SPEAKING");
 assert.equal(h.calls.length,1);assert.equal(h.attempts(),3);h.audio.onended();
 assert.equal((await playback).ok,true);assert.equal(h.state(),"COMPLETE");assert.equal(h.revoked.length,1);
});
test("reader voice: Stop aborts a pending synthesis and suppresses stale responses",async()=>{
 let aborted=false;
 const h=harness({request:(_url,o)=>new Promise((_,reject)=>{o.signal.addEventListener("abort",()=>{aborted=true;reject(Object.assign(Error("aborted"),{name:"AbortError"}))},{once:true})})});
 const playback=h.runtime.play("Long assessment.");await tick();assert.equal(h.state(),"SYNTHESIZING");
 h.runtime.stop();assert.equal(aborted,true);assert.equal((await playback).cancelled,true);assert.equal(h.state(),"STOPPED");assert.equal(h.attempts(),0);
});
test("reader voice: invalid audio and authentication errors surface distinct failure codes",async()=>{
 const bad=harness({request:async()=>({ok:true,response:{blob:async()=>({size:15,type:"application/json"})}})});
 assert.equal((await bad.runtime.play("Saved text")).code,"VOICE_PROVIDER_FAILURE");assert.equal(bad.state(),"ERROR");assert.equal(bad.attempts(),0);
 const denied=harness({request:async()=>({ok:false,response:{status:403}})});
 assert.equal((await denied.runtime.play("Saved text")).code,"VOICE_AUTHENTICATION_FAILURE");assert.equal(denied.events.at(-1).firstFailure.status,403);
 const noMedia=harness();noMedia.setBehavior(()=>Promise.reject(Error("decoder failure")));
 assert.equal((await noMedia.runtime.play("Saved text")).code,"VOICE_PLAYBACK_FAILURE");assert.equal(noMedia.state(),"ERROR");
});
test("reader voice: explicit Device voice starts synchronously, pauses, resumes and stops without network",async()=>{
 const h=harness({device:true});const playback=h.runtime.playDevice("Device voice test.");
 assert.equal(h.speech.calls.length,1);assert.equal(h.calls.length,0);const utterance=h.speech.calls[0];
 utterance.onstart();assert.equal(h.state(),"SPEAKING · DEVICE VOICE");assert.equal(h.runtime.pause(),true);assert.equal(h.speech.paused,1);assert.equal(h.state(),"PAUSED");assert.equal(h.runtime.resume(),true);assert.equal(h.speech.resumed,1);
 h.runtime.stop();assert.equal((await playback).cancelled,true);assert.equal(h.speech.cancelled,1);assert.equal(h.state(),"STOPPED");
 const unsupported=harness();assert.equal((await unsupported.runtime.playDevice("No browser voice")).code,"VOICE_PLAYBACK_FAILURE");assert.equal(unsupported.state(),"ERROR");
});
test("reader voice: sequential chunks advance without replacing saved content; stale callbacks cannot interrupt a new response",async()=>{
 const h=harness();const long="A saved sentence. ".repeat(100);assert.ok(h.api.chunks(long).length>1);
 const first=h.runtime.play(long);await tick();const oldEnd=h.audio.onended;h.audio.onended();await tick();assert.equal(h.calls.length,2);
 h.runtime.stop();assert.equal((await first).cancelled,true);
 const fresh=h.runtime.play("Fresh response.");await tick();oldEnd();assert.equal(h.state(),"SPEAKING");h.audio.onended();assert.equal((await fresh).ok,true);
});
