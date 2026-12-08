'use strict';

const { ApiError, ok } = require('../lib/apiResponse');
const { normalizeCoachClub } = require('../repositories/rugbyClubStore');
const { createRateLimiter } = require('../middleware/rateLimit');
const { clubProvider, reservedIdentity, isClubCoach, isRugbyAdmin } = require('../rugby/clubAccess');

const coachAdminPath = /^\/api\/admin\/rugby\/(?:assessment-catalog|athlete-reviews(?:\/[^/]+(?:\/checkin-feedback)?)?|athletes\/[^/]+\/(?:assessment-records|assessment-positions|assessment-comparison|development-priorities(?:\/[a-f0-9-]+\/resistance-review)?))\/?$/i;
const clubTrainingPath = /^\/api\/(?:(?:me\/)?nutrition|me\/(?:independent-workouts|quick-workout)|sessions|workouts|progress\/dashboard)(?:\/|$)/i;

function validateClubSession(clubs) {
  return (req, _res, next) => {
    const auth = req.auth;
    if (auth && (reservedIdentity(auth.userId) || clubProvider(auth.provider))) {
      const club = clubProvider(auth.provider) && clubs.identity(auth);
      if (!club) throw new ApiError('UNAUTHENTICATED', 'Sign in again with your current club credentials', 401);
      auth.rugbyClub = club;
      if (/^\/api\/admin(?:\/|$)/i.test(req.path) && !(isClubCoach(auth) && coachAdminPath.test(req.path))) {
        throw new ApiError('FORBIDDEN', 'Club access is limited to Rugby HQ coaching tools', 403);
      }
    }
    return next();
  };
}

function hasClubTrainingAccess(req) {
  return isClubCoach(req.auth) && clubTrainingPath.test(req.path);
}

function installRugbyClubRoutes({ app, clubs, requireAuth, authorizationResolver, issueToken, asyncHandler }) {
  const deny = () => { throw new ApiError('FORBIDDEN', 'Access to this club workspace is restricted', 403); };
  const owner = (req, _res, next) => {
    if (!isRugbyAdmin(req.auth, authorizationResolver)) deny();
    next();
  };
  const coach = (req, _res, next) => {
    if (!isClubCoach(req.auth)) deny();
    next();
  };
  const writeLimit = createRateLimiter({ name: 'rugby-club-write', max: 15 });
  const loginLimit = createRateLimiter({ name: 'rugby-club-login', max: 20, key: req => req.ip });
  const clubLoginLimit = createRateLimiter({
    name: 'rugby-club-login-club', max: 80,
    key: req => normalizeCoachClub(req.body?.role === 'coach' && req.body?.clubName !== undefined
      ? req.body.clubName : req.body?.slug) || 'invalid'
  });
  const wrap = (handler, status = 200) => asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    return ok(res, req.requestId, handler(req), status);
  });
  const slug = req => req.auth.rugbyClub.slug;

  let activeAttempts = 0;
  app.post('/api/auth/rugby-club/login', loginLimit, clubLoginLimit, asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    if (activeAttempts >= 6) throw new ApiError('SIGN_IN_BUSY', 'Club sign-in is busy. Please try again.', 503);
    activeAttempts++;
    let principal;
    try {
      principal = await clubs.authenticate(req.body || {});
    } finally {
      activeAttempts--;
    }
    const club = principal && clubs.identity({ ...principal, providerVerified: true });
    if (!club) throw new ApiError('UNAUTHENTICATED', 'Club credentials were not accepted', 401);
    const token = issueToken({ ...principal, providerVerified: true, identityClass: 'provider_verified' });
    return res.json({ ok: true, token: token.token, user: {
      id: principal.userId, name: club.displayName, role: 'user', rugbyClub: club
    } });
  }));
  app.get('/api/admin/rugby-clubs/:slug', requireAuth, owner,
    wrap(req => clubs.roster(req.params.slug).club));
  app.put('/api/admin/rugby-clubs/:slug', requireAuth, owner, writeLimit,
    wrap(req => clubs.configure({ ...req.body, slug: req.params.slug })));
  app.get('/api/rugby/club/roster', requireAuth, coach, wrap(req => clubs.roster(slug(req))));
  app.post('/api/rugby/club/players', requireAuth, coach, writeLimit,
    wrap(req => clubs.addPlayer(slug(req), req.body || {}), 201));
  app.post('/api/rugby/club/players/:athleteId/sign-in-id', requireAuth, coach, writeLimit,
    wrap(req => clubs.resetPlayerKey(slug(req), req.params.athleteId)));
  app.put('/api/rugby/club/team-code', requireAuth, coach, writeLimit,
    wrap(req => clubs.setTeamCode(slug(req), req.body?.code)));
}

module.exports = { validateClubSession, hasClubTrainingAccess, installRugbyClubRoutes };
