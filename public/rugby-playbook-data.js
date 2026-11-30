/* Original Milele Fit teaching designs. Shared by browser and technical tests. */
(function(root,factory){'use strict';if(typeof module==='object'&&module.exports)module.exports=factory();else root.MilelePlaybook=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const sources=[
 {title:'World Rugby · Recognising and attacking space',url:'https://passport.world.rugby/coaching/key-factor-analysis/running/running-in-attack-recognising-and-attacking-space/'},
 {title:'World Rugby · Back line attack',url:'https://passport.world.rugby/coaching/key-factor-analysis/unit-skills/back-line-attack/'},
 {title:'Rugby Toolbox · Attacking back play',url:'https://www.rugbytoolbox.co.nz/resources-education/learn-more/articles/snook-on-coaching/attacking-back-play'},
 {title:'Decision making in competitive rugby · research (2021)',url:'https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2021.609127/full'}
];
const philosophy=[
 {name:'Perceive',text:'Count defenders. Read their spacing, movement and cover before choosing a channel.',objective:'Identify the opportunity before calling a move.',example:'In 3v2, count the two defenders and check whether either can cover both receivers.',practice:'Pause before release. Name the nearest defender, the outside defender and the available space.',question:'Does an extra attacker always mean a usable overlap?',answer:'No. Width, depth, cover and passing time decide whether the extra attacker is available.'},
 {name:'Position',text:'Offer width and useful depth. Every runner must be an available threat or connected support.',objective:'Arrive where the carrier can legally and accurately deliver the ball.',example:'An unders runner begins behind the ball and changes angle toward an inside seam; the outer runner holds width.',practice:'Run the same combination with narrow then wider spacing. Compare the receiver’s time and support.',question:'What makes support useful?',answer:'It is visible, reachable, on a legal receiving line and connected to the next action.'},
 {name:'Provoke',text:'Threaten real space to ask a defender a question. Watch the response; a decoy cannot force commitment.',objective:'Create a defensive decision while keeping more than one attacking option.',example:'A square carrier threatens a carry. If the defender narrows, an overs runner can threaten the outside shoulder.',practice:'Repeat against hold and drift. Describe the actual defender movement before choosing carry or pass.',question:'Must we complete the called move if the defender holds?',answer:'No. A call sets an intention; retain or adjust when the expected opening does not appear.'},
 {name:'Progress',text:'Use the opening when it exists. Otherwise carry with support, retain and build the next opportunity.',objective:'Finish the decision and reconnect after the pass or carry.',example:'After release, the passer works into support while the receiver advances. If cover closes the lane, protect continuity.',practice:'Watch through reception and continuation. Check who carries, who supports and where the defense finishes.',question:'Is a completed pass proof of a successful attack?',answer:'No. Review usable space, support, pressure and possession. A supported next phase can be the useful outcome.'}
];
const defenses=[
 {id:'drift',name:'Connected drift',cue:'Defenders advance and slide outward together.',counter:'Inside defenders stay connected and track runners coming back inside.'},
 {id:'hold',name:'Connected hold',cue:'Defenders stay square and share space without an early commitment.',counter:'Patience can close both passing lanes. Retain rather than invent an overlap.'},
 {id:'rush',name:'Rush / blitz',cue:'Fast forward pressure reduces time; watch for a defender closing inward.',counter:'Pressure can reach the passer before a deeper or wider option becomes usable.'},
 {id:'compressed',name:'Compressed line',cue:'Defenders gather around the ball, leaving width to investigate.',counter:'An early outward adjustment or covering defender can close the edge.'},
 {id:'wide',name:'Wide line',cue:'Defenders protect width; look for an internal seam.',counter:'Adjacent defenders can squeeze inward and shut an unders lane.'},
 {id:'dogleg',name:'Disconnected line',cue:'Adjacent defenders are at different depths.',counter:'The line can reconnect before the runner reaches the seam.'}
];
// Each route defines lateral movement from its own starting lane; no team diagrams are used.
const plays=[
 {id:'m01',name:'Hold and Give',players:['10','12'],routes:[0,0],formats:['2v1','2v2'],why:'Threaten forward to hold a defender, then pass only if support has usable space.',cue:'The primary defender commits to the carrier while support remains available.',adjust:'If the defender tracks support, carry into space. In 2v2 account for the second defender.',roles:['Carrier: stay square and read the defender.','Support: preserve depth and communicate.']},
 {id:'m02',name:'Inside Return',players:['10','12'],routes:[2,-10],formats:['2v1','2v2'],why:'A short switch reverses the attack against a defender moving outward.',cue:'An inside seam opens as the defender travels toward the outside threat.',adjust:'If inside cover stays connected, keep the ball; do not force the switch.',roles:['Carrier: threaten the outer shoulder.','Switch runner: cross behind the carrier into the inside seam.']},
 {id:'m03',name:'Seam Runner',players:['10','12','13'],routes:[0,-6,0],formats:['3v2','3v3','3v4'],why:'The unders runner attacks inside an outward-moving defender while the outer option preserves width.',cue:'The middle defender moves away from the inside seam.',adjust:'If the defender squeezes inward, assess the wider option or retain.',roles:['10: carry square with two passing options.','12: angle inward on an unders line.','13: hold the outside option and reconnect after release.']},
 {id:'m04',name:'Outside Arc',players:['12','13','14'],routes:[0,4,2],formats:['3v2','3v3','3v4'],why:'An overs runner threatens the outside shoulder of a defender narrowing toward the carrier.',cue:'The defender narrows, leaving space outside without the touchline closing it.',adjust:'If the defender follows the arc, straighten or retain. Avoid drifting the whole attack sideways.',roles:['12: fix attention with a genuine carry threat.','13: angle outward on an overs line.','Wing: keep width without running ahead of the pass.']},
 {id:'m05',name:'Short or Deep',players:['10','12','15'],routes:[0,-3,1],formats:['3v2','3v3','3v4'],why:'A real short option and a deeper receiver ask the defender to choose which space to protect.',cue:'The defender steps toward the short runner while the deeper passing lane remains available.',adjust:'If the defense holds deep, consider the short runner. Abandon a late pass under pressure.',roles:['10: read the short and deep lanes.','12: offer a genuine short carry; never obstruct.','15: arrive from depth as a second distributor.']},
 {id:'m06',name:'Return and Release',players:['10','12','13'],routes:[0,0,0],formats:['3v2','3v3','3v4'],why:'10 passes to 12 and wraps outside to offer a return pass; 13 retains the wide channel.',cue:'12 holds a defender long enough for 10 to reappear outside.',adjust:'If pressure reaches 12 early, carry or release directly to 13 instead of forcing the return.',roles:['10: pass then wrap behind 12.','12: receive, stay square and read return versus carry.','13: preserve the wider option.']},
 {id:'m07',name:'Four-Way Read',players:['10','12','13','14'],routes:[0,-5,3,0],formats:['4v4'],why:'Short and wide threats can create a temporary local 2v1 within an equal-number contest.',cue:'One defender commits while the other threats occupy adjacent defenders.',adjust:'If all four defenders stay connected, carry with support. Four attackers do not guarantee a spare player.',roles:['10: direct the first read.','12: offer the unders seam.','13: offer the outside shoulder.','Wing: hold usable width and support the receiver.']},
 {id:'m08',name:'Trail Connector',players:['10','12','13','15'],routes:[0,-4,1,0],formats:['4v4'],why:'A trailing fullback offers a deeper connection when the short threat attracts pressure.',cue:'The short defender steps up and the trailing receiver has time to connect.',adjust:'If the edge jams or the lane closes, retain or use a supported short carry.',roles:['10: assess the first pressure.','12: threaten short space.','13: hold the outside channel.','15: connect from depth; no fifth attacker is added.']}
].map(p=>({...p,evidence:'Original teaching design · Field validation pending'}));
// One labelled teaching example per play; changing live controls does not change a GIF.
const gifExamples={
 m01:{format:'2v1',defense:'compressed',receiver:'1',read:'One defender, two attackers. Look for commitment to the carrier.',move:'Stay square. Threaten a real carry before using the spare attacker.',release:'Pass to 12 only while the outside support is available.',adjust:'If the defender tracks 12, keep the ball and carry into space.'},
 m02:{format:'2v2',defense:'drift',receiver:'1',read:'The defense slides outward. Check the inside seam and inside cover.',move:'10 threatens outside; 12 changes direction behind the carrier.',release:'The short switch sends 12 back toward the inside seam.',adjust:'If inside cover stays connected, retain. Never force the switch.'},
 m03:{format:'3v3',defense:'wide',receiver:'1',read:'Defenders protect width. Read the middle defender and the inside seam.',move:'12 angles inward on an unders line. 13 keeps the outside option.',release:'10 passes to 12 on the unders line; the pass must stay backward.',adjust:'If defenders squeeze inward, consider width or keep possession.'},
 m04:{format:'3v2',defense:'compressed',receiver:'1',read:'The line is compressed. Check the outside shoulder and touchline.',move:'12 threatens forward; 13 arcs outward while the wing holds width.',release:'Use 13 on the overs line before the outside lane closes.',adjust:'If the defender follows the arc, straighten or retain with support.'},
 m05:{format:'3v3',defense:'compressed',receiver:'2',read:'Read short and deep lanes. Does the near defender step toward 12?',move:'12 offers a real short carry. 15 arrives from depth as a distributor.',release:'This example uses the deeper 15. The short option remains a read.',adjust:'If pressure removes the deep lane, use an available short option or retain.'},
 m06:{format:'3v2',defense:'hold',receiver:'1',read:'A return needs time. Check whether 12 can hold a defender.',move:'10 passes to 12, then wraps behind and reappears outside.',release:'12 returns to 10 in this example. 13 preserves the wide option.',adjust:'If 12 meets early pressure, carry or pass to 13; abandon the late return.'},
 m07:{format:'4v4',defense:'dogleg',receiver:'2',read:'Equal numbers: inspect the disconnected line. No spare player is guaranteed.',move:'12 offers unders, 13 offers overs and the wing holds usable width.',release:'This example releases to 13. Read the actual commitment before choosing.',adjust:'If the line reconnects, keep possession and build the next phase.'},
 m08:{format:'4v4',defense:'compressed',receiver:'3',read:'Read short pressure and the time available to the trailing receiver.',move:'12 threatens short; 13 keeps width; 15 connects from depth.',release:'This example uses 15. A deep connection still needs a usable lane.',adjust:'If the rush reaches the passer or jams the edge, retain with support.'}
};
function getPlay(id){const p=plays.find(p=>p.id===id);if(!p)throw new Error('Unknown play');return p;}
function scenario(id,format,defense,receiver='1',mirror=false){
 const p=getPlay(id),look=defenses.find(d=>d.id===defense);
 if(!p.formats.includes(format)||!look)throw new Error('Unsupported scenario');
 const n=Number(format.split('v')[1]);
 if(receiver!=='carry'&&(!/^\d$/.test(String(receiver))||Number(receiver)<1||Number(receiver)>=p.players.length))throw new Error('Invalid receiver');
 const target=p.id==='m06'?(receiver==='carry'?1:receiver==='1'?0:2):(receiver==='carry'?0:Number(receiver)),names=p.id==='m06'?['Scan','First release','12 receives; 10 wraps','Read the return','Return or wide reception']:['Scan','Threaten','Release','Receive','Reconnect'];
 const base=p.players.map((number,i)=>({number,x:i===0?7:4-i*.6,y:7+i*4}));
 if(p.id==='m05')base[2].x=1;
 if(p.id==='m08'){base[3].x=1;base[3].y=11;}
 const frames=names.map((name,step)=>{
  const t=Math.min(step,2)/2;
  const attack=base.map((a,i)=>({...a,x:a.x+7*t+(step>2?1.5*(step-2):0),y:a.y+p.routes[i]*t}));
  // At release, support is behind the ball. After reception it can accelerate.
  if(step>=2)for(let i=1;i<attack.length;i++)attack[i].x=Math.min(attack[i].x,attack[0].x-1.5);
  if(p.id==='m06'){
   // First pass 10 -> 12, then 10 wraps behind and outside 12 for the optional return.
   attack[0].x=[7,10,10.5,13,13][step];attack[0].y=[7,7,13,15,15][step];
   attack[1].x=[4,8,9,14,16][step];
  }
  const defending=Array.from({length:n},(_,i)=>{
   let y=7+i*(n===1?0:12/Math.max(1,n-1)),x=21-2.5*t;
   if(defense==='drift')y+=3*t;
   if(defense==='compressed')y=7+(y-7)*.5;
   if(defense==='wide')y=3+i*(18/Math.max(1,n-1));
   if(defense==='rush'){x-=3*t;if(i===n-1)y-=2*t;}
   if(defense==='dogleg'&&i===1)x-=3;
   // A credible nearby threat can draw the nearest defender; hold policy stays square.
   const threat=attack.reduce((a,b)=>Math.abs(b.y-y)<Math.abs(a.y-y)?b:a);
   if(defense!=='hold')y+=(threat.y-y)*.15*t;
   // Recovery follows the visible ball only after reception, never the future choice.
   if(step>3){y+=(attack[target].y-y)*.3;x-=1;}
   return {number:'D'+(i+1),x,y};
  });
  let owner=step<3?0:target;
  if(p.id==='m06')owner=step<2?0:step<4?1:target;
  const ball={x:attack[owner].x,y:attack[owner].y};
  return {name,attack,defense:defending,ball,owner};
 });
 const release=frames[p.id==='m06'?3:2],receive=frames[p.id==='m06'?4:3],a=receive.attack[receive.owner];
 const clearance=Math.min(...receive.defense.map(d=>Math.hypot(d.x-a.x,d.y-a.y)));
 const pressure=release.defense.some(d=>Math.hypot(d.x-release.ball.x,d.y-release.ball.y)<3);
 const outnumbered=n>p.players.length;
 const assessment=pressure?'Pressure at release':clearance<3?'Receiver covered':'Space to investigate';
 const feedback=pressure?'The passing player is under pressure in this illustration. Reconsider a late exchange and keep support connected.':clearance<3?'The receiver remains within the illustrated defensive reach. A completed pass alone does not beat this defense.':'The receiver has separation in this illustration. Check closing speed and support before committing; this is not a predicted line break.';
 const result={assessment,feedback:feedback+(outnumbered?' You are outnumbered: a supported carry or next-phase opportunity can be useful.':''),clearance,pressure,counts:{attack:p.players.length,defense:n}};
 // Continue beyond reception: advance with support until modeled contact or space.
 let contact=false;
 for(let tick=0;tick<12;tick++){
  const previous=frames.at(-1),owner=previous.owner;
  const attack=previous.attack.map((a,i)=>({...a,x:Math.min(29,a.x+(i===owner?1.25:.35))}));
  const carrier=attack[owner];
  const defending=previous.defense.map(d=>({...d,x:d.x-(d.x>carrier.x?.22:0),y:d.y+Math.max(-.45,Math.min(.45,carrier.y-d.y))}));
  contact=defending.some(d=>Math.hypot(d.x-carrier.x,d.y-carrier.y)<2.1);
  const terminal=contact||carrier.x>=27||tick===11;
  frames.push({name:terminal?(contact?'Contact · reconnect for the next phase':'Sequence complete · review the space'):'Advance with support',attack,defense:defending,ball:{x:carrier.x,y:carrier.y},owner,terminal});
  if(terminal)break;
 }
 result.outcome=contact?'Contact in this teaching model. Reconnect support and consider the next phase.':'Teaching sequence complete. The carrier advances with support; no automatic try is awarded.';
 if(mirror)for(const f of frames){for(const a of [...f.attack,...f.defense])a.y=26-a.y;f.ball.y=26-f.ball.y;}
 return {play:p,look,format,frames,result};
}
function sample(frames,progress){
 const value=Math.max(0,Math.min(frames.length-1,progress)),index=Math.floor(value),from=frames[index],to=frames[Math.min(index+1,frames.length-1)],t=value-index;
 const lerp=(a,b)=>({...a,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
 const inFlight=from.owner!==to.owner&&t>0&&t<1;
 return {...from,attack:from.attack.map((a,i)=>lerp(a,to.attack[i])),defense:from.defense.map((d,i)=>lerp(d,to.defense[i])),ball:lerp(from.ball,to.ball),owner:inFlight?null:from.owner,name:inFlight?'Pass in flight · watch the receiver':from.name};
}
return {version:'milele-original-v2',sources,philosophy,defenses,plays,gifExamples,getPlay,scenario,sample};
});
