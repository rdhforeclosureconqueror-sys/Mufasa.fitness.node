const fs=require("node:fs"),path=require("node:path");
function integrate(output){
 const dir=path.join(output,"assets/rugby/backgrounds");
 const images=fs.readdirSync(dir,{withFileTypes:true}).filter(e=>e.isFile()&&/\.(png|jpe?g|webp|avif|gif)$/i.test(e.name)).map(e=>"/assets/rugby/backgrounds/"+encodeURIComponent(e.name)).sort();
 fs.writeFileSync(path.join(dir,"manifest.json"),JSON.stringify({images}));
 const pages=fs.readdirSync(output).filter(n=>/^(?:rugby(?:-[\w-]+)?|quins-rugby-3d-preview)\.html$/.test(n));
 for(const folder of ["rugby-positions","rugby-assessment-guides"]){const nested=path.join(output,folder);if(fs.existsSync(nested))for(const name of fs.readdirSync(nested).filter(n=>n.endsWith(".html")))pages.push(folder+"/"+name);}
 const excluded=pages.indexOf("rugby-policy-dashboard.html");if(excluded>=0)pages.splice(excluded,1);
 const game='game/rugby-hq/index.html';if(fs.existsSync(path.join(output,game)))pages.push(game);
 for(const name of pages){const file=path.join(output,name),html=fs.readFileSync(file,"utf8");if(!html.includes("</head>"))throw Error("Missing head: "+name);if(!html.includes("/rugby-backgrounds.js"))fs.writeFileSync(file,html.replace("</head>",'<link rel="stylesheet" href="/rugby-backgrounds.css"><script defer src="/rugby-backgrounds.js"></script></head>'));}
 console.log("Rugby backgrounds:",images.length,"images,",pages.length,"pages");
 return {images,pages};
}
module.exports=integrate;