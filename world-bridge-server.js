"use strict";

const http = require("node:http");
const path = require("path");
const crypto = require("node:crypto");
const { createApp } = require("./server");
const { requireAuth } = require("./src/middleware/auth");
const { createUserStore } = require("./src/repositories/userStore");
const { installRugbyProfileRoutes } = require("./src/routes/rugbyProfileRoutes");
const { createFreeRunClubCommunityService } = require("./src/services/freeRunClubCommunityService");
const { installFreeRunClubCommunityRoutes } = require("./src/routes/freeRunClubCommunityRoutes");
const { createResidentialWellnessService } = require("./src/services/residentialWellnessService");
const { installResidentialWellnessRoutes } = require("./src/routes/residentialWellnessRoutes");
const { createResidentialCommunityService } = require("./src/services/residentialCommunityService");
const { installResidentialCommunityRoutes } = require("./src/routes/residentialCommunityRoutes");
const { createEventCatalog } = require("./src/services/communityEventCatalog");
const { createEventCheckinStore } = require("./src/services/eventCheckinStore");
const { aggregateGuestCampaigns } = require("./src/services/wellnessCampaignReport");
const { aggregateEventConversions } = require("./src/services/wellnessEventConversions");
const { createRateLimiter } = require("./src/middleware/rateLimit");
const { installCommunityEventCatalogRoutes } = require("./src/routes/communityEventCatalogRoutes");
const { installSoundAssessmentRoutes } = require("./src/routes/soundAssessmentRoutes");
const { installBusinessOSAcceptanceRoutes } = require("./src/routes/businessOSAcceptanceRoutes");
const { createPrivateCoachingQuoteService } = require("./src/services/privateCoachingQuoteService");
const { installPrivateCoachingQuoteRoutes } = require("./src/routes/privateCoachingQuoteRoutes");
const { createClientTransformationService } = require("./src/services/clientTransformationService");
const { installClientTransformationRoutes } = require("./src/routes/clientTransformationRoutes");
const { createPrivateClientGettingStartedService } = require("./src/services/privateClientGettingStartedService");
const { installPrivateClientGettingStartedRoutes } = require("./src/routes/privateClientGettingStartedRoutes");
const { createWorldBridge } = require("./src/world/worldBridge");
const { createArenaCoachVoiceBridge } = require("./src/world/arenaCoachVoiceBridge");
const { createLobbyBridge } = require("./src/world/lobbyBridge");
const { createGymMappingBridge } = require("./src/world/gymMappingBridge");
const { createMembershipTierBridge } = require("./src/billing/membershipTierBridge");
const { buildGarveyAssessmentDeliveryTest, sendGarveyAssessmentNotification } = require("./src/services/garveyAssessmentNotificationService");

function safeTokenEqual(expected, received) {
  const expectedBuffer = Buffer.from(String(expected || ""));
  const receivedBuffer = Buffer.from(String(received || ""));
  return expectedBuffer.length > 0 && expectedBuffer.length === receivedBuffer.length && crypto.timingSafeEqual(expectedBuffer, receivedBuffer);
}

