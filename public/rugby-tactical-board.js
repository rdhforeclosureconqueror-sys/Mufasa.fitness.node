(function(){'use strict';
const host=document.getElementById('quins-tactical-board'),book=window.MilelePlaybook;if(!host||!book)return;
const ns='http://www.w3.org/2000/svg';let step=0,timer=null,raf=null,run=0;
host.innerHTML=`<section class="milele-board"><h3>Milele Fit · Original Playbook</h3><p>Perceive → Position → Provoke → Progress. Choose your combination and intended receiver, then study how the defensive picture changes.</p><div class="milele-selectors"><label>Combination<select data-play></select></label><label>Players<select data-format></select></label><label>Defense<select data-defense></select></label><label>Intended option<select data-receiver></select></label></div><label class="milele-mirror"><input type="checkbox" data-mirror> Mirror the attacking side</label><p data-evidence></p><svg class="milele-pitch" viewBox="0 0 400 300" role="img" aria-label="Original small-unit rugby diagram"><title>Original Milele Fit rugby combination</title><g stroke="#8eaf99" stroke-opacity=".45"><path d="M24 32H376M24 88H376M24 144H376M24 200H376M24 256H376M24 32V256M112 32V256M200 32V256M288 32V256M376 32V256"/></g><g data-routes></g><g data-defense-pieces></g><g data-attack></g><ellipse data-ball rx="6" ry="4" fill="#fff6d3" stroke="#574221" stroke-width="2"/><text x="24" y="283" fill="#fff" font-size="13">ATTACK → · Gold: attack · Red: defense</text></svg><div class="milele-controls" aria-label="Playbook playback"><button type="button" data-watch>Watch from start</button><button type="button" data-pause>Pause</button><button type="button" data-next>Next stage</button><button type="button" data-reset>Reset</button></div><p data-stage role="status" aria-live="polite"></p><div class="milele-coach"><p data-cue></p><p data-why></p><p data-adjust></p><p data-counter></p></div><details><summary>Player jobs and coaching review</summary><ul data-roles></ul><p data-result></p><p>These diagrams illustrate choices and coverage. They do not predict match outcomes or simulate a completed ruck. Unders angles inward; overs angles outward; a switch exchanges behind the carrier.</p></details><details><summary>Evidence and team study</summary><p>Coaching principles inform these original designs. New Zealand and Australia match-film comparisons and field testing remain pending. No international success rate is claimed.</p><ul data-sources></ul></details></section>`;
const $=s=>host.querySelector(s),play=$('[data-play]'),format=$('[data-format]'),defense=$('[data-defense]'),receiver=$('[data-receiver]'),mirror=$('[data-mirror]');
function option(select,value,label){const o=document.createElement('option');o.value=value;o.textContent=label;select.appendChild(o);}
book.plays.forEach(p=>option(play,p.id,p.name+' · '+p.players.length+' players'));
book.defenses.forEach(d=>option(defense,d.id,d.name));
book.sources.forEach(s=>{const li=document.createElement('li'),a=document.createElement('a');a.href=s.url;a.textContent=s.title;a.target='_blank';a.rel='noopener noreferrer';li.appendChild(a);$('[data-sources]').appendChild(li);});
function stop(){run++;if(timer!==null)clearTimeout(timer);if(raf!==null)cancelAnimationFrame(raf);timer=raf=null;}
function state(){return book.scenario(play.value,format.value,defense.value,receiver.value,mirror.checked);}
function point(a){return {x:24+a.x*11,y:32+a.y*8};}
function element(name,attrs,parent){const el=document.createElementNS(ns,name);for(const [k,v]of Object.entries(attrs))el.setAttribute(k,String(v));parent.appendChild(el);return el;}
function draw(){
 const s=state(),f=s.frames[step];
 for(const [key,pieces,color]of [['attack',f.attack,'#e5c880'],['defense-pieces',f.defense,'#df817c']]){
  const group=$('[data-'+key+']');group.replaceChildren();for(const a of pieces){const q=point(a);element('circle',{cx:q.x,cy:q.y,r:11,fill:color,stroke:'#10291c','stroke-width':2},group);const text=element('text',{x:q.x,y:q.y+4,'text-anchor':'middle',fill:'#10291c','font-size':11,'font-weight':800},group);text.textContent=a.number;}
 }
 const routes=$('[data-routes]');routes.replaceChildren();s.frames[0].attack.forEach((a,i)=>{const start=point(a),end=point(s.frames[2].attack[i]);element('path',{d:`M${start.x} ${start.y}L${end.x} ${end.y}`,stroke:'#ecd99b','stroke-width':2,'stroke-dasharray':'4 4',fill:'none'},routes);});
 const b=point(f.ball);$('[data-ball]').setAttribute('cx',b.x);$('[data-ball]').setAttribute('cy',b.y);
 $('[data-stage]').textContent=`${step+1} / ${s.frames.length} · ${f.name} · ${s.format}`;
 $('[data-evidence]').textContent=s.play.evidence;
 $('[data-cue]').textContent='Read: '+s.look.cue+' Opportunity: '+s.play.cue;
 $('[data-why]').textContent='Why: '+s.play.why;
 $('[data-adjust]').textContent='Adjust: '+s.play.adjust;
 $('[data-counter]').textContent='Defensive answer: '+s.look.counter;
 $('[data-roles]').replaceChildren();s.play.roles.forEach(role=>{const li=document.createElement('li');li.textContent=role;$('[data-roles]').appendChild(li);});
 $('[data-result]').textContent=step>=3?s.result.assessment+'. '+s.result.feedback:'Watch the read, release and reception before assessing the illustrated coverage.';
 $('[data-next]').disabled=step===s.frames.length-1;
}
function configure(){stop();step=0;const p=book.getPlay(play.value);format.replaceChildren();p.formats.forEach(f=>option(format,f,f));receiver.replaceChildren();option(receiver,'carry',p.id==='m06'?'12 keeps after first pass':'Keep / supported carry');p.players.slice(1).forEach((n,i)=>option(receiver,String(i+1),p.id==='m06'&&i===0?'Return to 10':'Pass to '+n));receiver.value='1';draw();}
function ballTravel(from,to,done){const token=run,duration=window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:650,start=performance.now(),a=point(from),b=point(to);function tick(now){if(token!==run)return;const t=duration?Math.min(1,(now-start)/duration):1;const el=$('[data-ball]');el.setAttribute('cx',a.x+(b.x-a.x)*t);el.setAttribute('cy',a.y+(b.y-a.y)*t);if(t<1)raf=requestAnimationFrame(tick);else{raf=null;done();}}raf=requestAnimationFrame(tick);}
function advance(done=()=>{}){const s=state();if(step>=s.frames.length-1){done();return;}const next=step+1;if(s.frames[step].owner!==s.frames[next].owner){$('[data-stage]').textContent='Ball in flight · wait for reception';$('[data-next]').disabled=true;ballTravel(s.frames[step].ball,s.frames[next].ball,()=>{step=next;draw();done();});}else{step=next;draw();done();}}
function watch(){stop();step=0;draw();const token=run;function tick(){if(token!==run)return;advance(()=>{if(token===run&&step<state().frames.length-1)timer=setTimeout(tick,1000);});}timer=setTimeout(tick,1000);}
play.addEventListener('change',configure);for(const el of [format,defense,receiver,mirror])el.addEventListener('change',()=>{stop();step=0;draw();});
$('[data-watch]').addEventListener('click',watch);$('[data-pause]').addEventListener('click',()=>{stop();draw();});$('[data-next]').addEventListener('click',()=>{stop();advance();});$('[data-reset]').addEventListener('click',()=>{stop();step=0;draw();});
window.addEventListener('pagehide',stop);configure();
})();
