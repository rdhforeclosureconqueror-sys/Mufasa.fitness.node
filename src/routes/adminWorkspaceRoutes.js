'use strict';
const {ownerPolicy}=require('../motion-intelligence/owner-policy');
const tools=require('../config/adminWorkspaceCatalog');
function installAdminWorkspaceRoutes({app,requireAuth,authorizationResolver,env=process.env}) {
 app.get('/api/admin/workspace',requireAuth,(req,res)=>{
  res.set('Cache-Control','private, no-store');
  const auth=req.auth,role=authorizationResolver.resolveRole(auth).role;
  if(auth?.providerVerified!==true||auth.provider==='pilot_bypass'||auth.identityClass==='pilot_bypass'||!['admin','super_admin'].includes(role))return res.status(403).json({ok:false,error:{message:'Verified administrator access required'}});
  const policy=ownerPolicy(env);
  const ownerEnabled=policy.allows(auth.userId);
  const visibleTools=ownerEnabled?[{id:'movement-intelligence',label:'Movement Intelligence',href:'/dev/movement-intelligence',action:'launch-movement-intelligence',category:'Diagnostics and labs',description:'Record or upload movement and analyze private evidence.'},...tools]:tools;
  return res.json({ok:true,data:{userId:auth.userId,role,tools:visibleTools,movementIntelligenceStatus:policy.status(auth.userId)}});
 });
}
module.exports={installAdminWorkspaceRoutes};
