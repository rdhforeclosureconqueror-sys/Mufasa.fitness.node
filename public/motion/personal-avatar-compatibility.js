(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PocketPTPersonalAvatarCompatibility = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VERSION = "personal-avatar-compatibility-v1.1";
  const REQUIRED_CANONICAL_JOINTS = Object.freeze([
    "Hips", "Spine", "Spine1", "Spine2", "Neck", "Head",
    "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand",
    "RightShoulder", "RightArm", "RightForeArm", "RightHand",
    "LeftUpLeg", "LeftLeg", "LeftFoot",
    "RightUpLeg", "RightLeg", "RightFoot"
  ]);

  function aliasesFor(joint) {
    return Object.freeze([joint, `mixamorig:${joint}`, `mixamorig${joint}`]);
  }

  const ALIASES = Object.freeze(REQUIRED_CANONICAL_JOINTS.reduce((out, joint) => {
    out[joint] = aliasesFor(joint);
    return out;
  }, {}));

  function namesFromSkeleton(skeleton) {
    const bones = Array.isArray(skeleton?.bones) ? skeleton.bones : [];
    return bones.map(b => typeof b === "string" ? b : b?.name).filter(Boolean);
  }

  function buildCanonicalMap(boneNames) {
    const available = Array.isArray(boneNames) ? boneNames : [];
    const map = {};
    const unmapped = [];
    REQUIRED_CANONICAL_JOINTS.forEach(joint => {
      const matches = available.filter(name => (ALIASES[joint] || [joint]).includes(name));
      if (matches.length === 1) map[joint] = matches[0];
      else unmapped.push({ joint, reason: matches.length ? "ambiguous" : "missing", matches });
    });
    return { map, unmapped, mappedCount: Object.keys(map).length, requiredCount: REQUIRED_CANONICAL_JOINTS.length };
  }

  // The existing Gym Compatibility IDs remain the only canonical rig naming
  // vocabulary. Anatomical motion channels are a separate semantic layer.
  const PARENTS = Object.freeze({
    Hips:Object.freeze([]),Spine:Object.freeze(["Hips"]),Spine1:Object.freeze(["Spine"]),Spine2:Object.freeze(["Spine1"]),
    Neck:Object.freeze(["Spine1","Spine2"]),Head:Object.freeze(["Neck"]),
    ...Object.fromEntries(["Left","Right"].flatMap(side=>[
      [side+"Shoulder",Object.freeze(["Spine1","Spine2"])],
      [side+"Arm",Object.freeze([side+"Shoulder"])],
      [side+"ForeArm",Object.freeze([side+"Arm"])],
      [side+"Hand",Object.freeze([side+"ForeArm"])],
      [side+"UpLeg",Object.freeze(["Hips"])],
      [side+"Leg",Object.freeze([side+"UpLeg"])],
      [side+"Foot",Object.freeze([side+"Leg"])]
    ]))
  });

  // Qualify the *mounted* hierarchy, not only a saved list of names.
  // Explicit member mapping is authoritative when provided; never fill holes
  // by guessing or silently choose among duplicate native bone names.
  function qualifyCanonicalRig(avatar, explicitMap){
    const issues=[],map={},nodes=new Map(),resolved=new Map(),seenNodes=new Set();
    const issue=(code,joint=null,detail=null)=>issues.push({code,joint,detail});
    const result=()=>Object.freeze({status:issues.length?"failed":"ready",canonicalMap:Object.freeze({...map}),
      mappedCount:Object.keys(map).length,requiredCount:REQUIRED_CANONICAL_JOINTS.length,
      firstFailure:issues.length?Object.freeze({...issues[0]}):null,issues:Object.freeze(issues.map(Object.freeze)),
      namingQualified:issues.length===0,anatomicalAxesQualified:false,animationEligible:false});
    if(!avatar||typeof avatar.traverse!=="function"){issue("RIG_UNAVAILABLE");return result();}
    avatar.traverse(node=>{
      if(!node?.isBone||typeof node.name!=="string"||!node.name||seenNodes.has(node))return;
      seenNodes.add(node);
      const matches=nodes.get(node.name)||[];matches.push(node);nodes.set(node.name,matches);
    });
    let proposed;
    if(explicitMap!==undefined){
      if(!explicitMap||typeof explicitMap!=="object"||Array.isArray(explicitMap)){issue("CANONICAL_MAP_INVALID");return result();}
      proposed=explicitMap;
      for(const key of Object.keys(proposed))if(!REQUIRED_CANONICAL_JOINTS.includes(key))issue("CANONICAL_JOINT_UNKNOWN",key);
    }else{
      const inferred=buildCanonicalMap([...nodes.entries()].flatMap(([name,list])=>list.map(()=>name)));
      proposed=inferred.map;
      for(const entry of inferred.unmapped)issue(entry.reason==="ambiguous"?"NATIVE_BONE_AMBIGUOUS":"CANONICAL_JOINT_MISSING",entry.joint,entry.matches.join(", "));
      if(issues.length)return result();
    }
    const used=new Map();
    for(const id of REQUIRED_CANONICAL_JOINTS){
      const name=Object.prototype.hasOwnProperty.call(proposed,id)?proposed[id]:null;
      if(typeof name!=="string"||!name){issue("CANONICAL_JOINT_MISSING",id);continue;}
      const matches=nodes.get(name)||[];
      if(matches.length!==1){issue(matches.length?"NATIVE_BONE_AMBIGUOUS":"NATIVE_BONE_MISSING",id,name);continue;}
      const node=matches[0];
      if(used.has(node)){issue("NATIVE_BONE_REUSED",id,used.get(node));continue;}
      used.set(node,id);resolved.set(id,node);map[id]=name;
    }
    if(issues.length)return result();
    for(const [id,node] of resolved){
      let current=node.parent,parentId=null;const visited=new Set([node]);
      while(current){
        if(visited.has(current)){issue("RIG_PARENT_CYCLE",id);break;}
        visited.add(current);
        if(used.has(current)){parentId=used.get(current);break;}
        current=current.parent;
      }
      const allowed=PARENTS[id];
      if(allowed.length?!allowed.includes(parentId):parentId!==null)
        issue("CANONICAL_PARENT_MISMATCH",id,parentId);
    }
    return result();
  }

  function animationNames(input) {
    const animations = Array.isArray(input?.animations) ? input.animations : [];
    return animations.map(a => typeof a === "string" ? a : a?.name).filter(Boolean);
  }

  function classifyEmbeddedAnimations(input) {
    return animationNames(input).map(name => ({ name, embedded: true, stackingRisk: true, policy: "disable-before-pocketpt-custom-motion" }));
  }

  function inspect(input) {
    const avatar = input?.avatar || null;
    const skeleton = input?.skeleton || null;
    const mounted = Boolean(input?.mounted && avatar);
    const boneNames = namesFromSkeleton(skeleton);
    const mapping = buildCanonicalMap(boneNames);
    const animations = animationNames(input);
    const stages = [
      ["PERSONAL_AVATAR_MOUNTED", mounted, mounted ? "personalized avatar mounted" : "personalized avatar not mounted"],
      ["SKELETON_FOUND", Boolean(skeleton), skeleton ? "skeleton available" : "skeleton missing"],
      ["BONES_INVENTORIED", boneNames.length > 0, boneNames.length ? `${boneNames.length} bones inventoried` : "no bones inventoried"],
      ["CANONICAL_MAP_RESOLVED", mapping.unmapped.length === 0, mapping.unmapped.length ? `${mapping.unmapped.length} required joints unresolved` : "all required canonical joints resolved"],
      ["REST_POSE_VALID", input?.restPoseValid === true, input?.restPoseValid === true ? "rest pose explicitly validated" : "rest pose not yet validated"],
      ["EMBEDDED_TRACKS_CLASSIFIED", true, `${animations.length} embedded animation(s) classified`],
      ["ANIMATION_LIBRARY_RESOLVED", animations.length > 0, animations.length ? animations.join(", ") : "no animation clips discovered"],
      ["COMPATIBILITY_CLASSIFIED", mapping.unmapped.length === 0 && input?.restPoseValid === true, "mapping and rest-pose compatibility"]
    ].map(([stage, pass, detail]) => ({ stage, status: pass ? "PASS" : "FAIL", detail }));
    const firstFailure = stages.find(stage => stage.status === "FAIL") || null;
    return {
      version: VERSION,
      avatarId: avatar?.avatarId || avatar?.id || null,
      skeletonProfile: avatar?.skeletonProfile || null,
      boneNames,
      canonicalMap: mapping.map,
      unmapped: mapping.unmapped,
      mappingCoverage: `${mapping.mappedCount}/${mapping.requiredCount}`,
      animations,
      embeddedAnimations: classifyEmbeddedAnimations(input),
      stages,
      firstFailure: firstFailure ? firstFailure.stage : "NONE"
    };
  }

  function formatReport(report) {
    const r = report || {};
    const lines = [
      "POCKETPT PERSONALIZED AVATAR COMPATIBILITY — DEBUG",
      `FIRST FAILURE: ${r.firstFailure || "UNKNOWN"}`,
      `Avatar: ${r.avatarId || "unknown"}`,
      `Skeleton profile: ${r.skeletonProfile || "unknown"}`,
      `Bone mapping: ${r.mappingCoverage || "0/0"}`,
      `Animations: ${(r.animations || []).join(", ") || "none discovered"}`,
      "",
      "=== COMPATIBILITY PIPELINE ==="
    ];
    (r.stages || []).forEach(stage => lines.push(`${stage.status} ${stage.stage} — ${stage.detail}`));
    if ((r.unmapped || []).length) {
      lines.push("", "=== UNRESOLVED CANONICAL JOINTS ===");
      r.unmapped.forEach(item => lines.push(`${item.joint}: ${item.reason}${item.matches?.length ? ` (${item.matches.join(", ")})` : ""}`));
    }
    if ((r.embeddedAnimations || []).length) {
      lines.push("", "=== EMBEDDED TRACK POLICY ===");
      r.embeddedAnimations.forEach(item => lines.push(`${item.name}: ${item.policy}`));
    }
    return lines.join("\n");
  }

  return Object.freeze({ VERSION, REQUIRED_CANONICAL_JOINTS, ALIASES, PARENTS, buildCanonicalMap, qualifyCanonicalRig, classifyEmbeddedAnimations, inspect, formatReport });
});
