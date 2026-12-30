import test from "node:test";
import assert from "node:assert/strict";
import { getWorkoutRecommendation, getRecommendedRows, getWorkoutAverageRecords, getExerciseWorkoutStats, formatWorkoutAverage } from "./workoutRecommendation.js";

const session = (date, rows, exercise = "Leg Press", category = "Legs") => ({
  date,
  data: { [category]: [{ exercise, rows: rows.map(([weight, reps]) => ({ weight: String(weight), reps: String(reps), complete: true })) }] },
});
const recommend = (history) => getWorkoutRecommendation(history, "Leg Press", "Legs");

test("rounds the average up and prefills every set with that whole number without changing saved history", () => {
  const history = [session("2026-10-01", [[40, 8], [40, 7], [40, 10]])];
  const original = JSON.stringify(history);
  const recommendation = recommend(history);
  assert.equal(recommendation.reps, 9);
  assert.equal(recommendation.sets, 3);
  const rows = getRecommendedRows(recommendation);
  assert.deepEqual(rows, Array.from({ length: 3 }, () => ({ weight: "40", reps: "9", complete: false })));
  rows[0].reps = "99";
  assert.equal(rows[1].reps, "9");
  assert.equal(JSON.stringify(history), original);
});

test("a lower recent average never replaces a historical recommendation", () => {
  const history = [session("2026-10-10", [[40, 8], [40, 9]]), session("2026-10-01", [[40, 10], [40, 11], [40, 12]])];
  assert.deepEqual(getRecommendedRows(recommend(history)), Array.from({ length: 3 }, () => ({ weight: "40", reps: "11", complete: false })));
});

test("heavier weight always wins, even with fewer sets and reps", () => {
  const history = [session("2026-10-10", [[30, 30], [30, 30], [30, 30]]), session("2026-10-01", [[40, 1]])];
  assert.equal(recommend(history).weight, 40);
  assert.equal(recommend(history).reps, 2);
  assert.equal(recommend(history).sets, 1);
});

test("at the same weight, compares full averages even when both round up to the same displayed reps", () => {
  const history = [session("2026-10-10", [[40, 11], [40, 12]]), session("2026-10-01", [[40, 11], [40, 11], [40, 12]])];
  assert.equal(recommend(history).date, "2026-10-10");
  assert.equal(recommend(history).reps, 12);
  assert.equal(recommend(history).sets, 2);
});

test("equal weight and average retain the earlier workout's set count regardless of history order", () => {
  const history = [session("2026-10-10", [[40, 11]]), session("2026-10-01", [[40, 10], [40, 11], [40, 12]])];
  assert.equal(recommend(history).sets, 3);
  assert.deepEqual(recommend(history), recommend([...history].reverse()));
});

test("mixed weights use only the heaviest sets and combine duplicate exercise entries in a workout", () => {
  const workout = session("2026-10-01", [[20, 20], [40, 10]]);
  workout.data.Legs.push({ exercise: "Leg Press", rows: [{ weight: "40", reps: "12" }] });
  const recommendation = recommend([workout]);
  assert.equal(recommendation.weight, 40);
  assert.equal(recommendation.reps, 11);
  assert.equal(recommendation.sets, 2);
});

test("missing reps and invalid sets are excluded; no history and cardio have no strength recommendation", () => {
  assert.equal(recommend([]), null);
  assert.equal(recommend([session("2026-10-01", [[40, ""], [40, 0], [40, "bad"], [-1, 10]])]), null);
  assert.equal(getWorkoutRecommendation([session("2026-10-01", [[5, 20]], "Running", "Cardio")], "Running", "Cardio"), null);
  assert.equal(recommend([session("2026-10-01", [[40, 10]], "Back Squats")]), null);
  assert.deepEqual(getRecommendedRows(null), []);
});

test("bodyweight sets can be recommended at zero kg", () => {
  assert.equal(recommend([session("2026-10-01", [["", 8], [0, 10]])]).reps, 9);
});

test("one extra rep in a non-best set wins and raises the next target even when the best single set stays unchanged", () => {
  const history = [session("2026-10-01", [[40, 10], [40, 11], [40, 12]])];
  const next = session("2026-10-10", [[40, 11], [40, 11], [40, 12]]);
  const records = getWorkoutAverageRecords(next.data, history);
  assert.equal(records.length, 1);
  assert.equal(records[0].previousRecommendation.average, 11);
  assert.equal(records[0].recommendation.average, 34 / 3);
  assert.equal(records[0].recommendation.reps, 12);
  assert.deepEqual(getRecommendedRows(recommend([next, ...history])).map((row) => row.reps), ["12", "12", "12"]);
});

