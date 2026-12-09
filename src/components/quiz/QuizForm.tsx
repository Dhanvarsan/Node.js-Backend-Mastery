import type { FormEvent } from 'react';
import type { Quiz } from '../../types';

interface Props {
  quiz: Quiz;
  answers: Record<string, string>; // question id → choice id
  onAnswer: (questionId: string, choiceId: string) => void;
  onSubmit: () => void;
}

export function QuizForm({ quiz, answers, onAnswer, onSubmit }: Props) {
  const answered = quiz.questions.filter((q) => answers[q.id]).length;
  const complete = answered === quiz.questions.length;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (complete) onSubmit();
  };
  return (
    <form onSubmit={submit} className="space-y-5">
      {quiz.questions.map((q, i) => (
        <fieldset key={q.id} className="card p-4">
          <legend className="px-1 text-sm font-semibold">
            <span className="text-muted">Q{i + 1}.</span> {q.prompt}
          </legend>
          <div className="mt-2 space-y-1.5">
            {q.choices.map((c) => {
              const checked = answers[q.id] === c.id;
              return (
                <label
                  key={c.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2 text-sm transition-colors ${
                    checked ? 'border-accent bg-raised' : 'border-border hover:bg-raised'
                  }`}
                >
                  <input
                    type="radio"
                    name={q.id}
                    value={c.id}
                    checked={checked}
                    onChange={() => onAnswer(q.id, c.id)}
                    className="mt-1 accent-[var(--accent)]"
                  />
                  <span>{c.text}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-primary" disabled={!complete}>
          Submit answers
        </button>
        <span className="text-sm text-muted" role="status">
          {answered} of {quiz.questions.length} answered{complete ? '' : ' — answer every question to submit'}
        </span>
      </div>
    </form>
  );
}
