'use strict';

const { getExercise } = require('../exercise-intelligence/exerciseCatalog');

const order = { preparation: 0, main: 1, support: 2 };
const precedence = { main: 0, preparation: 1, support: 2 };

function assembleSessionDraft(priorities, fieldOrder) {
  const byExercise = new Map();
  const preparations = new Set();
  for (const priority of priorities) {
    for (const block of priority.gym?.blocks || []) {
      const id = block.exercise.exerciseId;
      if (block.purpose === 'preparation') preparations.add(id);
      const prior = byExercise.get(id);
      const assessmentIds = [...new Set([...(prior?.assessmentIds || []), priority.assessmentId])];
      const keepPrior = prior && precedence[prior.purpose] <= precedence[block.purpose];
      byExercise.set(id, {
        ...(keepPrior ? prior : {
          ...block,
          workingSetTarget: block.purpose === 'preparation' ? null : priority.gym.workingSetTarget
        }),
        assessmentIds
      });
    }
  }

  const pattern = exercise => getExercise(exercise.exerciseId)?.classification.movementPattern;
  const loadedMainPatterns = new Set([...byExercise.values()]
    .filter(block => block.purpose === 'main' && block.exercise.equipment !== 'bodyweight')
    .map(block => pattern(block.exercise)));
  const gym = [...byExercise.values()].map(block => {
    if (block.purpose === 'main' && block.exercise.equipment === 'bodyweight' &&
        preparations.has(block.exercise.exerciseId) && loadedMainPatterns.has(pattern(block.exercise))) {
      const { alternatives, ...preparation } = block;
      return { ...preparation, purpose: 'preparation', workingSetTarget: null };
    }
    if (!block.alternatives?.length) return block;
    return { ...block, alternatives: block.alternatives.filter(option => !byExercise.has(option.exerciseId)) };
  }).sort((a, b) => order[a.purpose] - order[b.purpose]);

  const seenDrills = new Map();
  const field = fieldOrder.map(assessmentId => {
    const { field } = priorities.find(priority => priority.assessmentId === assessmentId);
    const { drillOptions = [], ...task } = field;
    const entry = { ...task, assessmentId, drillOptions: [] };
    for (const drill of drillOptions) {
      const prior = seenDrills.get(drill.id);
      if (prior) prior.assessmentIds.push(assessmentId);
      else {
        const option = { ...drill, assessmentIds: [assessmentId] };
        seenDrills.set(drill.id, option);
        entry.drillOptions.push(option);
      }
    }
    return entry;
  });
  return { gym, field };
}

module.exports = { assembleSessionDraft };
