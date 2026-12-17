(() => {
  'use strict';
  const panel = document.getElementById('competitionPanel');
  if (!panel || new URLSearchParams(location.search).get('avatarSetup') === 'community') return;
  panel.hidden = false;
  const content = document.getElementById('competitionContent');
  const mine = '/api/me/challenges/pushup/video-attempts';
  const board = '/api/challenges/pushup/video-leaderboard';
  const token = () => window.AuthStateRuntime?.getAuthToken();
  let generation = 0, page = 0, showing, timer;
  function add(parent, tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  }
  function link(parent, label, href) { add(parent,'a',label).href = href; }
  function action(parent,label,run) {
    const button = add(parent,'button',label);
    button.type = 'button';
    button.onclick = run;
  }
  function clear() {
    ++generation;
    clearTimeout(timer);
    content.replaceChildren();
  }
  const messages = {
    conditional:'Complete payment before the cutoff to keep this run eligible. Rankings and rewards require paid membership.',
    expired:'The trial conversion deadline passed without confirmed timely payment. A late upgrade requires a new paid run.',
    free:'This run stays private. Join the paid community and complete a new run to compete.',
    inactive:'Paid membership is inactive. Your result stays private.',
    unconfirmed:'We could not confirm paid eligibility for this run. It stays private.',
    historical:'This saved result has no eligibility record and stays private.'
  };
  function result(a) {
    const card = add(content,'article','');
    add(card,'h3',a.officialCount === null ? 'Awaiting administrator verification.' : a.officialCount+' verified repetitions');
    add(card,'p',new Date(a.submittedAt).toLocaleString()+' · '+a.claimedCount+' submitted repetitions');
    if (a.officialCount === null) add(card,'p','Your attempt was received. Your official count will appear after review.');
    if (messages[a.eligibility]) add(card,'p',messages[a.eligibility]);
    if (a.eligibility === 'conditional') add(card,'p','Pay before midnight at the end of '+new Date(a.deadline-1).toLocaleDateString('en-US',{
      timeZone:'America/Chicago',year:'numeric',month:'long',day:'numeric'
    })+' (Dallas time).');
    if (a.rank) add(card,'strong','Official rank #'+a.rank+' · Rewards require administrator confirmation.');
    if (a.published || a.canPublish) {
      add(card,'p','Publication shares your alias, verified repetitions, date and rank with paid members. Only your best qualifying run appears.');
      action(card,a.published ? 'Withdraw consent' : 'Publish as '+a.alias,() => load({id:a.id,grant:!a.published}));
    }
  }
  function table(rows) {
    if (!rows.length) add(content,'p',page ? 'No more results.' : 'No published performances yet.');
    else {
      const table = add(content,'table','');
      const head = table.createTHead().insertRow();
      for (const label of ['Rank','Athlete','Verified repetitions','Date']) add(head,'th',label).scope='col';
      const body = table.createTBody();
      for (const a of rows) {
        const tr = body.insertRow();
        for (const value of [a.rank,a.displayName,a.officialCount,a.date]) tr.insertCell().textContent=value;
      }
    }
    if (page) action(content,'Previous',()=>{page--;load();});
    if (rows.length === 25) action(content,'Next',()=>{page++;load();});
  }
  async function load(change) {
    clear();
    const seq = generation;
    await window.AuthStateRuntime?.whenReady?.();
    if (seq !== generation) return;
    const auth = token();
    const active = () => seq === generation && auth === token() && !document.hidden;
    const official = location.hash === '#standings';
    showing = official || location.hash === '#results';
    if (!showing || document.hidden) return;
    add(content,'h2',official ? 'Milele Fit — Official Push-Up Leaderboard' : 'My Competition Results');
    if (official) add(content,'p','60-second competition. Administrator-verified performances. Exclusive to paid community members.');
    const status = add(content,'p','Loading…');
    status.setAttribute('role','status');
    if (!auth) {
      status.textContent='Sign in to continue.';
      link(content,'Sign in','#yourAvatar');
      return;
    }
    try {
      const request = (route,opts) => window.MaatApiClient.request(route,{cache:'no-store',...opts});
      if (change) {
        const saved=await request(mine+'/'+encodeURIComponent(change.id)+'/public-consent',{method:'PUT',body:{grant:change.grant}});
        if (!active()) return;
        if (!saved.ok) throw Error();
      }
      const response = await request(official ? board+'?offset='+page*25 : mine);
      if (!active()) return;
      if (response.response?.status === 403 && official) {
        status.textContent='Locked · Only paid community members can view standings, rank or qualify for rewards. You can still submit, view private results and share branded videos.';
        link(content,'Membership options','/membership.html');
        return;
      }
      if (!response.ok) throw Error();
      const data = response.payload.data;
      status.remove();
      if (official) table(data.standings);
      else {
        if (!data.attempts.length) add(content,'p','Your submitted attempts will appear here.');
        data.attempts.forEach(result);
        if (!data.paid) link(content,'Membership options','/membership.html');
        if (data.administrator) link(content,'Administrator verification','/push-up-challenge.html?internalVideoTest=1');
      }
      action(content,'Refresh',()=>load());
      timer = setTimeout(()=>{clear();action(content,'Reload private results',()=>load());},60000);
    } catch {
      if (!active()) return;
      status.textContent='Unable to confirm results. Check your sign-in and retry.';
      action(content,'Retry',()=>load());
    }
  }
  function navigate() {
    page = 0;
    load();
    if (['#results','#standings'].includes(location.hash)) panel.scrollIntoView({block:'start'});
  }
  window.addEventListener('hashchange',navigate);
  window.addEventListener('pagehide',clear);
  window.addEventListener('pageshow',navigate);
  window.addEventListener('auth:changed',()=>{clear();if(showing) load();});
  window.addEventListener('storage',()=>{if(showing) load();});
  document.addEventListener('visibilitychange',()=>document.hidden ? clear() : load());
  navigate();
})();
