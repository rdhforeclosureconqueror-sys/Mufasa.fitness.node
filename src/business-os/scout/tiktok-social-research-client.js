"use strict";
// First bounded vertical slice of TikTok's documented JSON-RPC interface.
// The caller must supply the owner-scoped credential from the server-side vault.
// No arbitrary tool invocation, URL, model-supplied arguments or write methods.
const crypto=require("node:crypto");
const c=require("./tiktok-social-contract");
const fail=code=>Object.assign(Error(code),{code});
const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const own=(o,k)=>Object.hasOwn(o,k);
const token=x=>typeof x==="string"&&x.length>0&&x.length<=4096&&!/\s/.test(x);
const handle=x=>typeof x==="string"&&/^[a-zA-Z0-9_.]{1,24}$/.test(x);
const count=x=>Number.isSafeInteger(x)&&x>=0?x:null;
function createTikTokResearchClient({fetchImpl=globalThis.fetch,timeoutMs=8000,maxBytes=1048576}={}){
 if(typeof fetchImpl!=="function"||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>30000||
    !Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>2097152)throw fail("tiktok_research_config");
 async function rpc(accessToken,method,params){
  if(!token(accessToken))throw fail("tiktok_research_token_invalid");
  const id=crypto.randomUUID(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
  let response;
  try{
   response=await fetchImpl(c.RESOURCE,{method:"POST",redirect:"error",signal:controller.signal,
    headers:{Authorization:"Bearer "+accessToken,"Content-Type":"application/json",Accept:"application/json"},
    body:JSON.stringify({jsonrpc:"2.0",id,method,params})});
   if(!response.ok)throw fail("tiktok_research_http_"+response.status);
   if(!/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type")||""))throw fail("tiktok_research_response_type");
   const len=response.headers.get("content-length");
   if(len!==null&&(!/^\d+$/.test(len)||Number(len)>maxBytes))throw fail("tiktok_research_response_size");
   const reader=response.body?.getReader();if(!reader)throw fail("tiktok_research_response_type");
   const chunks=[];let size=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes)throw fail("tiktok_research_response_size");chunks.push(Buffer.from(value));}}
   finally{try{await reader.cancel()}catch{}reader.releaseLock()}
   let data;try{data=JSON.parse(Buffer.concat(chunks).toString("utf8"))}catch{throw fail("tiktok_research_invalid_json")}
   if(!object(data)||data.jsonrpc!=="2.0"||data.id!==id||own(data,"error")||!object(data.result))throw fail("tiktok_research_rpc_error");
   return data.result;
  }catch(e){if(controller.signal.aborted)throw fail("tiktok_research_timeout");
   if(/^tiktok_research_(?:http_\d{3}|response_type|response_size|invalid_json|rpc_error)$/.test(e?.code||""))throw fail(e.code);
   throw fail("tiktok_research_transport_error");
  }finally{clearTimeout(timer);try{if(response?.body&&!response.body.locked)await response.body.cancel()}catch{}}
 }
 async function discover(accessToken){
  const r=await rpc(accessToken,"tools/list",{});
  if(!Array.isArray(r.tools)||r.tools.length>200||r.nextCursor)throw fail("tiktok_research_catalog_unsupported");
  const approved=c.approvedToolNames(r.tools);
  return approved.map(name=>{
   const matches=r.tools.filter(t=>t?.name===name);
   if(matches.length!==1)throw fail("tiktok_research_catalog_unsupported");
   return {name,schema:matches[0].inputSchema};
  });
 }
 // Only the known, narrowly bounded argument shapes are built locally.
 // Fail closed on required arguments or schema constructs not yet qualified.
 function checkedArgs(catalog,name,values){
  const s=catalog.find(t=>t.name===name)?.schema;
  if(!object(s)||s.type!=="object"||!object(s.properties)||
     ["allOf","anyOf","oneOf","not","if","$ref","dependentRequired","dependentSchemas","patternProperties"].some(k=>own(s,k))||
     (own(s,"required")&&(!Array.isArray(s.required)||s.required.some(k=>typeof k!=="string"||!own(values,k)))))
    throw fail("tiktok_research_schema_unsupported");
  for(const [k,v] of Object.entries(values)){
   const p=s.properties[k];
   if(!object(p)||["allOf","anyOf","oneOf","not","$ref","if","const"].some(k=>own(p,k)))throw fail("tiktok_research_schema_unsupported");
   if(typeof v==="string"){
    if(p.type!=="string"||p.pattern||p.format||
      (p.minLength!==undefined&&v.length<p.minLength)||(p.maxLength!==undefined&&v.length>p.maxLength)||
      (p.enum!==undefined&&(!Array.isArray(p.enum)||!p.enum.includes(v))))throw fail("tiktok_research_schema_unsupported");
   }else if(Array.isArray(v)){
    if(p.type!=="array"||p.items?.type!=="string"||p.items.pattern||p.items.format||
      Object.keys(p.items).some(k=>!["type","enum","description","title","default","examples"].includes(k))||
      (p.minItems!==undefined&&v.length<p.minItems)||(p.maxItems!==undefined&&v.length>p.maxItems)||
      (p.items.enum!==undefined&&(!Array.isArray(p.items.enum)||v.some(x=>!p.items.enum.includes(x)))))throw fail("tiktok_research_schema_unsupported");
   }else throw fail("tiktok_research_schema_unsupported");
  }
  return values;
 }
 async function call(accessToken,catalog,name,args){
  const values=checkedArgs(catalog,name,args),r=await rpc(accessToken,"tools/call",{name,arguments:values});
  const stage=name==="account_user_get"?"account":"hashtags";
  const reject=reason=>{throw fail("tiktok_research_tool_error_"+stage+"_"+reason)};
  // Keep provider messages and raw content out of logs/UI; only a bounded
  // numeric error code or a locally defined shape classification may escape.
  if(!Array.isArray(r.content)||r.content.length!==1||r.content[0]?.type!=="text"||
    typeof r.content[0].text!=="string")reject(r.isError===true?"mcp_rejected":"content_shape");
  let body;try{body=JSON.parse(r.content[0].text)}catch{reject(r.isError===true?"mcp_rejected":"invalid_json")}
  if(!object(body))reject("body_shape");
  if(Number.isSafeInteger(body.code)&&body.code!==0&&Math.abs(body.code)<=999999999)
   reject("provider_"+(body.code<0?"negative_"+Math.abs(body.code):body.code));
  if(r.isError===true)reject("mcp_rejected");
  if(body.code!==0)reject("code_shape");
  if(!object(body.data))reject("data_shape");
  if(typeof body.request_id!=="string"||!/^[A-Za-z0-9_.:-]{1,128}$/.test(body.request_id))reject("request_id_shape");
  return {requestId:body.request_id,data:body.data};
 }
 async function verify(accessToken,expectedHandle){
  if(!handle(expectedHandle))throw fail("tiktok_research_expected_account_invalid");
  const catalog=await discover(accessToken);
  const schema=catalog.find(t=>t.name==="account_user_get")?.schema;
  if(!schema)throw fail("tiktok_research_schema_unsupported");
  // Standard MCP may infer the account from the access token. Do not invent
  // a business_id if the provider requires one; live qualification must resolve it.
  const fields=["username","followers_count"];
  const args=schema.properties?.fields?.type==="string"?{fields:JSON.stringify(fields)}:{fields};
  const r=await call(accessToken,catalog,"account_user_get",args);
  if(!handle(r.data.username)||r.data.username.toLowerCase()!==expectedHandle.toLowerCase())throw fail("tiktok_research_account_mismatch");
  return {catalog,account:{username:r.data.username,followers:count(r.data.followers_count),requestId:r.requestId}};
 }
 async function verifyAccount(accessToken,expectedHandle){return (await verify(accessToken,expectedHandle)).account}
 async function researchHashtags(accessToken,expectedHandle,keyword){
  if(typeof keyword!=="string"||keyword.trim()!==keyword||keyword.length<1||keyword.length>80||/[\u0000-\u001f\u007f]/.test(keyword))throw fail("tiktok_research_keyword_invalid");
  let verified;try{verified=await verify(accessToken,expectedHandle)}catch(e){if(e&&typeof e==="object")e.failureStage="FF04_ACCOUNT";throw e}
  const {catalog,account}=verified;
  const r=await call(accessToken,catalog,"account_user_hashtag_suggestion_get",{keyword});
  if(!Array.isArray(r.data.suggestions)||r.data.suggestions.length>100)throw fail("tiktok_research_tool_error_hashtags_suggestions_shape");
  const suggestions=r.data.suggestions.map(s=>{
   if(!object(s)||typeof s.name!=="string"||s.name.length<1||s.name.length>100||/[\u0000-\u001f\u007f]/.test(s.name))throw fail("tiktok_research_tool_error_hashtags_item_shape");
   return {name:s.name,postCount:count(s.post_count),viewCount:count(s.view_count)};
  });
  return {account,keyword,suggestions,requestId:r.requestId,
   limitations:["Provider recommendations are not a verified trend ranking or evidence of purchase intent.","Missing or invalid counts are unknown, not zero."],executionAuthorized:false};
 }
 return Object.freeze({verifyAccount,researchHashtags});
}
module.exports={createTikTokResearchClient};
