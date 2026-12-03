'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),{isDeepStrictEqual}=require('node:util');
const {getBuiltinProtocol}=require('./assessmentCapture');
const ROOT=path.resolve(__dirname,'../..');
const PATHS={index:'data/rugby/master-intelligence-v1/registry-index.json',qualified:'data/rugby/master-intelligence-v1/master-qualified-registry.json',proposed:'data/rugby/master-intelligence-v1/policies/assessment-protocol-registry.json',candidates:'data/rugby/full-xv-assessments/assessment-candidates.v1.json'};
const REPO='https://github.com/rdhforeclosureconqueror-sys/Mufasa.fitness.node/blob/';
// Reviewed context-map content pins. A source revision needs reconciliation, not automatic trust.
const CONTEXT_PINS={'ACR-059':'013394b443c6eb10b70659064675429136f2467d4586d41cb35759ad0bb3eac5','ACR-716':'269464b03f108ce34edc9fbf164c5e9999189ebb5454b1f932d74ffaa4264848','ACR-737':'fe9ad8408655e953933a8187a02604057ba6b7686aee51289805a27faac67e4d','archive:M1-05':'764c00c55185ac8688abd340f16ec1b2207eab6ff8c16a4371a4872aa78b6eb0'};
const CONTEXT_LABELS={'ACR-059':'Short sprint split context','ACR-716':'Acceleration and maximal-speed distinction','ACR-737':'Measurement-method context','archive:M1-05':'Archive acceleration and split-test context'};
const canonical=value=>JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);
const hash=value=>createHash('sha256').update(value).digest('hex');
function safePath(value){return typeof value==='string'&&value.startsWith('data/rugby/')&&path.posix.normalize(value)===value&&!value.includes('\\')&&value.endsWith('.json');}
function createAssessmentSourceTrace({readFile=file=>fs.readFileSync(path.join(ROOT,file),'utf8'),commit=process.env.RENDER_GIT_COMMIT||process.env.GIT_COMMIT||null}={}){
 const revision=typeof commit==='string'&&/^[a-f0-9]{40}$/.test(commit)?commit:null;
 const reference=(file,raw)=>({path:file,artifactSha256:hash(raw),repositoryRevision:revision,url:REPO+(revision||'main')+'/'+file,revisionPinned:!!revision});
 let bundle;
 function load(){
  if(bundle)return bundle;
  try{
   const raw=Object.fromEntries(Object.entries(PATHS).map(([key,file])=>[key,readFile(file)]));
   const data=Object.fromEntries(Object.entries(raw).map(([key,text])=>[key,JSON.parse(text)]));
   if(data.index.runtime_activation!==false||data.qualified.runtime_activation!==false||data.qualified.canonical_semantics_approved!==false||data.proposed.status!=='candidate_registry_not_runtime'||data.proposed.runtime_activation!==false||data.candidates.runtimeActivation!==false||data.candidates.status!=='candidate_definitions_not_runtime')throw Error('Unsupported registry state');
   const candidate=data.candidates.protocols.filter(p=>p.id==='acceleration_10m');
   const proposed=data.proposed.protocols.filter(p=>p.protocolId==='sprint_10m');
   if(candidate.length!==1||candidate[0].version!==1||candidate[0].liveBuiltinId!=='sprint_10m'||candidate[0].domain!=='acceleration'||candidate[0].status!=='candidate'||candidate[0].origin!=='local_coaching_proposal'||proposed.length!==1||proposed[0].protocolVersion!==null||proposed[0].scoringAllowed!==false)throw Error('Unsupported source binding');
   const related=[];
   for(const id of ['ACR-059','ACR-716','ACR-737']){
    const entries=data.index.rules.filter(r=>r.rule_id===id);if(entries.length!==1)throw Error('Ambiguous source');const entry=entries[0];
    if(!safePath(entry.source_path)||!Number.isInteger(entry.source_index)||entry.source_index<0)throw Error('Invalid source pointer');
    const sourceRaw=readFile(entry.source_path),source=JSON.parse(sourceRaw),record=source.rules?.[entry.source_index];
    if(record?.rule_id!==id||hash(canonical(record))!==CONTEXT_PINS[id])throw Error('Source identity mismatch');
    related.push({id,label:CONTEXT_LABELS[id],classification:entry.classification,sourceIndex:entry.source_index,recordSha256:hash(canonical(record)),relationship:'related_context_only',appliedRule:false,...reference(entry.source_path,sourceRaw)});
   }
   const masters=data.qualified.records.filter(r=>r.key==='archive:M1-05');if(masters.length!==1)throw Error('Ambiguous master namespace');
   const master=masters[0];if(!safePath(master.source.path)||!Number.isInteger(master.source.index)||master.source.index<0)throw Error('Invalid master pointer');
   const masterRaw=readFile(master.source.path),masterSource=JSON.parse(masterRaw),masterRecord=masterSource.rules?.[master.source.index];
   if(masterRecord?.rule_id!=='M1-05'||masterRecord.rule!==master.source.wording||hash(canonical(masterRecord))!==CONTEXT_PINS[master.key])throw Error('Master source identity mismatch');
   related.push({id:master.key,label:CONTEXT_LABELS[master.key],classification:master.classification,sourceIndex:master.source.index,recordSha256:hash(canonical(masterRecord)),relationship:'related_context_only',appliedRule:false,...reference(master.source.path,masterRaw)});
   bundle={candidate:candidate[0],candidateReference:reference(PATHS.candidates,raw.candidates),proposed:{status:proposed[0].status,protocolVersion:null,registryRevision:proposed[0].registryRevision,activeInThisTrace:false,scoringAllowed:false,...reference(PATHS.proposed,raw.proposed)},related};
  }catch{bundle={unavailable:true};}
  return bundle;
 }
 return function trace(record,includeContext=true){
  const result={schemaVersion:1,evidenceId:record?.id||null,status:'not_mapped',definitionMatched:false,sourceApproval:false,independentVerification:false,scoringAuthorized:false,trainingAuthorized:false,sourceUsePromoted:false};
  const p=record?.protocol;
  if(record?.captureVersion!==1||!p)return result;
  if(p.id!=='sprint_10m'&&p.candidateId!=='acceleration_10m')return result;
  const data=load();if(data.unavailable)return {...result,status:'unavailable',reason:'Source references are unavailable; the saved assessment remains readable.'};
  const builtin=!p.candidateId&&isDeepStrictEqual(p,getBuiltinProtocol('sprint_10m'))&&record.unit==='seconds';
  const candidate=p.candidateId==='acceleration_10m'&&p.candidateVersion===data.candidate.version&&p.version===1&&p.metricId==='time'&&p.captureOnly===true&&p.criteriaApproved===false&&p.category==='physical'&&p.unit==='seconds'&&record.unit==='seconds'&&isDeepStrictEqual(p.candidateSnapshot,data.candidate);
  if(!builtin&&!candidate)return {...result,status:'definition_unmatched',reason:'The saved definition differs from the mapped local definition. Its source relationship needs review.'};
  const binding={...result,status:'context_available',definitionMatched:true,definitionKind:builtin?'builtin_capture':'registered_candidate',captureDefinitionVersion:p.version};
  if(!includeContext)return binding;
  return {...binding,candidate:{id:data.candidate.id,version:data.candidate.version,status:data.candidate.status,origin:data.candidate.origin,sourceIds:[...data.candidate.sourceIds],...data.candidateReference},proposedRegistry:structuredClone(data.proposed),relatedSources:structuredClone(data.related),notice:'Current repository cross-reference only. Related material does not prove this result used a validated research procedure or an applied recovered rule. Capture-definition matching is not independent verification.'};
 };
}
const assessmentSourceTrace=createAssessmentSourceTrace();
function assessmentSourceContext(records){
 const bindings=records.map(record=>assessmentSourceTrace(record,false));
 const index=bindings.findIndex(binding=>binding.status==='context_available');let context=null;
 if(index!==-1){const full=assessmentSourceTrace(records[index]);context={candidate:full.candidate,proposedRegistry:full.proposedRegistry,relatedSources:full.relatedSources,notice:full.notice};}
 return {schemaVersion:1,records:bindings,context};
}
module.exports={assessmentSourceTrace,createAssessmentSourceTrace,assessmentSourceContext};
