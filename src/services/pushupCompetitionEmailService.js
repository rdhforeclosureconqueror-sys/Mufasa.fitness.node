"use strict";
const crypto=require("node:crypto");
const MAX_BYTES=12*1024*1024;
const DESTINATION="rdhforeclosureconqueror@gmail.com";
async function sendPushupCompetitionEmail({userId,submissionId,claimedCount,video,mime,consent,env=process.env,fetchImpl=globalThis.fetch}){
 if(typeof userId!=="string"||!userId||userId.length>256||typeof submissionId!=="string"||!/^[a-zA-Z0-9_-]{16,80}$/.test(submissionId)||!Number.isInteger(claimedCount)||claimedCount<0||claimedCount>10000||consent!==true)throw new Error("INVALID_SUBMISSION");
 if(!Buffer.isBuffer(video)||!video.length||video.length>MAX_BYTES)throw new Error("INVALID_VIDEO_SIZE");
 const mp4=mime==="video/mp4"&&video.length>=12&&video.toString("ascii",4,8)==="ftyp";
 const webm=mime==="video/webm"&&video.length>=4&&video.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
 if(!mp4&&!webm)throw new Error("INVALID_VIDEO_FORMAT");
 const from=env.PRIVATE_SESSION_EMAIL_FROM||env.EVENT_EMAIL_FROM;
 if(!env.RESEND_API_KEY||!from)throw new Error("EMAIL_NOT_CONFIGURED");
 const key=crypto.createHash("sha256").update(JSON.stringify(["pushup",userId,submissionId])).digest("hex");
 const response=await fetchImpl("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+env.RESEND_API_KEY,"Content-Type":"application/json","Idempotency-Key":key},signal:AbortSignal.timeout(30000),body:JSON.stringify({from,to:[DESTINATION],subject:"Milele Fit — Push-Up Challenge submission",text:["Submission: "+submissionId,"Member ID: "+userId,"Claimed repetitions: "+claimedCount,"Status: UNVERIFIED","Internal email review consent: affirmed; public media permission: NOT GRANTED"].join("\n"),attachments:[{filename:"pushup-"+submissionId+(mp4?".mp4":".webm"),content:video.toString("base64")}]})});
 if(!response.ok)throw new Error("EMAIL_PROVIDER_REJECTED");
 const receipt=await response.json();if(typeof receipt.id!=="string"||!receipt.id)throw new Error("EMAIL_RECEIPT_MISSING");
 return {accepted:true,providerId:receipt.id,status:"unverified"};
}
module.exports={sendPushupCompetitionEmail,MAX_BYTES};
