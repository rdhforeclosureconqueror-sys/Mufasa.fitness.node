'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { saqWeeks, renderSaqWeeks } = require('../public/rugby-saq');
const { drills } = require('../data/rugby/full-xv-assessments/field-drills.v1.json');

const days = saqWeeks.flat();
const publicPage = name => readFileSync(path.join(__dirname, '..', 'public', name), 'utf8');

test('each of the 21 ordered days pairs catalog-backed ladder and cone work', () => {
  assert.deepEqual(saqWeeks.map(week => week.length), [7, 7, 7]);
  assert.deepEqual(days.map(session => session.day), Array.from({ length: 21 }, (_, index) => index + 1));
  for (const session of days) {
    assert.equal(drills[session.ladder.id].focus, 'footwork');
    assert(['cut', 'sprint'].includes(drills[session.cone.id].focus));
    assert(session.ladder.cue && session.cone.cue);
  }
});

test('the two checks share a protocol and technique days and solo alternatives are present', () => {
  assert.deepEqual(days[0].warmup, days[20].warmup);
  assert.deepEqual(days[0].balance, days[20].balance);
  assert.deepEqual(days[0].ladder, days[20].ladder);
  assert.deepEqual(days[0].cone, days[20].cone);
  assert.equal(days[0].effort, 'Check-in');
  assert.equal(days[20].effort, 'Check-in');
  assert(saqWeeks.every(week => week.some(day => day.effort === 'Easy')));
  for (const day of [17, 19]) assert.match(days[day - 1].cone.cue, /Solo option/);
});

test('each day offers dynamic and Warrior warm-ups with an easy transition to field work', () => {
  for (const day of days) {
    const { dynamic, warrior, bridge } = day.warmup;
    assert.match(dynamic[0], /walking or marching/);
    assert.match(dynamic.join(' '), /calf raises/);
    assert.equal(dynamic.some(cue => /pogo hops/.test(cue)), day.effort === 'Practice');
    assert.match(warrior[0], /walking or marching/);
    assert.match(warrior.join(' '), /Warrior I .*Warrior II/);
    assert.match(bridge, /ladder pattern and the first cone route/);
  }
});

test('all 21 days have an outdoor balance drill with grounded easy days', () => {
  assert(days.every(day => day.balance.name && day.balance.cue));
  assert(days.filter(day => day.effort === 'Easy').every(day => !/hop|bound|jump/i.test(day.balance.cue)));
  assert.match(days[15].balance.cue, /coach has already checked your jump-land control/);
  assert.match(days[16].balance.cue, /step and stick/);
  assert.match(publicPage('rugby-saq.html'), /Tuesday and Thursday before practice/);
  assert.match(publicPage('rugby-saq.html'), /finisher reward/);
});

test('the page renders ordered daily cards with links from both Rugby HQ entrances', () => {
  const element = tag => ({ tag, children: [], append(...children) { this.children.push(...children); } });
  const weeks = new Map(saqWeeks.map((_, index) => [`saq-week-${index + 1}`, element('div')]));
  const doc = { createElement: element, getElementById: id => weeks.get(id) };
  renderSaqWeeks(doc);
  const cards = [...weeks.values()].flatMap(week => week.children);
  assert.equal(cards.length, 21);
  assert(cards[0].open);
  cards.forEach((card, i) => {
    assert.equal(card.id, `saq-day-${i + 1}`);
    assert.equal(card.tag, 'details');
    assert.match(card.children[0].textContent, new RegExp(`^Day ${i + 1} ·`));
    const warmup = card.children[2];
    assert.equal(warmup.children[0].textContent, 'Warm-up');
    assert.deepEqual(warmup.children.map(node => node.tag), ['h3', 'p', 'ol', 'details', 'p']);
    assert.equal(warmup.children[3].children[0].textContent, 'Warrior flow option');
    assert.deepEqual(card.children[3].children.map(node => node.tag), ['dt', 'dd', 'dt', 'dd', 'dt', 'dd']);
    assert.match(card.children[3].children[2].textContent, /^Balance · /);
  });

  const shell = publicPage('rugby-saq.html');
  for (const id of weeks.keys()) assert(shell.includes(`id="${id}"`));
  assert.match(shell, /<script src="\/rugby-saq\.js" defer>/);
  for (const entry of ['rugby.html', 'rugby-player.html']) assert.match(publicPage(entry), /href="\/rugby-saq\.html"/);
});
