"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const c=require("../src/business-os/scout/tiktok-social-contract");
const {createTikTokResearchClient}=require("../src/business-os/scout/tiktok-social-research-client");
const tool=(name,properties,required=Object.keys(properties),readOnlyHint=true)=>({name,annotations:{readOnlyHint},inputSchema:{type:"object",properties,required}});
const account=tool("account_user_get",{fields:{type:"array",items:{type:"string",enum:["username","followers_count"]}}});
const hashtags=tool("account_user_hashtag_suggestion_get",{keyword:{type:"string",maxLength:80}});
const write=tool("account_user_comment_create",{keyword:{type:"string"}});
const wrapped=(data,code=0)=>({content:[{type:"text",text:JSON.stringify({request_id:"provider-123",code,data})}]});
function setup({catalog=[account,hashtags,write],profile={username:"milelefit",followers_count:282},suggestions=[{name:"pushupchallenge",post_count:0,view_count:42},{name:"calisthenics"}],override}={}){
 const calls=[];
 const client=createTikTokResearchClient({fetchImpl:async(url,opts)=>{
  const req=JSON.parse(opts.body);calls.push({url,opts,req});
  const result=req.method==="tools/list"?{tools:catalog}:req.params.name==="account_user_get"?wrapped(profile):wrapped({suggestions});
  const payload={jsonrpc:"2.0",id:req.id,result};
  return override?override(payload,req):new Response(JSON.stringify(payload),{headers:{"content-type":"application/json"}});
 }});
 return {client,calls};
}
test("verified account and hashtag lookup use only pinned research methods and preserve unknown vs zero",async()=>{
 const {client,calls}=setup();
 const result=await client.researchHashtags("fake-token","milelefit","push ups");
 assert.deepEqual(result.account,{username:"milelefit",followers:282,requestId:"provider-123"});
 assert.deepEqual(result.suggestions,[{name:"pushupchallenge",postCount:0,viewCount:42},{name:"calisthenics",postCount:null,viewCount:null}]);
 assert.equal(result.executionAuthorized,false);
 assert.deepEqual(calls.map(x=>x.req.method),["tools/list","tools/call","tools/call"]);
 assert.deepEqual(calls[1].req.params,{name:"account_user_get",arguments:{fields:["username","followers_count"]}});
 assert.deepEqual(calls[2].req.params,{name:"account_user_hashtag_suggestion_get",arguments:{keyword:"push ups"}});
 for(const x of calls){assert.equal(x.url,c.RESOURCE);assert.equal(x.opts.redirect,"error");assert.equal(x.opts.headers.Authorization,"Bearer fake-token")}
 assert.deepEqual(Object.keys(client),["verifyAccount","researchHashtags"]);
});
test("wrong or missing handle stops research before hashtag call",async()=>{
 for(const profile of [{username:"anotheraccount"},{}]){
  const {client,calls}=setup({profile});
  await assert.rejects(client.researchHashtags("fake-token","milelefit","push ups"),/account_mismatch/);
  assert.equal(calls.length,2);
 }
});
test("schema drift, duplicate and paginated catalogs fail closed",async()=>{
 for(const catalog of [
  [tool("account_user_get",{fields:{type:"array",items:{type:"string"}},business_id:{type:"string"}}),hashtags],
  [account,account,hashtags],
  [account,{...hashtags,annotations:{readOnlyHint:false}}],
  [account,tool("account_user_hashtag_suggestion_get",{keyword:{type:"string",maxLength:2}})]
 ]){
  const {client,calls}=setup({catalog});
  await assert.rejects(client.researchHashtags("fake-token","milelefit","push ups"),/schema_unsupported|catalog_unsupported/);
  assert.ok(calls.length<=2);
 }
 const {client}=setup({override:p=>new Response(JSON.stringify({...p,result:{...p.result,nextCursor:"next"}}),{headers:{"content-type":"application/json"}})});
 await assert.rejects(client.verifyAccount("fake-token","milelefit"),/catalog_unsupported/);
});
test("supports string-encoded fields when explicitly discovered",async()=>{
 const {client,calls}=setup({catalog:[tool("account_user_get",{fields:{type:"string"}}),hashtags]});
 await client.verifyAccount("fake-token","milelefit");
 assert.equal(calls[1].req.params.arguments.fields,'["username","followers_count"]');
});
test("rejects wrong RPC IDs, provider error codes, malformed body and non-JSON content",async()=>{
 const json=x=>new Response(JSON.stringify(x),{headers:{"content-type":"application/json"}});
 for(const [override,error] of [
  [p=>json({...p,id:"incorrect"}),/rpc_error/],
  [(p,req)=>json(req.method==="tools/call"?{...p,result:wrapped({},401)}:p),/tool_error/],
  [(p,req)=>json(req.method==="tools/call"?{...p,result:{content:[{type:"text",text:"invalid"}]}}:p),/tool_error/],
  [()=>new Response("data: {}",{headers:{"content-type":"text/event-stream"}}),/response_type/],
  [()=>new Response("{}",{status:429}),/http_429/]
 ]){
  const {client}=setup({override});
  await assert.rejects(client.verifyAccount("fake-token","milelefit"),error);
 }
});
test("response limits, timeout, input validation and error redaction",async()=>{
 const oversized=createTikTokResearchClient({maxBytes:16,fetchImpl:async()=>new Response('{"oversized":"123456789012345"}',{headers:{"content-type":"application/json"}})});
 await assert.rejects(oversized.verifyAccount("fake-token","milelefit"),/response_size/);
 const timed=createTikTokResearchClient({timeoutMs:5,fetchImpl:async(url,{signal})=>new Promise((resolve,reject)=>signal.addEventListener("abort",()=>reject(Error("private")),{once:true}))});
 await assert.rejects(timed.verifyAccount("fake-token","milelefit"),/research_timeout/);
 const redacted=createTikTokResearchClient({fetchImpl:async()=>{throw Error("private token")}});
 await assert.rejects(redacted.verifyAccount("fake-token","milelefit"),e=>e.message==="tiktok_research_transport_error");
 const {client,calls}=setup();
 await assert.rejects(client.researchHashtags("fake-token","milelefit","bad\nkeyword"),/keyword_invalid/);
 await assert.rejects(client.verifyAccount("fake-token","@milelefit"),/expected_account_invalid/);
 assert.equal(calls.length,0);
});

test("provider rejection and response shape distinguish account and hashtag failures without exposing message",async()=>{
 const json=x=>new Response(JSON.stringify(x),{headers:{"content-type":"application/json"}});
 const cases=[
  ["account_user_get",{...wrapped({},401),isError:true},"tiktok_research_tool_error_account_provider_401"],
  ["account_user_hashtag_suggestion_get",{content:[{type:"text",text:JSON.stringify({code:40002,message:"private provider message"})}],isError:true},"tiktok_research_tool_error_hashtags_provider_40002"],
  ["account_user_hashtag_suggestion_get",{isError:true,content:[{type:"text",text:"private provider message"}]},"tiktok_research_tool_error_hashtags_mcp_rejected"],
  ["account_user_hashtag_suggestion_get",wrapped({unexpected:[]}),"tiktok_research_tool_error_hashtags_suggestions_shape"],
  ["account_user_hashtag_suggestion_get",wrapped({suggestions:[{name:""}]}),"tiktok_research_tool_error_hashtags_item_shape"]
 ];
 for(const [name,result,code] of cases){
  const {client}=setup({override:(p,req)=>json(req.params.name===name?{...p,result}:p)});
  await assert.rejects(client.researchHashtags("fake-token","milelefit","pushups"),e=>e.code===code&&e.message===code);
 }
});
