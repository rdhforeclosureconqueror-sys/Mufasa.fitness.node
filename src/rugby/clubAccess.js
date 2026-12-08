'use strict';

const { ApiError } = require('../lib/apiResponse');

const CLUB_COACH = 'rugby_club_coach';
const CLUB_PLAYER = 'rugby_club_player';
const clubProvider = provider => provider === CLUB_COACH || provider === CLUB_PLAYER;
const reservedIdentity = userId => /^rugby-club-/i.test(userId || '');
const verified = auth => Boolean(auth?.userId && auth.providerVerified === true &&
  auth.provider !== 'pilot_bypass' && auth.identityClass !== 'pilot_bypass');
const isRugbyAdmin = (auth, resolver) => verified(auth) && !clubProvider(auth.provider) &&
  ['admin', 'super_admin'].includes(resolver.resolveRole(auth).role);
const isClubCoach = auth => verified(auth) && auth.provider === CLUB_COACH && Boolean(auth.rugbyClub);

function requireRugbyCoach(auth, resolver, clubs, athleteId) {
  if (isRugbyAdmin(auth, resolver)) return;
  if (!isClubCoach(auth) || !clubs) throw new ApiError('FORBIDDEN', 'Admin required', 403);
  if (athleteId !== undefined && !clubs.hasPlayer(auth.rugbyClub.slug, athleteId)) {
    throw new ApiError('ATHLETE_UNAVAILABLE', 'Athlete unavailable', 404);
  }
}

module.exports = { CLUB_COACH, CLUB_PLAYER, clubProvider, reservedIdentity, isRugbyAdmin, isClubCoach, requireRugbyCoach };
