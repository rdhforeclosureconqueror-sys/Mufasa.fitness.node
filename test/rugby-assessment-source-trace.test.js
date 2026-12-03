'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {createAssessmentSourceTrace}=require('../src/rugby/assessmentSourceTrace'),{getBuiltinProtocol}=require('../src/rugby/assessmentCapture'),fullXv=require('../src/rugby/fullXvCapture');
const root=path.join(__dirname,'..'),read=file=>fs.readFileSync(path.join(root,file),'utf8');
const record=()=>({id:'saved-sprint',captureVersion:1,protocol:getBuiltinProtocol('sprint_10m'),unit:'seconds',value:2.1,setupNotes:'Private athlete notes',assessorId:'private-coach'});
test('actual source pointers resolve qualified context with content identities and conservative authority',()=>{
 const revision='a'.repeat(40),r=record(),before=structuredClone(r),project=createAssessmentSourceTrace({commit:revision}),trace=project(r);
 assert.equal(trace.status,'context_available');assert.deepEqual(trace.relatedSources.map(s=>s.id),['ACR-059','ACR-716','ACR-737','archive:M1-05']);
 for(const source of trace.relatedSources){assert.equal(source.appliedRule,false);assert.equal(source.repositoryRevision,revision);assert.match(source.url,new RegExp('/blob/'+revision+'/data/rugby/'));assert.equal(source.artifactSha256,createHash('sha256').update(read(source.path)).digest('hex'));assert.match(source.recordSha256,/^[a-f0-9]{64}$/);}
 assert.equal(trace.proposedRegistry.protocolVersion,null);assert.equal(trace.candidate.id,'acceleration_10m');
 for(const key of ['sourceApproval','independentVerification','scoringAuthorized','trainingAuthorized','sourceUsePromoted'])assert.equal(trace[key],false);
 assert.deepEqual(r,before);for(const privateText of ['Private athlete notes','private-coach','plain_language_rule','trigger_conditions'])assert.equal(JSON.stringify(trace).includes(privateText),false);
 trace.relatedSources[0].id='mutated';assert.equal(project(r).relatedSources[0].id,'ACR-059');
});
test('unknown revisions, unrelated names and legacy records cannot inherit the sprint source mapping',()=>{
 const trace=createAssessmentSourceTrace();assert.equal(trace({...record(),protocol:{...getBuiltinProtocol('sprint_10m'),version:999}}).status,'definition_unmatched');
 assert.equal(trace({...record(),protocol:{...getBuiltinProtocol('sprint_10m'),setup:'Different capture definition'}}).status,'definition_unmatched');
 assert.equal(trace({...record(),protocol:{...getBuiltinProtocol('sprint_10m'),id:'custom-sprint'}}).status,'not_mapped');
 assert.equal(trace({...record(),captureVersion:undefined}).status,'not_mapped');assert.equal(trace({...record(),unit:'m'}).status,'definition_unmatched');
 assert.equal(trace(record()).candidate.revisionPinned,false);assert.match(trace(record()).candidate.url,/\/blob\/main\//);
 const clone=getBuiltinProtocol('sprint_10m');clone.name='changed';assert.equal(getBuiltinProtocol('sprint_10m').name,'10 m sprint');
});
test('candidate capture requires exact immutable candidate snapshot, metric and local revision',()=>{
 const p={id:'registered-candidate',version:1,...fullXv.binding('acceleration_10m','Local session notes','coach','2026-12-03T00:00:00.000Z')},trace=createAssessmentSourceTrace();
 assert.equal(trace({...record(),protocol:p}).definitionKind,'registered_candidate');
 for(const patch of [{candidateVersion:999},{version:999},{metricId:'distance'},{criteriaApproved:true},{captureOnly:false},{candidateSnapshot:{...p.candidateSnapshot,domain:'conditioning'}}])assert.equal(trace({...record(),protocol:{...p,...patch}}).status,'definition_unmatched');
});
test('missing, ambiguous, unsafe or mismatched source pointers degrade metadata without inventing authority',()=>{
 const indexPath='data/rugby/master-intelligence-v1/registry-index.json',qualifiedPath='data/rugby/master-intelligence-v1/master-qualified-registry.json';
 const cases=[
  (file,d)=>{if(file===indexPath)d.rules.find(r=>r.rule_id==='ACR-059').source_index=0;},
  (file,d)=>{if(file===indexPath)d.rules.push({...d.rules.find(r=>r.rule_id==='ACR-059')});},
  (file,d)=>{if(file===indexPath)d.rules.find(r=>r.rule_id==='ACR-059').source_path='../../private.json';},
  (file,d)=>{if(file===qualifiedPath)d.records=d.records.filter(r=>r.key!=='archive:M1-05');},
  (file,d)=>{if(file===indexPath)d.runtime_activation=true;},
  (file,d)=>{if(file.endsWith('acr-048-077.json'))d.rules[11].plain_language_rule='Changed semantics under the same ID';}
 ];
 for(const change of cases){let unsafeRead=false;const trace=createAssessmentSourceTrace({readFile:file=>{if(file.includes('..')){unsafeRead=true;throw Error('unsafe');}const data=JSON.parse(read(file));change(file,data);return JSON.stringify(data);}});const result=trace(record());assert.equal(result.status,'unavailable');assert.equal(result.sourceApproval,false);assert.equal(result.relatedSources,undefined);assert.equal(unsafeRead,false);}
 assert.equal(createAssessmentSourceTrace({readFile:()=>{throw Error('missing');}})(record()).status,'unavailable');
});

test('a large review shares one source context rather than duplicating source documents per result',()=>{
 const {assessmentSourceContext}=require('../src/rugby/assessmentSourceTrace');const rows=Array.from({length:100},(_,i)=>({...record(),id:'record-'+i}));const context=assessmentSourceContext(rows);
 assert.equal(context.records.length,100);assert.equal(context.context.relatedSources.length,4);assert.ok(context.records.every(r=>r.relatedSources===undefined));
 const full=createAssessmentSourceTrace(),sharedBytes=Buffer.byteLength(JSON.stringify(context)),repeatedBytes=Buffer.byteLength(JSON.stringify(rows.map(row=>full(row))));assert.ok(sharedBytes<repeatedBytes/3,{sharedBytes,repeatedBytes});
});
