import type { LocalDate, ProgressStateV1, QuizAttempt, Theme } from '../../data/progress/schema';
import type { LessonId } from '../../types';

export type ProgressAction =
  | { type: 'visit'; lessonId: LessonId }
  | { type: 'setCompletion'; lessonId: LessonId; completed: boolean; now: string; today: LocalDate }
  | { type: 'toggleBookmark'; lessonId: LessonId }
  | { type: 'saveNote'; lessonId: LessonId; text: string; now: string }
  | { type: 'submitAttempt'; attempt: QuizAttempt; today: LocalDate }
  | { type: 'setPreferences'; patch: Partial<{ theme: Theme; sidebarCollapsed: boolean }> };

function withActivity(dates: LocalDate[], today: LocalDate): LocalDate[] {
  return dates.includes(today) ? dates : [...dates, today].sort();
}

/** Pure. Returns the same object when a command is a no-op so nothing is persisted. */
export function progressReducer(state: ProgressStateV1, action: ProgressAction): ProgressStateV1 {
  switch (action.type) {
    case 'visit': {
      if (state.lastVisitedLessonId === action.lessonId) return state;
      return { ...state, lastVisitedLessonId: action.lessonId };
    }
    case 'setCompletion': {
      const isDone = action.lessonId in state.completedLessons;
      if (action.completed === isDone) return state;
      if (action.completed) {
        return {
          ...state,
          completedLessons: { ...state.completedLessons, [action.lessonId]: action.now },
          activityDates: withActivity(state.activityDates, action.today),
        };
      }
      // Undo removes the completion but never the historical activity date.
      const { [action.lessonId]: _removed, ...rest } = state.completedLessons;
      void _removed;
      return { ...state, completedLessons: rest };
    }
    case 'toggleBookmark': {
      const has = state.bookmarks.includes(action.lessonId);
      return {
        ...state,
        bookmarks: has
          ? state.bookmarks.filter((id) => id !== action.lessonId)
          : [...state.bookmarks, action.lessonId],
      };
    }
    case 'saveNote': {
      const text = action.text;
      if (!text.trim()) {
        if (!(action.lessonId in state.notes)) return state;
        const { [action.lessonId]: _removed, ...rest } = state.notes;
        void _removed;
        return { ...state, notes: rest };
      }
      if (state.notes[action.lessonId]?.text === text) return state;
      return { ...state, notes: { ...state.notes, [action.lessonId]: { text, updatedAt: action.now } } };
    }
    case 'submitAttempt': {
      const { attempt } = action;
      if (attempt.total <= 0 || attempt.correct < 0 || attempt.correct > attempt.total) return state;
      if (state.quizAttempts.some((a) => a.id === attempt.id)) return state;
      return {
        ...state,
        quizAttempts: [...state.quizAttempts, attempt],
        activityDates: withActivity(state.activityDates, action.today),
      };
    }
    case 'setPreferences': {
      const next = { ...state.preferences, ...action.patch };
      if (
        next.theme === state.preferences.theme &&
        next.sidebarCollapsed === state.preferences.sidebarCollapsed
      ) {
        return state;
      }
      return { ...state, preferences: next };
    }
  }
}
