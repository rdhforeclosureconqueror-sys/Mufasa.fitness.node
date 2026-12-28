(function (root) {
  'use strict';
  const instructions = 'Position your body sideways to the camera. Make sure your hands, head and feet are all visible. You have three seconds to get into your push-up position. Recording will begin automatically.';
  const links = [
    ['nose','left_shoulder'], ['nose','right_shoulder'], ['left_shoulder','right_shoulder'],
    ['left_shoulder','left_elbow'], ['left_elbow','left_wrist'], ['right_shoulder','right_elbow'], ['right_elbow','right_wrist'],
    ['left_shoulder','left_hip'], ['right_shoulder','right_hip'], ['left_hip','right_hip'],
    ['left_hip','left_knee'], ['left_knee','left_ankle'], ['right_hip','right_knee'], ['right_knee','right_ankle']
  ];
  const confidenceGraceMs = 200;

  function wait(signal, delay) {
    return new Promise(resolve => {
      if (signal.aborted) {resolve(); return;}
      const finish = () => {
        root.clearTimeout(timer);
        signal.removeEventListener('abort', finish);
        resolve();
      };
      const timer = root.setTimeout(finish, delay);
      signal.addEventListener('abort', finish, {once:true});
    });
  }

  function speak(text, signal, limit) {
    return new Promise(resolve => {
      const synthesis = root.speechSynthesis;
      if (!synthesis || !root.SpeechSynthesisUtterance || signal.aborted) {resolve(false); return;}
      const word = new root.SpeechSynthesisUtterance(text);
      let done = false;
      const finish = (spoken, cancel = false) => {
        if (done) return;
        done = true;
        root.clearTimeout(timer);
        word.onend = word.onerror = null;
        signal.removeEventListener('abort', abort);
        if (cancel) {try {synthesis.cancel();} catch (_) {}}
        resolve(spoken);
      };
      const abort = () => finish(false, true);
      const timer = root.setTimeout(abort, limit);
      signal.addEventListener('abort', abort, {once:true});
      word.onend = () => finish(true);
      word.onerror = () => finish(false);
      try {synthesis.speak(word);} catch (_) {finish(false);}
    });
  }

  function validatePlayback(video, url, signal) {
    return new Promise((resolve, reject) => {
      let sought = false;
      const finish = error => {
        root.clearTimeout(timeout);
        for (const event of ['loadedmetadata', 'durationchange', 'seeked']) video.removeEventListener(event, check);
        video.removeEventListener('error', failed);
        signal.removeEventListener('abort', cancelled);
        if (error) reject(error);
        else resolve();
      };
      const failed = () => finish(Error('This video could not be played. Please retake the challenge.'));
      const cancelled = () => finish(Error('Playback cancelled.'));
      const check = () => {
        const duration = video.duration;
        if (Number.isFinite(duration)) {
          if (Math.abs(duration - 60) > 1) {
            finish(Error('The video did not contain a full 60-second attempt. Please retake the challenge.'));
            return;
          }
          if (sought) video.currentTime = 0;
          finish();
        } else if (duration === Infinity && !sought) {
          // Some MediaRecorder WebM files only report their duration after seeking.
          sought = true;
          try {video.currentTime = 1e6;} catch (_) {failed();}
        }
      };
      const timeout = root.setTimeout(failed, 5000);
      for (const event of ['loadedmetadata', 'durationchange', 'seeked']) video.addEventListener(event, check);
      video.addEventListener('error', failed);
      signal.addEventListener('abort', cancelled, {once:true});
      video.src = url;
      video.load();
    });
  }

  function mount({video, overlay, canStart, sessionId, counterEnabled=false}) {
    const api = root.PushUpVideoCompetition;
    const $ = id => root.document.getElementById(id);
    const controls = $('arenaVideoControls'), button = $('arenaStartVideo'), status = $('arenaVideoStatus');
    let counter=null;
    if(counterEnabled===true&&root.PocketPTArenaLiveCounter){
      try{counter=root.PocketPTArenaLiveCounter.create({root,container:controls,video});}catch(_){/* Optional feedback cannot prevent recording. */}
    }
    function counterCall(method,...args){
      try{counter?.[method](...args);}catch(_){try{counter?.dispose();}catch(_){}counter=null;}
    }
    const playback = $('arenaVideoPlayback'), retake = $('arenaRetakeVideo');
    const review = new api.CompetitionReview();
    const confirm = $('arenaConfirmVideo'), form = $('arenaSubmission'), count = $('arenaClaimedCount'), consent = $('arenaVideoConsent'), submit = $('arenaSubmitVideo');
    let confirmed = false, sending = false, attempted = false, submissionId = null, generation = 0, upload = null;
    const brandUpload=$('arenaBrandUpload'), brandStart=$('arenaBrandStart'), brandExport=$('arenaBrandExport'), brandCancel=$('arenaBrandCancel'), brandDownload=$('arenaBrandDownload'), brandStatus=$('arenaBrandStatus');
    const brandPreview=$('arenaBrandPreview');
    const share=$('arenaShareVideo');
    let brandJob=null, brandUrl=null, submittedOriginal=null, brandedBlob=null, sharing=false;
    function shareSource(){return brandedBlob;}
    share?.addEventListener('click',async()=>{
      const blob=shareSource();
      if(sharing||brandJob||sending||validating||recorder.state!=='idle')return;
      if(!blob){brandStatus.textContent='Create or retry the branded video before sharing.';return;}
      try{
        const mime=blob.type.split(';')[0];
        const file=new root.File([blob], 'milelefit-push-up-branded.'+(mime==='video/mp4'?'mp4':'webm'),{type:mime});
        const data={files:[file]};
        if(!root.navigator?.share||!root.navigator?.canShare?.(data)){
          brandStatus.textContent='File sharing is unavailable. Download the branded video and upload it in your social app.';
          return;
        }
        sharing=true;renderBrand();
        await root.navigator.share(data);
      }catch(error){if(error.name!=='AbortError')brandStatus.textContent='Sharing could not open. Download the branded video and upload it manually.';}
      finally{sharing=false;renderBrand();}
    });
    function clearBrandDownload(){
      if(brandPreview){brandPreview.pause();brandPreview.removeAttribute('src');brandPreview.load();brandPreview.hidden=true;}
      if(brandUrl) root.URL.revokeObjectURL(brandUrl);
      brandUrl=null;brandedBlob=null;brandDownload.hidden=true;brandDownload.removeAttribute?.('href');
    }
    function renderBrand(){
      const busy=Boolean(brandJob);
      if(share){share.hidden=!shareSource();share.disabled=busy||sending||validating||sharing||recorder.state!=='idle';share.textContent='Share branded video';}
      brandExport.hidden=!(brandUpload.files?.[0]||review.blob||submittedOriginal)||Boolean(validating);
      brandExport.disabled=busy||sending||recorder.state!=='idle';
      brandCancel.hidden=!busy;
      brandUpload.disabled=brandStart.disabled=busy||sending||recorder.state!=='idle';
    }
    function invalidateExport(){brandJob?.abort();clearBrandDownload();renderBrand();}
    brandUpload.addEventListener('change',()=>{invalidateExport();brandStart.value='0';brandStatus.textContent='';renderBrand();});
    brandStart.addEventListener('input',invalidateExport);
    brandCancel.addEventListener('click',()=>{brandJob?.abort();clearBrandDownload();brandStatus.textContent='Export cancelled. Create or retry the branded video before sharing.';renderBrand();});
    brandExport.addEventListener('click',async()=>{
      if(brandJob||sending||validating||recorder.state!=='idle')return;
      const file=brandUpload.files?.[0], source=file||review.blob||submittedOriginal;
      if(!source)return;
      clearBrandDownload();
      const job=new root.AbortController();brandJob=job;render();
      brandStatus.textContent='Preparing branded video…';
      try{
        const result=await root.MileleChallengeExport.exportVideo(source,{signal:job.signal,start:file?Number(brandStart.value):0,onProgress:p=>{if(!job.signal.aborted)brandStatus.textContent='Creating branded video: '+Math.round(p*100)+'%';}});
        if(job.signal.aborted)return;
        brandUrl=root.URL.createObjectURL(result);brandedBlob=result;
        brandDownload.href=brandUrl;brandDownload.download='milelefit-push-up-challenge.'+(result.type.includes('mp4')?'mp4':'webm');brandDownload.hidden=false;
        if(brandPreview){brandPreview.src=brandUrl;brandPreview.hidden=false;}
        brandStatus.textContent='Branded video validated. Preview it before downloading.';
      }catch(error){brandStatus.textContent=job.signal.aborted?'Export cancelled. Create or retry the branded video before sharing.':error.message+' Create or retry the branded video before sharing.';}
      finally{if(brandJob===job){brandJob=null;render();}}
    });
    function resetSubmission() {
      generation++; upload?.abort(); upload = null;
      confirmed = sending = attempted = false; submissionId = null;
      count.value = ''; consent.checked = false;
    }
    async function sendAttempt() {
      if (sending || brandJob || validating || !confirmed || !consent.checked || !review.setCount(count.value)) return;
      const draft = review.draft();
      if (!draft || !sessionId) {status.textContent = 'Sign-in required. Your recording is still available.'; return;}
      const current = generation;
      sending = true; render();
      status.textContent = 'Sending recording…';
      try {
        submissionId ||= root.crypto.randomUUID();
        upload = new root.AbortController();
        const signal = upload.signal;
        const encoded = await new Promise((resolve, reject) => {
          const reader = new root.FileReader();
          const finish = (error) => {
            root.clearTimeout(timer);
            signal.removeEventListener('abort', cancel);
            reader.onload = reader.onerror = null;
            if (error) reject(error);
            else resolve(String(reader.result).split(',')[1]);
          };
          const cancel = () => {finish(Error('Video preparation cancelled')); reader.abort?.();};
          const timer = root.setTimeout(cancel, 10000);
          signal.addEventListener('abort', cancel, {once:true});
          reader.onload = () => finish();
          reader.onerror = () => finish(Error('Video could not be read'));
          try {reader.readAsDataURL(draft.video);} catch (error) {finish(error);}
        });
        if (current !== generation) return;
        const requestBody = JSON.stringify({submissionId,claimedCount:draft.claimedCount,videoBase64:encoded,mime:draft.video.type.split(';')[0],consent:true});
        attempted = true;
        render();
        const timeout = root.setTimeout(() => upload?.abort(), 45000);
        let response;
        try {
          response = await root.fetch('/api/game/pushup-video-submissions',{
            method:'POST', credentials:'same-origin', signal:upload.signal,
            headers:{'Content-Type':'application/json','x-arena-session':sessionId},
            body:requestBody
          });
          const result = await response.json();
          if (current !== generation) return;
          if (!response.ok || (result.data || result).accepted !== true) throw Error('Submission not confirmed');
          submittedOriginal = draft.video;
          clearPlayback({preserveExport:true});
          render();
          status.textContent = 'Your attempt has been saved! '+draft.claimedCount+' submitted repetitions. Awaiting administrator review. Official repetitions pending. Create branded video below.';
        } finally {root.clearTimeout(timeout);}
      } catch (_) {
        if (current === generation) status.textContent = attempted ? 'Submission not confirmed. Retry to send the same recording.' : 'Video could not be prepared. Retry or retake your recording.';
      } finally {
        if (current === generation) {sending = false; upload = null; render();}
      }
    }
    const joints = new Map(links.flat().map(name => [name, {x:0, y:0, at:-Infinity}]));
    let sourceWidth = 0, sourceHeight = 0, expiry, validating = null;

    function paint(ctx, width, rect, mirror) {
      if (sourceWidth !== video.videoWidth || sourceHeight !== video.videoHeight) return;
      const expiresBefore = root.performance.now() - confidenceGraceMs;
      const x = point => rect.x + (mirror ? sourceWidth - point.x : point.x) * rect.scale;
      const y = point => rect.y + point.y * rect.scale;
      ctx.strokeStyle = '#62d7ff';
      ctx.lineWidth = Math.max(2, width / 175);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const [a, b] of links) {
        const start = joints.get(a), end = joints.get(b);
        if (start.at < expiresBefore || end.at < expiresBefore) continue;
        ctx.moveTo(x(start), y(start));
        ctx.lineTo(x(end), y(end));
      }
      ctx.stroke();
    }

    function drawPreview() {
      try {
        const width = Math.round(overlay.clientWidth), height = Math.round(overlay.clientHeight);
        if (!width || !height) return;
        const dpr = Math.min(2, root.devicePixelRatio || 1);
        const ctx = overlay.getContext('2d');
        if (overlay.width !== Math.round(width * dpr)) overlay.width = Math.round(width * dpr);
        if (overlay.height !== Math.round(height * dpr)) overlay.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
        if (sourceWidth && sourceHeight) {
          const rect = api.videoFrameRect(sourceWidth, sourceHeight, width, height);
          paint(ctx, width, rect, video.style.transform === 'scaleX(-1)');
        }
      } catch (_) {
        // Video and the recorder remain independent of the overlay.
      }
    }

    function clearPose() {
      root.clearTimeout(expiry);
      sourceWidth = sourceHeight = 0;
      for (const joint of joints.values()) joint.at = -Infinity;
      drawPreview();
    }

    function observePose(packet,timing) {
      counterCall('observePose',packet,timing);
      const {width, height} = packet?.video || {};
      if (!width || !height || width !== video.videoWidth || height !== video.videoHeight) return;
      if (sourceWidth !== width || sourceHeight !== height) clearPose();
      sourceWidth = width;
      sourceHeight = height;
      const now = root.performance.now();
      for (const point of packet.keypoints || []) {
        const joint = joints.get(point.name || point.part);
        if (!joint || !(point.score >= .30) || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
        const alpha = now - joint.at > confidenceGraceMs ? 1 : .25 + .45 * point.score;
        joint.x += alpha * (point.x - joint.x);
        joint.y += alpha * (point.y - joint.y);
        joint.at = now;
      }
      drawPreview();
      root.clearTimeout(expiry);
      expiry = root.setTimeout(clearPose, confidenceGraceMs + 1);
    }

    async function prepare(signal, go) {
      status.textContent = instructions;
      const spoken = await speak(instructions, signal, 15000);
      if (!spoken) await wait(signal, 5000);
      for (const [number, word] of [[3,'Three'], [2,'Two'], [1,'One']]) {
        if (signal.aborted) return;
        status.textContent = String(number);
        if (spoken) void speak(word, signal, 950);
        await wait(signal, 1000);
      }
      if (signal.aborted) return;
      if (spoken) void speak('Go!', signal, 950);
      go();
    }

    function render() {
      const saved = $('arenaSavedLinks');
      if (saved) saved.hidden = !submittedOriginal;
      button.hidden = !canStart() || recorder.state !== 'idle' || Boolean(review.blob) || Boolean(brandJob);
      retake.hidden = !review.blob || Boolean(validating);
      playback.hidden = retake.hidden;
      retake.disabled = sending || attempted || Boolean(brandJob);
      confirm.hidden = !review.blob || Boolean(validating) || confirmed;
      form.hidden = !review.blob || Boolean(validating) || !confirmed;
      count.disabled = consent.disabled = sending || attempted;
      submit.disabled = sending || Boolean(brandJob) || !consent.checked || !review.setCount(count.value);
      renderBrand();
    }

    function clearPlayback({preserveExport=false}={}) {
      if (!preserveExport) {brandJob?.abort(); clearBrandDownload();}
      if (!review.blob) return;
      validating?.abort();
      validating = null;
      playback.pause();
      playback.removeAttribute('src');
      playback.load();
      review.clear();
      resetSubmission();
    }

    const recorder = new api.CompetitionRecordingController({
      video, enabled:canStart, canStart, prepare, monitorCamera:true,
      drawPose: (canvas, ctx, rect) => paint(ctx, canvas.width, rect, false),
      onState(state) {
        counterCall('onState',state);
        status.textContent = {recording:'Go! 60 seconds remaining', stopping:'Preparing playback…'}[state] || '';
        render();
      },
      onClock:event=>counterCall('onClock',event),
      onRemaining(seconds) {
        if (seconds < 60) status.textContent = seconds + ' seconds remaining';
      },
      async onComplete(blob) {
        const validation = new root.AbortController();
        validating = validation;
        status.textContent = 'Checking video playback…';
        try {
          const url = review.load(blob);
          render();
          await validatePlayback(playback, url, validation.signal);
          if (validation.signal.aborted) return;
          validating = null;
          status.textContent = 'Recording complete. Replay, retake or confirm your video.';
          render();
          confirm.focus();
        } catch (error) {
          if (validation.signal.aborted) return;
          clearPlayback();
          validating = null;
          status.textContent = error.message;
          render();
        }
      },
      onError(error) {status.textContent = error.message;}
    });
    confirm.addEventListener('click', () => {confirmed = true; render(); count.focus();});
    count.addEventListener('input', render);
    consent.addEventListener('change', render);
    submit.addEventListener('click', sendAttempt);
    button.addEventListener('click', () => {if(brandJob||sending||recorder.state!=='idle')return false; counterCall('reset'); submittedOriginal=null; clearBrandDownload(); return recorder.start();});
    retake.addEventListener('click', () => {
      if (brandJob || sending || attempted) return;
      clearPlayback();
      counterCall('reset');
      status.textContent = '';
      render();
      button.focus();
    });
    return {
      render(active) {controls.hidden = !active; render();},
      observePose, clearPose,
      // Backgrounding releases live resources without discarding a completed attempt.
      suspend() {recorder.cancel(); clearPose(); playback.pause(); brandPreview?.pause(); render();},
      get hasAttempt() {return Boolean(review.blob || submittedOriginal || brandedBlob || brandJob);},
      get busy() {return recorder.state !== 'idle' || sending || Boolean(brandJob);},
      stop() {submittedOriginal=null; brandJob?.abort(); clearBrandDownload(); brandUpload.value=''; brandStatus.textContent=''; recorder.cancel(); counterCall('reset'); clearPlayback(); resetSubmission(); clearPose(); status.textContent = ''; render();}
    };
  }

  root.PocketPTArenaVideoCompetition = Object.freeze({mount});
})(window);
