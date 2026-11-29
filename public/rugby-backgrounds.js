(()=>{"use strict";
const key="milele.rugby.background.last", reduced=matchMedia("(prefers-reduced-motion: reduce)");
async function start(){
 const response=await fetch("/assets/rugby/backgrounds/manifest.json",{cache:"no-cache"});if(!response.ok)return;
 const images=[...new Set((await response.json()).images)].filter(x=>typeof x==="string"&&x.startsWith("/assets/rugby/backgrounds/"));
 if(!images.length)return;
 let last;try{last=localStorage.getItem(key)}catch{}
 const pick=()=>{const choices=images.filter(x=>x!==last);return (choices.length?choices:images)[Math.floor(Math.random()*(choices.length||images.length))]};
 const layers=[0,1].map(()=>{const el=document.createElement("div");el.className="rugby-background-layer";el.setAttribute("aria-hidden","true");document.body.prepend(el);return el});
 let active=0,busy=false;
 async function rotate(){if(busy||document.hidden)return;busy=true;try{const url=pick();const img=new Image();img.src=url;await img.decode();const next=1-active;layers[next].style.backgroundImage='linear-gradient(rgba(5,12,10,.76),rgba(5,12,10,.86)),url('+JSON.stringify(url)+')';layers[next].classList.add("rugby-background-visible");layers[active].classList.remove("rugby-background-visible");active=next;last=url;try{localStorage.setItem(key,url)}catch{} }catch{}finally{busy=false}}
 document.body.classList.add("rugby-background-enabled");await rotate();setInterval(()=>{if(!reduced.matches)rotate()},30000);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>start().catch(()=>{}),{once:true});else start().catch(()=>{});
})();