function installGarveyAssessmentNotificationRelay(app, options = {}) {
  const env = options.env || process.env;
  const relayLimit = createRateLimiter({ name: "garvey-assessment-email-relay", max: 30, windowMs: 60_000 });
  app.post("/api/internal/garvey/assessment-notification", relayLimit, async (req, res) => {
    const expectedToken = String(env.GARVEY_ASSESSMENT_RELAY_TOKEN || "");
    const receivedToken = String(req.get("x-garvey-assessment-token") || "");
    if (!expectedToken) return res.status(503).json({ ok: false, error: { code: "RELAY_NOT_CONFIGURED" } });
    if (!safeTokenEqual(expectedToken, receivedToken)) return res.status(401).json({ ok: false, error: { code: "UNAUTHORIZED" } });
    const notification = req.body && typeof req.body === "object" ? req.body : {};
    if (!String(notification.resultId || "").trim() || !String(notification.participantEmail || "").trim()) {
      return res.status(400).json({ ok: false, error: { code: "INVALID_NOTIFICATION" } });
    }
    try {
      const delivery = await sendGarveyAssessmentNotification({ notification, env });
      if (!delivery.sent) return res.status(503).json({ ok: false, error: { code: "EMAIL_NOT_CONFIGURED" } });
      console.info("[garvey-assessment-email] delivered", { resultId: notification.resultId, providerMessageId: delivery.providerMessageId || null });
      return res.status(202).json({ ok: true, data: { accepted: true, providerMessageId: delivery.providerMessageId || null } });
    } catch (error) {
      console.error("[garvey-assessment-email] delivery failed", { resultId: notification.resultId, reason: String(error?.message || error).slice(0, 160) });
      return res.status(502).json({ ok: false, error: { code: "EMAIL_DELIVERY_FAILED" } });
    }
  });
  app.post("/api/internal/garvey/assessment-notification/test", relayLimit, async (req, res) => {
    const expectedToken = String(env.GARVEY_ASSESSMENT_RELAY_TOKEN || "");
    const receivedToken = String(req.get("x-garvey-assessment-token") || "");
    if (!expectedToken) return res.status(503).json({ ok: false, error: { code: "RELAY_NOT_CONFIGURED" } });
    if (!safeTokenEqual(expectedToken, receivedToken)) return res.status(401).json({ ok: false, error: { code: "UNAUTHORIZED" } });
    const notification = buildGarveyAssessmentDeliveryTest();
    try {
      const delivery = await sendGarveyAssessmentNotification({ notification, env });
      if (!delivery.sent) return res.status(503).json({ ok: false, error: { code: "EMAIL_NOT_CONFIGURED" } });
      console.info("[garvey-assessment-email] verification delivered", { resultId: notification.resultId, providerMessageId: delivery.providerMessageId || null });
      return res.status(202).json({ ok: true, data: { verified: true, providerMessageId: delivery.providerMessageId || null } });
    } catch (error) {
      console.error("[garvey-assessment-email] verification failed", { reason: String(error?.message || error).slice(0, 160) });
      return res.status(502).json({ ok: false, error: { code: "EMAIL_DELIVERY_FAILED" } });
    }
  });
}

function createCanonicalUserStore(options = {}) {
  const env = options.env || process.env;
  const rootDir = options.rootDir || process.cwd();
  const dataDir = path.resolve(options.dataDir || env.POCKET_PT_DATA_DIR || path.join(rootDir, "data"));
  const userStore = createUserStore({ userDir: path.join(dataDir, "users") });
  userStore.ensureDirs();
  return userStore;
}

function installDeploymentIdentity(app, options = {}) {
  const env = options.env || process.env;
  app.get("/api/deployment/identity", (req, res) => {
    res.set("Cache-Control", "no-store");
    return res.status(200).json({ ok:true, data:{ service:"backend", commit:String(env.RENDER_GIT_COMMIT||env.GIT_COMMIT||"unknown"), runtime:"node", startCommand:"node world-bridge-server.js" } });
  });
}

function installFreeRunClub(app, options = {}) {
  const userStore = createCanonicalUserStore(options);
  const freeRunClubCommunityService = createFreeRunClubCommunityService({ userStore });
  const routes = installFreeRunClubCommunityRoutes({ app, requireAuth, userStore, freeRunClubCommunityService });
  app.use((err, req, res, next) => {
    if (!String(req.path || "").startsWith("/api/me/run-club/")) return next(err);
    if (res.headersSent) return next(err);
    const status = Number.isInteger(err?.status) ? err.status : 400;
    return res.status(status).json({ ok:false, requestId:req.requestId||null, error:{ code:err?.code||"RUN_CLUB_REQUEST_FAILED", message:err?.message||"Free Run Club request failed" } });
  });
  app.locals.pocketPTFreeRunClub = { userStore, freeRunClubCommunityService, routes };
  return app.locals.pocketPTFreeRunClub;
}

