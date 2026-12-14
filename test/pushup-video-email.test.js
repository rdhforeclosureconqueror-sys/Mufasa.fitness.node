const test=require("node:test");
const assert=require("node:assert/strict");
const {sendPushupCompetitionEmail,MAX_BYTES}=require("../src/services/pushupCompetitionEmailService");
const video=Buffer.from("0000ftyp0000");
const base={userId:"admin-1",submissionId:"test-submission-1234",claimedCount:42,video,mime:"video/mp4",consent:true,env:{RESEND_API_KEY:"fake",EVENT_EMAIL_FROM:"test@example.com"}};
test("provider acceptance and stable retry key",async()=>{
 const calls=[];const fetchImpl=async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>({id:"receipt"})};};
 const result=await sendPushupCompetitionEmail({...base,fetchImpl});
 await sendPushupCompetitionEmail({...base,fetchImpl});
 assert.equal(result.accepted,true);assert.equal(result.status,"unverified");
 assert.equal(calls[0].options.headers["Idempotency-Key"],calls[1].options.headers["Idempotency-Key"]);
 const body=JSON.parse(calls[0].options.body);assert.deepEqual(body.to,["rdhforeclosureconqueror@gmail.com"]);assert.equal(body.attachments[0].content,video.toString("base64"));assert.match(body.text,/42/);assert.match(body.text,/public media permission: NOT GRANTED/);
});
test("invalid inputs never contact provider",async()=>{
 for(const patch of [{consent:false},{claimedCount:-1},{claimedCount:1.5},{claimedCount:10001},{userId:""},{submissionId:"bad"},{video:Buffer.alloc(MAX_BYTES+1)},{video:Buffer.from("bad")},{mime:"text/plain"},{env:{}}]){
 await assert.rejects(sendPushupCompetitionEmail({...base,...patch,fetchImpl:()=>assert.fail("unexpected network")}));
 }
});
test("provider failure and missing receipt never accept",async()=>{
 await assert.rejects(sendPushupCompetitionEmail({...base,fetchImpl:async()=>({ok:false})}),/EMAIL_PROVIDER_REJECTED/);
 await assert.rejects(sendPushupCompetitionEmail({...base,fetchImpl:async()=>({ok:true,json:async()=>({})})}),/EMAIL_RECEIPT_MISSING/);
});
test("WebM attachment accepted",async()=>{
 const result=await sendPushupCompetitionEmail({...base,mime:"video/webm",video:Buffer.from([0x1a,0x45,0xdf,0xa3]),fetchImpl:async(_,o)=>{assert.match(JSON.parse(o.body).attachments[0].filename,/\.webm$/);return {ok:true,json:async()=>({id:"receipt"})};}});
 assert.equal(result.accepted,true);
});
