import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getLessonsInOrder } from '../../features/curriculum/selectors';
import { useProgress } from '../../features/progress/ProgressContext';
import { moduleSummary } from '../../features/progress/selectors';
import type { Module } from '../../types';
import { ProgressBar } from '../ui/ProgressBar';

export function ModuleCard({ module, index }: { module: Module; index: number }) {
  const { state } = useProgress();
  const s = moduleSummary(getLessonsInOrder(), state, module);
  return (
    <Link
      to={`/modules/${module.id}`}
      className="card group flex flex-col gap-3 p-4 transition-colors hover:border-accent/60"
    >
      <div className="flex items-center justify-between text-xs text-muted">
        <span className="font-medium uppercase tracking-wide">Module {index + 1}</span>
        <span>
          Days {module.startDay}–{module.endDay}
        </span>
      </div>
      <div>
        <h3 className="text-base font-semibold group-hover:text-accent">{module.title}</h3>
        <p className="mt-1 text-sm text-muted">{module.description}</p>
      </div>
      <div className="mt-auto">
        <div className="mb-1.5 flex items-center justify-between text-xs text-muted">
          <span>
            {s.completed} of {s.total} complete
          </span>
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </div>
        <ProgressBar value={s.percent} label={`${module.title} progress`} />
      </div>
    </Link>
  );
}
