import { ArrowLeft, ArrowRight, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getNeighbors } from '../../features/curriculum/selectors';
import type { Lesson } from '../../types';

const cell = 'card flex min-w-0 flex-1 flex-col gap-1 p-4 transition-colors hover:border-accent/60';

/** Prev/next in global day order (crosses module boundaries). Day 45 links to My Progress. */
export function LessonPager({ lesson }: { lesson: Lesson }) {
  const { prev, next } = getNeighbors(lesson);
  return (
    <nav aria-label="Lesson navigation" className="flex flex-col gap-3 sm:flex-row">
      {prev ? (
        <Link to={`/lessons/${prev.slug}`} className={cell} rel="prev">
          <span className="flex items-center gap-1 text-xs text-muted">
            <ArrowLeft className="size-3.5" aria-hidden="true" /> Previous · Day {prev.day}
          </span>
          <span className="truncate text-sm font-medium">{prev.title}</span>
        </Link>
      ) : (
        <span className="hidden flex-1 sm:block" />
      )}
      {next ? (
        <Link to={`/lessons/${next.slug}`} className={`${cell} sm:items-end sm:text-right`} rel="next">
          <span className="flex items-center gap-1 text-xs text-muted">
            Next · Day {next.day} <ArrowRight className="size-3.5" aria-hidden="true" />
          </span>
          <span className="max-w-full truncate text-sm font-medium">{next.title}</span>
        </Link>
      ) : (
        <Link to="/progress" className={`${cell} sm:items-end sm:text-right`}>
          <span className="flex items-center gap-1 text-xs text-muted">
            Final day <Trophy className="size-3.5" aria-hidden="true" />
          </span>
          <span className="text-sm font-medium">Review your progress</span>
        </Link>
      )}
    </nav>
  );
}
