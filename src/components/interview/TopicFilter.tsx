import { Link } from 'react-router-dom';
import { countInterviewQuestionsByTopic, interviewTopics } from '../../features/curriculum/selectors';
import type { InterviewTopic } from '../../types';

export function TopicFilter({ active }: { active?: InterviewTopic }) {
  const counts = countInterviewQuestionsByTopic();
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const chip = (isActive: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors ${
      isActive ? 'border-accent bg-accent text-on-accent' : 'border-border text-muted hover:bg-raised hover:text-text'
    }`;
  return (
    <nav aria-label="Filter by topic" className="mb-6 flex flex-wrap gap-2">
      <Link to="/interview" className={chip(!active)} aria-current={!active ? 'true' : undefined}>
        All <span className="text-xs opacity-80">{total}</span>
      </Link>
      {interviewTopics.map((t) => (
        <Link
          key={t.id}
          to={`/interview?topic=${t.id}`}
          className={chip(active === t.id)}
          aria-current={active === t.id ? 'true' : undefined}
        >
          {t.label} <span className="text-xs opacity-80">{counts[t.id]}</span>
        </Link>
      ))}
    </nav>
  );
}
