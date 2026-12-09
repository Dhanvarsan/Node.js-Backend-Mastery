import { Bookmark, CheckCircle2, Circle, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useProgress } from '../../features/progress/ProgressContext';
import { isComplete } from '../../features/progress/selectors';
import type { Lesson } from '../../types';
import { Badge } from '../ui/Badge';
import { DifficultyBadge } from './DifficultyBadge';

interface Props {
  lesson: Lesson;
  /** Show the owning module (search results). */
  moduleLabel?: string;
  compact?: boolean;
}

export function LessonRow({ lesson, moduleLabel, compact = false }: Props) {
  const { state } = useProgress();
  const done = isComplete(state, lesson);
  const bookmarked = state.bookmarks.includes(lesson.id);
  return (
    <Link
      to={`/lessons/${lesson.slug}`}
      className="group flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-raised sm:gap-4"
    >
      <span
        className={`grid size-8 shrink-0 place-items-center rounded-md border text-xs font-semibold tabular-nums ${
          done ? 'border-success/50 text-success' : 'border-border text-muted'
        }`}
        aria-hidden="true"
      >
        {lesson.day}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium group-hover:text-accent">
          <span className="sr-only">Day {lesson.day}: </span>
          {lesson.title}
        </span>
        {moduleLabel && <span className="block truncate text-xs text-muted">{moduleLabel}</span>}
        {!compact && (
          <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3" aria-hidden="true" />
              {lesson.estimatedMinutes} min
            </span>
            <DifficultyBadge difficulty={lesson.difficulty} />
            {lesson.contentStatus === 'outline' && <Badge>Content planned</Badge>}
          </span>
        )}
      </span>
      {bookmarked && (
        <Bookmark className="size-4 shrink-0 fill-accent text-accent" aria-label="Bookmarked" />
      )}
      <span
        className={`inline-flex shrink-0 items-center gap-1 text-xs font-medium ${done ? 'text-success' : 'text-muted'}`}
      >
        {done ? <CheckCircle2 className="size-4" aria-hidden="true" /> : <Circle className="size-4" aria-hidden="true" />}
        <span className="hidden sm:inline">{done ? 'Completed' : 'Not started'}</span>
        <span className="sr-only sm:hidden">{done ? 'Completed' : 'Not started'}</span>
      </span>
    </Link>
  );
}
