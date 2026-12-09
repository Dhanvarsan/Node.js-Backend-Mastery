import {
  SCHEMA_VERSION,
  STORAGE_KEY,
  createDefaultState,
  type ProgressStateV1,
  type QuizAttempt,
  type Theme,
} from '../../data/progress/schema';
import type { LessonId, QuizId } from '../../types';
import { isLocalDate } from './dates';

/** The only module that serializes, decodes or touches browser storage. */

export type StorageStatus =
  | 'ok' // loaded an existing valid document
  | 'fresh' // nothing stored yet
  | 'corrupt' // stored value unreadable; left untouched until the first successful write
  | 'newer-version' // written by a newer app; run in memory, never overwrite
  | 'unavailable'; // storage blocked or throwing

export interface LoadResult {
  state: ProgressStateV1;
  status: StorageStatus;
  /** Raw corrupt payload, kept so it can be backed up before the first overwrite. */
  corruptRaw?: string;
}

const LESSON_ID = /^day-\d{2}$/;
const QUIZ_ID = /^quiz-[a-z0-9-]+$/;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isInstant = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const isLessonId = (v: unknown): v is LessonId => typeof v === 'string' && LESSON_ID.test(v);
const isQuizId = (v: unknown): v is QuizId => typeof v === 'string' && QUIZ_ID.test(v);

function decodeAttempt(v: unknown): QuizAttempt | null {
  if (!isObject(v)) return null;
  const { id, quizId, quizVersion, submittedAt, correct, total } = v;
  if (typeof id !== 'string' || !id) return null;
  if (!isQuizId(quizId)) return null;
  if (typeof quizVersion !== 'number' || !Number.isInteger(quizVersion) || quizVersion < 1) return null;
  if (!isInstant(submittedAt)) return null;
  if (typeof correct !== 'number' || typeof total !== 'number') return null;
  if (!Number.isInteger(correct) || !Number.isInteger(total) || total <= 0) return null;
  if (correct < 0 || correct > total) return null;
  return { id, quizId, quizVersion, submittedAt, correct, total };
}

/** Validates a parsed value. Missing fields in a known version get defaults; bad entries are dropped. */
export function decodeState(value: unknown): { state: ProgressStateV1 } | { newer: true } | null {
  if (!isObject(value)) return null;
  const version = value.schemaVersion;
  if (typeof version !== 'number') return null;
  if (version > SCHEMA_VERSION) return { newer: true };
  if (version !== SCHEMA_VERSION) return null; // no older shapes exist yet; add migrations here

  const state = createDefaultState();

  if (isObject(value.completedLessons)) {
    for (const [id, at] of Object.entries(value.completedLessons)) {
      if (isLessonId(id) && isInstant(at)) state.completedLessons[id] = at;
    }
  }
  if (Array.isArray(value.bookmarks)) {
    state.bookmarks = [...new Set(value.bookmarks.filter(isLessonId))];
  }
  if (isObject(value.notes)) {
    for (const [id, note] of Object.entries(value.notes)) {
      if (!isLessonId(id) || !isObject(note)) continue;
      if (typeof note.text === 'string' && note.text.trim() && isInstant(note.updatedAt)) {
        state.notes[id] = { text: note.text, updatedAt: note.updatedAt };
      }
    }
  }
  if (Array.isArray(value.activityDates)) {
    state.activityDates = [...new Set(value.activityDates.filter(isLocalDate))].sort();
  }
  if (Array.isArray(value.quizAttempts)) {
    const seen = new Set<string>();
    for (const raw of value.quizAttempts) {
      const attempt = decodeAttempt(raw);
      if (attempt && !seen.has(attempt.id)) {
        seen.add(attempt.id);
        state.quizAttempts.push(attempt);
      }
    }
  }
  state.lastVisitedLessonId = isLessonId(value.lastVisitedLessonId) ? value.lastVisitedLessonId : null;
  if (isObject(value.preferences)) {
    const { theme, sidebarCollapsed } = value.preferences;
    if (theme === 'dark' || theme === 'light') state.preferences.theme = theme;
    if (typeof sidebarCollapsed === 'boolean') state.preferences.sidebarCollapsed = sidebarCollapsed;
  }
  return { state };
}

function getStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function decodeRaw(raw: string): LoadResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { state: createDefaultState(), status: 'corrupt', corruptRaw: raw };
  }
  const decoded = decodeState(parsed);
  if (!decoded) return { state: createDefaultState(), status: 'corrupt', corruptRaw: raw };
  if ('newer' in decoded) return { state: createDefaultState(), status: 'newer-version' };
  return { state: decoded.state, status: 'ok' };
}

/** Read-only. Never writes, even when the stored value is unusable. */
export function loadState(): LoadResult {
  const storage = getStorage();
  if (!storage) return { state: createDefaultState(), status: 'unavailable' };
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null) return { state: createDefaultState(), status: 'fresh' };
    return decodeRaw(raw);
  } catch {
    return { state: createDefaultState(), status: 'unavailable' };
  }
}

/** Decode a raw `storage` event payload from another tab. */
export function decodeExternal(raw: string | null): LoadResult | null {
  if (raw === null) return { state: createDefaultState(), status: 'fresh' };
  const result = decodeRaw(raw);
  return result.status === 'ok' ? result : null;
}

/** One setItem call with the entire document. Returns false if storage failed or is full. */
export function saveState(state: ProgressStateV1, corruptRaw?: string): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    if (corruptRaw !== undefined) {
      try {
        storage.setItem(`${STORAGE_KEY}:corrupt-backup`, corruptRaw);
      } catch {
        /* best effort */
      }
    }
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** Used before React renders so a saved light theme never flashes dark. */
export function readStoredTheme(): Theme {
  return loadState().state.preferences.theme;
}

export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute('data-theme', theme);
}
