import { Flame } from 'lucide-react';
import { getLessonsInOrder } from '../../features/curriculum/selectors';
import { useProgress } from '../../features/progress/ProgressContext';
import { currentLesson, streak, summarize } from '../../features/progress/selectors';
import { ProgressBar } from '../ui/ProgressBar';

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-xl font-semibold tabular-nums sm:text-2xl">{value}</dd>
      {hint && <p className="truncate text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function ProgressSummary() {
  const { state, today } = useProgress();
  const catalogue = getLessonsInOrder();
  const s = summarize(catalogue, state);
  const current = currentLesson(catalogue, state);
  const days = streak(state, today);
  return (
    <section aria-labelledby="summary-title" className="card p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="summary-title" className="text-sm font-semibold">
          Overall progress
        </h2>
        <span className="text-2xl font-semibold tabular-nums text-accent">{s.percent}%</span>
      </div>
      <ProgressBar value={s.percent} label="Overall course progress" className="mt-3" />
      <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Completed" value={`${s.completed}`} hint={`of ${s.total} lessons`} />
        <Stat label="Remaining" value={`${s.remaining}`} hint="lessons" />
        <Stat
          label="Current day"
          value={current ? `Day ${current.day}` : 'Done'}
          hint={current ? undefined : 'Roadmap complete'}
        />
        <div className="min-w-0">
          <dt className="text-xs text-muted">Streak</dt>
          <dd className="mt-0.5 flex items-center gap-1.5 text-xl font-semibold tabular-nums sm:text-2xl">
            <Flame className={`size-5 ${days > 0 ? 'text-warning' : 'text-muted'}`} aria-hidden="true" />
            {days}
            <span className="text-sm font-normal text-muted">{days === 1 ? 'day' : 'days'}</span>
          </dd>
        </div>
      </dl>
    </section>
  );
}
