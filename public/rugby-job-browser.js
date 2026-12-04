'use strict';

window.createRugbyJobBrowser = (container, openCapture) => {
  const groups = [['backs', 'Backs'], ['forwards', 'Forwards']];
  let catalog;
  let group;
  let position;
  let job;

  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function button(label, action) {
    const node = element('button', label);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }

  function show(change) {
    change();
    render();
    container.querySelector('[data-job-heading]').focus();
  }

  function renderAssessment(body) {
    const candidate = catalog.candidateAssessments.find(item => item.id === job.assessment);
    body.append(element('p', job.observe));
    if (!candidate) {
      body.append(element('p', job.assessment
        ? 'The assessment guide is temporarily unavailable.'
        : 'A capture procedure still needs to be defined for this job.'));
      return;
    }

    body.append(element('h3', candidate.name));
    const procedure = element('details', '');
    procedure.append(element('summary', 'Procedure and review criteria'), element('p', candidate.procedure));
    const criteria = element('ul', '');
    for (const criterion of candidate.validityCriteria) criteria.append(element('li', criterion));
    procedure.append(criteria, element('p', candidate.stopRule));
    body.append(procedure);

    const guide = element('a', 'Open full assessment guide');
    guide.href = '/rugby-assessment-guides/' + encodeURIComponent(candidate.id) + '.html';
    body.append(guide);

    if (candidate.id === 'aerial_backfield' && job.job === 'Recover a kick behind') {
      const supporting = element('details', '');
      supporting.append(element('summary', 'Supporting tests'));
      for (const [id, name, purpose] of [
        ['acceleration_20m', '20 m acceleration', 'Helps examine pursuit speed.'],
        ['cod_505_left', '505 turn — left', 'Helps examine braking and a planned turn on the left.'],
        ['cod_505_right', '505 turn — right', 'Helps examine braking and a planned turn on the right.']
      ]) {
        const row = element('p', '');
        const link = element('a', name);
        link.href = '/rugby-assessment-guides/' + id + '.html';
        row.append(link, document.createTextNode(' · ' + purpose));
        supporting.append(row);
      }
      body.append(supporting);
    }

    const protocols = catalog.protocols.filter(item => item.candidateId === candidate.id);
    if (protocols.length) {
      for (const protocol of protocols) {
        body.append(button('Record · ' + protocol.name, () => openCapture(candidate.id, protocol.id, position.number, job.job)));
      }
    } else {
      body.append(element('p', 'This assessment needs a registered local procedure before you can record it.'));
      if (catalog.canConfigure) {
        body.append(button('Open procedure registration', () => openCapture(candidate.id, null, position.number, job.job)));
      }
    }
  }

  function render() {
    const title = element('h2', job?.job || (position ? position.number + ' · ' + position.name : groups.find(([id]) => id === group)?.[1] || 'Rugby jobs by position'));
    title.tabIndex = -1;
    title.dataset.jobHeading = '';
    const body = element('div', '');
    if (job) {
      body.append(button('Back to ' + position.name + ' jobs', () => show(() => { job = null; })));
      renderAssessment(body);
    } else if (position) {
      body.append(button('Back to positions', () => show(() => { position = null; })));
      for (const [phase, jobs] of Object.entries(window.RugbyPositionJobs[position.number])) {
        body.append(element('h3', phase));
        const list = element('div', '');
        list.className = 'rugby-job-cards';
        for (const entry of jobs) list.append(button(entry.job, () => show(() => { job = entry; })));
        body.append(list);
      }
    } else if (group) {
      body.append(button('Back to Backs and Forwards', () => show(() => { group = null; })));
      const list = element('div', '');
      list.className = 'rugby-job-cards';
      for (const profile of catalog.positionProfiles.filter(item => item.unit === group && window.RugbyPositionJobs[item.number])) {
        list.append(button(profile.number + ' · ' + profile.name, () => show(() => { position = profile; })));
      }
      body.append(list);
    } else {
      const list = element('div', '');
      list.className = 'rugby-job-cards';
      for (const [id, label] of groups) list.append(button(label, () => show(() => { group = id; })));
      body.append(list);
    }
    container.replaceChildren(title, body);
  }

  return {
    update(nextCatalog) {
      catalog = nextCatalog;
      render();
    }
  };
};
