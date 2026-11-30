(function(){
'use strict';
const host=document.getElementById('quins-tactical-board'),book=window.MilelePlaybook;
if(!host||!book)return;
const ns='http://www.w3.org/2000/svg';
let progress=0,raf=null,run=0,current,mode='idle',lastTime=null;
host.innerHTML=`<section class="milele-board" data-playback="idle">
<p class="milele-kicker">MILELE FIT RUGBY ACADEMY · WATCH & LEARN</p>
<h3>Our Original Playbook</h3><p data-quiz-return hidden><a href="#milele-rugby-iq">Return to my Rugby IQ Test</a></p>
<p>Read the picture. Watch the whole combination. Explain the next decision.</p>
<div class="milele-selectors"><label>Combination<select data-play></select></label><label>Attacking / defending numbers<select data-format></select></label><label>Defensive picture<select data-defense></select></label><label>Planned receiving option<select data-receiver></select></label></div>
<label class="milele-mirror"><input type="checkbox" data-mirror> Mirror the attacking side</label>
<p data-evidence></p>
<svg class="milele-pitch" viewBox="0 0 400 300" role="img" aria-label="Original small-unit rugby diagram">
<title>Original Milele Fit rugby combination</title><defs><marker id="milele-route-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7Z" fill="#b8f1db"/></marker></defs>
<g stroke="#8eaf99" stroke-opacity=".4"><path d="M24 32H376M24 88H376M24 144H376M24 200H376M24 256H376M24 32V256M112 32V256M200 32V256M288 32V256M376 32V256"/></g>
<g data-routes></g><g data-defense-pieces></g><g data-attack></g><ellipse data-ball rx="7" ry="5" fill="#fff6d3" stroke="#574221" stroke-width="2"/>
<text x="24" y="283" fill="#fff" font-size="14">ATTACK → · Gold: attack · Red: defense</text></svg>
<div class="milele-controls" aria-label="Playbook playback"><button type="button" data-watch>▶ Watch / Replay</button><button type="button" data-pause>Pause</button><button type="button" data-next>Next stage</button><button type="button" data-reset>Reset</button></div>
<p data-stage role="status" aria-live="polite"></p><p data-finish class="milele-finish" role="status" aria-live="polite" hidden></p>
<details class="milele-gif" data-gif-example><summary>Learn this play with an explained GIF</summary><p data-gif-label></p><p>This fixed example has its own numbers, defense and receiving option. Use the live simulator above to explore other choices.</p><img data-gif-image width="720" height="1040" loading="lazy" alt=""><div class="milele-controls"><button type="button" data-gif-play>Play GIF</button><button type="button" data-gif-stop disabled>Stop GIF</button></div><p data-gif-status role="status" aria-live="polite">Still preview. Choose Play GIF to animate.</p><a data-gif-download download>Download this play as a GIF</a><p data-gif-transcript></p></details>
<div class="milele-coach"><h4>Read the defense</h4><p data-cue></p><h4>Why this combination?</h4><p data-why></p><h4>If the opening closes</h4><p data-adjust></p><p data-counter></p></div>
<details><summary>Player jobs and coaching review</summary><ul data-roles></ul><p data-result></p><p>These are teaching models. Review the decision and support rather than assuming a try. Unders angles inward; overs angles outward; a switch exchanges behind the carrier.</p></details>
<details><summary>Evidence and team study</summary><p>Coaching principles inform these original designs. New Zealand and Australia match-film comparisons and field testing remain pending.</p><ul data-sources></ul></details></section>`;
const root=host.querySelector('.milele-board'),$=s=>root.querySelector(s),play=$('[data-play]'),format=$('[data-format]'),defense=$('[data-defense]'),receiver=$('[data-receiver]'),mirror=$('[data-mirror]');
function option(select,value,label){const o=document.createElement('option');o.value=value;o.textContent=label;select.appendChild(o);}
book.plays.forEach(p=>option(play,p.id,p.name+' · '+p.players.length+' players'));
book.defenses.forEach(d=>option(defense,d.id,d.name));
book.sources.forEach(s=>{const li=document.createElement('li'),a=document.createElement('a');a.href=s.url;a.textContent=s.title;a.target='_blank';a.rel='noopener noreferrer';li.appendChild(a);$('[data-sources]').appendChild(li);});
function stop(){run++;if(raf!==null)cancelAnimationFrame(raf);raf=null;lastTime=null;}
function point(a){return {x:24+a.x*11,y:32+a.y*8};}
function element(name,attrs,parent){const el=document.createElementNS(ns,name);for(const [k,v]of Object.entries(attrs))el.setAttribute(k,String(v));parent.appendChild(el);return el;}
function pieces(group,list,defending,owner){
 if(group.children.length!==list.length){group.replaceChildren();list.forEach((a,i)=>{const g=element('g',{'data-player-index':i},group);element('circle',{r:14,fill:defending?'#f39a91':'#f3d58a',stroke:'#10291c','stroke-width':2},g);element('text',{y:5,'text-anchor':'middle',fill:'#092219','font-size':16,'font-weight':900},g);});}
 list.forEach((a,i)=>{const g=group.children[i],q=point(a);g.setAttribute('transform',`translate(${q.x} ${q.y})`);g.querySelector('text').textContent=a.number;g.dataset.ballOwner=String(!defending&&owner===i);g.querySelector('circle').setAttribute('stroke-width',g.dataset.ballOwner==='true'?4:2);});
}
function paint(){
 const f=book.sample(current.frames,progress);
 pieces($('[data-attack]'),f.attack,false,f.owner);pieces($('[data-defense-pieces]'),f.defense,true,f.owner);
 const b=point(f.ball);$('[data-ball]').setAttribute('cx',b.x);$('[data-ball]').setAttribute('cy',b.y);
 const text=`${Math.floor(progress)+1} / ${current.frames.length} · ${f.name} · ${current.format}`;
 if($('[data-stage]').textContent!==text)$('[data-stage]').textContent=text;
 root.dataset.playback=mode;root.dataset.progress=progress.toFixed(3);
 const complete=mode==='complete';$('[data-finish]').hidden=!complete;$('[data-finish]').textContent=complete?current.result.outcome:'';
 $('[data-result]').textContent=progress>=3?current.result.assessment+'. '+current.result.feedback:'Watch through release, reception and continuation before reviewing the coverage.';
 $('[data-next]').disabled=progress>=current.frames.length-1;$('[data-pause]').disabled=mode==='idle'||complete;
 $('[data-pause]').textContent=mode==='paused'?'Resume':'Pause';
}
let gifPlaying=false;
function gifPreview(){const id=play.value,img=$('[data-gif-image]');gifPlaying=false;img.src='/media/rugby-playbook/'+id+'.png';$('[data-gif-play]').disabled=false;$('[data-gif-stop]').disabled=true;$('[data-gif-status]').textContent='Still preview. Choose Play GIF to animate.';}
function gifExample(){const p=book.getPlay(play.value),example=book.gifExamples?.[p.id];if(!example){$('[data-gif-example]').hidden=true;return;}$('[data-gif-example]').hidden=false;const look=book.defenses.find(d=>d.id===example.defense);const [a,d]=example.format.split('v');
 $('[data-gif-label]').textContent=p.name+' · '+a+' attackers / '+d+(d==='1'?' defender · ':' defenders · ')+look.name+' · '+(p.id==='m06'&&example.receiver==='1'?'Return to 10':'Pass to '+p.players[Number(example.receiver)]);
 $('[data-gif-image]').alt=p.name+': numbered attackers, defenders, ball movement and coaching captions. '+example.read;
 $('[data-gif-download]').href='/media/rugby-playbook/'+p.id+'.gif';$('[data-gif-download]').download=p.id+'-'+p.name.toLowerCase().replaceAll(' ','-')+'.gif';
 $('[data-gif-transcript]').textContent='GIF explanation: '+example.read+' '+example.move+' '+example.release+' After reception, advance with connected support. '+example.adjust;gifPreview();
}
function load(){
 gifExample();stop();progress=0;mode='idle';current=book.scenario(play.value,format.value,defense.value,receiver.value,mirror.checked);
 const routes=$('[data-routes]');routes.replaceChildren();
 current.frames[0].attack.forEach((a,i)=>{const path=current.frames.slice(0,5).map((f,j)=>{const q=point(f.attack[i]);return `${j?'L':'M'}${q.x} ${q.y}`;}).join('');element('path',{d:path,stroke:'#b8f1db','stroke-width':2.5,'stroke-dasharray':'5 4','marker-end':'url(#milele-route-arrow)',fill:'none'},routes);});
 $('[data-evidence]').textContent=current.play.evidence;
 $('[data-cue]').textContent=current.look.cue+' Look for: '+current.play.cue;
 $('[data-why]').textContent=current.play.why;$('[data-adjust]').textContent=current.play.adjust;$('[data-counter]').textContent='Defensive counter: '+current.look.counter;
 $('[data-roles]').replaceChildren();current.play.roles.forEach(role=>{const li=document.createElement('li');li.textContent=role;$('[data-roles]').appendChild(li);});paint();
}
function configure(){
 const p=book.getPlay(play.value);format.replaceChildren();p.formats.forEach(f=>{const [a,d]=f.split('v');option(format,f,`${a} attackers · ${d} defenders`);});
 receiver.replaceChildren();option(receiver,'carry',p.id==='m06'?'12 keeps after first pass':'Keep / supported carry');p.players.slice(1).forEach((n,i)=>option(receiver,String(i+1),p.id==='m06'&&i===0?'Return to 10':'Pass to '+n));receiver.value='1';load();
}
function start(restart=true){
 stop();if(restart||progress>=current.frames.length-1)progress=0;mode='playing';paint();const token=run;
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches,duration=reduced?180:650;
 function tick(now){if(token!==run||mode!=='playing')return;if(lastTime===null)lastTime=now;progress=Math.min(current.frames.length-1,progress+(now-lastTime)/duration);lastTime=now;if(progress>=current.frames.length-1)mode='complete';
  if(reduced){const exact=progress;progress=Math.floor(progress);paint();progress=exact;}else paint();
  if(mode==='playing')raf=requestAnimationFrame(tick);else{raf=null;paint();}
 }raf=requestAnimationFrame(tick);
}
// Quiz replay is validated against the shared catalog before changing any controls.
host.addEventListener('milele:scenario',event=>{const d=event.detail;if(!d||typeof d!=='object')return;
 try{book.scenario(d.play,d.format,d.defense,d.receiver,false);}catch(_){return;}
 play.value=d.play;$('[data-quiz-return]').hidden=false;configure();format.value=d.format;defense.value=d.defense;receiver.value=String(d.receiver);mirror.checked=false;load();if(d.watch===true)start(true);
});
play.addEventListener('change',configure);for(const el of [format,defense,receiver,mirror])el.addEventListener('change',load);
$('[data-watch]').addEventListener('click',()=>start(true));
$('[data-pause]').addEventListener('click',()=>{if(mode==='playing'){stop();mode='paused';paint();}else if(mode==='paused')start(false);});
$('[data-next]').addEventListener('click',()=>{stop();progress=Math.min(current.frames.length-1,Math.floor(progress)+1);mode=progress===current.frames.length-1?'complete':'paused';paint();});
$('[data-gif-play]').addEventListener('click',()=>{gifPlaying=true;$('[data-gif-image]').src='/media/rugby-playbook/'+play.value+'.gif';$('[data-gif-play]').disabled=true;$('[data-gif-stop]').disabled=false;$('[data-gif-status]').textContent='GIF playing in a loop. Choose Stop GIF to return to the still preview.';});
$('[data-gif-stop]').addEventListener('click',gifPreview);
$('[data-gif-example]').addEventListener('toggle',()=>{if(!$('[data-gif-example]').open&&gifPlaying)gifPreview();});
$('[data-gif-image]').addEventListener('error',()=>{$('[data-gif-status]').textContent='Image unavailable. Use the GIF explanation below or reload to retry.';$('[data-gif-play]').disabled=false;$('[data-gif-stop]').disabled=true;gifPlaying=false;});
$('[data-reset]').addEventListener('click',load);window.addEventListener('pagehide',stop);configure();
})();
