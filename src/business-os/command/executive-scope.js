"use strict";
// Read-only projection: this is not a scheduler, permission check or enterprise audit.
const priorityRank={CRITICAL:0,HIGH:1,MEDIUM:2,NORMAL:2,LOW:3};
const terminal=new Set(["COMPLETE","COMPLETED","CANCELLED","CANCELED","ARCHIVED"]);
const present=value=>typeof value==="string"&&value.trim()&& !["NONE","UNKNOWN","NOT_REQUIRED","NO ACTION REQUIRED"].includes(value.trim().toUpperCase());
const rank=value=>priorityRank[value]??4;
function projectExecutive({organization,missions,activity,commandFailure,brainConnected}){
 const scope=organization.scope||"CONFIGURED_ORGANIZATION_READER";
 const coverage=scope==="MARKETING_PREPARATION_ONLY"?"Marketing preparation records only; other business activity is outside this reader.":scope==="NO_ORGANIZATION_ACTIVITY_READER"?"No organization activity reader is configured.":"Configured organization records only; not a complete enterprise audit.";
 const active=missions.filter(m=>!terminal.has(m.status)&&m.stage!=="COMPLETE");
 const ordered=active.slice().sort((a,b)=>Number(b.stage==="BLOCKED")-Number(a.stage==="BLOCKED")||rank(a.priority)-rank(b.priority)||String(a.id).localeCompare(String(b.id)));
 const primary=ordered[0]||null;
 const actions=[];
 for(const mission of ordered){
  for(const work of mission.work){
   if(terminal.has(work.state)||!present(work.humanAction))continue;
   actions.push({id:"organization:"+work.id,scope:"ORGANIZATION",label:work.humanAction,reason:work.firstFailure?.code||"Recorded work-item human action.",reference:work.id,missionId:mission.id,authorityRequired:true});
  }
 }
 const counts={missions:missions.length,active:active.length,blocked:active.filter(m=>m.stage==="BLOCKED").length,complete:missions.filter(m=>terminal.has(m.status)||m.stage==="COMPLETE").length};
 const latest=activity.find(e=>e.source==="ORGANIZATION_RUNTIME");
 let headline,why,next,state;
 if(!brainConnected||commandFailure){
  state="COMMAND_ATTENTION";headline="Command Intelligence needs attention";
  why=commandFailure?.classification||"The configured reasoning interface is unavailable.";
  next="Inspect Command Intelligence diagnostics; the organization records remain separately visible.";
 }else if(actions.length){
  state="HUMAN_ACTION_RECORDED";headline=actions[0].label;why=actions[0].reason;
  next="Review the recorded work item in Missions. Any approval requires its authenticated authority path.";
 }else if(primary){
  state=primary.stage==="BLOCKED"?"MISSION_BLOCKED":"MISSION_RECORDED";
  headline=primary.title;
  why=primary.stage==="BLOCKED"?"A recorded mission has blocked or failed work. Inspect its evidence before deciding.":"Selected from observed nonterminal objectives by blocked status, priority, then stable ID.";
  next=primary.stage==="BLOCKED"?"Review the blocked work and its recorded dependency or failure.":"Review the mission and its work in Missions; use the existing authority path for any permitted next step.";
 }else{
  state="NO_ACTIVE_MISSION_OBSERVED";headline="No active mission observed";
  why=coverage+" Absence of records here does not establish that the business is inactive.";
  next="Review Missions to select or define an objective. No new assignment is created by this dashboard.";
 }
 return {scope,coverage,state,headline,why,counts,primaryMissionId:primary?.id||null,humanActions:actions,humanActionRequired:actions[0]?.label||"NO EXECUTIVE HUMAN ACTION RECORDED",whereWeAre:counts.active+" nonterminal mission(s), "+counts.blocked+" blocked, "+counts.complete+" complete in the configured source.",whatHappened:latest?.summary||"No organizational events observed in the configured source.",whatHappensNext:next,nextActionKind:"READ_ONLY_RECOMMENDATION",firstFailure:commandFailure||null,executionAuthorized:false};
}
module.exports={projectExecutive};
