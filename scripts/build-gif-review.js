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
 const existing=new Set([...html.matchAll(/<img[^>]+src="([^"]+)"/g)].map(m=>m[1]));
 const cards=items.filter(x=>!existing.has(x.url)).map(x=>'<article><h2>'+escape(x.label)+'</h2><img loading="lazy" src="'+escape(x.url)+'" alt="'+escape(x.label)+'"><p>'+escape(x.name)+(x.duplicate?' — duplicate content':' — pending review')+'</p><a href="'+escape(x.url)+'">Open animation</a></article>').join("");
 html=html.replace(/12 uploaded candidates\./,items.length+" discovered GIF candidates.").replace("</main>",cards+"</main>");
 fs.writeFileSync(page,html);
 fs.writeFileSync(path.join(root,"review-inventory.json"),JSON.stringify({schemaVersion:1,items},null,2)+"\n");
 return items;
}
module.exports={discover,build};
