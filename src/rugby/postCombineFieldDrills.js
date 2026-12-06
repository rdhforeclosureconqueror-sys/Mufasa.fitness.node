'use strict';

const { drills, groups } = require('../../data/rugby/full-xv-assessments/field-drills.v1.json');
const { slug } = require('../exercise-intelligence/exerciseClassification');

const levels = { beginner: 1, intermediate: 2, advanced: 3 };
const tackleStages = Object.freeze({
  tracking: 'Tracking',
  preparation: 'Preparation/foot placement',
  connection_wrap: 'Connection and wrap',
  force_application: 'Controlled force application',
  finish_reload: 'Finish/reload'
});

function drillOptions(groupNames, { level, resources, exclusions }) {
  const ids = new Set(groupNames.flatMap(group => groups[group] || []));
  return [...ids].flatMap(id => {
    const drill = drills[id];
    if (levels[drill.minimumLevel] > levels[level] ||
        drill.requires.some(item => !resources.has(item)) ||
        [id, drill.focus, drill.exerciseId, ...drill.requires].filter(Boolean).some(label => exclusions.has(slug(label)))) {
      return [];
    }
    return [{ id, ...structuredClone(drill) }];
  });
}

function reviewFieldDrills(domain, finding, resources, exclusions) {
  const stages = domain === 'tackle' ? finding.tackleStages || [] : [];
  const options = drillOptions(domain === 'tackle' ? stages : [domain], { level: finding.level, resources, exclusions });
  return {
    ...(stages.length ? { reviewedTackleStages: stages.map(id => ({ id, label: tackleStages[id] })) } : {}),
    ...(options.length ? { drillOptions: options.map(drill => ({
      ...drill, role: drill.focus === 'footwork' || domain === 'tackle' ? 'supporting_drill' : 'development_drill'
    })) } : {})
  };
}

module.exports = { reviewFieldDrills, tackleStages };
