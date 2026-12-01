(function (root) {
  "use strict";
  function parse(text) {
    if (typeof text !== "string" || text.length > 50000) throw new Error("Use a text workout of up to 50,000 characters.");
    const lines = text.split(/\r?\n/).map((line, index) => ({ line: line.trim(), number: index + 1 })).filter(x => x.line);
    if (!lines.length || lines.length > 100) throw new Error("Enter 1–100 exercises, one per line.");
    return lines.map(({ line, number }) => {
      // Accept only explicit doses. Unrecognized lines stop the entire import.
      const match = line.match(/^(.+?)\s*(?:\||:)\s*(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(reps?|s|sec|m)?\s*(?:(?:\||@)\s*(\d+(?:\.\d+)?)\s*(kg|lb|lbs))?\s*$/i);
      if (!match) throw new Error(`Line ${number}: use Exercise | sets x reps, optionally | load kg or lb. For time/distance use s or m after the dose.`);
      const [, name, countText, doseText, unitText, loadText, loadUnit] = match;
      const count = Number(countText), dose = Number(doseText), unit = (unitText || "reps").toLowerCase();
      if (!name.trim() || name.trim().length > 160 || count < 1 || count > 100 || !(dose > 0)) throw new Error(`Line ${number}: check the exercise, sets and dose.`);
      const key = unit === "s" || unit === "sec" ? "durationSeconds" : unit === "m" ? "distanceMeters" : "reps";
      if ((key === "reps" && (!Number.isInteger(dose) || dose > 2000)) || (key === "durationSeconds" && dose > 36000) || (key === "distanceMeters" && dose > 1000000)) throw new Error(`Line ${number}: dose is outside the supported range.`);
      const set = { [key]: dose };
      if (loadText !== undefined) {
        const load = Number(loadText) * (/^lb/i.test(loadUnit) ? 0.45359237 : 1);
        if (load > 2000) throw new Error(`Line ${number}: load must not exceed 2,000 kg.`);
        set.loadKg = Math.round(load * 1000000) / 1000000;
      }
      return { name: name.trim(), sets: Array.from({ length: count }, () => ({ ...set })) };
    });
  }
  const api = Object.freeze({ parse });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.IndependentWorkoutParser = api;
})(typeof window !== "undefined" ? window : globalThis);
