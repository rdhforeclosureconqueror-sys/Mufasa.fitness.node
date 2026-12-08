'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomBytes, randomUUID, scrypt, scryptSync, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const { ApiError } = require('../lib/apiResponse');
const { CLUB_COACH, CLUB_PLAYER } = require('../rugby/clubAccess');

const slugPattern = /^[a-z0-9][a-z0-9-]{1,39}$/;
const quinnsSlug = 'quinns';
const quinnsClubName = 'dallasharlequins';

function normalizeCoachClub(value) {
  if (typeof value !== 'string' || value.length > 64) return null;
  const name = value.trim().toLowerCase();
  if (name.replaceAll(/\s/g, '') === quinnsClubName) return quinnsSlug;
  return slugPattern.test(name) ? name : null;
}

const playerKeyPattern = /^[A-Za-z0-9_-]{24}$/;
const sessionRevision = () => randomBytes(18).toString('base64url');
const digest = secret => createHash('sha256').update(secret).digest('hex');
const dummy = { salt: '0'.repeat(32), hash: '0'.repeat(128) };
const deriveSecret = promisify(scrypt);
const secretOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

function hashSecret(secret) {
  const salt = randomBytes(16).toString('hex');
  return { salt, hash: scryptSync(secret, salt, 64, secretOptions).toString('hex'), rev: sessionRevision() };
}

function matchesSecret(secret, record) {
  const { salt, hash } = record || dummy;
  const derived = scryptSync(secret, salt, 64, secretOptions);
  return Boolean(timingSafeEqual(derived, Buffer.from(hash, 'hex')) && record);
}

async function verifyLoginSecret(secret, record) {
  const { salt, hash } = record || dummy;
  const derived = await deriveSecret(secret, salt, 64, secretOptions);
  return Boolean(timingSafeEqual(derived, Buffer.from(hash, 'hex')) && record);
}

function validSecret(secret) {
  return typeof secret === 'string' && secret.trim().length >= 15 && Buffer.byteLength(secret) <= 256;
}

function publicClub(club) {
  return { slug: club.slug, name: club.name, coachUsername: club.coachUsername, playerCodeSet: Boolean(club.teamCode) };
}

function publicPlayer({ athleteId, name }) {
  return { athleteId, name };
}

function clubError(code, message, status = 400) {
  return new ApiError(code, message, status);
}