test("a one-rep progression from 10, 10, 10 to 10, 10, 11 recommends and fills three sets of 11", () => {
  const previous = session("2026-10-01", [[40, 10], [40, 10], [40, 10]]);
  const next = session("2026-10-12", [[40, 10], [40, 10], [40, 11]]);
  assert.equal(recommend([previous]).reps, 11);
  const recommendation = recommend([next, previous]);
  assert.equal(recommendation.average, 31 / 3);
  assert.equal(recommendation.reps, 11);
  assert.deepEqual(getRecommendedRows(recommendation), Array.from({ length: 3 }, () => ({ weight: "40", reps: "11", complete: false })));
  assert.equal(getWorkoutAverageRecords(next.data, [previous]).length, 1);
});

test("Leg Press sets of 17, 20, 17 reps prefill as three sets of 40kg and 18 reps", () => {
  const history = [session("2026-10-12", [[40, 17], [40, 20], [40, 17]])];
  const recommendation = recommend(history);
  assert.equal(recommendation.reps, 18);
  assert.deepEqual(getRecommendedRows(recommendation), Array.from({ length: 3 }, () => ({ weight: "40", reps: "18", complete: false })));
  assert.equal(getWorkoutAverageRecords(session("2026-10-12", [[40, 19], [40, 18], [40, 18]]).data, history).length, 1);
});

test("equal and lower averages do not count as average records", () => {
  const history = [session("2026-10-01", [[40, 10], [40, 11], [40, 12]])];
  assert.deepEqual(getWorkoutAverageRecords(session("2026-10-10", [[40, 11], [40, 11], [40, 11]]).data, history), []);
  assert.deepEqual(getWorkoutAverageRecords(session("2026-10-10", [[40, 10], [40, 10], [40, 12]]).data, history), []);
});

test("average records always prioritise weight, including the first recorded workout", () => {
  const history = [session("2026-10-01", [[40, 10], [40, 11], [40, 12]])];
  assert.deepEqual(getWorkoutAverageRecords(session("2026-10-10", [[30, 20]]).data, history), []);
  assert.equal(getWorkoutAverageRecords(session("2026-10-10", [[41, 1]]).data, history).length, 1);
  assert.equal(getWorkoutAverageRecords(history[0].data, []).length, 1);
  assert.deepEqual(getWorkoutAverageRecords(session("2026-10-10", [[5, 20]], "Running", "Cardio").data, []), []);
});

test("saving all recommended sets advances the displayed recommendation and autofill by one rep", () => {
  const previous = session("2026-10-01", [[40, 10], [40, 10], [40, 11]]);
  const completed = session("2026-10-02", [[40, 11], [40, 11], [40, 11]]);
  const history = [completed, previous];
  const original = JSON.stringify(history);
  assert.equal(recommend([previous]).reps, 11);
  assert.equal(recommend(history).average, 11);
  assert.equal(recommend(history).reps, 12);
  assert.deepEqual(getRecommendedRows(recommend(history)), Array.from({ length: 3 }, () => ({ weight: "40", reps: "12", complete: false })));
  assert.deepEqual(recommend(history), recommend(history));
  assert.equal(JSON.stringify(history), original);
});

test("saving the same older target again does not advance a target that is already higher", () => {
  const previous = session("2026-10-01", [[40, 10], [40, 10], [40, 11]]);
  const completed = session("2026-10-02", [[40, 11], [40, 11], [40, 11]]);
  const repeated = session("2026-10-03", [[40, 11], [40, 11], [40, 11]]);
  assert.equal(recommend([repeated, completed, previous]).reps, 12);
  const nextCompletion = session("2026-10-04", [[40, 12], [40, 12], [40, 12]]);
  assert.equal(recommend([nextCompletion, repeated, completed, previous]).reps, 13);
});

test("completion requires matching weight, set count and reps in every set", () => {
  const previous = session("2026-10-01", [[40, 10], [40, 10], [40, 11]]);
  for (const rows of [
    [[40, 11], [40, 11], [40, 10]],
    [[40, 11], [40, 11]],
    [[30, 11], [30, 11], [30, 11]],
    [[40, 12], [40, 11], [40, 10]],
  ]) {
    assert.equal(recommend([session("2026-10-02", rows), previous]).reps, 11);
  }
});

