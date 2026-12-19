'use strict';
const tools=require('../config/adminWorkspaceCatalog');
function installAdminWorkspaceRoutes({app,requireAuth,authorizationResolver}) {
 app.get('/api/admin/workspace',requireAuth,(req,res)=>{
  res.set('Cache-Control','private, no-store');
  const auth=req.auth,role=authorizationResolver.resolveRole(auth).role;
  if(auth?.providerVerified!==true||auth.provider==='pilot_bypass'||auth.identityClass==='pilot_bypass'||!['admin','super_admin'].includes(role))return res.status(403).json({ok:false,error:{message:'Verified administrator access required'}});
  const ownerId=String(process.env.MOVEMENT_INTELLIGENCE_OWNER_USER_ID||'').trim();
  const ownerEnabled=process.env.ENABLE_MOTION_LAB==='true'&&process.env.ENABLE_MOVEMENT_INTELLIGENCE==='true'&&/^[a-zA-Z0-9_-]{1,128}$/.test(ownerId)&&auth.userId===ownerId;
  const visibleTools=ownerEnabled?[{id:'movement-intelligence',label:'Movement Intelligence',href:'/dev/movement-intelligence',action:'launch-movement-intelligence',category:'Diagnostics and labs',description:'Record or upload movement and analyze private evidence.'},...tools]:tools;
  return res.json({ok:true,data:{userId:auth.userId,role,tools:visibleTools}});
 });
}
module.exports={installAdminWorkspaceRoutes};
