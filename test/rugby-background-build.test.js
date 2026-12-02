const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),integrate=require("../scripts/rugby-background-build");
test("discovers images and injects only rugby shells idempotently",()=>{const root=fs.mkdtempSync(path.join(os.tmpdir(),"rugby-bg-"));try{const dir=path.join(root,"assets/rugby/backgrounds");fs.mkdirSync(dir,{recursive:true});for(const n of ["a b.JPG","b.png","README.md"])fs.writeFileSync(path.join(dir,n),"");for(const n of ["rugby.html","rugby-player.html","dashboard.html"])fs.writeFileSync(path.join(root,n),"<head></head>");const result=integrate(root);assert.equal(result.images.length,2);assert.ok(result.images.includes("/assets/rugby/backgrounds/a%20b.JPG"));integrate(root);assert.equal(fs.readFileSync(path.join(root,"rugby.html"),"utf8").split("/rugby-backgrounds.js").length,2);assert.equal(fs.readFileSync(path.join(root,"dashboard.html"),"utf8"),"<head></head>");}finally{fs.rmSync(root,{recursive:true,force:true})}});
test("includes nested rugby guides but excludes policy preview",()=>{const root=fs.mkdtempSync(path.join(os.tmpdir(),"rugby-glass-"));try{fs.mkdirSync(path.join(root,"assets/rugby/backgrounds"),{recursive:true});for(const folder of ["rugby-positions","rugby-assessment-guides"]){fs.mkdirSync(path.join(root,folder));fs.writeFileSync(path.join(root,folder,"example.html"),"<head></head>");}fs.writeFileSync(path.join(root,"rugby-policy-dashboard.html"),"<head></head>");const result=integrate(root);assert.equal(result.pages.length,2);for(const name of result.pages)assert.match(fs.readFileSync(path.join(root,name),"utf8"),/rugby-backgrounds\.js/);assert.equal(fs.readFileSync(path.join(root,"rugby-policy-dashboard.html"),"utf8"),"<head></head>");}finally{fs.rmSync(root,{recursive:true,force:true})}});

test('shared Rugby destinations receive the engine while the dedicated Fitness Home stays separate',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rugby-shared-'));
 try{
  fs.mkdirSync(path.join(root,'assets/rugby/backgrounds'),{recursive:true});fs.mkdirSync(path.join(root,'anatomy-engine'));
  fs.writeFileSync(path.join(root,'independent-workouts.html'),'<head></head><body>Journal</body>');
  // Mirror the existing implicit-head anatomy shell without rewriting its navigation.
  const anatomy='<html><meta charset="utf-8"><style>body{color:white}</style><nav>Existing return</nav></html>';
  fs.writeFileSync(path.join(root,'anatomy-engine/exercise-preview.html'),anatomy);
  fs.writeFileSync(path.join(root,'fitness.html'),'<head></head>');
  const result=integrate(root);assert.equal(result.pages.length,2);integrate(root);
  for(const file of result.pages){const html=fs.readFileSync(path.join(root,file),'utf8');assert.equal(html.split('/rugby-backgrounds.js').length,2);assert.ok(html.includes('/rugby-backgrounds.css'));}
  assert.match(fs.readFileSync(path.join(root,'anatomy-engine/exercise-preview.html'),'utf8'),/Existing return/);
  assert.equal(fs.readFileSync(path.join(root,'fitness.html'),'utf8'),'<head></head>');
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
