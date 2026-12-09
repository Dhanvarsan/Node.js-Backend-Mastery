import { MessageSquareDashed } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { QuestionDisclosure } from '../components/interview/QuestionDisclosure';
import { TopicFilter } from '../components/interview/TopicFilter';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import {
  getInterviewQuestions,
  getInterviewTopicLabel,
  parseInterviewTopic,
} from '../features/curriculum/selectors';

export function InterviewPage() {
  const [params] = useSearchParams();
  const topic = parseInterviewTopic(params.get('topic')); // invalid → all
  const items = getInterviewQuestions(topic);
  const anyAtAll = getInterviewQuestions().length > 0;

  return (
    <>
      <PageHeader
        title="Interview Questions"
        description="Questions collected from the lessons, grouped by topic. Try answering before you reveal."
      />
      <TopicFilter active={topic} />
      {items.length === 0 ? (
        <EmptyState icon={MessageSquareDashed} title={anyAtAll ? 'No questions for this topic yet' : 'Content planned'}>
          {anyAtAll
            ? `There are no ${topic ? getInterviewTopicLabel(topic) : ''} questions yet.`
            : 'Interview questions arrive with each lesson. They will appear here, filterable by topic, as lessons are published.'}
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {items.map(({ question, lesson }) => (
            <li key={question.id}>
              <QuestionDisclosure
                question={question}
                footer={
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span>{getInterviewTopicLabel(question.topic)}</span>
                    <Link to={`/lessons/${lesson.slug}`} className="text-accent hover:underline">
                      Day {lesson.day}: {lesson.title}
                    </Link>
                  </span>
                }
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
