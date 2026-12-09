import { Check } from 'lucide-react';
import { useProgress } from '../../features/progress/ProgressContext';
import { weeklyActivity } from '../../features/progress/selectors';

export function WeeklyActivity() {
  const { state, today } = useProgress();
  const { days, activeCount } = weeklyActivity(state, today);
  return (
    <section aria-labelledby="weekly-title" className="card p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="weekly-title" className="text-sm font-semibold">
          This week
        </h2>
        <p className="text-xs text-muted">{activeCount} of 7 days active</p>
      </div>
      <ul className="mt-4 grid grid-cols-7 gap-2">
        {days.map((d) => (
          <li key={d.date} className="flex flex-col items-center gap-1.5">
            <span
              className={`grid size-8 place-items-center rounded-md border text-xs sm:size-9 ${
                d.active ? 'border-accent bg-accent text-on-accent' : 'border-border text-muted'
              } ${d.isToday ? 'ring-1 ring-offset-2 ring-offset-panel ring-focus' : ''}`}
            >
              {d.active ? <Check className="size-4" aria-hidden="true" /> : <span aria-hidden="true">·</span>}
              <span className="sr-only">
                {d.label}
                {d.isToday ? ' (today)' : ''}: {d.active ? 'active' : 'no activity'}
              </span>
            </span>
            <span aria-hidden="true" className={`text-[11px] ${d.isToday ? 'font-semibold text-text' : 'text-muted'}`}>
              {d.label}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
