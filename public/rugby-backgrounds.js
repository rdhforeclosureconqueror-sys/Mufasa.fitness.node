(()=>{"use strict";
const key="milele.rugby.background.last", reduced=matchMedia("(prefers-reduced-motion: reduce)");
async function start(){
 const route=location.pathname;
 const shared=["/independent-workouts.html","/anatomy-engine/exercise-preview.html"].includes(route);
 const params=new URLSearchParams(location.search),from=params.get("from");
 const rugbyOrigin=from==="rugby"||from==="beast"||from==="journal"&&["rugby","beast"].includes(params.get("journalFrom"));
 if(shared&&!rugbyOrigin)return;
 const cinematic=route==="/rugby-player.html"; if(cinematic)document.body.classList.add("rugby-cinematic"); if(route==="/rugby-policy-dashboard.html")return;
 document.body.dataset.rugbyGlass=/rugby-assessments\.html|rugby-assessment-guides\//.test(route)?"assessment":/rugby-development-review\.html/.test(route)?"development":"standard";
 const response=await fetch("/assets/rugby/backgrounds/manifest.json",{cache:"no-cache"});if(!response.ok)return;
 const images=[...new Set((await response.json()).images)].filter(x=>typeof x==="string"&&x.startsWith("/assets/rugby/backgrounds/"));
 if(!images.length)return;
 let last;try{last=localStorage.getItem(key)}catch{}
 const pick=()=>{const pool=reduced.matches?images.filter(x=>!/\.gif$/i.test(x)):images;const choices=pool.filter(x=>x!==last);return (choices.length?choices:pool)[Math.floor(Math.random()*(choices.length||pool.length))]};
 const layers=[0,1].map(()=>{const el=document.createElement("div");el.className="rugby-background-layer";el.setAttribute("aria-hidden","true");document.body.prepend(el);return el});
 let active=0,busy=false;
 async function rotate(){if(busy||document.hidden)return;busy=true;try{const url=pick();if(!url)return;const img=new Image();img.src=url;await img.decode();document.body.classList.add("rugby-background-enabled");const next=1-active;layers[next].style.backgroundImage='linear-gradient(rgba(5,12,10,.76),rgba(5,12,10,.86)),url('+JSON.stringify(url)+')';layers[next].classList.toggle("rugby-pan-reverse",cinematic&&next===0);layers[next].classList.add("rugby-background-visible");layers[active].classList.remove("rugby-background-visible");active=next;last=url;try{localStorage.setItem(key,url)}catch{} }catch{}finally{busy=false}}
 await rotate();setInterval(()=>{if(!reduced.matches)rotate()},cinematic?7000:30000);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>start().catch(()=>{}),{once:true});else start().catch(()=>{});
})();