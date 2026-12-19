const fs=require("node:fs");
const path=require("node:path");

const root=path.resolve(__dirname,"..");
const source=path.join(root,"public");
const output=path.resolve(process.env.FRONTEND_BUILD_OUTPUT||path.join(root,"dist"));
const token="__MUFASA_VITE_GOOGLE_MAPS_BROWSER_API_KEY__";
const browserKey=String(process.env.VITE_GOOGLE_MAPS_BROWSER_API_KEY||"").trim();
const {execFileSync}=require("node:child_process");
const {PAC_PROTECTED_ASSETS}=require("../src/config/pacProtectedAssets");
const {excludePrivateMotionAssets}=require("../src/config/miPrivateAssets");

function safeCommit(value){return /^[a-f0-9]{7,40}$/i.test(String(value||""))?String(value):null;}
function repositoryCommit(){
  const configured=safeCommit(process.env.RENDER_GIT_COMMIT||process.env.GIT_COMMIT);
  if(configured)return configured;
  try{return safeCommit(execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim());}catch{return null;}
}
function injectRuntimeConfig(html,cacheToken){
  if(/data-pocketpt-runtime-config|\/runtime-config\.js(?:\?|["'])/i.test(html))return html;
  const tag=`  <script src="/runtime-config.js?v=${encodeURIComponent(cacheToken)}" data-pocketpt-runtime-config="true"></script>`;
  if(!html.includes("</head>"))throw new Error("Workout shell is missing </head> for runtime-config bootstrap injection");
  return html.replace("</head>",`${tag}\n</head>`);
}

if(!browserKey)throw new Error("VITE_GOOGLE_MAPS_BROWSER_API_KEY is required for the frontend production build");
fs.rmSync(output,{recursive:true,force:true});
fs.cpSync(source,output,{recursive:true});
excludePrivateMotionAssets(output);
// Embed only the browser key in the existing membership shell.
const publishable=String(process.env.VITE_STRIPE_PUBLISHABLE_KEY||"").trim();
if(/^pk_(test|live)_[A-Za-z0-9]+$/.test(publishable)){
 const shell=path.join(output,"membership.html");
 fs.writeFileSync(shell,fs.readFileSync(shell,"utf8").replace("</head>",`<script>window.STRIPE_PUBLISHABLE_KEY=${JSON.stringify(publishable)}</script>\n</head>`));
}
require('./build-gif-review').build(output);
// The static host can retain deleted asset URLs. Overwrite the retired module
// with inert bytes so old tabs and CDN paths cannot recover its former UI.
fs.writeFileSync(path.join(output,"rugby-ravens-protected.js"),'"use strict";\n// Retired module. Use the current Milele Fit Rugby HQ.\n');
execFileSync(process.execPath,[path.join(root,'scripts/build-anatomy-exercise-index.mjs'),path.join(output,'anatomy-engine/exercise-index.json')],{cwd:root,stdio:'inherit'});
// Public entrance: preserve the legacy index at its explicit URL and redirect only the root.
const homePath=path.join(output,"index.html");
const quickConnectPath=path.join(output,"quick-connect.html");
if(!fs.existsSync(quickConnectPath))throw new Error("Quick Connect homepage target missing");
const homeHtml=fs.readFileSync(homePath,"utf8");
if(!homeHtml.includes("</head>"))throw new Error("Legacy homepage head missing");
fs.writeFileSync(homePath,homeHtml.replace("</head>",`<script>if(location.pathname==="/"){location.replace("/quick-connect.html"+location.search+location.hash);}</script>\n</head>`));
// STATIC SECURITY BOUNDARY: these source files must exist only behind authenticated backend routes.
for(const asset of PAC_PROTECTED_ASSETS){
 const destination=path.join(output,asset);
 fs.rmSync(destination,{force:true});
 if(fs.existsSync(destination))throw new Error("Protected Pan-African asset leaked into static build: "+asset);
}
require("./rugby-background-build")(output);
const commit=repositoryCommit();
const build=process.env.FRONTEND_BUILD_VERSION||commit||"local-unversioned";
const generatedAt=new Date().toISOString();
const workoutPath=path.join(output,"workout.html");
let workoutHtml=fs.readFileSync(workoutPath,"utf8")
  .replaceAll("__FRONTEND_BUILD_VERSION__",()=>build)
  .replaceAll("__FRONTEND_COMMIT__",()=>commit||"unknown");
workoutHtml=injectRuntimeConfig(workoutHtml,commit||build);
fs.writeFileSync(workoutPath,workoutHtml);
fs.writeFileSync(path.join(output,"__frontend-version.json"),JSON.stringify({
  schemaVersion:1,service:"frontend",build,commit,generatedAt,sourceDirectory:"public"
},null,2)+"\n");
const mapPath=path.join(output,"trail-map.js");
const sourceText=fs.readFileSync(mapPath,"utf8");
if(!sourceText.includes(token))throw new Error("Frontend browser-key build token is missing");
fs.writeFileSync(mapPath,sourceText.replaceAll(token,()=>browserKey));
// Recheck after all publishing transforms, not only after the initial copy.
excludePrivateMotionAssets(output);
console.log(`Frontend static artifact built at ${output} from public (build ${build}; runtime config ${commit||build}; browser Maps key present; value redacted)`);
