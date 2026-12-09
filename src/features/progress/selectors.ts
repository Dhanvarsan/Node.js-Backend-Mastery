import type { LocalDate, ProgressStateV1, QuizAttempt } from '../../data/progress/schema';
import type { Lesson, Module, QuizId } from '../../types';
import { addDays, parseLocalDate } from './dates';

/** Pure functions of (catalogue, state, today). */

export const isComplete = (state: ProgressStateV1, lesson: Pick<Lesson, 'id'>): boolean =>
  lesson.id in state.completedLessons;

export interface ProgressSummary {
  completed: number;
  total: number;
  remaining: number;
  percent: number;
}

/** Counts only IDs present in the current catalogue. */
export function summarize(catalogue: readonly Lesson[], state: ProgressStateV1): ProgressSummary {
  const completed = catalogue.filter((l) => isComplete(state, l)).length;
  const total = catalogue.length;
  return {
    completed,
    total,
    remaining: total - completed,
    percent: total === 0 ? 0 : Math.round((100 * completed) / total),
  };
}

export function moduleSummary(
  catalogue: readonly Lesson[],
  state: ProgressStateV1,
  module: Pick<Module, 'id'>,
): ProgressSummary {
  return summarize(
    catalogue.filter((l) => l.moduleId === module.id),
    state,
  );
}

/** Earliest incomplete day, even when learning out of order. Undefined → roadmap complete. */
export function currentLesson(catalogue: readonly Lesson[], state: ProgressStateV1): Lesson | undefined {
  return catalogue.find((l) => !isComplete(state, l));
}

/** Last visited lesson if still incomplete, else earliest incomplete. */
export function continueLesson(catalogue: readonly Lesson[], state: ProgressStateV1): Lesson | undefined {
  const last = catalogue.find((l) => l.id === state.lastVisitedLessonId);
  if (last && !isComplete(state, last)) return last;
  return currentLesson(catalogue, state);
}

/** Next three incomplete lessons in day order, excluding the continue target. */
export function upcomingLessons(catalogue: readonly Lesson[], state: ProgressStateV1, count = 3): Lesson[] {
  const target = continueLesson(catalogue, state);
  return catalogue.filter((l) => !isComplete(state, l) && l.id !== target?.id).slice(0, count);
}

/** Consecutive active calendar days ending today (or yesterday if not yet active today). */
export function streak(state: ProgressStateV1, today: LocalDate): number {
  const active = new Set(state.activityDates);
  let cursor = active.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (active.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export interface DayMarker {
  date: LocalDate;
  label: string;
  active: boolean;
  isToday: boolean;
}

/** Seven markers: six prior local dates then today. Derived only from activityDates. */
export function weeklyActivity(
  state: ProgressStateV1,
  today: LocalDate,
): { days: DayMarker[]; activeCount: number } {
  const active = new Set(state.activityDates);
  const days: DayMarker[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const date = addDays(today, offset);
    days.push({
      date,
      label: parseLocalDate(date).toLocaleDateString(undefined, { weekday: 'short' }),
      active: active.has(date),
      isToday: offset === 0,
    });
  }
  return { days, activeCount: days.filter((d) => d.active).length };
}

const ratio = (a: QuizAttempt) => a.correct / a.total;

export function attemptsForQuiz(state: ProgressStateV1, quizId: QuizId): QuizAttempt[] {
  return state.quizAttempts
    .filter((a) => a.quizId === quizId)
    .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt));
}

/** Latest = newest submitted. Best = highest score, latest wins ties. Same version only. */
export function quizResults(
  state: ProgressStateV1,
  quizId: QuizId,
  version: number,
): { latest?: QuizAttempt; best?: QuizAttempt; history: QuizAttempt[] } {
  const all = attemptsForQuiz(state, quizId); // newest first
  const current = all.filter((a) => a.quizVersion === version);
  let best: QuizAttempt | undefined;
  for (const a of current) {
    if (!best || ratio(a) > ratio(best)) best = a;
  }
  return {
    latest: current[0],
    best,
    history: all.filter((a) => a.quizVersion !== version),
  };
}
