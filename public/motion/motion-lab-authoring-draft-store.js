(function initMotionLabAuthoringDraftStore(root, document) {
  'use strict';

  const VERSION = '1.2.0-authoring-draft-transition-plan';
  const PREFIX = 'pocketpt.motionLab.authoringDraft.v1:';
  let lastSnapshot = Object.freeze({ status: 'idle', motionId: null, savedAt: null, firstFailingBoundary: null });

  function publish(patch) { lastSnapshot = Object.freeze({ ...lastSnapshot, ...patch }); }
  function el(id) { return document.getElementById(id); }
  function status(message, kind = 'ready') {
    const node = el('poseEditorSaveStatus');
    if (node) { node.textContent = message; node.dataset.status = kind; }
  }
  function editor() { return root.PocketPTMotionLabPoseEditor; }
  function directionAuthoring() { return root.PocketPTMotionLabMotionDirectionAuthoring; }
  function session() { return editor()?.getActiveSession?.() || null; }
  function motionId() { return session()?.motionSpec?.motionId || editor()?.exportAdjustment?.()?.motionId || null; }
  function key(id) { return `${PREFIX}${encodeURIComponent(String(id || ''))}`; }

  function readRecord(id) {
    if (!id) return null;
    try {
      const raw = root.localStorage?.getItem?.(key(id));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.schemaVersion !== 1 || parsed?.motionId !== id || !parsed?.clip) return null;
      return parsed;
    } catch (_) { return null; }
  }

  function updateButtons() {
    const id = motionId();
    const hasSaved = Boolean(readRecord(id));
    const save = el('poseEditorSaveDraft');
    const load = el('poseEditorLoadDraft');
    const remove = el('poseEditorDeleteDraft');
    if (save) save.disabled = !id;
    if (load) load.disabled = !id || !hasSaved;
    if (remove) remove.disabled = !id || !hasSaved;
    const label = el('poseEditorSavedDraftState');
    if (label) label.textContent = hasSaved ? 'SAVED' : 'NONE';
  }

  function serializeClip(THREE, clip) {
    if (clip?.toJSON) return clip.toJSON();
    if (THREE?.AnimationClip?.toJSON) return THREE.AnimationClip.toJSON(clip);
    return null;
  }

  function saveDraft() {
    const api = editor();
    const active = session();
    const id = motionId();
    if (!api || !active || !id) {
      status('Load a generated motion before saving.', 'failed');
      publish({ status: 'failed', firstFailingBoundary: 'active_motion_available' });
      return { status: 'failed', code: 'active_motion_required' };
    }
    const adjustment = api.exportAdjustment?.();
    const transitionPlan = directionAuthoring()?.exportPlan?.() || null;
    const hasPoseEdits = Array.isArray(adjustment?.edits) && adjustment.edits.length > 0;
    const hasDirectedTransitions = Array.isArray(transitionPlan?.transitions) && transitionPlan.transitions.length > 0;
    const captured = active.motionSpec?.generationMetadata?.cameraCapture === true;
    if (!hasPoseEdits && !hasDirectedTransitions && !captured) {
      status('Make at least one pose or directed-transition adjustment before saving.', 'failed');
      publish({ status: 'failed', motionId: id, firstFailingBoundary: 'authoring_edits_available' });
      return { status: 'failed', code: 'authoring_edits_required' };
    }

    const built = hasDirectedTransitions
      ? directionAuthoring()?.buildPreview?.({ play: false, refreshPose: true })
      : hasPoseEdits ? api.playAdjustedPreview?.() : { status: "ready" };
    if (built?.status !== 'ready') {
      status(`Could not build the adjusted motion (${built?.code || 'preview_failed'}).`, 'failed');
      publish({ status: 'failed', motionId: id, firstFailingBoundary: hasDirectedTransitions ? 'directed_preview_build' : 'adjusted_preview_build' });
      return built || { status: 'failed', code: 'preview_failed' };
    }
    active.pause?.();
    const clipJson = serializeClip(active.THREE, active.sessionClip);
    if (!clipJson) {
      status('Adjusted clip could not be serialized.', 'failed');
      publish({ status: 'failed', motionId: id, firstFailingBoundary: 'clip_serialization' });
      return { status: 'failed', code: 'clip_serialization_failed' };
    }
    const savedAt = new Date().toISOString();
    const record = Object.freeze({
      schemaVersion: 1,
      storeVersion: VERSION,
      motionId: id,
      exerciseId: adjustment?.exerciseId || transitionPlan?.exerciseId || active.motionSpec?.exerciseId || null,
      savedAt,
      adjustment,
      transitionPlan: hasDirectedTransitions ? transitionPlan : null,
      clip: clipJson
    });
    try {
      root.localStorage?.setItem?.(key(id), JSON.stringify(record));
    } catch (error) {
      status('Browser storage rejected the authored motion.', 'failed');
      publish({ status: 'failed', motionId: id, firstFailingBoundary: 'browser_storage_write' });
      return { status: 'failed', code: 'browser_storage_write_failed', cause: String(error?.message || error) };
    }
    status(`Saved authored motion draft for ${id}.`);
    publish({ status: 'saved', motionId: id, savedAt, directedTransitionCount: transitionPlan?.transitions?.length || 0, firstFailingBoundary: null });
    updateButtons();
    return { status: 'ready', motionId: id, savedAt, editCount: adjustment?.edits?.length || 0, directedTransitionCount: transitionPlan?.transitions?.length || 0 };
  }

  function loadDraft() {
    const api = editor();
    const active = session();
    const id = motionId();
    const record = readRecord(id);
    if (!api || !active || !id || !record) {
      status('No saved authored motion exists for the loaded motion.', 'failed');
      publish({ status: 'failed', motionId: id, firstFailingBoundary: 'saved_draft_available' });
      return { status: 'failed', code: 'saved_draft_missing' };
    }
    const { THREE, motionSpec } = active;
    if (!THREE?.AnimationClip?.parse || !motionSpec) {
      status('Motion runtime cannot restore the saved draft.', 'failed');
      publish({ status: 'failed', motionId: id, firstFailingBoundary: 'clip_parse_available' });
      return { status: 'failed', code: 'clip_parse_unavailable' };
    }
    let clip;
    try { clip = THREE.AnimationClip.parse(record.clip); }
    catch (error) {
      status('Saved authored motion is unreadable.', 'failed');
      publish({ status: 'failed', motionId: id, firstFailingBoundary: 'saved_clip_parse' });
      return { status: 'failed', code: 'saved_clip_parse_failed', cause: String(error?.message || error) };
    }
    clip.name = `${motionSpec.motionId} [SAVED AUTHORING DRAFT]`;
    const compiler = Object.freeze({
      compile() {
        return Object.freeze({
          status: 'ready', clip,
          diagnostics: Object.freeze({
            motionId: id,
            exerciseId: motionSpec.exerciseId,
            authoredDraft: true,
            authoredDraftSavedAt: record.savedAt,
            authoredDraftStoreVersion: record.storeVersion || null,
            authoredDraftEditCount: record.adjustment?.edits?.length || 0,
            authoredDraftDirectedTransitionCount: record.transitionPlan?.transitions?.length || 0
          })
        });
      }
    });
    active.stop?.();
    const out = active.loadMotionSpec(motionSpec, compiler);
    if (out?.status !== 'ready') {
      status(`Saved draft could not be loaded (${out?.code || 'load_failed'}).`, 'failed');
      publish({ status: 'failed', motionId: id, firstFailingBoundary: 'saved_draft_load' });
      return out || { status: 'failed', code: 'saved_draft_load_failed' };
    }
    const restored = api.importAdjustment?.(record.adjustment || { schemaVersion: 1, type: 'motion_lab_pose_adjustment', motionId: id, edits: [] });
    if (restored?.status !== 'ready') {
      status(`Saved clip loaded, but edit state could not be restored (${restored?.code || 'edit_state_restore_failed'}).`, 'failed');
      publish({ status: 'failed', motionId: id, savedAt: record.savedAt, firstFailingBoundary: 'saved_edit_state_restore' });
      return restored || { status: 'failed', code: 'saved_edit_state_restore_failed' };
    }
    if (record.transitionPlan) {
      const transitionRestored = directionAuthoring()?.restorePlan?.(record.transitionPlan);
      if (transitionRestored?.status !== 'ready') {
        status(`Saved clip loaded, but directed transition state could not be restored (${transitionRestored?.code || 'transition_state_restore_failed'}).`, 'failed');
        publish({ status: 'failed', motionId: id, savedAt: record.savedAt, firstFailingBoundary: 'saved_transition_state_restore' });
        return transitionRestored || { status: 'failed', code: 'saved_transition_state_restore_failed' };
      }
    } else directionAuthoring()?.restorePlan?.({ schemaVersion: 1, type: 'motion_lab_transition_direction_plan', motionId: id, transitions: [] });
    status(`Loaded saved authored motion from ${record.savedAt}. ${record.adjustment?.edits?.length || 0} edit(s) and ${record.transitionPlan?.transitions?.length || 0} directed transition(s) restored.`);
    publish({ status: 'loaded', motionId: id, savedAt: record.savedAt, directedTransitionCount: record.transitionPlan?.transitions?.length || 0, firstFailingBoundary: null });
    updateButtons();
    return { status: 'ready', motionId: id, savedAt: record.savedAt, editCount: record.adjustment?.edits?.length || 0, directedTransitionCount: record.transitionPlan?.transitions?.length || 0 };
  }

  function deleteDraft() {
    const id = motionId();
    if (!id) return { status: 'failed', code: 'active_motion_required' };
    try { root.localStorage?.removeItem?.(key(id)); } catch (_) {}
    status('Saved authored motion draft deleted. Canonical Motion Spec was not changed.');
    publish({ status: 'deleted', motionId: id, savedAt: null, firstFailingBoundary: null });
    updateButtons();
    return { status: 'ready', motionId: id };
  }

  function install() {
    const save = el('poseEditorSaveDraft');
    if (!save || !editor()?.getActiveSession) return null;
    if (save.dataset.authoringDraftStoreWired !== '1') {
      save.dataset.authoringDraftStoreWired = '1';
      save.addEventListener('click', saveDraft);
      el('poseEditorLoadDraft')?.addEventListener('click', loadDraft);
      el('poseEditorDeleteDraft')?.addEventListener('click', deleteDraft);
    }
    directionAuthoring()?.install?.();
    updateButtons();
    if (!root.__motionLabAuthoringDraftTimer) root.__motionLabAuthoringDraftTimer = root.setInterval?.(updateButtons, 1000);
    publish({ status: 'installed', firstFailingBoundary: null });
    return root.PocketPTMotionLabAuthoringDraftStore;
  }

  root.PocketPTMotionLabAuthoringDraftStore = Object.freeze({ VERSION, install, saveDraft, loadDraft, deleteDraft, hasDraft: id => Boolean(readRecord(id)), readDraft: readRecord, snapshot: () => lastSnapshot });
  function tryInitialInstall() { install(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tryInitialInstall, { once: true }); else tryInitialInstall();
})(window, document);