test("partial progression rounds up without receiving an additional completion increment", () => {
  const previous = session("2026-10-01", [[40, 10], [40, 10], [40, 10]]);
  const progressed = session("2026-10-02", [[40, 10], [40, 10], [40, 11]]);
  assert.equal(recommend([progressed, previous]).reps, 11);
});

test("target completion works after importing history, with same-time saves and above twenty reps", () => {
  const previous = session("2026-10-01", [[40, 20], [40, 20], [40, 20]]);
  const completed = session("2026-10-01", [[40, 20], [40, 20], [40, 20]]);
  const restored = JSON.parse(JSON.stringify([completed, previous]));
  assert.equal(recommend(restored).reps, 21);
  assert.equal(recommend(restored).average, 20);
  assert.equal(getRecommendedRows(recommend(restored))[0].reps, "21");
  assert.deepEqual(getWorkoutAverageRecords(completed.data, [previous]), []);
});

test("a new heavier weight keeps priority over an advanced target at a lighter weight", () => {
  const previous = session("2026-10-01", [[40, 10], [40, 10], [40, 11]]);
  const completed = session("2026-10-02", [[40, 11], [40, 11], [40, 11]]);
  const heavier = session("2026-10-03", [[41, 1]]);
  const recommendation = recommend([heavier, completed, previous]);
  assert.equal(recommendation.weight, 41);
  assert.equal(recommendation.reps, 2);
  assert.equal(recommendation.sets, 1);
});

test("the first equal-rep workout at each weight advances immediately, including after a weight increase", () => {
  const previous = session("2026-10-01", [[40, 10], [40, 10], [40, 10]]);
  const heavier = session("2026-10-02", [[45, 8], [45, 8], [45, 8]]);
  const history = [heavier, previous];
  const original = JSON.stringify(history);
  assert.equal(recommend([previous]).reps, 11);
  const recommendation = recommend(history);
  assert.equal(recommendation.average, 8);
  assert.deepEqual(getRecommendedRows(recommendation), Array.from({ length: 3 }, () => ({ weight: "45", reps: "9", complete: false })));
  assert.deepEqual(recommend(history), recommend([...history].reverse()));
  assert.equal(JSON.stringify(history), original);

  const repeated = session("2026-10-03", [[45, 8], [45, 8], [45, 8]]);
  assert.equal(recommend([repeated, ...history]).reps, 9);
  const completed = session("2026-10-04", [[45, 9], [45, 9], [45, 9]]);
  assert.equal(recommend([completed, repeated, ...history]).reps, 10);
  assert.deepEqual(getWorkoutAverageRecords(repeated.data, history), []);
});

test("uneven sets at a new heavier weight use the rounded average without an extra rep", () => {
  const previous = session("2026-10-01", [[40, 10], [40, 10], [40, 10]]);
  const heavier = session("2026-10-02", [[45, 7], [45, 8], [45, 9]]);
  assert.equal(recommend([heavier, previous]).reps, 8);
});

test("card summaries show the workout average to one decimal while recommendations keep whole-rep targets", () => {
  const history = [session("2026-10-01", [[40, 8], [40, 8], [40, 9]])];
  const { best, recent } = getExerciseWorkoutStats(history, "Leg Press", "Legs");
  assert.equal(best.average, 25 / 3);
  assert.equal(best.sets, 3);
  assert.equal(formatWorkoutAverage(best.average), "8.3");
  assert.equal(formatWorkoutAverage(9), "9");
  assert.equal(formatWorkoutAverage(29 / 3), "9.7");
  assert.equal(recommend(history).reps, 9);
  assert.equal(recent[0].isRecord, true);
});

test("the last three workouts retain records earned before a newer heavier record", () => {
  const history = [
    session("2026-10-14", [[42.5, 8], [42.5, 8], [42.5, 9]]),
    session("2026-10-10", [[40, 9], [40, 9], [40, 9]]),
    session("2026-10-06", [[40, 9], [40, 9], [40, 10]]),
    session("2026-10-02", [[40, 8], [40, 8], [40, 9]]),
  ];
  const original = JSON.stringify(history);
  const stats = getExerciseWorkoutStats(history, "Leg Press", "Legs");
  assert.equal(stats.best.weight, 42.5);
  assert.deepEqual(stats.recent.map(({ date, isRecord, progress }) => ({ date, isRecord, progress })), [
    { date: "2026-10-14", isRecord: true, progress: "weight" },
    { date: "2026-10-10", isRecord: false, progress: "below" },
    { date: "2026-10-06", isRecord: true, progress: "record" },
  ]);
  assert.deepEqual(getExerciseWorkoutStats([...history].reverse(), "Leg Press", "Legs"), stats);
  assert.equal(JSON.stringify(history), original);
});

