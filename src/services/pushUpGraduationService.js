"use strict";

const { ApiError } = require("../lib/apiResponse");

const protocol = "level-0-kneeling-60-v1";
const attempts = user => user.pushUpMasteryGraduation || [];
function snapshot(user) {
  const latest = attempts(user).at(-1);
  return {
    userId: user.userId,
    attempt: latest ? {
      id: latest.id, protocol: latest.protocol, seconds: latest.seconds, reps: latest.reps,
      submittedAt: latest.submittedAt, status: latest.status, feedback: latest.feedback || "",
      reviewedAt: latest.reviewedAt || null
    } : null,
    level1Unlocked: latest?.status === "approved",
    baselineReady: user.pushUpMasteryLevel0?.baseline?.reps > 0
  };
}

function validateFields(input, keys) {
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.keys(input).length !== keys.length || !keys.every(key => Object.hasOwn(input, key))) {
    throw new ApiError("VALIDATION_ERROR", "Check the submitted assessment fields.", 400);
  }
}

function conflict(message) {
  throw new ApiError("ASSESSMENT_CONFLICT", message, 409);
}

function createPushUpGraduationService({ userStore }) {
  function submit(userId, input) {
    validateFields(input, ["id", "seconds", "reps"]);
    const { id, seconds, reps } = input;
    if (typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id) || seconds !== 60 ||
        !Number.isInteger(reps) || reps < 1 || reps > 100) {
      throw new ApiError("VALIDATION_ERROR", "Enter the valid kneeling reps from your complete 60-second attempt.", 400);
    }
    return snapshot(userStore.updateUser(userId, user => {
      const history = attempts(user);
      const previous = history.find(item => item.id === id);
      if (previous) {
        if (previous.reps !== reps || previous.seconds !== seconds) conflict("This attempt was already saved with different results.");
        return user;
      }
      if (history.at(-1)?.status === "pending") conflict("Your previous attempt is already waiting for review.");
      if (history.at(-1)?.status === "approved") conflict("You already graduated Level 0.");
      if (!(user.pushUpMasteryLevel0?.baseline?.reps > 0)) conflict("Save a Level 0 baseline with at least one controlled rep first.");
      user.pushUpMasteryGraduation = [...history, { id, protocol, reps, seconds, status: "pending", submittedAt: Date.now() }];
      return user;
    }));
  }

  function review(userId, trainerId, input) {
    if (userId === trainerId) throw new ApiError("CLIENT_ACCESS_DENIED", "A trainer cannot verify their own attempt.", 403);
    validateFields(input, ["id", "decision", "feedback", "formVerified", "plankVerified"]);
    const { id, decision, formVerified, plankVerified } = input;
    const feedback = typeof input.feedback === "string" ? input.feedback.trim() : "";
    if (typeof id !== "string" || !["approved", "revise"].includes(decision) || feedback.length < 3 || feedback.length > 600 ||
        typeof formVerified !== "boolean" || typeof plankVerified !== "boolean" ||
        (decision === "approved" && (!formVerified || !plankVerified))) {
      throw new ApiError("VALIDATION_ERROR", "Enter coaching feedback and confirm both checks to approve.", 400);
    }
    return snapshot(userStore.updateUser(userId, user => {
      const history = attempts(user);
      const latest = history.at(-1);
      if (latest?.id !== id) conflict("This attempt is no longer current. Reload before reviewing.");
      if (latest.status !== "pending") {
        if (latest.status === decision && latest.reviewerId === trainerId && latest.feedback === feedback &&
            latest.formVerified === formVerified && latest.plankVerified === plankVerified) return user;
        conflict("This attempt already has a recorded decision.");
      }
      user.pushUpMasteryGraduation = [...history.slice(0, -1), {
        ...latest, status: decision, feedback, reviewerId: trainerId, formVerified, plankVerified, reviewedAt: Date.now()
      }];
      return user;
    }));
  }

  return { read: userId => snapshot(userStore.loadUser(userId)), submit, review };
}

module.exports = { createPushUpGraduationService };
