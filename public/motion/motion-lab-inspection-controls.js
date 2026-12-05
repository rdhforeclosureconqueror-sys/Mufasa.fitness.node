(function (window, document) {
  "use strict";

  const runtime = window.PocketPTDisposableMotionSession;
  if (!runtime || typeof runtime.createMotionSession !== "function") return;

  const radians = degrees => degrees * Math.PI / 180;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const presets = { viewFront: 0, viewRight: 90, viewBack: 180, viewLeft: -90 };
  const buttons = [...Object.keys(presets), "viewReset", "viewPan", "viewZoomIn", "viewZoomOut"];
  let activeSession = null;
  let frame = null;
  let view = null;
  let panMode = false;

  // Sample the skinned mesh, including root translations and intermediate poses.
  // A temporary mixer restores the exact live pose when it releases its bindings.
  function motionBounds(session) {
    const { THREE, avatar, sessionClip, motionSupport, motionSpec } = session;
    const bounds = new THREE.Box3();
    const sample = new THREE.Box3();
    function include(root) {
      root.updateMatrixWorld(true);
      bounds.union(sample.setFromObject(root, true));
    }

    if (Number.isFinite(sessionClip?.duration) && sessionClip.duration > 0) {
      const mixer = new THREE.AnimationMixer(avatar);
      const action = mixer.clipAction(sessionClip);
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      action.play();
      const duration = sessionClip.duration;
      const steps = clamp(Math.ceil(duration * 12), 12, 36);
      const times = new Set(Array.from({ length: steps + 1 }, (_, index) => index * duration / steps));
      for (const phase of motionSpec?.phases || []) {
        if (Number.isFinite(phase.normalizedTime)) times.add(clamp(phase.normalizedTime, 0, 1) * duration);
      }
      try {
        for (const time of [...times].sort((a, b) => a - b)) {
          mixer.setTime(time);
          include(avatar);
        }
      } finally {
        mixer.stopAllAction();
        mixer.uncacheRoot(avatar);
        avatar.updateMatrixWorld(true);
      }
    } else {
      include(avatar);
    }
    if (motionSupport) include(motionSupport);
    return bounds;
  }

  function refreshFrame(session) {
    if (activeSession !== session) return;
    if (!session.avatar) {
      frame = null;
      enableButtons(false);
      return;
    }
    if (frame?.avatar !== session.avatar || frame.clip !== session.sessionClip || frame.support !== session.motionSupport) {
      const bounds = motionBounds(session);
      if (bounds.isEmpty()) {
        frame = null;
        enableButtons(false);
        return;
      }
      const size = bounds.getSize(new session.THREE.Vector3());
      const sideView = size.z > size.y;
      frame = {
        avatar: session.avatar, clip: session.sessionClip, support: session.motionSupport,
        bounds, center: bounds.getCenter(new session.THREE.Vector3()),
        yaw: session.motionSupport ? 50 : sideView ? 70 : 0,
        pitch: session.motionSupport ? 5 : sideView ? 18 : size.x > size.y ? 18 : 0
      };
      enableButtons(true);
      reset();
    } else if (frame.aspect !== session.camera.aspect) {
      applyView(view.yaw, view.pitch);
    }
  }

  function applyView(yawDegrees, pitchDegrees) {
    const session = activeSession;
    if (!frame || !session?.camera) return { status: "failed", code: "inspection_camera_unavailable" };
    const { camera, THREE } = session;
    view.yaw = Number(yawDegrees) || 0;
    view.pitch = clamp(Number(pitchDegrees) || 0, -70, 70);
    const yaw = radians(view.yaw);
    const pitch = radians(view.pitch);
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const backward = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const up = new THREE.Vector3().crossVectors(backward, right);
    const tan = Math.tan(radians(camera.fov / 2));
    const aspect = camera.aspect;
    const { min, max } = frame.bounds;
    const offset = new THREE.Vector3();
    let fitDistance = .1;
    for (const x of [min.x, max.x]) {
      for (const y of [min.y, max.y]) {
        for (const z of [min.z, max.z]) {
          offset.set(x, y, z).sub(frame.center);
          const height = Math.abs(offset.dot(up));
          const width = Math.abs(offset.dot(right)) / aspect;
          fitDistance = Math.max(fitDistance, offset.dot(backward) + 1.18 * Math.max(width, height) / tan);
        }
      }
    }
    const target = frame.center.clone().addScaledVector(right, view.panX).addScaledVector(up, view.panY);
    const distance = fitDistance / view.zoom;
    const eye = target.clone().addScaledVector(backward, distance);
    session.camera.position.set(eye.x, eye.y, eye.z);
    session.camera.lookAt(target);
    camera.near = .01;
    camera.far = Math.max(10, distance + frame.bounds.getSize(offset).length() * 3);
    camera.updateProjectionMatrix();
    frame.aspect = aspect;
    return { status: "ready", yawDegrees: view.yaw, pitchDegrees: view.pitch };
  }

  function reset() {
    if (!frame) return { status: "failed", code: "inspection_camera_unavailable" };
    view = { yaw: frame.yaw, pitch: frame.pitch, panX: 0, panY: 0, zoom: 1 };
    return applyView(view.yaw, view.pitch);
  }

  function orbitBy(dx, dy) {
    if (view) return applyView(view.yaw + dx, view.pitch + dy);
  }

  function panBy(dx, dy, canvas) {
    if (!frame) return;
    const scale = 2 * activeSession.camera.position.distanceTo(frame.center) *
      Math.tan(radians(activeSession.camera.fov / 2)) / Math.max(1, canvas.clientHeight);
    const limit = frame.bounds.getSize(new activeSession.THREE.Vector3()).length();
    view.panX = clamp(view.panX - dx * scale, -limit, limit);
    view.panY = clamp(view.panY + dy * scale, -limit, limit);
    applyView(view.yaw, view.pitch);
  }

  function zoomBy(factor) {
    if (!frame) return;
    view.zoom = clamp(view.zoom * factor, .5, 4);
    applyView(view.yaw, view.pitch);
  }

  function enableButtons(enabled) {
    for (const id of buttons) {
      const button = document.getElementById(id);
      if (button) button.disabled = !enabled;
    }
  }

  function wireButtons() {
    const callbacks = {
      ...Object.fromEntries(Object.entries(presets).map(([id, yaw]) => [id, () => applyView(yaw, 0)])),
      viewReset: reset,
      viewPan: event => {
        panMode = !panMode;
        event.currentTarget.setAttribute("aria-pressed", String(panMode));
      },
      viewZoomIn: () => zoomBy(1.25),
      viewZoomOut: () => zoomBy(.8)
    };
    for (const [id, callback] of Object.entries(callbacks)) {
      const button = document.getElementById(id);
      if (!button || button.dataset.inspectionWired === "1") continue;
      button.dataset.inspectionWired = "1";
      button.addEventListener("click", callback);
    }
  }

  function wireCanvas(session) {
    const canvas = session.canvas;
    if (!canvas) return;
    canvas.style.touchAction = "none";
    let pointerId = null;
    let lastX = 0;
    let lastY = 0;
    session.addListener(canvas, "pointerdown", event => {
      if (!frame || pointerId !== null || event.button !== 0) return;
      pointerId = event.pointerId;
      lastX = event.clientX;
      lastY = event.clientY;
      canvas.setPointerCapture?.(pointerId);
      event.preventDefault();
    });
    session.addListener(canvas, "pointermove", event => {
      if (event.pointerId !== pointerId) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      if (panMode || event.shiftKey) panBy(dx, dy, canvas);
      else orbitBy(dx * .45, -dy * .30);
      event.preventDefault();
    });
    function release(event) {
      if (event.pointerId === pointerId) pointerId = null;
    }
    session.addListener(canvas, "pointerup", release);
    session.addListener(canvas, "pointercancel", release);
    session.addListener(canvas, "lostpointercapture", release);
  }

  function wrappedCreate(options = {}) {
    const session = runtime.createMotionSession({
      ...options,
      onFrame(active) {
        refreshFrame(active);
        options.onFrame?.(active);
      }
    });
    const start = session.start.bind(session);
    const dispose = session.dispose.bind(session);
    session.start = async container => {
      const out = await start(container);
      if (out?.status === "ready" && session.state === "running") {
        activeSession = session;
        frame = null;
        view = null;
        panMode = false;
        document.getElementById("viewPan")?.setAttribute("aria-pressed", "false");
        wireButtons();
        wireCanvas(session);
      }
      return out;
    };
    session.dispose = () => {
      if (activeSession === session) {
        activeSession = null;
        frame = null;
        view = null;
        enableButtons(false);
      }
      return dispose();
    };
    return session;
  }

  window.PocketPTDisposableMotionSession = Object.freeze({ ...runtime, createMotionSession: wrappedCreate });
  window.PocketPTMotionLabInspection = Object.freeze({
    wireButtons, setView: applyView, orbitBy, reset,
    front: () => applyView(0, 0),
    right: () => applyView(90, 0),
    back: () => applyView(180, 0),
    left: () => applyView(-90, 0)
  });
  wireButtons();
})(window, document);
