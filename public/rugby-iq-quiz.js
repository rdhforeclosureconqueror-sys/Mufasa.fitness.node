(function(){
'use strict';
const host=document.getElementById('milele-rugby-iq'),book=window.MilelePlaybook,quiz=window.MileleRugbyIQ;
if(!host||!book||!quiz)return;
const defense=quiz.defenseReload;
let order,index,answers,locked,selected,mode;
const ns='http://www.w3.org/2000/svg';
host.innerHTML=`<section class="milele-iq"><p class="milele-kicker">MILELE FIT RUGBY ACADEMY · READ & CALL</p><h3>Rugby IQ Test</h3><p>Choose a practice set and read the field before you lock in your decision.</p><p>Practice score only · Results stay here until restart or reload.</p><div role="group" aria-label="Rugby IQ practice sets"><button type="button" data-iq-mode="attack" aria-pressed="true">Attack play calls</button><button type="button" data-iq-mode="defense" aria-pressed="false">Defense reload and turnover</button></div><p data-iq-progress></p><div data-iq-question><h4 data-iq-count></h4><svg class="milele-pitch" viewBox="0 0 400 300" role="img" aria-labelledby="iq-picture-title iq-picture-description"><title id="iq-picture-title">Read the defensive picture</title><desc id="iq-picture-description"></desc><defs><marker id="iq-defender-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="#ffb5ac"/></marker></defs><path d="M24 32H376V256H24Z M112 32V256 M200 32V256 M288 32V256" fill="#123c29" stroke="#8eaf99"/><g data-iq-pieces></g><text data-iq-direction x="24" y="283" fill="#fff" font-size="13">ATTACK → · Gold: attack · Red: defense + movement</text></svg><p data-iq-roles hidden>Gold P: you · Green D: inside, W: wing, X: tackler · Red C: carrier, 9: scrum-half, R: receiver, S: support</p><p data-iq-cue></p><fieldset><legend data-iq-prompt></legend><div data-iq-options></div></fieldset><button type="button" data-iq-submit disabled>Lock in my call</button><div data-iq-feedback role="status" aria-live="polite"></div><div data-iq-review hidden><button type="button" data-iq-replay>Watch my call in the simulator</button><button type="button" data-iq-recommended>Watch a supported call</button><p>Replay uses the same teaching engine and defensive policy. It illustrates the call; the coaching cue supplies context beyond this simplified model. A completed pass is not proof of success.</p></div><button type="button" data-iq-next hidden>Next situation</button></div><div data-iq-summary hidden tabindex="-1"><h4>Review your reads</h4><p data-iq-score></p><ul data-iq-results></ul><section data-iq-defense-review hidden><h4>Watch the full sequence</h4><p>Reset off W, cover the inside cut, win the ball when support is late, then reload behind the new carrier. In film, watch P’s first steps after the clear and where P is when D takes contact.</p><button type="button" data-iq-watch aria-expanded="false">Play defense replay</button><div data-iq-defense-media></div></section><button type="button" data-iq-restart>Try a new order</button></div><details><summary>How this training test works</summary><p>The score counts calls supported by each stated picture, including retention when no lane is available. It does not measure match performance. The questions are original coaching designs; field validation and national-team film comparisons remain pending.</p><p data-iq-source></p></details></section>`;
const root=host.firstElementChild,$=s=>root.querySelector(s);
for(const source of book.sources.slice(0,2)){const a=document.createElement('a');a.href=source.url;a.textContent=source.title;a.target='_blank';a.rel='noopener noreferrer';$('[data-iq-source]').append(a,document.createElement('br'));}
function element(name,attrs,parent,text){const node=document.createElementNS(ns,name);for(const [key,value]of Object.entries(attrs))node.setAttribute(key,String(value));if(text)node.textContent=text;parent.appendChild(node);return node;}
function point(a){return {x:24+a.x*11,y:32+a.y*8};}
function picture(q){const scene=book.scenario(q.seed,q.format,q.defense,'carry'),first=scene.frames[0],read=scene.frames[2],g=$('[data-iq-pieces]');g.replaceChildren();
 first.defense.forEach((d,i)=>{const a=point(d),b=point(read.defense[i]);element('path',{d:`M${a.x} ${a.y}L${b.x} ${b.y}`,stroke:'#ffb5ac','stroke-width':3,'marker-end':'url(#iq-defender-arrow)'},g);});
 for(const [list,defending]of [[read.attack,false],[read.defense,true]])list.forEach((a,i)=>{const pos=point(a);element('circle',{cx:pos.x,cy:pos.y,r:14,fill:defending?'#f39a91':'#f3d58a',stroke:'#10291c','stroke-width':2},g);element('text',{x:pos.x,y:pos.y+5,'text-anchor':'middle',fill:'#092219','font-size':15,'font-weight':900},g,a.number);if(!defending&&i===0)element('ellipse',{cx:pos.x-17,cy:pos.y,rx:6,ry:4,fill:'#fff6d3'},g);});
 $('[data-iq-count]').textContent=q.format.split('v').join(' attackers · ')+' defenders';$('[data-iq-cue]').textContent=q.cue;$('[data-iq-prompt]').textContent=q.prompt;$('desc').textContent=q.cue;
}
function defensePicture(q){
 const g=$('[data-iq-pieces]');
 g.replaceChildren();
 for(const [role,[x,y]] of Object.entries(q.markers)){
  const pos={x:24+(x-42)*352/676,y:32+(y-146)*224/332};
  if(role==='ball'){
   element('ellipse',{cx:pos.x,cy:pos.y,rx:6,ry:4,fill:'#fff6d3',stroke:'#10291c','stroke-width':1.5},g);
   continue;
  }
  const fill=role==='P'?'#f3d58a':['D','W','X'].includes(role)?'#78dfb0':'#f39a91';
  element('circle',{cx:pos.x,cy:pos.y,r:10,fill,stroke:'#10291c','stroke-width':2},g);
  element('text',{x:pos.x,y:pos.y+4,'text-anchor':'middle',fill:'#092219','font-size':12,'font-weight':900},g,role);
 }
 $('[data-iq-count]').textContent=defense.title;
 $('[data-iq-cue]').textContent=q.cue;
 $('[data-iq-prompt]').textContent=q.prompt;
 $('desc').textContent=q.cue;
}
function stopDefenseReplay(){
 $('[data-iq-defense-media]').replaceChildren();
 const button=$('[data-iq-watch]');
 button.setAttribute('aria-expanded','false');
 button.textContent='Play defense replay';
}
function show(){const q=order[index];locked=false;selected=null;root.dataset.question=q.id;root.dataset.state='question';$('[data-iq-progress]').textContent=`Situation ${index+1} of ${order.length}`;const isDefense=mode==='defense';
 $('[data-iq-roles]').hidden=!isDefense;
 $('[data-iq-direction]').textContent=isDefense
  ? (q.id==='reload-behind'?'← MILELE COUNTERATTACK':'OPPOSITION ATTACK →')
  : 'ATTACK → · Gold: attack · Red: defense + movement';
 if(isDefense)defensePicture(q);else picture(q);
 $('[data-iq-options]').replaceChildren();
 quiz.shuffled(q.options).forEach(o=>{const label=document.createElement('label'),input=document.createElement('input'),span=document.createElement('span');input.type='radio';input.name='rugby-iq-call';input.value=o.id;input.addEventListener('change',()=>{if(!locked){selected=o.id;$('[data-iq-submit]').disabled=false;}});span.textContent=o.label;label.append(input,span);$('[data-iq-options]').appendChild(label);});
 $('[data-iq-submit]').disabled=true;$('[data-iq-submit]').hidden=false;$('[data-iq-feedback]').textContent='';$('[data-iq-review]').hidden=true;$('[data-iq-next]').hidden=true;
}
function restart(nextMode=mode){
 mode=nextMode;
 order=mode==='defense'?defense.questions:quiz.shuffled(quiz.questions);
 index=0;
 answers=[];
 root.querySelectorAll('[data-iq-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.iqMode===mode)));
 stopDefenseReplay();
 $('[data-iq-defense-review]').hidden=true;
 $('[data-iq-submit]').textContent=mode==='defense'?'Lock in my decision':'Lock in my call';
 $('[data-iq-restart]').textContent=mode==='defense'?'Try the defense scenario again':'Try a new order';
 $('[data-iq-question]').hidden=false;
 $('[data-iq-summary]').hidden=true;
 show();
}
function replay(recommended){if(!locked||mode==='defense')return;const q=order[index],o=recommended?q.options.find(o=>o.accepted):quiz.evaluate(q.id,selected).option;const board=document.getElementById('quins-tactical-board');if(!board?.querySelector('.milele-board')){$('[data-iq-feedback]').textContent+=' Simulator still loading. Try Watch again.';return;}
 const module=board.closest('details');if(module)module.open=true;board.dispatchEvent(new CustomEvent('milele:scenario',{detail:{play:o.play,format:q.format,defense:q.defense,receiver:o.receiver,watch:true}}));board.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});board.querySelector('[data-watch]')?.focus({preventScroll:true});
}
$('[data-iq-submit]').addEventListener('click',()=>{if(locked||!selected)return;const q=order[index],result=quiz.evaluate(q.id,selected);locked=true;answers.push({question:q,option:result.option,correct:result.correct});root.dataset.state='answered';root.querySelectorAll('input[type=radio]').forEach(input=>input.disabled=true);$('[data-iq-submit]').hidden=true;$('[data-iq-feedback]').textContent=(result.correct?'Supported decision. ':'Reconsider this decision. ')+result.feedback;
 if(mode==='attack')$('[data-iq-feedback]').textContent=(result.correct?'Supported call. ':'Reconsider this call. ')+result.feedback+' Defensive counter: '+book.defenses.find(d=>d.id===q.defense).counter;
 $('[data-iq-review]').hidden=mode==='defense';$('[data-iq-next]').hidden=false;$('[data-iq-next]').textContent=index===order.length-1?'See my results':'Next situation';});
$('[data-iq-replay]').addEventListener('click',()=>replay(false));$('[data-iq-recommended]').addEventListener('click',()=>replay(true));
$('[data-iq-next]').addEventListener('click',()=>{if(!locked)return;if(index<order.length-1){index++;show();$('[data-iq-options] input').focus();return;}
 root.dataset.state='complete';$('[data-iq-question]').hidden=true;$('[data-iq-summary]').hidden=false;$('[data-iq-progress]').textContent='Practice complete';const score=answers.filter(a=>a.correct).length;$('[data-iq-score]').textContent=`${score} / ${order.length} ${mode==='defense'?'supported decisions':'supported calls'}. Review the cues below, then practice again.`;$('[data-iq-results]').replaceChildren();answers.forEach(a=>{const li=document.createElement('li');li.textContent=`${a.question.skill}${mode==='attack'?' · '+book.defenses.find(d=>d.id===a.question.defense).name:''}: ${a.correct?'Supported':'Review'} — ${a.option.why}`;$('[data-iq-results]').appendChild(li);});$('[data-iq-defense-review]').hidden=mode!=='defense';$('[data-iq-summary]').focus();});
$('[data-iq-restart]').addEventListener('click',()=>{restart();$('[data-iq-options] input').focus();});
root.querySelectorAll('[data-iq-mode]').forEach(button=>button.addEventListener('click',()=>{
 if(button.dataset.iqMode!==mode)restart(button.dataset.iqMode);
}));
$('[data-iq-watch]').addEventListener('click',()=>{
 if(mode!=='defense'||root.dataset.state!=='complete')return;
 const button=$('[data-iq-watch]');
 if(button.getAttribute('aria-expanded')==='true'){stopDefenseReplay();return;}
 const image=document.createElement('img');
 image.width=760;
 image.height=584;
 image.alt='Milele recovers the turnover. P peels sideways and behind D, follows D’s carry toward midfield and secures the next breakdown.';
 image.addEventListener('error',()=>{
  stopDefenseReplay();
  const message=document.createElement('p');
  message.setAttribute('role','status');
  message.textContent='Replay could not load. Try Play defense replay again.';
  $('[data-iq-defense-media]').append(message);
 },{once:true});
 image.src=defense.replay;
 $('[data-iq-defense-media]').replaceChildren(image);
 button.setAttribute('aria-expanded','true');
 button.textContent='Close defense replay';
});
function openQuiz(){const module=host.closest('details');if(module)module.open=true;host.scrollIntoView({block:'start'});}
document.querySelector('[data-rugby-iq-entry]')?.addEventListener('click',openQuiz);if(location.hash==='#milele-rugby-iq')openQuiz();restart('attack');
})();
