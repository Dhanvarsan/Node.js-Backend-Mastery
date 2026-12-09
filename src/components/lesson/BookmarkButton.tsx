import { Bookmark } from 'lucide-react';
import { useProgress } from '../../features/progress/ProgressContext';
import type { LessonId } from '../../types';

export function BookmarkButton({ lessonId }: { lessonId: LessonId }) {
  const { state, toggleBookmark } = useProgress();
  const on = state.bookmarks.includes(lessonId);
  return (
    <button type="button" className="btn" onClick={() => toggleBookmark(lessonId)} aria-pressed={on}>
      <Bookmark className={`size-4 ${on ? 'fill-accent text-accent' : ''}`} aria-hidden="true" />
      {on ? 'Bookmarked' : 'Bookmark'}
    </button>
  );
}
