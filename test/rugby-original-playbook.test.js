'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const book=require('../public/rugby-playbook-data');
test('all original combinations support their advertised unit sizes and defensive pictures',()=>{
 assert.equal(book.plays.length,8);assert.equal(new Set(book.plays.map(p=>p.id)).size,8);
 for(const p of book.plays)for(const format of p.formats)for(const d of book.defenses)for(const target of ['carry',...p.players.slice(1).map((_,i)=>String(i+1))]){
  const s=book.scenario(p.id,format,d.id,target);
  assert.ok(s.frames.length>5);assert.equal(s.frames.at(-1).terminal,true);assert.ok(s.frames.at(-1).attack[s.frames.at(-1).owner].x>s.frames[4].attack[s.frames[4].owner].x);assert.equal(s.result.counts.attack,Number(format[0]));assert.equal(s.result.counts.defense,Number(format[2]));
  for(const f of s.frames){assert.equal(f.attack.length,p.players.length);assert.equal(f.defense.length,Number(format[2]));assert.ok(f.owner>=0&&f.owner<f.attack.length);for(const a of [...f.attack,...f.defense,f.ball])assert.ok(Number.isFinite(a.x)&&Number.isFinite(a.y)&&a.y>=0&&a.y<=26);}
  assert.match(p.evidence,/validation pending/);assert.ok(p.cue&&p.why&&p.adjust&&p.roles.length===p.players.length);
 }
});
test('defenders cannot read the future selected receiver before reception',()=>{
 for(const p of book.plays)for(const d of book.defenses){const a=book.scenario(p.id,p.formats.at(-1),d.id,'carry'),b=book.scenario(p.id,p.formats.at(-1),d.id,'1');for(let i=0;i<=3;i++)assert.deepEqual(a.frames[i].defense,b.frames[i].defense);}
});
test('unders, overs and switch have distinct running directions',()=>{
 const under=book.scenario('m03','3v3','drift'),over=book.scenario('m04','3v3','hold'),sw=book.scenario('m02','2v2','drift');
 assert.ok(under.frames[2].attack[1].y<under.frames[0].attack[1].y);assert.ok(over.frames[2].attack[1].y>over.frames[0].attack[1].y);assert.ok(sw.frames[2].attack[1].y<sw.frames[2].attack[0].y);
});
test('mirroring preserves spacing and coverage assessment without mutating the next rep',()=>{
 const a=book.scenario('m07','4v4','rush'),b=book.scenario('m07','4v4','rush','1',true);
 assert.deepEqual(a.result,b.result);for(let j=0;j<a.frames.length;j++)for(let i=0;i<4;i++){assert.equal(a.frames[j].attack[i].x,b.frames[j].attack[i].x);assert.equal(a.frames[j].attack[i].y+b.frames[j].attack[i].y,26);}
 assert.deepEqual(a,book.scenario('m07','4v4','rush'));
});
test('defensive pressure and outnumbered cases do not promise a try or invented overlap',()=>{
 const rush=book.scenario('m01','2v2','rush','carry'),hold=book.scenario('m01','2v2','hold','carry');assert.equal(rush.result.pressure,true);assert.equal(hold.result.pressure,false);
 const s=book.scenario('m03','3v4','hold');assert.equal(s.frames[4].defense.length,4);assert.match(s.result.feedback,/outnumbered/);assert.doesNotMatch(s.result.feedback,/try awarded|guaranteed/);
 assert.throws(()=>book.scenario('m01','4v4','hold'));assert.throws(()=>book.scenario('m01','2v1','bad'));assert.throws(()=>book.scenario('m01','2v1','hold','9'));
});
test('playbook API uses authentication and retired team endpoints return no tactics',async()=>{
 const express=require('express'),{installRugbyPlaybookRoutes}=require('../src/routes/rugbyPlaybookRoutes');const app=express();
 installRugbyPlaybookRoutes({app,requireAuth:(req,res,next)=>req.headers.authorization==='test'?next():res.sendStatus(401)});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;
 try{
  assert.equal((await fetch(base+'/api/rugby/playbook')).status,401);
  const r=await fetch(base+'/api/rugby/playbook',{headers:{authorization:'test'}});assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);const p=await r.json();assert.equal(p.version,book.version);assert.equal(p.plays.length,8);
  for(const uri of ['/api/quins/ravens/play','/api/quins/ravens/status']){const r=await fetch(base+uri);assert.equal(r.status,410);assert.deepEqual(await r.json(),{error:'PLAYBOOK_RETIRED',replacement:'/api/rugby/playbook'});}
 }finally{await new Promise(r=>server.close(r));}
});
test('team tactical payload and browser loader have been removed',()=>{
 for(const file of ['src/services/quinsRavensPlaybook.js','src/routes/quinsProtectedRoutes.js','public/rugby-ravens-protected.js'])assert.equal(fs.existsSync(path.join(__dirname,'..',file)),false);
 for(const file of ['public/rugby-player.html','public/rugby-tactical-board.js','godot/rugby-hq-web/playbook/playbook_arena.gd'])assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),/RAVENS|DECOY JETS|coachApproved/);
});
test('every illustrated exchange is backward at release, including both wrap passes',()=>{
 for(const p of book.plays)for(const receiver of ['carry',...p.players.slice(1).map((_,i)=>String(i+1))]){
  const s=book.scenario(p.id,p.formats[0],'hold',receiver);for(let i=1;i<s.frames.length;i++)if(s.frames[i-1].owner!==s.frames[i].owner)assert.ok(s.frames[i].ball.x<=s.frames[i-1].ball.x,p.id+' forward exchange at '+i);
 }
 const s=book.scenario('m06','3v3','hold','1');assert.deepEqual(s.frames.slice(0,5).map(f=>f.owner),[0,0,1,1,0]);
});

test('continuous sampling moves actors between stages and exposes flight ownership',()=>{const s=book.scenario('m03','3v2','drift');const a=book.sample(s.frames,.25),b=book.sample(s.frames,.75);assert.ok(b.attack[0].x>a.attack[0].x);assert.equal(book.sample(s.frames,2.5).owner,null);assert.equal(book.sample(s.frames,3).owner,1);assert.deepEqual(book.sample(s.frames,999),s.frames.at(-1));});
test('each Four Ps lesson has an objective, worked example, practice and explanation',()=>{for(const p of book.philosophy)for(const k of ['objective','example','practice','question','answer'])assert.ok(p[k],p.name+' '+k);});