test("the historical best outside the last three workouts still determines progress colors", () => {
  const history = [
    session("2026-10-14", [[35, 20]]),
    session("2026-10-10", [[40, 8]]),
    session("2026-10-06", [[40, 9]]),
    session("2026-10-02", [[40, 10]]),
  ];
  const { best, recent } = getExerciseWorkoutStats(history, "Leg Press", "Legs");
  assert.equal(best.date, "2026-10-02");
  assert.equal(recent.length, 3);
  assert.ok(recent.every((workout) => !workout.isRecord));
});

test("matching the best or adding sets without more weight or average reps does not earn green", () => {
  const history = [
    session("2026-10-10", [[40, 9], [40, 9], [40, 9]]),
    session("2026-10-01", [[40, 8], [40, 10]]),
  ];
  const { best, recent } = getExerciseWorkoutStats(history, "Leg Press", "Legs");
  assert.equal(best.sets, 2);
  assert.equal(recent[0].sets, 3);
  assert.equal(recent[0].progress, "matched");
  assert.equal(recent[0].isRecord, false);
});

test("card records compare precise averages rather than rounded display values", () => {
  const history = [
    session("2026-10-10", [[40, 8], [40, 8], [40, 9]]),
    session("2026-10-01", [[40, 8], [40, 8], [40, 8], [40, 9]]),
  ];
  const { best, recent } = getExerciseWorkoutStats(history, "Leg Press", "Legs");
  assert.equal(formatWorkoutAverage(recent[0].average), formatWorkoutAverage(recent[1].average));
  assert.equal(recent[0].isRecord, true);
  assert.equal(best.sets, 3);
});

test("card summaries combine the heaviest sets, ignore invalid rows and stay within the active category", () => {
  const workout = session("2026-10-01", [[20, 20], [40, 8], [40, ""], [-1, 20]]);
  workout.data.Legs.push({ exercise: "Leg Press", rows: [{ weight: "40", reps: "9" }] });
  workout.data.Push = [{ exercise: "Leg Press", rows: [{ weight: "100", reps: "20" }] }];
  const { best } = getExerciseWorkoutStats([workout], "Leg Press", "Legs");
  assert.equal(best.weight, 40);
  assert.equal(best.sets, 2);
  assert.equal(best.average, 8.5);
  assert.equal(getExerciseWorkoutStats([session("2026-10-01", [[0, 8]])], "Leg Press", "Legs").best.weight, 0);
});

test("empty, invalid and cardio history do not create strength summary panels", () => {
  const empty = { best: null, recent: [] };
  assert.deepEqual(getExerciseWorkoutStats([], "Leg Press", "Legs"), empty);
  assert.deepEqual(getExerciseWorkoutStats([session("2026-10-01", [[40, "bad"]])], "Leg Press", "Legs"), empty);
  assert.deepEqual(getExerciseWorkoutStats([session("2026-10-01", [[40, 8]])], "", "Legs"), empty);
  assert.deepEqual(getExerciseWorkoutStats([session("2026-10-01", [[5, 20]], "Running", "Cardio")], "Running", "Cardio"), empty);
});

const medianResetHistory = () => [
  session("2026-10-04", [[40, 4], [40, 4], [40, 4]]),
  session("2026-10-03", [[40, 8], [40, 9], [40, 9]]),
  session("2026-10-02", [[40, 8], [40, 8], [40, 9]]),
  session("2026-10-01", [[40, 10], [40, 10], [40, 10]]),
];

test("three comparable below-best workouts reset the target to their median average and preserve Best", () => {
  const history = medianResetHistory();
  const original = JSON.stringify(history);
  const recommendation = recommend(history);
  assert.equal(recommendation.weight, 40);
  assert.equal(recommendation.sets, 3);
  assert.equal(recommendation.reps, 25 / 3);
  assert.equal(recommendation.average, 25 / 3);
  assert.equal(formatWorkoutAverage(recommendation.reps), "8.3");
  assert.deepEqual(getExerciseWorkoutStats(history, "Leg Press", "Legs").best,
    getExerciseWorkoutStats([history[3]], "Leg Press", "Legs").best);
  assert.deepEqual(recommend([...history].reverse()), recommendation);
  assert.equal(JSON.stringify(history), original);
});

