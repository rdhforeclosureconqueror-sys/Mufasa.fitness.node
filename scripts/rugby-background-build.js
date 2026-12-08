const fs=require("node:fs"),path=require("node:path");
function integrate(output){
 const dir=path.join(output,"assets/rugby/backgrounds");
 const images=fs.readdirSync(dir,{withFileTypes:true}).filter(e=>e.isFile()&&/\.(png|jpe?g|webp|avif|gif)$/i.test(e.name)).map(e=>"/assets/rugby/backgrounds/"+encodeURIComponent(e.name)).sort();
 fs.writeFileSync(path.join(dir,"manifest.json"),JSON.stringify({images}));
 const pages=fs.readdirSync(output).filter(n=>/^(?:rugby(?:-[\w-]+)?|quins-rugby-3d-preview)\.html$/.test(n));
 for(const folder of ["rugby-positions","rugby-assessment-guides"]){const nested=path.join(output,folder);if(fs.existsSync(nested))for(const name of fs.readdirSync(nested).filter(n=>n.endsWith(".html")))pages.push(folder+"/"+name);}
 for(const shared of ["independent-workouts.html","anatomy-engine/exercise-preview.html"]){if(fs.existsSync(path.join(output,shared)))pages.push(shared);}
 const excluded=pages.indexOf("rugby-policy-dashboard.html");if(excluded>=0)pages.splice(excluded,1);
 const game='game/rugby-hq/index.html';if(fs.existsSync(path.join(output,game)))pages.push(game);
 for(const name of pages){
  const file=path.join(output,name),html=fs.readFileSync(file,"utf8");
  if(html.includes("/rugby-backgrounds.js"))continue;
  // The existing anatomy shell has an implicit head ending at its first nav.
  const marker=html.includes("</head>")?"</head>":name==="anatomy-engine/exercise-preview.html"&&html.includes("<nav")?"<nav":null;
  if(!marker)throw Error("Missing head: "+name);
  let packVersion='';
  if(name===game){
   const manifest=JSON.parse(fs.readFileSync(path.join(output,'game/rugby-hq/build-manifest.json'),'utf8'));
   const hash=manifest.files['index.pck'].sha256;
   if(!/^[a-f0-9]{64}$/.test(hash))throw Error('Invalid Rugby HQ pack hash');
   packVersion='<meta name="rugby-pack-version" content="'+hash+'">';
  }
  fs.writeFileSync(file,html.replace(marker,packVersion+'<link rel="stylesheet" href="/rugby-backgrounds.css"><script defer src="/rugby-backgrounds.js?v=shared-context-1"></script>'+marker));
 }
 console.log("Rugby backgrounds:",images.length,"images,",pages.length,"pages");
 return {images,pages};
}
module.exports=integrate;