function installResidentialWellness(app, options = {}) {
  const userStore=createCanonicalUserStore(options);
  const service=createResidentialWellnessService({userStore});
  installResidentialWellnessRoutes({app,requireAuth,service,userStore});
  app.use((err,req,res,next)=>{
    if(!String(req.path||"").startsWith("/api/me/residential-wellness")) return next(err);
    if(res.headersSent) return next(err);
    const status=Number.isInteger(err?.status)?err.status:400;
    return res.status(status).json({ok:false,requestId:req.requestId||null,error:{code:err?.code||"RESIDENTIAL_WELLNESS_REQUEST_FAILED",message:err?.message||"Residential wellness request failed"}});
  });
  app.locals.pocketPTResidentialWellness={userStore,service};
  return app.locals.pocketPTResidentialWellness;
}

function installResidentialCommunity(app, options = {}) {
  const userStore=createCanonicalUserStore(options);
  const env=options.env||process.env;
  const dataDir=path.resolve(options.dataDir||env.POCKET_PT_DATA_DIR||path.join(options.rootDir||process.cwd(),"data"));
  const eventCatalog=createEventCatalog({filePath:path.join(dataDir,"community-events","catalog.json")});
  const guestCheckins=createEventCheckinStore({dataDir});
  const service=createResidentialCommunityService({userStore,eventCatalog,guestCheckins});
  const guestWrite=createRateLimiter({name:"catalog-guest-checkin",windowMs:60000,max:8});
  app.post("/api/community/events/:eventId/guest-check-in",guestWrite,(req,res)=>{
    try {
      const event=eventCatalog.list({publicOnly:true}).find(e=>e.eventId===req.params.eventId && Date.parse(e.startAt)<=Date.now());
      if(!event)return res.status(404).json({ok:false,error:{message:"Event check-in is not currently available"}});
      const data=eventCatalog.withRegistrationLock(()=>{
        const guestRoster=guestCheckins.roster().filter(r=>r.event===event.eventId);
        const email=String(req.body?.email||"").trim().toLowerCase();
        if(guestRoster.some(r=>r.email===email)){
          const error=Error("This email is already checked in for the event");error.status=409;throw error;
        }
        const reserved=userStore.listUsers().filter(u=>u.residentialCommunity?.rsvps?.some(r=>r.eventId===event.eventId&&r.status==="going")).length;
        if(reserved+guestRoster.length>=event.capacity){const error=Error("Event is full");error.status=409;throw error;}
        return guestCheckins.checkin({event:event.eventId,name:req.body?.name,email:req.body?.email,before:req.body?.before||"",attributionConsent:req.body?.attributionConsent===true,attribution:req.body?.attribution});
      });
      return res.status(201).json({ok:true,data});
    }catch(error){return res.status(Number.isInteger(error.status)?error.status:400).json({ok:false,error:{message:error.message}});}
  });
  app.post("/api/me/community/guest-check-in/claim",requireAuth,(req,res)=>{
    try{
      const claimed=guestCheckins.claim({id:req.body?.id,token:req.body?.token,userId:req.auth.userId});
      userStore.updateUser(req.auth.userId,user=>{
        const claims=Array.isArray(user.wellnessEventClaims)?user.wellnessEventClaims:[];
        if(!claims.some(entry=>entry.id===claimed.id))user.wellnessEventClaims=[...claims,claimed];
        return user;
      });
      res.set("Cache-Control","private, no-store");
      return res.json({ok:true,data:{id:claimed.id,eventId:claimed.eventId,claimedAt:claimed.claimedAt}});
    }catch(error){return res.status(400).json({ok:false,error:{message:"Unable to verify guest check-in claim"}});}
  });
  app.get("/api/admin/community/events/:eventId/guest-attendance",requireAuth,(req,res)=>{
    if(!["admin","super_admin"].includes(req.authz?.role))return res.status(403).json({ok:false,error:{message:"Administrator access required"}});
    const event=eventCatalog.list().find(e=>e.eventId===req.params.eventId);
    if(!event)return res.status(404).json({ok:false,error:{message:"Event not found"}});
    const guests=guestCheckins.roster().filter(r=>r.event===event.eventId);
    res.set("Cache-Control","private, no-store");
    return res.json({ok:true,data:{eventId:event.eventId,checkedIn:guests.length,guests}});
  });
  app.get("/api/admin/community/events/:eventId/campaign-report",requireAuth,(req,res)=>{
    if(!["admin","super_admin"].includes(req.authz?.role))return res.status(403).json({ok:false,error:{message:"Administrator access required"}});
    const event=eventCatalog.list().find(e=>e.eventId===req.params.eventId);
    if(!event)return res.status(404).json({ok:false,error:{message:"Event not found"}});
    res.set("Cache-Control","private, no-store");
    return res.json({ok:true,data:aggregateGuestCampaigns(guestCheckins.roster(),event.eventId)});
  });
  app.get("/api/admin/community/events/:eventId/conversions",requireAuth,(req,res)=>{
    if(!["admin","super_admin"].includes(req.authz?.role))return res.status(403).json({ok:false,error:{message:"Administrator access required"}});
    const event=eventCatalog.list().find(e=>e.eventId===req.params.eventId);
    if(!event)return res.status(404).json({ok:false,error:{message:"Event not found"}});
    res.set("Cache-Control","private, no-store");
    return res.json({ok:true,data:aggregateEventConversions(guestCheckins.roster(),userStore.listUsers(),event.eventId)});
  });
  installCommunityEventCatalogRoutes({app,requireAuth,catalog:eventCatalog});
  installResidentialCommunityRoutes({app,requireAuth,service});
  app.use((err,req,res,next)=>{if(!String(req.path||"").startsWith("/api/me/residential-community"))return next(err);if(res.headersSent)return next(err);return res.status(Number.isInteger(err?.status)?err.status:400).json({ok:false,requestId:req.requestId||null,error:{code:"RESIDENTIAL_COMMUNITY_REQUEST_FAILED",message:err?.message||"Community request failed"}})});
  app.locals.pocketPTResidentialCommunity={userStore,service};return app.locals.pocketPTResidentialCommunity;
}

