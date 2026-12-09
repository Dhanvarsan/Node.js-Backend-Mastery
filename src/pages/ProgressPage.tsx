import { Bookmark, ClipboardList, NotebookPen, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { LessonRow } from '../components/curriculum/LessonRow';
import { ProgressSummary } from '../components/dashboard/ProgressSummary';
import { WeeklyActivity } from '../components/dashboard/WeeklyActivity';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { ProgressBar } from '../components/ui/ProgressBar';
import { Badge } from '../components/ui/Badge';
import {
  getLessonById,
  getLessonsInOrder,
  getModules,
} from '../features/curriculum/selectors';
import { useProgress } from '../features/progress/ProgressContext';
import { moduleSummary, quizResults, attemptsForQuiz } from '../features/progress/selectors';
import { quizzes } from '../data/curriculum';
import type { Lesson } from '../types';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'bookmarks', label: 'Bookmarks' },
  { id: 'notes', label: 'Notes' },
  { id: 'quizzes', label: 'Quizzes' },
] as const;
type TabId = (typeof TABS)[number]['id'];

const parseTab = (v: string | null): TabId => TABS.find((t) => t.id === v)?.id ?? 'overview';

export function ProgressPage() {
  const [params] = useSearchParams();
  const tab = parseTab(params.get('tab'));
  return (
    <>
      <PageHeader title="My Progress" description="Everything here is stored in this browser only." />
      <nav aria-label="Progress sections" className="mb-6 flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map((t) => (
          <Link
            key={t.id}
            to={t.id === 'overview' ? '/progress' : `/progress?tab=${t.id}`}
            aria-current={tab === t.id ? 'page' : undefined}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
              tab === t.id ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-text'
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {tab === 'overview' && <Overview />}
      {tab === 'bookmarks' && <Bookmarks />}
      {tab === 'notes' && <Notes />}
      {tab === 'quizzes' && <Quizzes />}
    </>
  );
}

function Overview() {
  const { state } = useProgress();
  const catalogue = getLessonsInOrder();
  return (
    <div className="space-y-4">
      <ProgressSummary />
      <WeeklyActivity />
      <section aria-labelledby="by-module" className="card p-5">
        <h2 id="by-module" className="mb-4 text-sm font-semibold">
          By module
        </h2>
        <ul className="space-y-4">
          {getModules().map((m) => {
            const s = moduleSummary(catalogue, state, m);
            return (
              <li key={m.id}>
                <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                  <Link to={`/modules/${m.id}`} className="truncate font-medium hover:text-accent">
                    {m.title}
                  </Link>
                  <span className="shrink-0 text-xs text-muted">
                    {s.completed}/{s.total} · {s.percent}%
                  </span>
                </div>
                <ProgressBar value={s.percent} label={`${m.title} progress`} />
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function Bookmarks() {
  const { state, toggleBookmark } = useProgress();
  const items = state.bookmarks
    .map((id) => getLessonById(id))
    .filter((l): l is Lesson => Boolean(l))
    .sort((a, b) => a.day - b.day);
  if (items.length === 0) {
    return (
      <EmptyState icon={Bookmark} title="No bookmarks yet">
        Use the Bookmark button on any lesson to save it here.
      </EmptyState>
    );
  }
  return (
    <ul className="card p-1">
      {items.map((l) => (
        <li key={l.id} className="flex items-center gap-1">
          <div className="min-w-0 flex-1">
            <LessonRow lesson={l} compact />
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon shrink-0"
            onClick={() => toggleBookmark(l.id)}
            aria-label={`Remove bookmark for Day ${l.day}: ${l.title}`}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Notes() {
  const { state } = useProgress();
  const items = Object.entries(state.notes)
    .map(([id, note]) => ({ lesson: getLessonById(id as Lesson['id']), note: note! }))
    .filter((x): x is { lesson: Lesson; note: NonNullable<typeof x.note> } => Boolean(x.lesson))
    .sort((a, b) => a.lesson.day - b.lesson.day);
  if (items.length === 0) {
    return (
      <EmptyState icon={NotebookPen} title="No notes yet">
        Notes you save on a lesson show up here.
      </EmptyState>
    );
  }
  return (
    <ul className="space-y-3">
      {items.map(({ lesson, note }) => (
        <li key={lesson.id} className="card p-4">
          <Link to={`/lessons/${lesson.slug}`} className="text-sm font-semibold hover:text-accent">
            Day {lesson.day}: {lesson.title}
          </Link>
          <p className="mt-2 line-clamp-4 whitespace-pre-line text-sm text-muted">{note.text}</p>
          <p className="mt-2 text-xs text-muted">
            Updated {new Date(note.updatedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
          </p>
        </li>
      ))}
    </ul>
  );
}

function Quizzes() {
  const { state } = useProgress();
  const fmt = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });
  return (
    <div className="space-y-4">
      {quizzes.map((quiz) => {
        const planned = quiz.questions.length === 0;
        const { best, latest, history } = quizResults(state, quiz.id, quiz.version);
        const total = attemptsForQuiz(state, quiz.id).length;
        return (
          <section key={quiz.id} className="card p-4" aria-labelledby={`q-${quiz.id}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id={`q-${quiz.id}`} className="text-sm font-semibold">
                <Link to={`/modules/${quiz.moduleId}/quiz`} className="hover:text-accent">
                  {quiz.title}
                </Link>
              </h2>
              {planned ? <Badge tone="warning">Planned</Badge> : <Badge>v{quiz.version}</Badge>}
            </div>
            {planned ? (
              <p className="mt-2 flex items-center gap-2 text-sm text-muted">
                <ClipboardList className="size-4" aria-hidden="true" /> Questions not written yet.
              </p>
            ) : total === 0 ? (
              <p className="mt-2 text-sm text-muted">Not attempted yet.</p>
            ) : (
              <dl className="mt-2 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-muted">Best (v{quiz.version})</dt>
                  <dd className="font-semibold tabular-nums">{best ? `${best.correct}/${best.total}` : '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Latest (v{quiz.version})</dt>
                  <dd className="font-semibold tabular-nums">
                    {latest ? `${latest.correct}/${latest.total} · ${fmt(latest.submittedAt)}` : '—'}
                  </dd>
                </div>
              </dl>
            )}
            {history.length > 0 && (
              <p className="mt-3 text-xs text-muted">
                History from older versions:{' '}
                {history.map((a) => `v${a.quizVersion} ${a.correct}/${a.total}`).join(', ')}
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}
