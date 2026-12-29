"use strict";
// Content Posting Login Kit contract. Separate from Business MCP research OAuth.
const crypto=require("node:crypto");
const fail=()=>{throw Error("invalid_tiktok_publish_oauth");};
function redirect(value){
  if(typeof value!=="string"||value.length>=512) return fail();
  let u;try{u=new URL(value);}catch{return fail();}
  if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash||u.href!==value)return fail();
  return value;
}
function state(){return crypto.randomBytes(32).toString("base64url");}
function validState(s){return typeof s==="string"&&/^[A-Za-z0-9_-]{43}$/.test(s);}
function authorizationUrl({clientKey,redirectUri,csrfState}){
  if(typeof clientKey!=="string"||!clientKey||clientKey.length>256||!validState(csrfState))return fail();
  const u=new URL("https://www.tiktok.com/v2/auth/authorize/");
  u.search=new URLSearchParams({client_key:clientKey,response_type:"code",scope:"video.publish",
    redirect_uri:redirect(redirectUri),state:csrfState,disable_auto_auth:"1"}).toString();
  return u.href;
}
// Caller must bind state to the authenticated session, expire it and consume it once.
function callbackCode(params,expected){
  if(!(params instanceof URLSearchParams)||!validState(expected)||params.getAll("state").length!==1||
    params.getAll("code").length!==1||params.has("error"))return fail();
  const actual=params.get("state"),code=params.get("code");
  if(!validState(actual)||!crypto.timingSafeEqual(Buffer.from(actual),Buffer.from(expected))||
    !code||code.length>4096)return fail();
  return code;
}
// Server only. Never send this form or its secret to a browser or log it.
function exchangeForm({clientKey,clientSecret,redirectUri,code}){
  for(const v of [clientKey,clientSecret,code])if(typeof v!=="string"||!v||v.length>4096)return fail();
  return new URLSearchParams({client_key:clientKey,client_secret:clientSecret,
    redirect_uri:redirect(redirectUri),code,grant_type:"authorization_code"});
}
module.exports={state,authorizationUrl,callbackCode,exchangeForm};
