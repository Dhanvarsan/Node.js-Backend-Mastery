import { CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import type { Quiz } from '../../types';

interface Props {
  quiz: Quiz;
  answers: Record<string, string>;
  onRetry: () => void;
}

export function QuizResult({ quiz, answers, onRetry }: Props) {
  const total = quiz.questions.length;
  const correct = quiz.questions.filter((q) => answers[q.id] === q.correctChoiceId).length;
  const pct = total === 0 ? 0 : Math.round((100 * correct) / total);
  return (
    <div className="space-y-5">
      <div className="card flex flex-wrap items-center justify-between gap-4 p-5" role="status">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-accent">Result</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {correct} / {total} <span className="text-base font-normal text-muted">({pct}%)</span>
          </p>
        </div>
        <button type="button" className="btn" onClick={onRetry}>
          <RotateCcw className="size-4" aria-hidden="true" /> Retry quiz
        </button>
      </div>
      <ol className="space-y-4">
        {quiz.questions.map((q, i) => {
          const chosen = answers[q.id];
          const ok = chosen === q.correctChoiceId;
          const text = (id: string | undefined) => q.choices.find((c) => c.id === id)?.text ?? '—';
          return (
            <li key={q.id} className="card p-4">
              <p className="flex items-start gap-2 text-sm font-semibold">
                {ok ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <XCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                )}
                <span>
                  <span className="sr-only">{ok ? 'Correct. ' : 'Incorrect. '}</span>
                  Q{i + 1}. {q.prompt}
                </span>
              </p>
              <dl className="mt-2 space-y-1 pl-6 text-sm">
                <div>
                  <dt className="inline text-muted">Your answer: </dt>
                  <dd className={`inline ${ok ? 'text-success' : 'text-danger'}`}>{text(chosen)}</dd>
                </div>
                {!ok && (
                  <div>
                    <dt className="inline text-muted">Correct answer: </dt>
                    <dd className="inline text-success">{text(q.correctChoiceId)}</dd>
                  </div>
                )}
              </dl>
              <p className="mt-2 pl-6 text-sm text-muted">{q.explanation}</p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
