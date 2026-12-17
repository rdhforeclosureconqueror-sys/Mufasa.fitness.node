"use strict";

// Existing destinations retain their current authenticated access policy.
// New access policies must be implemented server-side before registration.
function destination(config) {
  return Object.freeze({
    enabled: true, arrival: "elevator", qualification: null,
    lockedReason: "This room is currently unavailable.", ...config
  });
}

const ROOMS = Object.freeze([
  destination({ id: "lions_den", name: "Lion's Den", category: "competition", access: "authenticated", mode: "", shell: "arena-push-up.html" }),
  destination({ id: "community", name: "Community Lounge", category: "social", access: "authenticated", mode: "community", shell: "arena-community.html" }),
  destination({ id: "rugby_den", name: "Rugby Den", category: "training", access: "authenticated", mode: "rugby_den", shell: "arena-rugby-den.html" })
]);

function getRoom(id) {
  return ROOMS.find(room => room.id === id) || null;
}

function canEnterRoom(room, auth) {
  return Boolean(room && getRoom(room.id) === room && room.enabled === true && room.access === "authenticated" && auth?.userId);
}

function roomForMode(mode) {
  return ROOMS.find(room => room.mode === mode) || getRoom("lions_den");
}

function arenaPath(room, release = false) {
  const query = room.mode ? "?mode=" + encodeURIComponent(room.mode) :
    release && room.id === "lions_den" ? "?entry=release" : "";
  return "/arena/push-up" + query;
}

module.exports = { ROOMS, getRoom, canEnterRoom, roomForMode, arenaPath };
