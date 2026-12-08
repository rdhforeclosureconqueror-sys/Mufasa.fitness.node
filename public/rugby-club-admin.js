'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const status = $('status');
  const setupMode = new URLSearchParams(location.search).get('view') === 'setup';
  const trainingTools = [
    ['Assessment capture', '/rugby-assessments.html'],
    ['Athlete evidence review', '/rugby-athlete-review.html'],
    ['Development priorities', '/rugby-development-review.html']
  ];
  let players = [];
  let selectedId;
  let token;
  let clubSlug;
  let pendingPlayer;
  let busy = false;

  function signInLink(slug, role = 'coach') {
    const query = new URLSearchParams({ club: slug });
    if (role === 'player') query.set('role', 'player');
    return '/rugby-club-sign-in.html?' + query;
  }

  async function request(path, method = 'GET', body) {
    const headers = { Authorization: 'Bearer ' + token };
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch(MaatApiClient.resolve(path), {
      method, headers, body: body && JSON.stringify(body), cache: 'no-store'
    });
    const payload = await response.json().catch(() => ({}));
    if (token !== AuthStateRuntime.getAuthToken()) throw Error('Account changed.');
    if (response.status === 401 && clubSlug) location.replace(signInLink(clubSlug));
    if (!response.ok || payload.ok !== true) throw Error(payload.error?.message || 'Request unavailable. Try again.');
    return payload.data;
  }

  function setStatus(message) {
    status.textContent = message;
  }

  function focusPlayer(player) {
    selectedId = player.athleteId;
    $('player-name').textContent = player.name;
    const links = trainingTools.map(([text, path]) => {
      const link = document.createElement('a');
      link.href = path + '?' + new URLSearchParams({ athleteId: player.athleteId });
      link.textContent = text;
      return link;
    });
    $('player-tools').replaceChildren(...links);
    $('player-details').hidden = false;
    $('player-name').tabIndex = -1;
    $('player-name').focus();
  }

  function renderRoster() {
    const query = $('search').value.trim().toLowerCase();
    const rows = players.filter(player => player.name.toLowerCase().includes(query)).map(player => {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = player.name;
      button.addEventListener('click', () => focusPlayer(player));
      row.append(button);
      return row;
    });
    if (!rows.length) {
      const message = document.createElement('li');
      message.textContent = players.length ? 'No matching players.' : 'Add your first player.';
      rows.push(message);
    }
    $('roster').replaceChildren(...rows);
  }

  function setCodeStatus(club) {
    $('code-status').textContent = club.playerCodeSet ? 'A team code is set.' : 'Create a team code before players sign in.';
  }

  function clearIssued() {
    $('issued-key').textContent = '';
    $('issued-title').textContent = '';
    $('issued').hidden = true;
  }

  function reveal(player) {
    $('issued-title').textContent = player.name + '’s private sign-in ID';
    $('issued-key').textContent = player.playerKey;
    $('issued').hidden = false;
  }

  function handle(formId, action) {
    const form = $(formId);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy) return;
      const button = form.querySelector('button');
      busy = button.disabled = true;
      try {
        await action(Object.fromEntries(new FormData(form)));
      } catch (error) {
        setStatus(error.message);
      } finally {
        const secret = form.querySelector('input[type=password]');
        if (secret) secret.value = '';
        busy = button.disabled = false;
      }
    });
  }

  handle('setup-form', async ({ slug, ...body }) => {
    const club = await request('/api/admin/rugby-clubs/' + encodeURIComponent(slug), 'PUT', body);
    $('coach-link').href = signInLink(club.slug);
    $('coach-link').hidden = false;
    setStatus(club.name + ' coaching account saved.');
  });

  handle('code-form', async body => {
    clearIssued();
    const club = await request('/api/rugby/club/team-code', 'PUT', body);
    setCodeStatus(club);
    setStatus('Team code saved.');
  });

  handle('player-form', async ({ name }) => {
    clearIssued();
    if (pendingPlayer?.name !== name) pendingPlayer = { name, requestId: crypto.randomUUID() };
    try {
      const player = await request('/api/rugby/club/players', 'POST', pendingPlayer);
      players.push({ athleteId: player.athleteId, name: player.name });
      pendingPlayer = null;
      $('player-form').reset();
      $('search').value = '';
      renderRoster();
      reveal(player);
      setStatus('Player added.');
    } catch (error) {
      const roster = await request('/api/rugby/club/roster').catch(() => null);
      if (roster) {
        players = roster.players;
        renderRoster();
      }
      throw error;
    }
  });

  $('reset-player').addEventListener('click', async () => {
    if (!selectedId || busy || !window.confirm('Replace this player’s sign-in ID and end their current sessions?')) return;
    const button = $('reset-player');
    busy = button.disabled = true;
    clearIssued();
    try {
      const player = await request('/api/rugby/club/players/' + encodeURIComponent(selectedId) + '/sign-in-id', 'POST');
      reveal(player);
      $('issued').scrollIntoView({ block: 'nearest' });
      setStatus('Player sign-in ID replaced.');
    } catch (error) {
      setStatus(error.message);
    } finally {
      busy = button.disabled = false;
    }
  });

  $('search').addEventListener('input', renderRoster);
  $('dismiss-key').addEventListener('click', clearIssued);
  $('sign-out').addEventListener('click', async () => {
    await AuthStateRuntime.logout({ redirect: false });
    location.replace(clubSlug ? signInLink(clubSlug) : '/login.html');
  });
  window.addEventListener('auth:changed', () => {
    if (token && token !== AuthStateRuntime.getAuthToken()) {
      players = [];
      selectedId = undefined;
      clearIssued();
      $('player-name').textContent = '';
      $('player-tools').replaceChildren();
      $('roster').replaceChildren();
      $('player-details').hidden = true;
      $('coach').hidden = true;
      $('setup').hidden = true;
      setStatus('Account changed. Reload to open the workspace for your current account.');
    }
  });

  async function start() {
    const session = await AuthNavigation.requireUser({ redirect: setupMode });
    if (!session.ok) {
      if (!setupMode && AuthNavigation.DEFINITIVE_FAILURES.has(session.reason)) {
        location.replace(signInLink(new URLSearchParams(location.search).get('club') || 'quinns'));
      } else if (!session.redirected) setStatus('Could not verify your session. Reload to retry.');
      return;
    }
    token = session.auth.token;
    if (setupMode && ['admin', 'super_admin'].includes(session.user.role)) {
      $('setup').hidden = false;
      setStatus('Create a club coaching account or replace its password.');
      return;
    }
    if (session.user.rugbyClub?.role !== 'coach' || setupMode) {
      setStatus(setupMode ? 'Administrator sign-in required.' : 'Sign in as coaching staff to open this workspace.');
      if (!setupMode) {
        const link = document.createElement('a');
        link.href = signInLink(new URLSearchParams(location.search).get('club') || 'quinns');
        link.textContent = 'Coaching staff sign-in';
        status.after(link);
      }
      return;
    }
    clubSlug = session.user.rugbyClub.slug;
    const { club, players: roster } = await request('/api/rugby/club/roster');
    players = roster;
    $('title').textContent = club.name + ' · Coaching Admin';
    $('player-link').href = signInLink(club.slug, 'player');
    $('sign-out').hidden = false;
    setCodeStatus(club);
    renderRoster();
    $('coach').hidden = false;
    setStatus('');
  }

  start().catch(error => setStatus(error.message));
})();
