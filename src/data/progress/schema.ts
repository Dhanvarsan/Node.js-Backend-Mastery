import type { LessonId, QuizId } from '../../types';

/**
 * One JSON document, replaced in a single setItem call. Keep the key stable
 * across migrations; schemaVersion identifies the payload. No browser I/O here.
 */
export const STORAGE_KEY = 'node-backend-mastery:learner';
export const SCHEMA_VERSION = 1 as const;
export type Theme = 'dark' | 'light';
export type LocalDate = string; // YYYY-MM-DD in the learner's timezone at event time
export type Instant = string; // UTC ISO-8601 timestamp, e.g. new Date().toISOString()

export interface QuizAttempt {
  id: string; // stable per submission; use to deduplicate retries
  quizId: QuizId;
  quizVersion: number;
  submittedAt: Instant;
  correct: number;
  total: number; // positive; preserve the denominator if a quiz changes later
}

export interface ProgressStateV1 {
  schemaVersion: typeof SCHEMA_VERSION;
  completedLessons: Partial<Record<LessonId, Instant>>;
  bookmarks: LessonId[]; // unique
  notes: Partial<Record<LessonId, { text: string; updatedAt: Instant }>>;
  activityDates: LocalDate[]; // sorted, unique; source for streak and weekly activity
  quizAttempts: QuizAttempt[];
  lastVisitedLessonId: LessonId | null;
  preferences: { theme: Theme; sidebarCollapsed: boolean };
}

/** Call for a new profile; never share mutable default collections. */
export function createDefaultState(): ProgressStateV1 {
  return {
    schemaVersion: SCHEMA_VERSION,
    completedLessons: {},
    bookmarks: [],
    notes: {},
    activityDates: [],
    quizAttempts: [],
    lastVisitedLessonId: null,
    preferences: { theme: 'dark', sidebarCollapsed: false },
  };
}