function installPrivateCoaching(app, options = {}) {
  const userStore = createCanonicalUserStore(options);
  const service = createPrivateCoachingQuoteService({ userStore });
  installPrivateCoachingQuoteRoutes({ app, requireAuth, service });
  app.use((err, req, res, next) => {
    if (!String(req.path || "").startsWith("/api/me/private-coaching/")) return next(err);
    if (res.headersSent) return next(err);
    const status = Number.isInteger(err?.status) ? err.status : 400;
    return res.status(status).json({ ok:false, requestId:req.requestId||null, error:{ code:err?.code||"PRIVATE_COACHING_REQUEST_FAILED", message:err?.message||"Private coaching request failed", ...(err?.details?{details:err.details}:{}) } });
  });
  app.locals.pocketPTPrivateCoaching = { userStore, service };
  return app.locals.pocketPTPrivateCoaching;
}

function installClientTransformation(app, options = {}) {
  const userStore = createCanonicalUserStore(options);
  const service = createClientTransformationService({ userStore });
  installClientTransformationRoutes({ app, requireAuth, service });
  app.use((err, req, res, next) => {
    if (!String(req.path || "").startsWith("/api/me/transformation-profile")) return next(err);
    if (res.headersSent) return next(err);
    const status = Number.isInteger(err?.status) ? err.status : 400;
    return res.status(status).json({ ok:false, requestId:req.requestId||null, error:{ code:err?.code||"TRANSFORMATION_PROFILE_REQUEST_FAILED", message:err?.message||"Transformation profile request failed" } });
  });
  app.locals.pocketPTClientTransformation = { userStore, service };
  return app.locals.pocketPTClientTransformation;
}

