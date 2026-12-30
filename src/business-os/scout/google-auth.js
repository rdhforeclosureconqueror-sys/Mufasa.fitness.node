"use strict";
const fs = require("node:fs");
const { JWT } = require("google-auth-library");
const { SEARCH_SCOPE, ANALYTICS_SCOPE } = require("./google-sources");
const fail = code => Object.assign(Error(code), {code, status:503});
// Accept only a service-account key file. Do not use ambient credentials or
// credential-controlled token endpoints. Nothing secret is returned by status().
function createGoogleScoutAuth({credentialsFile, createClient = options => new JWT(options)} = {}) {
 let client;
 function load() {
  if (client) return client;
  try {
   if (!credentialsFile || !require("node:path").isAbsolute(credentialsFile)) throw Error();
   const st=fs.lstatSync(credentialsFile);
   if (!st.isFile() || st.size>32768) throw Error();
   const c=JSON.parse(fs.readFileSync(credentialsFile,"utf8"));
   if(c.type!=="service_account" || !/^[^\s@]+@[^\s@]+\.iam\.gserviceaccount\.com$/.test(c.client_email) ||
    typeof c.private_key!=="string" || !c.private_key.startsWith("-----BEGIN PRIVATE KEY-----")) throw Error();
   client=createClient({email:c.client_email,key:c.private_key,scopes:[SEARCH_SCOPE,ANALYTICS_SCOPE],
    transporterOptions:{timeout:10000,retry:false}});
   return client;
  } catch {throw fail("google_credentials_required");}
 }
 function status(){try{load();return "CONFIGURED_UNVERIFIED"}catch{return "CREDENTIALS_REQUIRED"}}
 async function getAccessToken(){
  const auth=load();let timer;
  try {
   const r=await Promise.race([auth.getAccessToken(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error()),12000)})]);
   if(typeof r?.token!=="string" || !r.token || /\s/.test(r.token)) throw Error();
   return r.token;
  } catch {throw fail("google_authentication_failed");}
  finally{clearTimeout(timer)}
 }
 return Object.freeze({status,getAccessToken});
}
module.exports={createGoogleScoutAuth};
