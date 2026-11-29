'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),book=require('../public/rugby-playbook-data');
test('replaying an original combination restores every position and the initial ball owner',()=>{
 const first=book.scenario('m03','3v3','drift');const replay=book.scenario('m03','3v3','drift');assert.deepEqual(first.frames[0],replay.frames[0]);assert.equal(replay.frames[0].owner,0);assert.notDeepEqual(first.frames[0].attack,first.frames[2].attack);
});
test('all original designs identify validation status rather than claiming official approval',()=>{for(const p of book.plays){assert.match(p.evidence,/Original teaching design/);assert.match(p.evidence,/pending/);assert.equal(p.coachApproved,undefined);}});
