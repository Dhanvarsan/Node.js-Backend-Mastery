import { Link } from 'react-router-dom';
import { getLessonsInOrder } from '../../features/curriculum/selectors';
import { useProgress } from '../../features/progress/ProgressContext';
import { upcomingLessons } from '../../features/progress/selectors';
import { LessonRow } from '../curriculum/LessonRow';

export function UpcomingLessons() {
  const { state } = useProgress();
  const upcoming = upcomingLessons(getLessonsInOrder(), state, 3);
  return (
    <section aria-labelledby="upcoming-title" className="card p-2">
      <h2 id="upcoming-title" className="px-3 pb-1 pt-3 text-sm font-semibold">
        Up next
      </h2>
      {upcoming.length === 0 ? (
        <p className="px-3 pb-3 text-sm text-muted">
          Nothing else queued.{' '}
          <Link to="/progress" className="text-accent underline-offset-2 hover:underline">
            Review your progress
          </Link>
          .
        </p>
      ) : (
        <ul>
          {upcoming.map((l) => (
            <li key={l.id}>
              <LessonRow lesson={l} compact />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
