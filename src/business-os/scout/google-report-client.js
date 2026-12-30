"use strict";
const {createGoogleAnalyticsSource,createGoogleSearchConsoleSource}=require("./google-sources");
const fail=(code,status=502)=>Object.assign(Error(code),{code,status});
const SOURCES=Object.freeze(["GA4","GOOGLE_SEARCH_CONSOLE","GOOGLE_SEARCH_CONSOLE_TIKTOK"]);
const LIMITS=Object.freeze([
 "Owned-property observations do not establish market-wide demand, purchase causality or product readiness.",
 "Recent provider reports can change; empty rows do not establish zero activity or working tracking.",
 "Reports are bounded to 100 rows. Search Console returns top rows and omits some queries.",
 "Date labels are selected in UTC; Google interprets them in the reported property timezone. The most recent day may be incomplete.",
 "No Analyst advancement, publication or spending is authorized."
]);
function createGoogleReportClient({organizationId,propertyId,siteUrl,tiktokSiteUrl,auth,fetchImpl=globalThis.fetch,clock=()=>new Date()}={}){
 const property=typeof propertyId==="string"&&/^[1-9][0-9]{0,19}$/.test(propertyId)?propertyId:null;
 let site=null;
 if(typeof siteUrl==="string"&&siteUrl.length<=300){
  if(/^sc-domain:[a-z0-9.-]+\.[a-z]{2,}$/i.test(siteUrl))site=siteUrl;
  else try{const u=new URL(siteUrl);if(u.protocol==="https:"&&!u.username&&!u.password&&!u.search&&!u.hash)site=u.href}catch{}
 }
 const tiktok=typeof tiktokSiteUrl==="string"&&/^sc-creator-profile:tiktok\.com\/[^\s?#]{1,240}$/.test(tiktokSiteUrl)?tiktokSiteUrl:null;
 const resourceFor=source=>source==="GA4"?property:source==="GOOGLE_SEARCH_CONSOLE_TIKTOK"?tiktok:site;
 function status(){return {authentication:auth.status(),sources:SOURCES.map(source=>({source,resource:resourceFor(source),status:(resourceFor(source))?"CONFIGURED_UNVERIFIED":"PROPERTY_REQUIRED"})),executionAuthorized:false}}
 async function collect(source){
  if(!SOURCES.includes(source))throw fail("google_source_invalid",400);
  const resource=resourceFor(source);if(!resource)throw fail("google_property_required",503);
  // Use a fixed, explicit UTC window; retain provider timezone separately.
  const now=clock(),end=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate())-86400000);
  const start=new Date(end.getTime()-6*86400000),window={startDate:start.toISOString().slice(0,10),endDate:end.toISOString().slice(0,10)};
  const token=await auth.getAccessToken();
  const options={organizationId,accessToken:token,authorizationVerified:true,resourceVerified:true,fetchImpl,clock};
  const dimensions=source==="GA4"?["sessionDefaultChannelGroup"]:["query"];
  const metrics=source==="GA4"?["sessions","engagedSessions","activeUsers","eventCount"]:["clicks","impressions","ctr","position"];
  const reader=source==="GA4"?createGoogleAnalyticsSource({...options,propertyId:property}):createGoogleSearchConsoleSource({...options,siteUrl:resource});
  const result=await reader.read(source==="GA4"?{dateRanges:[window],dimensions:dimensions.map(name=>({name})),metrics:metrics.map(name=>({name})),limit:"100",offset:"0"}:{...window,dimensions,rowLimit:100,startRow:0});
  if(result.status!=="READ"){
   const code=/http_(401|403|429)$/.exec(result.reason||"")?.[1];
   throw fail(code==="401"?"google_authentication_failed":code==="403"?"google_property_access_denied":code==="429"?"google_quota_limited":"google_provider_unavailable",503);
  }
  if(!Array.isArray(result.records)||result.records.length>100)throw fail("google_response_invalid");
  if(source==="GA4" && (!Number.isSafeInteger(result.providerMetadata.rowCount)||result.providerMetadata.rowCount<result.records.length||!Array.isArray(result.providerMetadata.dimensionHeaders)||!Array.isArray(result.providerMetadata.metricHeaders)))throw fail("google_response_invalid");
  if(source==="GA4" && (JSON.stringify(result.providerMetadata.dimensionHeaders.map(h=>h.name))!==JSON.stringify(dimensions)||JSON.stringify(result.providerMetadata.metricHeaders.map(h=>h.name))!==JSON.stringify(metrics)))throw fail("google_response_invalid");
  const number=(v,key)=>{if(v===null||v===undefined)return null;if(typeof v!=="number"&&typeof v!=="string"||(typeof v==="string"&&!/^\d+(?:\.\d+)?$/.test(v))||!Number.isFinite(Number(v))||Number(v)<0)throw fail("google_response_invalid");const n=Number(v);if(key==="ctr"&&n>1)throw fail("google_response_invalid");if(["sessions","engagedSessions","activeUsers","eventCount","clicks","impressions"].includes(key)&&!Number.isSafeInteger(n))throw fail("google_response_invalid");return n};
  const rows=result.records.map(r=>{
   const values=source==="GA4"?r.dimensionValues?.map(v=>v.value):r.keys;
   if(!Array.isArray(values)||values.length!==1||typeof values[0]!=="string"||values[0].length>500||/[\u0000-\u001f\u007f]/.test(values[0]))throw fail("google_response_invalid");
   if(source==="GA4"&&(!Array.isArray(r.metricValues)||r.metricValues.length!==metrics.length))throw fail("google_response_invalid");
   return {dimension:values[0],metrics:Object.fromEntries(metrics.map((key,i)=>[key,number(source==="GA4"?r.metricValues[i].value:r[key],key)]))};
  });
  const m=result.providerMetadata.metadata;
  return {source,resource,window,windowBasis:"SEVEN_DATE_LABELS_ENDING_UTC_YESTERDAY",dimensions,metrics,rows,
   collectedAt:clock().toISOString(),reportedRowCount:source==="GA4"?result.providerMetadata.rowCount:null,
   coverage:source==="GA4"?(result.providerMetadata.rowCount>rows.length?"PARTIAL":"RETURNED_REPORT"):"TOP_ROWS_ONLY",
   providerTimeZone:source==="GA4"?(typeof m?.timeZone==="string"?m.timeZone:null):"America/Los_Angeles",
   subjectToThresholding:typeof m?.subjectToThresholding==="boolean"?m.subjectToThresholding:null,
   dataLossFromOtherRow:typeof m?.dataLossFromOtherRow==="boolean"?m.dataLossFromOtherRow:null,
   evidenceRefs:result.evidenceRefs,limitations:[...LIMITS]};
 }
 return Object.freeze({status,collect});
}
module.exports={createGoogleReportClient,SOURCES,LIMITS};
