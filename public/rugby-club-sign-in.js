'use strict';

(() => {
  const query = new URLSearchParams(location.search);
  const slug = query.get('club');
  const player = query.get('role') === 'player';
  const form = document.getElementById('sign-in');
  const status = document.getElementById('status');
  const username = document.getElementById('username');
  const secret = document.getElementById('secret');
  const submit = form.querySelector('button');
  document.getElementById('title').textContent = slug === 'quinns'
    ? (player ? 'Quinns player sign-in' : 'Quinns coaching staff sign-in')
    : (player ? 'Club player sign-in' : 'Coach sign-in');
  if (player) {
    document.querySelector('#username-label span').textContent = 'Private player sign-in ID';
    document.querySelector('#secret-label span').textContent = 'Team code';
  } else if (slug) {
    username.value = slug.toLowerCase() === 'quinns' ? 'DallasHarlequins' : slug;
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    submit.disabled = true;
    status.textContent = 'Signing in…';
    try {
      const response = await fetch(MaatApiClient.resolve('/api/auth/rugby-club/login'), {
        method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(player
          ? { slug: slug || 'quinns', role: 'player', username: username.value.trim(), secret: secret.value }
          : { role: 'coach', clubName: username.value, secret: secret.value })
      });
      if (response.status === 429) throw Error('Too many attempts. Wait a moment and try again.');
      if (response.status === 401) throw Error('Check your club sign-in details and try again.');
      const payload = await response.json();
      if (!response.ok || !payload.token) throw Error('Club sign-in is temporarily unavailable.');
      const session = await AuthStateRuntime.refreshAuthStatus({ token: payload.token, rememberMe: false, reason: 'rugby-club-sign-in' });
      if (!session.ok) throw Error('Could not verify your club session. Try again.');
      const target = AuthNavigation.normalizeReturnTo(query.get('returnTo'), player ? '/rugby-player.html' : '/rugby.html');
      location.replace(target);
    } catch (error) {
      status.textContent = error.message || 'Club sign-in is unavailable.';
    } finally {
      secret.value = '';
      submit.disabled = false;
    }
  });
})();
