import { ArrowRight, PartyPopper } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getLessonsInOrder, getModuleForLesson } from '../../features/curriculum/selectors';
import { useProgress } from '../../features/progress/ProgressContext';
import { continueLesson } from '../../features/progress/selectors';
import { DifficultyBadge } from '../curriculum/DifficultyBadge';

export function ContinueCard() {
  const { state } = useProgress();
  const target = continueLesson(getLessonsInOrder(), state);

  if (!target) {
    return (
      <section aria-labelledby="continue-title" className="card p-5">
        <h2 id="continue-title" className="flex items-center gap-2 text-sm font-semibold">
          <PartyPopper className="size-4 text-accent" aria-hidden="true" /> Roadmap complete
        </h2>
        <p className="mt-2 text-sm text-muted">All 45 lessons are done. Review your progress, notes and quiz results.</p>
        <Link to="/progress" className="btn btn-primary mt-4">
          Open My Progress <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </section>
    );
  }

  const module = getModuleForLesson(target);
  const started = state.lastVisitedLessonId === target.id;
  return (
    <section aria-labelledby="continue-title" className="card border-accent/40 p-5">
      <h2 id="continue-title" className="text-xs font-semibold uppercase tracking-wide text-accent">
        {started ? 'Continue learning' : 'Start next lesson'}
      </h2>
      <p className="mt-2 text-xs text-muted">
        Day {target.day} · {module.sidebarLabel}
      </p>
      <p className="mt-0.5 text-lg font-semibold leading-snug">{target.title}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
        <span>{target.estimatedMinutes} min</span>
        <DifficultyBadge difficulty={target.difficulty} />
      </div>
      <Link to={`/lessons/${target.slug}`} className="btn btn-primary mt-4">
        {started ? 'Resume Day' : 'Start Day'} {target.day} <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </section>
  );
}
