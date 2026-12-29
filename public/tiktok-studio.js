"use strict";
(function(){
  function isVideo(file){return Boolean(file && typeof file.name==="string" && typeof file.type==="string" && file.type.startsWith("video/") && file.size>0);}
  function postDetails(file,caption){if(!isVideo(file))throw Error("video_required");return {videoName:file.name,caption:String(caption||"")};}
  if(typeof module!=="undefined" && module.exports)module.exports={isVideo,postDetails};
  if(typeof document==="undefined")return;
  const fileInput=document.getElementById("videoFile"),preview=document.getElementById("preview"),caption=document.getElementById("caption"),status=document.getElementById("status"),button=document.getElementById("export"),count=document.getElementById("count");
  let file=null,url=null;
  function clear(){if(url)URL.revokeObjectURL(url);url=null;file=null;preview.removeAttribute("src");preview.load();button.disabled=true;}
  fileInput.addEventListener("change",()=>{
    clear();const selected=fileInput.files[0];
    if(!isVideo(selected)){status.textContent="Choose a nonempty video file.";return;}
    file=selected;url=URL.createObjectURL(file);preview.src=url;status.textContent=file.name;button.disabled=false;
  });
  preview.addEventListener("error",()=>{if(file){status.textContent="This browser cannot preview the selected video.";button.disabled=true;}});
  caption.addEventListener("input",()=>{count.textContent=Array.from(caption.value).length+" characters";});
  button.addEventListener("click",()=>{
    if(!file)return;
    const blob=new Blob([JSON.stringify(postDetails(file,caption.value),null,2)],{type:"application/json"});
    const download=URL.createObjectURL(blob),link=document.createElement("a");
    link.href=download;link.download="tiktok-post-details.json";link.click();
    setTimeout(()=>URL.revokeObjectURL(download),1000);
  });
  window.addEventListener("pagehide",()=>{if(url)URL.revokeObjectURL(url);});
})();
