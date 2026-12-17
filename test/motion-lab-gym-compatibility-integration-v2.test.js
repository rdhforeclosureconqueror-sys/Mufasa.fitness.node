const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const integration=fs.readFileSync(path.join(__dirname,'../public/motion/motion-lab-gym-compatibility-integration.js'),'utf8');const entry=fs.readFileSync(path.join(__dirname,'../public/motion/motion-lab-gym-compatibility-entry.js'),'utf8');const panel=fs.readFileSync(path.join(__dirname,'../public/motion/motion-lab-gym-compatibility-panel.js'),'utf8');const bootstrap=fs.readFileSync(path.join(__dirname,'../motion-lab/motion-lab-bootstrap.js'),'utf8');
test('preserves current canonical Motion Lab lifecycle',()=>{assert.match(bootstrap,/thriller_motion_catalog/);assert.match(bootstrap,/MotionViewerBoundary\.create/);assert.ok(bootstrap.length>10000);});
test('preloads retarget safety and guards disposable runtime assignment before initialization can run',()=>{assert.match(entry,/retarget-motion-compatibility\.js/);assert.match(entry,/Object\.defineProperty\(window,"PocketPTDisposableMotionSession"/);assert.match(entry,/PocketPTRetargetMotionCompatibility\.installRuntime/);assert.match(entry,/__POCKETPT_RETARGET_RUNTIME_ASSIGNMENT_GUARD__/);const block=entry.indexOf('initializeButton.disabled=true'),guard=entry.indexOf('installRuntimeAssignmentGuard'),release=entry.indexOf('initializeButton.disabled=initializeWasDisabled');assert.ok(block>=0&&guard>block&&release>guard);});
test('loads compatibility authorities and retarget safety in strict order',()=>{const a=integration.indexOf('PERSONAL_AVATAR_COMPATIBILITY'),b=integration.indexOf('GYM_COMPATIBILITY_CONTROLLER'),c=integration.indexOf('RETARGET_COMPATIBILITY_POLICY'),d=integration.indexOf('GYM_COMPATIBILITY_PANEL_SCRIPT');assert.ok(a>=0&&b>a&&c>b&&d>c);});
test('uses the existing protected motion-lab asset route for feature modules',()=>{assert.match(entry,/\/dev\/motion-lab-assets\/retarget-motion-compatibility\.js/);assert.match(entry,/\/dev\/motion-lab-assets\/motion-lab-gym-compatibility-integration\.js/);assert.match(integration,/\/dev\/motion-lab-assets\/retarget-motion-compatibility\.js/);assert.match(integration,/\/dev\/motion-lab-assets\/motion-lab-gym-compatibility-panel\.js/);assert.match(panel,/PocketPTMotionLabGymCompatibilityPanel/);});
test('installs retarget safety around the canonical disposable runtime before the panel becomes ready',()=>{assert.match(integration,/PocketPTRetargetMotionCompatibility\.installRuntime\(window\.PocketPTDisposableMotionSession\)/);assert.match(integration,/__thrillerRetargetCompatibilityInstalled/);assert.ok(integration.indexOf('RETARGET_COMPATIBILITY_INSTALL')<integration.indexOf('GYM_COMPATIBILITY_PANEL_INSTALL'));});
test('waits for canonical runtime, remains retriable, and verifies rendered panel',()=>{assert.match(integration,/RUNTIME_READY/);assert.match(integration,/PocketPTMotionLabBootstrapDiagnostics/);assert.match(integration,/GYM_COMPATIBILITY_PANEL_RENDER/);assert.match(integration,/gymCompatibilityPanel/);assert.match(integration,/attempts%120===0/);assert.doesNotMatch(integration,/attempts>=120[^}]*clearInterval/);});
test('entry is idempotent and feature-local',()=>{assert.match(entry,/__POCKETPT_GYM_COMPATIBILITY_ENTRY__/);assert.match(entry,/motion-lab-gym-compatibility-integration\.js/);});
test('does not own Godot navigation or body tracking',()=>{assert.doesNotMatch(integration+entry,/GO_TO_MAT|MoveNet|TensorFlow|playAnimation|MotionViewerBoundary\.create/);});

const vm=require('node:vm');
function bootGuard(policy,initial){
  const button={disabled:false},scripts=[];
  const window={PocketPTRetargetMotionCompatibility:policy,PocketPTDisposableMotionSession:initial};
  const document={getElementById(){return button;},createElement(){return {dataset:{}};},head:{appendChild(n){scripts.push(n);}}};
  vm.runInNewContext(entry,{window,document});
  scripts[0].onload();
  return {window,button,scripts};
}
const rawRuntime={createMotionSession(){}};
const protect=value=>({...value,__thrillerRetargetCompatibilityInstalled:true});
test('assignment guard rejects null, unmarked and throwing policy results',()=>{
  for(const installRuntime of [()=>null,v=>v,()=>{throw Error('rejected');}]){
    const {window,button}=bootGuard({installRuntime});
    window.PocketPTDisposableMotionSession=rawRuntime;
    assert.equal(window.PocketPTDisposableMotionSession,undefined);
    assert.equal(button.disabled,true);
    assert.equal(window.PocketPTMotionLabGymCompatibilityEntryFailure.firstFailure,'RETARGET_COMPATIBILITY_ASSIGNMENT_GUARD');
  }
});
test('assignment guard uses current policy and preserves subsequent wrapper markers',()=>{
  const {window}=bootGuard({installRuntime:protect});
  window.PocketPTDisposableMotionSession=rawRuntime;
  assert.equal(window.PocketPTDisposableMotionSession.__thrillerRetargetCompatibilityInstalled,true);
  window.PocketPTRetargetMotionCompatibility={installRuntime:v=>({...protect(v),__thrillerOfflineTargetNativeRuntimeInstalled:true})};
  window.PocketPTDisposableMotionSession=window.PocketPTDisposableMotionSession;
  assert.equal(window.PocketPTDisposableMotionSession.__thrillerOfflineTargetNativeRuntimeInstalled,true);
});
test('initial unprotected runtime blocks initialization and integration loading',()=>{
  const {window,button,scripts}=bootGuard({installRuntime:()=>null},rawRuntime);
  assert.equal(window.PocketPTDisposableMotionSession,undefined);
  assert.equal(button.disabled,true);
  assert.equal(scripts.length,1);
});
