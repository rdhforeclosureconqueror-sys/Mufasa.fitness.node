"use strict";

// Existing destinations retain their current authenticated access policy.
// New access policies must be implemented server-side before registration.
const ROOMS = Object.freeze([
  Object.freeze({ id: "lions_den", name: "Lion's Den", category: "competition", access: "authenticated", mode: "", shell: "arena-push-up.html" }),
  Object.freeze({ id: "community", name: "Community Lounge", category: "social", access: "authenticated", mode: "community", shell: "arena-community.html" }),
  Object.freeze({ id: "rugby_den", name: "Rugby Den", category: "training", access: "authenticated", mode: "rugby_den", shell: "arena-rugby-den.html" })
]);

function getRoom(id) {
  return ROOMS.find(room => room.id === id) || null;
}

function canEnterRoom(room, auth) {
  return Boolean(room && room.access === "authenticated" && auth?.userId);
}

module.exports = { ROOMS, getRoom, canEnterRoom };
