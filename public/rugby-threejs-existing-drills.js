/* Three.js is a VIEW of the original Rugby IQ SVG engines, never a second tactics engine. */
(async function(){
'use strict';
let THREE;
try{THREE=await import('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js');}
catch(e){console.warn('Three.js unavailable; original drills remain playable',e);return;}
const drills=[
 {svg:'.quins-simulator svg.quins-sim-pitch',ids:['quins-sim-carrier','quins-sim-support','quins-sim-defender','quins-sim-cover'],ball:'quins-sim-ball',title:'2v1 decision drill',controlRoot:'.quins-simulator',playSelector:'#quins-sim-start',replaySelector:'#quins-sim-watch',editSelector:'#quins-sim-edit',statusSelector:'#quins-sim-status',excludeRoot:'.quins-3v2'},
 {svg:'#q32-pitch',ids:['q32-a1','q32-a2','q32-a3','q32-d1','q32-d2'],ball:'q32-ball',title:'3v2 overlap drill',controlRoot:'.quins-3v2',playSelector:'#q32-play',replaySelector:'#q32-replay',editSelector:'#q32-edit',statusSelector:'#q32-status'},
 {svg:'.milele-board svg.milele-pitch',selectors:Array.from({length:4},(_,i)=>'[data-attack] [data-player-index="'+i+'"]'),defenseSelector:'[data-defense-pieces] [data-player-index]',maxDefenders:4,ballSelector:'[data-ball]',title:'Milele original playbook',controlRoot:'.milele-board',excludeRoot:'[data-gif-example]',playSelector:'[data-watch]',editSelector:'[data-reset]',pauseSelector:'[data-pause]',stepSelector:'[data-next]',statusSelector:'[data-stage]',routeSelector:'[data-routes] path',autoEnable:true},
];
function init(cfg){
 const svg=document.querySelector(cfg.svg);if(!svg||svg.dataset.threeMirror)return;
 svg.dataset.threeMirror='true';
 const wrapper=document.createElement('div');wrapper.style.cssText='position:relative;width:100%;';
 svg.parentNode.insertBefore(wrapper,svg);wrapper.appendChild(svg);
 const canvas=document.createElement('div');canvas.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden;border-radius:12px;display:none';wrapper.appendChild(canvas);
 const controls=document.createElement('div');controls.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin:8px 0';
 const toggle=document.createElement('button');toggle.type='button';toggle.textContent='View: Three.js';toggle.setAttribute('aria-pressed','false');
 const cameraButton=document.createElement('button');cameraButton.type='button';cameraButton.textContent='Camera angle';cameraButton.hidden=true;
 controls.dataset.threeControls=cfg.title;controls.append(toggle,cameraButton);wrapper.parentNode.insertBefore(controls,wrapper);
 const expand=document.createElement('button');expand.type='button';expand.textContent='⛶ Expand pitch';controls.appendChild(expand);
 const portal=document.createElement('div');portal.setAttribute('role','dialog');portal.setAttribute('aria-label',cfg.title+' expanded pitch');portal.style.cssText='position:fixed;inset:0;z-index:2147483000;background:#0b1c15;color:#fff;display:none;flex-direction:column;padding:max(6px,env(safe-area-inset-top)) 10px max(6px,env(safe-area-inset-bottom));box-sizing:border-box';
 const toolbar=document.createElement('div');toolbar.style.cssText='display:flex;gap:7px;flex-wrap:wrap;align-items:center;padding:7px 0';
 const mk=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='min-height:44px;font-size:16px;padding:10px;border-radius:9px;background:#e4c783;color:#10251a;font-weight:700';b.onclick=fn;toolbar.appendChild(b);return b;};
 const stage=document.createElement('div');stage.style.cssText='flex:1;min-height:0;position:relative;overflow:hidden;border:1px solid #bca36c;border-radius:12px';
 const panel=document.createElement('div');panel.style.cssText='display:none;position:absolute;z-index:3;inset:8px auto auto 8px;max-height:85%;width:min(340px,calc(100% - 16px));overflow:auto;background:#142d22;border:1px solid #bca36c;padding:12px;border-radius:12px;box-sizing:border-box';
 const count=document.createElement('div');count.style.cssText='display:none;position:absolute;inset:0;z-index:4;align-items:center;justify-content:center;background:#091c13a8;font-size:76px;font-weight:800;color:#f5d58d;pointer-events:none';
 stage.append(panel,count);
  // Post-play arcade review mirrors native checklist; scoring stays in the SVG engine.
  const rubricOverlay=document.createElement('section');rubricOverlay.setAttribute('aria-label','Post-play coaching score');rubricOverlay.setAttribute('aria-live','polite');rubricOverlay.style.cssText='position:absolute;z-index:2;top:44%;left:6%;right:6%;transform:translateY(-50%);pointer-events:none;text-align:center;display:none';
  const scoreCard=document.createElement('div');scoreCard.style.cssText='background:#10291ff2;border:2px solid #e4c783;border-radius:18px;padding:20px 15px;color:#fff3cb;box-shadow:0 12px 45px #000a;opacity:0;transform:translateY(35px) scale(.85);transition:opacity .3s ease,transform .3s ease;white-space:pre-line;font-size:17px;font-weight:800;line-height:1.6';
  rubricOverlay.appendChild(scoreCard);stage.appendChild(rubricOverlay);
  let revealTimers=[],lastResultVisible=false;
  function stopReveal(){revealTimers.forEach(clearTimeout);revealTimers=[];rubricOverlay.style.display='none';scoreCard.style.opacity='0';}
  function afterReveal(fn,ms){revealTimers.push(setTimeout(fn,ms));}
  function rubricEntries(){const source=svg.closest(cfg.controlRoot)?.querySelector('#quins-opportunity-checklist');return (source?.textContent||'').split(' | ').filter(x=>['✓ ','△ ','○ '].some(mark=>x.startsWith(mark))&&x.includes('. '));}
  function showScore(text,positive){rubricOverlay.style.display='block';scoreCard.style.borderColor=positive?'#a5e5ae':'#e4c783';scoreCard.textContent=text;scoreCard.style.opacity='0';scoreCard.style.transform='translateY(35px) scale(.85)';afterReveal(()=>{scoreCard.style.opacity='1';scoreCard.style.transform='translateY(0) scale(1)';},50);}
  function startReveal(){
    if(!expanded||!cfg.title.startsWith('2v1'))return;
    stopReveal();const entries=rubricEntries();if(!entries.length)return;
    const achieved=entries.filter(x=>x.includes('ACHIEVED:')).length;
    const risk=entries.filter(x=>x.includes('RISK:')).length;
    const unresolved=entries.length-achieved-risk;
    const sequence=entries.map(entry=>{const parts=entry.split(' — ');const title=(parts[0]||'').replace(/^[✓△○] /,'');const detail=parts.slice(1).join(' — ');const state=detail.startsWith('ACHIEVED:')?'✓ CHECK':detail.startsWith('RISK:')?'△ RISK — BACK YOURSELF':'○ UNRESOLVED';return title.toUpperCase()+'\n'+state+'\n'+detail.replace(/^(ACHIEVED|RISK|PENDING): /,'');});
    sequence.push('PLAY REVIEW COMPLETE\n'+achieved+' / 5 ACHIEVED'+(risk?' · '+risk+' RISK':'')+(unresolved?' · '+unresolved+' UNRESOLVED':'')+'\nRisk is a coaching opportunity, not an automatic failure.');
    sequence.forEach((entry,i)=>afterReveal(()=>showScore(entry,i<entries.length&&entry.includes('✓ CHECK')),i*1900+250));
    afterReveal(()=>{rubricOverlay.style.display='none';},sequence.length*1900+2100);
  }
  const liveStatus=document.createElement('p');liveStatus.setAttribute('role','status');liveStatus.setAttribute('aria-live','polite');liveStatus.style.cssText='margin:6px 0;padding:8px;color:#fff2c5;font-size:16px;font-weight:700;min-height:22px';portal.append(toolbar,stage,liveStatus);document.body.appendChild(portal);
 const sourceRoot=wrapper.parentElement;const canvasHome=document.createComment('three canvas original position');wrapper.insertBefore(canvasHome,canvas);
 let expanded=false,zoom=1,turn=0,tilt=0,pending=null;
 function close(){const pause=svg.closest(cfg.controlRoot)?.querySelector(cfg.pauseSelector||'[data-no-pause]');if(svg.closest(cfg.controlRoot)?.dataset.playback==='playing')pause?.click();if(pending){clearTimeout(pending);pending=null;}count.style.display='none';panel.style.display='none';expanded=false;stopReveal();portal.style.display='none';wrapper.insertBefore(canvas,canvasHome.nextSibling);canvas.style.position='absolute';canvas.style.inset='0';canvas.style.height='';document.body.style.overflow=portal.dataset.prevOverflow||'';pose();}
 function open(){if(!enabled)toggle.click();expanded=true;portal.dataset.prevOverflow=document.body.style.overflow;document.body.style.overflow='hidden';portal.style.display='flex';stage.insertBefore(canvas,panel);canvas.style.position='absolute';canvas.style.inset='0';canvas.style.height='100%';stopReveal();lastResultVisible=false;pose();}
 expand.onclick=open;
 mk('✕ Close',close);mk('⚙ Controls',()=>{panel.style.display=panel.style.display==='none'?'block':'none';refreshPanel();});mk('↻ Angle',()=>{angle=(angle+1)%3;pose();});mk('＋ Zoom',()=>{zoom=Math.min(2.6,zoom+.25);pose();});mk('－ Zoom',()=>{zoom=Math.max(.7,zoom-.25);pose();});mk('⟲ Reset view',()=>{zoom=1;turn=0;tilt=0;angle=0;pose();});
 let startX=0,startY=0;stage.addEventListener('pointerdown',e=>{if(e.target.closest('button')||panel.contains(e.target))return;startX=e.clientX;startY=e.clientY;stage.setPointerCapture(e.pointerId);});stage.addEventListener('pointerup',e=>{if(!expanded||panel.contains(e.target))return;turn=Math.max(-1.2,Math.min(1.2,turn+(e.clientX-startX)*.006));tilt=Math.max(-.5,Math.min(.5,tilt+(e.clientY-startY)*.003));pose();});
 function countdownPlay(button){
  if(pending){clearTimeout(pending);pending=null;}
  stopReveal();lastResultVisible=false;panel.style.display='none';count.style.display='flex';count.textContent='2';
  pending=setTimeout(()=>{count.textContent='1';pending=setTimeout(()=>{count.style.display='none';pending=null;button.click();},1000);},1000);
 }
 function playbackButton(){
  const scope=svg.closest(cfg.controlRoot);if(!scope)return null;
  const replay=cfg.replaySelector?scope.querySelector(cfg.replaySelector):null;
  return replay&&!replay.disabled&&!replay.hidden?replay:scope.querySelector(cfg.playSelector);
 }
 function prepareScenario(){
  if(pending){clearTimeout(pending);pending=null;}count.style.display='none';stopReveal();lastResultVisible=false;
  svg.closest(cfg.controlRoot)?.querySelector(cfg.editSelector)?.click();
 }
 function sourceButtons(){
  const scope=svg.closest(cfg.controlRoot);if(!scope)return [];
  return [...scope.querySelectorAll('button')].filter(b=>!portal.contains(b)&&!controls.contains(b)&&!b.disabled&&b.getClientRects().length>0&&(!cfg.excludeRoot||!b.closest(cfg.excludeRoot)));
 }
 function refreshPanel(){
  panel.replaceChildren();
  const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='✕ Close controls';dismiss.style.cssText='float:right;min-height:44px;padding:8px;background:#e4c783;color:#10251a;border-radius:8px;font-weight:800';dismiss.onclick=()=>{panel.style.display='none';};panel.appendChild(dismiss);
   const heading=document.createElement('h2');heading.textContent='MISSION CONTROL';heading.style.cssText='margin:0;color:#f3d68c;letter-spacing:.12em;font-size:18px';panel.appendChild(heading);
  const sub=document.createElement('p');sub.textContent=cfg.title+' · Choose one option in each step, then launch.';sub.style.cssText='color:#cbd8cf;font-size:14px;line-height:1.5';panel.appendChild(sub);
  const buttons=sourceButtons(),scope=svg.closest(cfg.controlRoot);
  if(!scope){sub.textContent='Controls unavailable for this drill.';return;}
   const edit=scope.querySelector(cfg.editSelector);
   if(edit){const resetScenario=document.createElement('button');resetScenario.type='button';resetScenario.textContent='↺ Reset scenario to change choices';resetScenario.style.cssText='width:100%;min-height:48px;margin:10px 0;background:#e4c783;color:#10251a;border-radius:10px;font-weight:800';resetScenario.onclick=()=>{edit.click();refreshPanel();};panel.appendChild(resetScenario);}
  const groups=cfg.title.startsWith('2v1')?[
   {name:'01 · SUPPORT LANE',hint:'Where will your teammate run?',match:/place support (inside|outside)/i},
   {name:'02 · DEFENSIVE DRAW',hint:'Which direction will you commit the defender?',match:/draw defenders (inside|outside)/i},
   {name:'03 · FINISHING ACTION',hint:'Choose the move to execute.',match:/position & pass|draw & pass|dummy & go outside|dummy & cut inside|kick & chase/i},
    {name:'04 · KICK DIRECTION',hint:'For Kick & Chase, select inside, middle or outside.',match:/kick (inside|middle|outside)/i}
  ]:[{name:'SCENARIO ACTIONS',hint:'Select the controls for this drill.',match:/./}];
  const used=new Set();
  for(const group of groups){
   const section=document.createElement('section');section.style.cssText='margin:12px 0;padding:13px;border:1px solid #668978;border-radius:14px;background:linear-gradient(135deg,#1e4132,#10291f)';
   const title=document.createElement('h3');title.textContent=group.name;title.style.cssText='margin:0;color:#f3d68c;font-size:15px;letter-spacing:.07em';section.appendChild(title);
   const hint=document.createElement('p');hint.textContent=group.hint;hint.style.cssText='margin:5px 0 12px;font-size:13px;color:#c5d6ca';section.appendChild(hint);
   const options=document.createElement('div');options.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px';
   for(const b of buttons){const label=(b.textContent||'').trim();if(used.has(b)||!group.match.test(label)||b.matches([cfg.playSelector,cfg.replaySelector,cfg.editSelector,cfg.pauseSelector,cfg.stepSelector].filter(Boolean).join(','))||/camera angle|view:|debug|play scenario|replay|change plan|watch again/i.test(label))continue;used.add(b);
    const proxy=document.createElement('button');proxy.type='button';proxy.textContent=label;proxy.style.cssText='min-height:48px;padding:9px 7px;border-radius:10px;border:1px solid #ad9460;background:#345b44;color:#fff2cb;font-size:14px;font-weight:750;white-space:normal;text-align:center';
    const active=()=>b.getAttribute('aria-pressed')==='true'||b.classList.contains('active')||b.classList.contains('selected');
    if(active()){proxy.style.background='#e4c783';proxy.style.color='#11271c';proxy.textContent='✓ '+label;}
    proxy.onclick=()=>{b.click();refreshPanel();};options.appendChild(proxy);
   }
   if(options.childElementCount){section.appendChild(options);panel.appendChild(section);}
  }
  const selectors=[...scope.querySelectorAll('select')].filter(el=>el.getClientRects().length>0);
  if(!cfg.title.startsWith('2v1'))for(const select of selectors){const copy=select.cloneNode(true);copy.removeAttribute('id');const label=document.createElement('label');label.textContent=select.closest('label')?.childNodes[0]?.textContent?.trim()||'Scenario option';label.style.cssText='display:block;font-size:15px;font-weight:700;color:#fff2cb';copy.value=select.value;copy.style.cssText='width:100%;margin:8px 0;padding:10px';copy.onchange=()=>{select.value=copy.value;select.dispatchEvent(new Event('change',{bubbles:true}));refreshPanel();};label.appendChild(copy);panel.appendChild(label);}
  const launch=document.createElement('button');launch.type='button';launch.textContent='▶ EXECUTE SCENARIO · 2s COUNTDOWN';launch.style.cssText='width:100%;margin-top:12px;padding:15px 8px;border:1px solid #f4df9b;border-radius:12px;background:#e4c783;color:#11271c;font-weight:900;letter-spacing:.02em';
  launch.onclick=()=>{const play=playbackButton();if(play&&!play.disabled){panel.style.display='none';countdownPlay(play);}else{sub.textContent='Choose a valid plan or use Change scenario before starting.';}};
  panel.appendChild(launch);
 }
 mk('▶ Watch / Replay',()=>{const target=playbackButton();if(target&&!target.disabled)countdownPlay(target);else{panel.style.display='block';refreshPanel();}});
 if(cfg.stepSelector)mk('Next stage',()=>{if(pending){clearTimeout(pending);pending=null;count.style.display='none';}svg.closest(cfg.controlRoot)?.querySelector(cfg.stepSelector)?.click();});
 if(cfg.pauseSelector)mk('Pause / Resume',()=>{if(pending){clearTimeout(pending);pending=null;count.style.display='none';}svg.closest(cfg.controlRoot)?.querySelector(cfg.pauseSelector)?.click();});
 mk('☑ Review score',()=>startReveal());
 mk('Change scenario',()=>{prepareScenario();panel.style.display='block';refreshPanel();});
 document.addEventListener('keydown',e=>{if(expanded&&e.key==='Escape')close();});
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x14291f);
 const camera=new THREE.PerspectiveCamera(48,1,.1,300);
 const routeGroup=new THREE.Group();scene.add(routeGroup);let routeSignature='';
 function updateRoutes(){if(!cfg.routeSelector)return;const paths=[...svg.querySelectorAll(cfg.routeSelector)],signature=paths.map(p=>p.getAttribute('d')).join('|');if(signature===routeSignature)return;routeSignature=signature;for(const child of [...routeGroup.children]){child.traverse(node=>{node.geometry?.dispose();if(Array.isArray(node.material))node.material.forEach(m=>m.dispose());else node.material?.dispose();});routeGroup.remove(child);}const vb=svg.viewBox.baseVal;for(const path of paths){const length=path.getTotalLength();if(!length)continue;const points=Array.from({length:24},(_,i)=>{const p=path.getPointAtLength(length*i/23);return new THREE.Vector3(((p.x-vb.x)/vb.width-.5)*32,.08,((p.y-vb.y)/vb.height-.5)*20);});const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineDashedMaterial({color:0xb8f1db,dashSize:.5,gapSize:.25}));line.computeLineDistances();routeGroup.add(line);const direction=points.at(-1).clone().sub(points.at(-2)).normalize();routeGroup.add(new THREE.ArrowHelper(direction,points.at(-1).clone().addScaledVector(direction,-.8),.8,0xb8f1db,.5,.3));}}
 let renderer;try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});}catch(error){controls.remove();portal.remove();canvas.remove();console.warn('Three.js renderer unavailable; the animated diagram remains usable.',error);return;}renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.domElement.style.cssText='display:block;width:100%;height:100%';canvas.appendChild(renderer.domElement);
 scene.add(new THREE.HemisphereLight(0xffffff,0x496b55,2));
 const field=new THREE.Mesh(new THREE.PlaneGeometry(34,21),new THREE.MeshLambertMaterial({color:0x286547}));field.rotation.x=-Math.PI/2;scene.add(field);
 for(let x=-15;x<=15;x+=10){const line=new THREE.Mesh(new THREE.BoxGeometry(.045,.025,20),new THREE.MeshBasicMaterial({color:0xb6d2b9}));line.position.set(x,.025,0);scene.add(line);}
 // Rugby H-posts at each end of the teaching pitch (illustrative scale).
 const postMaterial=new THREE.MeshStandardMaterial({color:0xf2e6c6});
 for(const end of [-16.6,16.6]){
  for(const z of [-2.6,2.6]){const upright=new THREE.Mesh(new THREE.CylinderGeometry(.065,.065,5.5,8),postMaterial);upright.position.set(end,2.75,z);scene.add(upright);}
  const crossbar=new THREE.Mesh(new THREE.CylinderGeometry(.065,.065,5.2,8),postMaterial);crossbar.rotation.x=Math.PI/2;crossbar.position.set(end,2.8,0);scene.add(crossbar);
 }
 const pieces={};const ball=new THREE.Mesh(new THREE.SphereGeometry(.34,16,12),new THREE.MeshStandardMaterial({color:0xffedba}));ball.scale.set(1.4,.75,.75);scene.add(ball);
 const sources=cfg.selectors?cfg.selectors.map(selector=>({selector,defender:false})):cfg.ids.map(id=>({id,defender:id.includes('defender')||id.includes('cover')||id.includes('-d')}));
 if(cfg.defenseSelector)for(let i=0;i<(cfg.maxDefenders||15);i++)sources.push({selector:cfg.defenseSelector,index:i,defender:true});
 if(cfg.drillSelector)for(let i=0;i<15;i++)sources.push({selector:cfg.drillSelector,index:i,defender:i>=8});
 sources.forEach((source,i)=>{const defender=source.defender;const id='piece-'+i;const obj=new THREE.Group();
 const body=new THREE.Mesh(new THREE.CylinderGeometry(.55,.7,1.55,10),new THREE.MeshStandardMaterial({color:defender?0xd76b6d:0xe6c77b}));body.position.y=.82;obj.add(body);
 const head=new THREE.Mesh(new THREE.SphereGeometry(.36,12,10),new THREE.MeshStandardMaterial({color:0xd9a47b}));head.position.y=1.85;obj.add(head);const labelCanvas=document.createElement('canvas');labelCanvas.width=256;labelCanvas.height=128;
 const texture=new THREE.CanvasTexture(labelCanvas);const tag=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthTest:false}));tag.position.y=2.85;tag.scale.set(2.5,1.25,1);obj.add(tag);source.labelCanvas=labelCanvas;source.labelTexture=texture;source.labelText=null;
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.9,.09,8,24),new THREE.MeshBasicMaterial({color:0xfff1b6}));ring.rotation.x=-Math.PI/2;ring.position.y=.1;obj.add(ring);source.ring=ring;
 scene.add(obj);pieces[id]=obj;source.object=obj;});
 let angle=0,enabled=false,raf=0;
 function pose(){const poses=[[0,37,37],[-27,35,31],[0,48,.1]];const [x,y,z]=poses[angle];camera.position.set((x*Math.cos(turn)-z*Math.sin(turn))/zoom,(y+tilt*12)/zoom,(x*Math.sin(turn)+z*Math.cos(turn))/zoom);camera.lookAt(0,0,0);}
 pose();
 function point(el){
  if(!el)return null;
  const r=el.getBoundingClientRect(),b=svg.getBoundingClientRect();if(!b.width||!b.height)return null;
  // SVG stays mounted in its original layout. Read node centers in its own viewBox.
  // This keeps native scenario event handlers and coordinates unchanged in fullscreen.
  const vb=svg.viewBox.baseVal;
  if(!vb||!vb.width||!vb.height)return null;
  const ctm=svg.getScreenCTM();if(!ctm)return null;
  const local=new DOMPoint(r.left+r.width/2,r.top+r.height/2).matrixTransform(ctm.inverse());
  return {x:((local.x-vb.x)/vb.width-.5)*32,z:((local.y-vb.y)/vb.height-.5)*20};
 }
 function frame(){
  if(!enabled)return;
  if(expanded&&cfg.title.startsWith('2v1')){
    const scope=svg.closest(cfg.controlRoot);
    const resultReady=!!scope?.querySelector('#quins-sim-watch')&&!scope.querySelector('#quins-sim-watch').hidden;
    if(resultReady&&!lastResultVisible)startReveal();
    if(!resultReady&&lastResultVisible)stopReveal();
    lastResultVisible=resultReady;
  }
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h){raf=requestAnimationFrame(frame);return;}if(w&&h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
  for(const source of sources){const el=source.id?document.getElementById(source.id):source.index===undefined?svg.querySelector(source.selector):svg.querySelectorAll(source.selector)[source.index];
   const visible=el&&getComputedStyle(el).visibility!=='hidden'&&getComputedStyle(el).display!=='none';
   source.object.visible=!!visible;if(visible){const p=point(el);if(p)source.object.position.set(p.x,0,p.z);
    const label=(el.querySelector?.('text')?.textContent||el.textContent||'').trim();
    if(label!==source.labelText){const context=source.labelCanvas.getContext('2d');if(context){context.clearRect(0,0,256,128);context.fillStyle='#09231b';context.fillRect(6,8,244,112);context.fillStyle='#fff5d3';context.font='bold 82px sans-serif';context.textAlign='center';context.textBaseline='middle';context.fillText(label,128,67);source.labelTexture.needsUpdate=true;}source.labelText=label;}
    source.ring.visible=el.dataset.ballOwner==='true'||el.dataset.ball==='true';
   }
  }
  const ballEl=cfg.ballSelector?svg.querySelector(cfg.ballSelector):document.getElementById(cfg.ball);
  ball.visible=!!ballEl&&getComputedStyle(ballEl).visibility!=='hidden'&&getComputedStyle(ballEl).opacity!=='0';
  const p=point(ballEl);if(p)ball.position.set(p.x,1.35,p.z);
  const status=svg.closest(cfg.controlRoot)?.querySelector(cfg.statusSelector)?.textContent||'';if(liveStatus.textContent!==status)liveStatus.textContent=status;
  canvas.dataset.renderFrames=String(Number(canvas.dataset.renderFrames||0)+1);canvas.dataset.visiblePlayers=String(sources.filter(s=>s.object.visible).length);
  updateRoutes();renderer.render(scene,camera);raf=requestAnimationFrame(frame);
 }
 toggle.onclick=()=>{enabled=!enabled;canvas.style.display=enabled?'block':'none';svg.style.opacity=enabled?'0':'';svg.style.pointerEvents=enabled?'none':'';toggle.textContent=enabled?'View: 2D diagram':'View: Three.js';toggle.setAttribute('aria-pressed',String(enabled));cameraButton.hidden=!enabled;if(enabled)frame();else cancelAnimationFrame(raf);};
 cameraButton.onclick=()=>{angle=(angle+1)%3;pose();};
 if(cfg.autoEnable)toggle.click();
}
let attempts=0;const check=()=>{drills.forEach(init);if(++attempts<30&&drills.some(d=>!document.querySelector(d.svg)))setTimeout(check,500)};check();
})();