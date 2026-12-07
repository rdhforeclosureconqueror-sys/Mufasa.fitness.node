"use strict";

const { randomUUID } = require("node:crypto");
const { ApiError } = require("../lib/apiResponse");

const records = user => user.pushUpRecordedGraduation || [];
const current = user => records(user).at(-1);
const validId = id => typeof id === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
const validCount = count => Number.isInteger(count) && count > 0 && count <= 100;

function reject(message, status = 400) {
  throw new ApiError("PUSH_UP_GRADUATION", message, status);
}

function videoLink(value) {
  if (typeof value !== "string" || value.length > 500) reject("Enter a YouTube or Vimeo video link.");
  let link;
  try { link = new URL(value); } catch { reject("Enter a YouTube or Vimeo video link."); }
  if (link.protocol !== "https:" || link.username || link.password || link.port) reject("Use a secure video link.");
  if (["youtube.com", "www.youtube.com", "youtu.be"].includes(link.hostname)) {
    const id = link.hostname === "youtu.be" ? link.pathname.slice(1) : link.pathname === "/watch" ? link.searchParams.get("v") : "";
    if (/^[a-zA-Z0-9_-]{11}$/.test(id || "")) return "https://www.youtube.com/watch?v=" + id;
  }
  if (["vimeo.com", "www.vimeo.com"].includes(link.hostname) && /^\/\d{1,12}(?:\/[a-zA-Z0-9]{6,32})?\/?$/.test(link.pathname)) {
    return "https://vimeo.com" + link.pathname;
  }
  reject("Use a YouTube watch link or a Vimeo video link.");
}

function view(entry) {
  if (!entry || entry.status === "withdrawn") return null;
  const { id, url, left, right, format, audience, status, feedback, submittedAt, community } = entry;
  return { id, url, left, right, format, audience, status, feedback, submittedAt,
    community: { passes: community.filter(vote => vote.verdict === "pass").length,
      concerns: community.filter(vote => vote.verdict === "concern").length } };
}

function snapshot(user) {
  return { userId: user.userId, baselineReady: user.pushUpMasteryLevel1?.baseline?.reps > 0,
    level2Eligible: current(user)?.status === "approved", attempt: view(current(user)) };
}

function replace(user, entry) {
  user.pushUpRecordedGraduation = [...records(user).slice(0, -1), entry];
  return user;
}

function createPushUpRecordedGraduationService({ userStore }) {
  function submit(userId, input) {
    const { id, left, right, format, audience, seconds } = input || {};
    if (!validId(id) || !validCount(left) || !validCount(right) || seconds !== 60 ||
        !["alternate", "five"].includes(format) || !["staff", "community"].includes(audience)) {
      reject("Enter both arm counts, the switching format and where to send the 60-second attempt.");
    }
    const url = videoLink(input.url);
    return snapshot(userStore.updateUser(userId, user => {
      const previous = records(user).find(entry => entry.requestId === id);
      if (previous) {
        if (previous.url !== url || previous.left !== left || previous.right !== right ||
            previous.format !== format || previous.audience !== audience) reject("This attempt ID is already in use.", 409);
        return user;
      }
      if (["pending", "approved"].includes(current(user)?.status)) reject("Your current attempt is already submitted.", 409);
      if (!snapshot(user).baselineReady) reject("Save a Level 1 baseline with at least one controlled rep first.", 409);
      user.pushUpRecordedGraduation = [...records(user), {
        id: randomUUID(), requestId: id, url, left, right, seconds, format, audience, submittedAt: Date.now(),
        protocol: "level-1-one-arm-60-v1", status: "pending", community: []
      }];
      return user;
    }));
  }

  function withdraw(userId, id) {
    return snapshot(userStore.updateUser(userId, user => {
      const entry = current(user);
      if (!validId(id) || entry?.id !== id || !["pending", "withdrawn"].includes(entry.status)) reject("This attempt can no longer be withdrawn.", 409);
      return replace(user, { ...entry, url: null, status: "withdrawn", community: [] });
    }));
  }

  function queue(reviewer, staff = false) {
    return userStore.listUsers()
      .filter(user => user.userId !== reviewer)
      .map(user => ({ participant: user.userId, entry: current(user) }))
      .filter(({ entry }) => entry?.status === "pending" && (staff || entry.audience === "community"))
      .sort((a, b) => a.entry.submittedAt - b.entry.submittedAt)
      .slice(0, 30)
      .map(({ participant, entry }) => ({ ...view(entry), ...(staff ? { participant } : {}),
        alreadyReviewed: entry.community.some(vote => vote.reviewer === reviewer) }));
  }

  function review(reviewer, id, input, staff = false) {
    if (!validId(id)) reject("Unknown attempt.", 404);
    const owner = userStore.listUsers().find(user => current(user)?.id === id && user.userId !== reviewer &&
      (staff || current(user).audience === "community"));
    if (!owner) reject("Unknown attempt.", 404);
    const { verdict, feedback, verified } = input || {};
    const note = typeof feedback === "string" ? feedback.trim() : "";
    if (staff ? !["approved", "revise"].includes(verdict) || note.length < 3 || note.length > 600 ||
        (verdict === "approved" && verified !== true) : !["pass", "concern"].includes(verdict)) {
      reject(staff ? "Confirm the full recording meets the standard and enter feedback." : "Choose a review outcome.");
    }
    let result;
    userStore.updateUser(owner.userId, user => {
      const entry = current(user);
      if (entry?.id !== id || (!staff && entry.audience !== "community")) reject("Unknown attempt.", 404);
      if (entry.status !== "pending") {
        if (staff && entry.status === verdict && entry.reviewer === reviewer && entry.feedback === note) {
          result = view(entry);
          return user;
        }
        reject("This attempt is no longer pending.", 409);
      }
      if (staff && verdict === "approved" && entry.audience === "community" && !entry.community.length) {
        reject("Wait for at least one community review before approving.", 409);
      }
      const next = staff ? { ...entry, status: verdict, feedback: note, reviewer, reviewedAt: Date.now() } :
        entry.community.some(vote => vote.reviewer === reviewer) ? entry :
          { ...entry, community: [...entry.community, { reviewer, verdict, at: Date.now() }] };
      result = view(next);
      return replace(user, next);
    });
    return result;
  }

  return { read: userId => snapshot(userStore.loadUser(userId)), submit, withdraw, queue, review };
}

module.exports = { createPushUpRecordedGraduationService };
