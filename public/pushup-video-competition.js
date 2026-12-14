(function installPushUpVideoCompetition(global){
'use strict';
const INTERNAL_FLAG='pushupCompetitionVisualOnly';
function isVisualOnlyEnabled(){return global.__MUFASA_INTERNAL_FLAGS__?.[INTERNAL_FLAG]===true;}
class VisualOnlyCompetitionMode{
 constructor({canvas,renderer}){if(!canvas||!renderer)throw new Error('A competition overlay canvas and renderer are required.');this.canvas=canvas;this.renderer=renderer;this.enabled=false;this.lastFrame=null;}
 enable(){if(!isVisualOnlyEnabled())return false;this.enabled=true;this.canvas.hidden=false;this.canvas.setAttribute('aria-hidden','false');return true;}
 observePose(frame){if(!this.enabled||!frame)return false;this.lastFrame=frame;this.renderer.draw(frame,'rgba(91, 192, 255, .95)');return true;}
 resize(transform){if(!this.enabled||!transform)return;this.renderer.setTransform(transform);if(this.lastFrame)this.renderer.draw(this.lastFrame,'rgba(91, 192, 255, .95)');}
 disable(){this.enabled=false;this.lastFrame=null;this.renderer.context?.clearRect(0,0,this.canvas.width,this.canvas.height);this.canvas.hidden=true;this.canvas.setAttribute('aria-hidden','true');}
}
global.PushUpVideoCompetition=Object.freeze({INTERNAL_FLAG,isVisualOnlyEnabled,VisualOnlyCompetitionMode});
})(window);
