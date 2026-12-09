import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { STORAGE_KEY, type ProgressStateV1, type Theme } from '../../data/progress/schema';
import type { LessonId } from '../../types';
import { ProgressContext, type ProgressContextValue } from './ProgressContext';
import { formatLocalDate } from './dates';
import { progressReducer, type ProgressAction } from './reducer';
import { applyTheme, decodeExternal, loadState, saveState, type StorageStatus } from './storage';

/** `origin` lets the persist effect skip hydration and writes that came from another tab. */
interface Container {
  data: ProgressStateV1;
  origin: 'hydrate' | 'local' | 'external';
}
type ContainerAction = ProgressAction | { type: 'external'; data: ProgressStateV1 };

function containerReducer(container: Container, action: ContainerAction): Container {
  if (action.type === 'external') return { data: action.data, origin: 'external' };
  const data = progressReducer(container.data, action);
  return data === container.data ? container : { data, origin: 'local' };
}

export function ProgressProvider({ children }: { children: ReactNode }) {
  // One hydration boundary. Reading here never writes.
  const [initial] = useState(loadState);
  const [container, dispatch] = useReducer(containerReducer, {
    data: initial.state,
    origin: 'hydrate',
  } satisfies Container);
  const [storageStatus, setStorageStatus] = useState<StorageStatus>(initial.status);
  const [saveFailed, setSaveFailed] = useState(
    initial.status === 'unavailable' || initial.status === 'newer-version',
  );
  const pendingBackup = useRef<string | undefined>(initial.corruptRaw);
  const [today, setToday] = useState(() => formatLocalDate(new Date()));

  // Persist after local commands only. Newer-version documents are never overwritten.
  useEffect(() => {
    if (container.origin !== 'local') return;
    if (storageStatus === 'newer-version') return;
    const ok = saveState(container.data, pendingBackup.current);
    if (ok) {
      pendingBackup.current = undefined;
      if (storageStatus === 'corrupt' || storageStatus === 'fresh') setStorageStatus('ok');
    }
    setSaveFailed(!ok);
  }, [container, storageStatus]);

  // Theme side effect on <html data-theme>.
  const theme = container.data.preferences.theme;
  useEffect(() => applyTheme(theme), [theme]);

  // Other tabs: last successful write wins.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== STORAGE_KEY) return;
      const result = decodeExternal(event.key === null ? null : event.newValue);
      if (result) dispatch({ type: 'external', data: result.state });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Keep "today" fresh across midnight and when the tab regains focus.
  useEffect(() => {
    const refresh = () => setToday(formatLocalDate(new Date()));
    const id = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const visitLesson = useCallback((lessonId: LessonId) => dispatch({ type: 'visit', lessonId }), []);
  const setLessonCompleted = useCallback((lessonId: LessonId, completed: boolean) => {
    const now = new Date();
    dispatch({ type: 'setCompletion', lessonId, completed, now: now.toISOString(), today: formatLocalDate(now) });
  }, []);
  const toggleBookmark = useCallback((lessonId: LessonId) => dispatch({ type: 'toggleBookmark', lessonId }), []);
  const saveNote = useCallback(
    (lessonId: LessonId, text: string) =>
      dispatch({ type: 'saveNote', lessonId, text, now: new Date().toISOString() }),
    [],
  );
  const submitQuizAttempt = useCallback<ProgressContextValue['submitQuizAttempt']>((attempt) => {
    const now = new Date();
    dispatch({
      type: 'submitAttempt',
      attempt: { ...attempt, submittedAt: now.toISOString() },
      today: formatLocalDate(now),
    });
  }, []);
  const setTheme = useCallback((t: Theme) => dispatch({ type: 'setPreferences', patch: { theme: t } }), []);
  const setSidebarCollapsed = useCallback(
    (collapsed: boolean) => dispatch({ type: 'setPreferences', patch: { sidebarCollapsed: collapsed } }),
    [],
  );

  const value = useMemo<ProgressContextValue>(
    () => ({
      state: container.data,
      storageStatus,
      saveFailed,
      today,
      visitLesson,
      setLessonCompleted,
      toggleBookmark,
      saveNote,
      submitQuizAttempt,
      setTheme,
      setSidebarCollapsed,
    }),
    [
      container.data,
      storageStatus,
      saveFailed,
      today,
      visitLesson,
      setLessonCompleted,
      toggleBookmark,
      saveNote,
      submitQuizAttempt,
      setTheme,
      setSidebarCollapsed,
    ],
  );

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}
