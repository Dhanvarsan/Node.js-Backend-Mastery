import { createContext, useContext } from 'react';
import type { ProgressStateV1, QuizAttempt, Theme } from '../../data/progress/schema';
import type { LessonId } from '../../types';
import type { StorageStatus } from './storage';

export interface ProgressContextValue {
  state: ProgressStateV1;
  storageStatus: StorageStatus;
  /** True when the last write failed or storage is unusable: changes live only in this session. */
  saveFailed: boolean;
  /** Local calendar date at render time; drives streak and weekly activity. */
  today: string;
  visitLesson: (id: LessonId) => void;
  setLessonCompleted: (id: LessonId, completed: boolean) => void;
  toggleBookmark: (id: LessonId) => void;
  saveNote: (id: LessonId, text: string) => void;
  submitQuizAttempt: (attempt: Omit<QuizAttempt, 'submittedAt'>) => void;
  setTheme: (theme: Theme) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
}

export const ProgressContext = createContext<ProgressContextValue | null>(null);

export function useProgress(): ProgressContextValue {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress must be used inside <ProgressProvider>');
  return ctx;
}