function createRugbyClubStore({ directory, userStore }) {
  function read(slug) {
    if (typeof slug !== 'string' || !slugPattern.test(slug)) return null;
    try {
      return JSON.parse(fs.readFileSync(path.join(directory, slug + '.json'), 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }

  // The canonical backend uses one writer on the persistent disk. Each club update
  // is a synchronous read/modify/replace, so requests in that process cannot interleave.
  function write(club) {
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const destination = path.join(directory, club.slug + '.json');
    const temporary = destination + '.' + randomUUID() + '.tmp';
    try {
      fs.writeFileSync(temporary, JSON.stringify(club), { mode: 0o600, flag: 'wx' });
      fs.renameSync(temporary, destination);
    } finally {
      fs.rmSync(temporary, { force: true });
    }
  }

  function requiredClub(slug) {
    const club = read(slug);
    if (!club) throw clubError('CLUB_UNAVAILABLE', 'Club unavailable', 404);
    return club;
  }

  function clubRecord(slug) {
    return read(slug) || { slug, coachId: 'rugby-club-coach-' + randomUUID(), players: [], teamCode: null };
  }

  function activateQuinns(verifier) {
    if (!verifier) return;
    const match = /^([a-f0-9]{32}):([a-f0-9]{128})$/.exec(verifier);
    if (!match) throw new Error('Invalid Quinns coach password verifier format');
    const club = clubRecord(quinnsSlug);
    if (club.quinnsActivationComplete) return;
    const [, salt, hash] = match;
    Object.assign(club, {
      name: 'Dallas Harlequins',
      coachUsername: quinnsClubName,
      coachSecret: { salt, hash, rev: sessionRevision() },
      quinnsActivationComplete: true
    });
    write(club);
  }

  function configure({ slug, name, coachUsername, password }) {
    if (typeof slug !== 'string' || !slugPattern.test(slug) || slug === quinnsClubName ||
        typeof name !== 'string' || !name.trim() || name.trim().length > 100 ||
        typeof coachUsername !== 'string' || !/^[a-z0-9][a-z0-9._-]{2,39}$/.test(coachUsername) ||
        !validSecret(password)) {
      throw clubError('INVALID_CLUB', 'Enter a valid club, coach username and password of at least 15 characters.');
    }
    const club = clubRecord(slug);
    if (club.teamCode && matchesSecret(password, club.teamCode)) {
      throw clubError('REUSED_CREDENTIAL', 'Choose a password different from the player team code.');
    }
    Object.assign(club, { name: name.trim(), coachUsername, coachSecret: hashSecret(password) });
    write(club);
    return publicClub(club);
  }

  function roster(slug) {
    const club = requiredClub(slug);
    return { club: publicClub(club), players: club.players.map(publicPlayer) };
  }

  function addPlayer(slug, { name, requestId }) {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 120 ||
        typeof requestId !== 'string' || !/^[a-f0-9-]{36}$/i.test(requestId)) {
      throw clubError('INVALID_PLAYER', 'Enter a player name and a valid submission ID.');
    }
    const club = requiredClub(slug);
    const existing = club.players.find(player => player.requestId === requestId);
    if (existing) throw clubError('PLAYER_SAVED', 'This player was already added. Open the roster to replace their sign-in ID if needed.', 409);
    if (club.players.length >= 300) throw clubError('ROSTER_LIMIT', 'This club has reached its roster limit.', 409);
    const athleteId = 'rugby-club-player-' + randomUUID();
    const player = { athleteId, name: name.trim(), requestId };
    // A failed club save can only leave an inaccessible user record.
    userStore.saveUser({ ...userStore.loadUser(athleteId), displayName: player.name });
    club.players.push(player);
    return replacePlayerKey(club, player);
  }

  function replacePlayerKey(club, player) {
    const playerKey = sessionRevision();
    player.keyHash = digest(playerKey);
    player.rev = sessionRevision();
    write(club);
    return { ...publicPlayer(player), playerKey };
  }

  function resetPlayerKey(slug, athleteId) {
    const club = requiredClub(slug);
    const player = club.players.find(item => item.athleteId === athleteId);
    if (!player) throw clubError('ATHLETE_UNAVAILABLE', 'Athlete unavailable', 404);
    return replacePlayerKey(club, player);
  }

  function setTeamCode(slug, code) {
    if (!validSecret(code)) throw clubError('INVALID_TEAM_CODE', 'Choose a team code of at least 15 characters.');
    const club = requiredClub(slug);
    if (matchesSecret(code, club.coachSecret) || (club.teamCode && matchesSecret(code, club.teamCode))) {
      throw clubError('REUSED_CREDENTIAL', 'Choose a new team code different from the coaching password and current team code.');
    }
    club.teamCode = hashSecret(code);
    write(club);
    return publicClub(club);
  }

  async function authenticate({ slug, role, username, clubName, secret }) {
    if (typeof secret !== 'string' || Buffer.byteLength(secret) > 256) return null;
    if (role === 'coach') {
      const byClubName = clubName !== undefined;
      const club = read(byClubName ? normalizeCoachClub(clubName) : slug);
      if (!(await verifyLoginSecret(secret, club?.coachSecret))) return null;
      if (!byClubName && (typeof username !== 'string' || username.length > 64 ||
          username.trim().toLowerCase() !== club.coachUsername)) return null;
      return { userId: club.coachId, provider: CLUB_COACH, providerSubject: club.slug + ':' + club.coachSecret.rev };
    }
    if (role !== 'player' || typeof username !== 'string') return null;
    const club = read(slug);
    const keyHash = playerKeyPattern.test(username) ? digest(username) : null;
    const player = keyHash && club?.players.find(item => item.keyHash === keyHash);
    if (!(await verifyLoginSecret(secret, club?.teamCode)) || !player) return null;
    return { userId: player.athleteId, provider: CLUB_PLAYER, providerSubject: [slug, club.teamCode.rev, player.rev].join(':') };
  }

  function identity(auth) {
    if (auth.providerVerified !== true || typeof auth.providerSubject !== 'string') return null;
    const [slug, ...revisions] = auth.providerSubject.split(':');
    const club = read(slug);
    if (!club) return null;
    if (auth.provider === CLUB_COACH && auth.userId === club.coachId &&
        revisions.length === 1 && revisions[0] === club.coachSecret.rev) {
      return { ...publicClub(club), role: 'coach', displayName: club.name + ' Coaching Staff' };
    }
    if (auth.provider === CLUB_PLAYER && revisions.length === 2 && revisions[0] === club.teamCode?.rev) {
      const player = club.players.find(item => item.athleteId === auth.userId && item.rev === revisions[1]);
      if (player) return { slug: club.slug, role: 'player', displayName: player.name };
    }
    return null;
  }

  return { configure, activateQuinns, roster, addPlayer, resetPlayerKey, setTeamCode, authenticate, identity,
    coachId: slug => requiredClub(slug).coachId,
    hasPlayer: (slug, athleteId) => Boolean(read(slug)?.players.some(player => player.athleteId === athleteId)) };
}

module.exports = { createRugbyClubStore, normalizeCoachClub };
