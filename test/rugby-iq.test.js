'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const quiz=require('../public/rugby-iq-data'),book=require('../public/rugby-playbook-data');
test('every question and every offered call uses a valid shared simulation',()=>{
 assert.equal(quiz.questions.length,6);assert.equal(new Set(quiz.questions.map(q=>q.id)).size,6);
 for(const q of quiz.questions){
  assert.ok(q.options.some(o=>o.accepted));assert.ok(q.options.some(o=>!o.accepted));
  assert.equal(new Set(q.options.map(o=>o.id)).size,q.options.length);
  const scene=book.scenario(q.seed,q.format,q.defense,'carry');
  assert.equal(scene.frames[0].attack.length,Number(q.format[0]));assert.equal(scene.frames[0].defense.length,Number(q.format[2]));
  for(const o of q.options){const replay=book.scenario(o.play,q.format,q.defense,o.receiver);assert.ok(replay.frames.at(-1).terminal);const result=quiz.evaluate(q.id,o.id);assert.equal(result.correct,o.accepted);assert.equal(result.feedback,o.why);assert.ok(result.feedback.length>60);}
 }
});
test('scoring accepts alternatives and supported retention rather than one universal counter',()=>{
 for(const id of ['narrow-edge','hold-four'])assert.equal(quiz.getQuestion(id).options.filter(o=>o.accepted).length,2);
 assert.equal(quiz.evaluate('rush-time','retain').correct,true);assert.equal(quiz.evaluate('rush-time','deep').correct,false);
 assert.equal(quiz.evaluate('hold-four','force').correct,false);assert.equal(quiz.evaluate('wide-seam','unders').correct,true);
 assert.throws(()=>quiz.evaluate('missing','give'));assert.throws(()=>quiz.evaluate('fix-one','missing'));
});
test('new attempt shuffles copies without changing the catalog or answer key',()=>{
 const before=JSON.stringify(quiz.questions),shuffled=quiz.shuffled(quiz.questions,()=>0);
 assert.equal(JSON.stringify(quiz.questions),before);assert.notEqual(shuffled,quiz.questions);assert.equal(shuffled.length,6);assert.deepEqual(new Set(shuffled),new Set(quiz.questions));assert.notEqual(shuffled[0].id,quiz.questions[0].id);
});