test("a fractional median prefills balanced whole reps that match the displayed baseline", () => {
  const recommendation = recommend(medianResetHistory());
  const rows = getRecommendedRows(recommendation);
  assert.deepEqual(rows, [
    { weight: "40", reps: "8", complete: false },
    { weight: "40", reps: "8", complete: false },
    { weight: "40", reps: "9", complete: false },
  ]);
  assert.equal(rows.reduce((total, row) => total + Number(row.reps), 0) / rows.length, recommendation.reps);
});

test("one or two misses do not lower the recommendation", () => {
  const history = medianResetHistory();
  assert.equal(recommend(history.slice(1)).reps, 11);
  assert.equal(recommend(history.slice(2)).reps, 11);
});

test("different weights, different set counts and matching Best break the reset streak", () => {
  for (const interruptedRows of [
    [[35, 8], [35, 8], [35, 8]],
    [[40, 8], [40, 8]],
    [[40, 10], [40, 10], [40, 10]],
  ]) {
    const history = [
      session("2026-10-04", [[40, 8], [40, 8], [40, 9]]),
      session("2026-10-03", interruptedRows),
      session("2026-10-02", [[40, 8], [40, 8], [40, 9]]),
      session("2026-10-01", [[40, 10], [40, 10], [40, 10]]),
    ];
    assert.equal(recommend(history).reps, 11);
  }
});

test("unrelated workouts do not interrupt three logged misses for the selected exercise", () => {
  const history = medianResetHistory();
  history.splice(1, 0, session("2026-10-03T12:00:00Z", [[100, 20]], "Back Squats"));
  assert.equal(recommend(history).reps, 25 / 3);
  assert.equal(getWorkoutRecommendation(history, "Back Squats", "Legs").weight, 100);
});

test("completing the median baseline advances the target without replaying the previous reset", () => {
  const history = medianResetHistory();
  const completed = session("2026-10-05", [[40, 9], [40, 8], [40, 8]]);
  const rebuilt = [completed, ...history];
  assert.equal(recommend(rebuilt).reps, 9);
  assert.equal(recommend(rebuilt).average, 25 / 3);
  assert.deepEqual(getRecommendedRows(recommend(rebuilt)).map((row) => row.reps), ["9", "9", "9"]);
  assert.deepEqual(recommend(rebuilt), recommend(rebuilt));

  const nextCompletion = session("2026-10-06", [[40, 9], [40, 9], [40, 9]]);
  assert.equal(recommend([nextCompletion, ...rebuilt]).reps, 10);
  assert.equal(getExerciseWorkoutStats([nextCompletion, ...rebuilt], "Leg Press", "Legs").best.average, 10);
});

test("improvement against an adjusted recommendation never creates a false personal best", () => {
  const history = medianResetHistory();
  const improved = session("2026-10-05", [[40, 9], [40, 9], [40, 9]]);
  assert.deepEqual(getWorkoutAverageRecords(improved.data, history), []);
  assert.equal(getExerciseWorkoutStats([improved, ...history], "Leg Press", "Legs").recent[0].isRecord, false);

  const newBest = session("2026-10-06", [[40, 11], [40, 11], [40, 11]]);
  const records = getWorkoutAverageRecords(newBest.data, [improved, ...history]);
  assert.equal(records.length, 1);
  assert.equal(records[0].previousRecommendation.average, 10);
  assert.equal(records[0].recommendation.average, 11);
});

test("a new weight record clears misses and restores normal heavier-weight progression", () => {
  const history = medianResetHistory();
  const heavier = session("2026-10-05", [[45, 6], [45, 6], [45, 6]]);
  const recommendation = recommend([heavier, ...history]);
  assert.equal(recommendation.weight, 45);
  assert.equal(recommendation.sets, 3);
  assert.equal(recommendation.reps, 7);
  assert.equal(getWorkoutAverageRecords(heavier.data, history).length, 1);
});

test("a later reset requires another three misses below the adjusted target", () => {
  const history = medianResetHistory();
  const first = session("2026-10-05", [[40, 7], [40, 7], [40, 7]]);
  const second = session("2026-10-06", [[40, 6], [40, 6], [40, 6]]);
  const third = session("2026-10-07", [[40, 8], [40, 8], [40, 8]]);
  assert.equal(recommend([second, first, ...history]).reps, 25 / 3);
  assert.equal(recommend([third, second, first, ...history]).reps, 7);
});
