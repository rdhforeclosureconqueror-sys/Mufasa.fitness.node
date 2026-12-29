"use strict";
// Bounded HTTPS JSON transport for OAuth metadata and token operations.
// No automatic redirects or retry of credential exchanges. No arbitrary URLs.
const c=require("./tiktok-social-contract");
const paths=new Set([c.RESOURCE_METADATA,c.AUTH_METADATA,c.AUTH_METADATA.replace(/\/$/,"")]);
const fail=code=>Object.assign(new Error(code),{code});
function createOAuthTransport({fetchImpl=globalThis.fetch,timeoutMs=8000,maxBytes=262144}={}){
 if(typeof fetchImpl!=="function"||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>30000||
    !Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>1048576)throw fail("invalid_tiktok_transport_config");
 async function request(url,method,body,contentType){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{
   const response=await fetchImpl(url,{method,redirect:"error",signal:controller.signal,
     headers:{Accept:"application/json",...(contentType?{"Content-Type":contentType}:{})},...(body!==undefined?{body}:{})});
   if(!response.ok)throw fail("tiktok_http_"+response.status);
   if(!/^application\/(?:json|[^;]+\+json)(?:\s*;|$)/i.test(response.headers.get("content-type")||""))throw fail("tiktok_response_type");
   const len=response.headers.get("content-length");
   if(len!==null&&(!/^\d+$/.test(len)||Number(len)>maxBytes))throw fail("tiktok_response_size");
   const reader=response.body?.getReader();if(!reader)throw fail("tiktok_response_body");
   const chunks=[];let size=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;
     size+=value.byteLength;if(size>maxBytes)throw fail("tiktok_response_size");chunks.push(Buffer.from(value));}}
   finally{try{await reader.cancel()}catch{}reader.releaseLock()}
   let data;try{data=JSON.parse(Buffer.concat(chunks).toString("utf8"))}catch{throw fail("tiktok_invalid_json")}
   if(!data||typeof data!=="object"||Array.isArray(data))throw fail("tiktok_invalid_json");
   return data;
  }catch(e){if(controller.signal.aborted)throw fail("tiktok_timeout");
   if(typeof e?.code==="string"&&/^tiktok_(?:http_\d{3}|response_type|response_size|response_body|invalid_json)$/.test(e.code))throw fail(e.code);
   throw fail("tiktok_transport_error");
  }finally{clearTimeout(timer)}
 }
 async function metadata(url){if(!paths.has(url))throw fail("tiktok_endpoint_denied");return request(url,"GET")}
 async function register(meta,redirectUri){return request(c.checkAuthorizationMetadata(meta).registration,"POST",JSON.stringify(c.registrationBody(redirectUri)),"application/json")}
 async function exchange(meta,form){if(!(form instanceof URLSearchParams)||!["authorization_code","refresh_token"].includes(form.get("grant_type")))throw fail("tiktok_invalid_form");return request(c.checkAuthorizationMetadata(meta).token,"POST",form.toString(),"application/x-www-form-urlencoded")}
 async function revoke(meta,form){if(!(form instanceof URLSearchParams)||!["access_token","refresh_token"].includes(form.get("token_type_hint")))throw fail("tiktok_invalid_form");return request(c.checkAuthorizationMetadata(meta).revocation,"POST",form.toString(),"application/x-www-form-urlencoded")}
 return Object.freeze({metadata,register,exchange,revoke});
}
module.exports={createOAuthTransport};
