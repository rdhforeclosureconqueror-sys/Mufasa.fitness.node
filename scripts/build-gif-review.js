"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const escape = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function discover(root) {
 const found=[], hashes=new Set();
 function walk(dir) {
  for(const entry of fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
   const file=path.join(dir,entry.name);
   if(entry.isDirectory()) walk(file);
   else if(entry.isFile() && /\.gif$/i.test(entry.name)){
    const bytes=fs.readFileSync(file);
    if(bytes.length<14 || !/^GIF8[79]a$/.test(bytes.subarray(0,6).toString()) || !bytes.readUInt16LE(6) || !bytes.readUInt16LE(8)) continue;
    const hash=crypto.createHash("sha256").update(bytes).digest("hex");
    const parts=path.relative(root,file).split(path.sep);
    const parent=parts.at(-2)||"";
    const label=/^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/.test(parent)?parent.replaceAll("_"," "):"Unidentified exercise";
    found.push({url:"/exercise-demos/gifs/"+parts.map(encodeURIComponent).join("/"),name:entry.name,label,hash,duplicate:hashes.has(hash)});
    hashes.add(hash);
   }
  }
 }
 walk(root);return found;
}
function build(output){
 const root=path.join(output,"exercise-demos/gifs"),page=path.join(output,"exercise-gif-review.html");
 const items=discover(root);let html=fs.readFileSync(page,"utf8");
 const labels=new Map([...html.matchAll(/<h2>([^<]+)<\/h2><img[^>]+src="([^"]+)"/g)].map(m=>[m[2],m[1]]));
 const burpees=["step_back_burpee","explosive_burpee","burpee_vertical_jump","burpee_tuck_jump","burpee_broad_jump"];
 for(const item of items){
  item.label=labels.get(item.url)||item.label;
  const parts=item.url.split("/");const id=parts.at(-2);
  item.group=burpees.includes(id)?"Burpee progressions":"Other exercises";
  item.progression=burpees.indexOf(id)+1;
  item.status="Pending technique review; not published";
  const dir=path.join(root,...parts.slice(3,-1).map(decodeURIComponent));
  const routes=fs.readdirSync(dir,{withFileTypes:true}).filter(e=>e.isFile()&&/_route\.png$/i.test(e.name));
  const matching=routes.filter(e=>e.name===item.name.replace(/\.gif$/i,"_route.png"));
  if(parts.length>4 && (matching.length===1 || (routes.length===1 && items.filter(x=>x.url.split("/").slice(0,-1).join("/")===parts.slice(0,-1).join("/")).length===1))){item.route=parts.slice(0,-1).join("/")+"/"+encodeURIComponent((matching[0]||routes[0]).name);item.group="Tactical field drills";}
 }
 const groups=["Tactical field drills","Burpee progressions","Other exercises"];
 const cards=groups.map(group=>'<section><h2>'+group+'</h2><div class="gallery">'+items.filter(x=>x.group===group).sort((a,b)=>a.progression-b.progression).map(x=>'<article><h3>'+escape(x.label)+'</h3><img loading="lazy" src="'+escape(x.url)+'" alt="'+escape(x.label)+'"><p>'+escape(x.name)+'</p><p>'+escape(x.status)+(x.duplicate?' — duplicate content':'')+'</p><a href="'+escape(x.url)+'">Open animation</a>'+(x.route?'<h4>Static route illustration</h4><a href="'+escape(x.route)+'"><img loading="lazy" src="'+escape(x.route)+'" alt="Static tactical route"></a>':'')+'</article>').join("")+'</div></section>').join("");
 html=html.replace(/12 uploaded candidates\.[^<]*/,items.length+" discovered GIF candidates. Review only; publication requires approval.").replace(/<main>[\s\S]*?<\/main>/,'<main>'+cards+'</main>').replace('</style>','main{display:block}.gallery{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px}section{margin-bottom:24px}</style>');
 fs.writeFileSync(page,html);
 fs.writeFileSync(path.join(root,"review-inventory.json"),JSON.stringify({schemaVersion:1,items},null,2)+"\n");
 return items;
}
module.exports={discover,build};
