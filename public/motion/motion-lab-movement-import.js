(function(window,document){
  'use strict';
  const file=document.getElementById('miImportFile'),side=document.getElementById('miImportSide'),analyze=document.getElementById('miAnalyze'),reset=document.getElementById('miReset'),download=document.getElementById('miDownload'),output=document.getElementById('miReport'),status=document.getElementById('miStatus');
  if(!file||!side||!analyze||!reset||!download||!output||!status)return;
  const api=window.PocketPTMovementAnalysisReport;
  let generation=0,report=null;
  function clear(message){generation++;report=null;output.value='';download.disabled=true;status.textContent=message;analyze.disabled=!api||!file.files?.length;}
  file.addEventListener('change',()=>clear('Select Analyze to inspect the local recording.'));
  side.addEventListener('change',()=>clear('Side changed. Analyze again.'));
  reset.addEventListener('click',()=>{file.value='';side.value='';clear('No recording selected.');});
  analyze.addEventListener('click',async()=>{
    clear('Analyzing local recording…');
    const token=generation,selected=file.files?.[0];
    if(!api||!selected){clear('Select a recording first.');return;}
    analyze.disabled=true;
    const started=window.performance?.now();
    let diagnostic=null;
    try{
      if(selected.size>api.MAX_BYTES)throw new TypeError('recording_too_large');
      const text=await selected.text();
      if(token!==generation)return;
      report=api.importReport(text,{side:side.value||undefined});
      diagnostic=report;
      output.value=JSON.stringify(report,null,2);
      status.textContent='Candidate: standard push-up — '+report.status+'; '+report.usableFrameCount+'/'+report.frameCount+' usable frames; '+report.repetitions.length+' candidate sequence(s). Not an official score or animation approval.';
      download.disabled=false;
    }catch(error){if(token!==generation)return;diagnostic={status:'import_rejected',reasonCodes:[error instanceof TypeError ? error.message : 'read_failed']};clear('Import rejected: '+(error?.message||'invalid_recording'));}
    finally{
      if(token===generation)analyze.disabled=false;
      if(diagnostic)window.PocketPTMovementDiagnostics?.record(diagnostic,
        started === undefined ? null : window.performance.now()-started);
    }
  });
  download.addEventListener('click',()=>{
    if(!report)return;
    const url=window.URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='movement-analysis-report.json';
    document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>window.URL.revokeObjectURL(url),1000);
  });
  clear(api?'No recording selected.':'Analysis dependency unavailable. Reload the authorized lab.');
})(window,document);
