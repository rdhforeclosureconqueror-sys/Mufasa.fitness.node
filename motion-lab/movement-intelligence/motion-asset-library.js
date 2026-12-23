'use strict';
const {validateMotionAsset}=require('./motion-asset');
const {validateTimeline}=require('./rep-timeline');
const MAX_BYTES=16*1024*1024,MAX_ASSETS=20;
const token=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
function validateEntry(entry){
 if(entry?.schemaVersion!==1||!token(entry.id)||typeof entry.name!=='string'||!entry.name.trim()||entry.name.length>100||
 !Number.isSafeInteger(entry.createdAt)||entry.createdAt<0||entry.approval!=='experimental_only')throw Error('invalid_asset_entry');
 const asset=validateMotionAsset(entry.asset);
 // Null means no qualified timeline evidence, never full coverage.
 if(entry.ranges!==null){
  if(!Array.isArray(entry.ranges)||!entry.ranges.length||entry.ranges.length>12001)throw Error('invalid_asset_ranges');
  let previous=-1;
  for(const r of entry.ranges){
   if(!Number.isSafeInteger(r?.startMs)||!Number.isSafeInteger(r.endMs)||r.startMs<=previous||r.endMs<r.startMs||r.endMs>asset.durationMs)throw Error('invalid_asset_range');
   previous=r.endMs;
  }
 }
 if(entry.repTimeline!==undefined&&entry.repTimeline!==null){
  if(asset.scope!=='recorded-attempt')throw Error('rep_timeline_requires_attempt');
  validateTimeline(entry.repTimeline,asset.durationMs);
 }
 return entry;
}
function encodeEntry(entry){
 validateEntry(entry);
 // Explicit projection prevents storing video, landmarks, arbitrary metadata or approval flags.
 const a=entry.asset;
 const clean={schemaVersion:1,id:entry.id,name:entry.name.trim(),createdAt:entry.createdAt,approval:'experimental_only',
 asset:{schemaVersion:1,kind:a.kind,recordingId:a.recordingId,rigCalibrationId:a.rigCalibrationId,scope:a.scope,coordinateSpace:a.coordinateSpace,durationMs:a.durationMs,
 tracks:a.tracks.map(t=>({bone:t.bone,property:t.property,timesMs:t.timesMs,values:t.values})),animationEligible:false,officialScoring:false},
 ranges:entry.ranges===null?null:entry.ranges.map(r=>({startMs:r.startMs,endMs:r.endMs}))};
 if(entry.repTimeline!==undefined)clean.repTimeline=entry.repTimeline===null?null:validateTimeline(entry.repTimeline,a.durationMs);
 const json=JSON.stringify(clean);
 if(new TextEncoder().encode(json).length>MAX_BYTES)throw Error('asset_too_large');
 return json;
}
function decodeEntry(json){
 if(typeof json!=='string'||json.length>MAX_BYTES||new TextEncoder().encode(json).length>MAX_BYTES)throw Error('asset_too_large');
 return JSON.parse(encodeEntry(JSON.parse(json)));
}
function replayPosition(entry,elapsedMs){
 validateEntry(entry);
 if(!Number.isFinite(elapsedMs))throw Error('invalid_replay_time');
 const elapsed=Math.max(0,Math.min(entry.asset.durationMs,elapsedMs));
 if(entry.ranges===null)return {elapsedMs:elapsed,poseMs:elapsed,coverage:'unqualified'};
 const range=entry.ranges.find(r=>elapsed>=r.startMs&&elapsed<=r.endMs);
 if(range)return {elapsedMs:elapsed,poseMs:elapsed,coverage:'qualified'};
 const previous=entry.ranges.filter(r=>r.endMs<elapsed).at(-1);
 return {elapsedMs:elapsed,poseMs:previous?.endMs??entry.ranges[0].startMs,coverage:'gap'};
}
function createLibrary(indexedDB){
 let opening;
 function open(){
  if(!opening)opening=new Promise((resolve,reject)=>{
   const req=indexedDB.open('milelefit-private-mi-motion-assets-v1',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('assets',{keyPath:'id'});
   req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();opening=null;};resolve(db);};
   req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('asset_library_blocked'));
  }).catch(e=>{opening=null;throw e;});
  return opening;
 }
 async function tx(mode,work){
  const db=await open();
  return new Promise((resolve,reject)=>{
   const transaction=db.transaction('assets',mode),store=transaction.objectStore('assets');let value,problem;
   const done=v=>{value=v;},fail=e=>{problem=e;try{transaction.abort();}catch(_){reject(e);}};
   transaction.oncomplete=()=>resolve(value);transaction.onabort=()=>reject(problem||transaction.error||Error('asset_transaction_aborted'));
   try{work(store,done,fail);}catch(e){fail(e);}
  });
 }
 async function save(entry){
  const json=encodeEntry(entry),id=entry.id;
  return tx('readwrite',(store,done,fail)=>{
   const existing=store.get(id);existing.onsuccess=()=>{
    if(existing.result){if(existing.result.json!==json)fail(Error('asset_identity_conflict'));else done(id);return;}
    const count=store.count();count.onsuccess=()=>{
     if(count.result>=MAX_ASSETS){fail(Error('asset_library_full'));return;}
     const add=store.add({id,json,name:entry.name.trim(),createdAt:entry.createdAt,durationMs:entry.asset.durationMs});add.onsuccess=()=>done(id);
    };
   };
  });
 }
 async function load(id){
  if(!token(id))throw Error('invalid_asset_id');
  const row=await tx('readonly',(store,done)=>{const req=store.get(id);req.onsuccess=()=>done(req.result);});
  if(!row)throw Error('asset_missing');return decodeEntry(row.json);
 }
 async function list(){
  return tx('readonly',(store,done)=>{const req=store.openCursor(),rows=[];req.onsuccess=()=>{const c=req.result;if(!c){done(rows.sort((a,b)=>b.createdAt-a.createdAt));return;}const {id,name,createdAt,durationMs}=c.value;rows.push({id,name,createdAt,durationMs});c.continue();};});
 }
 async function remove(id){
  if(!token(id))throw Error('invalid_asset_id');
  return tx('readwrite',(store,done)=>{const req=store.delete(id);req.onsuccess=()=>done();});
 }
 return Object.freeze({save,load,list,remove});
}
module.exports=Object.freeze({encodeEntry,decodeEntry,replayPosition,createLibrary});
