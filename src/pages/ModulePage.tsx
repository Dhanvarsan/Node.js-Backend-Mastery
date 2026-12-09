import { ArrowRight, ClipboardCheck } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { LessonRow } from '../components/curriculum/LessonRow';
import { Badge } from '../components/ui/Badge';
import { PageHeader } from '../components/ui/PageHeader';
import { ProgressBar } from '../components/ui/ProgressBar';
import {
  getLessonsForModule,
  getLessonsInOrder,
  getModule,
  getQuizForModule,
} from '../features/curriculum/selectors';
import { useProgress } from '../features/progress/ProgressContext';
import { moduleSummary, quizResults } from '../features/progress/selectors';
import { NotFoundPage } from './NotFoundPage';

export function ModulePage() {
  const { moduleId } = useParams();
  const { state } = useProgress();
  const module = getModule(moduleId);
  if (!module) return <NotFoundPage />;

  const s = moduleSummary(getLessonsInOrder(), state, module);
  const quiz = getQuizForModule(module.id);
  const planned = !quiz || quiz.questions.length === 0;
  const best = quiz ? quizResults(state, quiz.id, quiz.version).best : undefined;

  return (
    <>
      <PageHeader
        eyebrow={`Days ${module.startDay}–${module.endDay}`}
        title={module.title}
        description={module.description}
      />
      <div className="card mb-6 p-4">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="text-muted">
            {s.completed} of {s.total} lessons complete
          </span>
          <span className="font-semibold tabular-nums text-accent">{s.percent}%</span>
        </div>
        <ProgressBar value={s.percent} label={`${module.title} progress`} />
      </div>

      <ul className="card p-1">
        {getLessonsForModule(module.id).map((l) => (
          <li key={l.id}>
            <LessonRow lesson={l} />
          </li>
        ))}
      </ul>

      {quiz && (
        <Link
          to={`/modules/${module.id}/quiz`}
          className="card mt-6 flex items-center gap-4 p-4 transition-colors hover:border-accent/60"
        >
          <span className="grid size-10 place-items-center rounded-lg bg-raised text-accent">
            <ClipboardCheck className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{quiz.title}</span>
            <span className="block text-xs text-muted">
              {planned
                ? 'Questions planned'
                : best
                  ? `Best score ${best.correct}/${best.total}`
                  : `${quiz.questions.length} questions`}
            </span>
          </span>
          {planned && <Badge tone="warning">Planned</Badge>}
          <ArrowRight className="size-4 text-muted" aria-hidden="true" />
        </Link>
      )}
    </>
  );
}
