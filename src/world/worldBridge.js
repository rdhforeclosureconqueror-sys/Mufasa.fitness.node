"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { createAvatarBridge, AVATAR_ASSET_PATH } = require("./avatarBridge");
const {ownerPolicy}=require('../motion-intelligence/owner-policy');
const {buildLiveCounterBrowserBundle}=require('../motion-intelligence/universal-browser-bundle');

const PROTOCOL_VERSION = 1;
const EXPERIENCE = Object.freeze({ type: "PUSH_UP_ARENA", challengeId: "push_up" });
const { ROOMS, getRoom, canEnterRoom, roomForMode, arenaPath } = require("./roomRegistry");
const ARENA_COOKIE = "PocketPTArenaSession";
const DEFAULT_TTL_MS = 10 * 60 * 1000;

function parseCookies(header = "") {
  const result = {};
  for (const pair of String(header).split(";")) {
    const index = pair.indexOf("=");
    if (index <= 0) continue;
    const key = pair.slice(0, index).trim();
    const value = pair.slice(index + 1).trim();
    if (key) {
      try { result[key] = decodeURIComponent(value); } catch (_) { /* Invalid cookies cannot authorize a session. */ }
    }
  }
  return result;
}

function safeDisplayName(auth = {}) {
  const explicit = String(auth.name || "").trim();
  if (explicit) return explicit.slice(0, 120);
  return "Member";
}

