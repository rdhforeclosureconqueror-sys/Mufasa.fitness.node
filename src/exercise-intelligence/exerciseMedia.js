"use strict";
const index=require("../../public/exercise-db/index.json");
const {slug}=require("./exerciseClassification");
const rows=Array.isArray(index)?index:(index.exercises||[]);
const byId=new Map(rows.map(row=>[slug(row.id||row.slug||row.name),row]));
// These legacy pairs contain byte-identical photos. Keep one position reference.
const singlePoseReferences=new Set(["brachialis_smr","one_arm_against_wall","reverse_grip_bent_over_rows","seated_floor_hamstring_stretch","standing_hamstring_and_calf_stretch","the_straddle"]);
function resolveMedia(exerciseId){const id=slug(exerciseId),row=byId.get(id);const images=(row?.images||[]).filter(x=>typeof x==="string"&&!x.includes("..")&&!x.startsWith("/")).map(x=>`/exercise-db/${x}`).slice(0,singlePoseReferences.has(id)?1:undefined);return Object.freeze({thumbnail:images[0]||null,illustrations:Object.freeze(images),primaryVideo:null,alternateVideo:null,descriptiveText:row?`${row.name||exerciseId} demonstration images`:null,status:images.length?"available":"unavailable"});}
module.exports={resolveMedia};
