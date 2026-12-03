'use strict';
const tools=require('../config/adminWorkspaceCatalog');
function installAdminWorkspaceRoutes({app,requireAuth,authorizationResolver}) {
 app.get('/api/admin/workspace',requireAuth,(req,res)=>{
  res.set('Cache-Control','private, no-store');
  const auth=req.auth,role=authorizationResolver.resolveRole(auth).role;
  if(auth?.providerVerified!==true||auth.provider==='pilot_bypass'||auth.identityClass==='pilot_bypass'||!['admin','super_admin'].includes(role))return res.status(403).json({ok:false,error:{message:'Verified administrator access required'}});
  return res.json({ok:true,data:{userId:auth.userId,role,tools}});
 });
}
module.exports={installAdminWorkspaceRoutes};