function createWorldBridge(options = {}) {
  const now = options.now || (() => Date.now());
  const ttlMs = Number(options.ttlMs || process.env.POCKET_PT_ARENA_SESSION_TTL_MS || DEFAULT_TTL_MS);
  const launchTickets = new Map();
  const arenaSessions = new Map();
  const retirementListeners = new Set();
  const rootDir = options.rootDir || process.cwd();
  const godotEntryPath = path.join(rootDir, "public", "game", "push-up-arena", "index.html");
  const backendPublicUrl = String(options.backendPublicUrl || process.env.BACKEND_PUBLIC_URL || "").replace(/\/$/, "");
  const frontendPublicUrl = String(options.frontendPublicUrl || process.env.FRONTEND_PUBLIC_URL || "").replace(/\/$/, "");
  const secureCookie = options.secureCookie == null ? process.env.NODE_ENV === "production" : Boolean(options.secureCookie);
  const avatarBridge = createAvatarBridge({ assets: options.avatarAssets, publicOrigins: [backendPublicUrl, frontendPublicUrl] });
  const gymMappingBridge = options.gymMappingBridge || null;
  const counterPolicy=ownerPolicy(options.env||process.env);
  const canUseCounter=session=>session.roomId==='lions_den'&&session.internalPushupVideo===true&&
    session.authorizationIdentity?.providerVerified===true&&session.authorizationIdentity?.provider!=='pilot_bypass'&&
    session.authorizationIdentity?.identityClass!=='pilot_bypass'&&
    counterPolicy.allows(session.userId);

  function avatarError(res, error) {
    const expected = ["ARENA_AVATAR_UNAVAILABLE", "ARENA_AVATAR_VERSION_REQUIRED", "ARENA_AVATAR_VERSION_CHANGED"].includes(error.code);
    const missing = error.code === "ENOENT" || error.status === 404;
    res.set("Cache-Control", "private, no-store");
    res.type("application/json");
    return res.status(expected ? error.status : missing ? 404 : 503).json({
      ok: false,
      error: {
        code: expected ? error.code : missing ? "ARENA_AVATAR_UNAVAILABLE" : "ARENA_AVATAR_READ_FAILED",
        message: expected ? error.message : "The saved avatar could not be read. Reload the arena bootstrap.",
        ...(expected && error.details ? { details: error.details } : {})
      }
    });
  }

  function sourceValid(session) {
    return (!session.sourceTokenExpiresAt || session.sourceTokenExpiresAt > now()) &&
      (!session.sourceTokenId || !options.isRevokedJti?.(session.sourceTokenId));
  }

  function retire(credential) {
    const session = arenaSessions.get(credential);
    if (!session) return;
    arenaSessions.delete(credential);
    for (const notify of retirementListeners) notify(session.sessionId);
  }

  function prune() {
    const timestamp = now();
    for (const [key, value] of launchTickets) if (value.expiresAt <= timestamp) launchTickets.delete(key);
    for (const [key, value] of arenaSessions) if (value.expiresAt <= timestamp) arenaSessions.delete(key);
  }

  function createTicket(auth, roomId = "lions_den", internalPushupVideo = false) {
    if (!canEnterRoom(getRoom(roomId), auth)) throw new Error("Unsupported world room");
    prune();
    const ticket = crypto.randomBytes(32).toString("base64url");
    const sessionId = crypto.randomUUID();
    const expiresAt = now() + ttlMs;
    launchTickets.set(ticket, {
      sessionId,
      userId: auth.userId,
      authorizationIdentity: {userId:auth.userId, provider:auth.provider, providerVerified:auth.providerVerified === true, providerSubject:auth.providerSubject, email:auth.email, identityClass:auth.identityClass},
      displayName: safeDisplayName(auth),
      sourceTokenId: auth.jti || null,
      sourceTokenExpiresAt: auth.expiresAt || null,
      experience: EXPERIENCE,
      roomId,
      internalPushupVideo: roomId === "lions_den" && internalPushupVideo === true,
      expiresAt
    });
    return { ticket, sessionId, expiresAt };
  }

  function exchangeTicket(ticket) {
    prune();
    const normalized = String(ticket || "");
    if (!/^[A-Za-z0-9_-]{40,128}$/.test(normalized)) return null;
    const pending = launchTickets.get(normalized);
    if (!pending || pending.expiresAt <= now()) {
      launchTickets.delete(normalized);
      return null;
    }
    launchTickets.delete(normalized);
    const credential = crypto.randomBytes(32).toString("base64url");
    arenaSessions.set(credential, { ...pending, credentialIssuedAt: now() });
    return { credential, session: pending };
  }

  function readSession(req) {
    prune();
    const credential = parseCookies(req.get?.("cookie") || req.headers?.cookie || "")[ARENA_COOKIE];
    if (!credential) return null;
    const session = arenaSessions.get(credential);
    if (!session || session.expiresAt <= now() || !sourceValid(session)) {
      arenaSessions.delete(credential);
      return null;
    }
    return { credential, session };
  }

  function cookieOptions(maxAge = ttlMs) {
    return { httpOnly: true, secure: secureCookie, sameSite: "lax", path: "/api/game", maxAge };
  }

  function bootstrap(session) {
    const mapping = gymMappingBridge
      ? gymMappingBridge.describe(session.userId)
      : { gymMappingProfile: null, gymMappingState: { status: "UNAVAILABLE", schemaVersion: 1, profileId: null, savedAt: null } };
    return {
      protocolVersion: PROTOCOL_VERSION,
      roomId: session.roomId,
      ...(session.arrival ? { arrival: session.arrival } : {}),
      session: {
        id: session.sessionId,
        expiresAt: new Date(session.expiresAt).toISOString()
      },
      member: {
        id: session.userId,
        displayName: session.displayName
      },
      ...avatarBridge.describe(session.userId),
      ...mapping,
      ...(session.internalPushupVideo ? { internalPushupVideo: true } : {}),
      ...(canUseCounter(session)?{experimentalPushupCounter:true}:{}),
      experience: { ...session.experience },
      api: { baseUrl: "/api/game" }
    };
  }

  function canonicalReturnUrl() {
    return frontendPublicUrl ? `${frontendPublicUrl}/push-up-challenge.html` : "/push-up-challenge.html";
  }

  function register(app) {
    let counterBundle;
    app.get('/api/game/mi-counter.js',(req,res)=>{
      res.set({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex'});
      res.vary('Cookie');
      const resolved=readSession(req);
      if(!resolved||!canUseCounter(resolved.session))return res.sendStatus(404);
      try{
        counterBundle??=buildLiveCounterBrowserBundle(rootDir);
        return res.type('application/javascript').send(counterBundle);
      }catch(_){return res.sendStatus(503);}
    });
    app.post("/api/game/sessions", (req, res) => {
      if (!req.auth?.userId) return res.status(401).json({ ok: false, error: { code: "UNAUTHENTICATED", message: "Authentication required" } });
      const requestedType = String(req.body?.experienceType || EXPERIENCE.type);
      const requestedChallengeId = String(req.body?.challengeId || EXPERIENCE.challengeId);
      if (requestedType !== EXPERIENCE.type || requestedChallengeId !== EXPERIENCE.challengeId) {
        return res.status(422).json({ ok: false, error: { code: "UNSUPPORTED_WORLD_EXPERIENCE", message: "Unsupported world experience" } });
      }
      const roomId = req.body?.roomId ?? "lions_den";
      if (!getRoom(roomId)) return res.status(422).json({ ok: false, error: { code: "UNSUPPORTED_WORLD_ROOM", message: "Unsupported world room" } });
      if (!canEnterRoom(getRoom(roomId), req.auth)) return res.status(403).json({ ok: false, error: { code: "WORLD_ROOM_FORBIDDEN", message: "Room access denied" } });
      const mayRecord = roomId === "lions_den" && options.canRecordPushupVideo?.(req) === true;
      const created = createTicket(req.auth, roomId, mayRecord);
      const launchBase = backendPublicUrl || `${req.protocol}://${req.get("host")}`;
      res.set("Cache-Control", "private, no-store");
      return res.status(201).json({
        ok: true,
        data: {
          protocolVersion: PROTOCOL_VERSION,
          session: { id: created.sessionId, expiresAt: new Date(created.expiresAt).toISOString() },
          experience: { ...EXPERIENCE },
          launchUrl: `${launchBase}${arenaPath(getRoom(roomId))}#ticket=${created.ticket}`
        }
      });
    });

    app.get("/api/game/destinations", (req, res) => {
      res.set("Cache-Control", "private, no-store");
      const resolved = readSession(req);
      if (!resolved) return res.status(401).json({ ok: false, error: { code: "ARENA_SESSION_INVALID", message: "Arena session is invalid or expired" } });
      const { session } = resolved;
      const destinations = ROOMS.map(room => {
        const allowed = canEnterRoom(room, session.authorizationIdentity);
        return { id: room.id, name: room.name, category: room.category, allowed,
          path: allowed ? arenaPath(room, true) : null, lockedReason: allowed ? null : room.lockedReason };
      });
      return res.json({ ok: true, data: { currentRoom: session.roomId, destinations,
        currentPath: arenaPath(getRoom(session.roomId), session.internalPushupVideo) } });
    });

    // Keep the source usable until the browser has loaded the target shell.
    // One pending capability per source. Never accepted by launch exchange.
    app.post("/api/game/transfer", (req, res) => {
      res.set("Cache-Control", "private, no-store");
      const fail = (status, code) => res.status(status).json({ ok: false, error: { code } });
      const source = readSession(req);
      if (!source) return fail(401, "ARENA_SESSION_INVALID");
      const { session } = source;
      if (!req.is("application/json") || req.get("x-arena-session") !== session.sessionId ||
          (req.auth?.userId && req.auth.userId !== session.userId)) return fail(403, "SESSION_MISMATCH");
      const room = getRoom(req.body?.roomId);
      if (!room || room.id === session.roomId) return fail(422, "INVALID_DESTINATION");
      if (!canEnterRoom(room, session.authorizationIdentity)) return fail(403, "WORLD_ROOM_FORBIDDEN");
      const pending = session.transfer;
      if (!Object.hasOwn(req.body, "ticket")) {
        if (pending?.expiresAt > now()) return fail(409, "TRANSFER_PENDING");
        const ticket = crypto.randomBytes(32).toString("base64url");
        const expiresAt = Math.min(now() + 30000, session.expiresAt, session.sourceTokenExpiresAt ?? Infinity);
        session.transfer = { ticket, expiresAt, roomId: room.id };
        return res.status(201).json({ ok: true, data: { ticket, expiresAt, path: arenaPath(room, true) } });
      }
      if (!pending || pending.expiresAt <= now() || pending.roomId !== room.id ||
          pending.ticket !== req.body.ticket) return fail(409, "TRANSFER_INVALID");
      delete session.transfer;
      const auth = { ...session.authorizationIdentity, jti: session.sourceTokenId, expiresAt: session.sourceTokenExpiresAt };
      const next = { ...session, sessionId: crypto.randomUUID(), roomId: room.id, arrival: room.arrival,
        credentialIssuedAt: now(), internalPushupVideo: room.id === "lions_den" &&
          options.canRecordPushupVideo?.({ auth }) === true };
      try {
        const descriptor = bootstrap(next);
        if (!descriptor.avatar) next.internalPushupVideo = false;
      } catch (error) { return avatarError(res, error); }
      // Commit synchronously so two redemptions cannot both succeed.
      const credential = crypto.randomBytes(32).toString("base64url");
      arenaSessions.set(credential, next);
      retire(source.credential);
      res.cookie(ARENA_COOKIE, credential, cookieOptions(Math.max(1, next.expiresAt - now())));
      return res.json({ ok: true, data: { roomId: room.id, path: arenaPath(room, true) } });
    });

    app.get("/api/game/config", (_req, res) => {
      res.set("Cache-Control", "no-store");
      return res.status(200).json({
        ok: true,
        data: {
          protocolVersion: PROTOCOL_VERSION,
          experience: { ...EXPERIENCE },
          returnUrl: canonicalReturnUrl()
        }
      });
    });

    app.post("/api/game/session-exchange", (req, res) => {
      const exchanged = exchangeTicket(req.body?.ticket);
      if (exchanged && !sourceValid(exchanged.session)) {
        arenaSessions.delete(exchanged.credential);
        return res.status(401).json({ ok: false, error: { code: "ARENA_SESSION_INVALID" } });
      }
      if (!exchanged) return res.status(401).json({ ok: false, error: { code: "ARENA_SESSION_INVALID", message: "Arena launch session is invalid or expired" } });
      res.cookie(ARENA_COOKIE, exchanged.credential, cookieOptions(Math.max(1, exchanged.session.expiresAt - now())));
      res.set("Cache-Control", "private, no-store");
      return res.status(200).json({
        ok: true,
        data: {
          ready: true,
          roomId: exchanged.session.roomId || "lions_den",
          session: { id: exchanged.session.sessionId, expiresAt: new Date(exchanged.session.expiresAt).toISOString() },
          experience: { ...EXPERIENCE }
        }
      });
    });

    app.get("/api/game/bootstrap", (req, res) => {
      res.set("Cache-Control", "private, no-store");
      res.vary("Cookie");
      const resolved = readSession(req);
      if (!resolved) return res.status(401).json({ ok: false, error: { code: "ARENA_SESSION_INVALID", message: "Arena session is invalid or expired" } });
      try {
        return res.status(200).json({ ok: true, data: bootstrap(resolved.session) });
      } catch (error) {
        return avatarError(res, error);
      }
    });

    app.get(AVATAR_ASSET_PATH, (req, res, next) => {
      res.set("Cache-Control", "private, no-store");
      res.vary("Cookie");
      const resolved = readSession(req);
      if (!resolved) return res.status(401).json({ ok: false, error: { code: "ARENA_SESSION_INVALID", message: "Arena session is invalid or expired" } });
      try {
        const asset = avatarBridge.read(resolved.session.userId, req.query.version);
        res.type("model/gltf-binary");
        res.set("X-PocketPT-Avatar-Version", asset.profileVersion);
        return res.sendFile(asset.path, { cacheControl: false, lastModified: false }, (error) => {
          if (!error) return;
          if (res.headersSent) return next(error);
          return avatarError(res, error);
        });
      } catch (error) {
        return avatarError(res, error);
      }
    });

    app.delete("/api/game/session", (req, res) => {
      const resolved = readSession(req);
      if (resolved) arenaSessions.delete(resolved.credential);
      res.clearCookie(ARENA_COOKIE, cookieOptions(0));
      res.set("Cache-Control", "private, no-store");
      return res.status(200).json({ ok: true, data: { ended: true } });
    });

    app.get("/api/game/build", (_req, res) => {
      const available = fs.existsSync(godotEntryPath);
      res.set("Cache-Control", "no-store");
      return res.status(available ? 200 : 503).json({
        ok: available,
        data: {
          protocolVersion: PROTOCOL_VERSION,
          experience: { ...EXPERIENCE },
          entryPath: "/game/push-up-arena/index.html",
          available
        }
      });
    });

    app.get("/arena/push-up", (req, res) => {
      res.set("Cache-Control", "no-store, no-cache, must-revalidate");
      // Presentation-only choice: canonical session exchange, cookies, bootstrap,
      // and Godot build remain unchanged. Keep workouts on the original shell.
      const { shell } = roomForMode(req.query.mode);
      return res.sendFile(path.join(rootDir, "public", shell));
    });
  }

  return {
    onTransferRetired(listener) { retirementListeners.add(listener); return () => retirementListeners.delete(listener); },
    register,
    createTicket,
    exchangeTicket,
    bootstrap,
    canonicalReturnUrl,
    parseCookies,
    readSession,
    prune,
    constants: { PROTOCOL_VERSION, EXPERIENCE, ARENA_COOKIE, ttlMs, godotEntryPath, frontendPublicUrl }
  };
}

module.exports = { createWorldBridge, PROTOCOL_VERSION, EXPERIENCE, ARENA_COOKIE };
