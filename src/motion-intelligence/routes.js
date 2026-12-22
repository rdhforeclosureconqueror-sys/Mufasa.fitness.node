"use strict";
const path = require("node:path");
const express = require("express");
const {buildUniversalBrowserBundle}=require("./universal-browser-bundle");
const {createDiagnosticHistory} = require("./diagnostics");
const {MI_PRIVATE_MOTION_FILES} = require("../config/miPrivateAssets");

const sharedAssets = new Set(["pose-observation-v2.js", ...MI_PRIVATE_MOTION_FILES, "shared3d-loader.js", "disposable-motion-session.js", "avatar-motion-intelligence-core.js", "motion-lab-intelligence-adapter.js", "lower-body-spatial-policy.js", "motion-spec-clip.js", "personal-avatar-compatibility.js", "motion-support-operator-policy.js"]);
const privateAssets = new Set(["history.js", "workspace.css", "capture.js", "library.js", "video-evidence.js", "video-ingestion.js", "avatar-preview.js", "recorded-reconstruction.js"]);
const ui = "/dev/movement-intelligence";
const api = "/api/dev/movement-intelligence";

const {ownerPolicy}=require('./owner-policy');

function installMovementIntelligence({app, env, rootDir, publicDir, dataDir, build, commit, readMotionLabSession}) {
  const policy=ownerPolicy(env);
  const isOwner=req=>policy.allows(readMotionLabSession(req)?.userId);
  function gate(req,res,next) {
    res.vary("Cookie");
    res.set({"Cache-Control":"private, no-store","X-Robots-Tag":"noindex"});
    if (!isOwner(req)) return res.sendStatus(404);
    return next();
  }
  const files = path.join(rootDir,"motion-lab","movement-intelligence");
  app.get(ui,gate,(_req,res)=>{
    res.set({
      "Content-Security-Policy":"default-src 'none'; script-src 'self' https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.14.0/dist/tf.es2017.min.js https://cdn.jsdelivr.net/npm/@tensorflow-models/pose-detection@2.1.3/dist/pose-detection.min.js; style-src 'self'; img-src 'self' blob: data:; connect-src 'self' https://tfhub.dev https://storage.googleapis.com https://www.kaggle.com https://kaggle.com; media-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      "Permissions-Policy":"camera=(self), microphone=()",
      "Referrer-Policy":"no-referrer"
    });
    const release=encodeURIComponent(JSON.stringify({build,commit}));
    return require("node:fs").readFile(path.join(files,"index.html"),"utf8",(error,html)=>{
      if(error)return res.sendStatus(500);
      res.type("html").send(html.replace("MI_RELEASE",release));
    });
  });
  let universalBundle;
  app.get(ui+"/assets/:filename",gate,(req,res)=>{
    const {filename}=req.params;
    if(filename==="universal-browser.js"){
      try{universalBundle??=buildUniversalBrowserBundle(rootDir);return res.type("application/javascript").send(universalBundle);}
      catch(_){return res.sendStatus(500);}
    }
    if(filename==="coach-avatar.glb")return res.sendFile(path.join(rootDir,"exercise-generation","source-assets","avaturn","avaturn-push-up-source.glb"));
    if(sharedAssets.has(filename))return res.sendFile(path.join(publicDir,"motion",filename));
    if(privateAssets.has(filename))return res.sendFile(path.join(files,filename));
    return res.sendStatus(404);
  });
  const directory = path.join(dataDir,"movement-intelligence","diagnostics");
  const history = createDiagnosticHistory({directory,build,commit});
  const router = express.Router();
  router.use(gate);
  router.use((req,res,next)=>{
    if (req.method === "GET" || req.method === "HEAD") return next();
    // Same-origin fetch metadata plus a header that HTML forms cannot send.
    if (req.get("Sec-Fetch-Site") !== "same-origin" || req.get("X-MI-Request") !== "1") return res.sendStatus(403);
    return next();
  });
  router.use(express.json({limit:"96kb",inflate:false}));
  router.get("/sessions",(_req,res)=>{
    return res.json(history.list().map(({id,createdAtMs,report,feedback})=>({id,createdAtMs,status:report.status,feedback})));
  });
  router.get("/sessions/:id",(req,res)=>{
    const entry=history.get(req.params.id);
    return entry ? res.json(entry) : res.sendStatus(404);
  });
  router.post("/sessions",(req,res)=>{
    if(!req.is("application/json"))return res.sendStatus(415);
    const entry=history.add(req.body);
    if(!entry)return res.sendStatus(400);
    if(entry.historyFull)return res.status(409).json({error:"history_full"});
    return res.status(201).json(entry);
  });
  router.put("/sessions/:id/feedback",(req,res)=>{
    if(!req.is("application/json"))return res.sendStatus(415);
    const entry=history.feedback(req.params.id,req.body?.value);
    return entry ? res.json(entry) : res.sendStatus(400);
  });
  router.delete("/sessions/:id",(req,res)=>res.sendStatus(history.remove(req.params.id)?204:404));
  router.use((err,_req,res,_next)=>{
    const status=err.type==="entity.too.large"?413:err.type==="entity.parse.failed"?400:
      err.type==="encoding.unsupported"?415:500;
    return res.sendStatus(status);
  });
  app.use(api,router);
  // Access always prunes expired sessions. Also sweep persisted reports after restarts and while idle.
  if (env.NODE_ENV==="production") {
    const prune=()=>{try{if(require("node:fs").existsSync(directory))history.list();}catch(_){console.error("[movement-intelligence] diagnostic retention sweep failed");}};
    prune();
    setInterval(prune,60*60*1000).unref();
  }
  return {isOwner};
}
module.exports={installMovementIntelligence};
