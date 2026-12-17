'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../public/motion/motion-lab-adjusted-preview-persistence.js'), 'utf8');

function loadModule(phaseOwned = false) {
  const window = {
    PocketPTMotionLabPoseEditor: Object.freeze({
      VERSION: phaseOwned ? 'test-phase-key' : 'test-editor',
      ...(phaseOwned ? { buildAdjustedPreview() {} } : {}),
      exportAdjustment() {
        return Object.freeze({
          schemaVersion: 1,
          type: 'motion_lab_pose_adjustment',
          motionId: 'test-motion',
          edits: Object.freeze([
            Object.freeze({ phaseId: 'bottom', target: 'left_foot', mode: 'endpoint_or_root_translation' })
          ])
        });
      }
    })
  };
  const context = { window };
  vm.createContext(context);
  vm.runInContext(source, context);
  return context.window;
}

test('persistent preview installation fails closed unless exported authoring truth can be extended', () => {
  const context = { window: {} };
  vm.createContext(context);
  vm.runInContext(source, context);
  const runtime = { createMotionSession() { return {}; } };
  const out = context.window.PocketPTMotionLabAdjustedPreviewPersistence.install(runtime);
  assert.equal(out, null);
  assert.equal(context.window.PocketPTMotionLabAdjustedPreviewPersistence.snapshot().firstFailingBoundary, 'editor_export_contract_available');
});

test('exported adjustment explicitly describes all-sample preview propagation', () => {
  const window = loadModule();
  const runtime = { createMotionSession() { return {}; } };
  const installed = window.PocketPTMotionLabAdjustedPreviewPersistence.install(runtime);
  assert.ok(installed?.createMotionSession);

  const payload = window.PocketPTMotionLabPoseEditor.exportAdjustment();
  assert.equal(payload.previewPersistence.enabled, true);
  assert.equal(payload.previewPersistence.scope, 'all_track_samples');
  assert.equal(payload.previewPersistence.strategy, 'constant_local_delta_from_edited_phase');
  assert.deepEqual(Array.from(payload.previewPersistence.sourcePhaseIds), ['bottom']);
  assert.equal(payload.previewPersistence.canonicalMotionSpecUnchanged, true);
});

for (const phaseOwned of [false, true]) {
  test('preview and export agree for ' + (phaseOwned ? 'phase keys' : 'legacy propagation'), () => {
    const window = loadModule(phaseOwned);
    const api = window.PocketPTMotionLabAdjustedPreviewPersistence;
    const track = values => ({name:'root.position', times:[0,.5,1], values:new Float32Array(values)});
    const canonical = {name:'canonical',tracks:[track([0,0,0,1,0,0,2,0,0])]};
    const preview = {name:'test [POSE EDIT PREVIEW]',tracks:[track([0,0,0,1,.25,0,2,0,0])]};
    const session = {sessionClip:canonical,mixer:{clipAction(clip){return clip;}},loadMotionSpec(){return {status:'ready'};}};
    const wrapped = api.install({createMotionSession(){return session;}});
    const active = wrapped.createMotionSession();
    active.loadMotionSpec();
    assert.equal(active.mixer.clipAction(preview),preview);
    const payload = window.PocketPTMotionLabPoseEditor.exportAdjustment().previewPersistence;
    const snapshot = api.snapshot();
    assert.equal(snapshot.propagationScope, phaseOwned ? 'authored_phase_keys' : 'all_track_samples');
    assert.equal(snapshot.propagationStrategy, phaseOwned ? 'pose_editor_key_authority' : 'constant_local_delta_from_edited_phase');
    assert.equal(snapshot.propagationScope,payload.scope);
    assert.equal(snapshot.propagationStrategy,payload.strategy);
    assert.equal(snapshot.lastWriter,phaseOwned ? 'pose_editor_phase_keys' : 'legacy_adjusted_preview_persistence');
    assert.deepEqual(Array.from(preview.tracks[0].values),phaseOwned ? [0,0,0,1,.25,0,2,0,0] : [0,.25,0,1,.25,0,2,.25,0]);
    assert.deepEqual(Array.from(canonical.tracks[0].values),[0,0,0,1,0,0,2,0,0]);
  });
}
