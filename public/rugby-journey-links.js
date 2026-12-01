(function(){
 'use strict';
 // Navigation context only: no storage, identifiers, analytics or network calls.
 const input=new URLSearchParams(location.search),safe=new URLSearchParams();
 const rules={utm_source:/^[a-z0-9_-]{1,40}$/,utm_medium:/^[a-z0-9_-]{1,40}$/,utm_campaign:/^[a-z0-9_-]{1,64}$/};
 for(const [key,rule]of Object.entries(rules)){
  const values=input.getAll(key);
  if(values.length===1&&rule.test(values[0]))safe.set(key,values[0]);
 }
 if(!safe.size)return;
 const destinations=new Set(['/rugby-player.html','/rugby-assessments.html']);
 for(const anchor of document.querySelectorAll('a[data-rugby-journey][href]')){
  try{
   const url=new URL(anchor.getAttribute('href'),location.origin);
   if(url.origin!==location.origin)continue;
   let target=url;
   if(url.pathname==='/login.html'){
    const raw=url.searchParams.get('returnTo');
    if(!raw||!raw.startsWith('/')||raw.startsWith('//')||/[\\\u0000-\u0020]/.test(raw))continue;
    target=new URL(raw,location.origin);
    if(target.origin!==location.origin)continue;
   }
   if(!destinations.has(target.pathname))continue;
   for(const [key,value]of safe)if(!target.searchParams.has(key))target.searchParams.set(key,value);
   if(target!==url)url.searchParams.set('returnTo',target.pathname+target.search+target.hash);
   anchor.setAttribute('href',url.pathname+url.search+url.hash);
  }catch(_){/* Invalid destinations stay untouched. */}
 }
})();
