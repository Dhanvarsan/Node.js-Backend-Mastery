import { CheckCircle2, Circle } from 'lucide-react';
import { useProgress } from '../../features/progress/ProgressContext';
import type { LessonId } from '../../types';

export function CompletionButton({ lessonId }: { lessonId: LessonId }) {
  const { state, setLessonCompleted } = useProgress();
  const doneAt = state.completedLessons[lessonId];
  const done = doneAt !== undefined;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        className={`btn ${done ? '' : 'btn-primary'}`}
        aria-pressed={done}
        onClick={() => setLessonCompleted(lessonId, !done)}
      >
        {done ? (
          <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
        ) : (
          <Circle className="size-4" aria-hidden="true" />
        )}
        {done ? 'Completed — undo' : 'Mark as complete'}
      </button>
      {done && (
        <span className="text-xs text-muted">
          Completed {new Date(doneAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
        </span>
      )}
    </div>
  );
}
