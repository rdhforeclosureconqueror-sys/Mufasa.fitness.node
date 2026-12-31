"use strict";
const {createProductResearchPlanner}=require("../scout/product-research-planner");
// Internal orchestration only. The caller must bind canonical assignment/product
// and a separate batch grant. The underlying service rechecks each acquisition.
function createProductResearchRunner({plan=createProductResearchPlanner(),research,authorizeBatch,onProgress=()=>{}}={}){
 if(typeof research?.run!=="function"||typeof authorizeBatch!=="function")throw Error("product_research_configuration");
 return async function run({workId,product},identity){
  if(typeof workId!=="string"||! /^[A-Za-z0-9_.:-]{1,128}$/.test(workId))throw Error("product_research_work_invalid");
  const p=plan(product),keywords=p.queries.map(q=>q.keyword);
  if(!keywords.length||keywords.length>5||new Set(keywords).size!==keywords.length||keywords.some(k=>typeof k!=="string"||!k.trim()||k.length>80))throw Error("product_research_plan_invalid");
  const grant=()=>authorizeBatch({workId,product:p.product,keywords:[...keywords]},identity)===true;
  if(!grant())throw Error("product_research_grant_required");
  const completed=[];
  const saved=typeof research.list==="function"?await research.list(workId,identity):{records:[]};
  if(!Array.isArray(saved.records))throw Error("receipt_invalid");
  const remaining=()=>keywords.filter(k=>!completed.some(e=>e.keyword===k));
  for(const keyword of keywords){
   const prior=saved.records.find(e=>e?.receipt?.workId===workId&&e.receipt.executionAuthorized===false&&e.receipt.analystAdvanceAuthorized===false&&typeof e.result?.keyword==="string"&&e.result.keyword.toLowerCase()===keyword.toLowerCase()&&typeof e.receipt.id==="string");
   if(prior){completed.push({keyword,receiptId:prior.receipt.id});await onProgress([...completed])}
  }
  for(const keyword of remaining()){
   if(!grant())return {status:"PARTIAL",completed,remaining:remaining(),reason:"GRANT_UNAVAILABLE",executionAuthorized:false,analystAdvanceAuthorized:false};
   try{
    const entry=await research.run({workId,keyword},identity);
    if(entry?.receipt?.workId!==workId||entry.receipt.executionAuthorized!==false||entry.receipt.analystAdvanceAuthorized!==false||entry.result?.keyword!==keyword||typeof entry.receipt.id!=="string")throw Error("receipt_invalid");
    completed.push({keyword,receiptId:entry.receipt.id});completed.sort((a,b)=>keywords.indexOf(a.keyword)-keywords.indexOf(b.keyword));
    await onProgress([...completed]);
   }catch(e){
    const code=typeof e?.code==="string"&&/^tiktok_[a-z0-9_]{1,120}$/.test(e.code)?e.code:e?.message==="receipt_invalid"?"receipt_invalid":"acquisition_unknown";
    return {status:"PARTIAL",completed,remaining:remaining(),reason:"ACQUISITION_UNCONFIRMED",failureCode:code,failureStage:/^FF0[12345678]_[A-Z]+$/.test(e?.failureStage||"")?e.failureStage:"UNCLASSIFIED",executionAuthorized:false,analystAdvanceAuthorized:false};
   }
  }
  return {status:"COMPLETE",completed,remaining:[],executionAuthorized:false,analystAdvanceAuthorized:false};
 };
}
module.exports={createProductResearchRunner};
