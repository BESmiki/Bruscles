export function compareWorkoutRecommendations(next, previous) {
  if (!next) return 0;
  if (!previous) return 1;
  return next.weight - previous.weight || next.average - previous.average;
}

function getWorkoutPerformance(session, exercise, category) {
  const rows = (session.data?.[category] || [])
    .filter((entry) => entry.exercise === exercise)
    .flatMap((entry) => entry.rows || [])
    .map((row) => ({
      weight: row.weight === "" || row.weight == null ? 0 : Number(row.weight),
      reps: Number(row.reps),
    }))
    .filter((row) => Number.isFinite(row.weight) && row.weight >= 0 && Number.isFinite(row.reps) && row.reps >= 1);
  if (!rows.length) return null;

  const weight = Math.max(...rows.map((row) => row.weight));
  const heaviestRows = rows.filter((row) => row.weight === weight);
  const average = heaviestRows.reduce((total, row) => total + row.reps, 0) / heaviestRows.length;
  return { weight, sets: heaviestRows.length, reps: Math.ceil(average), average, rows: heaviestRows, date: session.date };
}

export function formatWorkoutAverage(average) {
  return String(Number(average.toFixed(1)));
}

export function getExerciseWorkoutStats(history, exercise, category) {
  let best = null;
  const workouts = [];
  if (category === "Cardio" || !exercise) return { best, recent: workouts };

  const sessions = [...history].reverse().sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  for (const session of sessions) {
    const performance = getWorkoutPerformance(session, exercise, category);
    if (!performance) continue;

    const comparison = compareWorkoutRecommendations(performance, best);
    const isRecord = comparison > 0;
    const progress = best && performance.weight > best.weight ? "weight" :
      isRecord ? "record" : comparison === 0 ? "matched" : "below";
    workouts.push({ ...performance, isRecord, progress });
    if (isRecord) best = performance;
  }

  return { best, recent: workouts.slice(-3).reverse() };
}

export function getWorkoutRecommendation(history, exercise, category) {
  if (category === "Cardio" || !exercise) return null;

  let recommendation = null;
  let historicalBest = null;
  let missedWorkouts = [];
  // Replay saves in order so a completed target advances once, rather than on every render.
  const sessions = [...history].reverse().sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  for (const session of sessions) {
    const candidate = getWorkoutPerformance(session, exercise, category);
    if (!candidate) continue;
    const { weight, rows: heaviestRows } = candidate;
    const comparableMiss = recommendation &&
      weight === recommendation.weight &&
      candidate.sets === recommendation.sets &&
      candidate.average < recommendation.reps &&
      compareWorkoutRecommendations(candidate, historicalBest) < 0;
    missedWorkouts = comparableMiss ? [...missedWorkouts, candidate] : [];
    if (compareWorkoutRecommendations(candidate, historicalBest) > 0) {
      historicalBest = candidate;
    }

    // Equal-rep sets establish a completed baseline at a new weight immediately.
    const completedNewWeight = (!recommendation || weight > recommendation.weight) &&
      heaviestRows.every((row) => row.reps === candidate.reps);
    const targetReps = getRecommendedRows(recommendation)
      .map((row) => Number(row.reps))
      .sort((a, b) => a - b);
    const completedTarget = recommendation &&
      weight === recommendation.weight &&
      heaviestRows.length === recommendation.sets &&
      heaviestRows.map((row) => row.reps).sort((a, b) => a - b)
        .every((reps, index) => reps === targetReps[index]);
    const nextTargetReps = completedNewWeight ? candidate.reps + 1 :
      completedTarget ? Math.floor(recommendation.reps) + 1 : null;

    if (
      compareWorkoutRecommendations(candidate, recommendation) > 0 ||
      (recommendation && compareWorkoutRecommendations(candidate, recommendation) === 0 && new Date(session.date) < new Date(recommendation.date))
    ) {
      recommendation = candidate;
    }
    if (nextTargetReps !== null) {
      recommendation = { ...recommendation, reps: Math.max(recommendation.reps, nextTargetReps) };
    }

    // Reset only after three consecutive comparable misses, then rebuild from this baseline.
    if (missedWorkouts.length === 3) {
      const median = [...missedWorkouts].sort((a, b) => a.average - b.average)[1];
      recommendation = { ...median, reps: median.average };
      missedWorkouts = [];
    }
  }

  return recommendation;
}

export function getRecommendedRows(recommendation) {
  if (!recommendation) return [];
  const totalReps = Math.round(recommendation.reps * recommendation.sets);
  const repsPerSet = Math.floor(totalReps / recommendation.sets);
  const extraReps = totalReps - repsPerSet * recommendation.sets;
  return Array.from({ length: recommendation.sets }, (_, index) => ({
    weight: String(recommendation.weight),
    reps: String(repsPerSet + (index >= recommendation.sets - extraReps ? 1 : 0)),
    complete: false,
  }));
}

export function getWorkoutAverageRecords(sessionData, previousHistory) {
  const records = [];
  for (const [category, entries] of Object.entries(sessionData)) {
    if (category === "Cardio") continue;
    for (const exercise of new Set(entries.map((entry) => entry.exercise).filter(Boolean))) {
      const recommendation = getExerciseWorkoutStats([{ data: sessionData }], exercise, category).best;
      const previousRecommendation = getExerciseWorkoutStats(previousHistory, exercise, category).best;
      if (compareWorkoutRecommendations(recommendation, previousRecommendation) > 0) {
        records.push({ exercise, category, recommendation, previousRecommendation });
      }
    }
  }
  return records;
}
