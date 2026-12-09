import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { QuestionDisclosure } from '../components/interview/QuestionDisclosure';
import { BookmarkButton } from '../components/lesson/BookmarkButton';
import { CompletionButton } from '../components/lesson/CompletionButton';
import { ContentPlanned } from '../components/lesson/ContentPlanned';
import { ExerciseReveal } from '../components/lesson/ExerciseReveal';
import { LessonHeader } from '../components/lesson/LessonHeader';
import { LessonPager } from '../components/lesson/LessonPager';
import { NoteEditor } from '../components/lesson/NoteEditor';
import { SectionRenderer } from '../components/lesson/SectionRenderer';
import { getInterviewTopicLabel, getLessonBySlug } from '../features/curriculum/selectors';
import { useProgress } from '../features/progress/ProgressContext';
import type { Lesson } from '../types';
import { NotFoundPage } from './NotFoundPage';

export function LessonPage() {
  const { slug } = useParams();
  const lesson = getLessonBySlug(slug); // resolve once
  if (!lesson) return <NotFoundPage />;
  // key resets transient reveals and note drafts when the lesson changes
  return <LessonView key={lesson.id} lesson={lesson} />;
}

function LessonView({ lesson }: { lesson: Lesson }) {
  const { visitLesson } = useProgress();
  useEffect(() => visitLesson(lesson.id), [lesson.id, visitLesson]);
  const published = lesson.contentStatus === 'published';

  return (
    <article className="mx-auto max-w-3xl space-y-8">
      <LessonHeader lesson={lesson} />

      <div className="flex flex-wrap items-center gap-3 border-y border-border py-3">
        <CompletionButton lessonId={lesson.id} />
        <div className="ml-auto">
          <BookmarkButton lessonId={lesson.id} />
        </div>
      </div>

      {published ? (
        <>
          {lesson.sections.map((s) => (
            <SectionRenderer key={s.id} section={s} />
          ))}

          {lesson.exercises.length > 0 && (
            <section aria-labelledby="exercises-title" className="space-y-3">
              <h2 id="exercises-title" className="text-xl font-semibold tracking-tight">
                Exercises
              </h2>
              {lesson.exercises.map((ex, i) => (
                <ExerciseReveal key={ex.id} exercise={ex} index={i} />
              ))}
            </section>
          )}

          {lesson.commonMistakes.length > 0 && (
            <section aria-labelledby="mistakes-title" className="space-y-3">
              <h2 id="mistakes-title" className="text-xl font-semibold tracking-tight">
                Common mistakes
              </h2>
              <ul className="space-y-3">
                {lesson.commonMistakes.map((m, i) => (
                  <li key={i} className="card border-l-2 border-l-warning p-4 text-[15px] leading-7">
                    <p>
                      <span className="font-semibold text-warning">Mistake: </span>
                      {m.mistake}
                    </p>
                    <p className="mt-1">
                      <span className="font-semibold text-success">Instead: </span>
                      {m.correction}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {lesson.interviewQuestions.length > 0 && (
            <section aria-labelledby="interview-title" className="space-y-3">
              <h2 id="interview-title" className="text-xl font-semibold tracking-tight">
                Interview questions
              </h2>
              {lesson.interviewQuestions.map((q) => (
                <QuestionDisclosure key={q.id} question={q} footer={getInterviewTopicLabel(q.topic)} />
              ))}
            </section>
          )}
        </>
      ) : (
        <ContentPlanned />
      )}

      <section aria-labelledby="notes-title" className="card p-4">
        <h2 id="notes-title" className="sr-only">
          Notes
        </h2>
        <NoteEditor lessonId={lesson.id} />
      </section>

      <LessonPager lesson={lesson} />
    </article>
  );
}
