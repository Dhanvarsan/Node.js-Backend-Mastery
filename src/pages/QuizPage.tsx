import { ClipboardList } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QuizForm } from '../components/quiz/QuizForm';
import { QuizResult } from '../components/quiz/QuizResult';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { getModule, getQuizForModule } from '../features/curriculum/selectors';
import { useProgress } from '../features/progress/ProgressContext';
import { quizResults } from '../features/progress/selectors';
import type { Module, Quiz } from '../types';
import { NotFoundPage } from './NotFoundPage';

const newAttemptId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `attempt-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function QuizPage() {
  const { moduleId } = useParams();
  const module = getModule(moduleId);
  const quiz = module ? getQuizForModule(module.id) : undefined;
  if (!module || !quiz) return <NotFoundPage />;
  return <QuizView key={quiz.id} module={module} quiz={quiz} />;
}

function QuizView({ module, quiz }: { module: Module; quiz: Quiz }) {
  const { state, submitQuizAttempt } = useProgress();
  const [attemptId, setAttemptId] = useState(newAttemptId);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const results = quizResults(state, quiz.id, quiz.version);

  const header = (
    <PageHeader
      eyebrow={module.sidebarLabel}
      title={quiz.title}
      description={
        <>
          <Link to={`/modules/${module.id}`} className="text-accent hover:underline">
            Back to module
          </Link>
        </>
      }
    />
  );

  // A quiz with no questions is "planned": visible, never scored or recorded.
  if (quiz.questions.length === 0) {
    return (
      <>
        {header}
        <EmptyState icon={ClipboardList} title="Quiz planned">
          The questions for this module quiz have not been written yet. Finish the lessons and check back; scoring
          will be enabled as soon as the quiz is published.
        </EmptyState>
      </>
    );
  }

  const onSubmit = () => {
    if (submitted) return; // submit once per attempt
    const correct = quiz.questions.filter((q) => answers[q.id] === q.correctChoiceId).length;
    submitQuizAttempt({
      id: attemptId,
      quizId: quiz.id,
      quizVersion: quiz.version,
      correct,
      total: quiz.questions.length,
    });
    setSubmitted(true);
  };

  const onRetry = () => {
    setAttemptId(newAttemptId()); // retry = a new attempt
    setAnswers({});
    setSubmitted(false);
  };

  return (
    <div className="mx-auto max-w-3xl">
      {header}
      {results.best && (
        <p className="mb-4 text-sm text-muted">
          Best score: {results.best.correct}/{results.best.total}
          {results.latest && ` · Latest: ${results.latest.correct}/${results.latest.total}`}
        </p>
      )}
      {submitted ? (
        <QuizResult quiz={quiz} answers={answers} onRetry={onRetry} />
      ) : (
        <QuizForm
          quiz={quiz}
          answers={answers}
          onAnswer={(qid, cid) => setAnswers((prev) => ({ ...prev, [qid]: cid }))}
          onSubmit={onSubmit}
        />
      )}
    </div>
  );
}
