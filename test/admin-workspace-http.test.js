'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
test('admin directory uses verified server role, is read-only and covers existing entry points',async t=>{
 const settings={NODE_ENV:'test',AUTH_TOKEN_SECRET:'workspace-isolated-secret-32-characters',LOGIN_SEED_EMAIL:'workspace-admin@example.invalid',PILOT_LOGIN_PASSWORD:'isolated-workspace-password',AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:'pilot_admin',RESEND_API_KEY:''};const old=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));Object.assign(process.env,settings);
 const {createWorldBridgeApp}=require('../world-bridge-server');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workspace-http-'));const server=createWorldBridgeApp({dataDir:dir}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;
 t.after(async()=>{await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 async function request(route,token,body){const r=await fetch(base+route,{method:body?'POST':'GET',headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json().catch(()=>({})),cache:r.headers.get('cache-control')};}
 const member=(await request('/api/auth/register',null,{name:'Isolated Member',email:crypto.randomUUID()+'@example.invalid',password:crypto.randomBytes(18).toString('hex')})).body;
 const admin=(await request('/api/auth/login',null,{email:settings.LOGIN_SEED_EMAIL,password:settings.PILOT_LOGIN_PASSWORD})).body;
 assert.equal((await request('/api/admin/workspace')).status,401);
 assert.equal((await request('/api/admin/workspace?workspace=admin&role=super_admin',member.token)).status,403);
 const r=await request('/api/admin/workspace',admin.token);assert.equal(r.status,200);assert.match(r.cache,/private.*no-store/);assert.equal(r.body.data.userId,admin.user.id);assert.equal(r.body.data.role,'super_admin');
 const catalog=r.body.data.tools;assert.equal(new Set(catalog.map(t=>t.id)).size,catalog.length);
 const motionLab=catalog.find(tool=>tool.id==='tool-22');
 assert.equal(motionLab?.href,'/dashboard.html?workspace=admin');
 assert.equal(motionLab?.action,'launch-motion-lab');
 const hrefs=new Set(catalog.map(t=>t.href.split('?')[0]));
 for(const file of fs.readdirSync(path.join(__dirname,'../public')).filter(x=>/^admin-.*\.html$/.test(x)&&x!=='admin-home.html'))assert.ok(hrefs.has('/'+(file==='admin-client.html'?'admin-members.html':file)),file+' missing');
 for(const tool of catalog){assert.match(tool.href,/^\/(?!\/)[a-zA-Z0-9/_?=.-]+$/);assert.deepEqual(Object.keys(tool).sort(),[...(tool===motionLab?['action']:[]),'category','description','href','id','label']);if(tool.href.includes('.html'))assert.ok(fs.existsSync(path.join(__dirname,'../public',tool.href.split('?')[0])));}
 assert.equal((await request('/api/admin/workspace',admin.token,{activate:true})).status,404);
 const repeat=await request('/api/admin/workspace',admin.token);assert.deepEqual(repeat.body,r.body);
});