function installPrivateClientGettingStarted(app, options = {}) {
  const userStore = createCanonicalUserStore(options);
  const service = createPrivateClientGettingStartedService({ userStore });
  installPrivateClientGettingStartedRoutes({ app, requireAuth, service });
  app.locals.pocketPTPrivateClientGettingStarted = { userStore, service };
  return app.locals.pocketPTPrivateClientGettingStarted;
}

function installGymMapping(app, options = {}) {
  const userStore = createCanonicalUserStore(options);
  const gymMappingBridge = createGymMappingBridge({ userStore, now: options.gymMappingNow });
  gymMappingBridge.registerMemberRoutes(app, requireAuth);
  app.use((err, req, res, next) => {
    if (!String(req.path || "").startsWith("/api/me/gym-mapping-profile")) return next(err);
    if (res.headersSent) return next(err);
    const status = Number.isInteger(err?.status) ? err.status : 400;
    return res.status(status).json({ ok:false, requestId:req.requestId||null, error:{ code:err?.code||"GYM_MAPPING_REQUEST_FAILED", message:err?.message||"Gym mapping profile request failed" } });
  });
  app.locals.pocketPTGymMapping = { userStore, gymMappingBridge };
  return gymMappingBridge;
}

function createWorldBridgeApp(options = {}) {
  const app = createApp(options);
  installDeploymentIdentity(app, options);
  installGarveyAssessmentNotificationRelay(app, options);
  installRugbyProfileRoutes({app,requireAuth,userStore:createCanonicalUserStore(options)});
  {
    const {createAuthorizationResolver,parseAuthorizationConfig}=require('./src/lib/authorization');
    const {createAthleteReviewService}=require('./src/rugby/athleteReviewService');
    const {installRugbyAthleteReviewRoutes}=require('./src/routes/rugbyAthleteReviewRoutes');
    const userStore=createCanonicalUserStore(options),authorizationResolver=createAuthorizationResolver(parseAuthorizationConfig(options.env||process.env));
    const clubs=app.locals.rugbyClubs;
    const service=createAthleteReviewService({userStore,authorizationResolver,clubs});
    installRugbyAthleteReviewRoutes({app,requireAuth,service,writeLimit:createRateLimiter({name:"rugby-checkin-feedback",windowMs:60000,max:20})});
    const {createAssessmentCapture}=require('./src/rugby/assessmentCapture');
    const {installRugbyAssessmentCaptureRoutes}=require('./src/routes/rugbyAssessmentCaptureRoutes');
    installRugbyAssessmentCaptureRoutes({app,requireAuth,writeLimit:createRateLimiter({name:'rugby-assessment-capture',windowMs:60000,max:30}),service:createAssessmentCapture({userStore,authorizationResolver,clubs})});
    const {createDevelopmentPriorityService}=require('./src/rugby/developmentPriorityService');
    const {installRugbyDevelopmentPriorityRoutes}=require('./src/routes/rugbyDevelopmentPriorityRoutes');
    installRugbyDevelopmentPriorityRoutes({app,requireAuth,writeLimit:createRateLimiter({name:'rugby-development-priorities',windowMs:60000,max:20}),service:createDevelopmentPriorityService({userStore,authorizationResolver,clubs})});
  }
  // Isolated candidate preview only; explicit owner allowlist, no production store.
  {
    const {createAuthorizationResolver}=require('./src/lib/authorization');
    const {createPolicyService}=require('./src/rugby/beastModePolicyService');
    const {initialLedger}=require('./src/rugby/beastModePolicyLedger');
    const {installRugbyPolicyPreviewRoutes}=require('./src/routes/rugbyPolicyPreviewRoutes');
    const resolver=createAuthorizationResolver();
    const policyService=createPolicyService({
      store:{read:async()=>initialLedger(),compareAndSwap:async()=>{throw Error('Preview store is read only');}},
      authorizationResolver:{resolveRole:auth=>auth?.provider==='pilot_bypass'||auth?.identityClass==='pilot_bypass'||auth?.providerVerified!==true?{role:'user',isBootstrapSuperAdmin:false}:resolver.resolveRole(auth)},
      ownerUserIds:[], canonicalOwner:true
    });
    installRugbyPolicyPreviewRoutes({app,requireAuth,policyService});
  }
  installFreeRunClub(app, options);
  installResidentialWellness(app, options);
  installResidentialCommunity(app, options);
  installSoundAssessmentRoutes({app});
  installBusinessOSAcceptanceRoutes({app,requireAuth});
  installPrivateCoaching(app, options);
  installClientTransformation(app, options);
  installPrivateClientGettingStarted(app, options);
  const gymMappingBridge = installGymMapping(app, options);

  const bridge = createWorldBridge({ env:options.env||process.env, rootDir:options.rootDir||process.cwd(), now:options.worldBridgeNow, ttlMs:options.worldBridgeTtlMs, secureCookie:options.worldBridgeSecureCookie, backendPublicUrl:options.backendPublicUrl, avatarAssets:app.locals.pocketPTAvatarAssets, gymMappingBridge, isRevokedJti:app.locals.isArenaTokenRevoked, canRecordPushupVideo:app.locals.canRecordPushupVideo });
  bridge.register(app);
  app.locals.pocketPTWorldBridge = bridge;

  const arenaCoachVoiceBridge = createArenaCoachVoiceBridge({ worldBridge:bridge, env:options.env||process.env, fetchImpl:options.fetch, now:options.worldBridgeNow });
  arenaCoachVoiceBridge.register(app);
  app.locals.pocketPTArenaCoachVoiceBridge = arenaCoachVoiceBridge;

  const backendPublicUrl = String(options.backendPublicUrl || process.env.BACKEND_PUBLIC_URL || "").replace(/\/$/, "");
  const frontendPublicUrl = String(options.frontendPublicUrl || process.env.FRONTEND_PUBLIC_URL || "").replace(/\/$/, "");
  const lobbyBridge = createLobbyBridge({
    worldBridge: bridge,
    avatarAssets: app.locals.pocketPTAvatarAssets,
    publicOrigins: [backendPublicUrl, frontendPublicUrl].filter(Boolean),
    now: options.lobbyNow,
    heartbeatMs: options.lobbyHeartbeatMs
  });
  lobbyBridge.registerHttp(app);
  app.locals.pocketPTLobbyBridge = lobbyBridge;

  const membershipTierBridge = createMembershipTierBridge({ rootDir:options.rootDir||process.cwd(), dataDir:options.dataDir, env:options.env||process.env, stripeClient:options.stripeClient });
  membershipTierBridge.register(app);
  app.locals.pocketPTMembershipTierBridge = membershipTierBridge;
  return app;
}

function createWorldBridgeHttpServer(options = {}) {
  const app = createWorldBridgeApp(options);
  const server = http.createServer(app);
  app.locals.pocketPTLobbyBridge.attach(server);
  return { app, server, lobbyBridge: app.locals.pocketPTLobbyBridge };
}

if (require.main === module) {
  const { server } = createWorldBridgeHttpServer();
  const PORT = process.env.PORT || 3000;
  server.listen(PORT, () => console.log(`✅ mufasa-fitness-node + PocketPTWorldProtocol v1 + Living Lobby + membership tiers + Free Run Club + Private Coaching + Transformation Profile + Getting Started + Gym Mapping listening on :${PORT}`));
}

module.exports = { createWorldBridgeApp, createWorldBridgeHttpServer, installDeploymentIdentity, installFreeRunClub, installResidentialWellness, installResidentialCommunity, installPrivateCoaching, installClientTransformation, installPrivateClientGettingStarted, installGymMapping };
