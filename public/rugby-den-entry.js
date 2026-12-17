(function(){
'use strict';
const button=document.getElementById('enterRugbyDen'), status=document.getElementById('rugbyDenStatus');
button.addEventListener('click',async()=>{
 button.disabled=true;
 status.textContent='Connecting to Rugby Den…';
 try{
  const ready=await window.AuthStateRuntime?.whenReady?.();
  if(!ready?.ok||!window.AuthStateRuntime?.getAuthToken?.()){status.textContent='Sign in before entering Rugby Den.';return;}
  const launch=await window.PocketPTWorldLaunch.createArenaSession({roomId:'rugby_den'});
  const url=new URL(launch.launchUrl,location.href);
  if(url.searchParams.get('mode')!=='rugby_den')throw new Error('Room mismatch');
  location.assign(url.href);
 }catch(error){status.textContent='Unable to enter Rugby Den. Please try again.';}
 finally{button.disabled=false;}
});
})();