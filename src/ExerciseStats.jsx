import { useMemo } from "react";
import { formatWorkoutAverage, getExerciseWorkoutStats, getWorkoutRecommendation } from "./workoutRecommendation";

function WorkoutSummaryValue({ workout, target = false, stacked = false, compact = false, mutedClass = "" }) {
  const reps = formatWorkoutAverage(target ? workout.reps : workout.average);
  return (
    <span
      className={`flex flex-wrap items-baseline tabular-nums ${compact ? "justify-center gap-x-1" : "gap-x-1.5"}`}
      aria-label={`${workout.weight} kilograms, ${workout.sets} ${workout.sets === 1 ? "set" : "sets"}, ${reps} ${target ? "target" : "average"} reps`}
    >
      <span className={`${stacked ? "basis-full text-[24px]" : compact ? "max-[374px]:basis-full text-[13px]" : "text-[15px]"} whitespace-nowrap font-extrabold tracking-[-0.4px]`}>
        {workout.weight}<span className={`ml-1 font-medium tracking-normal ${compact ? "text-[9px]" : "text-[11px]"}`}>kg</span>
      </span>
      <span className={`inline-flex flex-wrap items-baseline ${compact ? "justify-center gap-x-1" : "gap-x-1.5"}`}>
        <span className={`${compact ? "text-[10px]" : "text-[12px]"} font-medium ${mutedClass}`}>{workout.sets}</span>
        <span className={`${compact ? "text-[10px]" : "text-[12px]"} ${mutedClass}`}>×</span>
        <span className={`${compact ? "text-[13px]" : "text-[15px]"} whitespace-nowrap font-semibold`}>{reps}<span className={`ml-1 font-medium ${compact ? "text-[9px]" : "text-[11px]"}`}>reps</span></span>
      </span>
    </span>
  );
}

const PROGRESS_LABELS = {
  weight: "↑ Higher weight",
  record: "↑ Record when logged",
  matched: "→ Matched best",
  below: "↓ Below best",
};

export default function ExerciseStats({ history, exercise, category, darkMode, color, formatDaysSince }) {
  const { best, recent, recommendation } = useMemo(() => ({
    ...getExerciseWorkoutStats(history, exercise, category),
    recommendation: getWorkoutRecommendation(history, exercise, category),
  }), [history, exercise, category]);
  if (!best) return null;

  const text = darkMode ? "text-[#f0f0f0]" : "text-[#282424]";
  const muted = darkMode ? "text-[#b5a8a8]" : "text-[#786c6c]";
  const label = `min-h-[27px] min-[375px]:min-h-0 text-[9px] min-[375px]:text-[10px] font-extrabold uppercase tracking-[0.6px] ${color.text}`;

  return (
    <div data-name="Previous-Stats-Box" className={`mb-4 ${text}`}>
      <div data-name="Exercise-Targets" className={`grid grid-cols-2 overflow-hidden rounded-xl ${darkMode ? "bg-[#141414]" : "bg-[#faf5f5]"}`}>
        <div data-name="Personal-Best-Badge" className="min-w-0 px-3.5 py-3.5">
          <div className={label}>Best</div>
          <div className="mt-1.5"><WorkoutSummaryValue workout={best} stacked mutedClass={muted} /></div>
        </div>
        <div data-name="Recommended-Set-Badge" className={`min-w-0 border-l px-3.5 py-3.5 ${darkMode ? "border-[#322828] bg-[#281c1c]" : "border-[#eadcdc] bg-[#f5e9e9]"}`}>
          <div className={label}>Recommended set</div>
          <div className="mt-1.5"><WorkoutSummaryValue workout={recommendation} target stacked mutedClass={muted} /></div>
        </div>
      </div>

      <div className="mb-2 mt-2.5 text-center text-[12px] font-bold">
        Last trained
      </div>
      <ol
        data-name="Previous-Workouts"
        aria-label="Recent workouts, newest first"
        className={`grid auto-cols-fr grid-flow-col items-start gap-x-2 border-b pb-2.5 ${darkMode ? "border-[#322828]" : "border-[#eadcdc]"}`}
      >
        {recent.map((workout, index) => (
          <li
            data-name="Previous-Workout"
            data-progress={workout.progress}
            key={`${workout.date}-${index}`}
            className="min-w-0 text-center"
          >
            <span className={`mb-0.5 block text-[10px] ${muted}`}>{formatDaysSince(workout.date)}</span>
            <div className={workout.isRecord ? darkMode ? "text-[#78d99b]" : "text-[#257746]" : darkMode ? "text-[#f29494]" : "text-[#b34545]"}>
              <WorkoutSummaryValue workout={workout} compact />
              <div className="mt-0.5 text-[9px] font-medium leading-tight">{PROGRESS_LABELS[workout.progress]}</div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
