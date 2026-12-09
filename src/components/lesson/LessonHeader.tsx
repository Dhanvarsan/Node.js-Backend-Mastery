import { ChevronRight, Clock, Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getModuleForLesson } from '../../features/curriculum/selectors';
import type { Lesson } from '../../types';
import { DifficultyBadge } from '../curriculum/DifficultyBadge';
import { Badge } from '../ui/Badge';

export function LessonHeader({ lesson }: { lesson: Lesson }) {
  const module = getModuleForLesson(lesson);
  return (
    <header>
      <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1 text-xs text-muted">
        <Link to="/roadmap" className="hover:text-text">Roadmap</Link>
        <ChevronRight className="size-3" aria-hidden="true" />
        <Link to={`/modules/${module.id}`} className="hover:text-text">{module.sidebarLabel}</Link>
        <ChevronRight className="size-3" aria-hidden="true" />
        <span aria-current="page">Day {lesson.day}</span>
      </nav>
      <p className="mb-1 text-xs font-medium uppercase tracking-wide text-accent">Day {lesson.day} of 45</p>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{lesson.title}</h1>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="inline-flex items-center gap-1">
          <Clock className="size-3.5" aria-hidden="true" />
          {lesson.estimatedMinutes} min
        </span>
        <DifficultyBadge difficulty={lesson.difficulty} />
        {lesson.contentStatus === 'outline' && <Badge tone="warning">Content planned</Badge>}
      </div>
      {lesson.objectives.length > 0 && (
        <div className="card mt-5 p-4">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Target className="size-4 text-accent" aria-hidden="true" />
            Objectives
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm marker:text-accent">
            {lesson.objectives.map((o, i) => (
              <li key={i}>{o}</li>
            ))}
          </ul>
        </div>
      )}
    </header>
  );
}
