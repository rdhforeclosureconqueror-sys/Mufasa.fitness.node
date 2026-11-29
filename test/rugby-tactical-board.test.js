"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../public/rugby-tactical-board.js'),'utf8'),page=fs.readFileSync(require.resolve('../public/rugby-player.html'),'utf8');
test('original board loads after shared catalog within the authenticated HQ',()=>{assert.match(page,/AuthNavigation\?\.requireUser/);assert.match(page,/dataScript.onload/);assert.match(page,/rugby-playbook-data.js/);assert.match(source,/MilelePlaybook/);});
test('board offers plan-first units, defense and cancellable playback',()=>{for(const token of ['data-play','data-format','data-defense','data-receiver','data-watch','data-pause','data-reset','data-next','requestAnimationFrame','cancelAnimationFrame','aria-live="polite"','prefers-reduced-motion'])assert.ok(source.includes(token),token);assert.ok(source.indexOf('aria-label="Playbook playback"')>source.indexOf('</svg>'));});
