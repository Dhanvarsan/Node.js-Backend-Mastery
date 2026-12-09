import { Link } from 'react-router-dom';
import { LessonRow } from '../components/curriculum/LessonRow';
import { PageHeader } from '../components/ui/PageHeader';
import { ProgressBar } from '../components/ui/ProgressBar';
import { getLessonsForModule, getLessonsInOrder, getModules } from '../features/curriculum/selectors';
import { useProgress } from '../features/progress/ProgressContext';
import { moduleSummary } from '../features/progress/selectors';

export function RoadmapPage() {
  const { state } = useProgress();
  const catalogue = getLessonsInOrder();
  return (
    <>
      <PageHeader
        title="45-Day Roadmap"
        description="Five modules, one lesson a day. Every day is a stable link, even before its content is written."
      />
      <div className="space-y-8">
        {getModules().map((m, i) => {
          const s = moduleSummary(catalogue, state, m);
          return (
            <section key={m.id} aria-labelledby={`mod-${m.id}`}>
              <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted">
                    Module {i + 1} · Days {m.startDay}–{m.endDay}
                  </p>
                  <h2 id={`mod-${m.id}`} className="text-lg font-semibold">
                    <Link to={`/modules/${m.id}`} className="hover:text-accent">
                      {m.title}
                    </Link>
                  </h2>
                </div>
                <p className="text-xs text-muted">
                  {s.completed} / {s.total} complete
                </p>
              </div>
              <ProgressBar value={s.percent} label={`${m.title} progress`} className="mb-2" />
              <ul className="card p-1">
                {getLessonsForModule(m.id).map((l) => (
                  <li key={l.id}>
                    <LessonRow lesson={l} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
