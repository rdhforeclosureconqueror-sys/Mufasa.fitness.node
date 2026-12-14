(function(root){
'use strict';
// Independent export artwork; never controls the competition recorder.
function draw(ctx,width,height,elapsed){
 const remaining=Math.max(0,Math.min(60,60-(Number.isFinite(elapsed)?elapsed:0)));
 const seconds=Math.ceil(remaining);
 const scale=Math.min(width*.92/360,height*.25/142);
 ctx.save();
 try {
 ctx.translate((width-360*scale)/2,8*scale);ctx.scale(scale,scale);
 ctx.fillStyle='rgba(8,15,19,.94)';ctx.fillRect(0,0,360,142);
 ctx.strokeStyle='#287a65';ctx.lineWidth=1.5;ctx.strokeRect(8,4,344,134);
 const gold=ctx.createLinearGradient(0,12,0,40);
 gold.addColorStop(0,'#fff4b4');gold.addColorStop(.45,'#f5ce60');gold.addColorStop(1,'#b88a30');
 function lotus(x){
 ctx.save();ctx.translate(x,30);ctx.scale(.65,.65);
 ctx.fillStyle='#123f35';ctx.strokeStyle='#e6c36e';ctx.lineWidth=1.4;
 for(const [a,b,c,d] of [[-15,0,0,-22],[ -24,12,-21,-13], [24,12,21,-13],[-25,22,-32,0],[25,22,32,0]]){
 ctx.beginPath();ctx.moveTo(0,15);ctx.quadraticCurveTo(a,b,c,d);ctx.quadraticCurveTo(-a*.2,d,0,15);ctx.closePath();ctx.fill();ctx.stroke();
 }ctx.restore();
 }
 lotus(32);lotus(328);
 ctx.textAlign='center';ctx.textBaseline='alphabetic';
 ctx.font='italic 900 26px sans-serif';ctx.fillStyle=gold;ctx.fillText('MILELEFIT.COM',180,36,240);
 ctx.font='bold 14px sans-serif';ctx.fillStyle='#e7fff5';ctx.fillText('PUSH-UP CHALLENGE',180,60);
 ctx.font='bold 48px monospace';ctx.fillStyle=remaining<=10?'#ff5151':'#8affd6';
 ctx.fillText(seconds===60?'01:00':'00:'+String(seconds).padStart(2,'0'),180,110);
 for(let i=0;i<30;i++){ctx.fillStyle=i<Math.ceil(remaining/2)?(remaining<=10?'#ff5151':'#39dba5'):'#20332f';ctx.fillRect(30+i*10,121,7,9);}
 }finally{ctx.restore();}
}
root.MileleChallengeBranding=Object.freeze({draw});
})(typeof window==='undefined'?globalThis:window);
