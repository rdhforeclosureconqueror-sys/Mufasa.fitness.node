"use strict";
function ownerPolicy(env){
 const ownerId=String(env.MOVEMENT_INTELLIGENCE_OWNER_USER_ID||"").trim();
 const flagsEnabled=env.ENABLE_MOTION_LAB==="true"&&env.ENABLE_MOVEMENT_INTELLIGENCE==="true";
 const configured=/^[a-zA-Z0-9_-]{1,128}$/.test(ownerId);
 return {allows:userId=>flagsEnabled&&configured&&userId===ownerId,
 status:userId=>!flagsEnabled?"disabled":!configured?"owner_not_configured":userId!==ownerId?"owner_mismatch":"available"};
}
module.exports={ownerPolicy};
