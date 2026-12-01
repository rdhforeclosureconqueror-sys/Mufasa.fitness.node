"use strict";
const { listExercises } = require("../exercise-intelligence/exerciseCatalog");
const { ApiError } = require("../lib/apiResponse");
function validateComponents(row, catalog = listExercises()) {
  if (row.components === undefined || Array.isArray(row.components) && !row.components.length) return undefined;
  const invalid=()=>{throw new ApiError("VALIDATION_ERROR","Choose 1–5 distinct catalog components and confirm the breakdown. Optional repetitions per cycle must be whole numbers from 1 to 20.",400);};
  if(!Array.isArray(row.components)||row.components.length>5||row.confirmComponents!==true)return invalid();
  const seen=new Set();
  return row.components.map(component=>{
    const reference=catalog.find(e=>e.exerciseId===component?.exerciseId), n=component?.repsPerCycle;
    if(!reference||seen.has(reference.exerciseId)||n!==undefined&&n!==null&&(!Number.isInteger(n)||n<1||n>20))return invalid();
    seen.add(reference.exerciseId);
    return {exerciseId:reference.exerciseId,name:reference.displayName,repsPerCycle:n??null};
  });
}
function componentOptions(query) {
  if(typeof query!=="string"||query.trim().length<2||query.length>100)throw new ApiError("VALIDATION_ERROR","Search the catalog using 2–100 characters.",400);
  const q=query.trim().toLowerCase(), matches=listExercises().filter(e=>[e.displayName,e.exerciseId,...e.aliases].some(v=>v.toLowerCase().includes(q)));
  return {items:matches.slice(0,20).map(e=>({exerciseId:e.exerciseId,name:e.displayName})),total:matches.length,limit:20};
}
function componentSuggestions(name) {
  const text=String(name).toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  if(!/\b(with|and|plus|then)\b|\+/.test(String(name).toLowerCase()))return [];
  return listExercises().filter(e=>[e.displayName,...e.aliases].some(v=>{const quote=v.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();return quote.length>=4&&quote!==text&&(` ${text} `).includes(` ${quote} `);})).slice(0,5).map(e=>({exerciseId:e.exerciseId,name:e.displayName}));
}
module.exports={validateComponents,componentOptions,componentSuggestions};
