(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PocketPTSupportedMiniSquatClip = api;
})(globalThis, function () {
  "use strict";

  const spec = Object.freeze({
    motionId: "mini_squat",
    durationSeconds: 3,
    phases: Object.freeze([
      { id: "stand", normalizedTime: 0 },
      { id: "lower", normalizedTime: .15 },
      { id: "bottom", normalizedTime: .5 },
      { id: "return", normalizedTime: .6 }
    ])
  });

  function compile(THREE, motion, avatar) {
    const vector = (x, y, z) => new THREE.Vector3(x, y, z);
    const position = node => node.getWorldPosition(vector());
    const rotation = node => node.getWorldQuaternion(new THREE.Quaternion());
    const find = name => avatar.getObjectByName(name);
    const hips = find("Hips");
    const limbs = ["Left", "Right"].flatMap(side => [
      { nodes: ["UpLeg", "Leg", "Foot"].map(name => find(side + name)), pole: vector(0, 0, 1), isArm: false },
      { nodes: ["Arm", "ForeArm", "Hand"].map(name => find(side + name)), pole: vector(side === "Left" ? .35 : -.35, -1, 0), isArm: true }
    ]);
    const animated = [hips, ...limbs.flatMap(limb => limb.nodes)];
    if (motion !== spec || animated.some(node => !node?.isBone)) {
      return { status: "failed", code: "coach_squat_skeleton_unbound" };
    }

    const rest = new Map(animated.map(node => [node, { position: node.position.clone(), rotation: node.quaternion.clone() }]));
    const hipPosition = position(hips);
    const hipRotation = rotation(hips);
    const anchors = limbs.map(({ nodes: [upper, lower, end], isArm }) => {
      const target = position(end);
      const shoulder = position(upper);
      const upperLength = shoulder.distanceTo(position(lower));
      const lowerLength = position(lower).distanceTo(target);
      if (isArm) {
        target.set(shoulder.x * 1.35, hipPosition.y + .17, hipPosition.z + .35);
        // Shorter arm rigs need a closer, higher rail to stay reachable during the squat.
        if (target.distanceTo(shoulder) > .96 * (upperLength + lowerLength)) {
          target.y += .06;
          target.z -= .06;
        }
      }
      const endRotation = rotation(end);
      if (isArm) {
        const handDirection = position(end).sub(position(lower)).normalize();
        endRotation.premultiply(new THREE.Quaternion().setFromUnitVectors(handDirection, vector(0, -.25, 1).normalize()));
      }
      return { target, endRotation, upperLength, lowerLength };
    });

    function restore() {
      for (const [node, transform] of rest) {
        node.position.copy(transform.position);
        node.quaternion.copy(transform.rotation);
      }
      avatar.updateMatrixWorld(true);
    }

    function setWorldRotation(node, quaternion) {
      node.quaternion.copy(rotation(node.parent).invert().multiply(quaternion));
      node.updateMatrixWorld(true);
    }

    function aim(node, child, target) {
      const origin = position(node);
      const from = position(child).sub(origin).normalize();
      const to = target.clone().sub(origin).normalize();
      const swing = new THREE.Quaternion().setFromUnitVectors(from, to);
      setWorldRotation(node, swing.multiply(rotation(node)));
    }

    function solve(limb, { target, endRotation, upperLength, lowerLength }) {
      const [upper, lower, end] = limb.nodes;
      const start = position(upper);
      const axis = target.clone().sub(start);
      const distance = axis.length();
      if (distance >= upperLength + lowerLength || distance <= Math.abs(upperLength - lowerLength)) return false;
      axis.divideScalar(distance);
      const reach = (upperLength ** 2 - lowerLength ** 2 + distance ** 2) / (2 * distance);
      const bend = Math.sqrt(Math.max(0, upperLength ** 2 - reach ** 2));
      const perpendicular = limb.pole.clone().addScaledVector(axis, -limb.pole.dot(axis)).normalize();
      const joint = start.addScaledVector(axis, reach).addScaledVector(perpendicular, bend);
      aim(upper, lower, joint);
      aim(lower, end, target);
      setWorldRotation(end, endRotation);
      return position(end).distanceTo(target) < .001;
    }

    const times = [];
    const hipPositions = [];
    const quaternions = new Map(animated.map(node => [node, []]));
    try {
      for (let frame = 0; frame <= 72; frame++) {
        const depth = (1 - Math.cos(2 * Math.PI * frame / 72)) / 2;
        restore();
        hips.position.copy(hips.parent.worldToLocal(hipPosition.clone().add(vector(0, -.014 - .066 * depth, -.035 - .081 * depth))));
        const lean = new THREE.Quaternion().setFromAxisAngle(vector(1, 0, 0), .06 + .16 * depth);
        setWorldRotation(hips, lean.multiply(hipRotation));
        if (limbs.some((limb, index) => !solve(limb, anchors[index]))) {
          return { status: "failed", code: "coach_squat_contact_unreachable" };
        }
        times.push(frame / 24);
        hipPositions.push(...hips.position.toArray());
        for (const node of animated) quaternions.get(node).push(...node.quaternion.toArray());
      }
    } finally {
      restore();
    }

    const tracks = [new THREE.VectorKeyframeTrack("Hips.position", times, hipPositions)];
    for (const node of animated) tracks.push(new THREE.QuaternionKeyframeTrack(node.name + ".quaternion", times, quaternions.get(node)));
    const hand = anchors[1].target;
    const floor = new THREE.Box3().setFromObject(avatar).min.y;
    return {
      status: "ready",
      clip: new THREE.AnimationClip("Supported Mini Squat · Coach Avatar", motion.durationSeconds, tracks),
      diagnostics: {
        motionId: motion.motionId,
        trackCount: tracks.length,
        contactNames: limbs.map(limb => limb.nodes[2].name),
        contactTargets: anchors.map(anchor => anchor.target.toArray()),
        rail: { halfWidth: Math.abs(hand.x) + .12, y: hand.y - .045, z: hand.z + .045, floor }
      }
    };
  }

  return Object.freeze({ spec, compile });
});
